import { ForbiddenException, Injectable } from "@nestjs/common";
import {
  canAccessConfidentialDiscipline,
  canModifyCurriculum,
  getApplicantStageCapabilities,
} from "../auth/security/institutional-rbac";
import { computeAdmissionsPipelineCounts } from "../applications/admissions-engine";
import { InstitutionalAccessService } from "../auth/institutional-access.service";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class DashboardsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: InstitutionalAccessService,
  ) {}

  async opaa(userId: string) {
    const resolved = await this.access.resolveUserContext(userId);
    const [
      pendingApplications,
      verificationQueue,
      activeCadets,
      activeBatches,
      activePersonnel,
      issuedCors,
      openHandoffs,
      myHandoffs,
      recentApplications,
      unreadNotifications,
      activeCycles,
      openCycle,
      allApplicationsForPipeline,
      processingMap,
      batches,
    ] = await Promise.all([
      this.prisma.application.count({ where: { status: { in: ["SUBMITTED", "UNDER_REVIEW"] } } }),
      this.prisma.application.count({ where: { status: { in: ["FOR_CORRECTION", "FINAL_APPLICATION", "FOR_SELECTION_BOARD"] } } }),
      this.prisma.cadetRecord.count({ where: { status: "ACTIVE" } }),
      this.prisma.cadetBatch.count({ where: { isActive: true } }),
      this.prisma.personnelRecord.count({ where: { status: "ACTIVE" } }),
      this.prisma.corRecord.count({ where: { status: "ISSUED" } }),
      this.prisma.officeHandoff.count({ where: { toOffice: "OPAA", status: { notIn: ["COMPLETED", "CANCELLED"] } } }),
      this.prisma.officeHandoff.findMany({
        where: { OR: [{ ownerUserId: userId }, { toOffice: "OPAA" }], status: { notIn: ["COMPLETED", "CANCELLED"] } },
        orderBy: { updatedAt: "desc" },
        take: 8,
        select: { id: true, reference: true, fromOffice: true, summary: true, status: true, nextAction: true, updatedAt: true },
      }),
      this.prisma.application.findMany({
        where: { status: { in: ["SUBMITTED", "UNDER_REVIEW", "FOR_CORRECTION"] } },
        orderBy: { submittedAt: "asc" },
        take: 8,
        select: { id: true, trackingCode: true, status: true, submittedAt: true, applicant: { select: { displayName: true } } },
      }),
      this.prisma.notification.findMany({
        where: { userId, readAt: null },
        orderBy: { createdAt: "desc" },
        take: 6,
        select: { id: true, title: true, message: true, href: true, createdAt: true },
      }),
      this.prisma.recruitmentCycle.count({ where: { status: "OPEN" } }),
      this.prisma.recruitmentCycle.findFirst({
        where: { status: "OPEN" },
        orderBy: { opensAt: "desc" },
        select: { id: true, slug: true, title: true, opensAt: true, closesAt: true, _count: { select: { applications: true } } },
      }),
      this.prisma.application.findMany({
        select: { id: true, status: true, cadetRecord: { select: { id: true } } },
      }),
      this.access.getAdmissionsProcessingMap(),
      this.prisma.cadetBatch.findMany({
        where: { isActive: true },
        orderBy: { startsAt: "desc" },
        take: 6,
        select: { id: true, code: true, name: true, startsAt: true, _count: { select: { cadets: true } } },
      }),
    ]);

    const admissionsPipeline = computeAdmissionsPipelineCounts(
      allApplicationsForPipeline.map((app) => ({
        id: app.id,
        status: app.status,
        hasCadetRecord: Boolean(app.cadetRecord),
      })),
      processingMap,
    );

    return {
      office: "OPAA",
      position: resolved.position,
      metrics: {
        pendingApplications,
        verificationQueue,
        activeCadets,
        activeBatches,
        activePersonnel,
        issuedCors,
        openHandoffs,
        activeCycles,
      },
      admissionsPipeline,
      openCycle,
      batches,
      personalStaffDesk: {
        assignedApplications: recentApplications,
        pendingVerificationCount: verificationQueue,
        assignedHandoffs: myHandoffs,
        unreadNotifications,
        responsibilities: [
          "Verify applicant submissions and admission documents.",
          "Process cadet registration, batch assignment, and COR issuance.",
          "Maintain official personnel records and respond to office handoffs.",
        ],
      },
    };
  }

  async otaa(userId: string) {
    const resolved = await this.access.resolveUserContext(userId);
    const [
      degreePrograms,
      activeSubjects,
      activeEnrollments,
      totalAssessments,
      upcomingSessions,
      openHandoffs,
      mySubjects,
      myAssessments,
      mySessions,
      unreadNotifications,
    ] = await Promise.all([
      this.prisma.trainingProgram.count({ where: { isActive: true } }),
      this.prisma.academicSubject.count({ where: { isActive: true } }),
      this.prisma.academicEnrollment.count({ where: { status: "ACTIVE" } }),
      this.prisma.academicAssessment.count({ where: { isActive: true } }),
      this.prisma.attendanceSession.count({ where: { startsAt: { gte: new Date() }, cancelledAt: null } }),
      this.prisma.officeHandoff.count({ where: { toOffice: "OTAA", status: { notIn: ["COMPLETED", "CANCELLED"] } } }),
      this.prisma.academicSubject.findMany({
        where: { instructorId: userId, isActive: true },
        orderBy: { code: "asc" },
        take: 10,
        select: {
          id: true,
          code: true,
          title: true,
          units: true,
          phase: { select: { name: true, program: { select: { code: true, name: true } } } },
          _count: { select: { assessments: true } },
        },
      }),
      this.prisma.academicAssessment.findMany({
        where: { createdById: userId, isActive: true },
        orderBy: { updatedAt: "desc" },
        take: 8,
        select: { id: true, title: true, maxScore: true, dueAt: true, subject: { select: { code: true, title: true } }, _count: { select: { grades: true } } },
      }),
      this.prisma.attendanceSession.findMany({
        where: { createdById: userId, cancelledAt: null },
        orderBy: { startsAt: "desc" },
        take: 8,
        select: { id: true, title: true, sessionType: true, startsAt: true, location: true, _count: { select: { entries: true } } },
      }),
      this.prisma.notification.findMany({
        where: { userId, readAt: null },
        orderBy: { createdAt: "desc" },
        take: 6,
        select: { id: true, title: true, message: true, href: true, createdAt: true },
      }),
    ]);

    return {
      office: "OTAA",
      position: resolved.position,
      canModifyCurriculum: canModifyCurriculum(resolved.subject),
      metrics: {
        degreePrograms,
        activeSubjects,
        activeEnrollments,
        totalAssessments,
        upcomingSessions,
        openHandoffs,
      },
      personalStaffDesk: {
        assignedSubjects: mySubjects,
        assessments: myAssessments,
        attendanceSessions: mySessions,
        unreadNotifications,
        curriculumGuardrail: canModifyCurriculum(resolved.subject)
          ? "Authorized to modify official curriculum definitions."
          : "Read-only curriculum structure — official curriculum edits require OTAA Dean or Command approval.",
      },
    };
  }

  async odpa(userId: string) {
    const resolved = await this.access.resolveUserContext(userId);
    const confidentialAllowed = canAccessConfidentialDiscipline(resolved.subject);

    const [
      reportedCases,
      activeInvestigations,
      scheduledHearings,
      pendingAppeals,
      openHandoffs,
      assignedCases,
      upcomingHearings,
      evidenceCount,
      unreadNotifications,
    ] = await Promise.all([
      this.prisma.disciplineCase.count({ where: { status: "REPORTED" } }),
      this.prisma.disciplineCase.count({ where: { status: { in: ["UNDER_REVIEW", "INVESTIGATION", "FOR_DECISION", "ESCALATED"] } } }),
      this.prisma.disciplineHearing.count({ where: { status: "SCHEDULED" } }),
      this.prisma.disciplineAppeal.count({ where: { status: { in: ["SUBMITTED", "UNDER_REVIEW"] } } }),
      this.prisma.officeHandoff.count({ where: { toOffice: "ODPA", status: { notIn: ["COMPLETED", "CANCELLED"] } } }),
      this.prisma.disciplineCase.findMany({
        where: { assignedToId: userId, status: { notIn: ["CLOSED", "DISMISSED"] } },
        orderBy: { updatedAt: "desc" },
        take: 10,
        select: {
          id: true,
          caseNumber: true,
          category: true,
          severity: true,
          status: true,
          confidential: true,
          incidentAt: true,
          _count: { select: { evidence: true, hearings: true } },
        },
      }),
      this.prisma.disciplineHearing.findMany({
        where: {
          status: "SCHEDULED",
          disciplineCase: { assignedToId: userId },
        },
        orderBy: { scheduledAt: "asc" },
        take: 8,
        select: {
          id: true,
          scheduledAt: true,
          location: true,
          status: true,
          disciplineCase: { select: { caseNumber: true, category: true } },
        },
      }),
      this.prisma.disciplineEvidence.count({
        where: { case: { assignedToId: userId, status: { notIn: ["CLOSED", "DISMISSED"] } } },
      }),
      this.prisma.notification.findMany({
        where: { userId, readAt: null },
        orderBy: { createdAt: "desc" },
        take: 6,
        select: { id: true, title: true, message: true, href: true, createdAt: true },
      }),
    ]);

    return {
      office: "ODPA",
      position: resolved.position,
      confidentialAccess: confidentialAllowed,
      metrics: {
        reportedCases,
        activeInvestigations,
        scheduledHearings,
        pendingAppeals,
        openHandoffs,
        assignedEvidenceCount: evidenceCount,
      },
      personalStaffDesk: {
        assignedCases: assignedCases.map((entry) => ({
          ...entry,
          category: entry.confidential && !confidentialAllowed ? "Confidential matter (restricted)" : entry.category,
        })),
        upcomingHearings,
        unreadNotifications,
        confidentialityNote: confidentialAllowed
          ? "Individual clearance active for confidential evidence and case files."
          : "Confidential evidence is restricted — individual clearance is required to view sensitive files.",
      },
    };
  }

  async applicant(userId: string) {
    const [rawApplications, degreeApplications, examAttempts, unreadNotifications] = await Promise.all([
      this.prisma.application.findMany({
        where: { applicantId: userId },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          trackingCode: true,
          status: true,
          submittedAt: true,
          updatedAt: true,
          recruitmentCycle: { select: { title: true, slug: true } },
        },
      }),
      this.prisma.degreeApplication.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          applicationNumber: true,
          status: true,
          submittedAt: true,
          targetProgram: { select: { code: true, name: true } },
        },
      }),
      this.prisma.examAttempt.findMany({
        where: { candidateId: userId },
        orderBy: { startedAt: "desc" },
        take: 5,
        select: {
          id: true,
          status: true,
          score: true,
          submittedAt: true,
          exam: { select: { title: true, totalPoints: true, holdResults: true } },
        },
      }),
      this.prisma.notification.count({ where: { userId, readAt: null } }),
    ]);

    const applications = rawApplications.map(({ recruitmentCycle, ...rest }) => ({
      ...rest,
      cycle: recruitmentCycle,
      recruitmentCycle,
    }));

    const latest = applications[0] ?? null;
    const stageCapabilities = getApplicantStageCapabilities(latest?.status ?? "DRAFT");

    return {
      stageCapabilities,
      latestApplication: latest,
      applications,
      degreeApplications,
      examAttempts: examAttempts.map((attempt) => ({
        ...attempt,
        score: attempt.exam.holdResults ? null : attempt.score,
      })),
      unreadNotifications,
    };
  }

  async cadet(userId: string) {
    // Strictly isolated to the signed-in cadet's own authorized records.
    const [
      cadetRecord,
      enrollments,
      cors,
      attendanceEntries,
      grades,
      ownDisciplineCount,
      announcements,
      unreadNotifications,
    ] = await Promise.all([
      this.prisma.cadetRecord.findUnique({
        where: { userId },
        select: {
          id: true,
          cadetNumber: true,
          status: true,
          admittedAt: true,
          batch: { select: { code: true, name: true } },
        },
      }),
      this.prisma.academicEnrollment.findMany({
        where: { userId },
        orderBy: { startedAt: "desc" },
        take: 5,
        select: {
          id: true,
          enrollmentNumber: true,
          status: true,
          degreeLevel: true,
          program: { select: { code: true, name: true } },
        },
      }),
      this.prisma.corRecord.findMany({
        where: { userId },
        orderBy: { issuedAt: "desc" },
        take: 3,
        select: { id: true, corNumber: true, status: true, issuedAt: true },
      }),
      this.prisma.attendanceEntry.groupBy({
        by: ["status"],
        where: { candidateId: userId },
        _count: { _all: true },
      }),
      this.prisma.academicGrade.findMany({
        where: { candidateId: userId },
        orderBy: { updatedAt: "desc" },
        take: 8,
        select: {
          id: true,
          score: true,
          updatedAt: true,
          assessment: { select: { title: true, maxScore: true, subject: { select: { code: true, title: true } } } },
        },
      }),
      this.prisma.disciplineCase.count({
        where: { OR: [{ subjectId: userId }, { reporterId: userId }] },
      }),
      this.prisma.announcement.findMany({
        where: { isPublished: true },
        orderBy: { publishedAt: "desc" },
        take: 4,
        select: { id: true, slug: true, title: true, publishedAt: true },
      }),
      this.prisma.notification.count({ where: { userId, readAt: null } }),
    ]);

    return {
      cadetRecord,
      activeEnrollment: enrollments.find((e) => e.status === "ACTIVE") ?? enrollments[0] ?? null,
      enrollments,
      latestCor: cors[0] ?? null,
      attendance: attendanceEntries.map((row) => ({ status: row.status, count: row._count._all })),
      recentGrades: grades,
      ownDisciplineCount,
      announcements,
      unreadNotifications,
    };
  }

  async graduate(userId: string) {
    // Strictly requires an officially issued graduation record.
    const cadet = await this.prisma.cadetRecord.findUnique({
      where: { userId },
      select: {
        id: true,
        cadetNumber: true,
        batch: { select: { code: true, name: true } },
        graduationRecord: {
          select: {
            id: true,
            graduationNo: true,
            graduationDate: true,
            courseCode: true,
            programCode: true,
            honors: true,
            status: true,
            issuedAt: true,
          },
        },
        commissioningRecord: {
          select: {
            id: true,
            commissioningNo: true,
            rankName: true,
            unitName: true,
            positionName: true,
            commissionedAt: true,
          },
        },
        alumniRecord: {
          select: {
            id: true,
            alumniNumber: true,
            status: true,
            currentRank: true,
            currentUnit: true,
            currentPosition: true,
            bio: true,
            activatedAt: true,
          },
        },
      },
    });

    if (!cadet?.graduationRecord || cadet.graduationRecord.status !== "ISSUED") {
      throw new ForbiddenException(
        "Graduate and Alumni dashboard access requires an officially verified graduation record.",
      );
    }

    const [enrollments, degreeApplications, activeAlumniCount, announcements, unreadNotifications] = await Promise.all([
      this.prisma.academicEnrollment.findMany({
        where: { userId },
        orderBy: { startedAt: "desc" },
        select: {
          id: true,
          enrollmentNumber: true,
          degreeLevel: true,
          status: true,
          startedAt: true,
          completedAt: true,
          program: { select: { code: true, name: true } },
        },
      }),
      this.prisma.degreeApplication.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          applicationNumber: true,
          status: true,
          submittedAt: true,
          targetProgram: { select: { code: true, name: true } },
        },
      }),
      this.prisma.alumniRecord.count({ where: { status: "ACTIVE" } }),
      this.prisma.announcement.findMany({
        where: { isPublished: true },
        orderBy: { publishedAt: "desc" },
        take: 4,
        select: { id: true, slug: true, title: true, publishedAt: true },
      }),
      this.prisma.notification.count({ where: { userId, readAt: null } }),
    ]);

    return {
      graduationRecord: cadet.graduationRecord,
      commissioningRecord: cadet.commissioningRecord,
      alumniRecord: cadet.alumniRecord,
      batch: cadet.batch,
      academicHistory: enrollments,
      degreeApplications,
      activeAlumniCount,
      announcements,
      unreadNotifications,
    };
  }
}
