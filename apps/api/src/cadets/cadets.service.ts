import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

const statuses = ["ACTIVE", "ON_LEAVE", "SUSPENDED", "GRADUATED", "DISMISSED"] as const;

@Injectable()
export class CadetsService {
  constructor(private readonly prisma: PrismaService) {}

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
    const application = await this.prisma.application.findUnique({
      where: { id: dto.applicationId },
      select: { id: true, applicantId: true, status: true },
    });
    if (!application) throw new NotFoundException("Application not found.");
    if (application.status !== "ACCEPTED") throw new ConflictException("Only accepted applicants can be enrolled as cadets.");

    if (dto.batchId) {
      const batch = await this.prisma.cadetBatch.findUnique({ where: { id: dto.batchId } });
      if (!batch || !batch.isActive) throw new NotFoundException("Active cadet batch not found.");
    }
    const role = await this.prisma.role.findUnique({ where: { key: "OFFICER_CANDIDATE" } });
    if (!role) throw new NotFoundException("Officer Candidate role is not configured.");

    // Serialize number allocation so simultaneous enrollments cannot generate the same cadet number.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        return await this.prisma.$transaction(async tx => {
          const duplicate = await tx.cadetRecord.findFirst({
            where: { OR: [{ applicationId: application.id }, { userId: application.applicantId }] },
            select: { id: true },
          });
          if (duplicate) throw new ConflictException("This applicant is already registered as a cadet.");

          const count = await tx.cadetRecord.count();
          const cadetNumber = `OCS-${new Date().getUTCFullYear()}-${String(count + 1).padStart(5, "0")}`;
          await tx.userRole.upsert({
            where: { userId_roleId: { userId: application.applicantId, roleId: role.id } },
            update: {},
            create: { userId: application.applicantId, roleId: role.id, assignedBy: actorId },
          });
          const cadet = await tx.cadetRecord.create({
            data: {
              userId: application.applicantId,
              applicationId: application.id,
              cadetNumber,
              batchId: dto.batchId || null,
              admittedAt: dto.admittedAt ? new Date(dto.admittedAt) : new Date(),
            },
            include: { user: { select: { id: true, displayName: true, robloxUsername: true } }, batch: true },
          });
          await tx.auditEvent.create({
            data: { actorId, action: "CADET_ENROLLED", targetType: "CadetRecord", targetId: cadet.id, metadata: { applicationId: application.id, cadetNumber } },
          });
          return cadet;
        }, { isolationLevel: "Serializable" });
      } catch (error) {
        if (error instanceof ConflictException || (typeof error === "object" && error !== null && "getStatus" in error)) throw error;
        const code = typeof error === "object" && error !== null && "code" in error ? String((error as { code: unknown }).code) : "";
        if (code === "P2034" || code === "P2002") {
          const duplicate = await this.prisma.cadetRecord.findFirst({
            where: { OR: [{ applicationId: application.id }, { userId: application.applicantId }] },
            select: { id: true },
          });
          if (duplicate) throw new ConflictException("This applicant is already registered as a cadet.");
          if (attempt < 2) continue;
        }
        throw error;
      }
    }
    throw new ConflictException("Cadet number allocation conflicted with another enrollment. Please retry.");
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
