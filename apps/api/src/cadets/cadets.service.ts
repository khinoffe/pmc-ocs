import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { MailerService } from "../mail/mailer.service";
import { PrismaService } from "../prisma/prisma.service";
import { CorPdfService } from "./cor-pdf.service";

const statuses = ["ACTIVE", "ON_LEAVE", "SUSPENDED", "GRADUATED", "DISMISSED"] as const;

@Injectable()
export class CadetsService {
  constructor(private readonly prisma: PrismaService, private readonly mailer: MailerService, private readonly corPdf: CorPdfService) {}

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
      include: { applicant: { select: { id: true, email: true, robloxUsername: true, displayName: true } } },
    });
    if (!application) throw new NotFoundException("Application not found.");
    if (application.status !== "ACCEPTED") throw new ConflictException("Only accepted applicants can be enrolled as cadets.");
    if (await this.prisma.cadetRecord.findFirst({ where: { OR: [{ applicationId: application.id }, { userId: application.applicantId }] } })) throw new ConflictException("This applicant is already registered as a cadet.");
    if (dto.batchId) {
      const batch = await this.prisma.cadetBatch.findUnique({ where: { id: dto.batchId } });
      if (!batch || !batch.isActive) throw new NotFoundException("Active cadet batch not found.");
    }
    const role = await this.prisma.role.findUnique({ where: { key: "OFFICER_CANDIDATE" } });
    if (!role) throw new NotFoundException("Officer Candidate role is not configured.");
    const count = await this.prisma.cadetRecord.count();
    const year = new Date().getUTCFullYear();
    const cadetNumber = `OCS-${year}-${String(count + 1).padStart(5, "0")}`;
    const verificationCode = randomBytes(8).toString("hex").toUpperCase();
    const issuedAt = dto.admittedAt ? new Date(dto.admittedAt) : new Date();

    const result = await this.prisma.$transaction(async tx => {
      const academicProgram = await tx.trainingProgram.findFirst({
        where: { code: { in: [application.program.trim().toUpperCase(), application.course.trim().toUpperCase()] }, isActive: true },
        include: { phases: { where: { isActive: true }, orderBy: { sequence: "asc" }, take: 1, include: { subjects: { where: { isActive: true }, orderBy: { code: "asc" } } } } },
      });
      const phase = academicProgram?.phases[0];
      const subjects = (phase?.subjects ?? []).map(subject => ({
        code: subject.code, title: subject.title, units: subject.units,
      }));
      const totalUnits = subjects.reduce((sum, subject) => sum + subject.units, 0);
      await tx.userRole.upsert({
        where: { userId_roleId: { userId: application.applicantId, roleId: role.id } },
        update: {}, create: { userId: application.applicantId, roleId: role.id, assignedBy: actorId },
      });
      const cadet = await tx.cadetRecord.create({
        data: {
          userId: application.applicantId, applicationId: application.id, cadetNumber,
          batchId: dto.batchId || null, admittedAt: issuedAt,
        },
        include: { user: { select: { id: true, displayName: true, robloxUsername: true, email: true } }, batch: true },
      });
      const programCode = academicProgram?.code ?? application.program.trim().toUpperCase();
      const phaseCode = phase?.code ?? "PH01";
      const phaseName = phase?.name ?? "Phase 1";
      const certificateNo = `PMC-OCS-${year}-${String(count + 1).padStart(5, "0")}`;
      const certificate = await tx.corCertificate.create({
        data: {
          cadetId: cadet.id, certificateNo, verificationCode,
          courseCode: application.course.trim().toUpperCase(), programCode,
          phaseCode, phaseName, batchName: cadet.batch?.name ?? null,
          subjectSnapshot: subjects, totalUnits, issuedAt,
        },
      });
      await tx.auditEvent.create({
        data: {
          actorId, action: "CADET_ENROLLED_AND_COR_ISSUED",
          targetType: "CorCertificate", targetId: certificate.id,
          metadata: { applicationId: application.id, cadetNumber, certificateNo, subjectCount: subjects.length, totalUnits },
        },
      });
      return { cadet, certificate, phaseName, programCode, subjects };
    });

    let emailSent = false;
    let emailError: string | null = null;
    if (application.applicant.email) {
      const base = (process.env.WEB_URL ?? process.env.APP_URL ?? "").replace(/\/$/, "");
      const corUrl = base ? base + "/candidate/cor" : "";
      try {
        if (!corUrl) throw new Error("Set WEB_URL or APP_URL on the API so the COR email link is absolute.");
        emailSent = await this.mailer.sendCadetEnrollmentConfirmation({
          email: application.applicant.email,
          pdfBase64: (await this.corPdf.generate({
            certificateNo: result.certificate.certificateNo, verificationCode: result.certificate.verificationCode,
            cadetNumber: result.cadet.cadetNumber, username: application.applicant.robloxUsername ?? application.applicant.displayName,
            age: Number(application.declaredAge ?? 0), rank: application.currentRank ?? "Not specified",
            unit: application.currentUnit ?? "Not specified", position: application.currentPosition ?? "Not specified",
            programCode: result.programCode, courseCode: result.certificate.courseCode,
            phaseCode: result.certificate.phaseCode, phaseName: result.phaseName,
            batchName: result.certificate.batchName, admittedAt: result.cadet.admittedAt,
            issuedAt: result.certificate.issuedAt, totalUnits: result.certificate.totalUnits, subjects: result.subjects,
          })).toString("base64"),
          username: application.applicant.robloxUsername ?? application.applicant.displayName,
          cadetNumber: result.cadet.cadetNumber,
          certificateNo: result.certificate.certificateNo,
          programCode: result.programCode,
          courseCode: result.certificate.courseCode,
          phaseName: result.phaseName,
          corUrl,
        });
      } catch (error) {
        emailError = error instanceof Error ? error.message : "Email delivery failed.";
        await this.prisma.auditEvent.create({
          data: { actorId, action: "CADET_ENROLLMENT_EMAIL_FAILED", targetType: "CorCertificate", targetId: result.certificate.id, metadata: { reason: emailError } },
        });
      }
    } else {
      emailError = "No email address is registered on the applicant account.";
    }
    return {
      ...result.cadet,
      certificate: { ...result.certificate, subjectSnapshot: result.subjects },
      emailSent,
      emailError,
    };
  }

  async myCertificate(userId: string) {
    const cadet = await this.prisma.cadetRecord.findUnique({
      where: { userId },
      include: { user: { select: { robloxUsername: true, displayName: true } }, application: { select: { declaredAge: true, currentRank: true, currentUnit: true, currentPosition: true } }, batch: true,
        certificates: { where: { status: "ISSUED" }, orderBy: { issuedAt: "desc" }, take: 1 } },
    });
    if (!cadet) throw new NotFoundException("No cadet registration was found for this account.");
    const certificate = cadet.certificates[0];
    if (!certificate) throw new NotFoundException("No active Certificate of Registration has been issued.");
    return {
      certificateNo: certificate.certificateNo, verificationCode: certificate.verificationCode,
      courseCode: certificate.courseCode, programCode: certificate.programCode,
      phaseCode: certificate.phaseCode, phaseName: certificate.phaseName,
      batchName: certificate.batchName, subjects: certificate.subjectSnapshot,
      totalUnits: certificate.totalUnits, issuedAt: certificate.issuedAt, status: certificate.status,
      cadet: {
        cadetNumber: cadet.cadetNumber, robloxUsername: cadet.user.robloxUsername ?? cadet.user.displayName,
        age: cadet.application.declaredAge, rank: cadet.application.currentRank,
        unit: cadet.application.currentUnit, position: cadet.application.currentPosition,
        admittedAt: cadet.admittedAt,
      },
    };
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
