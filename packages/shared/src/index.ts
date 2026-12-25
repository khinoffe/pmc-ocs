/**
 * Shared contracts and validation schemas for the PMC OCS platform.
 * Add cross-application contracts here; keep business authorization in the API.
 */

export const PLATFORM_NAME = "PMC | Officer Candidate School Management System" as const;

export const APPLICATION_STATUSES = [
  "DRAFT",
  "SUBMITTED",
  "UNDER_REVIEW",
  "FOR_CORRECTION",
  "FOR_EXAMINATION",
  "EXAMINATION_COMPLETED",
  "PASSED",
  "FAILED",
  "FINAL_APPLICATION",
  "FOR_INTERVIEW",
  "FOR_SELECTION_BOARD",
  "ACCEPTED",
  "REJECTED",
  "WAITLISTED",
] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const OFFICE_CODES = ["OPAA", "OTAA", "ODPA"] as const;
export type OfficeCode = (typeof OFFICE_CODES)[number];

export const OFFICE_NAMES: Record<OfficeCode, string> = {
  OPAA: "Office of Personnel and Administrative Affairs",
  OTAA: "Office of Training and Academic Affairs",
  ODPA: "Office of Discipline and Personnel Accountability",
};

export const ATTENDANCE_STATUSES = ["PRESENT", "ABSENT", "LATE", "EXCUSED"] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export type StaffInvitationDelivery = "EMAIL_SENT" | "ACCEPTED_BY_GMAIL" | "DEVELOPMENT_PREVIEW" | "FAILED";

export * from "./institutional";
export * from "./staff-lifecycle";
export * from "./admissions";
import type {
  DashboardId,
  InstitutionalOfficeCode,
  InstitutionalPositionSummary,
  OicDelegation,
} from "./institutional";

export interface RoleSummary {
  key: string;
  name: string;
}

export interface AuthUserProfile {
  id: string;
  displayName: string;
  email: string;
  robloxUserId?: string | null;
  robloxUsername?: string | null;
  status?: string;
  roles: RoleSummary[];
  permissions?: string[];
  deniedPermissions?: string[];
  position?: InstitutionalPositionSummary | null;
  officeCode?: InstitutionalOfficeCode | null;
  oicDelegation?: OicDelegation | null;
  isActingOic?: boolean;
  isCadet?: boolean;
  isApplicant?: boolean;
  isGraduate?: boolean;
  applicantStage?: ApplicationStatus | string | null;
  dashboards?: DashboardId[];
  defaultDashboard?: DashboardId | null;
  unreadNotifications?: number;
}

export interface LoginUserSummary {
  id: string;
  displayName: string;
  email: string;
  robloxUserId?: string | null;
  robloxUsername?: string | null;
  roles: string[];
  defaultDashboard?: DashboardId | null;
  dashboards?: DashboardId[];
}

export interface LoginResponse {
  tokenType: string;
  expiresIn: number;
  user: LoginUserSummary;
}

export interface RefreshResponse {
  success: boolean;
  tokenType?: string;
  expiresIn?: number;
  message?: string;
}

export interface ApiErrorPayload {
  statusCode?: number;
  message?: string | string[];
  error?: string;
  retryAfterSeconds?: number;
}

export interface PublicRecruitmentCycle {
  slug: string;
  title: string;
  description?: string | null;
  opensAt?: string | null;
  closesAt?: string | null;
}

export interface PublicAnnouncement {
  id?: string;
  slug: string;
  title: string;
  excerpt?: string | null;
  summary?: string | null;
  content: string;
  publishedAt: string | null;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  href: string | null;
  readAt: string | null;
  createdAt: string;
}
