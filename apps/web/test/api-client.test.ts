import test from "node:test";
import assert from "node:assert/strict";
import {
  ApiError,
  apiBlob,
  apiGet,
  apiPost,
  apiUpload,
  apiUrl,
  extractErrorMessage,
  onSessionExpired,
  type FetchLike,
} from "../src/lib/api";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

test("apiUrl normalizes base URLs and relative paths with query strings", () => {
  assert.equal(apiUrl("/auth/me", "https://api.example.com/api/v1/"), "https://api.example.com/api/v1/auth/me");
  assert.equal(apiUrl("public/announcements?limit=5", "https://api.example.com/api/v1"), "https://api.example.com/api/v1/public/announcements?limit=5");
  assert.equal(apiUrl("https://other.example/file", "https://api.example.com/api/v1"), "https://other.example/file");
});

test("extractErrorMessage handles strings, NestJS validation arrays, and fallbacks", () => {
  assert.equal(extractErrorMessage({ message: "Invalid credentials." }), "Invalid credentials.");
  assert.equal(
    extractErrorMessage({ message: ["email must be an email", "password is too short"] }),
    "email must be an email password is too short",
  );
  assert.equal(extractErrorMessage(null, "Fallback message"), "Fallback message");
});

test("apiPost sends credentials and JSON headers; apiUpload omits Content-Type for FormData", async () => {
  const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
  const fetchImpl: FetchLike = async (input, init) => {
    calls.push({ url: String(input), init });
    return jsonResponse({ ok: true });
  };

  await apiPost("/auth/login", { identifier: "u@pmc.edu", password: "secret" }, {
    baseUrl: "https://api.test/api/v1",
    fetchImpl,
  });
  assert.equal(calls[0]?.init?.credentials, "include");
  assert.equal(new Headers(calls[0]?.init?.headers).get("content-type"), "application/json");
  assert.equal(calls[0]?.init?.body, JSON.stringify({ identifier: "u@pmc.edu", password: "secret" }));

  const form = new FormData();
  form.append("kind", "TRANSCRIPT");
  await apiUpload("/degree-applications/1/documents", form, {
    baseUrl: "https://api.test/api/v1",
    fetchImpl,
  });
  assert.equal(calls[1]?.init?.credentials, "include");
  assert.equal(new Headers(calls[1]?.init?.headers).get("content-type"), null);
  assert.equal(calls[1]?.init?.body, form);
});

test("concurrent 401 responses coalesce into a single POST /auth/refresh and retry once cleanly", async () => {
  let refreshCount = 0;
  let refreshed = false;

  const fetchImpl: FetchLike = async (input) => {
    const url = String(input);
    if (url.endsWith("/auth/refresh")) {
      refreshCount += 1;
      await new Promise((resolve) => setTimeout(resolve, 15));
      refreshed = true;
      return jsonResponse({ success: true, expiresIn: 900 });
    }
    if (!refreshed) {
      return jsonResponse({ message: "Expired access token" }, 401);
    }
    return jsonResponse({ endpoint: url, ok: true });
  };

  const [a, b] = await Promise.all([
    apiGet<{ ok: boolean }>("/personnel/me", { baseUrl: "https://api.test/api/v1", fetchImpl }),
    apiGet<{ ok: boolean }>("/command/overview", { baseUrl: "https://api.test/api/v1", fetchImpl }),
  ]);

  assert.equal(refreshCount, 1);
  assert.equal(a.ok, true);
  assert.equal(b.ok, true);
});

test("failed 401 refresh emits sessionExpired once and rejects with typed ApiError", async () => {
  let expiredEvents = 0;
  const unsubscribe = onSessionExpired(() => {
    expiredEvents += 1;
  });

  try {
    const fetchImpl: FetchLike = async (input) => {
      if (String(input).endsWith("/auth/refresh")) {
        return jsonResponse({ success: false, message: "Refresh token is invalid or expired." }, 401);
      }
      return jsonResponse({ message: "Session expired" }, 401);
    };

    await assert.rejects(
      apiGet("/auth/me", { baseUrl: "https://api.test/api/v1", fetchImpl }),
      (err: unknown) => err instanceof ApiError && err.status === 401 && err.isUnauthorized,
    );
    assert.equal(expiredEvents, 1);
  } finally {
    unsubscribe();
  }
});

test("401 on /auth/login never triggers /auth/refresh loop and surfaces rate-limit metadata", async () => {
  let refreshCalled = false;
  const fetchImpl: FetchLike = async (input) => {
    const url = String(input);
    if (url.endsWith("/auth/refresh")) {
      refreshCalled = true;
      return jsonResponse({ success: true });
    }
    if (url.endsWith("/auth/login")) {
      return jsonResponse({ message: "Invalid credentials." }, 401);
    }
    return jsonResponse({ message: "Too many attempts.", retryAfterSeconds: 30 }, 429);
  };

  await assert.rejects(
    apiPost("/auth/login", { identifier: "a@b.c", password: "bad" }, {
      baseUrl: "https://api.test/api/v1",
      fetchImpl,
    }),
    (err: unknown) => err instanceof ApiError && err.status === 401 && err.message === "Invalid credentials.",
  );
  assert.equal(refreshCalled, false);

  await assert.rejects(
    apiPost("/auth/applicant/register", {}, { baseUrl: "https://api.test/api/v1", fetchImpl }),
    (err: unknown) => err instanceof ApiError && err.isRateLimited && err.retryAfterSeconds === 30,
  );
});

test("apiBlob returns binary payloads and refreshes on 401", async () => {
  let refreshed = false;
  const fetchImpl: FetchLike = async (input) => {
    if (String(input).endsWith("/auth/refresh")) {
      refreshed = true;
      return jsonResponse({ success: true });
    }
    if (!refreshed) return jsonResponse({ message: "Unauthorized" }, 401);
    return new Response("PDF-DATA", { status: 200, headers: { "Content-Type": "application/pdf" } });
  };

  const blob = await apiBlob("/cor/1/pdf", { baseUrl: "https://api.test/api/v1", fetchImpl });
  assert.equal(await blob.text(), "PDF-DATA");
});
