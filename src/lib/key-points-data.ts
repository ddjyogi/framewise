import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { publishedEditorialWhere } from "@/lib/editorial";
import { criticAverage, framewiseScore } from "@/lib/framewise-score";
import { defaultLens, isLensKey, LENSES, lensesForGenres, resolveLens, type LensKey } from "@/lib/genre-questions";
import { expectationShare, keyPoints, summarySentence, type Group, type KeyPointGroups, type Totals, type Verdict } from "@/lib/key-points";
import { badgeWeight, earnedBadges, foundingUntilFromEnv, memberBadges, type BadgeConfig, type BadgeState, type MemberActivity } from "@/lib/badges";

export function badgeConfig(): BadgeConfig {
  return { foundingUntil: foundingUntilFromEnv(process.env.FRAMEWISE_FOUNDING_UNTIL) };
}

type WorkForScore = { id: string; ratingCount: number; ratingSum: number };

/** The film's live critic review (newest), with the critic's genre answers. */
export async function liveCriticReview(workId: string) {
  return db.editorialArticle.findFirst({
    where: { workId, type: "REVIEW", ...publishedEditorialWhere() },
    orderBy: { publishAt: "desc" },
    select: {
      id: true, slug: true, title: true, excerpt: true, score: true, lens: true, publishAt: true,
      author: { select: { id: true, handle: true, displayName: true } },
      aspectAnswers: { select: { aspect: true, verdict: true, note: true } },
    },
  });
}

/** One FRAMEWISE score from live critic reviews and the stored member totals. */
export async function filmScore(work: WorkForScore) {
  const critics = await db.editorialArticle.findMany({
    where: { workId: work.id, type: "REVIEW", ...publishedEditorialWhere() },
    select: { score: true },
  });
  return framewiseScore(criticAverage(critics.map((c) => c.score)), {
    count: work.ratingCount,
    mean: work.ratingCount > 0 ? work.ratingSum / work.ratingCount : null,
  });
}

/** Everything badges are worked out from, for many members at once. */
export async function memberActivities(userIds: readonly string[]): Promise<Map<string, MemberActivity>> {
  const ids = [...new Set(userIds)];
  const out = new Map<string, MemberActivity>();
  if (!ids.length) return out;
  const [users, critics, reviews, voters, helpfulReviews, spoilerReports] = await Promise.all([
    db.user.findMany({ where: { id: { in: ids } }, select: { id: true, createdAt: true } }),
    db.editorialArticle.groupBy({
      by: ["authorId"], where: { authorId: { in: ids }, type: "REVIEW", ...publishedEditorialWhere() }, _count: { _all: true },
    }),
    db.review.groupBy({ by: ["userId", "status"], where: { userId: { in: ids } }, _count: { _all: true } }),
    db.$queryRaw<{ userId: string; voters: bigint }[]>(Prisma.sql`
      SELECT r."userId", COUNT(DISTINCT v."userId") AS voters
      FROM "ReviewHelpfulVote" v JOIN "Review" r ON r."id" = v."reviewId"
      WHERE r."userId" IN (${Prisma.join(ids)}) AND r."status" = 'VISIBLE' AND v."userId" <> r."userId"
      GROUP BY r."userId"`),
    db.$queryRaw<{ userId: string; genres: string[]; lens: string | null }[]>(Prisma.sql`
      SELECT r."userId", w."genres", rt."lens"
      FROM "Review" r
      JOIN "Work" w ON w."id" = r."workId"
      LEFT JOIN "Rating" rt ON rt."userId" = r."userId" AND rt."workId" = r."workId"
      WHERE r."userId" IN (${Prisma.join(ids)}) AND r."status" = 'VISIBLE'
        AND EXISTS (SELECT 1 FROM "ReviewHelpfulVote" v WHERE v."reviewId" = r."id" AND v."userId" <> r."userId")`),
    db.reviewReport.findMany({
      where: { reason: "SPOILERS_NOT_MARKED", status: "RESOLVED", review: { userId: { in: ids } } },
      select: { review: { select: { userId: true } } },
    }),
  ]);
  for (const u of users) {
    out.set(u.id, {
      createdAt: u.createdAt, emailVerifiedAt: null, publishedCriticReviews: 0, visibleReviews: 0, hiddenReviews: 0,
      helpfulVoters: 0, helpfulReviewsByLens: {}, upheldSpoilerReports: 0,
    });
  }
  for (const c of critics) { const a = out.get(c.authorId); if (a) a.publishedCriticReviews = c._count._all; }
  for (const r of reviews) {
    const a = out.get(r.userId);
    if (!a) continue;
    if (r.status === "VISIBLE") a.visibleReviews = r._count._all; else a.hiddenReviews = r._count._all;
  }
  for (const v of voters) { const a = out.get(v.userId); if (a) a.helpfulVoters = Number(v.voters); }
  for (const h of helpfulReviews) {
    const a = out.get(h.userId);
    if (!a) continue;
    const lens: LensKey = h.lens && isLensKey(h.lens) ? h.lens : defaultLens(h.genres);
    a.helpfulReviewsByLens[lens] = (a.helpfulReviewsByLens[lens] ?? 0) + 1;
  }
  for (const s of spoilerReports) { const a = out.get(s.review.userId); if (a) a.upheldSpoilerReports += 1; }
  return out;
}

/** Earned badges (beside names) for many members at once. */
export async function badgesForMembers(userIds: readonly string[]): Promise<Map<string, BadgeState[]>> {
  const config = badgeConfig();
  const activity = await memberActivities(userIds);
  return new Map([...activity].map(([id, a]) => [id, earnedBadges(a, config)]));
}

/** Every badge with progress, for one member's profile. */
export async function profileBadges(userId: string): Promise<BadgeState[] | null> {
  const activity = (await memberActivities([userId])).get(userId);
  return activity ? memberBadges(activity, badgeConfig()) : null;
}

export type Quote = { aspect: string; verdict: Verdict; text: string; handle: string };

const PREFERRED: Record<Exclude<Group, "early">, Verdict> = { loved: "LOVED", divided: "MIXED", "didnt-land": "DIDNT_WORK" };

/**
 * One member note per topic, chosen to match how the topic was grouped. Spoiler notes
 * and notes from members whose review here is hidden are never used. Badge holders
 * come first, then members whose reviews others found helpful, then the newest.
 */
async function quotesFor(workId: string, lens: LensKey, groups: KeyPointGroups): Promise<Record<string, Quote>> {
  const points = [...groups.loved, ...groups.divided, ...groups.didntLand].filter((p) => p.source === "members");
  if (!points.length) return {};
  const rows = await db.aspectAnswer.findMany({
    where: {
      workId, aspect: { in: points.map((p) => p.aspect.key) }, note: { not: null }, noteSpoiler: false,
      user: { reviews: { none: { workId, status: "HIDDEN" } } },
    },
    select: { aspect: true, verdict: true, note: true, updatedAt: true, user: { select: { id: true, handle: true } } },
    orderBy: { updatedAt: "desc" },
    take: 300,
  });
  const activity = await memberActivities(rows.map((r) => r.user.id));
  const config = badgeConfig();
  const rank = (userId: string) => {
    const a = activity.get(userId);
    return a ? badgeWeight(earnedBadges(a, config), lens) * 1000 + a.helpfulVoters : 0;
  };
  const out: Record<string, Quote> = {};
  for (const p of points) {
    const want = PREFERRED[p.group as Exclude<Group, "early">];
    const candidates = rows.filter((r) => r.aspect === p.aspect.key && r.note);
    const pool = candidates.filter((r) => r.verdict === want);
    const pick = (pool.length ? pool : p.group === "divided" ? candidates : [])
      .map((r) => ({ r, score: rank(r.user.id) }))
      .sort((a, b) => b.score - a.score || b.r.updatedAt.getTime() - a.r.updatedAt.getTime())[0]?.r;
    if (pick?.note) out[p.aspect.key] = { aspect: p.aspect.key, verdict: pick.verdict, text: pick.note, handle: pick.user.handle };
  }
  return out;
}

type WorkForKeyPoints = { id: string; genres: string[]; expectBeat: number; expectMet: number; expectFellShort: number };

/** What people think of a film, judged under one of its genres. */
export async function filmKeyPoints(work: WorkForKeyPoints, chosenLens?: string | null) {
  const lens = resolveLens(work.genres, chosenLens);
  const keys = LENSES[lens].aspects;
  const [totalRows, critic] = await Promise.all([
    db.workAspectTotal.findMany({ where: { workId: work.id, aspect: { in: [...keys] } } }),
    liveCriticReview(work.id),
  ]);
  const totals: Record<string, Totals> = Object.fromEntries(
    totalRows.map((t) => [t.aspect, { loved: t.loved, mixed: t.mixed, didntWork: t.didntWork }]),
  );
  const criticAnswers = Object.fromEntries((critic?.aspectAnswers ?? []).map((a) => [a.aspect, { verdict: a.verdict, note: a.note }]));
  const groups = keyPoints(keys, totals, criticAnswers);
  return {
    lens,
    lenses: lensesForGenres(work.genres),
    groups,
    summary: summarySentence(groups),
    expectations: expectationShare(work.expectBeat, work.expectMet, work.expectFellShort),
    quotes: await quotesFor(work.id, lens, groups),
    critic,
  };
}

/** A member's own answers for a film, to resume the rating flow where they left off. */
export async function myFilmAnswers(userId: string, workId: string) {
  const [rating, answers] = await Promise.all([
    db.rating.findUnique({ where: { userId_workId: { userId, workId } }, select: { score: true, lens: true, expectation: true } }),
    db.aspectAnswer.findMany({ where: { userId, workId }, select: { aspect: true, verdict: true, note: true, noteSpoiler: true } }),
  ]);
  return { rating, answers };
}
