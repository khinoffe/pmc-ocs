import helmet, { type HelmetOptions } from "helmet";
import { hasHttpsOrigin } from "./cookies";

export type HelmetEnv = Record<string, string | undefined>;

export function isProductionLike(env: HelmetEnv = process.env): boolean {
  return env.NODE_ENV === "production" || env.RENDER === "true" || hasHttpsOrigin(env.WEB_ORIGIN);
}

export function buildHelmetOptions(env: HelmetEnv = process.env): HelmetOptions {
  const production = isProductionLike(env);
  return {
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: "same-site" },
    frameguard: { action: "deny" },
    hsts: production
      ? {
          maxAge: 31_536_000,
          includeSubDomains: true,
        }
      : false,
    referrerPolicy: { policy: "no-referrer" },
    xPoweredBy: true,
  };
}

export function createHelmetMiddleware(env: HelmetEnv = process.env) {
  return helmet(buildHelmetOptions(env));
}
