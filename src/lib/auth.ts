import "server-only";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { db } from "@/lib/db";
import { sessionSecret } from "@/lib/security-secret";

const cookieName = "framewise_session";
const lifetimeSeconds = 7 * 24 * 60 * 60;
const issuer = "framewise";

export async function setSession(userId: string) {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + lifetimeSeconds * 1000);
  const session = await db.userSession.create({ data: { userId, expiresAt } });
  try {
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer(issuer)
      .setSubject(userId)
      .setJti(session.id)
      .setIssuedAt()
      .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
      .sign(sessionSecret());
    (await cookies()).set(cookieName, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: lifetimeSeconds,
    });
  } catch (error) {
    await db.userSession.deleteMany({ where: { id: session.id } });
    throw error;
  }
}

export async function clearSession() {
  const token = (await cookies()).get(cookieName)?.value;
  let verified: { sub?: string; jti?: string } | null = null;
  if (token) {
    try {
      const { payload } = await jwtVerify(token, sessionSecret(), { algorithms: ["HS256"], issuer });
      verified = { sub: payload.sub, jti: payload.jti };
    } catch {
      // An invalid or expired token cannot be used as a valid session.
    }
  }
  if (verified?.jti && verified.sub) {
    // Fail closed if PostgreSQL is unavailable: do not claim logout is complete.
    await db.userSession.updateMany({
      where: { id: verified.jti, userId: verified.sub, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  (await cookies()).delete(cookieName);
}

export async function revokeAllSessions(userId: string) {
  await db.userSession.updateMany({
    where: { userId, revokedAt: null }, data: { revokedAt: new Date() },
  });
  (await cookies()).delete(cookieName);
}

export async function currentUser() {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, sessionSecret(), { algorithms: ["HS256"], issuer });
    if (!payload.sub || !payload.jti) return null;
    const session = await db.userSession.findUnique({
      where: { id: payload.jti },
      select: {
        userId: true, expiresAt: true, revokedAt: true,
        user: { select: { id: true, email: true, handle: true, role: true, theme: true } },
      },
    });
    if (!session || session.userId !== payload.sub || session.revokedAt || session.expiresAt <= new Date()) return null;
    return session.user;
  } catch { return null; }
}

export async function requireUser() {
  const user = await currentUser();
  if (!user) throw new Error("Sign in required");
  return user;
}
export { canModerateRole as canModerate } from "./permissions";
