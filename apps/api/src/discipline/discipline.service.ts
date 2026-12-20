import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../prisma/prisma.service";
import { assertDecisionSanction, canTransitionCase, CaseStatus } from "./discipline-workflow";

const staffInclude = {
  cadet: { select: { id: true, displayName: true, robloxUsername: true, cadetRecord: { select: { cadetNumber: true, status: true, batch: { select: { code: true, name: true } } } } } },
  reportedBy: { select: { id: true, displayName: true, robloxUsername: true } },
  assignedOfficer: { select: { id: true, displayName: true, robloxUsername: true } },
  decidedBy: { select: { id: true, displayName: true } },
  appeals: { include: { submittedBy: { select: { id: true, displayName: true, robloxUsername: true } }, reviewer: { select: { id: true, displayName: true } } }, orderBy: { createdAt: "desc" as const } },
  hearings: { include: { createdBy: { select: { id: true, displayName: true } } }, orderBy: { scheduledAt: "asc" as const } },
};

@Injectable()
export class DisciplineService {
  constructor(private readonly prisma: PrismaService) {}


  private async assertAssignedOfficerOrSuperintendent(caseId: string, actorId: string) {
    const [row, actor] = await Promise.all([
      this.prisma.disciplineCase.findUnique({ where: { id: caseId }, select: { assignedOfficerId: true } }),
      this.prisma.user.findUnique({ where: { id: actorId }, include: { roles: { include: { role: { select: { key: true } } } } } }),
    ]);
    if (!row || !actor) throw new NotFoundException("Disciplinary case not found.");
    const roleKeys = actor.roles.map(({ role }) => role.key);
    if (roleKeys.some(key => ["SUPER_ADMIN", "OCS_SUPERINTENDENT"].includes(key))) return;
    if (row.assignedOfficerId !== actorId) throw new BadRequestException("Only the assigned disciplinary officer or OCS Superintendent may perform this action.");
  }

  async scheduleHearing(id: string, dto: { scheduledAt: string; location?: string; agenda: string }, actorId: string) {
    await this.assertAssignedOfficerOrSuperintendent(id, actorId);
    const row = await this.prisma.disciplineCase.findUnique({ where: { id }, include: { cadet: { select: { id: true } } } });
    if (!row) throw new NotFoundException("Disciplinary case not found.");
    if (!["UNDER_REVIEW", "HEARING"].includes(row.status)) throw new ConflictException("A hearing can only be scheduled while a case is under review or hearing.");
    const scheduledAt = new Date(dto.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime()) || scheduledAt.getTime() < Date.now() - 60_000) throw new BadRequestException("Hearing date must be a valid future date.");
    const hearing = await this.prisma.$transaction(async tx => {
      const created = await tx.disciplineHearing.create({ data: { caseId: id, scheduledAt, location: dto.location?.trim() || null, agenda: dto.agenda.trim(), createdById: actorId } });
      await tx.notification.create({ data: { userId: row.cadet.id, title: "Disciplinary hearing scheduled", message: `A hearing has been scheduled for case ${row.caseNumber} on ${scheduledAt.toISOString()}.`, category: "DISCIPLINE", link: "/candidate/discipline" } });
      await tx.auditEvent.create({ data: { actorId, action: "DISCIPLINE_HEARING_SCHEDULED", targetType: "DisciplineHearing", targetId: created.id, metadata: { caseId: id, scheduledAt: scheduledAt.toISOString() } } });
      return created;
    });
    return hearing;
  }

  async updateHearing(id: string, dto: { status: "COMPLETED" | "ADJOURNED" | "CANCELLED"; outcome?: string; notes?: string }, actorId: string) {
    const hearing = await this.prisma.disciplineHearing.findUnique({ where: { id }, include: { disciplineCase: { select: { id: true, cadetId: true, caseNumber: true } } } });
    if (!hearing) throw new NotFoundException("Disciplinary hearing not found.");
    await this.assertAssignedOfficerOrSuperintendent(hearing.caseId, actorId);
    if (hearing.status !== "SCHEDULED") throw new ConflictException("Only a scheduled hearing can be updated.");
    if (dto.status === "COMPLETED" && !dto.outcome?.trim()) throw new BadRequestException("A hearing outcome is required when marking it completed.");
    const updated = await this.prisma.$transaction(async tx => {
      const saved = await tx.disciplineHearing.update({ where: { id }, data: { status: dto.status, outcome: dto.outcome?.trim() || null, notes: dto.notes?.trim() || null, completedAt: dto.status === "COMPLETED" ? new Date() : null } });
      await tx.notification.create({ data: { userId: hearing.disciplineCase.cadetId, title: "Disciplinary hearing updated", message: `The hearing for case ${hearing.disciplineCase.caseNumber} is now ${dto.status.toLowerCase()}.`, category: "DISCIPLINE", link: "/candidate/discipline" } });
      await tx.auditEvent.create({ data: { actorId, action: "DISCIPLINE_HEARING_UPDATED", targetType: "DisciplineHearing", targetId: id, metadata: { caseId: hearing.caseId, status: dto.status, outcome: dto.outcome?.trim() || null } } });
      return saved;
    });
    return updated;
  }

  cases(q = "", status?: string) {
    return this.prisma.disciplineCase.findMany({
      where: {
        ...(status ? { status: status as never } : {}),
        ...(q ? { OR: [
          { caseNumber: { contains: q, mode: "insensitive" } },
          { title: { contains: q, mode: "insensitive" } },
          { category: { contains: q, mode: "insensitive" } },
          { cadet: { OR: [{ displayName: { contains: q, mode: "insensitive" } }, { robloxUsername: { contains: q, mode: "insensitive" } }] } },
        ] } : {}),
      },
      include: staffInclude,
      orderBy: [{ createdAt: "desc" }],
      take: 200,
    });
  }

  async caseById(id: string) {
    const row = await this.prisma.disciplineCase.findUnique({ where: { id }, include: staffInclude });
    if (!row) throw new NotFoundException("Disciplinary case not found.");
    return row;
  }

  async createCase(dto: { cadetId: string; title: string; category: string; description: string; incidentAt: string; severity?: "MINOR" | "MODERATE" | "MAJOR" | "CRITICAL" }, actorId: string) {
    const cadet = await this.prisma.user.findUnique({ where: { id: dto.cadetId }, include: { cadetRecord: true } });
    if (!cadet || !cadet.cadetRecord || cadet.cadetRecord.status === "DISMISSED" || cadet.cadetRecord.status === "GRADUATED") {
      throw new NotFoundException("An active officer-cadet record is required to open a disciplinary case.");
    }
    const incidentAt = new Date(dto.incidentAt);
    if (Number.isNaN(incidentAt.getTime()) || incidentAt.getTime() > Date.now() + 5 * 60_000) throw new BadRequestException("Incident date must be valid and cannot be in the future.");
    const caseNumber = `OCS-DIS-${new Date().getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`;
    const row = await this.prisma.disciplineCase.create({
      data: { caseNumber, cadetId: dto.cadetId, reportedById: actorId, title: dto.title.trim(), category: dto.category.trim(), description: dto.description.trim(), incidentAt, severity: dto.severity ?? "MINOR" },
      include: staffInclude,
    });
    await this.prisma.auditEvent.create({ data: { actorId, action: "DISCIPLINE_CASE_REPORTED", targetType: "DisciplineCase", targetId: row.id, metadata: { caseNumber, cadetId: dto.cadetId, severity: row.severity } } });
    return row;
  }

  async assign(id: string, officerId: string, actorId: string) {
    const row = await this.prisma.disciplineCase.findUnique({ where: { id } });
    if (!row) throw new NotFoundException("Disciplinary case not found.");
    if (["DECIDED", "APPEALED", "CLOSED"].includes(row.status)) throw new ConflictException("A case cannot be reassigned after a decision.");
    const officer = await this.prisma.user.findUnique({ where: { id: officerId }, include: { roles: { include: { role: { select: { key: true } } } } } });
    const eligible = officer?.status === "ACTIVE" && officer.roles.some(({ role }) => ["DISCIPLINARY_OFFICER", "OCS_SUPERINTENDENT", "SUPER_ADMIN"].includes(role.key));
    if (!officer || !eligible) throw new BadRequestException("Assign the case to an active disciplinary officer or authorized superintendent.");
    const updated = await this.prisma.disciplineCase.update({ where: { id }, data: { assignedOfficerId: officerId }, include: staffInclude });
    await this.prisma.auditEvent.create({ data: { actorId, action: "DISCIPLINE_CASE_ASSIGNED", targetType: "DisciplineCase", targetId: id, metadata: { officerId } } });
    return updated;
  }

  async updateStatus(id: string, status: "UNDER_REVIEW" | "HEARING" | "CLOSED", actorId: string) {
    await this.assertAssignedOfficerOrSuperintendent(id, actorId);
    const row = await this.prisma.disciplineCase.findUnique({ where: { id } });
    if (!row) throw new NotFoundException("Disciplinary case not found.");
    if (!canTransitionCase(row.status as CaseStatus, status)) throw new ConflictException(`Invalid case transition: ${row.status} → ${status}.`);
    if (status === "CLOSED" && row.status !== "DECIDED" && row.status !== "APPEALED") throw new ConflictException("A case must be decided before it can be closed.");
    const updated = await this.prisma.disciplineCase.update({ where: { id }, data: { status, ...(status === "CLOSED" ? { closedAt: new Date() } : {}) }, include: staffInclude });
    await this.prisma.auditEvent.create({ data: { actorId, action: "DISCIPLINE_CASE_STATUS_CHANGED", targetType: "DisciplineCase", targetId: id, metadata: { from: row.status, to: status } } });
    return updated;
  }

  async decide(id: string, dto: { sanctionType: "NO_ACTION" | "WARNING" | "RESTRICTION" | "SUSPENSION" | "DISMISSAL"; sanctionDetails?: string; sanctionStartsAt?: string; sanctionEndsAt?: string; decisionNotes: string }, actorId: string) {
    await this.assertAssignedOfficerOrSuperintendent(id, actorId);
    const row = await this.prisma.disciplineCase.findUnique({ where: { id } });
    if (!row) throw new NotFoundException("Disciplinary case not found.");
    if (!["UNDER_REVIEW", "HEARING", "APPEALED"].includes(row.status)) throw new ConflictException("Move the case to review or hearing before issuing a decision.");
    try { assertDecisionSanction(dto.sanctionType, dto.sanctionDetails); } catch (error) { throw new BadRequestException(error instanceof Error ? error.message : "Invalid sanction."); }
    const start = dto.sanctionStartsAt ? new Date(dto.sanctionStartsAt) : null;
    const end = dto.sanctionEndsAt ? new Date(dto.sanctionEndsAt) : null;
    if (start && Number.isNaN(start.getTime()) || end && Number.isNaN(end.getTime())) throw new BadRequestException("Sanction dates must be valid.");
    if (start && end && end < start) throw new BadRequestException("Sanction end date cannot be before its start date.");
    const updated = await this.prisma.disciplineCase.update({ where: { id }, data: {
      status: "DECIDED", sanctionType: dto.sanctionType, sanctionDetails: dto.sanctionDetails?.trim() || null,
      sanctionStartsAt: start, sanctionEndsAt: end, decisionNotes: dto.decisionNotes.trim(), decidedById: actorId, decidedAt: new Date(), closedAt: null,
    }, include: staffInclude });
    await this.prisma.auditEvent.create({ data: { actorId, action: "DISCIPLINE_CASE_DECIDED", targetType: "DisciplineCase", targetId: id, metadata: { sanctionType: dto.sanctionType } } });
    return updated;
  }

  async appeal(id: string, grounds: string, actorId: string) {
    const row = await this.prisma.disciplineCase.findUnique({ where: { id }, include: { appeals: { where: { status: "PENDING" } } } });
    if (!row) throw new NotFoundException("Disciplinary case not found.");
    if (row.cadetId !== actorId) throw new NotFoundException("Disciplinary case not found.");
    if (row.status !== "DECIDED") throw new ConflictException("Only a decided case may be appealed.");
    if (row.appeals.length) throw new ConflictException("An appeal is already pending for this case.");
    const result = await this.prisma.$transaction(async (tx) => {
      const appeal = await tx.disciplineAppeal.create({ data: { caseId: id, submittedById: actorId, grounds: grounds.trim() } });
      await tx.disciplineCase.update({ where: { id }, data: { status: "APPEALED" } });
      await tx.auditEvent.create({ data: { actorId, action: "DISCIPLINE_APPEAL_SUBMITTED", targetType: "DisciplineCase", targetId: id, metadata: { appealId: appeal.id } } });
      return appeal;
    });
    return result;
  }

  async reviewAppeal(id: string, dto: { status: "ACCEPTED" | "DENIED"; response: string }, actorId: string) {
    const appeal = await this.prisma.disciplineAppeal.findUnique({ where: { id }, include: { disciplineCase: true } });
    if (!appeal) throw new NotFoundException("Disciplinary appeal not found.");
    const reviewer = await this.prisma.user.findUnique({ where: { id: actorId }, include: { roles: { include: { role: { select: { key: true } } } } } });
    if (!reviewer?.roles.some(({ role }) => ["SUPER_ADMIN", "OCS_SUPERINTENDENT"].includes(role.key))) throw new BadRequestException("Appeals must be reviewed by the OCS Superintendent or Super Administrator.");
    if (appeal.status !== "PENDING") throw new ConflictException("This appeal has already been reviewed.");
    const result = await this.prisma.$transaction(async (tx) => {
      const reviewed = await tx.disciplineAppeal.update({ where: { id }, data: { status: dto.status, response: dto.response.trim(), reviewerId: actorId, reviewedAt: new Date() } });
      await tx.disciplineCase.update({ where: { id: appeal.caseId }, data: {
        status: "DECIDED",
        ...(dto.status === "ACCEPTED" ? { sanctionType: "NO_ACTION", sanctionDetails: "Original decision set aside following an accepted appeal.", sanctionStartsAt: null, sanctionEndsAt: null } : {}),
      } });
      await tx.auditEvent.create({ data: { actorId, action: "DISCIPLINE_APPEAL_REVIEWED", targetType: "DisciplineAppeal", targetId: id, metadata: { caseId: appeal.caseId, outcome: dto.status } } });
      return reviewed;
    });
    return result;
  }

  mine(userId: string) {
    return this.prisma.disciplineCase.findMany({
      where: { cadetId: userId },
      select: {
        id: true, caseNumber: true, title: true, category: true, incidentAt: true, severity: true, status: true,
        sanctionType: true, sanctionDetails: true, sanctionStartsAt: true, sanctionEndsAt: true, decidedAt: true, closedAt: true, createdAt: true,
        appeals: { select: { id: true, grounds: true, status: true, response: true, reviewedAt: true, createdAt: true }, orderBy: { createdAt: "desc" } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
  }
}
