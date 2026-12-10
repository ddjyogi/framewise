"use client";

import { useActionState, useEffect, type FormEvent } from "react";
import { switchTheme, type ThemeActionResult } from "@/app/theme-actions";
import { parseTheme, type Theme } from "@/lib/theme";

/**
 * The theme switch and the account menu's theme choice. Both are plain forms, so they work before
 * the page's scripts load. With scripts, the colours change at once and the server saves the choice;
 * if saving fails, the page goes back to the theme the server still has.
 */
function useThemeForm(current: Theme) {
  const [result, action, pending] = useActionState<ThemeActionResult | null, FormData>(switchTheme, null);

  useEffect(() => {
    if (result && !result.ok) document.documentElement.dataset.theme = current;
  }, [result, current]);

  function preview(event: FormEvent<HTMLFormElement>) {
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const chosen = submitter instanceof HTMLButtonElement && submitter.name === "theme"
      ? submitter.value
      : new FormData(event.currentTarget).get("theme");
    const theme = parseTheme(chosen);
    if (theme) document.documentElement.dataset.theme = theme;
  }

  return { action, pending, preview };
}

function SunMoon() {
  // Both icons are drawn; the stylesheet shows the one for the theme on screen, so it changes with no wait.
  return (
    <>
      <svg className="themeIconSun" aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
      <svg className="themeIconMoon" aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
      </svg>
    </>
  );
}

/** The sun and moon button in the header: one tap switches theme. */
export function ThemeToggle({ theme }: { theme: Theme }) {
  const { action, pending, preview } = useThemeForm(theme);
  const next: Theme = theme === "dark" ? "light" : "dark";
  const label = next === "light" ? "Switch to the light theme" : "Switch to the dark theme";
  return (
    <form action={action} onSubmit={preview} className="siteThemeForm">
      <input type="hidden" name="theme" value={next} />
      <button type="submit" className="siteThemeToggle" aria-label={label} title={label} aria-busy={pending || undefined} data-theme-toggle="">
        <SunMoon />
      </button>
    </form>
  );
}

const OPTIONS: { value: Theme; label: string; tag?: string }[] = [
  { value: "dark", label: "Dark", tag: "Default" },
  { value: "light", label: "Light" },
];

/** The account menu's Theme section: shows the choice and changes it. */
export function ThemeMenuChoice({ theme }: { theme: Theme }) {
  const { action, pending, preview } = useThemeForm(theme);
  return (
    <form action={action} onSubmit={preview} className="siteThemeChoice">
      <fieldset aria-busy={pending || undefined}>
        <legend className="siteMenuLabel">Theme</legend>
        {OPTIONS.map((option) => (
          <button
            key={option.value}
            type="submit"
            name="theme"
            value={option.value}
            className="siteThemeOption"
            aria-pressed={theme === option.value}
            data-theme-option={option.value}
          >
            <span className={`siteThemeSwatch siteThemeSwatch-${option.value}`} aria-hidden="true"><span /><span /></span>
            <span className="siteThemeName">
              {option.label}
              {option.tag ? <span className="siteThemeTag">{option.tag}</span> : null}
            </span>
            <span className="siteThemeCheck" aria-hidden="true">
              <svg focusable="false" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12.5l4.5 4.5L19 7" />
              </svg>
            </span>
          </button>
        ))}
      </fieldset>
    </form>
  );
}
