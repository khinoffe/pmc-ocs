import { ForbiddenException, Injectable, NotFoundException, BadRequestException, ConflictException, Optional } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { DisciplineCaseStatus, DisciplineSeverity, DisciplineSubjectType } from "../generated/prisma";
import { randomUUID } from "node:crypto";
import { CreateDisciplineCaseDto, DecideDisciplineCaseDto, ReviewAppealDto } from "./dto/discipline.dto";
import { NotificationType } from "../generated/prisma";
import { NotificationsService } from "../notifications/notifications.service";

type CaseAccess = { reporterId: string; subjectId: string; assignedToId: string | null; status: DisciplineCaseStatus; severity: DisciplineSeverity };

@Injectable()
export class DisciplineService {
  constructor(private readonly prisma: PrismaService, @Optional() private readonly notifications?: NotificationsService) {}

  private async permissions(userId: string) {
    const roles = await this.prisma.userRole.findMany({
      where: { userId },
      select: {
        role: {
          select: {
            permissions: {
              select: {
                permission: { select: { key: true } },
              },
            },
          },
        },
      },
    });
    return new Set(roles.flatMap((r) => r.role.permissions.map((p) => p.permission.key)));
  }

  private async getCase(id: string) {
    const record = await this.prisma.disciplineCase.findUnique({
      where: { id },
      include: {
        subject: { select: { id: true, robloxUsername: true, displayName: true } },
        reporter: { select: { id: true, robloxUsername: true, displayName: true } },
        assignee: { select: { id: true, robloxUsername: true, displayName: true } },
        events: { orderBy: { createdAt: "asc" }, include: { actor: { select: { id: true, robloxUsername: true, displayName: true } } } },
        evidence: { select: { id: true, label: true, mimeType: true, sizeBytes: true, description: true, createdAt: true } },
        decision: true, appeals: true,
        hearings: { include: { createdBy: { select: { id: true, displayName: true } } }, orderBy: { scheduledAt: "asc" } },
      },
    });
    if (!record) throw new NotFoundException("Discipline case not found.");
    return record;
  }

  // Who may read the internal file: the assigned investigator, and others only for the stage that needs them.
  // The subject and the reporting party never do, whatever roles they hold.
  private internalAccess(record: CaseAccess, userId: string, keys: Set<string>) {
    if (record.subjectId === userId || record.reporterId === userId) return false;
    const major = record.severity === "MAJOR" || record.severity === "CRITICAL";
    const status: string = record.status;
    return record.assignedToId === userId
      || (keys.has("discipline.oversight") && status !== "CLOSED")
      || (keys.has("discipline.command.review") && major)
      || (keys.has("discipline.assign") && !record.assignedToId && !["CLOSED", "DISMISSED"].includes(status))
      || (keys.has("discipline.decide") && !major && ["FOR_DECISION", "ESCALATED"].includes(status))
      || (keys.has("discipline.close") && ["DECIDED", "RESOLVED", "DISMISSED"].includes(status))
      || (keys.has("discipline.appeal.review") && status === "APPEALED");
  }

  private async assertAccess(record: CaseAccess, userId: string) {
    const keys = await this.permissions(userId);
    if (record.reporterId === userId || record.subjectId === userId || this.internalAccess(record, userId, keys)) return keys;
    throw new ForbiddenException("You are not authorized to access this confidential case.");
  }

  async list(userId: string, status?: string) {
    const keys = await this.permissions(userId);
    // Mirrors internalAccess, plus each account's own cases.
    const where: any = { OR: [{ reporterId: userId }, { subjectId: userId }, { assignedToId: userId }] };
    const majors = { in: ["MAJOR", "CRITICAL"] };
    if (keys.has("discipline.oversight")) where.OR.push({ status: { not: "CLOSED" } });
    if (keys.has("discipline.command.review")) where.OR.push({ severity: majors });
    if (keys.has("discipline.assign")) where.OR.push({ assignedToId: null, status: { notIn: ["CLOSED", "DISMISSED"] } });
    if (keys.has("discipline.decide")) where.OR.push({ severity: { notIn: majors.in }, status: { in: ["FOR_DECISION", "ESCALATED"] } });
    if (keys.has("discipline.close")) where.OR.push({ status: { in: ["DECIDED", "RESOLVED", "DISMISSED"] } });
    if (keys.has("discipline.appeal.review")) where.OR.push({ status: "APPEALED" });
    if (status && Object.values(DisciplineCaseStatus).includes(status as DisciplineCaseStatus)) where.status = status;
    return this.prisma.disciplineCase.findMany({
      where, orderBy: { updatedAt: "desc" }, take: 100,
      select: { id: true, caseNumber: true, subjectType: true, severity: true, category: true, status: true, incidentAt: true, createdAt: true, updatedAt: true,
        subject: { select: { id: true, robloxUsername: true, displayName: true } },
        assignee: { select: { id: true, robloxUsername: true, displayName: true } } },
    });
  }

  // Name lookups, so nobody has to paste account IDs.
  accounts(query: string) {
    if (query.length < 2) return Promise.resolve([]);
    return this.prisma.user.findMany({
      where: { status: { not: "DISABLED" }, OR: [{ displayName: { contains: query, mode: "insensitive" } }, { robloxUsername: { contains: query, mode: "insensitive" } }] },
      select: { id: true, displayName: true, robloxUsername: true }, orderBy: { displayName: "asc" }, take: 20,
    });
  }

  investigators() {
    return this.prisma.user.findMany({
      where: { status: "ACTIVE", roles: { some: { role: { permissions: { some: { permission: { key: "discipline.investigate" } } } } } } },
      select: { id: true, displayName: true, robloxUsername: true }, orderBy: { displayName: "asc" }, take: 100,
    });
  }

  async submitForDecision(id: string, actorId: string) {
    const record = await this.getCase(id);
    const keys = await this.assertAccess(record, actorId);
    if (record.subjectId === actorId || record.reporterId === actorId || (record.assignedToId !== actorId && !keys.has("discipline.oversight"))) {
      throw new ForbiddenException("Only the assigned investigator may send a case for decision.");
    }
    if (record.status !== "INVESTIGATION") throw new ConflictException("Record an investigation note before sending the case for decision.");
    await this.prisma.disciplineCase.update({ where: { id }, data: { status: "FOR_DECISION", events: { create: { actorId, action: "SENT_FOR_DECISION", notes: "Investigation completed." } } } });
    await this.prisma.auditEvent.create({ data: { actorId, action: "DISCIPLINE_CASE_SENT_FOR_DECISION", targetType: "DisciplineCase", targetId: id } });
    return { id, status: "FOR_DECISION" };
  }

  async detail(id: string, userId: string) {
    const record = await this.getCase(id);
    const keys = await this.assertAccess(record, userId);
    const isSubject = record.subjectId === userId;
    const isReporter = record.reporterId === userId;
    // Subjects and referring users receive a limited status view, never internal
    // investigation notes, reporter identity, evidence metadata, or deliberations.
    if (isSubject || isReporter) {
      return {
        id: record.id,
        caseNumber: record.caseNumber,
        subjectType: record.subjectType,
        severity: record.severity,
        category: record.category,
        description: record.description,
        incidentAt: record.incidentAt,
        status: record.status,
        decisionOutcome: record.decisionOutcome,
        decisionRationale: record.decidedAt ? record.decisionRationale : null,
        decidedAt: record.decidedAt,
        resolvedAt: record.resolvedAt,
        closedAt: record.closedAt,
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
        hearings: (record.hearings ?? []).map((hearing) => ({
          id: hearing.id, scheduledAt: hearing.scheduledAt, location: hearing.location,
          agenda: hearing.agenda, status: hearing.status, outcome: hearing.outcome,
          completedAt: hearing.completedAt,
        })),
        appeals: isSubject
          ? record.appeals.filter((appeal) => appeal.submittedById === userId).map((appeal) => ({
              id: appeal.id,
              reason: appeal.reason,
              status: appeal.status,
              reviewNotes: appeal.reviewNotes,
              submittedAt: appeal.submittedAt,
              reviewedAt: appeal.reviewedAt,
            }))
          : [],
      };
    }
    return { ...record, actions: this.actions(record, userId, keys) };
  }

  // What this viewer can do now, so the screen only offers actions that will work.
  private actions(record: CaseAccess, userId: string, keys: Set<string>) {
    const status: string = record.status;
    const major = record.severity === "MAJOR" || record.severity === "CRITICAL";
    const assigned = record.assignedToId === userId;
    const open = !["CLOSED", "DISMISSED"].includes(status);
    const decidable = ["INVESTIGATION", "FOR_DECISION", "ESCALATED"].includes(status) && !assigned && keys.has(major ? "discipline.command.decide" : "discipline.decide");
    return {
      assign: open && keys.has("discipline.assign"),
      investigate: ["UNDER_REVIEW", "INVESTIGATION"].includes(status) && (assigned || keys.has("discipline.oversight")),
      sendForDecision: status === "INVESTIGATION" && (assigned || keys.has("discipline.oversight")),
      evidence: open && (assigned || keys.has("discipline.oversight")),
      hearing: !["CLOSED", "DISMISSED", "RESOLVED", "DECIDED"].includes(status) && (assigned || keys.has("discipline.oversight") || (major && keys.has("discipline.command.review"))),
      decide: decidable,
      reviewAppeal: status === "APPEALED" && keys.has("discipline.appeal.review") && !assigned,
      close: ["DECIDED", "RESOLVED", "DISMISSED"].includes(status) && keys.has("discipline.close"),
    };
  }

  private async assertHearingAuthority(caseId: string, actorId: string) {
    const [record, keys] = await Promise.all([
      this.prisma.disciplineCase.findUnique({ where: { id: caseId }, select: { assignedToId: true, subjectId: true, reporterId: true, severity: true } }),
      this.permissions(actorId),
    ]);
    if (!record) throw new NotFoundException("Discipline case not found.");
    if (record.subjectId === actorId || record.reporterId === actorId) {
      throw new ForbiddenException("The subject and reporting party cannot administer a hearing.");
    }
    const commandMajor = keys.has("discipline.command.review") && (record.severity === "MAJOR" || record.severity === "CRITICAL");
    if (record.assignedToId !== actorId && !commandMajor && !keys.has("discipline.oversight")) {
      throw new ForbiddenException("Only the assigned case officer or authorized School Command/ODPA oversight may administer hearings.");
    }
  }

  async scheduleHearing(caseId: string, dto: { scheduledAt: string; location?: string; agenda: string }, actorId: string) {
    await this.assertHearingAuthority(caseId, actorId);
    const record = await this.prisma.disciplineCase.findUnique({ where: { id: caseId }, select: { id: true, caseNumber: true, subjectId: true, status: true } });
    if (!record) throw new NotFoundException("Discipline case not found.");
    if (["CLOSED", "DISMISSED", "RESOLVED", "DECIDED"].includes(record.status)) {
      throw new ConflictException("A hearing cannot be scheduled for a closed or decided case.");
    }
    const scheduledAt = new Date(dto.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now()) {
      throw new BadRequestException("Hearing date must be a valid future date.");
    }
    if (dto.agenda.trim().length < 10) throw new BadRequestException("Hearing agenda must contain at least 10 characters.");
    const hearing = await this.prisma.$transaction(async (tx) => {
      const created = await tx.disciplineHearing.create({
        data: { caseId, scheduledAt, location: dto.location?.trim() || null, agenda: dto.agenda.trim(), createdById: actorId },
      });
      await tx.disciplineCaseEvent.create({
        data: { caseId, actorId, action: "HEARING_SCHEDULED", notes: "A conduct hearing was scheduled.", metadata: { hearingId: created.id, scheduledAt: scheduledAt.toISOString() } },
      });
      await tx.auditEvent.create({
        data: { actorId, action: "DISCIPLINE_HEARING_SCHEDULED", targetType: "DisciplineHearing", targetId: created.id, metadata: { caseId, scheduledAt: scheduledAt.toISOString() } },
      });
      return created;
    });
    await this.notifications?.notify({
      userId: record.subjectId, type: NotificationType.DISCIPLINE_UPDATE,
      title: "Conduct hearing scheduled",
      message: "A conduct hearing has been scheduled for case " + record.caseNumber + ". Sign in to review the notice.",
      href: "/candidate/discipline",
      metadata: { caseId, hearingId: hearing.id },
    });
    return hearing;
  }

  async updateHearing(hearingId: string, dto: { status: "COMPLETED" | "ADJOURNED" | "CANCELLED"; outcome?: string; notes?: string }, actorId: string) {
    const hearing = await this.prisma.disciplineHearing.findUnique({
      where: { id: hearingId },
      include: { disciplineCase: { select: { id: true, caseNumber: true, subjectId: true, status: true } } },
    });
    if (!hearing) throw new NotFoundException("Discipline hearing not found.");
    await this.assertHearingAuthority(hearing.caseId, actorId);
    if (hearing.status !== "SCHEDULED") throw new ConflictException("Only scheduled hearings may be updated.");
    if (dto.status === "COMPLETED" && (dto.outcome?.trim().length ?? 0) < 10) {
      throw new BadRequestException("A completed hearing requires an outcome of at least 10 characters.");
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.disciplineHearing.update({
        where: { id: hearingId },
        data: {
          status: dto.status, outcome: dto.outcome?.trim() || null, notes: dto.notes?.trim() || null,
          completedAt: dto.status === "COMPLETED" ? new Date() : null,
        },
      });
      await tx.disciplineCaseEvent.create({
        data: { caseId: hearing.caseId, actorId, action: "HEARING_" + dto.status, notes: dto.notes?.trim() || null, metadata: { hearingId, outcome: dto.outcome?.trim() || null } },
      });
      await tx.auditEvent.create({
        data: { actorId, action: "DISCIPLINE_HEARING_UPDATED", targetType: "DisciplineHearing", targetId: hearingId, metadata: { caseId: hearing.caseId, status: dto.status } },
      });
      return saved;
    });
    await this.notifications?.notify({
      userId: hearing.disciplineCase.subjectId, type: NotificationType.DISCIPLINE_UPDATE,
      title: "Conduct hearing updated",
      message: "The hearing for case " + hearing.disciplineCase.caseNumber + " has been updated. Sign in to review the notice.",
      href: "/candidate/discipline",
      metadata: { caseId: hearing.caseId, hearingId, status: dto.status },
    });
    return updated;
  }

  async report(dto: CreateDisciplineCaseDto, reporterId: string) {
    const subject = await this.prisma.user.findUnique({ where: { id: dto.subjectId } });
    if (!subject || subject.status === "DISABLED") throw new NotFoundException("Subject account not found or disabled.");
    const caseNumber = `ODPA-${new Date().getUTCFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`;
    const record = await this.prisma.disciplineCase.create({
      data: {
        caseNumber, subjectId: dto.subjectId, reporterId, subjectType: dto.subjectType,
        severity: dto.severity, category: dto.category.trim(), description: dto.description.trim(),
        incidentAt: new Date(dto.incidentAt),
        status: "REPORTED",
        events: { create: { actorId: reporterId, action: "CASE_REPORTED", notes: "Incident report submitted." } },
      },
    });
    await this.prisma.auditEvent.create({ data: { actorId: reporterId, action: "DISCIPLINE_CASE_REPORTED", targetType: "DisciplineCase", targetId: record.id, metadata: { caseNumber, severity: dto.severity } } });
    // No case detail in the notice; only those with triage access can open it.
    await this.notifications?.notifyRoles(["DISCIPLINARY_OFFICER"], {
      type: NotificationType.DISCIPLINE_UPDATE, title: "New incident report",
      message: "A confidential incident report is waiting for assignment.", href: "/staff/discipline",
    });
    return record;
  }

  async assign(id: string, assigneeId: string, actorId: string) {
    const record = await this.getCase(id);
    await this.assertAccess(record, actorId);
    const actorPermissions = await this.permissions(actorId);
    if (!actorPermissions.has("discipline.assign")) throw new ForbiddenException();
    if (record.status === "CLOSED" || record.status === "DISMISSED") throw new ConflictException("Closed or dismissed cases cannot be assigned.");
    if (assigneeId === record.subjectId || assigneeId === record.reporterId) throw new BadRequestException("The subject or reporting party cannot investigate this case.");
    const assignee = await this.prisma.user.findUnique({ where: { id: assigneeId }, include: { roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } } } });
    const canInvestigate = assignee?.roles.some((r) => r.role.permissions.some((p) => p.permission.key === "discipline.investigate"));
    if (!assignee || assignee.status !== "ACTIVE" || !canInvestigate) throw new BadRequestException("Assignee must be an active account with investigation permission.");
    const updated = await this.prisma.disciplineCase.update({ where: { id }, data: {
      assignedToId: assigneeId, status: record.status === "REPORTED" ? "UNDER_REVIEW" : record.status,
      events: { create: { actorId, action: "CASE_ASSIGNED", notes: "Case assigned to an ODPA investigator.", metadata: { assigneeId } } },
    } });
    await this.notifications?.notify({
      userId: assigneeId,
      type: NotificationType.STAFF_ASSIGNMENT,
      title: "Discipline case assigned",
      message: "A confidential discipline case has been assigned to your ODPA work queue.",
      href: "/staff/discipline",
    });
    return updated;
  }

  async addInvestigationNote(id: string, notes: string, actorId: string) {
    if (notes.trim().length < 3) throw new BadRequestException("Investigation notes are required.");
    const record = await this.getCase(id);
    const keys = await this.assertAccess(record, actorId);
    if (record.subjectId === actorId || record.reporterId === actorId) throw new ForbiddenException("The subject and reporting party cannot investigate the case.");
    if (record.assignedToId !== actorId && !keys.has("discipline.oversight")) throw new ForbiddenException("Only the assigned investigator may add investigation notes.");
    if (!["UNDER_REVIEW", "INVESTIGATION"].includes(record.status)) throw new ConflictException("This case is not in an investigation stage.");
    return this.prisma.disciplineCase.update({ where: { id }, data: {
      status: "INVESTIGATION",
      events: { create: { actorId, action: "INVESTIGATION_NOTE_ADDED", notes: notes.trim() } },
    } });
  }

  async decide(id: string, dto: DecideDisciplineCaseDto, actorId: string) {
    const record = await this.getCase(id);
    const keys = await this.assertAccess(record, actorId);
    if (!["INVESTIGATION", "FOR_DECISION", "ESCALATED"].includes(record.status)) throw new ConflictException("Case must be investigated or escalated before a decision.");
    const major = record.severity === "MAJOR" || record.severity === "CRITICAL";
    if (major && !keys.has("discipline.command.decide")) throw new ForbiddenException("Major and critical cases require School Command decision authority.");
    if (!major && !keys.has("discipline.decide")) throw new ForbiddenException("ODPA decision authority is required for this case.");
    if (record.assignedToId === actorId || record.reporterId === actorId || record.subjectId === actorId) throw new ForbiddenException("The investigator, reporting party, or subject cannot decide the same case.");
    const decision = await this.prisma.$transaction(async (tx) => {
      const decision = await tx.disciplineDecision.create({ data: { caseId: id, decidedById: actorId, outcome: dto.outcome.trim(), rationale: dto.rationale.trim() } });
      await tx.disciplineCase.update({ where: { id }, data: { status: "DECIDED", decisionOutcome: dto.outcome.trim(), decisionRationale: dto.rationale.trim(), decidedById: actorId, decidedAt: new Date(),
        events: { create: { actorId, action: "DECISION_ISSUED", notes: dto.rationale.trim(), metadata: { outcome: dto.outcome.trim(), decisionId: decision.id } } } } });
      await tx.auditEvent.create({ data: { actorId, action: "DISCIPLINE_DECISION_ISSUED", targetType: "DisciplineCase", targetId: id, metadata: { outcome: dto.outcome.trim() } } });
      return decision;
    });
    await this.notifications?.notify({
      userId: record.subjectId,
      type: NotificationType.DISCIPLINE_UPDATE,
      title: "Discipline case update",
      message: "A decision has been recorded on a case involving your account. Sign in to review the notice.",
      href: "/notifications",
    });
    return decision;
  }

  async dismiss(id: string, rationale: string, actorId: string) {
    if (rationale.trim().length < 10) throw new BadRequestException("A dismissal rationale of at least 10 characters is required.");
    const record = await this.getCase(id);
    const keys = await this.assertAccess(record, actorId);
    if (!["INVESTIGATION", "FOR_DECISION", "ESCALATED"].includes(record.status)) {
      throw new ConflictException("A case must be investigated or escalated before dismissal.");
    }
    const major = record.severity === "MAJOR" || record.severity === "CRITICAL";
    if (major && !keys.has("discipline.command.decide")) {
      throw new ForbiddenException("Major and critical case dismissals require School Command authority.");
    }
    if (!major && !keys.has("discipline.decide")) {
      throw new ForbiddenException("ODPA decision authority is required to dismiss this case.");
    }
    if (record.assignedToId === actorId || record.reporterId === actorId || record.subjectId === actorId) {
      throw new ForbiddenException("The investigator, reporting party, or subject cannot decide or dismiss the same case.");
    }
    const decision = await this.prisma.$transaction(async (tx) => {
      const decision = await tx.disciplineDecision.create({
        data: { caseId: id, decidedById: actorId, outcome: "DISMISSED", rationale: rationale.trim() },
      });
      await tx.disciplineCase.update({
        where: { id },
        data: {
          status: "DISMISSED",
          decisionOutcome: "DISMISSED",
          decisionRationale: rationale.trim(),
          decidedById: actorId,
          decidedAt: new Date(),
          events: { create: { actorId, action: "CASE_DISMISSED", notes: rationale.trim(), metadata: { decisionId: decision.id } } },
        },
      });
      await tx.auditEvent.create({
        data: { actorId, action: "DISCIPLINE_CASE_DISMISSED", targetType: "DisciplineCase", targetId: id },
      });
      return decision;
    });
    await this.notifications?.notify({
      userId: record.subjectId,
      type: NotificationType.DISCIPLINE_UPDATE,
      title: "Discipline case update",
      message: "A case involving your account has been dismissed. Sign in to review the notice.",
      href: "/notifications",
    });
    return decision;
  }

  async appeal(id: string, reason: string, actorId: string) {
    const record = await this.getCase(id);
    if (record.subjectId !== actorId) throw new ForbiddenException("Only the subject may submit an appeal.");
    if (record.status !== "DECIDED") throw new ConflictException("Only a decided case may be appealed.");
    return this.prisma.$transaction(async (tx) => {
      const appeal = await tx.disciplineAppeal.create({ data: { caseId: id, submittedById: actorId, reason: reason.trim() } });
      await tx.disciplineCase.update({ where: { id }, data: { status: "APPEALED", events: { create: { actorId, action: "APPEAL_SUBMITTED", notes: reason.trim() } } } });
      return appeal;
    });
  }

  async reviewAppeal(appealId: string, dto: ReviewAppealDto, actorId: string) {
    const appeal = await this.prisma.disciplineAppeal.findUnique({ where: { id: appealId }, include: { case: true } });
    if (!appeal) throw new NotFoundException("Appeal not found.");
    const keys = await this.permissions(actorId);
    if (!keys.has("discipline.appeal.review")) throw new ForbiddenException();
    if (appeal.case.decidedById === actorId || appeal.case.assignedToId === actorId || appeal.case.reporterId === actorId || appeal.submittedById === actorId) throw new ForbiddenException("Appeal reviewer must be independent from the original case.");
    if (appeal.status !== "SUBMITTED" && appeal.status !== "UNDER_REVIEW") throw new ConflictException("This appeal has already been reviewed.");
    const caseId = appeal.caseId;
    const caseSubjectId = appeal.case.subjectId;
    const updated = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.disciplineAppeal.update({ where: { id: appealId }, data: { reviewerId: actorId, status: dto.status, reviewNotes: dto.reviewNotes.trim(), reviewedAt: new Date() } });
      await tx.disciplineCase.update({ where: { id: caseId }, data: { status: dto.status === "REJECTED" || dto.status === "UPHELD" ? "RESOLVED" : "DECIDED",
        events: { create: { actorId, action: "APPEAL_REVIEWED", notes: dto.reviewNotes.trim(), metadata: { appealStatus: dto.status } } } } });
      return updated;
    });
    await this.notifications?.notify({
      userId: caseSubjectId,
      type: NotificationType.DISCIPLINE_UPDATE,
      title: "Appeal review completed",
      message: "Your disciplinary appeal has been reviewed. Sign in to view the recorded outcome.",
      href: "/notifications",
    });
    return updated;
  }

  async uploadEvidence(
    id: string,
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
    description: string | undefined,
    actorId: string,
  ) {
    if (!file || !file.buffer?.length) throw new BadRequestException("An evidence file is required.");
    if (file.size > 5 * 1024 * 1024) throw new BadRequestException("Evidence files must be 5 MB or smaller.");
    const signatures: Record<string, (buffer: Buffer) => boolean> = {
      "application/pdf": (buffer) => buffer.subarray(0, 5).toString("ascii") === "%PDF-",
      "image/jpeg": (buffer) => buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff,
      "image/png": (buffer) => buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    };
    const verifySignature = signatures[file.mimetype];
    if (!verifySignature || !verifySignature(file.buffer)) {
      throw new BadRequestException("Evidence must be a valid PDF, JPEG, or PNG file with a matching file signature.");
    }
    const record = await this.getCase(id);
    const keys = await this.assertAccess(record, actorId);
    if (record.subjectId === actorId || record.reporterId === actorId || (record.assignedToId !== actorId && !keys.has("discipline.oversight"))) {
      throw new ForbiddenException("Only the assigned investigator or authorized ODPA oversight may upload evidence.");
    }
    if (["CLOSED", "DISMISSED"].includes(record.status)) throw new ConflictException("Evidence cannot be added to a closed or dismissed case.");
    const label = file.originalname.replace(/[\\/\\r\\n\\0]/g, "_").slice(0, 180) || "evidence";
    const evidence = await this.prisma.disciplineEvidence.create({
      data: {
        caseId: id,
        uploadedById: actorId,
        label,
        storageKey: `database:${randomUUID()}`,
        content: new Uint8Array(file.buffer),
        mimeType: file.mimetype,
        sizeBytes: file.size,
        description: description?.trim().slice(0, 2000) || null,
      },
      select: { id: true, caseId: true, label: true, mimeType: true, sizeBytes: true, description: true, createdAt: true },
    });
    await this.prisma.disciplineCaseEvent.create({
      data: { caseId: id, actorId, action: "EVIDENCE_UPLOADED", notes: "Private evidence attachment uploaded.", metadata: { evidenceId: evidence.id, mimeType: evidence.mimeType, sizeBytes: evidence.sizeBytes } },
    });
    await this.prisma.auditEvent.create({
      data: { actorId, action: "DISCIPLINE_EVIDENCE_UPLOADED", targetType: "DisciplineCase", targetId: id, metadata: { evidenceId: evidence.id, sizeBytes: evidence.sizeBytes } },
    });
    return evidence;
  }

  async downloadEvidence(id: string, evidenceId: string, actorId: string) {
    const record = await this.getCase(id);
    const keys = await this.assertAccess(record, actorId);
    if (!this.internalAccess(record, actorId, keys)) throw new ForbiddenException("Evidence is restricted to authorized case personnel.");
    const evidence = await this.prisma.disciplineEvidence.findFirst({
      where: { id: evidenceId, caseId: id },
      select: { id: true, label: true, mimeType: true, sizeBytes: true, content: true },
    });
    if (!evidence || !evidence.content) throw new NotFoundException("Evidence attachment not found.");
    return evidence;
  }

  async close(id: string, notes: string, actorId: string) {
    const record = await this.getCase(id);
    const keys = await this.assertAccess(record, actorId);
    if (!keys.has("discipline.close")) throw new ForbiddenException();
    if (!["DECIDED", "RESOLVED", "DISMISSED"].includes(record.status)) throw new ConflictException("Only decided, resolved, or dismissed cases may be closed.");
    if (notes.trim().length < 3) throw new BadRequestException("Closure notes are required.");
    const updated = await this.prisma.disciplineCase.update({ where: { id }, data: { status: "CLOSED", closedAt: new Date(),
      events: { create: { actorId, action: "CASE_CLOSED", notes: notes.trim() } } } });
    await this.notifications?.notify({
      userId: record.subjectId,
      type: NotificationType.DISCIPLINE_UPDATE,
      title: "Discipline case closed",
      message: "A case involving your account has been closed. Sign in to review the available notice.",
      href: "/notifications",
    });
    return updated;
  }
}
