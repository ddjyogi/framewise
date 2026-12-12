import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { SIGNUP_MODE_KEY, signupModeFrom, type SignupMode } from "@/lib/invites";

export async function signupMode(): Promise<SignupMode> {
  const saved = await db.siteSetting.findUnique({ where: { key: SIGNUP_MODE_KEY }, select: { value: true } });
  return signupModeFrom(saved?.value);
}

export class InviteRejected extends Error {}

/**
 * Takes one use of an invite inside the sign-up transaction. The single conditional UPDATE is the
 * check and the count at once, so two people racing for the last use can't both get it; if the
 * account then fails to save, the transaction gives the use back.
 */
export async function takeInviteUse(tx: Prisma.TransactionClient, code: string, now = new Date()): Promise<string> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    UPDATE "Invite" SET "usedCount" = "usedCount" + 1
    WHERE "code" = ${code} AND "revokedAt" IS NULL AND ("expiresAt" IS NULL OR "expiresAt" > ${now})
      AND "usedCount" < "maxUses"
    RETURNING "id"`;
  if (rows.length !== 1) throw new InviteRejected();
  return rows[0].id;
}
