export type RateLimitScope = "login-global" | "login-account" | "login-client" | "signup-global" | "signup-account" | "signup-client" | "member-write" | "editor-write" | "admin-import";

export type RateLimitRule = { limit: number; windowMs: number };
export const RATE_LIMITS: Record<RateLimitScope, RateLimitRule> = {
  "login-global": { limit: 600, windowMs: 15 * 60_000 },
  "login-account": { limit: 12, windowMs: 15 * 60_000 },
  "login-client": { limit: 60, windowMs: 15 * 60_000 },
  "signup-global": { limit: 120, windowMs: 60 * 60_000 },
  "signup-account": { limit: 4, windowMs: 24 * 60 * 60_000 },
  "signup-client": { limit: 20, windowMs: 60 * 60_000 },
  "member-write": { limit: 80, windowMs: 5 * 60_000 },
  "editor-write": { limit: 100, windowMs: 5 * 60_000 },
  "admin-import": { limit: 25, windowMs: 10 * 60_000 },
};

// Reset only after the bucket expires, not at the next wall-clock minute.
export function nextBucket(previous: { count: number; expiresAt: Date } | null, now: Date, rule: RateLimitRule) {
  if (!previous || previous.expiresAt <= now) {
    return { count: 1, windowStart: now, expiresAt: new Date(now.getTime() + rule.windowMs), allowed: true };
  }
  if (previous.count >= rule.limit) {
    return { count: previous.count, windowStart: null, expiresAt: previous.expiresAt, allowed: false };
  }
  return { count: previous.count + 1, windowStart: null, expiresAt: previous.expiresAt, allowed: true };
}
