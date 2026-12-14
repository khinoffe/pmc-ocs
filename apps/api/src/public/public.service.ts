import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { PrismaService } from "../prisma/prisma.service";
import { CreateAnnouncementDto } from "./dto/create-announcement.dto";
import { UpdateAnnouncementDto } from "./dto/update-announcement.dto";
import { CreateRecruitmentCycleDto } from "./dto/create-recruitment-cycle.dto";

@Injectable()
export class PublicService {
  constructor(private readonly prisma: PrismaService) {}

  async announcements() {
    const now = new Date();
    return this.prisma.announcement.findMany({
      where: {
        isPublished: true,
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
        ],
      },
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      take: 12,
      select: { slug: true, title: true, excerpt: true, content: true, publishedAt: true },
    });
  }

  async recruitmentCycles() {
    const now = new Date();
    const cycles = await this.prisma.recruitmentCycle.findMany({
      where: { status: "OPEN" },
      orderBy: { opensAt: "desc" },
      select: { slug: true, title: true, description: true, opensAt: true, closesAt: true },
    });
    return cycles.filter((cycle) =>
      (!cycle.opensAt || cycle.opensAt <= now) && (!cycle.closesAt || cycle.closesAt >= now),
    );
  }

  async announcementBySlug(slug: string) {
    const now = new Date();
    const item = await this.prisma.announcement.findFirst({
      where: {
        slug,
        isPublished: true,
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
        ],
      },
      select: { slug: true, title: true, excerpt: true, content: true, publishedAt: true, startsAt: true, endsAt: true },
    });
    if (!item) throw new NotFoundException("Announcement not found.");
    return item;
  }

  async updateAnnouncement(actorId: string, id: string, dto: UpdateAnnouncementDto) {
    const existing = await this.prisma.announcement.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Announcement not found.");
    const startsAt = dto.startsAt !== undefined ? new Date(dto.startsAt) : existing.startsAt;
    const endsAt = dto.endsAt !== undefined ? new Date(dto.endsAt) : existing.endsAt;
    if (startsAt && endsAt && endsAt <= startsAt) {
      throw new ConflictException("Announcement end time must be after its start time.");
    }
    const data = {
      ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
      ...(dto.excerpt !== undefined ? { excerpt: dto.excerpt.trim() } : {}),
      ...(dto.content !== undefined ? { content: dto.content.trim() } : {}),
      ...(dto.startsAt !== undefined ? { startsAt } : {}),
      ...(dto.endsAt !== undefined ? { endsAt } : {}),
      ...(dto.isPublished !== undefined ? {
        isPublished: dto.isPublished,
        publishedAt: dto.isPublished ? (existing.publishedAt ?? new Date()) : null,
      } : {}),
    };
    const updated = await this.prisma.$transaction(async (tx) => {
      const item = await tx.announcement.update({ where: { id }, data });
      await tx.auditEvent.create({
        data: {
          actorId, action: "ANNOUNCEMENT_UPDATED",
          targetType: "Announcement", targetId: id,
          metadata: { changedFields: Object.keys(data) },
        },
      });
      return item;
    });
    return updated;
  }

  async createAnnouncement(actorId: string, dto: CreateAnnouncementDto) {
    const slugBase = dto.title.toLowerCase().normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "announcement";
    const slug = slugBase + "-" + randomBytes(3).toString("hex");
    const isPublished = dto.isPublished ?? false;
    const startsAt = dto.startsAt ? new Date(dto.startsAt) : null;
    const endsAt = dto.endsAt ? new Date(dto.endsAt) : null;
    if (startsAt && endsAt && endsAt <= startsAt) {
      throw new ConflictException("Announcement end time must be after its start time.");
    }
    const item = await this.prisma.announcement.create({
      data: {
        slug,
        title: dto.title.trim(),
        excerpt: dto.excerpt.trim(),
        content: dto.content.trim(),
        isPublished,
        publishedAt: isPublished ? new Date() : null,
        startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
        endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
      },
    });
    await this.prisma.auditEvent.create({
      data: { actorId, action: "ANNOUNCEMENT_CREATED", targetType: "Announcement", targetId: item.id },
    });
    return item;
  }

  async createRecruitmentCycle(actorId: string, dto: CreateRecruitmentCycleDto) {
    const opensAt = dto.opensAt ? new Date(dto.opensAt) : null;
    const closesAt = dto.closesAt ? new Date(dto.closesAt) : null;
    if (opensAt && closesAt && closesAt <= opensAt) {
      throw new ConflictException("Recruitment closing time must be after opening time.");
    }
    const cycle = await this.prisma.recruitmentCycle.create({
      data: {
        title: dto.title.trim(),
        slug: dto.slug.toLowerCase().trim(),
        description: dto.description?.trim() ?? null,
        opensAt,
        closesAt,
        status: "DRAFT",
      },
    });
    await this.prisma.auditEvent.create({
      data: { actorId, action: "RECRUITMENT_CYCLE_CREATED", targetType: "RecruitmentCycle", targetId: cycle.id },
    });
    return cycle;
  }

  async updateRecruitmentCycleStatus(actorId: string, cycleId: string, status: "OPEN" | "CLOSED" | "ARCHIVED") {
    const cycle = await this.prisma.recruitmentCycle.findUnique({ where: { id: cycleId } });
    if (!cycle) throw new NotFoundException("Recruitment cycle not found.");
    if (status === "OPEN") {
      const now = new Date();
      if (cycle.closesAt && cycle.closesAt <= now) {
        throw new ConflictException("A cycle that has already closed cannot be reopened. Create a new cycle.");
      }
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      if (status === "OPEN") {
        await tx.recruitmentCycle.updateMany({
          where: { status: "OPEN", id: { not: cycleId } },
          data: { status: "CLOSED" },
        });
      }
      const result = await tx.recruitmentCycle.update({
        where: { id: cycleId },
        data: { status },
      });
      await tx.auditEvent.create({
        data: {
          actorId, action: "RECRUITMENT_CYCLE_STATUS_CHANGED",
          targetType: "RecruitmentCycle", targetId: cycleId,
          metadata: { from: cycle.status, to: status },
        },
      });
      return result;
    });
    return updated;
  }
}
