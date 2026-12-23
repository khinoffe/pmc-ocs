import { ForbiddenException, BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import { NotificationType } from "../generated/prisma";

const areas = ["ACADEMIC", "ATTENDANCE", "DISCIPLINE", "LOGISTICS", "ADMINISTRATIVE"] as const;

@Injectable()
export class GraduationService {
  constructor(private readonly prisma: PrismaService, private readonly notifications: NotificationsService) {}

  async list(q = "") {
    return this.prisma.cadetRecord.findMany({
      where: q ? { OR: [
        { cadetNumber: { contains: q, mode: "insensitive" } },
        { user: { robloxUsername: { contains: q, mode: "insensitive" } } },
        { user: { displayName: { contains: q, mode: "insensitive" } } },
        { batch: { name: { contains: q, mode: "insensitive" } } },
      ] } : {},
      include: {
        user: { select: { id: true, displayName: true, robloxUsername: true } },
        batch: true,
        application: { select: { course: true, program: true } },
        completionClearances: { include: { reviewedBy: { select: { displayName: true } } }, orderBy: { area: "asc" } },
        graduationRecord: { include: { commissioning: true } },
      },
      orderBy: { cadetNumber: "asc" },
    });
  }

  async updateClearance(cadetId: string, dto: { area: typeof areas[number]; status: "CLEARED" | "NOT_CLEARED"; notes: string }, actorId: string) {
    if (!areas.includes(dto.area)) throw new BadRequestException("Unsupported clearance area.");
    const cadet = await this.prisma.cadetRecord.findUnique({ where: { id: cadetId } });
    if (!cadet) throw new NotFoundException("Cadet record not found.");
    if (cadet.status !== "ACTIVE") throw new ConflictException("Only active cadets can undergo completion clearance.");
    if (dto.notes.trim().length < 5) throw new BadRequestException("A meaningful clearance note is required.");
    const result = await this.prisma.$transaction(async tx => {
      const row = await tx.completionClearance.upsert({
        where: { cadetId_area: { cadetId, area: dto.area } },
        create: { cadetId, area: dto.area, status: dto.status, notes: dto.notes.trim(), reviewedById: actorId, reviewedAt: new Date() },
        update: { status: dto.status, notes: dto.notes.trim(), reviewedById: actorId, reviewedAt: new Date() },
      });
      await tx.auditEvent.create({ data: { actorId, action: "CADET_COMPLETION_CLEARANCE_RECORDED", targetType: "CompletionClearance", targetId: row.id, metadata: { cadetId, area: dto.area, status: dto.status } } });
      return row;
    });
    return result;
  }

  async issueGraduation(cadetId: string, dto: { graduationDate: string; honors?: string }, actorId: string) {
    const cadet = await this.prisma.cadetRecord.findUnique({
      where: { id: cadetId },
      include: { application: { select: { course: true, program: true } }, batch: true, completionClearances: true, user: { select: { id: true } } },
    });
    if (!cadet) throw new NotFoundException("Cadet record not found.");
    if (cadet.status !== "ACTIVE") throw new ConflictException("Only active cadets may be graduated.");
    if (await this.prisma.graduationRecord.findUnique({ where: { cadetId } })) throw new ConflictException("A graduation record already exists for this cadet.");
    const missing = areas.filter(area => !cadet.completionClearances.some(c => c.area === area && c.status === "CLEARED"));
    if (missing.length) throw new ConflictException("Graduation is blocked. Required clearances are incomplete or not cleared: " + missing.join(", "));
    const graduationDate = new Date(dto.graduationDate);
    if (Number.isNaN(graduationDate.getTime())) throw new BadRequestException("A valid graduation date is required.");
    if (graduationDate.getTime() > Date.now() + 365 * 24 * 60 * 60 * 1000) throw new BadRequestException("Graduation date is too far in the future.");
    const year = graduationDate.getUTCFullYear();
    const graduationNo = `PMC-OCS-GRAD-${year}-${randomBytes(4).toString("hex").toUpperCase()}`;
    const record = await this.prisma.$transaction(async tx => {
      const record = await tx.graduationRecord.create({
        data: {
          cadetId, graduationNo, graduationDate,
          courseCode: cadet.application.course.toUpperCase(),
          programCode: cadet.application.program.toUpperCase(),
          batchSnapshot: cadet.batch?.name ?? null,
          honors: dto.honors?.trim() || null,
          issuedById: actorId,
        },
      });
      await tx.cadetRecord.update({ where: { id: cadetId }, data: { status: "GRADUATED" } });
      await tx.auditEvent.create({ data: { actorId, action: "CADET_GRADUATION_ISSUED", targetType: "GraduationRecord", targetId: record.id, metadata: { cadetId, graduationNo, graduationDate: graduationDate.toISOString() } } });
      return record;
    });
    await this.notifications.notify({ userId: cadet.user.id, type: NotificationType.ACADEMIC_ANNOUNCEMENT, title: "Graduation record issued", message: `Your PMC OCS graduation record ${graduationNo} has been issued.`, href: "/candidate/graduation" });
    return record;
  }

  async commission(cadetId: string, dto: { rankName: string; unitName: string; positionName: string; commissionedAt: string }, actorId: string) {
    const cadet = await this.prisma.cadetRecord.findUnique({ where: { id: cadetId }, include: { user: { select: { id: true } }, graduationRecord: true } });
    if (!cadet) throw new NotFoundException("Cadet record not found.");
    if (cadet.status !== "GRADUATED" || !cadet.graduationRecord || cadet.graduationRecord.status !== "ISSUED") throw new ConflictException("Only a cadet with a valid issued graduation record can be commissioned.");
    if (await this.prisma.commissioningRecord.findUnique({ where: { cadetId } })) throw new ConflictException("A commissioning record already exists for this cadet.");
    const commissionedAt = new Date(dto.commissionedAt);
    if (Number.isNaN(commissionedAt.getTime())) throw new BadRequestException("A valid commissioning date is required.");
    const fields = [dto.rankName, dto.unitName, dto.positionName];
    if (fields.some(v => !v?.trim())) throw new BadRequestException("Rank, unit, and position are required.");
    const commissioningNo = `PMC-OCS-COM-${commissionedAt.getUTCFullYear()}-${randomBytes(4).toString("hex").toUpperCase()}`;
    const record = await this.prisma.$transaction(async tx => {
      const record = await tx.commissioningRecord.create({
        data: {
          cadetId, graduationId: cadet.graduationRecord!.id, commissioningNo,
          rankName: dto.rankName.trim(), unitName: dto.unitName.trim(), positionName: dto.positionName.trim(),
          commissionedAt, approvedById: actorId,
        },
      });
      await tx.auditEvent.create({ data: { actorId, action: "CADET_COMMISSIONED", targetType: "CommissioningRecord", targetId: record.id, metadata: { cadetId, commissioningNo, graduationNo: cadet.graduationRecord!.graduationNo } } });
      return record;
    });
    await this.notifications.notify({ userId: cadet.user.id, type: NotificationType.ACADEMIC_ANNOUNCEMENT, title: "Commissioning record issued", message: `Your PMC OCS commissioning record ${commissioningNo} has been issued.`, href: "/candidate/graduation" });
    return record;
  }

  async mine(userId: string) {
    const cadet = await this.prisma.cadetRecord.findUnique({
      where: { userId },
      include: {
        user: { select: { robloxUsername: true, displayName: true } },
        application: { select: { course: true, program: true } },
        batch: true,
        completionClearances: { select: { area: true, status: true, notes: true, reviewedAt: true } },
        graduationRecord: { include: { commissioning: true } },
      },
    });
    if (!cadet) throw new NotFoundException("Cadet record not found.");
    if (cadet.graduationRecord?.status !== "ISSUED") throw new ForbiddenException("Graduation records open after your graduation has been officially recorded.");
    return cadet;
  }
}
