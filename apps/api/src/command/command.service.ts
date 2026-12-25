import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import {
  canApproveAppointment,
  canDesignateOic,
  canInitiateAppointment,
  canInitiateDirective,
  getOfficialPosition,
  INSTITUTIONAL_OFFICE_LABELS,
  isOfficialPositionCode,
  OFFICIAL_POSITIONS,
  POSITION_DERIVED_PERMISSIONS,
  type CommandDirective,
  type InstitutionalOfficeCode,
  type OicDelegation,
  type UserPermissionOverride,
} from "../auth/security/institutional-rbac";
import {
  canGenerateInvitationForAppointment,
  generateSecureInvitationToken,
  getDefaultRoleForPosition,
  hasDuplicateActiveAppointment,
  isValidGmailAddress,
  mapLifecycleStatusToDbStatus,
  normalizeAppointmentEmail,
  validatePositionOfficeCompatibility,
  type AppointmentClassification,
  type AppointmentStatus,
  type StaffAppointmentRecord,
} from "../auth/security/staff-lifecycle";
import { InstitutionalAccessService } from "../auth/institutional-access.service";
import {
  canApproveAdmissionCommand,
  computeVerificationState,
  computeWeightedScreeningScore,
  createDefaultProcessingRecord,
  isEligibleForCommandDecision,
  type CommandAdmissionDecisionOutcome,
} from "../applications/admissions-engine";
import { MailerService } from "../mail/mailer.service";
import { PrismaService } from "../prisma/prisma.service";
import { buildCommandExcelReport, buildCommandPdfReport } from "./report-export";

type Count = { label: string; count: number };

export interface InitiateAppointmentInput {
  recipientEmail?: string;
  recipientFullName?: string;
  targetUserId?: string;
  proposedPositionCode: string;
  proposedOfficeCode?: InstitutionalOfficeCode;
  appointmentClassification?: AppointmentClassification;
  proposedPermissions?: string[];
  justification?: string;
  rationale?: string;
  remarks?: string;
  saveAsDraft?: boolean;
  previousAppointmentId?: string;
}

@Injectable()
export class CommandService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: InstitutionalAccessService,
    private readonly mailer: MailerService,
  ) {}

  private async notifyUser(
    userId: string | null | undefined,
    type: "APPROVAL_REQUIRED" | "STAFF_ASSIGNMENT" | "SYSTEM_NOTICE",
    title: string,
    message: string,
    href: string,
  ) {
    if (!userId) return;
    try {
      await this.prisma.notification.create({
        data: { userId, type, title: title.slice(0, 140), message: message.slice(0, 600), href },
      });
    } catch {
      // Never block institutional workflows if a notification write fails.
    }
  }

  private async notifyCommandantApprovers(title: string, message: string, href: string) {
    try {
      const commandants = await this.prisma.personnelRecord.findMany({
        where: {
          status: "ACTIVE",
          position: { code: "SCHOOL_COMMANDANT" },
        },
        select: { userId: true },
      });
      const recipientIds = new Set(commandants.map((c) => c.userId));
      const oic = await this.access.getOicDelegation();
      if (oic && !oic.revokedAt && new Date(oic.expiresAt) > new Date()) {
        recipientIds.add(oic.delegateUserId);
      }
      await Promise.all(
        [...recipientIds].map((uid) =>
          this.notifyUser(uid, "APPROVAL_REQUIRED", title, message, href),
        ),
      );
    } catch {
      // Non-fatal
    }
  }

  private hydrateAppointmentExpiry(record: StaffAppointmentRecord, now = new Date()): StaffAppointmentRecord {
    if (
      record.status === "INVITATION_SENT" &&
      record.invitationExpiresAt &&
      new Date(record.invitationExpiresAt) <= now
    ) {
      return {
        ...record,
        status: "EXPIRED",
      };
    }
    return record;
  }

  async overview(userId: string) {
    const resolved = await this.access.resolveUserContext(userId);
    const effective = new Set(resolved.effectivePermissions);
    const canAudit = effective.has("audit.read");

    const [
      applications,
      cadets,
      personnel,
      discipline,
      handoffs,
      awaitingDecision,
      announcements,
      degreePrograms,
      activeSubjects,
      activeEnrollments,
      directives,
      appointments,
      oicDelegation,
    ] = await Promise.all([
      this.prisma.application.groupBy({ by: ["status"], _count: { _all: true } }),
      this.prisma.cadetRecord.groupBy({ by: ["status"], _count: { _all: true } }),
      this.prisma.personnelRecord.groupBy({ by: ["status"], _count: { _all: true } }),
      this.prisma.disciplineCase.groupBy({ by: ["status"], _count: { _all: true } }),
      this.prisma.officeHandoff.groupBy({
        by: ["toOffice", "status"],
        where: { status: { notIn: ["COMPLETED", "CANCELLED"] } },
        _count: { _all: true },
      }),
      this.prisma.disciplineCase.count({
        where: { severity: { in: ["MAJOR", "CRITICAL"] }, status: { in: ["FOR_DECISION", "ESCALATED"] } },
      }),
      this.prisma.announcement.count({ where: { isPublished: true } }),
      this.prisma.trainingProgram.count({ where: { isActive: true } }),
      this.prisma.academicSubject.count({ where: { isActive: true } }),
      this.prisma.academicEnrollment.count({ where: { status: "ACTIVE" } }),
      this.access.getCommandDirectives(),
      this.access.getAppointmentRecords(),
      this.access.getOicDelegation(),
    ]);

    const counts = (rows: { status: string; _count: { _all: number } }[]): Count[] =>
      rows.map((row) => ({ label: row.status, count: row._count._all }));

    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const audit = canAudit
      ? (
          await this.prisma.auditEvent.groupBy({
            by: ["action"],
            where: { createdAt: { gte: since } },
            _count: { _all: true },
          })
        )
          .map((row) => ({ label: row.action, count: row._count._all }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 15)
      : null;

    const hydratedAppointments = appointments.map((item) => this.hydrateAppointmentExpiry(item));

    return {
      generatedAt: new Date(),
      applications: counts(applications),
      cadets: counts(cadets),
      personnel: counts(personnel),
      discipline: counts(discipline),
      academics: [
        { label: "DEGREE_PROGRAMS", count: degreePrograms },
        { label: "ACTIVE_SUBJECTS", count: activeSubjects },
        { label: "ACTIVE_ENROLLMENTS", count: activeEnrollments },
      ],
      openHandoffs: handoffs.map((row) => ({ label: `${row.toOffice} ${row.status}`, count: row._count._all })),
      awaitingCommandDecision: awaitingDecision,
      publishedAnnouncements: announcements,
      audit,
      pendingAppointments: hydratedAppointments.filter((item) => item.status === "PENDING_APPROVAL").length,
      approvedAwaitingInvitation: hydratedAppointments.filter((item) => item.status === "APPROVED").length,
      invitationsSent: hydratedAppointments.filter((item) => item.status === "INVITATION_SENT").length,
      activeAppointments: hydratedAppointments.filter((item) => item.status === "ACTIVE").length,
      activeDirectives: directives.filter((item) => item.status === "ACTIVE").length,
      officialPositionsCount: OFFICIAL_POSITIONS.length,
      oicDelegation,
      authority: {
        canInitiateDirective: canInitiateDirective(resolved.subject),
        canInitiateAppointment: canInitiateAppointment(resolved.subject),
        canApproveAppointment: canApproveAppointment(resolved.subject),
        canDesignateOic: canDesignateOic(resolved.subject),
        canAudit,
        isActingOic: resolved.isActingOic,
      },
    };
  }

  async listDirectives() {
    const items = await this.access.getCommandDirectives();
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async createDirective(
    actorId: string,
    input: { title: string; body: string; targetOffice: "ALL" | "OPAA" | "OTAA" | "ODPA"; priority: "ROUTINE" | "PRIORITY" | "IMMEDIATE" },
  ) {
    const resolved = await this.access.resolveUserContext(actorId);
    if (!canInitiateDirective(resolved.subject)) {
      throw new ForbiddenException("Only authorized School Command positions may issue command directives.");
    }
    const now = new Date().toISOString();
    const directive: CommandDirective = {
      id: randomUUID(),
      title: input.title.trim(),
      body: input.body.trim(),
      targetOffice: input.targetOffice,
      priority: input.priority,
      status: "ACTIVE",
      issuedByUserId: resolved.user.id,
      issuedByName: resolved.user.displayName,
      issuedByPosition: resolved.position?.officialTitle ?? "School Command",
      createdAt: now,
      updatedAt: now,
    };
    const existing = await this.access.getCommandDirectives();
    await this.access.saveCommandDirectives([directive, ...existing].slice(0, 200), actorId);
    await this.prisma.auditEvent.create({
      data: {
        actorId,
        action: "COMMAND_DIRECTIVE_ISSUED",
        targetType: "CommandDirective",
        targetId: directive.id,
        metadata: { targetOffice: directive.targetOffice, priority: directive.priority },
      },
    });
    return directive;
  }

  async updateDirectiveStatus(
    actorId: string,
    directiveId: string,
    status: "ACTIVE" | "ACKNOWLEDGED" | "COMPLETED" | "RESCINDED",
  ) {
    const resolved = await this.access.resolveUserContext(actorId);
    if (!canInitiateDirective(resolved.subject)) {
      throw new ForbiddenException("Only authorized School Command positions may update command directives.");
    }
    const items = await this.access.getCommandDirectives();
    const index = items.findIndex((item) => item.id === directiveId);
    if (index === -1) throw new NotFoundException("Command directive not found.");
    const updated: CommandDirective = {
      ...items[index]!,
      status,
      updatedAt: new Date().toISOString(),
    };
    items[index] = updated;
    await this.access.saveCommandDirectives(items, actorId);
    await this.prisma.auditEvent.create({
      data: {
        actorId,
        action: "COMMAND_DIRECTIVE_UPDATED",
        targetType: "CommandDirective",
        targetId: directiveId,
        metadata: { status },
      },
    });
    return updated;
  }

  async listAppointments(filters?: {
    status?: string;
    office?: string;
    position?: string;
    q?: string;
  }) {
    const now = new Date();
    const items = (await this.access.getAppointmentRecords()).map((item) =>
      this.hydrateAppointmentExpiry(item, now),
    );
    const query = filters?.q?.trim().toLowerCase() ?? "";
    const filtered = items.filter((item) => {
      if (filters?.status && filters.status !== "ALL" && item.status !== filters.status) return false;
      if (filters?.office && filters.office !== "ALL" && item.proposedOfficeCode !== filters.office) return false;
      if (filters?.position && filters.position !== "ALL" && item.proposedPositionCode !== filters.position) return false;
      if (query) {
        const posTitle = getOfficialPosition(item.proposedPositionCode)?.officialTitle.toLowerCase() ?? "";
        const haystack = [
          item.recipientFullName,
          item.recipientEmail,
          item.proposedPositionCode,
          posTitle,
          item.proposedOfficeCode,
          item.initiatedByName,
          item.status,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
    return filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getAppointment(appointmentId: string) {
    const items = await this.access.getAppointmentRecords();
    const found = items.find((item) => item.id === appointmentId);
    if (!found) throw new NotFoundException("Staff appointment record not found.");
    const hydrated = this.hydrateAppointmentExpiry(found);
    const pos = getOfficialPosition(hydrated.proposedPositionCode);
    const linkedUser = hydrated.targetUserId
      ? await this.prisma.user.findUnique({
          where: { id: hydrated.targetUserId },
          select: { id: true, email: true, displayName: true, status: true, emailVerifiedAt: true, lastLoginAt: true },
        })
      : await this.prisma.user.findUnique({
          where: { email: normalizeAppointmentEmail(hydrated.recipientEmail) },
          select: { id: true, email: true, displayName: true, status: true, emailVerifiedAt: true, lastLoginAt: true },
        });
    const invitation = hydrated.invitationId
      ? await this.prisma.staffInvitation.findUnique({
          where: { id: hydrated.invitationId },
          select: { id: true, email: true, createdAt: true, expiresAt: true, acceptedAt: true, revokedAt: true },
        })
      : null;

    return {
      ...hydrated,
      officialPositionTitle: pos?.officialTitle ?? hydrated.proposedPositionCode,
      officeName: INSTITUTIONAL_OFFICE_LABELS[hydrated.proposedOfficeCode],
      positionDefaultPermissions: POSITION_DERIVED_PERMISSIONS[hydrated.proposedPositionCode] ?? [],
      linkedUser,
      invitation,
    };
  }

  async initiateAppointment(actorId: string, input: InitiateAppointmentInput) {
    const resolved = await this.access.resolveUserContext(actorId);
    if (!canInitiateAppointment(resolved.subject)) {
      throw new ForbiddenException("Only the 4 authorized School Command positions may initiate staff appointments.");
    }
    if (!isOfficialPositionCode(input.proposedPositionCode)) {
      throw new BadRequestException("Proposed position must be one of the 22 official PMC OCS positions.");
    }

    const officialPos = getOfficialPosition(input.proposedPositionCode)!;
    const officeCode: InstitutionalOfficeCode = input.proposedOfficeCode ?? officialPos.officeCode;
    const compat = validatePositionOfficeCompatibility(officialPos.code, officeCode);
    if (!compat.valid) {
      throw new BadRequestException(compat.reason ?? "Selected office is incompatible with the official position.");
    }

    let recipientEmail = input.recipientEmail ? normalizeAppointmentEmail(input.recipientEmail) : "";
    let recipientFullName = input.recipientFullName?.trim() ?? "";
    let targetUserId: string | null = input.targetUserId?.trim() || null;

    if (targetUserId) {
      const targetUser = await this.prisma.user.findUnique({
        where: { id: targetUserId },
        select: { id: true, email: true, displayName: true, status: true },
      });
      if (!targetUser) {
        throw new NotFoundException("Target account not found.");
      }
      if (!recipientEmail && targetUser.email) recipientEmail = normalizeAppointmentEmail(targetUser.email);
      if (!recipientFullName) recipientFullName = targetUser.displayName;
    } else if (recipientEmail) {
      const existingUser = await this.prisma.user.findUnique({
        where: { email: recipientEmail },
        select: { id: true, displayName: true },
      });
      if (existingUser) {
        targetUserId = existingUser.id;
      }
    }

    if (!recipientEmail || !isValidGmailAddress(recipientEmail)) {
      throw new BadRequestException("Staff appointments require a valid Gmail address (@gmail.com or @googlemail.com).");
    }
    if (recipientFullName.length < 2) {
      throw new BadRequestException("Recipient full name is required (minimum 2 characters).");
    }

    const justification = (input.justification ?? input.rationale ?? "").trim();
    if (justification.length < 8) {
      throw new BadRequestException("Appointment justification is required (minimum 8 characters).");
    }

    const existingRecords = await this.access.getAppointmentRecords();
    const duplicate = hasDuplicateActiveAppointment(existingRecords, recipientEmail, officialPos.code);
    if (duplicate) {
      throw new ConflictException(
        `An active appointment already exists for ${recipientEmail} as ${officialPos.officialTitle} (status: ${duplicate.status}).`,
      );
    }

    const now = new Date().toISOString();
    const status: AppointmentStatus = input.saveAsDraft ? "DRAFT" : "PENDING_APPROVAL";
    const classification: AppointmentClassification = input.appointmentClassification ?? "INITIAL";
    const defaultPerms = [...(POSITION_DERIVED_PERMISSIONS[officialPos.code] ?? [])];
    const proposedPermissions =
      input.proposedPermissions && input.proposedPermissions.length > 0
        ? [...new Set(input.proposedPermissions.map((p) => p.trim()).filter(Boolean))].slice(0, 60)
        : defaultPerms;

    const record: StaffAppointmentRecord = {
      id: randomUUID(),
      recipientEmail,
      recipientFullName,
      targetUserId,
      proposedPositionCode: officialPos.code,
      proposedOfficeCode: officialPos.officeCode,
      appointmentClassification: classification,
      proposedRoleKey: getDefaultRoleForPosition(officialPos.code),
      proposedPermissions,
      justification,
      remarks: input.remarks?.trim() || null,
      status,
      initiatedByUserId: resolved.user.id,
      initiatedByName: resolved.user.displayName,
      initiatedByPosition: resolved.position?.officialTitle ?? "School Command",
      approvedByUserId: null,
      approvedByName: null,
      approvedAt: null,
      approvalRemarks: null,
      rejectedByUserId: null,
      rejectedByName: null,
      rejectedAt: null,
      rejectionReason: null,
      revokedByUserId: null,
      revokedByName: null,
      revokedAt: null,
      revocationReason: null,
      cancelledByUserId: null,
      cancelledByName: null,
      cancelledAt: null,
      cancellationReason: null,
      invitationId: null,
      invitationSentAt: null,
      invitationExpiresAt: null,
      invitationAcceptedAt: null,
      emailVerifiedAt: null,
      accountLinkedAt: null,
      activatedAt: null,
      previousAppointmentId: input.previousAppointmentId ?? null,
      deliveryStatus: "NOT_SENT",
      deliveryAttempts: 0,
      lastDeliveryError: null,
      lastDeliveryAt: null,
      createdAt: now,
      updatedAt: now,
      history: [
        {
          at: now,
          status,
          actorId: resolved.user.id,
          actorName: resolved.user.displayName,
          note: input.saveAsDraft
            ? "Appointment saved as draft."
            : `Submitted for School Commandant approval (${classification}).`,
        },
      ],
    };

    await this.access.saveAppointmentRecords([record, ...existingRecords].slice(0, 300), actorId);
    await this.prisma.auditEvent.create({
      data: {
        actorId,
        action: input.saveAsDraft ? "STAFF_APPOINTMENT_DRAFTED" : "STAFF_APPOINTMENT_SUBMITTED",
        targetType: "StaffAppointment",
        targetId: record.id,
        metadata: {
          recipientEmail,
          proposedPositionCode: officialPos.code,
          proposedOfficeCode: officialPos.officeCode,
          classification,
          status,
        },
      },
    });

    if (status === "PENDING_APPROVAL") {
      await this.notifyCommandantApprovers(
        "Staff Appointment Awaiting Approval",
        `${resolved.user.displayName} nominated ${recipientFullName} for ${officialPos.officialTitle} (${officialPos.officeCode}).`,
        "/staff/command",
      );
    }

    return record;
  }

  async submitDraftAppointment(actorId: string, appointmentId: string) {
    const resolved = await this.access.resolveUserContext(actorId);
    if (!canInitiateAppointment(resolved.subject)) {
      throw new ForbiddenException("Only authorized School Command positions may submit appointment drafts.");
    }
    const items = await this.access.getAppointmentRecords();
    const index = items.findIndex((item) => item.id === appointmentId);
    if (index === -1) throw new NotFoundException("Staff appointment not found.");
    const target = items[index]!;
    if (target.status !== "DRAFT") {
      throw new ConflictException(`Only DRAFT appointments can be submitted (current status: ${target.status}).`);
    }

    const duplicate = hasDuplicateActiveAppointment(
      items,
      target.recipientEmail,
      target.proposedPositionCode,
      target.id,
    );
    if (duplicate) {
      throw new ConflictException("Another active appointment already exists for this email and position.");
    }

    const now = new Date().toISOString();
    const updated: StaffAppointmentRecord = {
      ...target,
      status: "PENDING_APPROVAL",
      updatedAt: now,
      history: [
        ...target.history,
        {
          at: now,
          status: "PENDING_APPROVAL",
          actorId: resolved.user.id,
          actorName: resolved.user.displayName,
          note: "Draft submitted for School Commandant approval.",
        },
      ],
    };
    items[index] = updated;
    await this.access.saveAppointmentRecords(items, actorId);
    await this.prisma.auditEvent.create({
      data: {
        actorId,
        action: "STAFF_APPOINTMENT_SUBMITTED",
        targetType: "StaffAppointment",
        targetId: appointmentId,
        metadata: { proposedPositionCode: target.proposedPositionCode },
      },
    });

    const pos = getOfficialPosition(target.proposedPositionCode);
    await this.notifyCommandantApprovers(
      "Staff Appointment Awaiting Approval",
      `${resolved.user.displayName} submitted ${target.recipientFullName} for ${pos?.officialTitle ?? target.proposedPositionCode}.`,
      "/staff/command",
    );
    return updated;
  }

  async decideAppointment(
    actorId: string,
    appointmentId: string,
    input: { decision: "APPROVED" | "REJECTED"; decisionNotes?: string; rejectionReason?: string },
  ) {
    const resolved = await this.access.resolveUserContext(actorId);
    if (!canApproveAppointment(resolved.subject)) {
      throw new ForbiddenException(
        "Final approval or rejection of staff appointments is restricted exclusively to the School Commandant (or officially designated active OIC).",
      );
    }

    const items = await this.access.getAppointmentRecords();
    const index = items.findIndex((item) => item.id === appointmentId);
    if (index === -1) throw new NotFoundException("Staff appointment not found.");
    const target = items[index]!;
    if (target.status !== "PENDING_APPROVAL") {
      throw new ConflictException(`Only PENDING_APPROVAL appointments may be decided (current status: ${target.status}).`);
    }

    const notes = (input.rejectionReason ?? input.decisionNotes ?? "").trim();
    if (input.decision === "REJECTED" && notes.length < 8) {
      throw new BadRequestException("A clear rejection reason (minimum 8 characters) is required.");
    }

    const now = new Date().toISOString();
    const updated: StaffAppointmentRecord =
      input.decision === "APPROVED"
        ? {
            ...target,
            status: "APPROVED",
            approvedByUserId: resolved.user.id,
            approvedByName: resolved.user.displayName,
            approvedAt: now,
            approvalRemarks: notes || null,
            updatedAt: now,
            history: [
              ...target.history,
              {
                at: now,
                status: "APPROVED",
                actorId: resolved.user.id,
                actorName: resolved.user.displayName,
                note: notes || (resolved.isActingOic ? "Approved by Acting OIC." : "Approved by School Commandant."),
              },
            ],
          }
        : {
            ...target,
            status: "REJECTED",
            rejectedByUserId: resolved.user.id,
            rejectedByName: resolved.user.displayName,
            rejectedAt: now,
            rejectionReason: notes,
            updatedAt: now,
            history: [
              ...target.history,
              {
                at: now,
                status: "REJECTED",
                actorId: resolved.user.id,
                actorName: resolved.user.displayName,
                note: notes,
              },
            ],
          };

    items[index] = updated;
    await this.access.saveAppointmentRecords(items, actorId);
    await this.prisma.auditEvent.create({
      data: {
        actorId,
        action: input.decision === "APPROVED" ? "STAFF_APPOINTMENT_APPROVED" : "STAFF_APPOINTMENT_REJECTED",
        targetType: "StaffAppointment",
        targetId: appointmentId,
        metadata: {
          recipientEmail: target.recipientEmail,
          proposedPositionCode: target.proposedPositionCode,
          actingOic: resolved.isActingOic,
          ...(input.decision === "REJECTED" ? { rejectionReason: notes } : {}),
        },
      },
    });

    const pos = getOfficialPosition(target.proposedPositionCode);
    await this.notifyUser(
      target.initiatedByUserId,
      "STAFF_ASSIGNMENT",
      input.decision === "APPROVED" ? "Staff Appointment Approved" : "Staff Appointment Rejected",
      input.decision === "APPROVED"
        ? `${resolved.user.displayName} approved the appointment of ${target.recipientFullName} as ${pos?.officialTitle ?? target.proposedPositionCode}. You may now issue the Gmail onboarding invitation.`
        : `${resolved.user.displayName} rejected the appointment of ${target.recipientFullName}: ${notes}`,
      "/staff/command",
    );

    return updated;
  }

  async issueAppointmentInvitation(
    actorId: string,
    appointmentId: string,
    options?: { resend?: boolean; expiryHours?: number },
  ) {
    const resolved = await this.access.resolveUserContext(actorId);
    if (!canInitiateAppointment(resolved.subject)) {
      throw new ForbiddenException("Only authorized School Command officers may issue appointment invitations.");
    }

    const items = await this.access.getAppointmentRecords();
    const index = items.findIndex((item) => item.id === appointmentId);
    if (index === -1) throw new NotFoundException("Staff appointment not found.");
    const target = this.hydrateAppointmentExpiry(items[index]!);

    const guard = canGenerateInvitationForAppointment(target, Boolean(options?.resend));
    if (!guard.allowed) {
      throw new ConflictException(guard.reason ?? "Invitation cannot be generated for this appointment.");
    }

    // Fail before mutating state if Gmail is strictly required in production and unconfigured
    this.mailer.assertAvailable();

    const role = await this.prisma.role.findUnique({ where: { key: target.proposedRoleKey } });
    if (!role) {
      throw new ConflictException(`System role "${target.proposedRoleKey}" is not initialized.`);
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const { rawToken, tokenHash, expiresAt, expiryHours } = generateSecureInvitationToken(options?.expiryHours);

    // Revoke any previous unaccepted invitation bound to this appointment before issuing a new single-use token
    if (target.invitationId) {
      await this.prisma.staffInvitation.updateMany({
        where: { id: target.invitationId, acceptedAt: null, revokedAt: null },
        data: { revokedAt: now },
      });
    }

    const invitation = await this.prisma.staffInvitation.create({
      data: {
        email: normalizeAppointmentEmail(target.recipientEmail),
        tokenHash,
        roleId: role.id,
        invitedById: actorId,
        expiresAt,
      },
    });

    const webOrigin = (process.env.WEB_ORIGIN ?? "http://localhost:3000").replace(/\/$/, "");
    const invitationUrl = `${webOrigin}/invite/accept?token=${encodeURIComponent(rawToken)}`;
    const pos = getOfficialPosition(target.proposedPositionCode);
    const officeName = INSTITUTIONAL_OFFICE_LABELS[target.proposedOfficeCode];

    const delivery = await this.mailer.sendStaffAppointmentInvitation({
      email: target.recipientEmail,
      recipientFullName: target.recipientFullName,
      officialPositionTitle: pos?.officialTitle ?? target.proposedPositionCode,
      officeName,
      appointmentClassification: target.appointmentClassification,
      invitationUrl,
      expiresAt,
      expiryHours,
      appointmentId: target.id,
    });

    if (delivery.status === "FAILED") {
      // Revoke the invitation we just created so an undelivered link cannot float around
      await this.prisma.staffInvitation.update({
        where: { id: invitation.id },
        data: { revokedAt: new Date() },
      });
      const failedRecord: StaffAppointmentRecord = {
        ...target,
        deliveryStatus: "FAILED",
        deliveryAttempts: target.deliveryAttempts + Math.max(1, delivery.attempts),
        lastDeliveryError: delivery.error ?? "Gmail API delivery failed.",
        lastDeliveryAt: nowIso,
        updatedAt: nowIso,
        history: [
          ...target.history,
          {
            at: nowIso,
            status: target.status,
            actorId: resolved.user.id,
            actorName: resolved.user.displayName,
            note: `Invitation delivery failed (${delivery.error ?? "Gmail error"}).`,
          },
        ],
      };
      items[index] = failedRecord;
      await this.access.saveAppointmentRecords(items, actorId);
      await this.prisma.auditEvent.create({
        data: {
          actorId,
          action: "STAFF_APPOINTMENT_INVITATION_FAILED",
          targetType: "StaffAppointment",
          targetId: appointmentId,
          metadata: {
            attempts: delivery.attempts,
            error: (delivery.error ?? "Gmail delivery failed").slice(0, 200),
          },
        },
      });
      return {
        appointment: failedRecord,
        deliveryStatus: "FAILED" as const,
        attempts: delivery.attempts,
        error: delivery.error ?? "Gmail API delivery failed.",
      };
    }

    const mappedDeliveryStatus =
      delivery.status === "ACCEPTED_BY_GMAIL"
        ? "ACCEPTED_BY_GMAIL"
        : delivery.status === "DEVELOPMENT_PREVIEW"
          ? "DEVELOPMENT_PREVIEW"
          : "ACCEPTED_BY_GMAIL";

    const updated: StaffAppointmentRecord = {
      ...target,
      status: "INVITATION_SENT",
      invitationId: invitation.id,
      invitationSentAt: nowIso,
      invitationExpiresAt: expiresAt.toISOString(),
      deliveryStatus: mappedDeliveryStatus,
      deliveryAttempts: target.deliveryAttempts + Math.max(1, delivery.attempts),
      lastDeliveryError: null,
      lastDeliveryAt: nowIso,
      updatedAt: nowIso,
      history: [
        ...target.history,
        {
          at: nowIso,
          status: "INVITATION_SENT",
          actorId: resolved.user.id,
          actorName: resolved.user.displayName,
          note: options?.resend
            ? `Invitation re-issued (${mappedDeliveryStatus}; expires in ${expiryHours}h).`
            : `Invitation sent via Gmail (${mappedDeliveryStatus}; expires in ${expiryHours}h).`,
        },
      ],
    };

    items[index] = updated;
    await this.access.saveAppointmentRecords(items, actorId);

    // NEVER log rawToken or invitationUrl in AuditEvent
    await this.prisma.auditEvent.create({
      data: {
        actorId,
        action: options?.resend ? "STAFF_APPOINTMENT_INVITATION_RESENT" : "STAFF_APPOINTMENT_INVITATION_SENT",
        targetType: "StaffAppointment",
        targetId: appointmentId,
        metadata: {
          invitationId: invitation.id,
          deliveryStatus: mappedDeliveryStatus,
          attempts: delivery.attempts,
          expiresAt: expiresAt.toISOString(),
        },
      },
    });

    return {
      appointment: updated,
      invitationId: invitation.id,
      expiresAt: expiresAt.toISOString(),
      expiryHours,
      deliveryStatus: mappedDeliveryStatus,
      attempts: delivery.attempts,
      ...(mappedDeliveryStatus === "DEVELOPMENT_PREVIEW" && process.env.NODE_ENV !== "production"
        ? { developmentPreviewUrl: invitationUrl }
        : {}),
    };
  }

  async cancelAppointment(actorId: string, appointmentId: string, reasonInput: string) {
    const resolved = await this.access.resolveUserContext(actorId);
    if (!canInitiateAppointment(resolved.subject)) {
      throw new ForbiddenException("Only authorized School Command positions may cancel appointments.");
    }
    const reason = reasonInput.trim();
    if (reason.length < 8) {
      throw new BadRequestException("A cancellation reason (minimum 8 characters) is required.");
    }

    const items = await this.access.getAppointmentRecords();
    const index = items.findIndex((item) => item.id === appointmentId);
    if (index === -1) throw new NotFoundException("Staff appointment not found.");
    const target = this.hydrateAppointmentExpiry(items[index]!);

    if (target.status === "ACTIVE" || target.status === "REVOKED" || target.status === "CANCELLED") {
      throw new ConflictException(
        `Appointments with status ${target.status} cannot be cancelled. Use revocation for active appointments.`,
      );
    }

    const now = new Date();
    const nowIso = now.toISOString();
    if (target.invitationId) {
      await this.prisma.staffInvitation.updateMany({
        where: { id: target.invitationId, acceptedAt: null, revokedAt: null },
        data: { revokedAt: now },
      });
    }

    const updated: StaffAppointmentRecord = {
      ...target,
      status: "CANCELLED",
      cancelledByUserId: resolved.user.id,
      cancelledByName: resolved.user.displayName,
      cancelledAt: nowIso,
      cancellationReason: reason,
      updatedAt: nowIso,
      history: [
        ...target.history,
        {
          at: nowIso,
          status: "CANCELLED",
          actorId: resolved.user.id,
          actorName: resolved.user.displayName,
          note: reason,
        },
      ],
    };
    items[index] = updated;
    await this.access.saveAppointmentRecords(items, actorId);
    await this.prisma.auditEvent.create({
      data: {
        actorId,
        action: "STAFF_APPOINTMENT_CANCELLED",
        targetType: "StaffAppointment",
        targetId: appointmentId,
        metadata: { reason },
      },
    });
    return updated;
  }

  async revokeAppointment(actorId: string, appointmentId: string, reasonInput: string) {
    const resolved = await this.access.resolveUserContext(actorId);
    if (!canApproveAppointment(resolved.subject)) {
      throw new ForbiddenException(
        "Revoking an approved or active staff appointment is restricted to the School Commandant (or officially designated active OIC).",
      );
    }
    const reason = reasonInput.trim();
    if (reason.length < 8) {
      throw new BadRequestException("A revocation reason (minimum 8 characters) is required.");
    }

    const items = await this.access.getAppointmentRecords();
    const index = items.findIndex((item) => item.id === appointmentId);
    if (index === -1) throw new NotFoundException("Staff appointment not found.");
    const target = this.hydrateAppointmentExpiry(items[index]!);

    if (target.status === "REVOKED" || target.status === "REJECTED") {
      throw new ConflictException(`Appointment is already ${target.status}.`);
    }

    const now = new Date();
    const nowIso = now.toISOString();

    if (target.invitationId) {
      await this.prisma.staffInvitation.updateMany({
        where: { id: target.invitationId, acceptedAt: null, revokedAt: null },
        data: { revokedAt: now },
      });
    }

    // If personnel record is already active, immediately restrict access & revoke active sessions
    if (target.targetUserId) {
      const personnel = await this.prisma.personnelRecord.findUnique({
        where: { userId: target.targetUserId },
      });
      if (personnel) {
        const lifecycleMap = await this.access.getPersonnelLifecycleMap();
        const prevProfile = lifecycleMap[personnel.id];
        const prevStatus = prevProfile?.lifecycleStatus ?? "ACTIVE";
        await this.prisma.$transaction([
          this.prisma.personnelRecord.update({
            where: { id: personnel.id },
            data: { status: mapLifecycleStatusToDbStatus("REVOKED") },
          }),
          this.prisma.session.updateMany({
            where: { userId: target.targetUserId, revokedAt: null },
            data: { revokedAt: now },
          }),
        ]);
        await this.access.savePersonnelLifecycleProfile({
            personnelId: personnel.id,
            userId: target.targetUserId,
            lifecycleStatus: "REVOKED",
            activeAppointmentId: null,
            appointedAt: prevProfile?.appointedAt ?? target.createdAt,
            approvedAt: prevProfile?.approvedAt ?? target.approvedAt ?? null,
            activatedAt: prevProfile?.activatedAt ?? target.activatedAt ?? null,
            updatedAt: nowIso,
            statusHistory: [
              {
                id: randomUUID(),
                personnelId: personnel.id,
                userId: target.targetUserId,
                previousStatus: prevStatus,
                newStatus: "REVOKED",
                reason: `Appointment revoked: ${reason}`,
                initiatedByUserId: resolved.user.id,
                initiatedByName: resolved.user.displayName,
                initiatedByPosition: resolved.position?.officialTitle ?? "Command Authority",
                approvedByUserId: resolved.user.id,
                approvedByName: resolved.user.displayName,
                timestamp: nowIso,
              },
              ...(prevProfile?.statusHistory ?? []),
            ].slice(0, 100),
          }, actorId);
      }
      await this.notifyUser(
        target.targetUserId,
        "SYSTEM_NOTICE",
        "Staff Appointment Revoked",
        `Your appointment has been revoked by ${resolved.user.displayName}. Reason: ${reason}`,
        "/staff",
      );
    }

    const updated: StaffAppointmentRecord = {
      ...target,
      status: "REVOKED",
      revokedByUserId: resolved.user.id,
      revokedByName: resolved.user.displayName,
      revokedAt: nowIso,
      revocationReason: reason,
      updatedAt: nowIso,
      history: [
        ...target.history,
        {
          at: nowIso,
          status: "REVOKED",
          actorId: resolved.user.id,
          actorName: resolved.user.displayName,
          note: reason,
        },
      ],
    };
    items[index] = updated;
    await this.access.saveAppointmentRecords(items, actorId);
    await this.prisma.auditEvent.create({
      data: {
        actorId,
        action: "STAFF_APPOINTMENT_REVOKED",
        targetType: "StaffAppointment",
        targetId: appointmentId,
        metadata: {
          targetUserId: target.targetUserId ?? null,
          reason,
          actingOic: resolved.isActingOic,
        },
      },
    });
    return updated;
  }

  async renewOrReappoint(
    actorId: string,
    previousAppointmentId: string,
    input: {
      appointmentClassification: "REAPPOINTMENT" | "RENEWAL" | "TRANSFER" | "ACTING";
      proposedPositionCode?: string;
      proposedOfficeCode?: InstitutionalOfficeCode;
      justification: string;
      remarks?: string;
      saveAsDraft?: boolean;
    },
  ) {
    const items = await this.access.getAppointmentRecords();
    const previous = items.find((item) => item.id === previousAppointmentId);
    if (!previous) throw new NotFoundException("Prior appointment record not found.");

    const nextPositionCode = input.proposedPositionCode ?? previous.proposedPositionCode;
    if (!isOfficialPositionCode(nextPositionCode)) {
      throw new BadRequestException("Proposed position must be one of the 22 official PMC OCS positions.");
    }
    const officialPos = getOfficialPosition(nextPositionCode)!;

    // Note: prior denied permissions in UserPermissionOverride are NEVER cleared or restored automatically.
    return this.initiateAppointment(actorId, {
      recipientEmail: previous.recipientEmail,
      recipientFullName: previous.recipientFullName,
      ...(previous.targetUserId ? { targetUserId: previous.targetUserId } : {}),
      proposedPositionCode: officialPos.code,
      proposedOfficeCode: input.proposedOfficeCode ?? officialPos.officeCode,
      appointmentClassification: input.appointmentClassification,
      justification: input.justification,
      ...(input.remarks !== undefined ? { remarks: input.remarks } : {}),
      ...(input.saveAsDraft !== undefined ? { saveAsDraft: input.saveAsDraft } : {}),
      previousAppointmentId: previous.id,
    });
  }

  async getOicDelegation() {
    return this.access.getOicDelegation();
  }

  async designateOic(
    actorId: string,
    input: { delegateUserId: string; reason: string; expiresAt: string; startsAt?: string },
  ) {
    const resolved = await this.access.resolveUserContext(actorId);
    if (!canDesignateOic(resolved.subject)) {
      throw new ForbiddenException("Only the School Commandant may designate an Officer-in-Charge (OIC).");
    }

    const delegate = await this.prisma.user.findUnique({
      where: { id: input.delegateUserId },
      select: {
        id: true,
        displayName: true,
        status: true,
        personnelRecord: { select: { status: true, position: { select: { code: true } } } },
      },
    });
    if (!delegate || delegate.status !== "ACTIVE") {
      throw new NotFoundException("Active delegate account not found.");
    }
    const posCode = delegate.personnelRecord?.position?.code;
    if (posCode !== "DEPUTY_SCHOOL_COMMANDANT") {
      throw new ConflictException("OIC delegation may only be assigned to the Deputy School Commandant.");
    }

    const startsAt = input.startsAt ? new Date(input.startsAt) : new Date();
    const expiresAt = new Date(input.expiresAt);
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(expiresAt.getTime()) || expiresAt <= startsAt) {
      throw new BadRequestException("OIC expiration must be a valid future timestamp after the start time.");
    }

    const delegation: OicDelegation = {
      id: randomUUID(),
      delegateUserId: delegate.id,
      delegateDisplayName: delegate.displayName,
      delegatePositionCode: "DEPUTY_SCHOOL_COMMANDANT",
      designatedByUserId: resolved.user.id,
      designatedByName: resolved.user.displayName,
      reason: input.reason.trim(),
      startsAt: startsAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
      revokedAt: null,
      revokedByUserId: null,
    };

    await this.access.saveOicDelegation(delegation, actorId);
    await this.prisma.auditEvent.create({
      data: {
        actorId,
        action: "COMMAND_OIC_DESIGNATED",
        targetType: "User",
        targetId: delegate.id,
        metadata: { expiresAt: delegation.expiresAt },
      },
    });
    return delegation;
  }

  async revokeOic(actorId: string) {
    const resolved = await this.access.resolveUserContext(actorId);
    if (!canDesignateOic(resolved.subject)) {
      throw new ForbiddenException("Only the School Commandant may revoke an OIC designation.");
    }
    const current = await this.access.getOicDelegation();
    if (!current || current.revokedAt) {
      return { success: true, delegation: current };
    }
    const revoked: OicDelegation = {
      ...current,
      revokedAt: new Date().toISOString(),
      revokedByUserId: actorId,
    };
    await this.access.saveOicDelegation(revoked, actorId);
    await this.prisma.auditEvent.create({
      data: {
        actorId,
        action: "COMMAND_OIC_REVOKED",
        targetType: "User",
        targetId: current.delegateUserId,
      },
    });
    return { success: true, delegation: revoked };
  }

  async listPermissionOverrides() {
    const map = await this.access.getPermissionOverridesMap();
    return Object.values(map);
  }

  async updatePermissionOverride(
    actorId: string,
    targetUserId: string,
    input: {
      grantedPermissions: string[];
      deniedPermissions: string[];
      confidentialDisciplineAccess?: boolean;
      curriculumApprovalAccess?: boolean;
      notes?: string;
    },
  ) {
    const resolved = await this.access.resolveUserContext(actorId);
    if (!canApproveAppointment(resolved.subject) && !resolved.effectivePermissions.includes("roles.manage")) {
      throw new ForbiddenException("You do not have authority to modify individual permission restrictions.");
    }
    const targetUser = await this.prisma.user.findUnique({ where: { id: targetUserId }, select: { id: true } });
    if (!targetUser) throw new NotFoundException("Account not found.");

    const cleanList = (list: string[]) => [...new Set(list.map((entry) => entry.trim()).filter(Boolean))].slice(0, 60);
    const saved: UserPermissionOverride = await this.access.savePermissionOverride(
      targetUserId,
      {
        userId: targetUserId,
        grantedPermissions: cleanList(input.grantedPermissions),
        deniedPermissions: cleanList(input.deniedPermissions),
        ...(input.confidentialDisciplineAccess !== undefined
          ? { confidentialDisciplineAccess: input.confidentialDisciplineAccess }
          : {}),
        ...(input.curriculumApprovalAccess !== undefined
          ? { curriculumApprovalAccess: input.curriculumApprovalAccess }
          : {}),
        notes: input.notes?.trim() || null,
      },
      actorId,
    );
    await this.prisma.auditEvent.create({
      data: {
        actorId,
        action: "USER_PERMISSION_OVERRIDE_UPDATED",
        targetType: "User",
        targetId: targetUserId,
        metadata: {
          grantedCount: saved.grantedPermissions.length,
          deniedCount: saved.deniedPermissions.length,
          confidentialDisciplineAccess: saved.confidentialDisciplineAccess ?? null,
          curriculumApprovalAccess: saved.curriculumApprovalAccess ?? null,
        },
      },
    });
    return saved;
  }

  async auditLog(limit = 60) {
    const take = Math.min(Math.max(limit, 1), 150);
    const events = await this.prisma.auditEvent.findMany({
      orderBy: { createdAt: "desc" },
      take,
      select: {
        id: true,
        action: true,
        targetType: true,
        targetId: true,
        actorId: true,
        createdAt: true,
        metadata: true,
      },
    });
    const actorIds = [...new Set(events.flatMap((e) => (e.actorId ? [e.actorId] : [])))];
    const actors = await this.prisma.user.findMany({
      where: { id: { in: actorIds } },
      select: { id: true, displayName: true },
    });
    const actorMap = new Map(actors.map((a) => [a.id, a.displayName]));
    return events.map((event) => ({
      ...event,
      actorName: event.actorId ? actorMap.get(event.actorId) ?? "System Account" : "System",
    }));
  }

  async listAdmissionsForCommand() {
    const [processingMap, pendingApps, recentDecided] = await Promise.all([
      this.access.getAdmissionsProcessingMap(),
      this.prisma.application.findMany({
        where: { status: { in: ["FOR_SELECTION_BOARD", "WAITLISTED"] } },
        orderBy: { updatedAt: "desc" },
        take: 60,
        select: {
          id: true,
          trackingCode: true,
          status: true,
          course: true,
          program: true,
          currentRank: true,
          currentUnit: true,
          recruitmentCycleId: true,
          submittedAt: true,
          updatedAt: true,
          recruitmentCycle: { select: { id: true, title: true } },
          applicant: { select: { id: true, displayName: true, email: true, robloxUsername: true } },
          screeningScores: { select: { criterionId: true, reviewerId: true, score: true } },
          examAttempts: {
            orderBy: { submittedAt: "desc" },
            take: 1,
            select: { score: true, status: true, exam: { select: { totalPoints: true, passingPoints: true } } },
          },
          interviews: {
            orderBy: { scheduledAt: "desc" },
            take: 1,
            select: { status: true, evaluation: { select: { score: true, recommendation: true } } },
          },
          selectionDecision: { select: { outcome: true, rationale: true, decidedAt: true } },
        },
      }),
      this.prisma.application.findMany({
        where: { status: { in: ["ACCEPTED", "REJECTED", "WAITLISTED"] }, selectionDecision: { isNot: null } },
        orderBy: { updatedAt: "desc" },
        take: 25,
        select: {
          id: true,
          trackingCode: true,
          status: true,
          course: true,
          program: true,
          updatedAt: true,
          applicant: { select: { displayName: true, robloxUsername: true } },
          selectionDecision: {
            select: { outcome: true, rationale: true, decidedAt: true, decidedBy: { select: { displayName: true } } },
          },
          cadetRecord: { select: { cadetNumber: true, status: true } },
        },
      }),
    ]);

    const cycleIds = [...new Set(pendingApps.flatMap((a) => (a.recruitmentCycleId ? [a.recruitmentCycleId] : [])))];
    const allCriteria = cycleIds.length
      ? await this.prisma.screeningCriterion.findMany({
          where: { cycleId: { in: cycleIds }, isActive: true },
          select: { id: true, cycleId: true, weight: true },
        })
      : [];

    const pendingApproval = pendingApps.map((app) => {
      const proc = processingMap[app.id] ?? createDefaultProcessingRecord(app.id);
      const criteria = allCriteria.filter((c) => c.cycleId === app.recruitmentCycleId);
      const screeningSummary = computeWeightedScreeningScore(criteria, app.screeningScores);
      const verificationSummary = computeVerificationState(proc);
      const latestExam = app.examAttempts[0] ?? null;
      const latestInterview = app.interviews[0] ?? null;

      return {
        id: app.id,
        trackingCode: app.trackingCode,
        status: app.status,
        course: app.course,
        program: app.program,
        currentRank: app.currentRank,
        currentUnit: app.currentUnit,
        recruitmentCycleTitle: app.recruitmentCycle?.title ?? null,
        submittedAt: app.submittedAt,
        updatedAt: app.updatedAt,
        applicant: app.applicant,
        verificationSummary,
        weightedScreeningScore: screeningSummary.weightedAverage,
        examSummary: latestExam
          ? `${latestExam.score ?? 0}/${latestExam.exam.totalPoints} (${(latestExam.score ?? 0) >= latestExam.exam.passingPoints ? "Passed" : "Below pass"})`
          : null,
        interviewSummary: latestInterview?.evaluation
          ? `${latestInterview.evaluation.score}/100 · ${latestInterview.evaluation.recommendation}`
          : null,
        commandEndorsement: proc.commandEndorsement,
        commandDecision: proc.commandDecision,
      };
    });

    // Prioritize OPAA-endorsed applications at the top of the Command approval queue.
    pendingApproval.sort((a, b) => {
      const aEndorsed = a.commandEndorsement?.status === "ENDORSED" ? 1 : 0;
      const bEndorsed = b.commandEndorsement?.status === "ENDORSED" ? 1 : 0;
      return bEndorsed - aEndorsed;
    });

    return {
      pendingApproval,
      recentDecisions: recentDecided.map((app) => ({
        ...app,
        commandDecision: processingMap[app.id]?.commandDecision ?? null,
      })),
    };
  }

  async decideAdmission(
    actorId: string,
    applicationId: string,
    dto: { outcome: CommandAdmissionDecisionOutcome; rationale: string },
  ) {
    const resolved = await this.access.resolveUserContext(actorId);
    if (!canApproveAdmissionCommand(resolved.subject)) {
      throw new ForbiddenException(
        "Only the School Commandant (or active Deputy School Commandant acting as OIC) may issue final Command admission decisions.",
      );
    }

    const rationale = dto.rationale.trim();
    if (rationale.length < 8) {
      throw new BadRequestException("A written Command decision rationale (minimum 8 characters) is required.");
    }

    const application = await this.prisma.application.findUnique({
      where: { id: applicationId },
      include: {
        applicant: { select: { id: true, displayName: true, email: true } },
      },
    });
    if (!application) throw new NotFoundException("Application not found.");
    if (!isEligibleForCommandDecision(application.status)) {
      throw new ConflictException(
        `Application ${application.trackingCode} is currently ${application.status} and must be at FOR_SELECTION_BOARD or WAITLISTED for Command decision.`,
      );
    }

    const nowIso = new Date().toISOString();
    const targetStatus =
      dto.outcome === "RETURN_TO_OPAA"
        ? "UNDER_REVIEW"
        : dto.outcome;

    await this.prisma.$transaction(async (tx) => {
      await tx.application.update({
        where: { id: applicationId },
        data: { status: targetStatus },
      });

      if (dto.outcome !== "RETURN_TO_OPAA") {
        await tx.selectionDecision.upsert({
          where: { applicationId },
          update: { decidedById: actorId, outcome: dto.outcome, rationale },
          create: { applicationId, decidedById: actorId, outcome: dto.outcome, rationale },
        });
      }

      await tx.applicationReview.create({
        data: {
          applicationId,
          reviewerId: actorId,
          action:
            dto.outcome === "RETURN_TO_OPAA"
              ? "COMMAND_RETURNED_TO_OPAA"
              : `COMMAND_DECISION:${dto.outcome}`,
          notes: rationale,
        },
      });

      await tx.auditEvent.create({
        data: {
          actorId,
          action: "COMMAND_ADMISSION_DECIDED",
          targetType: "Application",
          targetId: applicationId,
          metadata: {
            trackingCode: application.trackingCode,
            outcome: dto.outcome,
            viaOicDelegation: resolved.isActingOic,
          },
        },
      });
    });

    let emailDeliveryStatus: string | null = null;
    if (dto.outcome !== "RETURN_TO_OPAA" && application.applicant.email) {
      const delivery = await this.mailer.sendAdmissionDecisionNotice({
        email: application.applicant.email,
        applicantName: application.applicant.displayName,
        trackingCode: application.trackingCode,
        outcome: dto.outcome,
        rationale,
        program: application.program,
        course: application.course,
        decidedByName: resolved.user.displayName,
        decidedByPosition: resolved.isActingOic
          ? "Deputy School Commandant (Acting OIC)"
          : resolved.position?.officialTitle ?? "School Commandant",
      });
      emailDeliveryStatus = delivery.status;
    }

    const currentMap = await this.access.getAdmissionsProcessingMap();
    const record = currentMap[applicationId] ?? createDefaultProcessingRecord(applicationId);
    if (record.commandEndorsement) {
      record.commandEndorsement = {
        ...record.commandEndorsement,
        status: dto.outcome === "RETURN_TO_OPAA" ? "RETURNED" : "DECIDED",
      };
    }
    record.commandDecision = {
      outcome: dto.outcome,
      rationale,
      decidedById: actorId,
      decidedByName: resolved.user.displayName,
      decidedByPosition: resolved.position?.officialTitle ?? "School Commandant",
      viaOicDelegation: resolved.isActingOic,
      decidedAt: nowIso,
      emailDeliveryStatus,
    };
    await this.access.saveAdmissionProcessingRecord(record);

    await this.notifyUser(
      application.applicantId,
      "SYSTEM_NOTICE",
      dto.outcome === "ACCEPTED"
        ? "Official Admission Approved"
        : dto.outcome === "RETURN_TO_OPAA"
          ? "Application under additional OPAA review"
          : `Official Admission Decision: ${dto.outcome}`,
      dto.outcome === "ACCEPTED"
        ? `Your application (${application.trackingCode}) was officially approved by School Command. OPAA will now process your Cadet Registration.`
        : dto.outcome === "RETURN_TO_OPAA"
          ? `School Command returned application ${application.trackingCode} to OPAA for additional verification.`
          : `A final admission decision (${dto.outcome}) has been recorded for application ${application.trackingCode}.`,
      "/applicant",
    );

    return {
      applicationId,
      trackingCode: application.trackingCode,
      status: targetStatus,
      outcome: dto.outcome,
      commandDecision: record.commandDecision,
      emailDeliveryStatus,
    };
  }

  async exportReport(userId: string, format: "pdf" | "excel") {
    const resolved = await this.access.resolveUserContext(userId);
    const data = await this.overview(userId);
    const payload = {
      title: "School Command Institutional Status Report",
      generatedAt: data.generatedAt.toISOString(),
      generatedBy: `${resolved.user.displayName} (${resolved.position?.officialTitle ?? "School Command"})`,
      sections: [
        {
          heading: "Command Governance",
          rows: [
            { label: "Official Organizational Positions", value: data.officialPositionsCount },
            { label: "Pending Staff Appointments", value: data.pendingAppointments },
            { label: "Approved Awaiting Invitation", value: data.approvedAwaitingInvitation },
            { label: "Invitations Sent", value: data.invitationsSent },
            { label: "Active Staff Appointments", value: data.activeAppointments },
            { label: "Active Command Directives", value: data.activeDirectives },
            { label: "Cases Awaiting Command Decision", value: data.awaitingCommandDecision },
            { label: "Published Announcements", value: data.publishedAnnouncements },
          ],
        },
        {
          heading: "Admissions & Recruitment (OPAA)",
          rows: data.applications.map((item) => ({ label: item.label.replaceAll("_", " "), value: item.count })),
        },
        {
          heading: "Personnel & Cadet Registry",
          rows: [
            ...data.personnel.map((item) => ({ label: `Personnel — ${item.label}`, value: item.count })),
            ...data.cadets.map((item) => ({ label: `Cadets — ${item.label}`, value: item.count })),
          ],
        },
        {
          heading: "Training & Academic Affairs (OTAA)",
          rows: data.academics.map((item) => ({ label: item.label.replaceAll("_", " "), value: item.count })),
        },
        {
          heading: "Discipline & Accountability (ODPA)",
          rows: data.discipline.map((item) => ({ label: item.label.replaceAll("_", " "), value: item.count })),
        },
        {
          heading: "Open Cross-Office Handoffs",
          rows: data.openHandoffs.map((item) => ({ label: item.label.replaceAll("_", " "), value: item.count })),
        },
      ],
    };

    await this.prisma.auditEvent.create({
      data: {
        actorId: userId,
        action: "COMMAND_REPORT_EXPORTED",
        targetType: "InstitutionalReport",
        targetId: format.toUpperCase(),
        metadata: { format },
      },
    });

    if (format === "excel") {
      return {
        buffer: buildCommandExcelReport(payload),
        mimeType: "application/vnd.ms-excel; charset=utf-8",
        filename: `pmc-ocs-command-report-${new Date().toISOString().slice(0, 10)}.xls`,
      };
    }

    return {
      buffer: buildCommandPdfReport(payload),
      mimeType: "application/pdf",
      filename: `pmc-ocs-command-report-${new Date().toISOString().slice(0, 10)}.pdf`,
    };
  }
}
