import { BadRequestException, ConflictException, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { CadetStatus, NotificationType, Prisma } from "../generated/prisma";
import {
  CADET_ID_SEQUENCE_SETTING_KEY,
  computeNextCadetSequence,
  formatCadetNumber,
  identifyLegacyCadetIds,
  isOfficialCadetNumber,
  normalizeRegistrationYearTwoDigit,
  validateCadetEnrollmentEligibility,
} from "../applications/admissions-engine";
import { buildCommandExcelReport, buildCommandPdfReport } from "../command/report-export";
import { MailerService } from "../mail/mailer.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";

const statuses = ["ACTIVE", "ON_LEAVE", "SUSPENDED", "GRADUATED", "DISMISSED"] as const;
const MAX_CADET_ID_ALLOCATION_RETRIES = 5;

function parseSequenceLedger(value: unknown): Record<string, number> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const result: Record<string, number> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    const num = Number(v);
    if (/^\d{2}$/.test(k) && Number.isInteger(num) && num >= 0) {
      result[k] = num;
    }
  }
  return result;
}

function isCadetNumberUniqueConflict(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const prismaErr = error as { code?: string; meta?: { target?: unknown } };
  if (prismaErr.code !== "P2002") return false;
  const target = prismaErr.meta?.target;
  if (Array.isArray(target)) return target.some((col) => String(col).includes("cadetNumber"));
  return typeof target === "string" ? target.includes("cadetNumber") : false;
}

@Injectable()
export class CadetsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly notifications?: NotificationsService,
    @Optional() private readonly mailer?: MailerService,
  ) {}

  /**
   * Read-only audit of existing Cadet IDs to identify any legacy OCS-YYYY-NNNNN records
   * without modifying or overwriting any persisted identifiers.
   */
  async auditCadetIds() {
    const records = await this.prisma.cadetRecord.findMany({
      select: { id: true, cadetNumber: true, status: true, admittedAt: true },
      orderBy: { admittedAt: "asc" },
    });
    const report = identifyLegacyCadetIds(records);
    const setting = await this.prisma.platformSetting.findUnique({
      where: { key: CADET_ID_SEQUENCE_SETTING_KEY },
      select: { value: true, updatedAt: true },
    });
    return {
      officialStandard: "YY-00000",
      legacyFormat: "OCS-YYYY-NNNNN",
      migrationPolicy:
        "Existing registration identifiers are preserved as-is. Legacy OCS-YYYY-NNNNN records must not be overwritten without explicit Command approval.",
      sequenceLedger: parseSequenceLedger(setting?.value),
      sequenceLedgerUpdatedAt: setting?.updatedAt ?? null,
      ...report,
    };
  }

  list(q: string, status?: string, batchId?: string) {
    const where: Prisma.CadetRecordWhereInput = {};
    if (q) {
      where.OR = [
        { cadetNumber: { contains: q, mode: "insensitive" } },
        { user: { displayName: { contains: q, mode: "insensitive" } } },
        { user: { robloxUsername: { contains: q, mode: "insensitive" } } },
        { batch: { name: { contains: q, mode: "insensitive" } } },
        { application: { trackingCode: { contains: q, mode: "insensitive" } } },
      ];
    }
    if (status && statuses.includes(status as CadetStatus)) {
      where.status = status as CadetStatus;
    }
    if (batchId === "UNASSIGNED") {
      where.batchId = null;
    } else if (batchId) {
      where.batchId = batchId;
    }

    return this.prisma.cadetRecord.findMany({
      where,
      include: {
        user: { select: { id: true, displayName: true, email: true, robloxUsername: true, robloxUserId: true } },
        batch: true,
        application: { select: { id: true, trackingCode: true, program: true, course: true } },
      },
      orderBy: { cadetNumber: "asc" },
    });
  }

  batches() {
    return this.prisma.cadetBatch.findMany({
      where: { isActive: true },
      include: { _count: { select: { cadets: true } } },
      orderBy: { startsAt: "desc" },
    });
  }

  async createBatch(dto: { code: string; name: string; startsAt?: string; endsAt?: string }, actorId: string) {
    const code = dto.code.trim().toUpperCase();
    if (dto.endsAt && dto.startsAt && new Date(dto.endsAt) < new Date(dto.startsAt)) {
      throw new BadRequestException("Batch end date cannot be before its start date.");
    }
    if (await this.prisma.cadetBatch.findUnique({ where: { code } })) {
      throw new ConflictException("Cadet batch code already exists.");
    }
    const batch = await this.prisma.cadetBatch.create({
      data: {
        code,
        name: dto.name.trim(),
        startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
        endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
      },
    });
    await this.prisma.auditEvent.create({
      data: { actorId, action: "CADET_BATCH_CREATED", targetType: "CadetBatch", targetId: batch.id, metadata: { code, name: batch.name } },
    });
    return batch;
  }

  /**
   * Allocates the next official YY-00000 Cadet ID inside an active database transaction.
   * Serializes concurrent allocations per registration year using a PostgreSQL
   * transaction-scoped advisory lock and persists a monotonic high-water ledger in
   * PlatformSetting so previously issued identifiers are never reused.
   */
  private async allocateOfficialCadetNumber(
    tx: Prisma.TransactionClient,
    registrationYear: number,
    actorId: string,
  ): Promise<{ cadetNumber: string; sequence: number; yearPrefix: string }> {
    const yearPrefix = normalizeRegistrationYearTwoDigit(registrationYear);
    const lockKey = `pmc_ocs_cadet_id:${yearPrefix}`;

    if (typeof tx.$executeRaw === "function") {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
    }

    const [setting, existingInYear] = await Promise.all([
      tx.platformSetting.findUnique({
        where: { key: CADET_ID_SEQUENCE_SETTING_KEY },
        select: { value: true },
      }),
      tx.cadetRecord.findMany({
        where: { cadetNumber: { startsWith: `${yearPrefix}-` } },
        select: { cadetNumber: true },
      }),
    ]);

    const ledger = parseSequenceLedger(setting?.value);
    const persistedHighWater = ledger[yearPrefix] ?? 0;
    const sequence = computeNextCadetSequence(
      registrationYear,
      existingInYear.map((row) => row.cadetNumber),
      persistedHighWater,
    );
    const cadetNumber = formatCadetNumber(registrationYear, sequence);

    if (!isOfficialCadetNumber(cadetNumber)) {
      throw new ConflictException(`Generated Cadet ID "${cadetNumber}" does not conform to official YY-00000 format.`);
    }

    const updatedLedger: Record<string, number> = {
      ...ledger,
      [yearPrefix]: sequence,
    };

    await tx.platformSetting.upsert({
      where: { key: CADET_ID_SEQUENCE_SETTING_KEY },
      create: {
        key: CADET_ID_SEQUENCE_SETTING_KEY,
        value: updatedLedger,
        updatedById: actorId,
      },
      update: {
        value: updatedLedger,
        updatedById: actorId,
      },
    });

    return { cadetNumber, sequence, yearPrefix };
  }

  async enroll(
    dto: { applicationId: string; batchId?: string; admittedAt?: string; createOtaaHandoff?: boolean },
    actorId: string,
  ) {
    const application = await this.prisma.application.findUnique({
      where: { id: dto.applicationId },
      include: {
        applicant: {
          select: {
            id: true,
            displayName: true,
            email: true,
            robloxUsername: true,
            roles: { include: { role: { select: { key: true } } } },
          },
        },
      },
    });
    if (!application) throw new NotFoundException("Application not found.");

    const admittedDate = dto.admittedAt ? new Date(dto.admittedAt) : new Date();
    if (Number.isNaN(admittedDate.getTime())) {
      throw new BadRequestException("A valid registration date is required.");
    }

    const [existingByApp, existingByUser] = await Promise.all([
      this.prisma.cadetRecord.findUnique({ where: { applicationId: application.id }, select: { id: true } }),
      this.prisma.cadetRecord.findUnique({ where: { userId: application.applicantId }, select: { id: true } }),
    ]);

    const eligibility = validateCadetEnrollmentEligibility({
      applicationStatus: application.status,
      alreadyHasCadetRecord: Boolean(existingByApp),
      userAlreadyCadet: Boolean(existingByUser),
    });
    if (!eligibility.ok) {
      throw new ConflictException(eligibility.reason);
    }

    let selectedBatch: { id: string; name: string; code: string } | null = null;
    if (dto.batchId) {
      const batch = await this.prisma.cadetBatch.findUnique({
        where: { id: dto.batchId },
        select: { id: true, name: true, code: true, isActive: true },
      });
      if (!batch || !batch.isActive) throw new NotFoundException("Active cadet batch not found.");
      selectedBatch = { id: batch.id, name: batch.name, code: batch.code };
    }

    const role = await this.prisma.role.findUnique({ where: { key: "OFFICER_CANDIDATE" } });
    if (!role) throw new NotFoundException("Officer Candidate role is not configured.");

    const registrationYear = admittedDate.getUTCFullYear();
    const shouldCreateHandoff = dto.createOtaaHandoff !== false;

    let enrolled: {
      record: Awaited<ReturnType<Prisma.CadetRecordDelegate["create"]>> & {
        user: { id: string; displayName: string; email: string | null; robloxUsername: string | null; robloxUserId: string | null };
        batch: { id: string; code: string; name: string } | null;
        application: { id: string; trackingCode: string; program: string; course: string };
      };
      cadetNumber: string;
      handoffCreated: boolean;
      handoffReference: string | null;
    } | null = null;

    for (let attempt = 1; attempt <= MAX_CADET_ID_ALLOCATION_RETRIES; attempt++) {
      try {
        enrolled = await this.prisma.$transaction(async (tx) => {
          const [txAppExisting, txUserExisting] = await Promise.all([
            tx.cadetRecord.findUnique({ where: { applicationId: application.id }, select: { id: true } }),
            tx.cadetRecord.findUnique({ where: { userId: application.applicantId }, select: { id: true } }),
          ]);
          if (txAppExisting || txUserExisting) {
            throw new ConflictException("This applicant is already registered as a cadet.");
          }

          const { cadetNumber } = await this.allocateOfficialCadetNumber(tx, registrationYear, actorId);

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
              batchId: selectedBatch?.id || null,
              admittedAt: admittedDate,
            },
            include: {
              user: { select: { id: true, displayName: true, email: true, robloxUsername: true, robloxUserId: true } },
              batch: true,
              application: { select: { id: true, trackingCode: true, program: true, course: true } },
            },
          });

          let createdHandoff = false;
          let createdHandoffRef: string | null = null;

          if (shouldCreateHandoff) {
            const openKey = `OTAA:APPLICATION:${application.id}`;
            const existingHandoff = await tx.officeHandoff.findUnique({ where: { openKey }, select: { reference: true } });
            if (!existingHandoff) {
              const reference = `HO-${registrationYear}-${randomBytes(4).toString("hex").toUpperCase()}`;
              await tx.officeHandoff.create({
                data: {
                  reference,
                  openKey,
                  fromOffice: "OPAA",
                  toOffice: "OTAA",
                  linkedType: "APPLICATION",
                  linkedId: application.id,
                  linkedReference: application.trackingCode,
                  summary: `Registered Officer Candidate ${cadet.user.displayName} (${cadetNumber}) in ${selectedBatch?.name ?? "Unassigned Batch"} for ${application.course} — ${application.program}. Ready for OTAA academic onboarding and COR issuance.`,
                  nextAction: "OTAA to receive",
                  createdById: actorId,
                  events: { create: { actorId, action: "submit", toStatus: "SUBMITTED" } },
                },
              });
              createdHandoff = true;
              createdHandoffRef = reference;
            } else {
              createdHandoffRef = existingHandoff.reference;
            }
          }

          await tx.auditEvent.create({
            data: {
              actorId,
              action: "CADET_ENROLLED",
              targetType: "CadetRecord",
              targetId: cadet.id,
              metadata: {
                applicationId: application.id,
                trackingCode: application.trackingCode,
                cadetNumber,
                cadetIdStandard: "YY-00000",
                batchId: selectedBatch?.id ?? null,
                handoffCreated: createdHandoff,
                handoffReference: createdHandoffRef,
              },
            },
          });

          return {
            record: cadet,
            cadetNumber,
            handoffCreated: createdHandoff,
            handoffReference: createdHandoffRef,
          };
        });
        break;
      } catch (error) {
        if (isCadetNumberUniqueConflict(error) && attempt < MAX_CADET_ID_ALLOCATION_RETRIES) {
          continue;
        }
        throw error;
      }
    }

    if (!enrolled) {
      throw new ConflictException("Unable to allocate a unique Cadet ID. Please try again.");
    }

    const { record, cadetNumber, handoffCreated, handoffReference } = enrolled;

    await this.notifications?.notify({
      userId: application.applicantId,
      type: NotificationType.APPLICATION_UPDATE,
      title: "Official Cadet Registration Confirmed",
      message: `Welcome to PMC | OCS! Your Cadet ID is ${cadetNumber}${selectedBatch ? ` (${selectedBatch.name})` : ""}. Your Officer Candidate portal is now active.`,
      href: "/cadet",
      metadata: { cadetId: record.id, cadetNumber, trackingCode: application.trackingCode },
    }).catch(() => undefined);

    let emailDeliveryStatus: string | null = null;
    if (application.applicant.email && this.mailer) {
      const outcome = await this.mailer.sendCadetRegistrationConfirmation({
        email: application.applicant.email,
        cadetName: application.applicant.displayName,
        cadetNumber,
        trackingCode: application.trackingCode,
        batchName: selectedBatch?.name ?? null,
        program: application.program,
        course: application.course,
      }).catch(() => null);
      emailDeliveryStatus = outcome?.status ?? "FAILED";
    } else {
      emailDeliveryStatus = "NO_RECIPIENT_EMAIL";
    }

    return {
      ...record,
      emailDeliveryStatus,
      handoffCreated,
      handoffReference,
    };
  }

  async assignBatch(id: string, batchId: string | null, actorId: string) {
    const existing = await this.prisma.cadetRecord.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Cadet record not found.");
    if (existing.status === "GRADUATED") {
      throw new ConflictException("A graduated cadet's batch assignment cannot be altered.");
    }
    const normalizedBatchId = batchId?.trim() || null;
    if (normalizedBatchId) {
      const batch = await this.prisma.cadetBatch.findUnique({ where: { id: normalizedBatchId } });
      if (!batch || !batch.isActive) throw new NotFoundException("Active cadet batch not found.");
    }
    const updated = await this.prisma.cadetRecord.update({
      where: { id },
      data: { batchId: normalizedBatchId },
      include: {
        user: { select: { id: true, displayName: true, email: true, robloxUsername: true, robloxUserId: true } },
        batch: true,
        application: { select: { id: true, trackingCode: true, program: true, course: true } },
      },
    });
    await this.prisma.auditEvent.create({
      data: {
        actorId,
        action: "CADET_BATCH_ASSIGNED",
        targetType: "CadetRecord",
        targetId: id,
        metadata: { fromBatchId: existing.batchId, toBatchId: normalizedBatchId, cadetNumber: existing.cadetNumber },
      },
    });
    return updated;
  }

  async updateStatus(id: string, dto: { status: string; notes?: string }, actorId: string) {
    if (!statuses.includes(dto.status as typeof statuses[number])) throw new BadRequestException("Unsupported cadet status.");
    const existing = await this.prisma.cadetRecord.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Cadet record not found.");
    // Graduation is recorded only through its clearances; a graduated record is not changed here.
    if (dto.status === "GRADUATED") throw new ConflictException("Graduation is recorded from the Graduation page.");
    if (existing.status === "GRADUATED") throw new ConflictException("A graduated cadet's status cannot be changed here.");
    const updated = await this.prisma.cadetRecord.update({
      where: { id },
      data: {
        status: dto.status as typeof statuses[number],
        ...(dto.notes === undefined ? {} : { notes: dto.notes.trim() || null }),
      },
      include: {
        user: { select: { id: true, displayName: true, email: true, robloxUsername: true, robloxUserId: true } },
        batch: true,
        application: { select: { id: true, trackingCode: true, program: true, course: true } },
      },
    });
    await this.prisma.auditEvent.create({
      data: {
        actorId,
        action: "CADET_STATUS_UPDATED",
        targetType: "CadetRecord",
        targetId: id,
        metadata: { from: existing.status, to: dto.status, notes: dto.notes?.trim() || null },
      },
    });
    await this.notifications?.notify({
      userId: existing.userId,
      type: NotificationType.APPLICATION_UPDATE,
      title: "Cadet Record Status Updated",
      message: `Your Officer Candidate status (${existing.cadetNumber}) is now ${dto.status.replaceAll("_", " ")}.`,
      href: "/cadet",
      metadata: { cadetId: id, from: existing.status, to: dto.status },
    }).catch(() => undefined);
    return updated;
  }

  async exportCadetRoster(actorId: string, format: "pdf" | "excel") {
    const [actor, cadets, batches] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: actorId }, select: { displayName: true } }),
      this.prisma.cadetRecord.findMany({
        include: {
          user: { select: { displayName: true, robloxUsername: true } },
          batch: { select: { code: true, name: true } },
          application: { select: { trackingCode: true, program: true, course: true } },
        },
        orderBy: { cadetNumber: "asc" },
      }),
      this.prisma.cadetBatch.findMany({
        where: { isActive: true },
        include: { _count: { select: { cadets: true } } },
        orderBy: { startsAt: "desc" },
      }),
    ]);

    const statusCounts: Record<string, number> = { ACTIVE: 0, ON_LEAVE: 0, SUSPENDED: 0, GRADUATED: 0, DISMISSED: 0 };
    for (const c of cadets) {
      statusCounts[c.status] = (statusCounts[c.status] ?? 0) + 1;
    }

    const payload = {
      title: "OPAA Official Cadet Registry Report",
      generatedAt: new Date().toISOString(),
      generatedBy: actor?.displayName ?? "OPAA Officer",
      sections: [
        {
          heading: "Cadet Strength Summary",
          rows: [
            { label: "Total Registered Cadets", value: cadets.length },
            { label: "Active Cadets", value: statusCounts.ACTIVE ?? 0 },
            { label: "On Leave", value: statusCounts.ON_LEAVE ?? 0 },
            { label: "Suspended", value: statusCounts.SUSPENDED ?? 0 },
            { label: "Graduated", value: statusCounts.GRADUATED ?? 0 },
            { label: "Dismissed", value: statusCounts.DISMISSED ?? 0 },
          ],
        },
        {
          heading: "Active Cadet Batches",
          rows: batches.map((b) => ({ label: `${b.code} — ${b.name}`, value: `${b._count.cadets} cadet(s)` })),
        },
        {
          heading: "Registered Cadet Roster",
          rows: cadets.map((c) => ({
            label: `${c.cadetNumber} · ${c.user.displayName}`,
            value: `${c.status} | Batch: ${c.batch?.name ?? "Unassigned"} | Ref: ${c.application.trackingCode} | ${c.application.course}`,
          })),
        },
      ],
    };

    await this.prisma.auditEvent.create({
      data: {
        actorId,
        action: "CADET_ROSTER_EXPORTED",
        targetType: "CadetRecord",
        metadata: { format, totalCadets: cadets.length },
      },
    });

    const stamp = new Date().toISOString().slice(0, 10);
    if (format === "excel") {
      return {
        buffer: buildCommandExcelReport(payload),
        mimeType: "application/vnd.ms-excel; charset=utf-8",
        filename: `pmc-ocs-cadet-roster-${stamp}.xls`,
      };
    }
    return {
      buffer: buildCommandPdfReport(payload),
      mimeType: "application/pdf",
      filename: `pmc-ocs-cadet-roster-${stamp}.pdf`,
    };
  }
}
