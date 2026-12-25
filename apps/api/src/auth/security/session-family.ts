export const INVALID_CREDENTIALS_MESSAGE = "Invalid credentials.";
export const REFRESH_INVALID_MESSAGE = "Refresh token is invalid or expired.";

// Valid Argon2id PHC hash used to equalize password verification timing for missing/inactive accounts.
export const DUMMY_PASSWORD_HASH =
  "$argon2id$v=19$m=65536,t=3,p=4$c2FsdHlzYWx0eXNhbHR5cw$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

export interface RefreshSessionSnapshot {
  id: string;
  revokedAt: Date | null;
  replacedBy: string | null;
  expiresAt: Date;
  userStatus: string;
}

export type RefreshEvaluation = "VALID" | "REPLAY_DETECTED" | "INVALID";

export function evaluateRefreshSession(
  session: RefreshSessionSnapshot | null,
  now: Date = new Date(),
): RefreshEvaluation {
  if (!session) return "INVALID";
  if (session.replacedBy) return "REPLAY_DETECTED";
  if (session.revokedAt || session.expiresAt <= now || session.userStatus !== "ACTIVE") {
    return "INVALID";
  }
  return "VALID";
}

/**
 * Walks a session's `replacedBy` rotation lineage from a replayed session ID
 * to collect the entire compromised session family while protecting against cycles
 * and leaving unrelated sessions on other devices untouched.
 */
export async function collectSessionFamilyIds(
  startSessionId: string,
  lookupReplacedBy: (sessionId: string) => Promise<string | null | undefined>,
  maxHops = 200,
): Promise<string[]> {
  const family: string[] = [];
  const visited = new Set<string>();
  let currentId: string | null | undefined = startSessionId;

  while (currentId && !visited.has(currentId) && family.length < maxHops) {
    visited.add(currentId);
    family.push(currentId);
    currentId = await lookupReplacedBy(currentId);
  }

  return family;
}
