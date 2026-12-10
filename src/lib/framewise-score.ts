/**
 * The FRAMEWISE score: one number per film, blended from the critic's score and the
 * members' score.
 *
 * - Critics carry most of the weight at first. Members' share is half of
 *   (member ratings ÷ 50), so it grows with every rating and is equal (50%) from
 *   50 member ratings.
 * - No critic review yet: the score is the members' score, from 3 ratings.
 * - Fewer than 3 member ratings and no critic review: no score.
 *
 * Both inputs are on the same 1–10 scale. Member numbers come from the stored work
 * totals, which already leave out members whose review a moderator hid.
 */

export const MEMBERS_EQUAL_AT = 50;
export const MIN_MEMBER_RATINGS_ALONE = 3;

export type Average = { count: number; mean: number | null };

export type FramewiseScore =
  | { kind: "none"; ratingsNeeded: number; critic: Average; members: Average }
  | {
      kind: "critic" | "members" | "blend";
      value: number;
      /** Members' share of the score, 0 to 0.5 (1 when there is no critic review). */
      memberShare: number;
      critic: Average;
      members: Average;
    };

const round1 = (n: number) => Math.round(n * 10) / 10;

const usable = (a: Average) => a.count > 0 && a.mean !== null && Number.isFinite(a.mean);

/** Members' share of the blend: half of (ratings ÷ 50), capped at an equal 50%. */
export function memberShare(memberCount: number) {
  if (!(memberCount > 0)) return 0;
  return 0.5 * Math.min(1, memberCount / MEMBERS_EQUAL_AT);
}

export function framewiseScore(critic: Average, members: Average): FramewiseScore {
  if (usable(critic)) {
    const share = usable(members) ? memberShare(members.count) : 0;
    const value = critic.mean! * (1 - share) + (share > 0 ? members.mean! * share : 0);
    return { kind: share > 0 ? "blend" : "critic", value: round1(value), memberShare: share, critic, members };
  }
  if (usable(members) && members.count >= MIN_MEMBER_RATINGS_ALONE) {
    return { kind: "members", value: round1(members.mean!), memberShare: 1, critic, members };
  }
  return { kind: "none", ratingsNeeded: MIN_MEMBER_RATINGS_ALONE - Math.max(0, members.count), critic, members };
}

/** Average of published critic scores (whole numbers 1–10); invalid values are ignored. */
export function criticAverage(scores: readonly (number | null)[]): Average {
  const valid = scores.filter((s): s is number => typeof s === "number" && Number.isInteger(s) && s >= 1 && s <= 10);
  return { count: valid.length, mean: valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : null };
}
