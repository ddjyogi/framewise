/** Public scores exclude ratings from authors whose review was moderator-hidden. */
export type RatingForScore = { userId: string; score: number };
export type ReviewForScore = { userId: string; status: "VISIBLE" | "HIDDEN" };

export function communityScore(ratings: readonly RatingForScore[], reviews: readonly ReviewForScore[]) {
  const suppressed = new Set(reviews.filter((r) => r.status === "HIDDEN").map((r) => r.userId));
  const eligible = ratings.filter((r) => !suppressed.has(r.userId));
  return {
    count: eligible.length,
    mean: eligible.length > 0 ? eligible.reduce((sum, r) => sum + r.score, 0) / eligible.length : null,
  };
}
