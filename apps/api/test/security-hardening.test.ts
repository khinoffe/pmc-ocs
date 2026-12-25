import test from "node:test";
import assert from "node:assert/strict";
import {
  ACCESS_COOKIE_PATH,
  ACCESS_TTL_MS,
  REFRESH_COOKIE_PATH,
  REFRESH_TTL_MS,
  buildClearCookieOptions,
  buildSessionCookieOptions,
  resolveCookieSameSite,
  shouldUseSecureCookies,
} from "../src/auth/security/cookies";
import { createHelmetMiddleware } from "../src/auth/security/helmet-config";
import { LoginAttemptGuard } from "../src/auth/security/login-guard";
import {
  buildCorsOriginOption,
  createOriginValidationMiddleware,
  evaluateOriginRequest,
  normalizeOrigin,
  parseAllowedOrigins,
} from "../src/auth/security/origin-validation";
import { extractClientIp, normalizeIp, resolveTrustProxy } from "../src/auth/security/proxy";
import {
  DUMMY_PASSWORD_HASH,
  INVALID_CREDENTIALS_MESSAGE,
  collectSessionFamilyIds,
  evaluateRefreshSession,
} from "../src/auth/security/session-family";

function runHelmet(env: Record<string, string | undefined>): Map<string, string> {
  const middleware = createHelmetMiddleware(env);
  const headers = new Map<string, string>([["x-powered-by", "Express"]]);
  const req = {} as Parameters<typeof middleware>[0];
  const res = {
    setHeader(name: string, value: string | string[]) {
      headers.set(name.toLowerCase(), Array.isArray(value) ? value.join(", ") : String(value));
    },
    getHeader(name: string) {
      return headers.get(name.toLowerCase());
    },
    removeHeader(name: string) {
      headers.delete(name.toLowerCase());
    },
  } as unknown as Parameters<typeof middleware>[1];

  let nextCalled = false;
  middleware(req, res, (err?: unknown) => {
    assert.equal(err, undefined);
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
  return headers;
}

// --- A. Helmet Security Headers ---

test("Helmet applies hardened API headers and HSTS in production/Render", () => {
  const headers = runHelmet({
    NODE_ENV: "production",
    WEB_ORIGIN: "https://pmc-ocs.onrender.com",
  });

  assert.equal(headers.get("x-content-type-options"), "nosniff");
  assert.equal(headers.get("x-frame-options"), "DENY");
  assert.equal(headers.get("cross-origin-resource-policy"), "same-site");
  assert.equal(headers.get("referrer-policy"), "no-referrer");
  assert.equal(headers.get("x-powered-by"), undefined);
  assert.match(headers.get("content-security-policy") ?? "", /default-src 'none'/);
  assert.match(headers.get("content-security-policy") ?? "", /frame-ancestors 'none'/);
  assert.match(headers.get("strict-transport-security") ?? "", /max-age=31536000/);
  assert.match(headers.get("strict-transport-security") ?? "", /includeSubDomains/);
});

test("Helmet disables HSTS in local HTTP development while keeping core headers", () => {
  const headers = runHelmet({
    NODE_ENV: "development",
    WEB_ORIGIN: "http://localhost:3000",
  });

  assert.equal(headers.get("x-content-type-options"), "nosniff");
  assert.equal(headers.get("x-frame-options"), "DENY");
  assert.equal(headers.get("strict-transport-security"), undefined);
});

// --- B. Render Trust Proxy & Client IP Extraction ---

test("resolveTrustProxy defaults to 1 hop on Render/production and false locally", () => {
  assert.equal(resolveTrustProxy({ NODE_ENV: "development", WEB_ORIGIN: "http://localhost:3000" }), false);
  assert.equal(resolveTrustProxy({ RENDER: "true" }), 1);
  assert.equal(resolveTrustProxy({ NODE_ENV: "production" }), 1);
  assert.equal(resolveTrustProxy({ WEB_ORIGIN: "https://pmc-ocs.example" }), 1);
  assert.equal(resolveTrustProxy({ TRUST_PROXY: "true" }), 1);
  assert.equal(resolveTrustProxy({ TRUST_PROXY: "2" }), 2);
  assert.equal(resolveTrustProxy({ TRUST_PROXY: "99" }), 10);
  assert.equal(resolveTrustProxy({ TRUST_PROXY: "false", NODE_ENV: "production" }), false);
  assert.equal(resolveTrustProxy({ TRUST_PROXY: "loopback" }), "loopback");
});

test("extractClientIp prefers trusted proxy req.ips[0] and normalizes IPv4-mapped IPv6", () => {
  assert.equal(extractClientIp({ ips: ["::ffff:203.0.113.10", "10.0.0.1"], ip: "10.0.0.1" }), "203.0.113.10");
  assert.equal(extractClientIp({ ip: "::ffff:198.51.100.42" }), "198.51.100.42");
  assert.equal(extractClientIp({ socket: { remoteAddress: "127.0.0.1" } }), "127.0.0.1");
  assert.equal(extractClientIp({}), "unknown");
  assert.equal(normalizeIp("  ::FFFF:192.0.2.5  "), "192.0.2.5");
});

// --- C. Authentication Error Normalization ---

test("login error normalization uses a single opaque message and valid dummy Argon2id hash", () => {
  assert.equal(INVALID_CREDENTIALS_MESSAGE, "Invalid credentials.");
  assert.doesNotMatch(INVALID_CREDENTIALS_MESSAGE, /inactive|suspended|not found|unverified/i);
  assert.match(DUMMY_PASSWORD_HASH, /^\$argon2id\$v=19\$m=\d+,t=\d+,p=\d+\$[^$]+\$[^$]+$/);
});

// --- D. Refresh-Token Replay Protection & Session Family Revocation ---

test("evaluateRefreshSession distinguishes valid, replayed, and invalid/revoked sessions", () => {
  const now = new Date("2026-12-24T12:00:00Z");
  const future = new Date("2027-01-20T12:00:00Z");
  const past = new Date("2026-12-01T12:00:00Z");

  assert.equal(
    evaluateRefreshSession(
      { id: "s1", revokedAt: null, replacedBy: null, expiresAt: future, userStatus: "ACTIVE" },
      now,
    ),
    "VALID",
  );
  assert.equal(
    evaluateRefreshSession(
      { id: "s1", revokedAt: now, replacedBy: "s2", expiresAt: future, userStatus: "ACTIVE" },
      now,
    ),
    "REPLAY_DETECTED",
  );
  assert.equal(
    evaluateRefreshSession(
      { id: "s1", revokedAt: now, replacedBy: null, expiresAt: future, userStatus: "ACTIVE" },
      now,
    ),
    "INVALID",
  );
  assert.equal(
    evaluateRefreshSession(
      { id: "s1", revokedAt: null, replacedBy: null, expiresAt: past, userStatus: "ACTIVE" },
      now,
    ),
    "INVALID",
  );
  assert.equal(
    evaluateRefreshSession(
      { id: "s1", revokedAt: null, replacedBy: null, expiresAt: future, userStatus: "SUSPENDED" },
      now,
    ),
    "INVALID",
  );
  assert.equal(evaluateRefreshSession(null, now), "INVALID");
});

test("collectSessionFamilyIds walks the replacedBy chain without revoking unrelated device sessions", async () => {
  const sessions = new Map<string, string | null>([
    ["s1", "s2"],
    ["s2", "s3"],
    ["s3", null],
    ["other-device-session", null],
  ]);

  const familyFromRoot = await collectSessionFamilyIds("s1", async (id) => sessions.get(id));
  assert.deepEqual(familyFromRoot, ["s1", "s2", "s3"]);
  assert.equal(familyFromRoot.includes("other-device-session"), false);

  const familyFromMid = await collectSessionFamilyIds("s2", async (id) => sessions.get(id));
  assert.deepEqual(familyFromMid, ["s2", "s3"]);
});

test("collectSessionFamilyIds terminates safely on cyclic chains", async () => {
  const cyclic = new Map<string, string>([
    ["a", "b"],
    ["b", "c"],
    ["c", "a"],
  ]);

  const ids = await collectSessionFamilyIds("a", async (id) => cyclic.get(id));
  assert.deepEqual(ids, ["a", "b", "c"]);
});

// --- E. Account-Level Login Attempt Protection ---

test("LoginAttemptGuard applies progressive pair cooldown without locking out other IPs", () => {
  let clock = 1_000_000;
  const guard = new LoginAttemptGuard({ now: () => clock });

  for (let i = 0; i < 4; i++) {
    guard.recordFailure("Officer@PMC.edu", "198.51.100.10");
    assert.equal(guard.check("officer@pmc.edu", "::ffff:198.51.100.10").allowed, true);
  }

  // 5th failure activates 30s cooldown for this identifier + IP pair.
  guard.recordFailure("officer@pmc.edu", "198.51.100.10");
  const blocked1 = guard.check("officer@pmc.edu", "198.51.100.10");
  assert.equal(blocked1.allowed, false);
  assert.equal(blocked1.scope, "pair");
  assert.equal(blocked1.retryAfterSeconds, 30);

  // Legitimate user from another IP is NOT locked out (no single-attacker DoS).
  assert.equal(guard.check("officer@pmc.edu", "203.0.113.5").allowed, true);

  // Cooldown expires after 30s; 6th failure escalates to 60s.
  clock += 30_000;
  assert.equal(guard.check("officer@pmc.edu", "198.51.100.10").allowed, true);
  guard.recordFailure("officer@pmc.edu", "198.51.100.10");
  const blocked2 = guard.check("officer@pmc.edu", "198.51.100.10");
  assert.equal(blocked2.allowed, false);
  assert.equal(blocked2.retryAfterSeconds, 60);

  // Successful login clears cooldown immediately.
  clock += 60_000;
  guard.recordSuccess("officer@pmc.edu", "198.51.100.10");
  assert.equal(guard.check("officer@pmc.edu", "198.51.100.10").allowed, true);
});

test("LoginAttemptGuard throttles distributed credential stuffing temporarily and bounds memory", () => {
  let clock = 5_000_000;
  const guard = new LoginAttemptGuard({ now: () => clock, maxEntries: 50 });

  for (let i = 1; i <= 15; i++) {
    guard.recordFailure("cadet@pmc.edu", `198.51.100.${i}`);
  }

  const distributedCheck = guard.check("cadet@pmc.edu", "203.0.113.99");
  assert.equal(distributedCheck.allowed, false);
  assert.equal(distributedCheck.scope, "account");
  assert.equal(distributedCheck.retryAfterSeconds, 60);

  // Account cooldown automatically clears after bounded window (no permanent lockout).
  clock += 60_000;
  assert.equal(guard.check("cadet@pmc.edu", "203.0.113.99").allowed, true);

  // Verify bounded map eviction under high-cardinality spray.
  for (let i = 0; i < 120; i++) {
    guard.recordFailure(`spray-${i}@example.com`, `10.0.0.${i % 255}`);
  }
  const sizes = guard.size();
  assert.ok(sizes.pairEntries <= 50);
  assert.ok(sizes.accountEntries <= 50);
});

// --- F. CSRF & Origin Validation ---

test("Origin validation allows safe methods, Bearer-only calls, and configured WEB_ORIGIN", () => {
  const prodEnv = {
    NODE_ENV: "production",
    WEB_ORIGIN: "https://pmc-ocs.onrender.com, https://ocs.pmc.org",
  };

  assert.equal(normalizeOrigin("https://PMC-OCS.onrender.com/login"), "https://pmc-ocs.onrender.com");
  assert.equal(normalizeOrigin("null"), null);
  assert.equal(normalizeOrigin("javascript:alert(1)"), null);
  assert.deepEqual(parseAllowedOrigins(prodEnv.WEB_ORIGIN), [
    "https://pmc-ocs.onrender.com",
    "https://ocs.pmc.org",
  ]);
  assert.equal(buildCorsOriginOption("https://pmc-ocs.onrender.com"), "https://pmc-ocs.onrender.com");

  // Safe GET allowed
  assert.deepEqual(evaluateOriginRequest({ method: "GET", headers: {} }, prodEnv), { allowed: true });

  // Pure Bearer auth without session cookies allowed
  assert.deepEqual(
    evaluateOriginRequest(
      { method: "POST", headers: { authorization: "Bearer jwt-token" } },
      prodEnv,
    ),
    { allowed: true },
  );

  // Authorized Render frontend origin allowed even when browser sends Sec-Fetch-Site: cross-site
  assert.deepEqual(
    evaluateOriginRequest(
      {
        method: "POST",
        headers: {
          cookie: "ocs_access=abc",
          origin: "https://pmc-ocs.onrender.com",
          "sec-fetch-site": "cross-site",
        },
      },
      prodEnv,
    ),
    { allowed: true },
  );

  // Authorized Referer fallback allowed when Origin is omitted
  assert.deepEqual(
    evaluateOriginRequest(
      {
        method: "PATCH",
        headers: {
          cookie: "ocs_access=abc",
          referer: "https://ocs.pmc.org/staff/personnel",
        },
      },
      prodEnv,
    ),
    { allowed: true },
  );
});

test("Origin validation rejects cross-origin, null origin, bad referer, and headerless prod cookies", () => {
  const prodEnv = { NODE_ENV: "production", WEB_ORIGIN: "https://pmc-ocs.onrender.com" };
  const devEnv = { NODE_ENV: "development", WEB_ORIGIN: "http://localhost:3000" };

  assert.equal(
    evaluateOriginRequest(
      { method: "POST", headers: { cookie: "ocs_access=abc", origin: "https://evil.example" } },
      prodEnv,
    ).allowed,
    false,
  );

  assert.equal(
    evaluateOriginRequest(
      { method: "DELETE", headers: { cookie: "ocs_access=abc", origin: "null" } },
      prodEnv,
    ).allowed,
    false,
  );

  assert.equal(
    evaluateOriginRequest(
      { method: "POST", headers: { cookie: "ocs_refresh=xyz", referer: "https://evil.example/form" } },
      prodEnv,
    ).allowed,
    false,
  );

  // Missing Origin & Referer on cookie-authenticated mutation fails closed in production
  assert.equal(
    evaluateOriginRequest({ method: "POST", headers: { cookie: "ocs_access=abc" } }, prodEnv).allowed,
    false,
  );

  // Missing Origin & Referer with Sec-Fetch-Site: cross-site rejected in all envs
  assert.equal(
    evaluateOriginRequest(
      { method: "POST", headers: { cookie: "ocs_access=abc", "sec-fetch-site": "cross-site" } },
      devEnv,
    ).allowed,
    false,
  );

  // Browser request in dev with Sec-Fetch-Mode but no Origin/Referer rejected
  assert.equal(
    evaluateOriginRequest(
      { method: "POST", headers: { cookie: "ocs_access=abc", "sec-fetch-mode": "cors" } },
      devEnv,
    ).allowed,
    false,
  );

  // Headless Node integration test in dev without Sec-Fetch-Mode remains allowed
  assert.equal(
    evaluateOriginRequest({ method: "POST", headers: { cookie: "ocs_access=abc" } }, devEnv).allowed,
    true,
  );

  // Middleware returns 403 JSON and does not call next() on rejection
  const mw = createOriginValidationMiddleware(prodEnv);
  let statusCode = 0;
  let body: unknown;
  let nextCalled = false;
  mw(
    { method: "POST", headers: { cookie: "ocs_access=abc", origin: "https://attacker.test" } },
    {
      status(code: number) {
        statusCode = code;
        return {
          json(payload: unknown) {
            body = payload;
          },
        };
      },
    },
    () => {
      nextCalled = true;
    },
  );
  assert.equal(statusCode, 403);
  assert.equal(nextCalled, false);
  assert.equal((body as { error?: string }).error, "Forbidden");
});

// --- G. Secure Cookie Configuration ---

test("Session cookie options enforce HttpOnly, Secure on HTTPS/prod, SameSite, paths, and TTLs", () => {
  const localAccess = buildSessionCookieOptions(ACCESS_COOKIE_PATH, ACCESS_TTL_MS, {
    NODE_ENV: "development",
    WEB_ORIGIN: "http://localhost:3000",
  });
  assert.deepEqual(localAccess, {
    httpOnly: true,
    secure: false,
    sameSite: "lax",
    path: "/api/v1",
    maxAge: 15 * 60 * 1000,
  });

  // Even if NODE_ENV is omitted on Render, HTTPS WEB_ORIGIN or RENDER=true forces Secure=true
  const renderRefresh = buildSessionCookieOptions(REFRESH_COOKIE_PATH, REFRESH_TTL_MS, {
    WEB_ORIGIN: "https://pmc-ocs.onrender.com",
  });
  assert.deepEqual(renderRefresh, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/api/v1/auth",
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });

  assert.equal(shouldUseSecureCookies({ RENDER: "true" }), true);
  assert.equal(shouldUseSecureCookies({ COOKIE_SECURE: "true" }), true);
  assert.equal(resolveCookieSameSite({ COOKIE_SAME_SITE: "strict" }), "strict");
  // SameSite=None always forces Secure=true regardless of COOKIE_SECURE
  assert.equal(shouldUseSecureCookies({ COOKIE_SAME_SITE: "none", COOKIE_SECURE: "false" }), true);

  const cleared = buildClearCookieOptions(REFRESH_COOKIE_PATH, { NODE_ENV: "production" });
  assert.deepEqual(cleared, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/api/v1/auth",
  });
  assert.equal("maxAge" in cleared, false);
});
