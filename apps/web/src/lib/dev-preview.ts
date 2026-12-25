import {
  OFFICIAL_POSITION_MAP,
  resolveAuthorizedDashboards,
  resolveEffectivePermissions,
  type AuthorizationSubject,
  type DashboardId,
  type InstitutionalOfficeCode,
  type OfficialPositionCode,
  type OicDelegation,
} from "@pmc-ocs/shared";
import type { Session } from "./session";

export type DevPreviewRole =
  | "commandant"
  | "deputy_oic"
  | "opaa"
  | "instructor"
  | "odpa"
  | "applicant"
  | "cadet"
  | "graduate";

const STORAGE_KEY = "pmc-ocs-dev-preview-role";

interface DevPreviewPreset {
  key: DevPreviewRole;
  label: string;
  subtitle: string;
  target: string;
  displayName: string;
  email: string;
  robloxUsername: string;
  roles: string[];
  rolePermissions: string[];
  positionCode?: OfficialPositionCode;
  officeCode?: InstitutionalOfficeCode;
  isActingOic?: boolean;
  isStaff: boolean;
  isCandidate: boolean;
  isApplicant: boolean;
  isCadet: boolean;
  isGraduate: boolean;
  applicantStage?: string;
  defaultDashboard: DashboardId;
}

const ACTIVE_OIC_SAMPLE: OicDelegation = {
  id: "preview-oic-1",
  delegateUserId: "preview-deputy",
  delegateDisplayName: "COL Elena Reyes (Preview)",
  delegatePositionCode: "DEPUTY_SCHOOL_COMMANDANT",
  designatedByUserId: "preview-commandant",
  designatedByName: "BGEN Carlos Santos (Preview)",
  reason: "Official delegated command authority during Commandant conference",
  startsAt: new Date(Date.now() - 3600_000).toISOString(),
  expiresAt: new Date(Date.now() + 72 * 3600_000).toISOString(),
  revokedAt: null,
};

export const DEV_PREVIEW_ROLES: DevPreviewPreset[] = [
  {
    key: "commandant",
    label: "School Commandant",
    subtitle: "Command · All 3 Offices",
    target: "/staff/command",
    displayName: "BGEN Carlos Santos",
    email: "commandant@ocs.local",
    robloxUsername: "PMC_Commandant",
    roles: ["OCS_SUPERINTENDENT"],
    rolePermissions: ["audit.read", "reports.read", "discipline.command.review", "roles.manage"],
    positionCode: "SCHOOL_COMMANDANT",
    officeCode: "COMMAND",
    isStaff: true,
    isCandidate: false,
    isApplicant: false,
    isCadet: false,
    isGraduate: false,
    defaultDashboard: "command",
  },
  {
    key: "deputy_oic",
    label: "Deputy Commandant (OIC)",
    subtitle: "Delegated OIC Authority",
    target: "/staff/command",
    displayName: "COL Elena Reyes",
    email: "deputy@ocs.local",
    robloxUsername: "PMC_DeputyCmdt",
    roles: ["OCS_SUPERINTENDENT"],
    rolePermissions: ["discipline.command.review", "reports.read"],
    positionCode: "DEPUTY_SCHOOL_COMMANDANT",
    officeCode: "COMMAND",
    isActingOic: true,
    isStaff: true,
    isCandidate: false,
    isApplicant: false,
    isCadet: false,
    isGraduate: false,
    defaultDashboard: "command",
  },
  {
    key: "opaa",
    label: "OPAA Staff Officer",
    subtitle: "Personnel & Admissions",
    target: "/staff/opaa",
    displayName: "MAJ Marco Bautista",
    email: "opaa@ocs.local",
    robloxUsername: "PMC_OPAA_Officer",
    roles: ["ADMISSION_OFFICER", "REGISTRAR"],
    rolePermissions: [
      "applications.read",
      "applications.review",
      "screening.manage",
      "recruitment.manage",
      "registration.manage",
      "cor.manage",
      "personnel.read",
      "cadets.read",
      "logistics.read",
      "announcements.manage",
    ],
    positionCode: "HEAD_ADMIN_OFFICER",
    officeCode: "OPAA",
    isStaff: true,
    isCandidate: false,
    isApplicant: false,
    isCadet: false,
    isGraduate: false,
    defaultDashboard: "opaa",
  },
  {
    key: "instructor",
    label: "OTAA Instructor",
    subtitle: "Training & Academics",
    target: "/staff/otaa",
    displayName: "CPT Sofia Mendoza",
    email: "otaa@ocs.local",
    robloxUsername: "PMC_OTAA_Instructor",
    roles: ["INSTRUCTOR"],
    rolePermissions: [
      "training.manage",
      "assessments.manage",
      "grades.read",
      "grades.manage",
      "attendance.read",
      "attendance.manage",
    ],
    positionCode: "SENIOR_INSTRUCTOR",
    officeCode: "OTAA",
    isStaff: true,
    isCandidate: false,
    isApplicant: false,
    isCadet: false,
    isGraduate: false,
    defaultDashboard: "otaa",
  },
  {
    key: "odpa",
    label: "ODPA Disciplinarian",
    subtitle: "Discipline & Accountability",
    target: "/staff/odpa",
    displayName: "MAJ Rafael Navarro",
    email: "odpa@ocs.local",
    robloxUsername: "PMC_ODPA_Investigator",
    roles: ["DISCIPLINARY_OFFICER"],
    rolePermissions: [
      "discipline.read",
      "discipline.report",
      "discipline.assign",
      "discipline.investigate",
      "discipline.decide",
    ],
    positionCode: "HEAD_DISCIPLINARIAN",
    officeCode: "ODPA",
    isStaff: true,
    isCandidate: false,
    isApplicant: false,
    isCadet: false,
    isGraduate: false,
    defaultDashboard: "odpa",
  },
  {
    key: "applicant",
    label: "Applicant",
    subtitle: "Entrance Exam Stage",
    target: "/applicant",
    displayName: "Miguel Villanueva",
    email: "applicant@ocs.local",
    robloxUsername: "OCS_Applicant01",
    roles: ["OFFICER_CANDIDATE"],
    rolePermissions: [],
    isStaff: false,
    isCandidate: true,
    isApplicant: true,
    isCadet: false,
    isGraduate: false,
    applicantStage: "FOR_EXAMINATION",
    defaultDashboard: "applicant",
  },
  {
    key: "cadet",
    label: "Officer Cadet",
    subtitle: "Active Cadet Portal",
    target: "/cadet",
    displayName: "CDT Gabriel Cruz",
    email: "cadet@ocs.local",
    robloxUsername: "OCS_Cadet_Cruz",
    roles: ["OFFICER_CANDIDATE"],
    rolePermissions: [],
    isStaff: false,
    isCandidate: true,
    isApplicant: false,
    isCadet: true,
    isGraduate: false,
    defaultDashboard: "cadet",
  },
  {
    key: "graduate",
    label: "Graduate / Alumni",
    subtitle: "Verified Graduation",
    target: "/graduate",
    displayName: "2LT Andrea Lim",
    email: "alumni@ocs.local",
    robloxUsername: "PMC_2LT_Lim",
    roles: ["OFFICER_CANDIDATE"],
    rolePermissions: [],
    isStaff: false,
    isCandidate: true,
    isApplicant: false,
    isCadet: false,
    isGraduate: true,
    defaultDashboard: "graduate",
  },
];

export const isDevPreviewEnabled = (): boolean =>
  process.env.NODE_ENV === "development";

export function readDevPreviewRole(): DevPreviewRole | null {
  if (!isDevPreviewEnabled() || typeof window === "undefined") return null;
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    if (value === "admin") return "commandant";
    if (value === "candidate") return "cadet";
    return DEV_PREVIEW_ROLES.some((entry) => entry.key === value)
      ? (value as DevPreviewRole)
      : null;
  } catch {
    return null;
  }
}

export function setDevPreviewRole(role: DevPreviewRole): string {
  const match = DEV_PREVIEW_ROLES.find((entry) => entry.key === role) ?? DEV_PREVIEW_ROLES[0]!;
  if (isDevPreviewEnabled() && typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, match.key);
    } catch {
      /* localStorage unavailable */
    }
  }
  return match.target;
}

export function clearDevPreviewRole(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* localStorage unavailable */
  }
}

export function readDevPreviewSession(): Session | null {
  const role = readDevPreviewRole();
  if (!role) return null;
  const preset = DEV_PREVIEW_ROLES.find((entry) => entry.key === role);
  if (!preset) return null;

  const userId = preset.isActingOic ? "preview-deputy" : `preview-${preset.key}`;
  const oicDelegation = preset.isActingOic ? ACTIVE_OIC_SAMPLE : null;
  const officialPos = preset.positionCode ? OFFICIAL_POSITION_MAP[preset.positionCode] : null;

  const subject: AuthorizationSubject = {
    userId,
    status: "ACTIVE",
    roles: preset.roles,
    rolePermissions: preset.rolePermissions,
    positionCode: preset.positionCode ?? null,
    officeCode: preset.officeCode ?? null,
    oicDelegation,
    isCadet: preset.isCadet,
    isApplicant: preset.isApplicant,
    isGraduate: preset.isGraduate,
    applicantStage: preset.applicantStage ?? null,
  };

  const permissions = resolveEffectivePermissions(subject);
  const dashboards = resolveAuthorizedDashboards(subject);

  return {
    state: "signed-in",
    userId,
    displayName: preset.displayName,
    email: preset.email,
    robloxUsername: preset.robloxUsername,
    roles: preset.roles,
    isStaff: preset.isStaff,
    isCandidate: preset.isCandidate,
    isApplicant: preset.isApplicant,
    isCadet: preset.isCadet,
    isGraduate: preset.isGraduate,
    permissions,
    deniedPermissions: [],
    position: officialPos
      ? {
          code: officialPos.code,
          officialTitle: officialPos.officialTitle,
          officeTitle: officialPos.officeTitle,
          officeCode: officialPos.officeCode,
          tier: officialPos.tier,
        }
      : null,
    officeCode: preset.officeCode ?? null,
    oicDelegation,
    isActingOic: Boolean(preset.isActingOic),
    applicantStage: preset.applicantStage ?? null,
    dashboards,
    defaultDashboard: preset.defaultDashboard,
    unreadNotifications: 0,
  };
}
