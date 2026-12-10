/**
 * Member badges, worked out from what members actually do. Nothing is stored and
 * nothing is bought: a badge appears when its rule is met and goes when it no longer
 * is (for example after a moderator hides reviews).
 *
 * Badges never change score maths. They decide which reviews and quotes are shown
 * first (`badgeWeight`, `compareReviews`).
 */
import { LENSES, type LensKey } from "./genre-questions";

export const REVIEWER_TIERS = [5, 25, 100] as const;
export const HELPFUL_VOTERS = 25;
export const GENRE_SPECIALIST_REVIEWS = 10;
export const SPOILER_SAFE_REVIEWS = 5;

export type BadgeKey =
  | "critic" | "verified" | "reviewer-5" | "reviewer-25" | "reviewer-100"
  | "helpful" | "genre-specialist" | "spoiler-safe" | "founding";

export type MemberActivity = {
  createdAt: Date;
  /** Set once email verification exists (Step 3); until then nobody is Verified. */
  emailVerifiedAt?: Date | null;
  /** Published critic reviews (EditorialArticle REVIEW, live). */
  publishedCriticReviews: number;
  visibleReviews: number;
  hiddenReviews: number;
  /** Different members, other than the author, who marked any of their visible reviews helpful. */
  helpfulVoters: number;
  /** Visible reviews that at least one other member found helpful, by the lens they were rated under. */
  helpfulReviewsByLens: Partial<Record<LensKey, number>>;
  /** Reports for unmarked spoilers that moderators upheld. */
  upheldSpoilerReports: number;
};

export type BadgeConfig = { foundingUntil: Date | null };

export type BadgeState = {
  key: BadgeKey;
  name: string;
  earned: boolean;
  /** How far towards earning it, when that can be counted. */
  progress: { done: number; of: number } | null;
  /** How it is earned, in one line (for the profile and help page). */
  how: string;
  lens?: LensKey;
};

const progress = (done: number, of: number) => ({ done: Math.max(0, Math.min(done, of)), of });

function bestLens(byLens: MemberActivity["helpfulReviewsByLens"]): [LensKey, number] | null {
  let best: [LensKey, number] | null = null;
  for (const [lens, count] of Object.entries(byLens) as [LensKey, number][]) {
    if (count > 0 && (!best || count > best[1])) best = [lens, count];
  }
  return best;
}

/** Every badge with its state, for the profile's badge shelf. */
export function memberBadges(a: MemberActivity, config: BadgeConfig): BadgeState[] {
  const lens = bestLens(a.helpfulReviewsByLens);
  const specialistName = lens ? `${LENSES[lens[0]].label} specialist` : "Genre specialist";
  const spoilerSafeOpen = a.hiddenReviews === 0 && a.upheldSpoilerReports === 0;
  const badges: BadgeState[] = [
    { key: "critic", name: "FRAMEWISE critic", earned: a.publishedCriticReviews > 0, progress: null, how: "FRAMEWISE staff critics." },
    { key: "verified", name: "Verified", earned: Boolean(a.emailVerifiedAt), progress: null, how: "Confirmed email address." },
    ...REVIEWER_TIERS.map((tier): BadgeState => ({
      key: `reviewer-${tier}` as BadgeKey,
      name: `Reviewer · ${tier}`,
      earned: a.visibleReviews >= tier,
      progress: progress(a.visibleReviews, tier),
      how: `Published ${tier} reviews.`,
    })),
    {
      key: "helpful", name: "Helpful", earned: a.helpfulVoters >= HELPFUL_VOTERS,
      progress: progress(a.helpfulVoters, HELPFUL_VOTERS), how: `${HELPFUL_VOTERS} or more helpful votes from different members.`,
    },
    {
      key: "genre-specialist", name: specialistName, lens: lens?.[0],
      earned: (lens?.[1] ?? 0) >= GENRE_SPECIALIST_REVIEWS,
      progress: progress(lens?.[1] ?? 0, GENRE_SPECIALIST_REVIEWS),
      how: `${GENRE_SPECIALIST_REVIEWS} or more reviews in one genre that others found helpful.`,
    },
    {
      key: "spoiler-safe", name: "Spoiler-safe",
      earned: spoilerSafeOpen && a.visibleReviews >= SPOILER_SAFE_REVIEWS,
      progress: spoilerSafeOpen ? progress(a.visibleReviews, SPOILER_SAFE_REVIEWS) : null,
      how: `${SPOILER_SAFE_REVIEWS} or more reviews, none hidden by moderators and no upheld spoiler reports.`,
    },
    {
      key: "founding", name: "Founding member",
      earned: Boolean(config.foundingUntil && a.createdAt < config.foundingUntil),
      progress: null, how: "Joined in FRAMEWISE's first three months.",
    },
  ];
  return badges;
}

/**
 * The badges shown beside a member's name: earned ones only, and only the highest
 * reviewer tier.
 */
export function earnedBadges(a: MemberActivity, config: BadgeConfig): BadgeState[] {
  const earned = memberBadges(a, config).filter((b) => b.earned);
  const topTier = earned.filter((b) => b.key.startsWith("reviewer-")).pop();
  return earned.filter((b) => !b.key.startsWith("reviewer-") || b === topTier);
}

const WEIGHTS: Record<BadgeKey, number> = {
  critic: 100, "genre-specialist": 30, helpful: 20, "reviewer-100": 20, "reviewer-25": 15, "reviewer-5": 10,
  "spoiler-safe": 5, founding: 5, verified: 2,
};

/**
 * How strongly a reviewer's badges put their review first. A genre specialist counts
 * fully only on films rated under their genre.
 */
export function badgeWeight(badges: readonly BadgeState[], filmLens?: LensKey | null): number {
  return badges.reduce((sum, b) => {
    if (!b.earned) return sum;
    if (b.key === "genre-specialist" && filmLens && b.lens !== filmLens) return sum + 5;
    return sum + WEIGHTS[b.key];
  }, 0);
}

export type RankedReview = { badgeWeight: number; helpfulCount: number; createdAt: Date };

/** Review order on film pages: badge holders, then most helpful, then newest. */
export function compareReviews(a: RankedReview, b: RankedReview) {
  return b.badgeWeight - a.badgeWeight || b.helpfulCount - a.helpfulCount || b.createdAt.getTime() - a.createdAt.getTime();
}

/** FRAMEWISE_FOUNDING_UNTIL (an ISO date). Unset or invalid: nobody gets the badge. */
export function foundingUntilFromEnv(value: string | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}
