/**
 * Facts the privacy notice and test terms rely on. Change them here, not in the pages.
 *
 * APPROVED stays false until Yogi has read both pages: while false, each page says it is a draft.
 * Not legal advice: have a lawyer review before a public launch.
 */
export const LEGAL = {
  approved: false,
  lastUpdated: "11 December 2026",
  minimumAge: 18,
  /** Named once chosen, e.g. "Render (database in Ohio, United States)". */
  hosting: null as string | null,
  sessionDays: 7,
  themeCookieDays: 365,
  deletionDays: 30,
};

/** The address for privacy and account requests, from FRAMEWISE_CONTACT_EMAIL. Null until it is set. */
export function contactEmail(env: Record<string, string | undefined> = process.env): string | null {
  const raw = env.FRAMEWISE_CONTACT_EMAIL?.trim();
  return raw && /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,63}$/i.test(raw) && raw.length <= 254 ? raw : null;
}
