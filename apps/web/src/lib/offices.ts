// Which office owns each staff page, and the permission the API requires for its data.
import { OFFICE_NAMES, type DashboardId, type OfficeCode } from "@pmc-ocs/shared";

export type { OfficeCode };
export const OFFICES: Record<OfficeCode, string> = OFFICE_NAMES;

export const PAGE_ACCESS: Record<string, { office: OfficeCode; permission: string }> = {
  "/staff/departments": { office: "OPAA", permission: "personnel.read" },
  "/staff/personnel": { office: "OPAA", permission: "personnel.read" },
  "/staff/announcements": { office: "OPAA", permission: "announcements.manage" },
  "/staff/recruitment": { office: "OPAA", permission: "recruitment.manage" },
  "/staff/applications": { office: "OPAA", permission: "applications.read" },
  "/staff/screening": { office: "OPAA", permission: "screening.manage" },
  "/staff/degree-applications": { office: "OPAA", permission: "registration.manage" },
  "/staff/cor": { office: "OPAA", permission: "cor.manage" },
  "/staff/logistics": { office: "OPAA", permission: "logistics.read" },
  "/staff/cadets": { office: "OPAA", permission: "cadets.read" },
  "/staff/graduation": { office: "OPAA", permission: "cadets.read" },
  "/staff/alumni": { office: "OPAA", permission: "cadets.read" },
  "/staff/email": { office: "OPAA", permission: "settings.manage" },
  "/staff/academics": { office: "OTAA", permission: "training.manage" },
  "/staff/grading": { office: "OTAA", permission: "grades.manage" },
  "/staff/degree-transcripts": { office: "OTAA", permission: "grades.read" },
  "/staff/attendance": { office: "OTAA", permission: "attendance.read" },
  "/staff/discipline": { office: "ODPA", permission: "discipline.read" },
};

// The handoff screen is shared by every office; the API decides what each one sees.
const HANDOFF_PERMISSIONS = [
  "applications.review",
  "registration.manage",
  "personnel.manage",
  "recruitment.manage",
  "cor.manage",
  "training.manage",
  "grades.manage",
  "attendance.manage",
  "discipline.assign",
  "discipline.investigate",
  "discipline.command.review",
];

const OFFICE_DASHBOARD_ROUTES: Record<string, DashboardId> = {
  "/staff/command": "command",
  "/staff/opaa": "opaa",
  "/staff/otaa": "otaa",
  "/staff/odpa": "odpa",
  "/applicant": "applicant",
  "/cadet": "cadet",
  "/graduate": "graduate",
};

export function dashboardForPath(path: string): DashboardId | null {
  const clean = path.split("#")[0]?.split("?")[0]?.replace(/\/$/, "") ?? "";
  return OFFICE_DASHBOARD_ROUTES[clean] ?? null;
}

export function canOpen(
  path: string,
  permissions: readonly string[],
  authorizedDashboards?: readonly DashboardId[],
): boolean {
  const clean = path.split("#")[0]?.split("?")[0]?.replace(/\/$/, "") ?? "";

  const dashboardId = OFFICE_DASHBOARD_ROUTES[clean];
  if (dashboardId) {
    if (authorizedDashboards && authorizedDashboards.length > 0) {
      return authorizedDashboards.includes(dashboardId);
    }
    if (dashboardId === "command") return permissions.includes("discipline.command.review");
    if (dashboardId === "opaa") return officesFor(permissions).includes("OPAA");
    if (dashboardId === "otaa") return officesFor(permissions).includes("OTAA");
    if (dashboardId === "odpa") return officesFor(permissions).includes("ODPA");
    return true;
  }

  if (clean === "/staff/handoffs") {
    return HANDOFF_PERMISSIONS.some((key) => permissions.includes(key));
  }
  const rule = PAGE_ACCESS[clean];
  return !rule || permissions.includes(rule.permission);
}

export function officesFor(permissions: readonly string[]): OfficeCode[] {
  return (Object.keys(OFFICES) as OfficeCode[]).filter((code) =>
    Object.values(PAGE_ACCESS).some((rule) => rule.office === code && permissions.includes(rule.permission)),
  );
}
