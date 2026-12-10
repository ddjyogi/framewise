import "server-only";
import { db } from "@/lib/db";
import { publishedEditorialWhere } from "@/lib/editorial";
import { badgesForMembers } from "@/lib/key-points-data";
import { badgeWeight, compareReviews, type BadgeState } from "@/lib/badges";
import { ASPECTS, defaultLens, LENSES, type LensKey } from "@/lib/genre-questions";
import { keyPoints, type Totals } from "@/lib/key-points";
import { REVIEWS_RANKED, verdictChips } from "@/lib/film-page";

export type MemberReview = {
  id: string;
  userId: string;
  body: string;
  containsSpoilers: boolean;
  createdAt: Date;
  helpfulCount: number;
  viewerFoundHelpful: boolean;
  viewerReported: boolean;
  author: { handle: string; displayName: string | null; avatarUrl: string | null };
  badges: BadgeState[];
  score: number | null;
  /** Up to three topics this member loved or thought missed, from their genre answers. */
  tags: { label: string; tone: "loved" | "nope" }[];
};

/**
 * Visible member reviews of a film in the order the page shows them: badge holders first,
 * then the most helpful, then the newest. Badges are worked out, not stored, so up to
 * REVIEWS_RANKED candidates (most helpful, then newest) are ranked here and only the
 * reviews on screen are loaded in full.
 */
export async function rankedMemberReviews(workId: string, lens: LensKey, viewerId: string | null, show: number) {
  const where = { workId, status: "VISIBLE" as const };
  const [total, candidates] = await Promise.all([
    db.review.count({ where }),
    db.review.findMany({
      where,
      select: { id: true, userId: true, createdAt: true, _count: { select: { helpfulVotes: true } } },
      orderBy: [{ helpfulVotes: { _count: "desc" } }, { createdAt: "desc" }],
      take: REVIEWS_RANKED,
    }),
  ]);
  const badges = await badgesForMembers(candidates.map((c) => c.userId));
  const ranked = candidates
    .map((c) => ({ ...c, badgeWeight: badgeWeight(badges.get(c.userId) ?? [], lens), helpfulCount: c._count.helpfulVotes }))
    .sort(compareReviews)
    .slice(0, show);
  if (!ranked.length) return { total, ranked: candidates.length, reviews: [] as MemberReview[] };

  const ids = ranked.map((r) => r.id);
  const authors = ranked.map((r) => r.userId);
  const [rows, ratings, answers] = await Promise.all([
    db.review.findMany({
      where: { id: { in: ids } },
      select: {
        id: true, userId: true, body: true, containsSpoilers: true, createdAt: true,
        user: { select: { handle: true, displayName: true, avatarUrl: true } },
        helpfulVotes: { where: { userId: viewerId ?? "" }, select: { userId: true } },
        reports: { where: { reporterId: viewerId ?? "" }, select: { id: true } },
      },
    }),
    db.rating.findMany({ where: { workId, userId: { in: authors } }, select: { userId: true, score: true } }),
    db.aspectAnswer.findMany({
      where: { workId, userId: { in: authors }, verdict: { in: ["LOVED", "DIDNT_WORK"] } },
      select: { userId: true, aspect: true, verdict: true },
    }),
  ]);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const scoreBy = new Map(ratings.map((r) => [r.userId, r.score]));
  const lensAspects = new Set(LENSES[lens].aspects);
  const reviews = ranked.flatMap((r): MemberReview[] => {
    const row = byId.get(r.id);
    if (!row) return [];
    const tags = answers
      .filter((a) => a.userId === r.userId && ASPECTS[a.aspect])
      // Topics of the lens the page is showing first, loved before missed.
      .sort((a, b) => Number(lensAspects.has(b.aspect)) - Number(lensAspects.has(a.aspect)) || (a.verdict === "LOVED" ? -1 : 1) - (b.verdict === "LOVED" ? -1 : 1))
      .slice(0, 3)
      .map((a) => ({ label: ASPECTS[a.aspect].label, tone: a.verdict === "LOVED" ? "loved" as const : "nope" as const }));
    return [{
      id: row.id, userId: row.userId, body: row.body, containsSpoilers: row.containsSpoilers, createdAt: row.createdAt,
      helpfulCount: r.helpfulCount, viewerFoundHelpful: row.helpfulVotes.length > 0, viewerReported: row.reports.length > 0,
      author: row.user, badges: badges.get(r.userId) ?? [], score: scoreBy.get(r.userId) ?? null, tags,
    }];
  });
  return { total, ranked: candidates.length, reviews };
}

/** Every live critic review of the film, newest first, for the Critic tab. */
export async function criticReviewsFor(workId: string) {
  return db.editorialArticle.findMany({
    where: { ...publishedEditorialWhere(), workId, type: "REVIEW" },
    select: {
      id: true, slug: true, title: true, excerpt: true, score: true, publishAt: true,
      author: { select: { id: true, handle: true, displayName: true, avatarUrl: true } },
    },
    orderBy: { publishAt: "desc" },
  });
}

/** The newest critic verdicts on other films, with what members loved and missed there. */
export async function moreVerdicts(workId: string, take = 3) {
  const articles = await db.editorialArticle.findMany({
    where: { ...publishedEditorialWhere(), type: "REVIEW", work: { is: { mediaType: "FILM" } }, NOT: { workId } },
    select: {
      id: true, slug: true, title: true, score: true,
      work: { select: { id: true, title: true, releaseYear: true, genres: true, backdropUrl: true, imageUrl: true } },
    },
    orderBy: { publishAt: "desc" },
    take: take * 3,
  });
  // One verdict per film.
  const seen = new Set<string>();
  const picked = articles.filter((a) => a.work && !seen.has(a.work.id) && seen.add(a.work.id)).slice(0, take);
  const totals = picked.length
    ? await db.workAspectTotal.findMany({ where: { workId: { in: picked.map((a) => a.work!.id) } } })
    : [];
  return picked.map((a) => {
    const work = a.work!;
    const own: Record<string, Totals> = Object.fromEntries(
      totals.filter((t) => t.workId === work.id).map((t) => [t.aspect, { loved: t.loved, mixed: t.mixed, didntWork: t.didntWork }]),
    );
    return { ...a, work, chips: verdictChips(keyPoints(LENSES[defaultLens(work.genres)].aspects, own)) };
  });
}
