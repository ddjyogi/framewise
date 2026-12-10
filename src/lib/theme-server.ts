import "server-only";
import { cookies } from "next/headers";
import { resolveTheme, THEME_COOKIE, type Theme, type ThemePreference } from "@/lib/theme";

/**
 * The theme to render this request in: the member's account choice, then this browser's cookie, then Dark.
 * Takes the signed-in user the layout already loaded, so it adds no database query.
 */
export async function requestTheme(user: { theme?: ThemePreference | null } | null): Promise<Theme> {
  const jar = await cookies();
  return resolveTheme(user?.theme, jar.get(THEME_COOKIE)?.value);
}
