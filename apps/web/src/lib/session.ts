import {
  DASHBOARD_REGISTRY,
  resolveAuthorizedDashboards,
  resolveDefaultDashboard,
  type AuthUserProfile,
  type DashboardId,
  type InstitutionalOfficeCode,
  type InstitutionalPositionSummary,
  type OicDelegation,
} from "@pmc-ocs/shared";
import { apiFetch, refreshAuthSession } from "./api";
import { readDevPreviewSession } from "./dev-preview";

const NON_STAFF_ROLES = ["OFFICER_CANDIDATE", "APPLICANT", "CADET"];

export interface SignedInSession {
  state: "signed-in";
  userId: string;
  displayName: string;
  email: string;
  robloxUsername: string | null;
  roles: string[];
  isStaff: boolean;
  isCandidate: boolean;
  isApplicant: boolean;
  isCadet: boolean;
  isGraduate: boolean;
  permissions: string[];
  deniedPermissions: string[];
  position: InstitutionalPositionSummary | null;
  officeCode: InstitutionalOfficeCode | null;
  oicDelegation: OicDelegation | null;
  isActingOic: boolean;
  applicantStage: string | null;
  dashboards: DashboardId[];
  defaultDashboard: DashboardId | null;
  unreadNotifications: number;
}

export type Session =
  | SignedInSession
  | { state: "signed-out" }
  | { state: "unreachable" };

export async function refreshSession(): Promise<boolean> {
  return refreshAuthSession();
}

export function resolveHomeRoute(session: SignedInSession): string {
  if (session.defaultDashboard && DASHBOARD_REGISTRY[session.defaultDashboard]) {
    return DASHBOARD_REGISTRY[session.defaultDashboard].route;
  }
  return session.isStaff ? "/staff" : "/candidate";
}

// Asks the server who is signed in, renewing an expired access cookie once via the centralized API client.
export async function loadSession(): Promise<Session> {
  if (process.env.NODE_ENV === "development") {
    const preview = readDevPreviewSession();
    if (preview) return preview;
  }
  try {
    const response = await apiFetch("/auth/me", { cache: "no-store" });
    if (response.status === 401) return { state: "signed-out" };
    if (!response.ok) return { state: "unreachable" };
    const user = (await response.json()) as Partial<AuthUserProfile>;
    const roles = (user.roles ?? []).map((role) => role.key);
    const permissions = user.permissions ?? [];
    const deniedPermissions = user.deniedPermissions ?? [];
    const isStaff = roles.some((key) => !NON_STAFF_ROLES.includes(key)) || Boolean(user.position);
    const isGraduate = user.isGraduate === true;
    const isCadet = user.isCadet === true;
    const isApplicant = user.isApplicant === true || (roles.some((key) => NON_STAFF_ROLES.includes(key)) && !isCadet && !isGraduate);
    const isCandidate = roles.some((key) => NON_STAFF_ROLES.includes(key)) || isApplicant || isCadet || isGraduate;

    const subject = {
      userId: user.id ?? "",
      status: user.status ?? "ACTIVE",
      roles,
      rolePermissions: permissions,
      positionCode: user.position?.code ?? null,
      officeCode: user.officeCode ?? null,
      oicDelegation: user.oicDelegation ?? null,
      isCadet,
      isApplicant,
      isGraduate,
      applicantStage: user.applicantStage ?? null,
    };

    const dashboards = user.dashboards && user.dashboards.length > 0
      ? user.dashboards
      : resolveAuthorizedDashboards(subject);
    const defaultDashboard = user.defaultDashboard ?? resolveDefaultDashboard(subject);

    return {
      state: "signed-in",
      userId: user.id ?? "",
      displayName: user.displayName ?? "OCS Member",
      email: user.email ?? "",
      robloxUsername: user.robloxUsername ?? null,
      roles,
      isStaff,
      isCandidate,
      isApplicant,
      isCadet,
      isGraduate,
      permissions,
      deniedPermissions,
      position: user.position ?? null,
      officeCode: user.officeCode ?? null,
      oicDelegation: user.oicDelegation ?? null,
      isActingOic: user.isActingOic === true,
      applicantStage: user.applicantStage ?? null,
      dashboards,
      defaultDashboard,
      unreadNotifications: typeof user.unreadNotifications === "number" ? user.unreadNotifications : 0,
    };
  } catch {
    return { state: "unreachable" };
  }
}
