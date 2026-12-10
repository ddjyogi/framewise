"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { enforceUserWriteLimit } from "@/lib/rate-limit";
import { parseTheme, preferenceFromTheme, THEME_COOKIE, THEME_COOKIE_MAX_AGE } from "@/lib/theme";

export type ThemeActionResult = { ok: true } | { ok: false; error: "invalid" | "busy" };

/**
 * Switch between the Dark and Light themes. A member's choice is saved to their account,
 * so it follows them to every device; every browser also keeps it in a cookie.
 */
export async function chooseTheme(theme: unknown): Promise<ThemeActionResult> {
  const choice = parseTheme(theme);
  if (!choice) return { ok: false, error: "invalid" };
  const user = await currentUser();
  if (user) {
    try { await enforceUserWriteLimit(user.id); } catch { return { ok: false, error: "busy" }; }
    await db.user.update({ where: { id: user.id }, data: { theme: preferenceFromTheme(choice) } });
  }
  (await cookies()).set(THEME_COOKIE, choice, {
    path: "/", maxAge: THEME_COOKIE_MAX_AGE, sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production",
  });
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Form version for the header switch and the account menu: works before the page's scripts load. */
export async function switchTheme(_previous: ThemeActionResult | null, form: FormData): Promise<ThemeActionResult> {
  return chooseTheme(form.get("theme"));
}
