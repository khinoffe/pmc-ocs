// Which office owns each staff page, and the permission the API requires for its data.
export type OfficeCode = "OPAA" | "OTAA" | "ODPA";

export const OFFICES: Record<OfficeCode, string> = {
  OPAA: "Office of Personnel and Administrative Affairs",
  OTAA: "Office of Training and Academic Affairs",
  ODPA: "Office of Discipline and Personnel Accountability",
};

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
const HANDOFF_PERMISSIONS = ["applications.review", "registration.manage", "personnel.manage", "recruitment.manage", "cor.manage", "training.manage", "grades.manage", "attendance.manage", "discipline.assign", "discipline.investigate", "discipline.command.review"];

export function canOpen(path: string, permissions: readonly string[]): boolean {
  const normalized = path.replace(/\/$/, "");
  if (normalized === "/staff/handoffs") return HANDOFF_PERMISSIONS.some((key) => permissions.includes(key));
  if (normalized === "/staff/command") return permissions.includes("discipline.command.review");
  // /staff/search is intentionally open to all staff accounts; the API filters each result section by permission.
  if (normalized === "/staff/search") return true;
  const rule = PAGE_ACCESS[normalized];
  return !rule || permissions.includes(rule.permission);
}

export function officesFor(permissions: readonly string[]): OfficeCode[] {
  return (Object.keys(OFFICES) as OfficeCode[]).filter((code) =>
    Object.values(PAGE_ACCESS).some((rule) => rule.office === code && permissions.includes(rule.permission)));
}
