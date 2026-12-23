import { ConflictException, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import { NotificationType } from "../generated/prisma";

@Injectable()
export class AcademicsService {
  constructor(private readonly prisma: PrismaService, @Optional() private readonly notifications?: NotificationsService) {}

  programs() {
    return this.prisma.trainingProgram.findMany({
      where: { isActive: true },
      include: { _count: { select: { phases: true } } },
      orderBy: { name: "asc" },
    });
  }

  async createProgram(dto: { code: string; name: string; description?: string }, actorId: string) {
    const code = dto.code.trim().toUpperCase();
    if (await this.prisma.trainingProgram.findUnique({ where: { phaseId_code: { phaseId, code } } })) {
      throw new ConflictException("Program code already exists.");
    }
    const program = await this.prisma.trainingProgram.create({
      data: { code, name: dto.name.trim(), description: dto.description?.trim() || null },
    });
    await this.prisma.auditEvent.create({
      data: { actorId, action: "ACADEMIC_PROGRAM_CREATED", targetType: "TrainingProgram", targetId: program.id },
    });
    return program;
  }

  async phases(programId: string) {
    const program = await this.prisma.trainingProgram.findUnique({ where: { id: programId } });
    if (!program) throw new NotFoundException("Academic program not found.");
    return this.prisma.trainingPhase.findMany({
      where: { programId, isActive: true },
      include: { _count: { select: { subjects: true } } },
      orderBy: { sequence: "asc" },
    });
  }

  async createPhase(programId: string, dto: { code: string; name: string; sequence: number; description?: string }, actorId: string) {
    const program = await this.prisma.trainingProgram.findUnique({ where: { id: programId } });
    if (!program || !program.isActive) throw new NotFoundException("Active academic program not found.");
    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.trainingPhase.findFirst({
      where: { programId, OR: [{ code }, { sequence: dto.sequence }] },
    });
    if (existing) throw new ConflictException("Phase code or sequence already exists in this program.");
    const phase = await this.prisma.trainingPhase.create({
      data: { programId, code, name: dto.name.trim(), sequence: dto.sequence, description: dto.description?.trim() || null },
    });
    await this.prisma.auditEvent.create({
      data: { actorId, action: "ACADEMIC_PHASE_CREATED", targetType: "TrainingPhase", targetId: phase.id },
    });
    return phase;
  }

  async subjects(phaseId: string) {
    const phase = await this.prisma.trainingPhase.findUnique({ where: { id: phaseId } });
    if (!phase) throw new NotFoundException("Training phase not found.");
    return this.prisma.academicSubject.findMany({
      where: { phaseId, isActive: true },
      include: { instructor: { select: { id: true, displayName: true, robloxUsername: true } } },
      orderBy: { code: "asc" },
    });
  }

  async createSubject(phaseId: string, dto: { code: string; title: string; units: number; description?: string }, actorId: string) {
    const phase = await this.prisma.trainingPhase.findUnique({ where: { id: phaseId } });
    if (!phase || !phase.isActive) throw new NotFoundException("Active training phase not found.");
    const code = dto.code.trim().toUpperCase();
    if (await this.prisma.academicSubject.findUnique({ where: { code } })) {
      throw new ConflictException("This phase already has that subject code.");
    }
    const subject = await this.prisma.academicSubject.create({
      data: { phaseId, code, title: dto.title.trim(), units: dto.units, description: dto.description?.trim() || null },
    });
    await this.prisma.auditEvent.create({
      data: { actorId, action: "ACADEMIC_SUBJECT_CREATED", targetType: "AcademicSubject", targetId: subject.id },
    });
    return subject;
  }

  async assignInstructor(subjectId: string, instructorId: string, actorId: string) {
    const [subject, instructor] = await Promise.all([
      this.prisma.academicSubject.findUnique({ where: { id: subjectId } }),
      this.prisma.user.findUnique({
        where: { id: instructorId },
        include: { roles: { include: { role: { select: { key: true } } } } },
      }),
    ]);
    if (!subject || !subject.isActive) throw new NotFoundException("Active subject not found.");
    const eligible = instructor?.status === "ACTIVE" && instructor.roles.some(({ role }) =>
      ["INSTRUCTOR", "ACADEMIC_OFFICER", "TRAINING_OFFICER", "OCS_SUPERINTENDENT", "SUPER_ADMIN"].includes(role.key),
    );
    if (!instructor || !eligible) throw new ConflictException("Instructor must be an active account with an academic or training role.");
    const updated = await this.prisma.academicSubject.update({
      where: { id: subjectId },
      data: { instructorId },
      include: { instructor: { select: { id: true, displayName: true, robloxUsername: true } } },
    });
    await this.prisma.auditEvent.create({
      data: { actorId, action: "ACADEMIC_INSTRUCTOR_ASSIGNED", targetType: "AcademicSubject", targetId: subjectId, metadata: { instructorId } },
    });
    await this.notifications?.notify({
      userId: instructorId,
      type: NotificationType.STAFF_ASSIGNMENT,
      title: "Academic teaching assignment",
      message: "You have been assigned as instructor for " + subject.code + " - " + subject.title + ". Sign in to review your academic workspace.",
      href: "/staff/academics",
      metadata: { subjectId },
    });
    return updated;
  }
}
