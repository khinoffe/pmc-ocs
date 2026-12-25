import type { ApiErrorPayload, RefreshResponse } from "@pmc-ocs/shared";

const DEFAULT_API_BASE_URL = "http://localhost:4000/api/v1";

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? DEFAULT_API_BASE_URL
).replace(/\/+$/, "");

// Backwards-compatible alias for legacy callers importing `API`.
export const API = API_BASE_URL;

export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export interface ApiRequestOptions extends Omit<RequestInit, "body"> {
  body?: BodyInit | null | undefined;
  json?: unknown;
  skipAuthRefresh?: boolean;
  fallbackError?: string;
  baseUrl?: string;
  fetchImpl?: FetchLike;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string | undefined;
  readonly retryAfterSeconds?: number | undefined;
  readonly details?: unknown;
  readonly isNetworkError: boolean;

  constructor(
    message: string,
    options: {
      status: number;
      code?: string | undefined;
      retryAfterSeconds?: number | undefined;
      details?: unknown;
      isNetworkError?: boolean;
    },
  ) {
    super(message);
    this.name = "ApiError";
    this.status = options.status;
    this.code = options.code;
    this.retryAfterSeconds = options.retryAfterSeconds;
    this.details = options.details;
    this.isNetworkError = options.isNetworkError ?? false;
  }

  get isUnauthorized(): boolean {
    return this.status === 401;
  }

  get isForbidden(): boolean {
    return this.status === 403;
  }

  get isRateLimited(): boolean {
    return this.status === 429;
  }
}

const NO_REFRESH_PATHS = ["/auth/login", "/auth/refresh", "/auth/logout"];

type SessionExpiredListener = () => void;
const sessionExpiredListeners = new Set<SessionExpiredListener>();

export function onSessionExpired(listener: SessionExpiredListener): () => void {
  sessionExpiredListeners.add(listener);
  return () => {
    sessionExpiredListeners.delete(listener);
  };
}

function emitSessionExpired(): void {
  for (const listener of sessionExpiredListeners) {
    try {
      listener();
    } catch {
      // Never allow a subscriber failure to interrupt request handling.
    }
  }
}

export function apiUrl(path: string, baseUrl: string = API_BASE_URL): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedBase = baseUrl.replace(/\/+$/, "");
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${normalizedBase}${normalizedPath}`;
}

function normalizedPathname(path: string): string {
  const withoutQuery = path.split("?")[0] ?? path;
  return withoutQuery.startsWith("/") ? withoutQuery : `/${withoutQuery}`;
}

export function extractErrorMessage(payload: unknown, fallback = "Request failed."): string {
  if (!payload || typeof payload !== "object") return fallback;
  const candidate = (payload as ApiErrorPayload).message;
  if (Array.isArray(candidate)) {
    const joined = candidate.map((entry) => String(entry).trim()).filter(Boolean).join(" ");
    return joined || fallback;
  }
  if (typeof candidate === "string" && candidate.trim().length > 0) {
    return candidate.trim();
  }
  return fallback;
}

function isFormDataBody(body: BodyInit | null | undefined): boolean {
  return typeof FormData !== "undefined" && body instanceof FormData;
}

function buildRequestInit(options: ApiRequestOptions): RequestInit {
  const {
    json,
    body,
    headers: rawHeaders,
    credentials = "include",
    skipAuthRefresh: _skip,
    fallbackError: _fallback,
    baseUrl: _baseUrl,
    fetchImpl: _fetchImpl,
    ...rest
  } = options;

  const headers = new Headers(rawHeaders);
  let resolvedBody: BodyInit | null | undefined = body;

  if (json !== undefined) {
    resolvedBody = JSON.stringify(json);
    if (!headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
  } else if (isFormDataBody(resolvedBody)) {
    // Allow the browser to generate the multipart boundary header automatically.
    headers.delete("Content-Type");
  }

  return {
    ...rest,
    credentials,
    headers,
    ...(resolvedBody !== undefined ? { body: resolvedBody } : {}),
  };
}

let inFlightRefresh: Promise<boolean> | null = null;

/**
 * Renews the access cookie once, coalescing concurrent refresh triggers into a single
 * POST /auth/refresh call so parallel 401 responses never trigger refresh-token replay.
 */
export async function refreshAuthSession(options?: {
  baseUrl?: string;
  fetchImpl?: FetchLike;
}): Promise<boolean> {
  if (inFlightRefresh) return inFlightRefresh;

  const baseUrl = options?.baseUrl ?? API_BASE_URL;
  const doFetch: FetchLike = options?.fetchImpl ?? ((input, init) => fetch(input, init));

  inFlightRefresh = (async () => {
    try {
      const response = await doFetch(apiUrl("/auth/refresh", baseUrl), {
        method: "POST",
        credentials: "include",
      });
      if (!response.ok) return false;
      const body = (await response.json().catch(() => null)) as RefreshResponse | null;
      return body ? body.success !== false : true;
    } catch {
      return false;
    } finally {
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}

export async function apiFetch(path: string, options: ApiRequestOptions = {}): Promise<Response> {
  const baseUrl = options.baseUrl ?? API_BASE_URL;
  const doFetch: FetchLike = options.fetchImpl ?? ((input, init) => fetch(input, init));
  const url = apiUrl(path, baseUrl);
  const init = buildRequestInit(options);

  let response: Response;
  try {
    response = await doFetch(url, init);
  } catch {
    throw new ApiError(options.fallbackError ?? "Unable to reach the server. Please try again.", {
      status: 0,
      isNetworkError: true,
    });
  }

  const pathname = normalizedPathname(path);
  const canRefresh =
    response.status === 401 &&
    !options.skipAuthRefresh &&
    !NO_REFRESH_PATHS.includes(pathname);

  if (!canRefresh) {
    return response;
  }

  const refreshed = await refreshAuthSession({ baseUrl, fetchImpl: doFetch });
  if (!refreshed) {
    emitSessionExpired();
    return response;
  }

  let retryResponse: Response;
  try {
    retryResponse = await doFetch(url, buildRequestInit({ ...options, skipAuthRefresh: true }));
  } catch {
    throw new ApiError(options.fallbackError ?? "Unable to reach the server. Please try again.", {
      status: 0,
      isNetworkError: true,
    });
  }

  if (retryResponse.status === 401) {
    emitSessionExpired();
  }

  return retryResponse;
}

async function parseErrorResponse(response: Response, fallback: string): Promise<ApiError> {
  const payload = await response.json().catch(() => null);
  const message = extractErrorMessage(payload, fallback);
  const typed = payload && typeof payload === "object" ? (payload as ApiErrorPayload) : undefined;
  return new ApiError(message, {
    status: response.status,
    code: typed?.error,
    retryAfterSeconds: typed?.retryAfterSeconds,
    details: payload ?? undefined,
  });
}

export async function apiRequest<T = unknown>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const fallback = options.fallbackError ?? "Request failed.";
  const response = await apiFetch(path, options);

  if (!response.ok) {
    throw await parseErrorResponse(response, fallback);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json") || contentType === "") {
    const text = await response.text();
    if (!text) return undefined as T;
    try {
      return JSON.parse(text) as T;
    } catch {
      return text as unknown as T;
    }
  }

  return (await response.text()) as unknown as T;
}

export function apiGet<T = unknown>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  return apiRequest<T>(path, { ...options, method: "GET" });
}

export function apiPost<T = unknown>(
  path: string,
  json?: unknown,
  options: ApiRequestOptions = {},
): Promise<T> {
  return apiRequest<T>(path, {
    ...options,
    method: "POST",
    ...(json !== undefined ? { json } : {}),
  });
}

export function apiPatch<T = unknown>(
  path: string,
  json?: unknown,
  options: ApiRequestOptions = {},
): Promise<T> {
  return apiRequest<T>(path, {
    ...options,
    method: "PATCH",
    ...(json !== undefined ? { json } : {}),
  });
}

export function apiPut<T = unknown>(
  path: string,
  json?: unknown,
  options: ApiRequestOptions = {},
): Promise<T> {
  return apiRequest<T>(path, {
    ...options,
    method: "PUT",
    ...(json !== undefined ? { json } : {}),
  });
}

export function apiDelete<T = unknown>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  return apiRequest<T>(path, { ...options, method: "DELETE" });
}

export function apiUpload<T = unknown>(
  path: string,
  formData: FormData,
  options: ApiRequestOptions = {},
): Promise<T> {
  return apiRequest<T>(path, {
    ...options,
    method: options.method ?? "POST",
    body: formData,
  });
}

export async function apiBlob(path: string, options: ApiRequestOptions = {}): Promise<Blob> {
  const fallback = options.fallbackError ?? "Unable to download file.";
  const response = await apiFetch(path, options);
  if (!response.ok) {
    throw await parseErrorResponse(response, fallback);
  }
  return response.blob();
}

export function formatApiError(error: unknown, fallback = "Request failed."): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message.trim().length > 0) return error.message;
  return fallback;
}
