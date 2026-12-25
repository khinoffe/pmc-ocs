export const ACCESS_COOKIE = "ocs_access";
export const REFRESH_COOKIE = "ocs_refresh";
export const ACCESS_COOKIE_PATH = "/api/v1";
export const REFRESH_COOKIE_PATH = "/api/v1/auth";
export const ACCESS_TTL_MS = 15 * 60 * 1000;
export const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export type CookieSameSite = "lax" | "strict" | "none";

export interface SessionCookieOptions {
  httpOnly: true;
  secure: boolean;
  sameSite: CookieSameSite;
  path: string;
  maxAge: number;
}

export interface ClearCookieOptions {
  httpOnly: true;
  secure: boolean;
  sameSite: CookieSameSite;
  path: string;
}

export type CookieEnv = Record<string, string | undefined>;

export function readCookie(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    const key = part.slice(0, separator).trim();
    if (key !== name) continue;
    const value = part.slice(separator + 1).trim();
    try {
      return decodeURIComponent(value);
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export function hasHttpsOrigin(webOrigin: string | undefined): boolean {
  if (!webOrigin) return false;
  return webOrigin
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .some((entry) => entry.startsWith("https://"));
}

export function resolveCookieSameSite(env: CookieEnv = process.env): CookieSameSite {
  const configured = env.COOKIE_SAME_SITE?.trim().toLowerCase();
  if (configured === "strict" || configured === "none" || configured === "lax") {
    return configured;
  }
  return "lax";
}

export function shouldUseSecureCookies(env: CookieEnv = process.env): boolean {
  const sameSite = resolveCookieSameSite(env);
  if (sameSite === "none") return true;

  const explicit = env.COOKIE_SECURE?.trim().toLowerCase();
  if (explicit === "true") return true;
  if (explicit === "false") return false;

  return env.NODE_ENV === "production" || env.RENDER === "true" || hasHttpsOrigin(env.WEB_ORIGIN);
}

export function buildSessionCookieOptions(
  path: string,
  maxAge: number,
  env: CookieEnv = process.env,
): SessionCookieOptions {
  return {
    httpOnly: true,
    secure: shouldUseSecureCookies(env),
    sameSite: resolveCookieSameSite(env),
    path,
    maxAge,
  };
}

export function buildClearCookieOptions(
  path: string,
  env: CookieEnv = process.env,
): ClearCookieOptions {
  return {
    httpOnly: true,
    secure: shouldUseSecureCookies(env),
    sameSite: resolveCookieSameSite(env),
    path,
  };
}
