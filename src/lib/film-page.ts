/**
 * Plain helpers for the film page (Step 2.3 part 2): wording, formatting and the small
 * choices the page makes from its search parameters. No database access, so all of it
 * is unit-tested.
 */
import type { FramewiseScore } from "./framewise-score";
import type { BadgeKey } from "./badges";
import type { KeyPointGroups } from "./key-points";
import { LENSES, type LensKey } from "./genre-questions";

export const REVIEWS_PAGE = 10;
/** Reviews are ranked in memory (badges are worked out, not stored), from at most this many. */
export const REVIEWS_RANKED = 300;

/** "3 h 34 min", "58 min", null when unknown. */
export function formatRuntime(minutes: number | null | undefined): string | null {
  if (!minutes || minutes <= 0 || !Number.isFinite(minutes)) return null;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

function displayName(type: "language" | "region", code: string | null | undefined): string | null {
  if (!code) return null;
  try {
    const name = new Intl.DisplayNames(["en"], { type }).of(type === "region" ? code.toUpperCase() : code.toLowerCase());
    return name && name.toLowerCase() !== code.toLowerCase() ? name : code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
}

/** "hi" → "Hindi". Unknown codes come back in capitals rather than being dropped. */
export const languageName = (code: string | null | undefined) => displayName("language", code);

/** "IN" → "India". */
export function countryNames(codes: readonly string[]): string[] {
  return codes.map((code) => displayName("region", code)).filter((n): n is string => Boolean(n));
}

const LENS_PHRASE: Record<LensKey, string> = {
  action: "an action film",
  comedy: "a comedy",
  horror: "a horror film",
  thriller: "a thriller",
  drama: "a drama",
  romance: "a romance",
  scifi: "a sci-fi or fantasy film",
  animation: "an animated or family film",
  documentary: "a documentary",
  general: "a film",
};

/** "Judged as an action film". */
export function lensPhrase(lens: LensKey): string {
  return LENS_PHRASE[lens];
}

export function lensLabel(lens: LensKey): string {
  return LENSES[lens].label;
}

/** Which review tab is open: members unless the critic tab was asked for. */
export function reviewTab(value: unknown): "members" | "critic" {
  return value === "critic" ? "critic" : "members";
}

/** How many member reviews to show: 10, 20, 30 … up to the ranked maximum. */
export function reviewsShown(value: unknown): number {
  const n = typeof value === "string" && /^\d{1,4}$/.test(value) ? Number(value) : REVIEWS_PAGE;
  const stepped = Math.ceil(Math.max(n, REVIEWS_PAGE) / REVIEWS_PAGE) * REVIEWS_PAGE;
  return Math.min(stepped, REVIEWS_RANKED);
}

/** Scores read as "8" when whole and "7.4" otherwise; members' average always has one decimal. */
export function formatScore(value: number, alwaysDecimal = false): string {
  const rounded = Math.round(value * 10) / 10;
  return alwaysDecimal || !Number.isInteger(rounded) ? rounded.toFixed(1) : String(rounded);
}

const count = (n: number, one: string, many: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** The line beside the score ring: where the number comes from, in plain words. */
export function scoreSources(score: FramewiseScore): string {
  const critic = score.critic.mean !== null && score.critic.count > 0
    ? `Critic ${formatScore(score.critic.mean)}`
    : "No critic review yet";
  const members = score.members.mean !== null && score.members.count > 0
    ? `Members ${formatScore(score.members.mean, true)} from ${count(score.members.count, "rating", "ratings")}`
    : "No member ratings yet";
  return `${critic} · ${members}`;
}

/** What the ring says when there is no score yet. */
export function noScoreText(score: FramewiseScore): string | null {
  if (score.kind !== "none") return null;
  const n = Math.max(1, score.ratingsNeeded);
  return `Needs ${count(n, "more member rating", "more member ratings")} or a critic review`;
}

/** "84% say it met or beat their expectations" or "5 of 8 members say …", null with no answers. */
export function expectationText(e: { total: number; metOrBeat: number; percent: number; showPercent: boolean }): string | null {
  if (e.total <= 0) return null;
  return e.showPercent
    ? `${e.percent}% say it met or beat their expectations`
    : `${e.metOrBeat} of ${count(e.total, "member", "members")} say it met or beat their expectations`;
}

/** True when the page has something to show under "What people think". */
export function hasKeyPoints(groups: KeyPointGroups): boolean {
  return groups.loved.length + groups.divided.length + groups.didntLand.length > 0;
}

/** For a critic-review card: the strongest loved topic and the strongest miss (or split). */
export function verdictChips(groups: KeyPointGroups): { loved: string | null; other: { label: string; tone: "nope" | "divided" } | null } {
  const loved = groups.loved.find((p) => p.source === "members")?.aspect.label ?? null;
  const missed = groups.didntLand.find((p) => p.source === "members")?.aspect.label;
  const divided = groups.divided.find((p) => p.source === "members")?.aspect.label;
  return {
    loved,
    other: missed ? { label: missed, tone: "nope" } : divided ? { label: divided, tone: "divided" } : null,
  };
}

export type BadgeTone = "critic" | "helpful" | "reviewer" | "specialist" | "safe" | "founding" | "verified";

const BADGE_TONE: Record<BadgeKey, BadgeTone> = {
  critic: "critic",
  verified: "verified",
  "reviewer-5": "reviewer",
  "reviewer-25": "reviewer",
  "reviewer-100": "reviewer",
  helpful: "helpful",
  "genre-specialist": "specialist",
  "spoiler-safe": "safe",
  founding: "founding",
};

export function badgeTone(key: BadgeKey): BadgeTone {
  return BADGE_TONE[key];
}

const AVATAR_TONES = 6;

/** A stable colour for a member's initial, from their handle. */
export function avatarTone(handle: string): number {
  let hash = 0;
  for (const ch of handle) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return hash % AVATAR_TONES;
}

/** "2 December 2026". */
export function longDate(date: Date): string {
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

export type FilmPageParams = { lens?: string | null; tab?: "members" | "critic"; show?: number };

/** A link back to this film page with the given view, keeping only non-default choices. */
export function filmPageHref(slug: string, params: FilmPageParams, hash?: string): string {
  const q = new URLSearchParams();
  if (params.lens) q.set("lens", params.lens);
  if (params.tab === "critic") q.set("tab", "critic");
  if (params.show && params.show > REVIEWS_PAGE) q.set("show", String(params.show));
  const query = q.toString();
  return `/movies/${encodeURIComponent(slug)}${query ? `?${query}` : ""}${hash ? `#${hash}` : ""}`;
}

/** Only TMDB image URLs of the expected shape are drawn (the same rule as posters). */
export function safeTmdbImage(url: string | null | undefined): string | null {
  return url && /^https:\/\/image\.tmdb\.org\/t\/p\/(?:w185|w300|w342|w500|w780|w1280|original)\/[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp)$/.test(url)
    ? url
    : null;
}
