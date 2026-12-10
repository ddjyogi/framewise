/**
 * Key points: what members (and the critic) thought of each genre question, grouped
 * as Loved, Divided or Didn't land.
 *
 * - Loved: 60% or more said "loved it".
 * - Didn't land: 50% or more said "didn't work".
 * - Divided: everything else.
 * - Fewer than 3 answers: too early to group (shown as a count).
 * - Percentages appear from 10 answers; below that, plain counts ("5 of 8 members").
 * - A question members haven't answered enough is grouped by the critic's answer,
 *   when there is one, and marked as the critic's alone.
 */
import { ASPECTS, type Aspect } from "./genre-questions";

export const GROUP_FROM = 3;
export const PERCENT_FROM = 10;
export const LOVED_AT = 0.6;
export const DIDNT_LAND_AT = 0.5;

export type Verdict = "LOVED" | "MIXED" | "DIDNT_WORK";
export type Totals = { loved: number; mixed: number; didntWork: number };
export type Group = "loved" | "divided" | "didnt-land" | "early";

export type KeyPoint = {
  aspect: Aspect;
  group: Group;
  /** Whose answers decided the group. */
  source: "members" | "critic" | "none";
  totals: Totals;
  total: number;
  showPercent: boolean;
  percent: { loved: number; mixed: number; didntWork: number };
  critic: { verdict: Verdict; note: string | null } | null;
};

export type KeyPointGroups = { loved: KeyPoint[]; divided: KeyPoint[]; didntLand: KeyPoint[]; early: KeyPoint[] };

const EMPTY: Totals = { loved: 0, mixed: 0, didntWork: 0 };
const fmt = (n: number) => n.toLocaleString("en-US");
const pct = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 100) : 0);

export function totalOf(t: Totals) {
  return t.loved + t.mixed + t.didntWork;
}

export function groupForTotals(t: Totals): Group {
  const total = totalOf(t);
  if (total < GROUP_FROM) return "early";
  if (t.loved / total >= LOVED_AT) return "loved";
  if (t.didntWork / total >= DIDNT_LAND_AT) return "didnt-land";
  return "divided";
}

export function groupForVerdict(v: Verdict): Exclude<Group, "early"> {
  return v === "LOVED" ? "loved" : v === "DIDNT_WORK" ? "didnt-land" : "divided";
}

export function keyPoint(
  aspectKey: string,
  totals: Totals | undefined,
  critic?: { verdict: Verdict; note?: string | null } | null,
): KeyPoint {
  const aspect = ASPECTS[aspectKey];
  if (!aspect) throw new Error(`Unknown aspect: ${aspectKey}`);
  const t = totals ?? EMPTY;
  const total = totalOf(t);
  let group = groupForTotals(t);
  let source: KeyPoint["source"] = group === "early" ? "none" : "members";
  if (group === "early" && critic) {
    group = groupForVerdict(critic.verdict);
    source = "critic";
  }
  return {
    aspect,
    group,
    source,
    totals: t,
    total,
    showPercent: total >= PERCENT_FROM,
    percent: { loved: pct(t.loved, total), mixed: pct(t.mixed, total), didntWork: pct(t.didntWork, total) },
    critic: critic ? { verdict: critic.verdict, note: critic.note ?? null } : null,
  };
}

/**
 * Groups a lens's questions. Within a group the strongest come first: by share of
 * "loved it" (Loved), "didn't work" (Didn't land) or number of answers (Divided).
 */
export function keyPoints(
  aspectKeys: readonly string[],
  totals: Readonly<Record<string, Totals>>,
  critic: Readonly<Record<string, { verdict: Verdict; note?: string | null }>> = {},
): KeyPointGroups {
  const points = aspectKeys.map((key) => keyPoint(key, totals[key], critic[key] ?? null));
  const by = (g: Group) => points.filter((p) => p.group === g);
  const share = (p: KeyPoint, k: keyof Totals) => (p.total ? p.totals[k] / p.total : 0);
  const memberFirst = (a: KeyPoint, b: KeyPoint) => Number(b.source === "members") - Number(a.source === "members");
  return {
    loved: by("loved").sort((a, b) => memberFirst(a, b) || share(b, "loved") - share(a, "loved") || b.total - a.total),
    divided: by("divided").sort((a, b) => memberFirst(a, b) || b.total - a.total),
    didntLand: by("didnt-land").sort((a, b) => memberFirst(a, b) || share(b, "didntWork") - share(a, "didntWork") || b.total - a.total),
    early: by("early"),
  };
}

/** The line under a topic: "88% of 960 members", "5 of 8 members", "47% loved · 29% not, of 880". */
export function statText(p: KeyPoint): string {
  const { totals: t, total: n, percent: q } = p;
  if (p.source === "critic") return `Critic: ${p.critic?.verdict === "LOVED" ? "loved" : p.critic?.verdict === "MIXED" ? "mixed" : "didn't work"}`;
  if (n === 0) return "No answers yet";
  if (p.group === "early") return `${n} answer${n === 1 ? "" : "s"}`;
  if (p.showPercent) {
    if (p.group === "loved") return `${q.loved}% of ${fmt(n)} members`;
    if (p.group === "didnt-land") return `${q.didntWork}% say it didn't work, of ${fmt(n)}`;
    return `${q.loved}% loved · ${q.didntWork}% not, of ${fmt(n)}`;
  }
  if (p.group === "loved") return `${t.loved} of ${n} members`;
  if (p.group === "didnt-land") return `${t.didntWork} of ${n} members`;
  return `${t.loved} loved · ${t.didntWork} not, of ${n}`;
}

/** "critic agrees", "critic loved it", "critic is mixed", "critic says it didn't work". */
export function criticText(p: KeyPoint): string | null {
  if (!p.critic || p.source === "critic") return null;
  if (groupForVerdict(p.critic.verdict) === p.group) return "critic agrees";
  return p.critic.verdict === "LOVED" ? "critic loved it" : p.critic.verdict === "MIXED" ? "critic is mixed" : "critic says it didn't work";
}

function list(items: string[]) {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * One plain sentence from members' groups, e.g. "Members loved the action, the
 * performances and the villain. The tension divided them, and the story didn't land."
 * Critic-only and early topics are left out. Null when nothing is grouped yet.
 */
export function summarySentence(groups: KeyPointGroups, max = 3): string | null {
  const phrases = (ps: KeyPoint[], n: number) => ps.filter((p) => p.source === "members").slice(0, n).map((p) => p.aspect.phrase);
  const loved = phrases(groups.loved, max);
  const divided = phrases(groups.divided, Math.min(2, max));
  const missed = phrases(groups.didntLand, Math.min(2, max));
  const sentences: string[] = [];
  if (loved.length) sentences.push(`Members loved ${list(loved)}.`);
  const rest: string[] = [];
  if (divided.length) rest.push(`${list(divided)} divided them`);
  if (missed.length) rest.push(`${list(missed)} didn't land`);
  if (rest.length) sentences.push(`${cap(rest.join(", and "))}.`);
  if (!loved.length && rest.length) sentences[0] = sentences[0].replace(/divided them/, "divided members");
  return sentences.length ? sentences.join(" ") : null;
}

/** "84% say it met or beat their expectations", once 10 members have answered. */
export function expectationShare(beat: number, met: number, fellShort: number) {
  const total = beat + met + fellShort;
  return { total, metOrBeat: beat + met, percent: pct(beat + met, total), showPercent: total >= PERCENT_FROM };
}
