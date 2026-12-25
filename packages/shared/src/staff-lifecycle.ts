/**
 * Stage 5 — Staff Appointment, Invitation, Onboarding, and Personnel Lifecycle Contracts
 * Shared across @pmc-ocs/web and parity-tested against @pmc-ocs/api.
 *
 * Strictly preserves:
 *  - Exact 22 official organizational positions (from ./institutional)
 *  - Direct staff appointment workflow (never cadet admission/exam/enrollment)
 *  - Clean separation of Account Identity, System Role, Official Position,
 *    Office Assignment, Individual Permissions, and Personnel Status
 */

import {
  OFFICIAL_POSITION_MAP,
  getOfficialPosition,
  isOfficialPositionCode,
  type InstitutionalOfficeCode,
  type OfficialPositionCode,
} from "./institutional";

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

export interface StaffInvitationValidationPreview {
  valid: true;
  invitationId: string;
  appointmentId: string | null;
  recipientFullName: string | null;
  maskedEmail: string;
  officialPositionCode: OfficialPositionCode | null;
  officialPositionTitle: string | null;
  officeCode: InstitutionalOfficeCode | null;
  officeName: string | null;
  roleKey: string;
  roleName: string;
  appointmentClassification: AppointmentClassification | null;
  expiresAt: string;
  existingAccountDetected: boolean;
  existingAccountActive: boolean;
  requiresExistingAccountPassword: boolean;
  approvedByName: string | null;
  approvedAt: string | null;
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

export const APPOINTMENT_STATUS_LABELS: Readonly<Record<AppointmentStatus, string>> = {
  DRAFT: "Draft",
  PENDING_APPROVAL: "Pending Approval",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  INVITATION_SENT: "Invitation Sent",
  INVITATION_ACCEPTED: "Invitation Accepted",
  EMAIL_VERIFIED: "Email Verified",
  ACCOUNT_LINKED: "Account Linked",
  ACTIVE: "Active",
  EXPIRED: "Expired",
  REVOKED: "Revoked",
  CANCELLED: "Cancelled",
};

export const PERSONNEL_LIFECYCLE_LABELS: Readonly<Record<PersonnelLifecycleStatus, string>> = {
  ACTIVE: "Active",
  INACTIVE: "Inactive",
  SUSPENDED: "Suspended",
  ON_LEAVE: "On Leave",
  RESIGNED: "Resigned",
  RETIRED: "Retired",
  REVOKED: "Revoked",
};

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

export function getOfficialPositionTitle(code: string | null | undefined): string {
  return getOfficialPosition(code)?.officialTitle ?? code ?? "Unassigned";
}
