import { BadRequestException, ConflictException, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { NotificationType } from "../generated/prisma";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class GradingService {
  constructor(private readonly prisma: PrismaService, @Optional() private readonly notifications?: NotificationsService) {}

  async createAssessment(subjectId: string, dto: { title: string; description?: string; maxScore: number; dueAt?: string }, actorId: string) {
    const subject = await this.prisma.academicSubject.findUnique({ where: { id: subjectId } });
    if (!subject || !subject.isActive) throw new NotFoundException("Active academic subject not found.");
    const assessment = await this.prisma.academicAssessment.create({
      data: { subjectId, title: dto.title.trim(), description: dto.description?.trim() || null, maxScore: dto.maxScore, dueAt: dto.dueAt ? new Date(dto.dueAt) : null, createdById: actorId },
    });
    await this.prisma.auditEvent.create({ data: { actorId, action: "ACADEMIC_ASSESSMENT_CREATED", targetType: "AcademicAssessment", targetId: assessment.id } });
    return assessment;
  }

  async assessments(subjectId: string) {
    const subject = await this.prisma.academicSubject.findUnique({ where: { id: subjectId } });
    if (!subject) throw new NotFoundException("Academic subject not found.");
    return this.prisma.academicAssessment.findMany({ where: { subjectId, isActive: true }, include: { _count: { select: { grades: true } } }, orderBy: { createdAt: "desc" } });
  }

  async recordGrade(assessmentId: string, dto: { candidateId: string; score: number; remarks?: string }, actorId: string) {
    const [assessment, candidate] = await Promise.all([
      this.prisma.academicAssessment.findUnique({ where: { id: assessmentId }, include: { subject: true } }),
      this.prisma.user.findUnique({ where: { id: dto.candidateId }, include: { roles: { include: { role: { select: { key: true } } } } } }),
    ]);
    if (!assessment || !assessment.isActive) throw new NotFoundException("Active assessment not found.");
    if (!candidate || !candidate.roles.some(({ role }) => role.key === "OFFICER_CANDIDATE")) throw new NotFoundException("Officer candidate account not found.");
    if (dto.score > assessment.maxScore) throw new BadRequestException("Score cannot exceed the assessment maximum.");
    const enrolled = await this.prisma.academicEnrollment.findFirst({
      where: { userId: dto.candidateId, status: "ACTIVE", program: { phases: { some: { subjects: { some: { id: assessment.subjectId } } } } } },
      select: { id: true },
    });
    if (!enrolled) throw new ConflictException("This candidate has no active enrollment in the subject's program.");
    const previous = await this.prisma.academicGrade.findUnique({ where: { assessmentId_candidateId: { assessmentId, candidateId: dto.candidateId } }, select: { score: true } });
    const grade = await this.prisma.academicGrade.upsert({
      where: { assessmentId_candidateId: { assessmentId, candidateId: dto.candidateId } },
      create: { assessmentId, candidateId: dto.candidateId, score: dto.score, remarks: dto.remarks?.trim() || null, recordedById: actorId },
      update: { score: dto.score, remarks: dto.remarks?.trim() || null, recordedById: actorId, updatedAt: new Date() },
    });
    await this.prisma.auditEvent.create({ data: { actorId, action: "ACADEMIC_GRADE_RECORDED", targetType: "AcademicGrade", targetId: grade.id, metadata: { assessmentId, candidateId: dto.candidateId, score: dto.score, previousScore: previous?.score ?? null, maxScore: assessment.maxScore } } });
    await this.notifications?.notify({
      userId: dto.candidateId,
      type: NotificationType.GRADE_UPDATE,
      title: "Academic grade updated",
      message: "A grade has been recorded or updated for one of your assessments. Sign in to review your academic record.",
      href: "/candidate/transcript",
    });
    return { ...grade, percentage: Number(((grade.score / assessment.maxScore) * 100).toFixed(2)) };
  }

  // Who can be graded on this assessment, with any score already recorded.
  async roster(assessmentId: string) {
    const assessment = await this.prisma.academicAssessment.findUnique({ where: { id: assessmentId }, select: { id: true, subjectId: true } });
    if (!assessment) throw new NotFoundException("Assessment not found.");
    const enrollments = await this.prisma.academicEnrollment.findMany({
      where: { status: "ACTIVE", program: { phases: { some: { subjects: { some: { id: assessment.subjectId } } } } } },
      select: {
        enrollmentNumber: true,
        student: { select: { id: true, displayName: true, robloxUsername: true, candidateGrades: { where: { assessmentId }, select: { score: true, remarks: true } } } },
      },
      orderBy: { enrollmentNumber: "asc" },
    });
    return enrollments.map(({ enrollmentNumber, student: { candidateGrades, ...student } }) => ({
      candidateId: student.id, displayName: student.displayName, robloxUsername: student.robloxUsername, enrollmentNumber,
      score: candidateGrades[0]?.score ?? null, remarks: candidateGrades[0]?.remarks ?? null,
    }));
  }

  async candidateGrades(candidateId: string) {
    const candidate = await this.prisma.user.findUnique({ where: { id: candidateId }, select: { id: true, displayName: true, robloxUsername: true, roles: { select: { role: { select: { key: true } } } } } });
    if (!candidate || !candidate.roles.some(({ role }) => role.key === "OFFICER_CANDIDATE")) throw new NotFoundException("Officer candidate account not found.");
    const grades = await this.prisma.academicGrade.findMany({
      where: { candidateId },
      include: { assessment: { include: { subject: { select: { id: true, code: true, title: true, units: true } } } } },
      orderBy: { updatedAt: "desc" },
    });
    return { candidate: { id: candidate.id, displayName: candidate.displayName, robloxUsername: candidate.robloxUsername }, grades: grades.map(g => ({ ...g, percentage: Number(((g.score / g.assessment.maxScore) * 100).toFixed(2)) })) };
  }
}
