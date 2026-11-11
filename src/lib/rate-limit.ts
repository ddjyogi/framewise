import "server-only";
import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { headers } from "next/headers";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { sessionSecret } from "@/lib/security-secret";
import { nextBucket, RATE_LIMITS, type RateLimitScope } from "@/lib/rate-limit-policy";

function rateKey(scope: RateLimitScope, identifier: string) {
  return createHmac("sha256", sessionSecret()).update(`${scope}:${identifier}`).digest("hex");
}

// PostgreSQL SERIALIZABLE transaction + bounded conflict retry ensures simultaneous
// attempts don't each read the same count and bypass the throttle. DB errors fail closed.
export async function consumeRateLimit(scope: RateLimitScope, identifier: string): Promise<boolean> {
  const key = rateKey(scope, identifier);
  const rule = RATE_LIMITS[scope];
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await db.$transaction(async (tx) => {
        const now = new Date();
        const previous = await tx.securityRateBucket.findUnique({ where: { key } });
        const next = nextBucket(previous, now, rule);
        if (!next.allowed) return false;
        await tx.securityRateBucket.upsert({
          where: { key },
          create: { key, count: next.count, windowStart: now, expiresAt: next.expiresAt },
          update: { count: next.count, ...(next.windowStart ? { windowStart: next.windowStart, expiresAt: next.expiresAt } : {}) },
        });
        return true;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2034", "P2002"].includes(error.code) && attempt < 4) continue;
      throw error;
    }
  }
  return false;
}

export async function clearRateLimit(scope: RateLimitScope, identifier: string) {
  await db.securityRateBucket.deleteMany({ where: { key: rateKey(scope, identifier) } });
}

export async function enforceUserWriteLimit(userId: string, scope: "member-write" | "editor-write" = "member-write") {
  if (!(await consumeRateLimit(scope, userId))) throw new Error("Too many requests. Please try again later.");
}

// Enable only when an edge/proxy strips inbound X-Real-IP and sets its own value.
// Never trust arbitrary X-Forwarded-For headers from browser clients.
export async function trustedClientIp(): Promise<string | null> {
  if (process.env.FRAMEWISE_TRUST_PROXY !== "true") return null;
  const candidate = (await headers()).get("x-real-ip")?.trim() ?? "";
  return isIP(candidate) ? candidate : null;
}
