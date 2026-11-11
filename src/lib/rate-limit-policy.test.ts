import { describe, expect, it } from "vitest";
import { RATE_LIMITS, nextBucket } from "./rate-limit-policy";

describe("persistent rate limit window policy", () => {
  const rule = { limit: 2, windowMs: 60_000 };
  const start = new Date("2026-11-07T10:00:00.000Z");
  it("starts a new window and increments a request", () => {
    expect(nextBucket(null, start, rule)).toEqual({ count: 1, windowStart: start, expiresAt: new Date("2026-11-07T10:01:00.000Z"), allowed: true });
  });
  it("blocks above limit until the original window expires", () => {
    const state = { count: 2, expiresAt: new Date("2026-11-07T10:01:00.000Z") };
    expect(nextBucket(state, new Date("2026-11-07T10:00:59Z"), rule).allowed).toBe(false);
    expect(nextBucket(state, new Date("2026-11-07T10:01:00Z"), rule).allowed).toBe(true);
  });
  it("does not let successive requests extend the first window", () => {
    const state = { count: 1, expiresAt: new Date("2026-11-07T10:01:00Z") };
    const next = nextBucket(state, new Date("2026-11-07T10:00:30Z"), rule);
    expect(next.expiresAt).toEqual(state.expiresAt);
    expect(next.count).toBe(2);
  });
  it("has explicit account and global login limits", () => {
    expect(RATE_LIMITS["login-account"].limit).toBeLessThan(RATE_LIMITS["login-global"].limit);
  });
});
