import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { ApplicationStatus, NotificationType, Prisma } from "../generated/prisma";
import { InstitutionalAccessService } from "../auth/institutional-access.service";
import { buildCommandExcelReport, buildCommandPdfReport } from "../command/report-export";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import {
  canApproveAdmissionCommand,
  computeAdmissionsPipelineCounts,
  computeVerificationState,
  computeWeightedScreeningScore,
  createDefaultProcessingRecord,
  isEligibleForCommandEndorsement,
  requiresStatusNotes,
} from "./admissions-engine";
import { canTransitionApplicationStatus } from "./application-workflow";
import type { AdmissionProcessingRecord } from "./admissions-engine";
import { EndorseToCommandDto, UpdateVerificationChecklistDto } from "./dto/admissions-processing.dto";
import { ListApplicationsQueryDto } from "./dto/list-applications-query.dto";
import { SubmitApplicationDto } from "./dto/submit-application.dto";
import { UpdateApplicationStatusDto } from "./dto/update-application-status.dto";

@Injectable()
export class ApplicationsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly notifications?: NotificationsService,
    @Optional() private readonly access?: InstitutionalAccessService,
  ) {}

  async submit(applicantId: string, dto: SubmitApplicationDto) {
    const existing = await this.prisma.application.findFirst({
      where: { applicantId, status: { notIn: ["REJECTED", "FAILED"] } },
      select: { trackingCode: true },
    });
    if (existing) throw new ConflictException("You already have an active application. Use its tracking code to follow your progress.");

    const now = new Date();
    const cycles = await this.prisma.recruitmentCycle.findMany({
      where: { status: "OPEN" },
      orderBy: { createdAt: "desc" },
    });
    const cycle = cycles.find((item) =>
      (!item.opensAt || item.opensAt <= now) && (!item.closesAt || item.closesAt >= now),
    );
    if (!cycle) throw new ConflictException("Recruitment is currently closed.");

    const trackingCode = "OCS-" + now.getUTCFullYear() + "-" + randomBytes(16).toString("hex").toUpperCase();
    const application = await this.prisma.application.create({
      data: {
        trackingCode, applicantId, recruitmentCycleId: cycle.id,
        declaredAge: dto.declaredAge, currentRank: dto.currentRank.trim(),
        currentUnit: dto.currentUnit.trim(), currentPosition: dto.currentPosition.trim(),
        course: dto.course.trim(), program: dto.program.trim(), status: "SUBMITTED",
      },
      select: { trackingCode: true, status: true, submittedAt: true, recruitmentCycle: { select: { title: true } } },
    });
    await this.prisma.auditEvent.create({
      data: { actorId: applicantId, action: "APPLICATION_SUBMITTED", targetType: "Application", targetId: trackingCode },
    });
    await this.notifications?.notifyRoles(["ADMISSION_OFFICER", "RECRUITMENT_OFFICER"], {
      type: NotificationType.APPLICATION_UPDATE,
      title: "New applicant submission",
      message: "A new Officer Candidate School application is waiting for OPAA review.",
      href: "/staff/applications",
    });
    return application;
  }

  async mine(applicantId: string) {
    const rows = await this.prisma.application.findMany({
      where: { applicantId }, orderBy: { submittedAt: "desc" },
      select: {
        trackingCode: true, status: true, declaredAge: true, currentRank: true,
        currentUnit: true, currentPosition: true, course: true, program: true,
        submittedAt: true, updatedAt: true, recruitmentCycle: { select: { title: true } },
        // Only the note attached to a return for correction is shown to the applicant.
        reviews: { where: { action: "STATUS_CHANGED:FOR_CORRECTION" }, orderBy: { createdAt: "desc" }, take: 1, select: { notes: true } },
      },
    });
    return rows.map(({ reviews, ...row }) => ({
      ...row, correctionNote: row.status === "FOR_CORRECTION" ? reviews?.[0]?.notes ?? null : null,
    }));
  }

  async resubmit(applicantId: string, trackingCode: string, dto: SubmitApplicationDto) {
    const application = await this.prisma.application.findUnique({ where: { trackingCode: trackingCode.trim().toUpperCase() } });
    if (!application || application.applicantId !== applicantId) throw new NotFoundException("Application not found.");
    const updated = await this.prisma.$transaction(async (tx) => {
      const changed = await tx.application.updateMany({
        where: { id: application.id, status: "FOR_CORRECTION" },
        data: {
          declaredAge: dto.declaredAge, currentRank: dto.currentRank.trim(), currentUnit: dto.currentUnit.trim(),
          currentPosition: dto.currentPosition.trim(), course: dto.course.trim(), program: dto.program.trim(), status: "SUBMITTED",
        },
      });
      if (changed.count !== 1) throw new ConflictException("Only an application returned for correction can be edited.");
      await tx.applicationReview.create({ data: { applicationId: application.id, reviewerId: applicantId, action: "RESUBMITTED" } });
      await tx.auditEvent.create({ data: { actorId: applicantId, action: "APPLICATION_RESUBMITTED", targetType: "Application", targetId: application.id } });
      return { trackingCode: application.trackingCode, status: "SUBMITTED" as const };
    });
    await this.notifications?.notifyRoles(["ADMISSION_OFFICER", "RECRUITMENT_OFFICER"], {
      type: NotificationType.APPLICATION_UPDATE,
      title: "Application resubmitted",
      message: "A corrected Officer Candidate School application is waiting for OPAA review.",
      href: "/staff/applications",
    });
    return updated;
  }

  async track(trackingCode: string) {
    const application = await this.prisma.application.findUnique({
      where: { trackingCode: trackingCode.trim().toUpperCase() },
      select: { trackingCode: true, status: true, submittedAt: true, updatedAt: true },
    });
    if (!application) throw new NotFoundException("No application was found for that tracking code.");
    return application;
  }

  async list(query: ListApplicationsQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const search = query.search?.trim();
    const where: Prisma.ApplicationWhereInput = {
      ...(query.status ? { status: query.status as ApplicationStatus } : {}),
      ...(query.cycleId ? { recruitmentCycleId: query.cycleId } : {}),
      ...(search ? { OR: [
        { trackingCode: { contains: search, mode: "insensitive" } },
        { currentRank: { contains: search, mode: "insensitive" } },
        { currentUnit: { contains: search, mode: "insensitive" } },
        { course: { contains: search, mode: "insensitive" } },
        { program: { contains: search, mode: "insensitive" } },
        { applicant: { displayName: { contains: search, mode: "insensitive" } } },
        { applicant: { email: { contains: search, mode: "insensitive" } } },
        { applicant: { robloxUsername: { contains: search, mode: "insensitive" } } },
        { applicant: { robloxUserId: { contains: search, mode: "insensitive" } } },
      ] } : {}),
    };

    const orderBy: Prisma.ApplicationOrderByWithRelationInput =
      query.sort === "oldest"
        ? { submittedAt: "asc" }
        : query.sort === "updated"
          ? { updatedAt: "desc" }
          : { submittedAt: "desc" };

    const [processingMap, allForCounts, matchedRows] = await Promise.all([
      this.access ? this.access.getAdmissionsProcessingMap() : Promise.resolve({} as Record<string, AdmissionProcessingRecord>),
      this.prisma.application.findMany({
        where: query.cycleId ? { recruitmentCycleId: query.cycleId } : {},
        select: { id: true, status: true, cadetRecord: { select: { id: true } } },
      }),
      this.prisma.application.findMany({
        where,
        orderBy,
        select: {
          id: true, trackingCode: true, status: true, declaredAge: true, currentRank: true,
          currentUnit: true, currentPosition: true, course: true, program: true,
          recruitmentCycleId: true, submittedAt: true, updatedAt: true,
          recruitmentCycle: { select: { id: true, title: true, slug: true } },
          applicant: { select: { id: true, displayName: true, email: true, robloxUsername: true, robloxUserId: true } },
          cadetRecord: { select: { id: true, cadetNumber: true, status: true } },
          selectionDecision: { select: { outcome: true, rationale: true, decidedAt: true } },
          _count: { select: { screeningScores: true, examAttempts: true, interviews: true } },
        },
      }),
    ]);

    const enriched = matchedRows.map((row) => {
      const processing = processingMap[row.id] ?? createDefaultProcessingRecord(row.id);
      const verificationSummary = computeVerificationState(processing);
      return {
        ...row,
        verificationSummary,
        assignedReviewerId: processing.assignedReviewerId,
        assignedReviewerName: processing.assignedReviewerName,
        audioCheckStatus: processing.audioCheckStatus,
        commandEndorsement: processing.commandEndorsement,
        commandDecision: processing.commandDecision,
      };
    });

    const filtered = query.verificationState
      ? enriched.filter((item) => item.verificationSummary.state === query.verificationState)
      : enriched;

    const total = filtered.length;
    const paged = filtered.slice((page - 1) * pageSize, page * pageSize);
    const pipelineCounts = computeAdmissionsPipelineCounts(
      allForCounts.map((row) => ({
        id: row.id,
        status: row.status,
        hasCadetRecord: Boolean(row.cadetRecord),
      })),
      processingMap,
    );

    return {
      data: paged,
      pagination: {
        page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)),
        hasNextPage: page * pageSize < total, hasPreviousPage: page > 1,
      },
      pipelineCounts,
    };
  }

  async detail(applicationId: string) {
    const application = await this.prisma.application.findUnique({
      where: { id: applicationId },
      select: {
        id: true, trackingCode: true, status: true, declaredAge: true, currentRank: true,
        currentUnit: true, currentPosition: true, course: true, program: true,
        recruitmentCycleId: true, submittedAt: true, createdAt: true, updatedAt: true,
        recruitmentCycle: { select: { id: true, title: true, slug: true, status: true } },
        applicant: {
          select: {
            id: true, displayName: true, email: true, robloxUsername: true, robloxUserId: true,
            status: true, emailVerifiedAt: true, createdAt: true,
          },
        },
        reviews: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true, action: true, notes: true, createdAt: true,
            reviewer: { select: { id: true, displayName: true } },
          },
        },
        screeningScores: {
          orderBy: { updatedAt: "desc" },
          select: {
            id: true, criterionId: true, reviewerId: true, score: true, notes: true, updatedAt: true,
            criterion: { select: { id: true, name: true, weight: true } },
            reviewer: { select: { id: true, displayName: true } },
          },
        },
        examAttempts: {
          orderBy: { startedAt: "desc" },
          select: {
            id: true, status: true, score: true, startedAt: true, submittedAt: true,
            exam: { select: { id: true, title: true, totalPoints: true, passingPoints: true, holdResults: true } },
          },
        },
        interviews: {
          orderBy: { scheduledAt: "desc" },
          select: {
            id: true, scheduledAt: true, durationMinutes: true, status: true,
            interviewer: { select: { id: true, displayName: true } },
            evaluation: {
              select: {
                id: true, score: true, recommendation: true, strengths: true, concerns: true, comments: true, submittedAt: true,
              },
            },
          },
        },
        selectionDecision: {
          select: {
            id: true, outcome: true, rationale: true, decidedAt: true,
            decidedBy: { select: { id: true, displayName: true } },
          },
        },
        cadetRecord: {
          select: {
            id: true, cadetNumber: true, status: true, admittedAt: true,
            batch: { select: { id: true, code: true, name: true } },
          },
        },
      },
    });
    if (!application) throw new NotFoundException("Application not found.");

    const [processingMap, criteria] = await Promise.all([
      this.access ? this.access.getAdmissionsProcessingMap() : Promise.resolve({} as Record<string, AdmissionProcessingRecord>),
      application.recruitmentCycleId
        ? this.prisma.screeningCriterion.findMany({
            where: { cycleId: application.recruitmentCycleId, isActive: true },
            select: { id: true, name: true, weight: true },
          })
        : Promise.resolve([]),
    ]);

    const processing = processingMap[application.id] ?? createDefaultProcessingRecord(application.id);
    const verificationSummary = computeVerificationState(processing);
    const screeningSummary = computeWeightedScreeningScore(criteria, application.screeningScores);

    return {
      ...application,
      processing,
      verificationSummary,
      screeningSummary,
    };
  }

  async updateVerification(
    applicationId: string,
    actorId: string,
    dto: UpdateVerificationChecklistDto,
  ) {
    const application = await this.prisma.application.findUnique({
      where: { id: applicationId },
      select: { id: true, trackingCode: true, status: true },
    });
    if (!application) throw new NotFoundException("Application not found.");

    const actor = await this.prisma.user.findUnique({
      where: { id: actorId },
      select: { id: true, displayName: true },
    });
    const actorName = actor?.displayName ?? "OPAA Officer";

    const currentMap = this.access ? await this.access.getAdmissionsProcessingMap() : {};
    const record = currentMap[applicationId] ?? createDefaultProcessingRecord(applicationId);
    const nowIso = new Date().toISOString();

    if (dto.checkKey !== undefined) {
      const existingCheck = record.verificationChecks[dto.checkKey];
      record.verificationChecks[dto.checkKey] = {
        key: dto.checkKey,
        checked: dto.checked ?? !existingCheck.checked,
        checkedById: actorId,
        checkedByName: actorName,
        checkedAt: nowIso,
        notes: dto.checkNotes !== undefined ? dto.checkNotes.trim() || null : existingCheck.notes,
      };
    }

    if (dto.verificationNotes !== undefined) {
      record.verificationNotes = dto.verificationNotes.trim() || null;
    }

    if (dto.assignToMe) {
      record.assignedReviewerId = actorId;
      record.assignedReviewerName = actorName;
    }

    if (dto.audioCheckStatus !== undefined) {
      record.audioCheckStatus = dto.audioCheckStatus;
      record.audioCheckedAt = nowIso;
    }

    const saved = this.access
      ? await this.access.saveAdmissionProcessingRecord(record)
      : { ...record, updatedAt: nowIso };
    const verificationSummary = computeVerificationState(saved);

    await this.prisma.$transaction([
      this.prisma.applicationReview.create({
        data: {
          applicationId,
          reviewerId: actorId,
          action: dto.checkKey
            ? `VERIFICATION_CHECK:${dto.checkKey}`
            : dto.assignToMe
              ? "REVIEWER_ASSIGNED"
              : "VERIFICATION_UPDATED",
          notes:
            dto.checkNotes?.trim() ||
            dto.verificationNotes?.trim() ||
            `Verification ${verificationSummary.completedCount}/${verificationSummary.totalCount} (${verificationSummary.state}).`,
        },
      }),
      this.prisma.auditEvent.create({
        data: {
          actorId,
          action: "APPLICATION_VERIFICATION_UPDATED",
          targetType: "Application",
          targetId: applicationId,
          metadata: {
            checkKey: dto.checkKey ?? null,
            verificationState: verificationSummary.state,
            completedCount: verificationSummary.completedCount,
            assignedReviewerId: saved.assignedReviewerId,
          },
        },
      }),
    ]);

    return {
      applicationId,
      processing: saved,
      verificationSummary,
    };
  }

  async endorseToCommand(applicationId: string, actorId: string, dto: EndorseToCommandDto) {
    const application = await this.prisma.application.findUnique({
      where: { id: applicationId },
      include: {
        applicant: { select: { id: true, displayName: true } },
        screeningScores: { select: { criterionId: true, reviewerId: true, score: true } },
        examAttempts: {
          orderBy: { submittedAt: "desc" },
          take: 1,
          select: { score: true, status: true, exam: { select: { totalPoints: true, passingPoints: true } } },
        },
        interviews: {
          orderBy: { scheduledAt: "desc" },
          select: { status: true, evaluation: { select: { score: true, recommendation: true } } },
        },
      },
    });
    if (!application) throw new NotFoundException("Application not found.");
    if (!isEligibleForCommandEndorsement(application.status)) {
      throw new ConflictException(
        "Only applications at FOR_SELECTION_BOARD or WAITLISTED status may be endorsed to School Command.",
      );
    }

    const [actor, criteria, currentMap] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: actorId }, select: { id: true, displayName: true } }),
      application.recruitmentCycleId
        ? this.prisma.screeningCriterion.findMany({
            where: { cycleId: application.recruitmentCycleId, isActive: true },
            select: { id: true, weight: true },
          })
        : Promise.resolve([]),
      this.access ? this.access.getAdmissionsProcessingMap() : Promise.resolve({} as Record<string, AdmissionProcessingRecord>),
    ]);

    const screeningSummary = computeWeightedScreeningScore(criteria, application.screeningScores);
    const latestExam = application.examAttempts[0];
    const examSummary = latestExam
      ? `${latestExam.score ?? 0}/${latestExam.exam.totalPoints} (${(latestExam.score ?? 0) >= latestExam.exam.passingPoints ? "Passed" : "Below pass"})`
      : null;
    const completedEval = application.interviews.find((iv) => iv.evaluation)?.evaluation;
    const interviewSummary = completedEval
      ? `${completedEval.score}/100 · ${completedEval.recommendation}`
      : null;

    const record = currentMap[applicationId] ?? createDefaultProcessingRecord(applicationId);
    record.commandEndorsement = {
      status: "ENDORSED",
      recommendation: dto.recommendation,
      summary: dto.summary.trim(),
      weightedScreeningScore: screeningSummary.weightedAverage,
      examSummary,
      interviewSummary,
      endorsedById: actorId,
      endorsedByName: actor?.displayName ?? "OPAA Officer",
      endorsedAt: new Date().toISOString(),
    };

    const saved = this.access
      ? await this.access.saveAdmissionProcessingRecord(record)
      : record;

    await this.prisma.$transaction([
      this.prisma.applicationReview.create({
        data: {
          applicationId,
          reviewerId: actorId,
          action: `OPAA_ENDORSED_TO_COMMAND:${dto.recommendation}`,
          notes: dto.summary.trim(),
        },
      }),
      this.prisma.auditEvent.create({
        data: {
          actorId,
          action: "APPLICATION_ENDORSED_TO_COMMAND",
          targetType: "Application",
          targetId: applicationId,
          metadata: {
            trackingCode: application.trackingCode,
            recommendation: dto.recommendation,
            weightedScreeningScore: screeningSummary.weightedAverage,
          },
        },
      }),
    ]);

    await this.notifications?.notifyRoles(["SUPER_ADMIN", "SCHOOL_COMMANDANT"], {
      type: NotificationType.APPROVAL_REQUIRED,
      title: "Admission endorsement awaiting Command approval",
      message: `${application.applicant.displayName} (${application.trackingCode}) was endorsed by OPAA (${dto.recommendation}) for final School Command decision.`,
      href: "/staff/command",
      metadata: { applicationId, trackingCode: application.trackingCode, recommendation: dto.recommendation },
    });

    return {
      applicationId,
      trackingCode: application.trackingCode,
      commandEndorsement: saved.commandEndorsement,
    };
  }

  async history(applicationId: string) {
    const application = await this.prisma.application.findUnique({ where: { id: applicationId }, select: { id: true } });
    if (!application) throw new NotFoundException("Application not found.");
    return this.prisma.applicationReview.findMany({
      where: { applicationId }, orderBy: { createdAt: "desc" },
      select: {
        id: true, action: true, notes: true, createdAt: true,
        reviewer: { select: { id: true, displayName: true } },
      },
    });
  }

  async updateStatus(applicationId: string, reviewerId: string, dto: UpdateApplicationStatusDto) {
    const application = await this.prisma.application.findUnique({ where: { id: applicationId } });
    if (!application) throw new NotFoundException("Application not found.");
    if (!canTransitionApplicationStatus(application.status, dto.status)) {
      throw new ConflictException("That application status transition is not permitted.");
    }

    const trimmedNotes = dto.notes?.trim() || "";
    if (requiresStatusNotes(dto.status) && trimmedNotes.length < 5) {
      throw new BadRequestException(
        dto.status === "FOR_CORRECTION"
          ? "Please provide specific correction instructions (at least 5 characters) for the applicant."
          : "Please record a written rationale (at least 5 characters) when rejecting an application.",
      );
    }

    // Phase 6C separation of duties: final ACCEPTED status requires School Commandant or active Deputy OIC.
    if (dto.status === "ACCEPTED" && this.access) {
      const resolved = await this.access.resolveUserContext(reviewerId);
      if (!canApproveAdmissionCommand(resolved.subject)) {
        throw new ForbiddenException(
          "Final admission acceptance requires School Commandant (or active Deputy OIC) Command Approval. Endorse this application to School Command instead.",
        );
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.application.update({
        where: { id: applicationId }, data: { status: dto.status },
        select: { id: true, trackingCode: true, status: true, updatedAt: true },
      });
      await tx.applicationReview.create({
        data: { applicationId, reviewerId, action: "STATUS_CHANGED:" + dto.status, notes: trimmedNotes || null },
      });
      await tx.auditEvent.create({
        data: {
          actorId: reviewerId, action: "APPLICATION_STATUS_CHANGED",
          targetType: "Application", targetId: applicationId,
          metadata: { from: application.status, to: dto.status },
        },
      });
      return result;
    });
    await this.notifications?.notify({
      userId: application.applicantId,
      type: NotificationType.APPLICATION_UPDATE,
      title: "Application status updated",
      message: "Your Officer Candidate School application status has changed. Sign in to review the latest update.",
      href: "/applicant",
      metadata: { trackingCode: application.trackingCode, status: dto.status },
    });
    return updated;
  }

  async exportAdmissionsReport(actorId: string, format: "pdf" | "excel") {
    const [actor, applications, cycles, batches, processingMap] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: actorId }, select: { displayName: true } }),
      this.prisma.application.findMany({
        select: {
          id: true,
          trackingCode: true,
          status: true,
          course: true,
          program: true,
          submittedAt: true,
          applicant: { select: { displayName: true } },
          cadetRecord: { select: { cadetNumber: true } },
        },
        orderBy: { submittedAt: "desc" },
        take: 250,
      }),
      this.prisma.recruitmentCycle.findMany({
        orderBy: { createdAt: "desc" },
        take: 10,
        include: { _count: { select: { applications: true } } },
      }),
      this.prisma.cadetBatch.findMany({
        where: { isActive: true },
        include: { _count: { select: { cadets: true } } },
      }),
      this.access ? this.access.getAdmissionsProcessingMap() : Promise.resolve({} as Record<string, AdmissionProcessingRecord>),
    ]);

    const pipeline = computeAdmissionsPipelineCounts(
      applications.map((a) => ({ id: a.id, status: a.status, hasCadetRecord: Boolean(a.cadetRecord) })),
      processingMap,
    );

    const payload = {
      title: "OPAA Admissions & Cadet Registration Report",
      generatedAt: new Date().toISOString(),
      generatedBy: actor?.displayName ?? "OPAA Administrator",
      sections: [
        {
          heading: "Admissions Pipeline Summary",
          rows: [
            { label: "Total Applications", value: pipeline.total },
            { label: "Submitted / Under OPAA Review", value: pipeline.submitted + pipeline.underReview },
            { label: "Returned for Correction", value: pipeline.forCorrection },
            { label: "Examination & Results Stage", value: pipeline.forExamination + pipeline.examinationCompleted + pipeline.passed },
            { label: "Final Application & Interview", value: pipeline.finalApplication + pipeline.forInterview },
            { label: "Selection Board", value: pipeline.forSelectionBoard },
            { label: "OPAA Endorsed Awaiting Command Approval", value: pipeline.awaitingCommandApproval },
            { label: "Command Approved (Awaiting Cadet Registration)", value: pipeline.acceptedAwaitingRegistration },
            { label: "Registered Cadets", value: pipeline.registeredCadets },
            { label: "Waitlisted", value: pipeline.waitlisted },
            { label: "Rejected / Failed", value: pipeline.rejected + pipeline.failed },
          ],
        },
        {
          heading: "Recruitment Cycles",
          rows: cycles.map((c) => ({
            label: `${c.title} (${c.status})`,
            value: `${c._count.applications} application(s)`,
          })),
        },
        {
          heading: "Active Cadet Batches",
          rows: batches.map((b) => ({
            label: `${b.code} — ${b.name}`,
            value: `${b._count.cadets} cadet(s)`,
          })),
        },
        {
          heading: "Recent Applications (Latest 50)",
          rows: applications.slice(0, 50).map((a) => ({
            label: `${a.trackingCode} · ${a.applicant.displayName}`,
            value: `${a.status}${a.cadetRecord ? ` (Cadet ${a.cadetRecord.cadetNumber})` : ""}`,
          })),
        },
      ],
    };

    const stamp = new Date().toISOString().slice(0, 10);
    if (format === "excel") {
      return {
        filename: `pmc-ocs-opaa-admissions-${stamp}.xls`,
        mimeType: "application/vnd.ms-excel; charset=utf-8",
        buffer: buildCommandExcelReport(payload),
      };
    }

    return {
      filename: `pmc-ocs-opaa-admissions-${stamp}.pdf`,
      mimeType: "application/pdf",
      buffer: buildCommandPdfReport(payload),
    };
  }
}
