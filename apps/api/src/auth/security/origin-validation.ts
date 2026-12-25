import { ACCESS_COOKIE, REFRESH_COOKIE, hasHttpsOrigin, readCookie } from "./cookies";

export type OriginEnv = Record<string, string | undefined>;

export interface OriginCheckRequest {
  method?: string | undefined;
  headers: Record<string, string | string[] | undefined>;
}

export type OriginCheckResult =
  | { allowed: true }
  | { allowed: false; reason: string };

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function firstHeader(value: string | string[] | undefined): string | undefined {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0];
  return undefined;
}

export function normalizeOrigin(value: string | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.toLowerCase() === "null") return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.origin.toLowerCase();
  } catch {
    return null;
  }
}

export function parseAllowedOrigins(webOriginEnv: string | undefined): string[] {
  const raw = (webOriginEnv ?? "http://localhost:3000")
    .split(",")
    .map((entry) => normalizeOrigin(entry))
    .filter((entry): entry is string => entry !== null);
  return raw.length > 0 ? [...new Set(raw)] : ["http://localhost:3000"];
}

export function buildCorsOriginOption(webOriginEnv: string | undefined): string | string[] {
  const origins = parseAllowedOrigins(webOriginEnv);
  if (origins.length === 1 && origins[0]) {
    return origins[0];
  }
  return origins;
}

export function hasSessionCookie(cookieHeader: string | undefined): boolean {
  return (
    readCookie(cookieHeader, ACCESS_COOKIE) !== undefined ||
    readCookie(cookieHeader, REFRESH_COOKIE) !== undefined
  );
}

export function evaluateOriginRequest(
  req: OriginCheckRequest,
  env: OriginEnv = process.env,
): OriginCheckResult {
  const method = (req.method ?? "GET").toUpperCase();
  if (SAFE_METHODS.has(method)) {
    return { allowed: true };
  }

  const cookieHeader = firstHeader(req.headers.cookie);
  const authHeader = firstHeader(req.headers.authorization);
  const cookieAuthenticated = hasSessionCookie(cookieHeader);

  // Pure Bearer-token API requests without browser session cookies are not exposed to cookie CSRF.
  if (authHeader?.startsWith("Bearer ") && !cookieAuthenticated) {
    return { allowed: true };
  }

  const allowedOrigins = new Set(parseAllowedOrigins(env.WEB_ORIGIN));
  const originHeader = firstHeader(req.headers.origin);
  if (originHeader !== undefined && originHeader.trim().length > 0) {
    const normalized = normalizeOrigin(originHeader);
    if (!normalized || !allowedOrigins.has(normalized)) {
      return { allowed: false, reason: "Cross-origin request rejected." };
    }
    return { allowed: true };
  }

  const refererHeader = firstHeader(req.headers.referer);
  if (refererHeader !== undefined && refererHeader.trim().length > 0) {
    const normalized = normalizeOrigin(refererHeader);
    if (!normalized || !allowedOrigins.has(normalized)) {
      return { allowed: false, reason: "Invalid request referer." };
    }
    return { allowed: true };
  }

  const secFetchSite = firstHeader(req.headers["sec-fetch-site"])?.trim().toLowerCase();
  if (secFetchSite === "cross-site") {
    return { allowed: false, reason: "Cross-site request rejected." };
  }

  if (!cookieAuthenticated) {
    return { allowed: true };
  }

  const production =
    env.NODE_ENV === "production" || env.RENDER === "true" || hasHttpsOrigin(env.WEB_ORIGIN);
  if (production) {
    return {
      allowed: false,
      reason: "Origin or Referer header is required for authenticated requests.",
    };
  }

  // In non-production, still reject browser requests (Sec-Fetch-Mode present) that lack Origin/Referer,
  // while permitting headless Node integration tests that attach session cookies directly.
  const secFetchMode = firstHeader(req.headers["sec-fetch-mode"]);
  if (secFetchMode !== undefined && secFetchMode.trim().length > 0) {
    return {
      allowed: false,
      reason: "Origin or Referer header is required for browser requests.",
    };
  }

  return { allowed: true };
}

export interface ExpressLikeResponse {
  status(code: number): { json(body: unknown): unknown };
}

export function createOriginValidationMiddleware(env: OriginEnv = process.env) {
  return (req: OriginCheckRequest, res: ExpressLikeResponse, next: () => void) => {
    const result = evaluateOriginRequest(req, env);
    if (!result.allowed) {
      res.status(403).json({
        statusCode: 403,
        message: result.reason,
        error: "Forbidden",
      });
      return;
    }
    next();
  };
}
