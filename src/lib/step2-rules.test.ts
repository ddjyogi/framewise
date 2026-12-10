import { describe, expect, it } from "vitest";
import { criticAverage, framewiseScore, memberShare } from "./framewise-score";
import {
  criticText, expectationShare, groupForTotals, keyPoint, keyPoints, statText, summarySentence,
} from "./key-points";
import {
  badgeWeight, compareReviews, earnedBadges, foundingUntilFromEnv, memberBadges, type MemberActivity,
} from "./badges";
import { DEFAULT_THEME, parseTheme, preferenceFromTheme, resolveTheme } from "./theme";

describe("FRAMEWISE score", () => {
  it("grows the members' share to an equal half at 50 ratings", () => {
    expect(memberShare(0)).toBe(0);
    expect(memberShare(10)).toBeCloseTo(0.1);
    expect(memberShare(25)).toBeCloseTo(0.25);
    expect(memberShare(50)).toBe(0.5);
    expect(memberShare(1240)).toBe(0.5);
  });

  it("blends critic 8 with members 7.4 from 1,240 ratings into 7.7", () => {
    const s = framewiseScore({ count: 1, mean: 8 }, { count: 1240, mean: 7.4 });
    expect(s).toMatchObject({ kind: "blend", value: 7.7, memberShare: 0.5 });
  });

  it("leans on the critic while members are few", () => {
    const s = framewiseScore({ count: 1, mean: 9 }, { count: 5, mean: 5 });
    expect(s.kind).toBe("blend");
    if (s.kind !== "none") expect(s.value).toBe(8.8);
  });

  it("uses the critic alone when no member has rated", () => {
    expect(framewiseScore({ count: 1, mean: 8 }, { count: 0, mean: null })).toMatchObject({ kind: "critic", value: 8 });
  });

  it("uses members alone from 3 ratings when there is no critic review", () => {
    expect(framewiseScore({ count: 0, mean: null }, { count: 14, mean: 7.857 })).toMatchObject({ kind: "members", value: 7.9 });
    expect(framewiseScore({ count: 0, mean: null }, { count: 2, mean: 9 })).toMatchObject({ kind: "none", ratingsNeeded: 1 });
    expect(framewiseScore({ count: 0, mean: null }, { count: 0, mean: null })).toMatchObject({ kind: "none", ratingsNeeded: 3 });
  });

  it("averages only valid critic scores", () => {
    expect(criticAverage([8, null, 11, 6.5, 6])).toEqual({ count: 2, mean: 7 });
    expect(criticAverage([])).toEqual({ count: 0, mean: null });
  });
});

describe("key points", () => {
  const t = (loved: number, mixed: number, didntWork: number) => ({ loved, mixed, didntWork });

  it("groups by the agreed thresholds", () => {
    expect(groupForTotals(t(845, 77, 38))).toBe("loved");
    expect(groupForTotals(t(6, 4, 0))).toBe("loved");
    expect(groupForTotals(t(5, 4, 1))).toBe("divided");
    expect(groupForTotals(t(168, 218, 604))).toBe("didnt-land");
    expect(groupForTotals(t(1, 2, 5))).toBe("didnt-land");
    expect(groupForTotals(t(414, 211, 255))).toBe("divided");
    expect(groupForTotals(t(1, 0, 1))).toBe("early");
  });

  it("shows percentages from 10 answers and counts below", () => {
    expect(statText(keyPoint("action-scenes", t(845, 77, 38)))).toBe("88% of 960 members");
    expect(statText(keyPoint("story", t(168, 218, 604)))).toBe("61% say it didn't work, of 990");
    expect(statText(keyPoint("tension", t(414, 211, 255)))).toBe("47% loved · 29% not, of 880");
    expect(statText(keyPoint("villain", t(1, 2, 5)))).toBe("5 of 8 members");
    expect(statText(keyPoint("villain", t(0, 1, 0)))).toBe("1 answer");
    expect(statText(keyPoint("villain", undefined))).toBe("No answers yet");
  });

  it("falls back to the critic's answer, and says so, when members are too few", () => {
    const p = keyPoint("ideas", t(1, 0, 0), { verdict: "LOVED" });
    expect(p).toMatchObject({ group: "loved", source: "critic" });
    expect(statText(p)).toBe("Critic: loved");
    expect(criticText(p)).toBeNull();
  });

  it("compares the critic with members", () => {
    expect(criticText(keyPoint("action-scenes", t(845, 77, 38), { verdict: "LOVED" }))).toBe("critic agrees");
    expect(criticText(keyPoint("tension", t(414, 211, 255), { verdict: "LOVED" }))).toBe("critic loved it");
    expect(criticText(keyPoint("story", t(168, 218, 604), { verdict: "MIXED" }))).toBe("critic is mixed");
  });

  it("orders groups strongest first and writes the summary sentence", () => {
    const groups = keyPoints(
      ["action-scenes", "fights-stunts", "tension", "villain", "story", "performances"],
      {
        "action-scenes": t(845, 77, 38), performances: t(848, 121, 41), villain: t(687, 122, 61),
        "fights-stunts": t(326, 160, 154), tension: t(414, 211, 255), story: t(168, 218, 604),
      },
    );
    expect(groups.loved.map((p) => p.aspect.key)).toEqual(["action-scenes", "performances", "villain"]);
    expect(groups.divided.map((p) => p.aspect.key)).toEqual(["tension", "fights-stunts"]);
    expect(groups.didntLand.map((p) => p.aspect.key)).toEqual(["story"]);
    expect(summarySentence(groups)).toBe(
      "Members loved the action, the performances and the villain. The tension and the fights divided them, and the story didn't land.",
    );
  });

  it("has no summary before anything is grouped", () => {
    expect(summarySentence(keyPoints(["story"], { story: t(1, 0, 0) }))).toBeNull();
    expect(summarySentence(keyPoints(["story"], { story: t(3, 3, 3) }))).toBe("The story divided members.");
  });

  it("works out the expectations line", () => {
    expect(expectationShare(400, 642, 198)).toEqual({ total: 1240, metOrBeat: 1042, percent: 84, showPercent: true });
    expect(expectationShare(1, 2, 0).showPercent).toBe(false);
  });
});

describe("badges", () => {
  const base: MemberActivity = {
    createdAt: new Date("2026-03-01"), emailVerifiedAt: null, publishedCriticReviews: 0,
    visibleReviews: 12, hiddenReviews: 0, helpfulVoters: 18, helpfulReviewsByLens: { action: 7, thriller: 2 },
    upheldSpoilerReports: 0,
  };
  const config = { foundingUntil: new Date("2026-06-01") };

  it("matches the profile design for @ana_m", () => {
    const byKey = Object.fromEntries(memberBadges(base, config).map((b) => [b.key, b]));
    expect(byKey["reviewer-5"].earned).toBe(true);
    expect(byKey["reviewer-25"]).toMatchObject({ earned: false, progress: { done: 12, of: 25 } });
    expect(byKey["reviewer-100"].progress).toEqual({ done: 12, of: 100 });
    expect(byKey.helpful).toMatchObject({ earned: false, progress: { done: 18, of: 25 } });
    expect(byKey["genre-specialist"]).toMatchObject({ name: "Action specialist", earned: false, progress: { done: 7, of: 10 } });
    expect(byKey["spoiler-safe"].earned).toBe(true);
    expect(byKey.founding.earned).toBe(true);
    expect(byKey.verified.earned).toBe(false);
  });

  it("shows only the top reviewer tier beside a name", () => {
    const names = earnedBadges({ ...base, visibleReviews: 30 }, config).map((b) => b.name);
    expect(names).toContain("Reviewer · 25");
    expect(names).not.toContain("Reviewer · 5");
  });

  it("takes Spoiler-safe away after a hidden review or an upheld spoiler report", () => {
    const hidden = memberBadges({ ...base, hiddenReviews: 1 }, config).find((b) => b.key === "spoiler-safe")!;
    expect(hidden).toMatchObject({ earned: false, progress: null });
    const reported = memberBadges({ ...base, upheldSpoilerReports: 1 }, config).find((b) => b.key === "spoiler-safe")!;
    expect(reported.earned).toBe(false);
  });

  it("gives no Founding badge without a configured date", () => {
    expect(memberBadges(base, { foundingUntil: null }).find((b) => b.key === "founding")!.earned).toBe(false);
    expect(foundingUntilFromEnv("2027-03-31")?.toISOString()).toBe("2027-03-31T00:00:00.000Z");
    expect(foundingUntilFromEnv("soon")).toBeNull();
    expect(foundingUntilFromEnv(undefined)).toBeNull();
  });

  it("puts critics and genre specialists first, then helpful, then newest", () => {
    const specialist = memberBadges({ ...base, helpfulReviewsByLens: { action: 12 } }, config);
    expect(badgeWeight(specialist, "action")).toBeGreaterThan(badgeWeight(specialist, "comedy"));
    const critic = memberBadges({ ...base, publishedCriticReviews: 3 }, config);
    expect(badgeWeight(critic)).toBeGreaterThan(badgeWeight(specialist, "action"));
    const rows = [
      { id: "new", badgeWeight: 0, helpfulCount: 2, createdAt: new Date("2026-12-09") },
      { id: "helpful", badgeWeight: 0, helpfulCount: 40, createdAt: new Date("2026-11-01") },
      { id: "badge", badgeWeight: 35, helpfulCount: 1, createdAt: new Date("2026-10-01") },
    ];
    expect([...rows].sort(compareReviews).map((r) => r.id)).toEqual(["badge", "helpful", "new"]);
  });
});

describe("theme", () => {
  it("defaults to dark, then the cookie, then the account wins", () => {
    expect(DEFAULT_THEME).toBe("dark");
    expect(resolveTheme(null, undefined)).toBe("dark");
    expect(resolveTheme(null, "light")).toBe("light");
    expect(resolveTheme("DARK", "light")).toBe("dark");
    expect(resolveTheme("LIGHT", undefined)).toBe("light");
    expect(resolveTheme(undefined, "neon")).toBe("dark");
    expect(parseTheme("LIGHT")).toBeNull();
    expect(preferenceFromTheme("light")).toBe("LIGHT");
  });
});
