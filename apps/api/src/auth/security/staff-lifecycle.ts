/**
 * Self-contained CommonJS-safe Stage 5 staff appointment, invitation, onboarding,
 * and personnel lifecycle engine for @pmc-ocs/api.
 * Strict parity with packages/shared/src/staff-lifecycle.ts is enforced by unit tests.
 */

import { createHash, randomBytes } from "node:crypto";
import {
  OFFICIAL_POSITION_MAP,
  getOfficialPosition,
  isOfficialPositionCode,
  type InstitutionalOfficeCode,
  type OfficialPositionCode,
  type UserPermissionOverride,
} from "./institutional-rbac";

export const APPOINTMENT_STATUSES = [
  "DRAFT",
  "PENDING_APPROVAL",
  "APPROVED",
  "REJECTED",
  "INVITATION_SENT",
  "INVITATION_ACCEPTED",
  "EMAIL_VERIFIED",
  "ACCOUNT_LINKED",
  "ACTIVE",
  "EXPIRED",
  "REVOKED",
  "CANCELLED",
] as const;

export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const APPOINTMENT_CLASSIFICATIONS = [
  "INITIAL",
  "REAPPOINTMENT",
  "RENEWAL",
  "TRANSFER",
  "ACTING",
] as const;

export type AppointmentClassification = (typeof APPOINTMENT_CLASSIFICATIONS)[number];

export const PERSONNEL_LIFECYCLE_STATUSES = [
  "ACTIVE",
  "INACTIVE",
  "SUSPENDED",
  "ON_LEAVE",
  "RESIGNED",
  "RETIRED",
  "REVOKED",
] as const;

export type PersonnelLifecycleStatus = (typeof PERSONNEL_LIFECYCLE_STATUSES)[number];

export const SENSITIVE_PERSONNEL_STATUSES: readonly PersonnelLifecycleStatus[] = [
  "INACTIVE",
  "SUSPENDED",
  "RESIGNED",
  "RETIRED",
  "REVOKED",
];

export const ACTIVE_APPOINTMENT_STATUSES: readonly AppointmentStatus[] = [
  "DRAFT",
  "PENDING_APPROVAL",
  "APPROVED",
  "INVITATION_SENT",
  "INVITATION_ACCEPTED",
  "EMAIL_VERIFIED",
  "ACCOUNT_LINKED",
  "ACTIVE",
];

export type EmailDeliveryState =
  | "NOT_SENT"
  | "QUEUED"
  | "SENDING"
  | "ACCEPTED_BY_GMAIL"
  | "DEVELOPMENT_PREVIEW"
  | "FAILED";

export interface AppointmentTimelineEntry {
  at: string;
  status: AppointmentStatus;
  actorId: string | null;
  actorName: string;
  note?: string | null;
}

export interface StaffAppointmentRecord {
  id: string;
  recipientEmail: string;
  recipientFullName: string;
  targetUserId?: string | null;
  proposedPositionCode: OfficialPositionCode;
  proposedOfficeCode: InstitutionalOfficeCode;
  appointmentClassification: AppointmentClassification;
  proposedRoleKey: string;
  proposedPermissions: string[];
  justification: string;
  remarks?: string | null;
  status: AppointmentStatus;
  initiatedByUserId: string;
  initiatedByName: string;
  initiatedByPosition: string;
  approvedByUserId?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  approvalRemarks?: string | null;
  rejectedByUserId?: string | null;
  rejectedByName?: string | null;
  rejectedAt?: string | null;
  rejectionReason?: string | null;
  revokedByUserId?: string | null;
  revokedByName?: string | null;
  revokedAt?: string | null;
  revocationReason?: string | null;
  cancelledByUserId?: string | null;
  cancelledByName?: string | null;
  cancelledAt?: string | null;
  cancellationReason?: string | null;
  invitationId?: string | null;
  invitationSentAt?: string | null;
  invitationExpiresAt?: string | null;
  invitationAcceptedAt?: string | null;
  emailVerifiedAt?: string | null;
  accountLinkedAt?: string | null;
  activatedAt?: string | null;
  previousAppointmentId?: string | null;
  deliveryStatus: EmailDeliveryState;
  deliveryAttempts: number;
  lastDeliveryError?: string | null;
  lastDeliveryAt?: string | null;
  createdAt: string;
  updatedAt: string;
  history: AppointmentTimelineEntry[];
}

export interface PersonnelStatusChangeEntry {
  id: string;
  personnelId: string;
  userId: string;
  previousStatus: PersonnelLifecycleStatus;
  newStatus: PersonnelLifecycleStatus;
  reason: string;
  initiatedByUserId: string;
  initiatedByName: string;
  approvedByUserId?: string | null;
  approvedByName?: string | null;
  timestamp: string;
  auditEventId?: string | null;
}

export interface PersonnelLifecycleProfile {
  personnelId: string;
  userId: string;
  lifecycleStatus: PersonnelLifecycleStatus;
  activeAppointmentId?: string | null;
  appointedAt?: string | null;
  approvedAt?: string | null;
  activatedAt?: string | null;
  updatedAt: string;
  statusHistory: PersonnelStatusChangeEntry[];
}

export const POSITION_TO_DEFAULT_ROLE: Readonly<Record<OfficialPositionCode, string>> = {
  SCHOOL_COMMANDANT: "OCS_SUPERINTENDENT",
  DEPUTY_SCHOOL_COMMANDANT: "OCS_SUPERINTENDENT",
  SCHOOL_CHIEF_OF_STAFF: "OCS_SUPERINTENDENT",
  COMMANDANT_OF_CADETS: "OCS_SUPERINTENDENT",
  DIRECTOR_PERSONNEL_ADMIN: "REGISTRAR",
  DEPUTY_DIRECTOR_PERSONNEL_ADMIN: "REGISTRAR",
  CHIEF_OF_STAFF_PERSONNEL_ADMIN: "ADMISSION_OFFICER",
  HEAD_ADMIN_OFFICER: "ADMISSION_OFFICER",
  SENIOR_ADMIN_OFFICER: "RECRUITMENT_OFFICER",
  JUNIOR_ADMIN_OFFICER: "RECRUITMENT_OFFICER",
  DEAN_TRAINING_ACADEMIC: "ACADEMIC_OFFICER",
  ASSOCIATE_DEAN_TRAINING_ACADEMIC: "ACADEMIC_OFFICER",
  CHIEF_OF_STAFF_TRAINING_ACADEMIC: "TRAINING_OFFICER",
  HEAD_INSTRUCTOR: "INSTRUCTOR",
  SENIOR_INSTRUCTOR: "INSTRUCTOR",
  JUNIOR_INSTRUCTOR: "INSTRUCTOR",
  GUIDANCE_COUNSELOR: "DISCIPLINARY_OFFICER",
  DEPUTY_GUIDANCE_COUNSELOR: "DISCIPLINARY_OFFICER",
  CHIEF_OF_STAFF_DISCIPLINE: "DISCIPLINARY_OFFICER",
  HEAD_DISCIPLINARIAN: "DISCIPLINARY_OFFICER",
  SENIOR_DISCIPLINARIAN: "DISCIPLINARY_OFFICER",
  JUNIOR_DISCIPLINARIAN: "DISCIPLINARY_OFFICER",
};

export const PERSONNEL_LIFECYCLE_SETTING_KEY = "institutional.personnel_lifecycle";

export function normalizeAppointmentEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidGmailAddress(email: string): boolean {
  const normalized = normalizeAppointmentEmail(email);
  if (normalized.length < 6 || normalized.length > 254) return false;
  return /^[a-z0-9._%+-]+@(gmail\.com|googlemail\.com)$/.test(normalized);
}

export function maskEmailAddress(email: string): string {
  const normalized = normalizeAppointmentEmail(email);
  const atIndex = normalized.indexOf("@");
  if (atIndex <= 1) return "***@gmail.com";
  const local = normalized.slice(0, atIndex);
  const domain = normalized.slice(atIndex + 1);
  const visible = local.length <= 3 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visible}${"*".repeat(Math.max(2, Math.min(6, local.length - visible.length)))}@${domain}`;
}

export function validatePositionOfficeCompatibility(
  positionCode: string,
  officeCode: InstitutionalOfficeCode,
): { valid: boolean; expectedOffice?: InstitutionalOfficeCode; reason?: string } {
  if (!isOfficialPositionCode(positionCode)) {
    return { valid: false, reason: "Position must be one of the 22 official PMC OCS positions." };
  }
  const official = OFFICIAL_POSITION_MAP[positionCode];
  if (official.officeCode !== officeCode) {
    return {
      valid: false,
      expectedOffice: official.officeCode,
      reason: `${official.officialTitle} belongs exclusively to ${official.officeCode}, not ${officeCode}.`,
    };
  }
  return { valid: true, expectedOffice: official.officeCode };
}

export function getDefaultRoleForPosition(positionCode: OfficialPositionCode): string {
  return POSITION_TO_DEFAULT_ROLE[positionCode];
}

export function hashInvitationToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

export function generateSecureInvitationToken(expiryHours?: number): {
  rawToken: string;
  tokenHash: string;
  expiresAt: Date;
  expiryHours: number;
} {
  const envHours = Number.parseInt(process.env.STAFF_INVITATION_EXPIRY_HOURS ?? "", 10);
  const hours = Number.isFinite(expiryHours) && (expiryHours as number) > 0
    ? Math.min(Math.max(expiryHours as number, 1), 336)
    : Number.isFinite(envHours) && envHours > 0
      ? Math.min(Math.max(envHours, 1), 336)
      : 72;
  const rawToken = randomBytes(48).toString("base64url");
  const tokenHash = hashInvitationToken(rawToken);
  const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000);
  return { rawToken, tokenHash, expiresAt, expiryHours: hours };
}

export function hasDuplicateActiveAppointment(
  appointments: readonly StaffAppointmentRecord[],
  email: string,
  positionCode: OfficialPositionCode,
  excludeAppointmentId?: string,
): StaffAppointmentRecord | null {
  const normalized = normalizeAppointmentEmail(email);
  return (
    appointments.find(
      (item) =>
        item.id !== excludeAppointmentId &&
        normalizeAppointmentEmail(item.recipientEmail) === normalized &&
        item.proposedPositionCode === positionCode &&
        ACTIVE_APPOINTMENT_STATUSES.includes(item.status),
    ) ?? null
  );
}

export function canGenerateInvitationForAppointment(
  appointment: Pick<StaffAppointmentRecord, "status" | "approvedAt" | "approvedByUserId">,
  allowResend = false,
): { allowed: boolean; reason?: string } {
  if (!appointment.approvedAt || !appointment.approvedByUserId) {
    return {
      allowed: false,
      reason: "Only appointments with verified School Commandant approval may generate onboarding invitations.",
    };
  }
  if (appointment.status === "APPROVED") {
    return { allowed: true };
  }
  if (allowResend && (appointment.status === "INVITATION_SENT" || appointment.status === "EXPIRED")) {
    return { allowed: true };
  }
  return {
    allowed: false,
    reason: `Cannot issue an onboarding invitation while appointment status is ${appointment.status}.`,
  };
}

export interface InvitationValidationInput {
  invitation: {
    id: string;
    email: string;
    expiresAt: Date;
    acceptedAt: Date | null;
    revokedAt: Date | null;
  } | null;
  appointment?: Pick<StaffAppointmentRecord, "status" | "recipientEmail" | "approvedAt" | "approvedByUserId"> | null;
  confirmedEmail?: string | null;
  now?: Date;
}

export function validateInvitationForOnboarding(
  input: InvitationValidationInput,
): { valid: boolean; reason?: string; code?: "INVALID" | "EXPIRED" | "REVOKED" | "CONSUMED" | "UNAPPROVED" | "EMAIL_MISMATCH" } {
  const now = input.now ?? new Date();
  const inv = input.invitation;
  if (!inv) {
    return { valid: false, code: "INVALID", reason: "Invitation link is invalid." };
  }
  if (inv.revokedAt) {
    return { valid: false, code: "REVOKED", reason: "This invitation has been revoked." };
  }
  if (inv.acceptedAt) {
    return { valid: false, code: "CONSUMED", reason: "This invitation has already been used." };
  }
  if (inv.expiresAt <= now) {
    return { valid: false, code: "EXPIRED", reason: "This invitation has expired. Request a re-issued link from School Command." };
  }

  if (input.appointment) {
    if (!input.appointment.approvedAt || !input.appointment.approvedByUserId) {
      return { valid: false, code: "UNAPPROVED", reason: "This appointment has not received School Commandant approval." };
    }
    if (input.appointment.status === "REVOKED" || input.appointment.status === "CANCELLED" || input.appointment.status === "REJECTED") {
      return { valid: false, code: "REVOKED", reason: "This appointment is no longer valid for onboarding." };
    }
    if (normalizeAppointmentEmail(input.appointment.recipientEmail) !== normalizeAppointmentEmail(inv.email)) {
      return { valid: false, code: "EMAIL_MISMATCH", reason: "Invitation email does not match the approved appointment." };
    }
  }

  if (input.confirmedEmail !== undefined && input.confirmedEmail !== null) {
    const confirmed = normalizeAppointmentEmail(input.confirmedEmail);
    const expected = normalizeAppointmentEmail(input.appointment?.recipientEmail ?? inv.email);
    if (!confirmed || confirmed !== expected) {
      return {
        valid: false,
        code: "EMAIL_MISMATCH",
        reason: "The email address entered does not match the approved appointment Gmail address.",
      };
    }
  }

  return { valid: true };
}

export function evaluateExistingAccountLinking(input: {
  appointmentEmail: string;
  existingAccount: { id: string; email: string | null; status: string } | null;
  mode: "CREATE_ACCOUNT" | "LINK_EXISTING";
  existingPasswordVerified: boolean;
  authenticatedUserId?: string | null;
}): { allowed: boolean; reason?: string } {
  const expected = normalizeAppointmentEmail(input.appointmentEmail);

  if (input.mode === "CREATE_ACCOUNT") {
    if (input.existingAccount) {
      return {
        allowed: false,
        reason: "An account already exists for this Gmail address. Switch to Link Existing Account and verify your account password.",
      };
    }
    return { allowed: true };
  }

  // LINK_EXISTING mode
  if (!input.existingAccount) {
    return {
      allowed: false,
      reason: "No existing account was found for this approved Gmail address. Create a new account instead.",
    };
  }
  if (!input.existingAccount.email || normalizeAppointmentEmail(input.existingAccount.email) !== expected) {
    return {
      allowed: false,
      reason: "Account linking is strictly limited to the verified account matching the approved appointment email.",
    };
  }
  if (input.existingAccount.status !== "ACTIVE") {
    return {
      allowed: false,
      reason: "This existing account is not active and cannot be linked automatically.",
    };
  }
  const sessionMatches = Boolean(input.authenticatedUserId && input.authenticatedUserId === input.existingAccount.id);
  if (!input.existingPasswordVerified && !sessionMatches) {
    return {
      allowed: false,
      reason: "Current account password verification is required to securely link your existing account.",
    };
  }
  return { allowed: true };
}

/**
 * Merges newly approved permissions for a (re)appointment while STRICTLY preserving
 * any previously revoked/denied permissions so reappointment never silently restores them.
 */
export function mergePermissionsForReappointment(
  existingOverride: UserPermissionOverride | null | undefined,
  approvedProposedPermissions: readonly string[],
): {
  grantedPermissions: string[];
  deniedPermissions: string[];
  preservedRevocations: string[];
} {
  const deniedSet = new Set(existingOverride?.deniedPermissions ?? []);
  const grantedSet = new Set(existingOverride?.grantedPermissions ?? []);
  const preservedRevocations: string[] = [];

  for (const rawPerm of approvedProposedPermissions) {
    const perm = rawPerm.trim();
    if (!perm) continue;
    if (deniedSet.has(perm)) {
      preservedRevocations.push(perm);
      continue;
    }
    grantedSet.add(perm);
  }

  return {
    grantedPermissions: [...grantedSet].sort(),
    deniedPermissions: [...deniedSet].sort(),
    preservedRevocations: [...new Set(preservedRevocations)].sort(),
  };
}

export function mapLifecycleStatusToDbStatus(
  status: PersonnelLifecycleStatus,
): "ACTIVE" | "INACTIVE" | "SUSPENDED" | "DISCHARGED" {
  switch (status) {
    case "ACTIVE":
      return "ACTIVE";
    case "SUSPENDED":
      return "SUSPENDED";
    case "INACTIVE":
    case "ON_LEAVE":
      return "INACTIVE";
    case "RESIGNED":
    case "RETIRED":
    case "REVOKED":
      return "DISCHARGED";
  }
}

export function isSensitivePersonnelStatusChange(
  previousStatus: PersonnelLifecycleStatus,
  nextStatus: PersonnelLifecycleStatus,
): boolean {
  return previousStatus !== nextStatus && SENSITIVE_PERSONNEL_STATUSES.includes(nextStatus);
}

export function isPersonnelRestrictedStatus(status: string | null | undefined): boolean {
  return status !== "ACTIVE";
}

export function normalizeLegacyAppointmentStatus(raw: string): AppointmentStatus {
  if (raw === "PENDING_COMMANDANT") return "PENDING_APPROVAL";
  if (raw === "WITHDRAWN") return "CANCELLED";
  if ((APPOINTMENT_STATUSES as readonly string[]).includes(raw)) {
    return raw as AppointmentStatus;
  }
  return "PENDING_APPROVAL";
}

export function parseStaffAppointmentRecords(raw: unknown): StaffAppointmentRecord[] {
  if (!Array.isArray(raw)) return [];
  const results: StaffAppointmentRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.id !== "string" || !isOfficialPositionCode(obj.proposedPositionCode as string)) continue;
    const pos = getOfficialPosition(obj.proposedPositionCode as string)!;
    const status = normalizeLegacyAppointmentStatus(typeof obj.status === "string" ? obj.status : "PENDING_APPROVAL");
    const createdAt = typeof obj.createdAt === "string" ? obj.createdAt : new Date().toISOString();
    const updatedAt = typeof obj.updatedAt === "string" ? obj.updatedAt : createdAt;

    results.push({
      id: obj.id,
      recipientEmail: typeof obj.recipientEmail === "string" ? obj.recipientEmail : "",
      recipientFullName:
        typeof obj.recipientFullName === "string"
          ? obj.recipientFullName
          : typeof obj.targetDisplayName === "string"
            ? obj.targetDisplayName
            : "Staff Nominee",
      targetUserId: typeof obj.targetUserId === "string" ? obj.targetUserId : null,
      proposedPositionCode: pos.code,
      proposedOfficeCode:
        obj.proposedOfficeCode === "COMMAND" ||
        obj.proposedOfficeCode === "OPAA" ||
        obj.proposedOfficeCode === "OTAA" ||
        obj.proposedOfficeCode === "ODPA"
          ? obj.proposedOfficeCode
          : pos.officeCode,
      appointmentClassification: (APPOINTMENT_CLASSIFICATIONS as readonly string[]).includes(
        String(obj.appointmentClassification ?? ""),
      )
        ? (obj.appointmentClassification as AppointmentClassification)
        : "INITIAL",
      proposedRoleKey:
        typeof obj.proposedRoleKey === "string" ? obj.proposedRoleKey : POSITION_TO_DEFAULT_ROLE[pos.code],
      proposedPermissions: Array.isArray(obj.proposedPermissions)
        ? obj.proposedPermissions.filter((p): p is string => typeof p === "string")
        : [],
      justification:
        typeof obj.justification === "string"
          ? obj.justification
          : typeof obj.rationale === "string"
            ? obj.rationale
            : "",
      remarks: typeof obj.remarks === "string" ? obj.remarks : null,
      status,
      initiatedByUserId:
        typeof obj.initiatedByUserId === "string"
          ? obj.initiatedByUserId
          : typeof obj.requestedByUserId === "string"
            ? obj.requestedByUserId
            : "",
      initiatedByName:
        typeof obj.initiatedByName === "string"
          ? obj.initiatedByName
          : typeof obj.requestedByName === "string"
            ? obj.requestedByName
            : "School Command",
      initiatedByPosition:
        typeof obj.initiatedByPosition === "string"
          ? obj.initiatedByPosition
          : typeof obj.requestedByPosition === "string"
            ? obj.requestedByPosition
            : "School Command",
      approvedByUserId:
        typeof obj.approvedByUserId === "string"
          ? obj.approvedByUserId
          : status === "APPROVED" && typeof obj.decidedByUserId === "string"
            ? obj.decidedByUserId
            : null,
      approvedByName:
        typeof obj.approvedByName === "string"
          ? obj.approvedByName
          : status === "APPROVED" && typeof obj.decidedByName === "string"
            ? obj.decidedByName
            : null,
      approvedAt:
        typeof obj.approvedAt === "string"
          ? obj.approvedAt
          : status === "APPROVED" && typeof obj.decidedAt === "string"
            ? obj.decidedAt
            : null,
      approvalRemarks:
        typeof obj.approvalRemarks === "string"
          ? obj.approvalRemarks
          : status === "APPROVED" && typeof obj.decisionNotes === "string"
            ? obj.decisionNotes
            : null,
      rejectedByUserId:
        typeof obj.rejectedByUserId === "string"
          ? obj.rejectedByUserId
          : status === "REJECTED" && typeof obj.decidedByUserId === "string"
            ? obj.decidedByUserId
            : null,
      rejectedByName:
        typeof obj.rejectedByName === "string"
          ? obj.rejectedByName
          : status === "REJECTED" && typeof obj.decidedByName === "string"
            ? obj.decidedByName
            : null,
      rejectedAt:
        typeof obj.rejectedAt === "string"
          ? obj.rejectedAt
          : status === "REJECTED" && typeof obj.decidedAt === "string"
            ? obj.decidedAt
            : null,
      rejectionReason:
        typeof obj.rejectionReason === "string"
          ? obj.rejectionReason
          : status === "REJECTED" && typeof obj.decisionNotes === "string"
            ? obj.decisionNotes
            : null,
      revokedByUserId: typeof obj.revokedByUserId === "string" ? obj.revokedByUserId : null,
      revokedByName: typeof obj.revokedByName === "string" ? obj.revokedByName : null,
      revokedAt: typeof obj.revokedAt === "string" ? obj.revokedAt : null,
      revocationReason: typeof obj.revocationReason === "string" ? obj.revocationReason : null,
      cancelledByUserId: typeof obj.cancelledByUserId === "string" ? obj.cancelledByUserId : null,
      cancelledByName: typeof obj.cancelledByName === "string" ? obj.cancelledByName : null,
      cancelledAt: typeof obj.cancelledAt === "string" ? obj.cancelledAt : null,
      cancellationReason: typeof obj.cancellationReason === "string" ? obj.cancellationReason : null,
      invitationId: typeof obj.invitationId === "string" ? obj.invitationId : null,
      invitationSentAt: typeof obj.invitationSentAt === "string" ? obj.invitationSentAt : null,
      invitationExpiresAt: typeof obj.invitationExpiresAt === "string" ? obj.invitationExpiresAt : null,
      invitationAcceptedAt: typeof obj.invitationAcceptedAt === "string" ? obj.invitationAcceptedAt : null,
      emailVerifiedAt: typeof obj.emailVerifiedAt === "string" ? obj.emailVerifiedAt : null,
      accountLinkedAt: typeof obj.accountLinkedAt === "string" ? obj.accountLinkedAt : null,
      activatedAt: typeof obj.activatedAt === "string" ? obj.activatedAt : null,
      previousAppointmentId: typeof obj.previousAppointmentId === "string" ? obj.previousAppointmentId : null,
      deliveryStatus:
        obj.deliveryStatus === "NOT_SENT" ||
        obj.deliveryStatus === "QUEUED" ||
        obj.deliveryStatus === "SENDING" ||
        obj.deliveryStatus === "ACCEPTED_BY_GMAIL" ||
        obj.deliveryStatus === "DEVELOPMENT_PREVIEW" ||
        obj.deliveryStatus === "FAILED"
          ? obj.deliveryStatus
          : "NOT_SENT",
      deliveryAttempts: typeof obj.deliveryAttempts === "number" ? obj.deliveryAttempts : 0,
      lastDeliveryError: typeof obj.lastDeliveryError === "string" ? obj.lastDeliveryError : null,
      lastDeliveryAt: typeof obj.lastDeliveryAt === "string" ? obj.lastDeliveryAt : null,
      createdAt,
      updatedAt,
      history: Array.isArray(obj.history)
        ? (obj.history as AppointmentTimelineEntry[]).filter(
            (entry) => Boolean(entry) && typeof entry.at === "string" && typeof entry.status === "string",
          )
        : [],
    });
  }
  return results;
}

export function parsePersonnelLifecycleMap(raw: unknown): Record<string, PersonnelLifecycleProfile> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const result: Record<string, PersonnelLifecycleProfile> = {};
  for (const [personnelId, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!value || typeof value !== "object") continue;
    const obj = value as Partial<PersonnelLifecycleProfile>;
    const lifecycleStatus = (PERSONNEL_LIFECYCLE_STATUSES as readonly string[]).includes(
      String(obj.lifecycleStatus ?? ""),
    )
      ? (obj.lifecycleStatus as PersonnelLifecycleStatus)
      : "ACTIVE";
    result[personnelId] = {
      personnelId,
      userId: typeof obj.userId === "string" ? obj.userId : "",
      lifecycleStatus,
      activeAppointmentId: typeof obj.activeAppointmentId === "string" ? obj.activeAppointmentId : null,
      appointedAt: typeof obj.appointedAt === "string" ? obj.appointedAt : null,
      approvedAt: typeof obj.approvedAt === "string" ? obj.approvedAt : null,
      activatedAt: typeof obj.activatedAt === "string" ? obj.activatedAt : null,
      updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : new Date().toISOString(),
      statusHistory: Array.isArray(obj.statusHistory) ? obj.statusHistory : [],
    };
  }
  return result;
}
