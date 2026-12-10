/**
 * Site theme. Dark ("After Dark") is the default for everyone, whatever the device
 * setting. Members can switch to Light: their choice is saved to their account;
 * visitors' choice is kept in a cookie. The server renders the chosen theme, so a
 * page never flashes the wrong one.
 */
export const THEMES = ["dark", "light"] as const;
export type Theme = (typeof THEMES)[number];
export type ThemePreference = "DARK" | "LIGHT";

export const DEFAULT_THEME: Theme = "dark";
export const THEME_COOKIE = "fw_theme";
/** One year. */
export const THEME_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export function parseTheme(value: unknown): Theme | null {
  return value === "dark" || value === "light" ? value : null;
}

export function themeFromPreference(pref: ThemePreference | null | undefined): Theme | null {
  return pref === "DARK" ? "dark" : pref === "LIGHT" ? "light" : null;
}

export function preferenceFromTheme(theme: Theme): ThemePreference {
  return theme === "light" ? "LIGHT" : "DARK";
}

/** The account's choice wins, then the browser's cookie, then the site default. */
export function resolveTheme(accountPref: ThemePreference | null | undefined, cookieValue: string | undefined): Theme {
  return themeFromPreference(accountPref) ?? parseTheme(cookieValue) ?? DEFAULT_THEME;
}
