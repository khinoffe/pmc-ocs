import { readDevPreviewSession } from "./dev-preview";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
const NON_STAFF_ROLES = ["OFFICER_CANDIDATE", "APPLICANT", "CADET"];

export type Session =
  | { state: "signed-in"; isStaff: boolean; isCandidate: boolean; isGraduate: boolean; permissions: string[] }
  | { state: "signed-out" }
  | { state: "unreachable" };

export async function refreshSession(): Promise<void> {
  await fetch(`${API}/auth/refresh`, { method: "POST", credentials: "include" }).catch(() => undefined);
}

// Asks the server who is signed in, renewing an expired access cookie once.
export async function loadSession(): Promise<Session> {
  if (process.env.NODE_ENV === "development") {
    const preview = readDevPreviewSession();
    if (preview) return preview;
  }
  try {
    let response = await fetch(`${API}/auth/me`, { credentials: "include", cache: "no-store" });
    if (response.status === 401) {
      await refreshSession();
      response = await fetch(`${API}/auth/me`, { credentials: "include", cache: "no-store" });
    }
    if (response.status === 401) return { state: "signed-out" };
    if (!response.ok) return { state: "unreachable" };
    const user = (await response.json()) as { roles?: { key: string }[]; isGraduate?: boolean; permissions?: string[] };
    const roles = user.roles ?? [];
    return {
      state: "signed-in",
      isStaff: roles.some((role) => !NON_STAFF_ROLES.includes(role.key)),
      isCandidate: roles.some((role) => NON_STAFF_ROLES.includes(role.key)),
      isGraduate: user.isGraduate === true,
      permissions: user.permissions ?? [],
    };
  } catch {
    return { state: "unreachable" };
  }
}
