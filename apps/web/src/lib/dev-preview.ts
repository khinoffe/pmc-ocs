import type { Session } from "./session";

export type DevPreviewRole = "admin" | "instructor" | "opaa" | "candidate";

const STORAGE_KEY = "pmc-ocs-dev-preview-role";

export const DEV_PREVIEW_ROLES: {
  key: DevPreviewRole;
  label: string;
  target: "/staff" | "/candidate";
  isStaff: boolean;
  isCandidate: boolean;
  isGraduate: boolean;
  permissions: string[];
}[] = [
  {
    key: "admin",
    label: "Admin (all offices)",
    target: "/staff",
    isStaff: true,
    isCandidate: false,
    isGraduate: false,
    permissions: [
      "personnel.read",
      "personnel.manage",
      "announcements.manage",
      "recruitment.manage",
      "applications.read",
      "applications.review",
      "screening.manage",
      "registration.manage",
      "cor.manage",
      "logistics.read",
      "cadets.read",
      "settings.manage",
      "training.manage",
      "grades.manage",
      "grades.read",
      "attendance.read",
      "attendance.manage",
      "discipline.read",
      "discipline.assign",
      "discipline.investigate",
      "discipline.command.review",
    ],
  },
  {
    key: "instructor",
    label: "Instructor (OTAA)",
    target: "/staff",
    isStaff: true,
    isCandidate: false,
    isGraduate: false,
    permissions: [
      "training.manage",
      "grades.manage",
      "grades.read",
      "attendance.read",
      "attendance.manage",
    ],
  },
  {
    key: "opaa",
    label: "Staff (OPAA)",
    target: "/staff",
    isStaff: true,
    isCandidate: false,
    isGraduate: false,
    permissions: [
      "personnel.read",
      "announcements.manage",
      "recruitment.manage",
      "applications.read",
      "applications.review",
      "screening.manage",
      "registration.manage",
      "cor.manage",
      "logistics.read",
      "cadets.read",
    ],
  },
  {
    key: "candidate",
    label: "Candidate / Cadet",
    target: "/candidate",
    isStaff: false,
    isCandidate: true,
    isGraduate: true,
    permissions: [],
  },
];

export const isDevPreviewEnabled = (): boolean =>
  process.env.NODE_ENV === "development";

export function readDevPreviewRole(): DevPreviewRole | null {
  if (!isDevPreviewEnabled() || typeof window === "undefined") return null;
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return DEV_PREVIEW_ROLES.some((entry) => entry.key === value)
      ? (value as DevPreviewRole)
      : null;
  } catch {
    return null;
  }
}

export function setDevPreviewRole(role: DevPreviewRole): "/staff" | "/candidate" {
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
  return {
    state: "signed-in",
    isStaff: preset.isStaff,
    isCandidate: preset.isCandidate,
    isGraduate: preset.isGraduate,
    permissions: preset.permissions,
  };
}
