import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { ApplicationStatus } from "../generated/prisma";
import { PrismaService } from "../prisma/prisma.service";
import { SubmitApplicationDto } from "./dto/submit-application.dto";
import { UpdateApplicationStatusDto } from "./dto/update-application-status.dto";

const TRANSITIONS: Record<string, string[]> = {
  SUBMITTED: ["UNDER_REVIEW", "FOR_CORRECTION", "REJECTED"],
  UNDER_REVIEW: ["FOR_CORRECTION", "FOR_EXAMINATION", "REJECTED"],
  FOR_CORRECTION: ["SUBMITTED", "REJECTED"],
  FOR_EXAMINATION: ["EXAMINATION_COMPLETED", "REJECTED"],
  EXAMINATION_COMPLETED: ["PASSED", "FAILED"],
  PASSED: ["FINAL_APPLICATION", "REJECTED", "WAITLISTED"],
  FINAL_APPLICATION: ["FOR_INTERVIEW", "REJECTED"],
  FOR_INTERVIEW: ["FOR_SELECTION_BOARD", "REJECTED"],
  FOR_SELECTION_BOARD: ["ACCEPTED", "REJECTED", "WAITLISTED"],
  WAITLISTED: ["ACCEPTED", "REJECTED"],
};

@Injectable()
export class ApplicationsService {
  constructor(private readonly prisma: PrismaService) {}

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
        trackingCode,
        applicantId,
        recruitmentCycleId: cycle.id,
        declaredAge: dto.declaredAge,
        currentRank: dto.currentRank.trim(),
        currentUnit: dto.currentUnit.trim(),
        currentPosition: dto.currentPosition.trim(),
        course: dto.course.trim(),
        program: dto.program.trim(),
        status: "SUBMITTED",
      },
      select: {
        trackingCode: true,
        status: true,
        submittedAt: true,
        recruitmentCycle: { select: { title: true } },
      },
    });
    await this.prisma.auditEvent.create({
      data: { actorId: applicantId, action: "APPLICATION_SUBMITTED", targetType: "Application", targetId: trackingCode },
    });
    return application;
  }

  async mine(applicantId: string) {
    return this.prisma.application.findMany({
      where: { applicantId },
      orderBy: { submittedAt: "desc" },
      select: {
        trackingCode: true, status: true, declaredAge: true, currentRank: true,
        currentUnit: true, currentPosition: true, course: true, program: true,
        submittedAt: true, updatedAt: true,
        recruitmentCycle: { select: { title: true } },
      },
    });
  }

  async track(trackingCode: string) {
    const application = await this.prisma.application.findUnique({
      where: { trackingCode: trackingCode.trim().toUpperCase() },
      select: { trackingCode: true, status: true, submittedAt: true, updatedAt: true },
    });
    if (!application) throw new NotFoundException("No application was found for that tracking code.");
    return application;
  }

  async list(status?: string) {
    return this.prisma.application.findMany({
      where: status ? { status: status as ApplicationStatus } : {},
      orderBy: { submittedAt: "desc" },
      take: 100,
      select: {
        id: true, trackingCode: true, status: true, declaredAge: true, currentRank: true, currentUnit: true,
        currentPosition: true, course: true, program: true, submittedAt: true, updatedAt: true,
        applicant: { select: { displayName: true, robloxUsername: true, robloxUserId: true } },
      },
    });
  }

  async updateStatus(applicationId: string, reviewerId: string, dto: UpdateApplicationStatusDto) {
    const application = await this.prisma.application.findUnique({ where: { id: applicationId } });
    if (!application) throw new NotFoundException("Application not found.");
    if (!(TRANSITIONS[application.status] ?? []).includes(dto.status)) {
      throw new ConflictException("That application status transition is not permitted.");
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.application.update({
        where: { id: applicationId },
        data: { status: dto.status },
        select: { id: true, trackingCode: true, status: true, updatedAt: true },
      });
      await tx.applicationReview.create({
        data: {
          applicationId,
          reviewerId,
          action: "STATUS_CHANGED:" + dto.status,
          notes: dto.notes?.trim() || null,
        },
      });
      await tx.auditEvent.create({
        data: {
          actorId: reviewerId, action: "APPLICATION_STATUS_CHANGED",
          targetType: "Application", targetId: applicationId,
          metadata: { from: application.status, to: dto.status },
        },
      });
      return updated;
    });
  }
}
