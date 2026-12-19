import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class GradingService {
  constructor(private readonly prisma: PrismaService) {}

  candidates() {
    return this.prisma.user.findMany({
      where: {
        status: "ACTIVE",
        roles: { some: { role: { key: "OFFICER_CANDIDATE" } } },
      },
      select: { id: true, displayName: true, robloxUsername: true },
      orderBy: { displayName: "asc" },
      take: 500,
    });
  }

  private async assertSubjectGradingAccess(subjectId: string, actorId: string) {
    const subject = await this.prisma.academicSubject.findUnique({ where: { id: subjectId } });
    if (!subject) throw new NotFoundException("Academic subject not found.");
    if (subject.instructorId === actorId) return;
    const account = await this.prisma.user.findUnique({
      where: { id: actorId },
      include: { roles: { include: { role: { select: { key: true } } } } },
    });
    const elevated = account?.roles.some(({ role }) =>
      ["SUPER_ADMIN", "OCS_SUPERINTENDENT", "ACADEMIC_OFFICER", "TRAINING_OFFICER"].includes(role.key),
    );
    if (!elevated) throw new ForbiddenException("Only the assigned instructor or authorized academic leadership may manage this subject's assessments and grades.");
  }

  async createAssessment(subjectId: string, dto: { title: string; description?: string; maxScore: number; dueAt?: string }, actorId: string) {
    const subject = await this.prisma.academicSubject.findUnique({ where: { id: subjectId } });
    if (!subject || !subject.isActive) throw new NotFoundException("Active academic subject not found.");
    await this.assertSubjectGradingAccess(subjectId, actorId);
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
    await this.assertSubjectGradingAccess(assessment.subjectId, actorId);
    if (!candidate || !candidate.roles.some(({ role }) => role.key === "OFFICER_CANDIDATE")) throw new NotFoundException("Officer candidate account not found.");
    if (dto.score > assessment.maxScore) throw new BadRequestException("Score cannot exceed the assessment maximum.");
    const grade = await this.prisma.academicGrade.upsert({
      where: { assessmentId_candidateId: { assessmentId, candidateId: dto.candidateId } },
      create: { assessmentId, candidateId: dto.candidateId, score: dto.score, remarks: dto.remarks?.trim() || null, recordedById: actorId },
      update: { score: dto.score, remarks: dto.remarks?.trim() || null, recordedById: actorId, updatedAt: new Date() },
    });
    await this.prisma.auditEvent.create({ data: { actorId, action: "ACADEMIC_GRADE_RECORDED", targetType: "AcademicGrade", targetId: grade.id, metadata: { assessmentId, candidateId: dto.candidateId, score: dto.score, maxScore: assessment.maxScore } } });
    return { ...grade, percentage: Number(((grade.score / assessment.maxScore) * 100).toFixed(2)) };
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
