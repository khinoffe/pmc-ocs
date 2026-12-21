import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class AlumniService {
  constructor(private readonly prisma: PrismaService) {}

  list(q = "", status?: "ACTIVE" | "INACTIVE") {
    if (status && status !== "ACTIVE" && status !== "INACTIVE") {
      throw new BadRequestException("Status must be ACTIVE or INACTIVE.");
    }
    return this.prisma.alumniRecord.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(q
          ? {
              OR: [
                { alumniNumber: { contains: q, mode: "insensitive" } },
                { cadet: { cadetNumber: { contains: q, mode: "insensitive" } } },
                { cadet: { user: { robloxUsername: { contains: q, mode: "insensitive" } } } },
                { currentRank: { contains: q, mode: "insensitive" } },
                { currentUnit: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: {
        cadet: {
          select: {
            cadetNumber: true,
            status: true,
            user: { select: { robloxUsername: true, displayName: true } },
            application: { select: { course: true, program: true } },
            batch: { select: { name: true, code: true } },
            graduationRecord: {
              select: {
                graduationNo: true,
                graduationDate: true,
                courseCode: true,
                programCode: true,
                honors: true,
                status: true,
              },
            },
            commissioningRecord: {
              select: {
                commissioningNo: true,
                rankName: true,
                unitName: true,
                positionName: true,
                commissionedAt: true,
              },
            },
          },
        },
      },
      orderBy: [{ activatedAt: "desc" }, { alumniNumber: "asc" }],
      take: 200,
    });
  }

  async activate(cadetId: string, actorId: string) {
    const cadet = await this.prisma.cadetRecord.findUnique({
      where: { id: cadetId },
      include: { graduationRecord: true, commissioningRecord: true },
    });
    if (!cadet) throw new NotFoundException("Cadet record not found.");
    if (
      cadet.status !== "GRADUATED" ||
      !cadet.graduationRecord ||
      cadet.graduationRecord.status !== "ISSUED"
    ) {
      throw new ConflictException(
        "Only graduates with a valid issued graduation record can be registered as alumni.",
      );
    }
    if (await this.prisma.alumniRecord.findUnique({ where: { cadetId } })) {
      throw new ConflictException("This graduate already has an alumni record.");
    }

    const year = cadet.graduationRecord.graduationDate.getUTCFullYear();
    const alumniNumber = `PMC-OCS-ALUM-${year}-${randomBytes(4).toString("hex").toUpperCase()}`;

    return this.prisma.$transaction(async (tx) => {
      const record = await tx.alumniRecord.create({
        data: {
          cadetId,
          alumniNumber,
          createdById: actorId,
          currentRank: cadet.commissioningRecord?.rankName ?? null,
          currentUnit: cadet.commissioningRecord?.unitName ?? null,
          currentPosition: cadet.commissioningRecord?.positionName ?? null,
        },
      });
      await tx.auditEvent.create({
        data: {
          actorId,
          action: "ALUMNI_RECORD_ACTIVATED",
          targetType: "AlumniRecord",
          targetId: record.id,
          metadata: { cadetId, alumniNumber },
        },
      });
      return record;
    });
  }

  async update(
    id: string,
    dto: {
      status?: "ACTIVE" | "INACTIVE";
      currentRank?: string;
      currentUnit?: string;
      currentPosition?: string;
      bio?: string;
    },
    actorId: string,
  ) {
    const existing = await this.prisma.alumniRecord.findUnique({
      where: { id },
      include: { cadet: { include: { graduationRecord: true } } },
    });
    if (!existing) throw new NotFoundException("Alumni record not found.");
    if (dto.status === "ACTIVE" && (
      existing.cadet.status !== "GRADUATED" ||
      !existing.cadet.graduationRecord ||
      existing.cadet.graduationRecord.status !== "ISSUED"
    )) {
      throw new ConflictException("An alumni record can only be active while its graduation record remains issued.");
    }

    const data: Record<string, unknown> = { updatedById: actorId };
    if (dto.status) data.status = dto.status;
    for (const key of ["currentRank", "currentUnit", "currentPosition", "bio"] as const) {
      if (dto[key] !== undefined) data[key] = dto[key]?.trim() || null;
    }
    if (Object.keys(data).length === 1) {
      throw new BadRequestException("Provide at least one field to update.");
    }

    return this.prisma.$transaction(async (tx) => {
      const record = await tx.alumniRecord.update({ where: { id }, data });
      await tx.auditEvent.create({
        data: {
          actorId,
          action: "ALUMNI_RECORD_UPDATED",
          targetType: "AlumniRecord",
          targetId: id,
          metadata: { changedFields: Object.keys(data).filter((key) => key !== "updatedById") },
        },
      });
      return record;
    });
  }

  async mine(userId: string) {
    const cadet = await this.prisma.cadetRecord.findUnique({
      where: { userId },
      select: {
        alumniRecord: {
          include: {
            cadet: {
              select: {
                cadetNumber: true,
                application: { select: { course: true, program: true } },
                batch: { select: { name: true } },
                graduationRecord: true,
                commissioningRecord: true,
              },
            },
          },
        },
      },
    });

    if (!cadet?.alumniRecord) {
      throw new NotFoundException("No alumni record is associated with this account.");
    }
    return cadet.alumniRecord;
  }
}
