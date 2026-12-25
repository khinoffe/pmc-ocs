/**
 * Pure email delivery queue, safe retry policy, and duplicate-send protection
 * used by MailerService without introducing a duplicate Gmail integration.
 */

export type MailDeliveryOutcomeStatus =
  | "ACCEPTED_BY_GMAIL"
  | "DEVELOPMENT_PREVIEW"
  | "FAILED"
  | "DUPLICATE_SUPPRESSED";

export interface MailRetryPolicy {
  maxAttempts: number;
  baseDelayMs: number;
  dedupWindowMs: number;
}

export const DEFAULT_MAIL_RETRY_POLICY: MailRetryPolicy = {
  maxAttempts: 3,
  baseDelayMs: 250,
  dedupWindowMs: 60_000,
};

export interface DeliveryExecutionResult {
  status: MailDeliveryOutcomeStatus;
  attempts: number;
  error?: string;
}

export function isTransientDeliveryError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? "");
  // Never retry credential, OAuth scope, invalid payload, or 400/401/403/404 errors.
  if (/\b(400|401|403|404)\b/.test(message)) return false;
  if (/oauth token refresh failed|not configured|invalid/i.test(message)) return false;
  // Retry rate limits (429), transient server failures (5xx), or network timeouts/resets.
  if (/\b(429|500|502|503|504)\b/.test(message)) return true;
  if (/timeout|econnreset|enotfound|etimedout|fetch failed|network/i.test(message)) return true;
  return false;
}

export class MailDeliveryCoordinator {
  private readonly recentKeys = new Map<string, number>();
  private readonly inFlightKeys = new Set<string>();
  private readonly maxTrackedKeys = 5_000;

  constructor(private readonly policy: MailRetryPolicy = DEFAULT_MAIL_RETRY_POLICY) {}

  private prune(now: number): void {
    if (this.recentKeys.size <= this.maxTrackedKeys) return;
    for (const [key, expiresAt] of this.recentKeys.entries()) {
      if (expiresAt <= now) this.recentKeys.delete(key);
    }
    while (this.recentKeys.size > this.maxTrackedKeys) {
      const oldest = this.recentKeys.keys().next().value;
      if (oldest === undefined) break;
      this.recentKeys.delete(oldest);
    }
  }

  isDuplicate(dedupKey: string | undefined, now: number = Date.now()): boolean {
    if (!dedupKey) return false;
    if (this.inFlightKeys.has(dedupKey)) return true;
    const until = this.recentKeys.get(dedupKey);
    return typeof until === "number" && until > now;
  }

  async execute(input: {
    dedupKey?: string;
    isConfigured: boolean;
    deliver: () => Promise<void>;
    sleep?: (ms: number) => Promise<void>;
    now?: () => number;
  }): Promise<DeliveryExecutionResult> {
    const nowFn = input.now ?? (() => Date.now());
    const sleepFn = input.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
    const key = input.dedupKey?.trim() || undefined;

    if (key && this.isDuplicate(key, nowFn())) {
      return {
        status: "DUPLICATE_SUPPRESSED",
        attempts: 0,
        error: "A matching email was already queued or recently accepted by Gmail.",
      };
    }

    if (!input.isConfigured) {
      return { status: "DEVELOPMENT_PREVIEW", attempts: 0 };
    }

    if (key) this.inFlightKeys.add(key);

    let attempts = 0;
    let lastError = "Unknown delivery error.";

    try {
      const maxAttempts = Math.max(1, this.policy.maxAttempts);
      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        attempts = attempt;
        try {
          await input.deliver();
          if (key) {
            const now = nowFn();
            this.recentKeys.set(key, now + this.policy.dedupWindowMs);
            this.prune(now);
          }
          return { status: "ACCEPTED_BY_GMAIL", attempts };
        } catch (error) {
          lastError = (error instanceof Error ? error.message : String(error)).slice(0, 500);
          const shouldRetry = attempt < maxAttempts && isTransientDeliveryError(error);
          if (!shouldRetry) {
            return { status: "FAILED", attempts, error: lastError };
          }
          const delayMs = this.policy.baseDelayMs * Math.pow(2, attempt - 1);
          if (delayMs > 0) await sleepFn(delayMs);
        }
      }
      return { status: "FAILED", attempts, error: lastError };
    } finally {
      if (key) this.inFlightKeys.delete(key);
    }
  }
}
