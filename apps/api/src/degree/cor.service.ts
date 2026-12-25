import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { isAcceptedExistingCadetNumber } from "../applications/admissions-engine";
import { PrismaService } from "../prisma/prisma.service";
import { renderCorPdf } from "./cor-pdf";

@Injectable()
export class CorService {
  constructor(private readonly prisma: PrismaService) {}

  async candidates() {
    const enrollments = await this.prisma.academicEnrollment.findMany({
      where: { status: { not: "WITHDRAWN" } },
      orderBy: { startedAt: "desc" },
      take: 200,
      select: {
        id: true, enrollmentNumber: true, status: true,
        student: { select: { displayName: true, robloxUsername: true, cadetRecord: { select: { cadetNumber: true } } } },
        program: { select: { code: true, name: true, phases: {
          where: { isActive: true }, orderBy: { sequence: "asc" },
          select: { id: true, code: true, name: true, subjects: { where: { isActive: true }, select: { units: true } } },
        } } },
        cor: { select: { corNumber: true, status: true, issuedAt: true, verificationCode: true } },
      },
    });
    return enrollments.map(({ program, ...enrollment }) => ({
      ...enrollment,
      program: { code: program.code, name: program.name },
      phases: program.phases.map(({ subjects, ...phase }) => ({
        ...phase, subjectCount: subjects.length, units: subjects.reduce((sum, s) => sum + s.units, 0),
      })),
    }));
  }

  // Builds the certificate only from stored records; nothing is invented.
  async generate(actorId: string, enrollmentId: string, phaseId: string) {
    const enrollment = await this.prisma.academicEnrollment.findUnique({
      where: { id: enrollmentId },
      include: {
        cor: { select: { id: true, corNumber: true, status: true } },
        program: true,
        student: { select: { robloxUsername: true, cadetRecord: { include: { application: true, batch: true } } } },
      },
    });
    if (!enrollment || enrollment.status === "WITHDRAWN") throw new NotFoundException("Eligible academic enrollment not found.");
    const previous = enrollment.cor;
    if (previous?.status === "ISSUED") throw new ConflictException("A COR has already been issued for this enrollment. Revoke it before reissuing.");
    const { robloxUsername, cadetRecord: cadet } = enrollment.student;
    if (!cadet) throw new BadRequestException("This student has no cadet record. Register the cadet first.");
    if (!cadet.cadetNumber || !isAcceptedExistingCadetNumber(cadet.cadetNumber)) {
      throw new BadRequestException("This cadet record does not have a valid institutional Cadet ID.");
    }
    if (!robloxUsername) throw new BadRequestException("This student has no Roblox username on file.");
    const phase = await this.prisma.trainingPhase.findFirst({
      where: { id: phaseId, programId: enrollment.programId, isActive: true },
      include: { subjects: { where: { isActive: true }, orderBy: { code: "asc" } } },
    });
    if (!phase) throw new NotFoundException("That training phase does not belong to the enrolled program.");
    if (!phase.subjects.length) throw new BadRequestException("This phase has no active subjects. Configure its subjects first.");

    const issuedAt = new Date();
    const unique = randomUUID().replace(/-/g, "").toUpperCase();
    const corNumber = `PMC-OCS-${issuedAt.getUTCFullYear()}-${unique.slice(0, 8)}`;
    const verificationCode = unique.slice(8, 28);
    const webOrigin = (process.env.WEB_ORIGIN ?? "http://localhost:3000").replace(/\/$/, "");
    const pdf = renderCorPdf({
      certificateNo: corNumber, verificationCode, verifyUrl: `${webOrigin}/verify`, issuedAt,
      cadetNumber: cadet.cadetNumber, robloxUsername,
      age: cadet.application.declaredAge, rank: cadet.application.currentRank,
      unit: cadet.application.currentUnit, position: cadet.application.currentPosition,
      program: enrollment.program.code, course: cadet.application.course,
      phase: `${phase.code} • ${phase.name}`, batch: cadet.batch?.name ?? "Not assigned",
      enrolledAt: enrollment.startedAt,
      subjects: phase.subjects.map(({ code, title, units }) => ({ code, title, units })),
    });
    const data = {
      corNumber, verificationCode, issuedAt, issuedById: actorId, pdfContent: Uint8Array.from(pdf),
      status: "ISSUED" as const, revokedAt: null, revocationReason: null,
    };
    const select = { corNumber: true, verificationCode: true, status: true, issuedAt: true };
    return this.prisma.$transaction(async (tx) => {
      const cor = previous
        ? await tx.corRecord.update({ where: { id: previous.id }, data, select })
        : await tx.corRecord.create({ data: { ...data, userId: enrollment.userId, enrollmentId }, select });
      await tx.auditEvent.create({ data: {
        actorId, action: previous ? "COR_REISSUED" : "COR_ISSUED", targetType: "AcademicEnrollment", targetId: enrollmentId,
        metadata: { corNumber, cadetNumber: cadet.cadetNumber, phaseId, ...(previous ? { replaces: previous.corNumber } : {}) },
      } });
      return cor;
    });
  }

  async download(enrollmentId: string) {
    const cor = await this.prisma.corRecord.findUnique({ where: { enrollmentId } });
    if (!cor?.pdfContent) throw new NotFoundException("No COR PDF exists for this enrollment.");
    return { corNumber: cor.corNumber, content: Buffer.from(cor.pdfContent) };
  }

  async revoke(actorId: string, enrollmentId: string, reason: string) {
    const trimmed = reason.trim();
    if (trimmed.length < 3) throw new BadRequestException("Give a reason for revoking this COR.");
    const cor = await this.prisma.corRecord.findUnique({ where: { enrollmentId } });
    if (!cor || cor.status !== "ISSUED") throw new NotFoundException("No issued COR exists for this enrollment.");
    return this.prisma.$transaction(async (tx) => {
      const revoked = await tx.corRecord.update({
        where: { id: cor.id }, data: { status: "REVOKED", revokedAt: new Date(), revocationReason: trimmed },
        select: { corNumber: true, status: true },
      });
      await tx.auditEvent.create({ data: { actorId, action: "COR_REVOKED", targetType: "AcademicEnrollment", targetId: enrollmentId, metadata: { corNumber: cor.corNumber, reason: trimmed } } });
      return revoked;
    });
  }
}
