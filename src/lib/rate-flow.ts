/**
 * The rating flow (Step 2.3 part 3): which step to show, what each question says and
 * which badge a member is closest to. Plain functions, no database, all unit-tested.
 *
 * Steps live in the address (/movies/<slug>/rate?step=…), so every step is a normal page
 * that works without scripts, survives a reload and can be shared.
 */
import { ASPECTS, aspectsForLens, LENSES, type Aspect, type LensKey } from "./genre-questions";
import { GENRE_SPECIALIST_REVIEWS, HELPFUL_VOTERS, REVIEWER_TIERS, type MemberActivity } from "./badges";
import type { IconName } from "./site-nav";

export const SCORE_WORDS: Record<number, string> = {
  1: "Awful", 2: "Very poor", 3: "Poor", 4: "Weak", 5: "Average",
  6: "Decent", 7: "Good", 8: "Very good", 9: "Excellent", 10: "Masterpiece",
};

/** "8 · Very good". */
export function scoreLabel(score: number): string {
  return `${score} · ${SCORE_WORDS[score] ?? ""}`.trim();
}

export type Verdict = "LOVED" | "MIXED" | "DIDNT_WORK";
export type ExpectationValue = "BEAT" | "MET" | "FELL_SHORT";

export const VERDICT_OPTIONS: { value: Verdict; label: string; icon: IconName; tone: "loved" | "divided" | "nope" }[] = [
  { value: "LOVED", label: "Loved it", icon: "heart", tone: "loved" },
  { value: "MIXED", label: "Mixed", icon: "split", tone: "divided" },
  { value: "DIDNT_WORK", label: "Didn't work", icon: "thumbDown", tone: "nope" },
];

export const EXPECTATION_OPTIONS: { value: ExpectationValue; label: string; tone: "loved" | "divided" | "nope" }[] = [
  { value: "BEAT", label: "Better than I expected", tone: "loved" },
  { value: "MET", label: "About what I expected", tone: "divided" },
  { value: "FELL_SHORT", label: "Worse than I expected", tone: "nope" },
];

export type FlowQuestion =
  | { kind: "aspect"; aspect: Aspect }
  | { kind: "expectation"; question: string; hint: string };

/** The lens's questions, one at a time, then how it compared with expectations. */
export function flowQuestions(lens: LensKey): FlowQuestion[] {
  return [
    ...aspectsForLens(lens).map((aspect): FlowQuestion => ({ kind: "aspect", aspect })),
    { kind: "expectation", question: "How did it compare with what you expected?", hint: "Trailers, reviews, word of mouth: did it live up to it?" },
  ];
}

export type FlowStep = { kind: "score" } | { kind: "saved" } | { kind: "question"; n: number } | { kind: "done" };

/** Reads ?step= and ?n=; anything unexpected starts at the score. */
export function parseFlowStep(params: { step?: unknown; n?: unknown }, questionCount: number): FlowStep {
  if (params.step === "saved") return { kind: "saved" };
  if (params.step === "done") return { kind: "done" };
  if (params.step === "q") {
    const n = typeof params.n === "string" && /^\d{1,2}$/.test(params.n) ? Number(params.n) : 1;
    return n >= 1 && n <= questionCount ? { kind: "question", n } : { kind: "question", n: 1 };
  }
  return { kind: "score" };
}

/** The address of a step of the flow. */
export function flowHref(slug: string, step: FlowStep, extra?: { error?: string }): string {
  const q = new URLSearchParams();
  if (step.kind === "saved") q.set("step", "saved");
  if (step.kind === "done") q.set("step", "done");
  if (step.kind === "question") { q.set("step", "q"); q.set("n", String(step.n)); }
  if (extra?.error) q.set("error", extra.error);
  const query = q.toString();
  return `/movies/${encodeURIComponent(slug)}/rate${query ? `?${query}` : ""}`;
}

/** Where Next and Skip go from question n. */
export function afterQuestion(n: number, questionCount: number): FlowStep {
  return n >= questionCount ? { kind: "done" } : { kind: "question", n: n + 1 };
}

export type NextBadge = { kind: "reviewer" | "specialist" | "helpful"; name: string; done: number; of: number; message: string };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * The badge a member is closest to, for the "what it earned" step. Picks the one with the
 * most progress; on a tie, the one with the fewest steps left. Null once all are earned.
 */
export function nextBadge(a: MemberActivity, lens: LensKey): NextBadge | null {
  const lensName = LENSES[lens].label;
  const candidates: (NextBadge & { left: number })[] = [];
  const tier = REVIEWER_TIERS.find((t) => a.visibleReviews < t);
  if (tier) {
    const left = tier - a.visibleReviews;
    candidates.push({
      kind: "reviewer", name: `Reviewer · ${tier}`, done: a.visibleReviews, of: tier, left,
      message: `${plural(left, "more review", "more reviews")} and you earn Reviewer · ${tier}.`,
    });
  }
  const inLens = a.helpfulReviewsByLens[lens] ?? 0;
  if (inLens < GENRE_SPECIALIST_REVIEWS) {
    const left = GENRE_SPECIALIST_REVIEWS - inLens;
    candidates.push({
      kind: "specialist", name: `${lensName} specialist`, done: inLens, of: GENRE_SPECIALIST_REVIEWS, left,
      message: `${plural(left, `more helpful ${lensName.toLowerCase()} review`, `more helpful ${lensName.toLowerCase()} reviews`)} and you earn ${lensName} specialist.`,
    });
  }
  if (a.helpfulVoters < HELPFUL_VOTERS) {
    const left = HELPFUL_VOTERS - a.helpfulVoters;
    candidates.push({
      kind: "helpful", name: "Helpful", done: a.helpfulVoters, of: HELPFUL_VOTERS, left,
      message: `${plural(left, "more member", "more members")} finding your reviews helpful and you earn Helpful.`,
    });
  }
  if (!candidates.length) return null;
  candidates.sort((x, y) => y.done / y.of - x.done / x.of || x.left - y.left);
  const best = candidates[0];
  return { kind: best.kind, name: best.name, done: best.done, of: best.of, message: best.message };
}

/** "Action scenes: loved it" chips for the last step and the film page. */
export function answerChips(answers: readonly { aspect: string; verdict: Verdict }[], lens: LensKey) {
  const order: readonly string[] = LENSES[lens].aspects;
  const rank = (key: string) => (order.includes(key) ? order.indexOf(key) : order.length);
  return [...answers]
    .filter((a) => ASPECTS[a.aspect])
    .sort((x, y) => rank(x.aspect) - rank(y.aspect))
    .map((a) => {
      const option = VERDICT_OPTIONS.find((o) => o.value === a.verdict)!;
      return { key: a.aspect, text: `${ASPECTS[a.aspect].label}: ${option.label.toLowerCase()}`, tone: option.tone };
    });
}
