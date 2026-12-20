import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { MailerService } from "../mail/mailer.service";
import { PrismaService } from "../prisma/prisma.service";

const statuses = ["ACTIVE", "ON_LEAVE", "SUSPENDED", "GRADUATED", "DISMISSED"] as const;

@Injectable()
export class CadetsService {
  constructor(private readonly prisma: PrismaService, private readonly mailer: MailerService) {}

  list(q: string) {
    return this.prisma.cadetRecord.findMany({
      where: q ? { OR: [
        { cadetNumber: { contains: q, mode: "insensitive" } },
        { user: { displayName: { contains: q, mode: "insensitive" } } },
        { user: { robloxUsername: { contains: q, mode: "insensitive" } } },
        { batch: { name: { contains: q, mode: "insensitive" } } },
      ] } : {},
      include: { user: { select: { id: true, displayName: true, robloxUsername: true, robloxUserId: true } }, batch: true, application: { select: { trackingCode: true, program: true, course: true } } },
      orderBy: { cadetNumber: "asc" },
    });
  }

  batches() {
    return this.prisma.cadetBatch.findMany({ where: { isActive: true }, include: { _count: { select: { cadets: true } } }, orderBy: { startsAt: "desc" } });
  }

  async createBatch(dto: { code: string; name: string; startsAt?: string; endsAt?: string }, actorId: string) {
    const code = dto.code.trim().toUpperCase();
    if (dto.endsAt && dto.startsAt && new Date(dto.endsAt) < new Date(dto.startsAt)) throw new BadRequestException("Batch end date cannot be before its start date.");
    if (await this.prisma.cadetBatch.findUnique({ where: { code } })) throw new ConflictException("Cadet batch code already exists.");
    const batch = await this.prisma.cadetBatch.create({ data: { code, name: dto.name.trim(), startsAt: dto.startsAt ? new Date(dto.startsAt) : null, endsAt: dto.endsAt ? new Date(dto.endsAt) : null } });
    await this.prisma.auditEvent.create({ data: { actorId, action: "CADET_BATCH_CREATED", targetType: "CadetBatch", targetId: batch.id } });
    return batch;
  }

  async enroll(dto: { applicationId: string; batchId?: string; admittedAt?: string }, actorId: string) {
    const application = await this.prisma.application.findUnique({ where: { id: dto.applicationId }, include: { applicant: { include: { roles: { include: { role: { select: { key: true } } } } } } } });
    if (!application) throw new NotFoundException("Application not found.");
    if (!application.applicant.email) throw new ConflictException("A valid email address is required before enrollment so the cadet can receive their COR.");
    if (application.status !== "ACCEPTED") throw new ConflictException("Only accepted applicants can be enrolled as cadets.");
    if (await this.prisma.cadetRecord.findFirst({ where: { OR: [{ applicationId: application.id }, { userId: application.applicantId }] } })) throw new ConflictException("This applicant is already registered as a cadet.");
    if (dto.batchId) {
      const batch = await this.prisma.cadetBatch.findUnique({ where: { id: dto.batchId } });
      if (!batch || !batch.isActive) throw new NotFoundException("Active cadet batch not found.");
    }
    const role = await this.prisma.role.findUnique({ where: { key: "OFFICER_CANDIDATE" } });
    if (!role) throw new NotFoundException("Officer Candidate role is not configured.");
    const program = await this.prisma.trainingProgram.findUnique({ where: { code: application.program.trim().toUpperCase() } });
    if (!program || !program.isActive) throw new ConflictException("The applicant's academic program is not configured. Configure the program and its first phase before enrollment.");
    const firstPhase = await this.prisma.trainingPhase.findFirst({ where: { programId: program.id, sequence: 1, isActive: true }, include: { subjects: { where: { isActive: true }, orderBy: { code: "asc" } } } });
    if (!firstPhase || firstPhase.subjects.length === 0) throw new ConflictException("The program's first phase has no active subjects. Add its subjects before enrolling cadets.");
    const count = await this.prisma.cadetRecord.count();
    const cadetNumber = `OCS-${new Date().getUTCFullYear()}-${String(count + 1).padStart(5, "0")}`;
    const verificationCode = randomBytes(16).toString("hex").toUpperCase();
    const corNumber = `COR-${new Date().getUTCFullYear()}-${String(count + 1).padStart(5, "0")}`;
    const record = await this.prisma.$transaction(async tx => {
      await tx.userRole.upsert({ where: { userId_roleId: { userId: application.applicantId, roleId: role.id } }, update: {}, create: { userId: application.applicantId, roleId: role.id, assignedBy: actorId } });
      const cadet = await tx.cadetRecord.create({ data: { userId: application.applicantId, applicationId: application.id, cadetNumber, batchId: dto.batchId || null, admittedAt: dto.admittedAt ? new Date(dto.admittedAt) : new Date() }, include: { user: { select: { id: true, displayName: true, robloxUsername: true, email: true } }, batch: true } });
      const totalUnits = firstPhase.subjects.reduce((sum, subject) => sum + subject.units, 0);
      const cor = await tx.corRecord.create({ data: {
        cadetId: cadet.id, corNumber, verificationCode, programCode: program.code, programName: program.name,
        phaseCode: firstPhase.code, phaseName: firstPhase.name, totalUnits,
        subjects: { create: firstPhase.subjects.map(subject => ({ subjectCode: subject.code, title: subject.title, units: subject.units })) },
      }, include: { subjects: true } });
      await tx.auditEvent.create({ data: { actorId, action: "CADET_ENROLLED", targetType: "CadetRecord", targetId: cadet.id, metadata: { applicationId: application.id, cadetNumber, corNumber: cor.corNumber } } });
      await tx.auditEvent.create({ data: { actorId, action: "COR_ISSUED", targetType: "CorRecord", targetId: cor.id, metadata: { cadetId: cadet.id, corNumber, verificationCode } } });
      return { ...cadet, cor };
    });
    let emailSent = false;
    if (record.user.email) {
      try {
        emailSent = await this.mailer.sendCadetEnrollment({
          email: record.user.email, robloxUsername: record.user.robloxUsername ?? record.user.displayName,
          cadetNumber: record.cadetNumber, corNumber: record.cor.corNumber,
          corUrl: "/candidate/cor", programName: program.name, phaseName: firstPhase.name,
        });
      } catch {
        await this.prisma.auditEvent.create({ data: { actorId, action: "CADET_ENROLLMENT_EMAIL_FAILED", targetType: "CadetRecord", targetId: record.id, metadata: { corNumber: record.cor.corNumber } } });
      }
    }
    return { ...record, emailSent };
  }

  async updateStatus(id: string, dto: { status: string; notes?: string }, actorId: string) {
    if (!statuses.includes(dto.status as typeof statuses[number])) throw new BadRequestException("Unsupported cadet status.");
    const existing = await this.prisma.cadetRecord.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Cadet record not found.");
    const updated = await this.prisma.cadetRecord.update({ where: { id }, data: { status: dto.status as typeof statuses[number], notes: dto.notes?.trim() || null }, include: { user: { select: { id: true, displayName: true, robloxUsername: true } }, batch: true } });
    await this.prisma.auditEvent.create({ data: { actorId, action: "CADET_STATUS_UPDATED", targetType: "CadetRecord", targetId: id, metadata: { from: existing.status, to: dto.status, notes: dto.notes?.trim() || null } } });
    return updated;
  }
}
