import { hasHttpsOrigin } from "./cookies";

export type ProxyEnv = Record<string, string | undefined>;

export interface ClientIpRequestLike {
  ip?: string | undefined;
  ips?: string[] | undefined;
  socket?: { remoteAddress?: string | undefined } | undefined;
}

export function resolveTrustProxy(env: ProxyEnv = process.env): boolean | number | string {
  const configured = env.TRUST_PROXY?.trim();
  if (configured && configured.length > 0) {
    const lower = configured.toLowerCase();
    if (lower === "false" || lower === "0" || lower === "off") return false;
    // Never trust arbitrary X-Forwarded-For chains; map boolean true to a single proxy hop.
    if (lower === "true" || lower === "on") return 1;
    if (/^\d+$/.test(configured)) {
      const hops = Number.parseInt(configured, 10);
      return Math.min(Math.max(hops, 1), 10);
    }
    return configured;
  }

  if (env.RENDER === "true" || env.NODE_ENV === "production" || hasHttpsOrigin(env.WEB_ORIGIN)) {
    return 1;
  }

  return false;
}

export function normalizeIp(raw: string | undefined): string {
  if (!raw) return "unknown";
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return "unknown";
  if (trimmed.startsWith("::ffff:")) {
    return trimmed.slice(7);
  }
  return trimmed;
}

export function extractClientIp(req: ClientIpRequestLike): string {
  const firstForwarded = Array.isArray(req.ips) && req.ips.length > 0 ? req.ips[0] : undefined;
  return normalizeIp(firstForwarded ?? req.ip ?? req.socket?.remoteAddress);
}
