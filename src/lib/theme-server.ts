import "server-only";
import { cookies } from "next/headers";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { resolveTheme, THEME_COOKIE, type Theme } from "@/lib/theme";

/** The theme to render this request in: account choice, then cookie, then dark. */
export async function requestTheme(): Promise<Theme> {
  const [user, jar] = await Promise.all([currentUser(), cookies()]);
  const pref = user ? (await db.user.findUnique({ where: { id: user.id }, select: { theme: true } }))?.theme : null;
  return resolveTheme(pref, jar.get(THEME_COOKIE)?.value);
}
