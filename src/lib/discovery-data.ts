import "server-only";
import { db } from "@/lib/db";
import { activityScores, recommendFromGenres } from "@/lib/discovery";
import { filmInclude, filmWhere, storedScore, toFilm } from "@/lib/film";

const recentThreshold = () => new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
const onFilm = { work: { mediaType: "FILM" } } as const;

export async function discoverLocal() {
  const threshold = recentThreshold();
  const [recentlyAdded, editorPicks, rated, recentRatings, recentReviews, recentWatchlists, recentReleases] = await Promise.all([
    db.work.findMany({ where: filmWhere(), include: filmInclude, orderBy: { createdAt: "desc" }, take: 8 }),
    db.work.findMany({ where: filmWhere({ editorPick: true }), include: filmInclude, orderBy: [{ createdAt: "desc" }], take: 8 }),
    // Scores are kept on each film by the database, so no ratings need loading here.
    db.work.findMany({ where: filmWhere({ ratingCount: { gt: 0 } }), include: filmInclude, orderBy: [{ ratingCount: "desc" }, { createdAt: "desc" }], take: 200 }),
    db.rating.findMany({ where: { updatedAt: { gte: threshold }, ...onFilm }, select: { workId: true, userId: true }, take: 500 }),
    db.review.findMany({ where: { updatedAt: { gte: threshold }, status: "VISIBLE", ...onFilm }, select: { workId: true }, take: 500 }),
    db.libraryEntry.findMany({ where: { createdAt: { gte: threshold }, ...onFilm }, select: { workId: true }, take: 500 }),
    db.work.findMany({ where: filmWhere({ releaseDate: { lte: new Date(), gte: new Date(Date.now() - 120 * 24 * 60 * 60 * 1000) } }), include: filmInclude, orderBy: { releaseDate: "desc" }, take: 8 }),
  ]);
  const hidden = await db.review.findMany({ where: { status: "HIDDEN", workId: { in: recentRatings.map((r) => r.workId) } }, select: { workId: true, userId: true } });
  const suppressed = new Set(hidden.map((r) => `${r.workId}:${r.userId}`));
  const scores = activityScores(recentRatings.filter((r) => !suppressed.has(`${r.workId}:${r.userId}`)).map((r) => r.workId), recentReviews.map((r) => r.workId), recentWatchlists.map((w) => w.workId));
  const top = rated.map((work) => ({ movie: toFilm(work), rating: storedScore(work) }))
    .filter(({ rating }) => rating.count > 0)
    .sort((a, b) => (b.rating.mean ?? 0) - (a.rating.mean ?? 0) || b.rating.count - a.rating.count).slice(0, 8);
  const trendingIds = [...scores].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id]) => id);
  const allTrending = trendingIds.length ? await db.work.findMany({ where: filmWhere({ id: { in: trendingIds } }), include: filmInclude }) : [];
  const trendingIndex = new Map(trendingIds.map((id, index) => [id, index]));
  const trending = allTrending.map(toFilm).sort((a, b) => (trendingIndex.get(a.id) ?? 999) - (trendingIndex.get(b.id) ?? 999));
  return {
    recentlyAdded: recentlyAdded.map(toFilm),
    editorPicks: editorPicks.map(toFilm),
    top,
    trending,
    recentReleases: recentReleases.map(toFilm),
  };
}

export async function discoverForUser(userId: string) {
  const [ratings, watchlist] = await Promise.all([
    db.rating.findMany({ where: { userId, ...onFilm }, select: { workId: true, score: true, work: { select: { genres: true } } }, take: 200 }),
    db.libraryEntry.findMany({ where: { userId, ...onFilm }, select: { workId: true, work: { select: { genres: true } } }, take: 200 }),
  ]);
  const weights = new Map<string, number>();
  const excluded = new Set<string>();
  for (const r of ratings) {
    excluded.add(r.workId);
    if (r.score >= 7) for (const genre of r.work.genres) weights.set(genre, (weights.get(genre) ?? 0) + 2);
  }
  for (const w of watchlist) {
    excluded.add(w.workId);
    for (const genre of w.work.genres) weights.set(genre, (weights.get(genre) ?? 0) + 1);
  }
  if (!weights.size) return [];
  const works = await db.work.findMany({ where: filmWhere({ genres: { hasSome: [...weights.keys()] }, id: { notIn: [...excluded] } }), include: filmInclude, take: 120, orderBy: { createdAt: "desc" } });
  return recommendFromGenres(works.map(toFilm), weights, excluded, 8);
}
