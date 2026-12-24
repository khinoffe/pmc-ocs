import { ConflictException, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { NotificationType } from "../generated/prisma";
import { NotificationsService } from "../notifications/notifications.service";
import { randomBytes } from "node:crypto";
import { ApplicationStatus, Prisma } from "../generated/prisma";
import { PrismaService } from "../prisma/prisma.service";
import { SubmitApplicationDto } from "./dto/submit-application.dto";
import { canTransitionApplicationStatus } from "./application-workflow";
import { UpdateApplicationStatusDto } from "./dto/update-application-status.dto";
import { ListApplicationsQueryDto } from "./dto/list-applications-query.dto";

@Injectable()
export class ApplicationsService {
  constructor(private readonly prisma: PrismaService, @Optional() private readonly notifications?: NotificationsService) {}

  async submit(applicantId: string, dto: SubmitApplicationDto) {
    const existing = await this.prisma.application.findFirst({
      where: { applicantId, status: { notIn: ["REJECTED", "FAILED"] } },
      select: { trackingCode: true },
    });
    if (existing) throw new ConflictException("You already have an active application. Use its tracking code to follow your progress.");

    const now = new Date();
    const cycles = await this.prisma.recruitmentCycle.findMany({
      where: { status: "OPEN" },
      orderBy: { createdAt: "desc" },
    });
    const cycle = cycles.find((item) =>
      (!item.opensAt || item.opensAt <= now) && (!item.closesAt || item.closesAt >= now),
    );
    if (!cycle) throw new ConflictException("Recruitment is currently closed.");

    const trackingCode = "OCS-" + now.getUTCFullYear() + "-" + randomBytes(16).toString("hex").toUpperCase();
    const application = await this.prisma.application.create({
      data: {
        trackingCode, applicantId, recruitmentCycleId: cycle.id,
        declaredAge: dto.declaredAge, currentRank: dto.currentRank.trim(),
        currentUnit: dto.currentUnit.trim(), currentPosition: dto.currentPosition.trim(),
        course: dto.course.trim(), program: dto.program.trim(), status: "SUBMITTED",
      },
      select: { trackingCode: true, status: true, submittedAt: true, recruitmentCycle: { select: { title: true } } },
    });
    await this.prisma.auditEvent.create({
      data: { actorId: applicantId, action: "APPLICATION_SUBMITTED", targetType: "Application", targetId: trackingCode },
    });
    await this.notifications?.notifyRoles(["ADMISSION_OFFICER", "RECRUITMENT_OFFICER"], {
      type: NotificationType.APPLICATION_UPDATE,
      title: "New applicant submission",
      message: "A new Officer Candidate School application is waiting for staff review.",
      href: "/staff/applications",
    });
    return application;
  }

  async mine(applicantId: string) {
    const rows = await this.prisma.application.findMany({
      where: { applicantId }, orderBy: { submittedAt: "desc" },
      select: {
        trackingCode: true, status: true, declaredAge: true, currentRank: true,
        currentUnit: true, currentPosition: true, course: true, program: true,
        submittedAt: true, updatedAt: true, recruitmentCycle: { select: { title: true } },
        // Only the note attached to a return for correction is shown to the applicant.
        reviews: { where: { action: "STATUS_CHANGED:FOR_CORRECTION" }, orderBy: { createdAt: "desc" }, take: 1, select: { notes: true } },
      },
    });
    return rows.map(({ reviews, ...row }) => ({
      ...row, correctionNote: row.status === "FOR_CORRECTION" ? reviews?.[0]?.notes ?? null : null,
    }));
  }

  async resubmit(applicantId: string, trackingCode: string, dto: SubmitApplicationDto) {
    const application = await this.prisma.application.findUnique({ where: { trackingCode: trackingCode.trim().toUpperCase() } });
    if (!application || application.applicantId !== applicantId) throw new NotFoundException("Application not found.");
    const updated = await this.prisma.$transaction(async (tx) => {
      const changed = await tx.application.updateMany({
        where: { id: application.id, status: "FOR_CORRECTION" },
        data: {
          declaredAge: dto.declaredAge, currentRank: dto.currentRank.trim(), currentUnit: dto.currentUnit.trim(),
          currentPosition: dto.currentPosition.trim(), course: dto.course.trim(), program: dto.program.trim(), status: "SUBMITTED",
        },
      });
      if (changed.count !== 1) throw new ConflictException("Only an application returned for correction can be edited.");
      await tx.applicationReview.create({ data: { applicationId: application.id, reviewerId: applicantId, action: "RESUBMITTED" } });
      await tx.auditEvent.create({ data: { actorId: applicantId, action: "APPLICATION_RESUBMITTED", targetType: "Application", targetId: application.id } });
      return { trackingCode: application.trackingCode, status: "SUBMITTED" as const };
    });
    await this.notifications?.notifyRoles(["ADMISSION_OFFICER", "RECRUITMENT_OFFICER"], {
      type: NotificationType.APPLICATION_UPDATE,
      title: "Application resubmitted",
      message: "A corrected Officer Candidate School application is waiting for staff review.",
      href: "/staff/applications",
    });
    return updated;
  }

  async track(trackingCode: string) {
    const application = await this.prisma.application.findUnique({
      where: { trackingCode: trackingCode.trim().toUpperCase() },
      select: { trackingCode: true, status: true, submittedAt: true, updatedAt: true },
    });
    if (!application) throw new NotFoundException("No application was found for that tracking code.");
    return application;
  }

  async list(query: ListApplicationsQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const search = query.search?.trim();
    const where: Prisma.ApplicationWhereInput = {
      ...(query.status ? { status: query.status as ApplicationStatus } : {}),
      ...(search ? { OR: [
        { trackingCode: { contains: search, mode: "insensitive" } },
        { currentRank: { contains: search, mode: "insensitive" } },
        { currentUnit: { contains: search, mode: "insensitive" } },
        { applicant: { displayName: { contains: search, mode: "insensitive" } } },
        { applicant: { robloxUsername: { contains: search, mode: "insensitive" } } },
        { applicant: { robloxUserId: { contains: search, mode: "insensitive" } } },
      ] } : {}),
    };
    const [total, data] = await this.prisma.$transaction([
      this.prisma.application.count({ where }),
      this.prisma.application.findMany({
        where, orderBy: { submittedAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize,
        select: {
          id: true, trackingCode: true, status: true, declaredAge: true, currentRank: true,
          currentUnit: true, currentPosition: true, course: true, program: true,
          submittedAt: true, updatedAt: true,
          applicant: { select: { displayName: true, robloxUsername: true, robloxUserId: true } },
        },
      }),
    ]);
    return {
      data,
      pagination: {
        page, pageSize, total, totalPages: Math.ceil(total / pageSize),
        hasNextPage: page * pageSize < total, hasPreviousPage: page > 1,
      },
    };
  }

  async history(applicationId: string) {
    const application = await this.prisma.application.findUnique({ where: { id: applicationId }, select: { id: true } });
    if (!application) throw new NotFoundException("Application not found.");
    return this.prisma.applicationReview.findMany({
      where: { applicationId }, orderBy: { createdAt: "desc" },
      select: {
        id: true, action: true, notes: true, createdAt: true,
        reviewer: { select: { id: true, displayName: true } },
      },
    });
  }

  async updateStatus(applicationId: string, reviewerId: string, dto: UpdateApplicationStatusDto) {
    const application = await this.prisma.application.findUnique({ where: { id: applicationId } });
    if (!application) throw new NotFoundException("Application not found.");
    if (!canTransitionApplicationStatus(application.status, dto.status)) {
      throw new ConflictException("That application status transition is not permitted.");
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.application.update({
        where: { id: applicationId }, data: { status: dto.status },
        select: { id: true, trackingCode: true, status: true, updatedAt: true },
      });
      await tx.applicationReview.create({
        data: { applicationId, reviewerId, action: "STATUS_CHANGED:" + dto.status, notes: dto.notes?.trim() || null },
      });
      await tx.auditEvent.create({
        data: {
          actorId: reviewerId, action: "APPLICATION_STATUS_CHANGED",
          targetType: "Application", targetId: applicationId,
          metadata: { from: application.status, to: dto.status },
        },
      });
      return result;
    });
    await this.notifications?.notify({
      userId: application.applicantId,
      type: NotificationType.APPLICATION_UPDATE,
      title: "Application status updated",
      message: "Your Officer Candidate School application status has changed. Sign in to review the latest update.",
      href: "/candidate",
      metadata: { trackingCode: application.trackingCode, status: dto.status },
    });
    return updated;
  }
}
