import { normalizeIp } from "./proxy";

export interface LoginGuardOptions {
  windowMs?: number;
  pairThreshold?: number;
  accountThreshold?: number;
  pairCooldownStepsMs?: number[];
  accountCooldownStepsMs?: number[];
  maxEntries?: number;
  now?: () => number;
}

export interface LoginAttemptDecision {
  allowed: boolean;
  retryAfterSeconds: number;
  scope?: "pair" | "account";
}

interface AttemptBucket {
  failures: number;
  windowStart: number;
  blockedUntil: number;
  lastSeen: number;
}

const DEFAULT_WINDOW_MS = 15 * 60 * 1000;
const DEFAULT_PAIR_THRESHOLD = 5;
const DEFAULT_ACCOUNT_THRESHOLD = 15;
const DEFAULT_PAIR_COOLDOWNS = [30_000, 60_000, 120_000, 300_000];
const DEFAULT_ACCOUNT_COOLDOWNS = [60_000, 120_000, 300_000];
const DEFAULT_MAX_ENTRIES = 10_000;

export class LoginAttemptGuard {
  private readonly windowMs: number;
  private readonly pairThreshold: number;
  private readonly accountThreshold: number;
  private readonly pairCooldownStepsMs: number[];
  private readonly accountCooldownStepsMs: number[];
  private readonly maxEntries: number;
  private readonly now: () => number;

  private readonly pairBuckets = new Map<string, AttemptBucket>();
  private readonly accountBuckets = new Map<string, AttemptBucket>();

  constructor(options: LoginGuardOptions = {}) {
    this.windowMs = options.windowMs ?? DEFAULT_WINDOW_MS;
    this.pairThreshold = options.pairThreshold ?? DEFAULT_PAIR_THRESHOLD;
    this.accountThreshold = options.accountThreshold ?? DEFAULT_ACCOUNT_THRESHOLD;
    this.pairCooldownStepsMs = options.pairCooldownStepsMs ?? DEFAULT_PAIR_COOLDOWNS;
    this.accountCooldownStepsMs = options.accountCooldownStepsMs ?? DEFAULT_ACCOUNT_COOLDOWNS;
    this.maxEntries = options.maxEntries ?? DEFAULT_MAX_ENTRIES;
    this.now = options.now ?? (() => Date.now());
  }

  private normalizeIdentifier(identifier: string): string {
    return identifier.trim().toLowerCase();
  }

  private pairKey(identifier: string, ip: string | undefined): string {
    return `${this.normalizeIdentifier(identifier)}|${normalizeIp(ip)}`;
  }

  private isExpired(bucket: AttemptBucket, currentTime: number): boolean {
    return currentTime >= bucket.blockedUntil && currentTime - bucket.windowStart >= this.windowMs;
  }

  private pruneMap(map: Map<string, AttemptBucket>, currentTime: number) {
    for (const [key, bucket] of map) {
      if (this.isExpired(bucket, currentTime)) {
        map.delete(key);
      }
    }
    while (map.size >= this.maxEntries) {
      const oldestKey = map.keys().next().value;
      if (oldestKey === undefined) break;
      map.delete(oldestKey);
    }
  }

  private recordInMap(
    map: Map<string, AttemptBucket>,
    key: string,
    threshold: number,
    stepsMs: number[],
    currentTime: number,
  ) {
    const existing = map.get(key);
    let bucket: AttemptBucket;

    if (!existing || this.isExpired(existing, currentTime)) {
      if (map.size >= this.maxEntries) {
        this.pruneMap(map, currentTime);
      }
      bucket = {
        failures: 1,
        windowStart: currentTime,
        blockedUntil: 0,
        lastSeen: currentTime,
      };
    } else {
      bucket = {
        failures: existing.failures + 1,
        windowStart: existing.windowStart,
        blockedUntil: existing.blockedUntil,
        lastSeen: currentTime,
      };
      // Refresh insertion order for LRU eviction.
      map.delete(key);
    }

    if (bucket.failures >= threshold) {
      const stepIndex = Math.min(bucket.failures - threshold, stepsMs.length - 1);
      const cooldownMs = stepsMs[stepIndex] ?? stepsMs[stepsMs.length - 1] ?? 60_000;
      bucket.blockedUntil = Math.max(bucket.blockedUntil, currentTime + cooldownMs);
    }

    map.set(key, bucket);
  }

  check(identifier: string, ip: string | undefined): LoginAttemptDecision {
    const currentTime = this.now();
    const accountKey = this.normalizeIdentifier(identifier);
    const pairKey = this.pairKey(identifier, ip);

    const pair = this.pairBuckets.get(pairKey);
    if (pair) {
      if (this.isExpired(pair, currentTime)) {
        this.pairBuckets.delete(pairKey);
      } else if (pair.blockedUntil > currentTime) {
        return {
          allowed: false,
          retryAfterSeconds: Math.ceil((pair.blockedUntil - currentTime) / 1000),
          scope: "pair",
        };
      }
    }

    const account = this.accountBuckets.get(accountKey);
    if (account) {
      if (this.isExpired(account, currentTime)) {
        this.accountBuckets.delete(accountKey);
      } else if (account.blockedUntil > currentTime) {
        return {
          allowed: false,
          retryAfterSeconds: Math.ceil((account.blockedUntil - currentTime) / 1000),
          scope: "account",
        };
      }
    }

    return { allowed: true, retryAfterSeconds: 0 };
  }

  recordFailure(identifier: string, ip: string | undefined): void {
    const currentTime = this.now();
    const accountKey = this.normalizeIdentifier(identifier);
    const pairKey = this.pairKey(identifier, ip);

    this.recordInMap(
      this.pairBuckets,
      pairKey,
      this.pairThreshold,
      this.pairCooldownStepsMs,
      currentTime,
    );
    this.recordInMap(
      this.accountBuckets,
      accountKey,
      this.accountThreshold,
      this.accountCooldownStepsMs,
      currentTime,
    );
  }

  recordSuccess(identifier: string, ip: string | undefined): void {
    const accountKey = this.normalizeIdentifier(identifier);
    const pairKey = this.pairKey(identifier, ip);
    this.pairBuckets.delete(pairKey);
    this.accountBuckets.delete(accountKey);
  }

  size(): { pairEntries: number; accountEntries: number } {
    return {
      pairEntries: this.pairBuckets.size,
      accountEntries: this.accountBuckets.size,
    };
  }
}
