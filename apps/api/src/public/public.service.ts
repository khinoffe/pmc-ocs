import { ConflictException, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { NotificationType } from "../generated/prisma";
import { NotificationsService } from "../notifications/notifications.service";
import { randomBytes } from "node:crypto";
import { PrismaService } from "../prisma/prisma.service";
import { CreateAnnouncementDto } from "./dto/create-announcement.dto";
import { UpdateAnnouncementDto } from "./dto/update-announcement.dto";
import { CreateRecruitmentCycleDto } from "./dto/create-recruitment-cycle.dto";
import { EditRecruitmentCycleDto } from "./dto/edit-recruitment-cycle.dto";

@Injectable()
export class PublicService {
  constructor(private readonly prisma: PrismaService, @Optional() private readonly notifications?: NotificationsService) {}

  private validateAnnouncementWindow(startsAt?: Date | null, endsAt?: Date | null) {
    if (startsAt && endsAt && endsAt <= startsAt) throw new ConflictException("Announcement end time must be after its start time.");
  }

  async announcements() {
    const now = new Date();
    return this.prisma.announcement.findMany({
      where: { isPublished: true, AND: [
        { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
        { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
      ] },
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }], take: 12,
      select: { slug: true, title: true, excerpt: true, content: true, publishedAt: true, startsAt: true, endsAt: true },
    });
  }

  async manageableAnnouncements() {
    return this.prisma.announcement.findMany({
      orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
      take: 100,
    });
  }

  async announcementBySlug(slug: string) {
    const now = new Date();
    const item = await this.prisma.announcement.findFirst({
      where: { slug, isPublished: true, AND: [
        { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
        { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
      ] },
      select: { slug: true, title: true, excerpt: true, content: true, publishedAt: true, startsAt: true, endsAt: true },
    });
    if (!item) throw new NotFoundException("Announcement not found.");
    return item;
  }

  async manageableRecruitmentCycles() {
    return this.prisma.recruitmentCycle.findMany({
      orderBy: [{ createdAt: "desc" }],
      take: 100,
      include: { _count: { select: { applications: true } } },
    });
  }

  async recruitmentCycles() {
    const now = new Date();
    const cycles = await this.prisma.recruitmentCycle.findMany({
      where: { status: "OPEN" }, orderBy: { opensAt: "desc" },
      select: { slug: true, title: true, description: true, opensAt: true, closesAt: true },
    });
    return cycles.filter((cycle) => (!cycle.opensAt || cycle.opensAt <= now) && (!cycle.closesAt || cycle.closesAt >= now));
  }

  async createAnnouncement(actorId: string, dto: CreateAnnouncementDto) {
    const startsAt = dto.startsAt ? new Date(dto.startsAt) : null;
    const endsAt = dto.endsAt ? new Date(dto.endsAt) : null;
    this.validateAnnouncementWindow(startsAt, endsAt);
    const slugBase = dto.title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "announcement";
    const slug = slugBase + "-" + randomBytes(3).toString("hex");
    const isPublished = dto.isPublished ?? false;
    const item = await this.prisma.announcement.create({ data: {
      slug, title: dto.title.trim(), excerpt: dto.excerpt.trim(), content: dto.content.trim(),
      isPublished, startsAt, endsAt, publishedAt: isPublished ? new Date() : null,
    } });
    await this.prisma.auditEvent.create({ data: { actorId, action: "ANNOUNCEMENT_CREATED", targetType: "Announcement", targetId: item.id } });
    if (item.isPublished) {
      await this.notifications?.notifyAllActive({
        type: NotificationType.ACADEMIC_ANNOUNCEMENT,
        title: item.title,
        message: item.excerpt,
        href: "/announcements",
        metadata: { announcementSlug: item.slug },
      });
    }
    return item;
  }

  async updateAnnouncement(actorId: string, id: string, dto: UpdateAnnouncementDto) {
    const existing = await this.prisma.announcement.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Announcement not found.");
    const startsAt = dto.startsAt === undefined ? existing.startsAt : dto.startsAt ? new Date(dto.startsAt) : null;
    const endsAt = dto.endsAt === undefined ? existing.endsAt : dto.endsAt ? new Date(dto.endsAt) : null;
    this.validateAnnouncementWindow(startsAt, endsAt);
    const updated = await this.prisma.announcement.update({ where: { id }, data: {
      ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
      ...(dto.excerpt !== undefined ? { excerpt: dto.excerpt.trim() } : {}),
      ...(dto.content !== undefined ? { content: dto.content.trim() } : {}),
      ...(dto.startsAt !== undefined ? { startsAt } : {}),
      ...(dto.endsAt !== undefined ? { endsAt } : {}),
      ...(dto.isPublished !== undefined ? {
        isPublished: dto.isPublished,
        publishedAt: dto.isPublished ? (existing.publishedAt ?? new Date()) : null,
      } : {}),
    } });
    await this.prisma.auditEvent.create({ data: {
      actorId, action: "ANNOUNCEMENT_UPDATED", targetType: "Announcement", targetId: id,
      metadata: { isPublished: updated.isPublished, startsAt: updated.startsAt, endsAt: updated.endsAt },
    } });
    if (!existing.isPublished && updated.isPublished) {
      await this.notifications?.notifyAllActive({
        type: NotificationType.ACADEMIC_ANNOUNCEMENT,
        title: updated.title,
        message: updated.excerpt,
        href: "/announcements",
        metadata: { announcementSlug: updated.slug },
      });
    }
    return updated;
  }

  async createRecruitmentCycle(actorId: string, dto: CreateRecruitmentCycleDto) {
    const opensAt = dto.opensAt ? new Date(dto.opensAt) : null;
    const closesAt = dto.closesAt ? new Date(dto.closesAt) : null;
    if (opensAt && closesAt && closesAt <= opensAt) throw new ConflictException("Recruitment closing time must be after opening time.");
    const cycle = await this.prisma.recruitmentCycle.create({ data: {
      title: dto.title.trim(), slug: dto.slug.toLowerCase().trim(),
      description: dto.description?.trim() ?? null, opensAt, closesAt, status: "DRAFT",
    } });
    await this.prisma.auditEvent.create({ data: { actorId, action: "RECRUITMENT_CYCLE_CREATED", targetType: "RecruitmentCycle", targetId: cycle.id } });
    return cycle;
  }

  async updateRecruitmentCycle(actorId: string, cycleId: string, dto: EditRecruitmentCycleDto) {
    const existing = await this.prisma.recruitmentCycle.findUnique({ where: { id: cycleId } });
    if (!existing) throw new NotFoundException("Recruitment cycle not found.");
    if (existing.status === "ARCHIVED") {
      throw new ConflictException("Archived recruitment cycles are read-only.");
    }
    const opensAt = dto.opensAt === undefined ? existing.opensAt : dto.opensAt ? new Date(dto.opensAt) : null;
    const closesAt = dto.closesAt === undefined ? existing.closesAt : dto.closesAt ? new Date(dto.closesAt) : null;
    if (opensAt && closesAt && closesAt <= opensAt) {
      throw new ConflictException("Recruitment closing time must be after opening time.");
    }
    const updated = await this.prisma.recruitmentCycle.update({
      where: { id: cycleId },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
        ...(dto.opensAt !== undefined ? { opensAt } : {}),
        ...(dto.closesAt !== undefined ? { closesAt } : {}),
      },
      include: { _count: { select: { applications: true } } },
    });
    await this.prisma.auditEvent.create({
      data: {
        actorId,
        action: "RECRUITMENT_CYCLE_UPDATED",
        targetType: "RecruitmentCycle",
        targetId: cycleId,
        metadata: { title: updated.title, opensAt: updated.opensAt, closesAt: updated.closesAt },
      },
    });
    return updated;
  }

  async updateRecruitmentCycleStatus(actorId: string, cycleId: string, status: "OPEN" | "CLOSED" | "ARCHIVED") {
    const cycle = await this.prisma.recruitmentCycle.findUnique({ where: { id: cycleId } });
    if (!cycle) throw new NotFoundException("Recruitment cycle not found.");
    if (status === "OPEN" && cycle.closesAt && cycle.closesAt <= new Date()) throw new ConflictException("A cycle that has already closed cannot be reopened. Create a new cycle.");
    return this.prisma.$transaction(async (tx) => {
      if (status === "OPEN") await tx.recruitmentCycle.updateMany({ where: { status: "OPEN", id: { not: cycleId } }, data: { status: "CLOSED" } });
      const result = await tx.recruitmentCycle.update({ where: { id: cycleId }, data: { status } });
      await tx.auditEvent.create({ data: {
        actorId, action: "RECRUITMENT_CYCLE_STATUS_CHANGED", targetType: "RecruitmentCycle", targetId: cycleId,
        metadata: { from: cycle.status, to: status },
      } });
      return result;
    });
  }
}
