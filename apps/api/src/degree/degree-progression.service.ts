import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { classifyCadetNumber, parseCorVerificationInput } from "../applications/admissions-engine";
import { AcademicDegreeLevel, DegreeApplicationStatus } from "../generated/prisma";
import { PrismaService } from "../prisma/prisma.service";

export type UploadedDocument = { originalname: string; mimetype: string; size: number; buffer: Buffer };

const levelForCode = (code: string): AcademicDegreeLevel | null => {
  const prefix = code.trim().toUpperCase()[0];
  if (prefix === "B") return "BACHELORS";
  if (prefix === "M") return "MASTERS";
  if (prefix === "D") return "DOCTORATE";
  return null;
};
const previousLevel = (level: AcademicDegreeLevel) =>
  level === "MASTERS" ? "BACHELORS" : level === "DOCTORATE" ? "MASTERS" : null;

@Injectable()
export class DegreeProgressionService {
  constructor(private readonly prisma: PrismaService) {}

  async catalog() {
    const programs = await this.prisma.trainingProgram.findMany({
      where: { isActive: true }, orderBy: { code: "asc" },
      include: { admissionRequirements: { where: { isActive: true }, orderBy: { code: "asc" } } },
    });
    return programs.map((program) => ({
      id: program.id, code: program.code, name: program.name,
      degreeLevel: levelForCode(program.code), requirements: program.admissionRequirements,
    }));
  }

  async myEnrollments(userId: string) {
    return this.prisma.academicEnrollment.findMany({
      where: { userId }, orderBy: { startedAt: "desc" },
      include: { program: true, cor: { select: { corNumber: true, verificationCode: true, status: true, issuedAt: true } },
        previousEnrollment: { include: { program: true } } },
    });
  }

  async createRequirement(actorId: string, programId: string, dto: { code: string; title: string; description?: string; isRequired?: boolean }) {
    const program = await this.prisma.trainingProgram.findUnique({ where: { id: programId } });
    if (!program || !program.isActive) throw new NotFoundException("Active program not found.");
    const code = dto.code.trim().toUpperCase();
    if (await this.prisma.degreeAdmissionRequirement.findFirst({ where: { targetProgramId: programId, code } }))
      throw new ConflictException("A requirement with this code already exists for the program.");
    const requirement = await this.prisma.degreeAdmissionRequirement.create({
      data: { targetProgramId: programId, code, title: dto.title.trim(), description: dto.description?.trim() || null, isRequired: dto.isRequired ?? true },
    });
    await this.prisma.auditEvent.create({ data: { actorId, action: "DEGREE_ADMISSION_REQUIREMENT_CREATED", targetType: "DegreeAdmissionRequirement", targetId: requirement.id } });
    return requirement;
  }

  async myApplications(userId: string) {
    return this.prisma.degreeApplication.findMany({
      where: { userId }, orderBy: { createdAt: "desc" },
      include: { targetProgram: true, previousEnrollment: { include: { program: true } },
        submissions: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true, requirementId: true, fileName: true, mimeType: true, sizeBytes: true,
            status: true, reviewedAt: true, reviewNotes: true, createdAt: true,
            requirement: { select: { id: true, code: true, title: true, description: true, isRequired: true } },
          },
        },
        enrollment: { include: { cor: { select: { corNumber: true, verificationCode: true, status: true, issuedAt: true } } } } },
    });
  }

  async createApplication(userId: string, targetProgramId: string) {
    const [user, program, existing] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, status: true } }),
      this.prisma.trainingProgram.findUnique({ where: { id: targetProgramId } }),
      this.prisma.degreeApplication.findFirst({
        where: { userId, OR: [
          { status: { in: ["DRAFT", "SUBMITTED", "UNDER_REVIEW", "FOR_CORRECTION"] } },
          { enrollment: { is: { status: { in: ["ACTIVE", "SUSPENDED"] } } } },
        ] },
      }),
    ]);
    if (!user || user.status !== "ACTIVE") throw new ForbiddenException("An active account is required.");
    if (!program || !program.isActive) throw new NotFoundException("Active target program not found.");
    const level = levelForCode(program.code);
    if (!level) throw new BadRequestException("Program code must begin with B, M, or D to identify its degree level.");
    if (existing) throw new ConflictException("You already have an open or approved degree application. Complete or withdraw it before applying again.");

    const requiredPrevious = previousLevel(level);
    let prior: { id: string; degreeLevel: AcademicDegreeLevel } | null = null;
    if (requiredPrevious) {
      prior = await this.prisma.academicEnrollment.findFirst({
        where: { userId, degreeLevel: requiredPrevious, status: "COMPLETED", completedAt: { not: null } },
        orderBy: { completedAt: "desc" }, select: { id: true, degreeLevel: true },
      });
      if (!prior) throw new ForbiddenException(
        level === "MASTERS"
          ? "A completed Bachelor's enrollment is required before applying for a Master's program."
          : "A completed Master's enrollment is required before applying for a Doctorate program.",
      );
    }
    const applicationNumber = `DGA-${new Date().getUTCFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`;
    return this.prisma.degreeApplication.create({
      data: { applicationNumber, userId, targetProgramId, previousEnrollmentId: prior?.id ?? null },
      include: { targetProgram: true, previousEnrollment: { include: { program: true } } },
    });
  }

  async submitDocument(userId: string, applicationId: string, requirementId: string, file: UploadedDocument) {
    if (!file?.buffer) throw new BadRequestException("A document file is required.");
    if (file.size > 5 * 1024 * 1024) throw new BadRequestException("Maximum document size is 5 MB.");
    const signature = file.buffer.subarray(0, 8).toString("hex");
    const valid = (file.mimetype === "application/pdf" && file.buffer.subarray(0, 5).toString() === "%PDF-") ||
      (file.mimetype === "image/png" && signature.startsWith("89504e47")) ||
      (file.mimetype === "image/jpeg" && signature.startsWith("ffd8ff"));
    if (!valid) throw new BadRequestException("Only valid PDF, PNG, or JPEG documents are accepted.");
    const application = await this.prisma.degreeApplication.findUnique({
      where: { id: applicationId }, include: { targetProgram: true },
    });
    if (!application) throw new NotFoundException("Degree application not found.");
    if (application.userId !== userId) throw new ForbiddenException();
    if (!["DRAFT", "FOR_CORRECTION"].includes(application.status)) throw new ConflictException("Documents can only be changed while the application is a draft or returned for correction.");
    const requirement = await this.prisma.degreeAdmissionRequirement.findFirst({
      where: { id: requirementId, targetProgramId: application.targetProgramId, isActive: true },
    });
    if (!requirement) throw new NotFoundException("Active requirement not found for this program.");
    return this.prisma.degreeRequirementSubmission.upsert({
      where: { applicationId_requirementId: { applicationId, requirementId } },
      create: { applicationId, requirementId, fileName: file.originalname.slice(0, 180), mimeType: file.mimetype,
        sizeBytes: file.size, storageKey: `db:${randomUUID()}`, content: Uint8Array.from(file.buffer), status: "PENDING" },
      update: { fileName: file.originalname.slice(0, 180), mimeType: file.mimetype, sizeBytes: file.size,
        storageKey: `db:${randomUUID()}`, content: Uint8Array.from(file.buffer), status: "PENDING", reviewedById: null, reviewedAt: null, reviewNotes: null },
      select: { id: true, requirementId: true, fileName: true, mimeType: true, sizeBytes: true, status: true, createdAt: true },
    });
  }

  async downloadRequirementDocument(submissionId: string, requesterId: string, staffAccess = false) {
    const submission = await this.prisma.degreeRequirementSubmission.findUnique({
      where: { id: submissionId },
      include: { application: { select: { userId: true, applicationNumber: true } } },
    });
    if (!submission) throw new NotFoundException("Admission document not found.");
    if (!staffAccess && submission.application.userId !== requesterId) {
      throw new ForbiddenException("You can only download documents from your own application.");
    }
    if (!submission.content) throw new NotFoundException("The stored document content is unavailable.");
    const safeName = String(submission.fileName || "admission-document")
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .slice(0, 120) || "admission-document";
    return {
      fileName: safeName,
      mimeType: submission.mimeType,
      content: Buffer.from(submission.content),
      applicationNumber: submission.application.applicationNumber,
    };
  }

  async submitApplication(userId: string, applicationId: string) {
    const application = await this.prisma.degreeApplication.findUnique({
      where: { id: applicationId },
      include: { targetProgram: { include: { admissionRequirements: { where: { isActive: true, isRequired: true } } } }, submissions: true },
    });
    if (!application) throw new NotFoundException("Degree application not found.");
    if (application.userId !== userId) throw new ForbiddenException();
    if (!["DRAFT", "FOR_CORRECTION"].includes(application.status)) throw new ConflictException("Application is not ready for submission.");
    const submitted = new Set(application.submissions.filter((s) => s.content && s.status !== "REJECTED").map((s) => s.requirementId));
    const missing = application.targetProgram.admissionRequirements.filter((r) => !submitted.has(r.id));
    if (missing.length) throw new BadRequestException({ message: "Complete all required admission documents.", missing: missing.map((r) => ({ code: r.code, title: r.title })) });
    return this.prisma.degreeApplication.update({
      where: { id: applicationId }, data: { status: "SUBMITTED", submittedAt: new Date() },
      select: { id: true, applicationNumber: true, status: true, submittedAt: true },
    });
  }

  // Decided applications stay reachable so an approved or rejected record never just disappears.
  async registrarQueue(view: "open" | "decided" = "open") {
    return this.prisma.degreeApplication.findMany({
      where: { status: { in: view === "decided" ? ["APPROVED", "REJECTED"] : ["SUBMITTED", "UNDER_REVIEW", "FOR_CORRECTION"] } },
      orderBy: view === "decided" ? { reviewedAt: "desc" } : { submittedAt: "asc" },
      include: { applicant: { select: { id: true, robloxUsername: true, displayName: true, email: true } },
        targetProgram: { include: { admissionRequirements: { where: { isActive: true }, orderBy: { code: "asc" } } } },
        previousEnrollment: { include: { program: true } },
        enrollment: { select: { enrollmentNumber: true } },
        submissions: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true, requirementId: true, fileName: true, mimeType: true, sizeBytes: true,
            status: true, reviewedAt: true, reviewNotes: true, createdAt: true,
            requirement: { select: { id: true, code: true, title: true, description: true, isRequired: true } },
          },
        } },
      take: 100,
    });
  }

  async reviewSubmission(actorId: string, submissionId: string, status: "ACCEPTED" | "REJECTED", notes?: string) {
    const submission = await this.prisma.degreeRequirementSubmission.findUnique({ where: { id: submissionId }, include: { application: true } });
    if (!submission) throw new NotFoundException("Document submission not found.");
    if (!["SUBMITTED", "UNDER_REVIEW", "FOR_CORRECTION"].includes(submission.application.status)) throw new ConflictException("This application is not under review.");
    return this.prisma.$transaction(async (tx) => {
      await tx.degreeApplication.update({ where: { id: submission.applicationId }, data: { status: "UNDER_REVIEW" } });
      return tx.degreeRequirementSubmission.update({
        where: { id: submissionId }, data: { status, reviewedById: actorId, reviewedAt: new Date(), reviewNotes: notes?.slice(0, 2000) ?? null },
        select: { id: true, status: true, reviewNotes: true, reviewedAt: true },
      });
    });
  }

  async decideApplication(actorId: string, applicationId: string, decision: "APPROVED" | "FOR_CORRECTION" | "REJECTED", notes?: string) {
    const application = await this.prisma.degreeApplication.findUnique({
      where: { id: applicationId }, include: { targetProgram: true, submissions: true },
    });
    if (!application) throw new NotFoundException("Degree application not found.");
    if (!["SUBMITTED", "UNDER_REVIEW", "FOR_CORRECTION"].includes(application.status)) throw new ConflictException("Application cannot be decided in its current state.");
    if (decision === "APPROVED") {
      const level = levelForCode(application.targetProgram.code);
      if (!level) throw new BadRequestException("Target program has no recognized degree level.");
      const required = await this.prisma.degreeAdmissionRequirement.findMany({ where: { targetProgramId: application.targetProgramId, isActive: true, isRequired: true } });
      const accepted = new Set(application.submissions.filter((s) => s.status === "ACCEPTED" && s.content).map((s) => s.requirementId));
      if (required.some((r) => !accepted.has(r.id))) throw new ConflictException("All required documents must be accepted before admission approval.");
      const number = `ENR-${new Date().getUTCFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`;
      return this.prisma.$transaction(async (tx) => {
        const updated = await tx.degreeApplication.update({ where: { id: applicationId }, data: {
          status: "APPROVED", reviewedAt: new Date(), reviewedById: actorId, reviewNotes: notes?.slice(0, 2000) ?? null,
          enrollment: { create: { enrollmentNumber: number, userId: application.userId, programId: application.targetProgramId,
            degreeLevel: level, previousEnrollmentId: application.previousEnrollmentId } },
        }, include: { enrollment: true, targetProgram: true } });
        await tx.auditEvent.create({ data: { actorId, action: "DEGREE_APPLICATION_APPROVED", targetType: "DegreeApplication", targetId: applicationId } });
        return updated;
      });
    }
    return this.prisma.degreeApplication.update({ where: { id: applicationId }, data: {
      status: decision, reviewedAt: new Date(), reviewedById: actorId, reviewNotes: notes?.slice(0, 2000) ?? null,
    }, select: { id: true, applicationNumber: true, status: true, reviewedAt: true, reviewNotes: true } });
  }

  async completeEnrollment(actorId: string, enrollmentId: string) {
    const enrollment = await this.prisma.academicEnrollment.findUnique({ where: { id: enrollmentId } });
    if (!enrollment) throw new NotFoundException("Academic enrollment not found.");
    if (enrollment.status !== "ACTIVE") throw new ConflictException("Only active enrollments can be marked completed.");
    return this.prisma.$transaction(async (tx) => {
      const result = await tx.academicEnrollment.update({ where: { id: enrollmentId }, data: { status: "COMPLETED", completedAt: new Date() } });
      await tx.auditEvent.create({ data: { actorId, action: "ACADEMIC_ENROLLMENT_COMPLETED", targetType: "AcademicEnrollment", targetId: enrollmentId } });
      return result;
    });
  }

  async issueCor(actorId: string, enrollmentId: string, file: UploadedDocument) {
    if (!file?.buffer || file.mimetype !== "application/pdf" || file.buffer.subarray(0, 5).toString() !== "%PDF-") {
      throw new BadRequestException("A valid generated COR PDF is required.");
    }
    if (file.size > 5 * 1024 * 1024) throw new BadRequestException("COR PDF must not exceed 5 MB.");
    const enrollment = await this.prisma.academicEnrollment.findUnique({ where: { id: enrollmentId } });
    if (!enrollment || enrollment.status === "WITHDRAWN") throw new NotFoundException("Eligible academic enrollment not found.");
    if (await this.prisma.corRecord.findUnique({ where: { enrollmentId } })) throw new ConflictException("A COR has already been issued for this enrollment.");
    return this.prisma.$transaction(async (tx) => {
      const cor = await tx.corRecord.create({ data: {
        corNumber: `COR-${new Date().getUTCFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`,
        verificationCode: randomUUID().replace(/-/g, "").slice(0, 20).toUpperCase(),
        userId: enrollment.userId, enrollmentId, issuedById: actorId, pdfContent: Uint8Array.from(file.buffer),
      }, select: { id: true, corNumber: true, verificationCode: true, status: true, issuedAt: true, enrollmentId: true } });
      await tx.auditEvent.create({ data: { actorId, action: "COR_ISSUED", targetType: "CorRecord", targetId: cor.id } });
      return cor;
    });
  }

  async registrarEnrollments() {
    return this.prisma.academicEnrollment.findMany({
      orderBy: { startedAt: "desc" },
      take: 200,
      select: {
        id: true, enrollmentNumber: true, degreeLevel: true, status: true, startedAt: true, completedAt: true,
        student: { select: { id: true, displayName: true, robloxUsername: true, cadetRecord: { select: { cadetNumber: true } } } },
        program: { select: { id: true, code: true, name: true } },
      },
    });
  }

  async transcript(enrollmentId: string, requesterId: string, staffAccess = false) {
    const enrollment = await this.prisma.academicEnrollment.findUnique({
      where: { id: enrollmentId },
      include: {
        student: { select: { id: true, displayName: true, robloxUsername: true, cadetRecord: { select: { cadetNumber: true } } } },
        program: { select: { id: true, code: true, name: true } },
      },
    });
    if (!enrollment) throw new NotFoundException("Academic enrollment not found.");
    if (!staffAccess && enrollment.userId !== requesterId) throw new ForbiddenException("You can only view your own transcript.");

    const phases = await this.prisma.trainingPhase.findMany({
      where: { programId: enrollment.programId, isActive: true },
      orderBy: { sequence: "asc" },
      include: {
        subjects: {
          where: { isActive: true },
          orderBy: { code: "asc" },
          include: {
            assessments: {
              where: { isActive: true },
              orderBy: { createdAt: "asc" },
              include: {
                grades: {
                  where: { candidateId: enrollment.userId },
                  select: { id: true, score: true, remarks: true, updatedAt: true },
                },
              },
            },
          },
        },
      },
    });

    const transcriptPhases = phases.map((phase) => ({
      id: phase.id,
      code: phase.code,
      name: phase.name,
      sequence: phase.sequence,
      subjects: phase.subjects.map((subject) => {
        const assessments = subject.assessments.map((assessment) => {
          const grade = assessment.grades[0] ?? null;
          return {
            id: assessment.id,
            title: assessment.title,
            maxScore: assessment.maxScore,
            score: grade?.score ?? null,
            percentage: grade ? Number(((grade.score / assessment.maxScore) * 100).toFixed(2)) : null,
            remarks: grade?.remarks ?? null,
            updatedAt: grade?.updatedAt ?? null,
          };
        });
        const graded = assessments.filter((item) => item.score !== null);
        const earned = graded.reduce((sum, item) => sum + (item.score ?? 0), 0);
        const possible = graded.reduce((sum, item) => sum + item.maxScore, 0);
        return {
          id: subject.id,
          code: subject.code,
          title: subject.title,
          units: subject.units,
          assessments,
          gradedAssessments: graded.length,
          totalAssessments: assessments.length,
          percentage: possible > 0 ? Number(((earned / possible) * 100).toFixed(2)) : null,
        };
      }),
    }));

    const allSubjects = transcriptPhases.flatMap((phase) => phase.subjects);
    const gradedSubjects = allSubjects.filter((subject) => subject.percentage !== null);
    const earned = gradedSubjects.reduce((sum, subject) => sum + subject.assessments.reduce((n, a) => n + (a.score ?? 0), 0), 0);
    const possible = gradedSubjects.reduce((sum, subject) => sum + subject.assessments.reduce((n, a) => n + (a.score === null ? 0 : a.maxScore), 0), 0);

    return {
      student: {
        ...enrollment.student,
        cadetNumber: enrollment.student.cadetRecord?.cadetNumber ?? null,
      },
      enrollment: {
        id: enrollment.id,
        enrollmentNumber: enrollment.enrollmentNumber,
        status: enrollment.status,
        degreeLevel: enrollment.degreeLevel,
        startedAt: enrollment.startedAt,
        completedAt: enrollment.completedAt,
      },
      program: { id: enrollment.program.id, code: enrollment.program.code, name: enrollment.program.name },
      phases: transcriptPhases,
      summary: {
        phaseCount: transcriptPhases.length,
        subjectCount: allSubjects.length,
        gradedSubjectCount: gradedSubjects.length,
        assessmentCount: allSubjects.reduce((sum, subject) => sum + subject.totalAssessments, 0),
        gradedAssessmentCount: allSubjects.reduce((sum, subject) => sum + subject.gradedAssessments, 0),
        percentage: possible > 0 ? Number(((earned / possible) * 100).toFixed(2)) : null,
        gradingNote: "Percentages are descriptive totals only. No pass/fail decision or GPA is inferred because an official grading scale has not been configured.",
      },
    };
  }

  async downloadCor(userId: string, enrollmentId: string) {
    const enrollment = await this.prisma.academicEnrollment.findUnique({
      where: { id: enrollmentId },
      include: { cor: true },
    });
    if (!enrollment?.cor) throw new NotFoundException("COR not found for this enrollment.");
    if (enrollment.userId !== userId) throw new ForbiddenException("You can only download your own COR.");
    if (enrollment.cor.status !== "ISSUED") throw new ConflictException("This COR is no longer valid.");
    if (!enrollment.cor.pdfContent) throw new NotFoundException("The COR PDF is not available.");
    return { corNumber: enrollment.cor.corNumber, content: Buffer.from(enrollment.cor.pdfContent) };
  }

  async verifyCor(code: string) {
    const { verificationCode, claimedCadetNumber } = parseCorVerificationInput(code);
    if (!verificationCode) throw new NotFoundException("COR verification code not found.");
    const cor = await this.prisma.corRecord.findUnique({
      where: { verificationCode },
      include: {
        enrollment: { include: { program: true } },
        student: { select: { robloxUsername: true, cadetRecord: { select: { cadetNumber: true } } } },
      },
    });
    if (!cor) throw new NotFoundException("COR verification code not found.");
    const cadetNumber = cor.student.cadetRecord?.cadetNumber ?? null;
    const cadetIdMatched =
      claimedCadetNumber === null
        ? true
        : Boolean(cadetNumber && cadetNumber.toUpperCase() === claimedCadetNumber);
    const valid = cor.status === "ISSUED" && cadetIdMatched;
    return {
      valid,
      corNumber: cor.corNumber,
      status: cadetIdMatched ? cor.status : "CADET_ID_MISMATCH",
      issuedAt: cor.issuedAt,
      cadetNumber,
      cadetIdFormat: cadetNumber ? classifyCadetNumber(cadetNumber) : null,
      cadetIdMatched,
      robloxUsername: cor.student.robloxUsername,
      program: cor.enrollment.program.name,
      enrollmentNumber: cor.enrollment.enrollmentNumber,
      degreeLevel: cor.enrollment.degreeLevel,
    };
  }
}
