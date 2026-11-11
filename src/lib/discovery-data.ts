import "server-only";
import { db } from "@/lib/db";
import { activityScores, recommendFromGenres } from "@/lib/discovery";
import { communityScore } from "@/lib/movie-score";

const recentThreshold = () => new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
const withScores = { ratings: { select: { userId: true, score: true } }, reviews: { select: { userId: true, status: true } } } as const;

export async function discoverLocal() {
  const threshold = recentThreshold();
  const [recentlyAdded, editorPicks, scoreCandidates, recentRatings, recentReviews, recentWatchlists, recentReleases] = await Promise.all([
    db.movie.findMany({ orderBy: { createdAt: "desc" }, take: 8 }),
    db.movie.findMany({ where: { editorPick: true }, orderBy: [{ createdAt: "desc" }], take: 8 }),
    db.movie.findMany({ orderBy: { createdAt: "desc" }, take: 200, include: withScores }),
    db.rating.findMany({ where: { updatedAt: { gte: threshold } }, select: { movieId: true, userId: true }, take: 500 }),
    db.review.findMany({ where: { updatedAt: { gte: threshold }, status: "VISIBLE" }, select: { movieId: true }, take: 500 }),
    db.watchlistEntry.findMany({ where: { createdAt: { gte: threshold } }, select: { movieId: true }, take: 500 }),
    db.movie.findMany({ where: { releaseDate: { lte: new Date(), gte: new Date(Date.now() - 120 * 24 * 60 * 60 * 1000) } }, orderBy: { releaseDate: "desc" }, take: 8 }),
  ]);
  const hidden = await db.review.findMany({ where: { status: "HIDDEN", movieId: { in: recentRatings.map((r) => r.movieId) } }, select: { movieId: true, userId: true } });
  const suppressed = new Set(hidden.map((r) => `${r.movieId}:${r.userId}`));
  const scores = activityScores(recentRatings.filter((r) => !suppressed.has(`${r.movieId}:${r.userId}`)).map((r) => r.movieId), recentReviews.map((r) => r.movieId), recentWatchlists.map((w) => w.movieId));
  const top = scoreCandidates.map((movie) => ({ movie, rating: communityScore(movie.ratings, movie.reviews) }))
    .filter(({ rating }) => rating.count > 0)
    .sort((a, b) => (b.rating.mean ?? 0) - (a.rating.mean ?? 0) || b.rating.count - a.rating.count).slice(0, 8);
  const trendingIds = [...scores].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id]) => id);
  const allTrending = trendingIds.length ? await db.movie.findMany({ where: { id: { in: trendingIds } } }) : [];
  const trendingIndex = new Map(trendingIds.map((id, index) => [id, index]));
  const trending = allTrending.sort((a, b) => (trendingIndex.get(a.id) ?? 999) - (trendingIndex.get(b.id) ?? 999));
  return { recentlyAdded, editorPicks, top, trending, recentReleases };
}

export async function discoverForUser(userId: string) {
  const [ratings, watchlist] = await Promise.all([
    db.rating.findMany({ where: { userId }, select: { movieId: true, score: true, movie: { select: { genres: true } } }, take: 200 }),
    db.watchlistEntry.findMany({ where: { userId }, select: { movieId: true, movie: { select: { genres: true } } }, take: 200 }),
  ]);
  const weights = new Map<string, number>();
  const excluded = new Set<string>();
  for (const r of ratings) {
    excluded.add(r.movieId);
    if (r.score >= 7) for (const genre of r.movie.genres) weights.set(genre, (weights.get(genre) ?? 0) + 2);
  }
  for (const w of watchlist) {
    excluded.add(w.movieId);
    for (const genre of w.movie.genres) weights.set(genre, (weights.get(genre) ?? 0) + 1);
  }
  if (!weights.size) return [];
  const movies = await db.movie.findMany({ where: { genres: { hasSome: [...weights.keys()] }, id: { notIn: [...excluded] } }, take: 120, orderBy: { createdAt: "desc" } });
  return recommendFromGenres(movies, weights, excluded, 8);
}
