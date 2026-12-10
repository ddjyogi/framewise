import { describe, expect, it } from "vitest";
import {
  avatarTone, countryNames, expectationText, filmPageHref, formatRuntime, formatScore, hasKeyPoints, languageName,
  lensPhrase, longDate, noScoreText, reviewsShown, reviewTab, safeTmdbImage, scoreSources, verdictChips,
} from "./film-page";
import { framewiseScore } from "./framewise-score";
import { keyPoints } from "./key-points";
import { LENSES } from "./genre-questions";

describe("film facts", () => {
  it("writes running times the way people say them", () => {
    expect(formatRuntime(214)).toBe("3 h 34 min");
    expect(formatRuntime(58)).toBe("58 min");
    expect(formatRuntime(120)).toBe("2 h");
    expect(formatRuntime(null)).toBeNull();
    expect(formatRuntime(0)).toBeNull();
  });
  it("names languages and countries, keeping unknown codes", () => {
    expect(languageName("hi")).toBe("Hindi");
    expect(languageName("en")).toBe("English");
    expect(languageName(null)).toBeNull();
    expect(countryNames(["IN", "us"])).toEqual(["India", "United States"]);
  });
  it("describes each lens as a kind of film", () => {
    expect(lensPhrase("action")).toBe("an action film");
    expect(lensPhrase("comedy")).toBe("a comedy");
    expect(lensPhrase("general")).toBe("a film");
  });
  it("writes dates in full", () => {
    expect(longDate(new Date("2026-12-02T10:00:00Z"))).toBe("2 December 2026");
  });
});

describe("scores", () => {
  it("shows whole scores without a decimal and member averages with one", () => {
    expect(formatScore(8)).toBe("8");
    expect(formatScore(7.44)).toBe("7.4");
    expect(formatScore(8, true)).toBe("8.0");
  });
  it("says where the FRAMEWISE score comes from", () => {
    const blend = framewiseScore({ count: 1, mean: 8 }, { count: 1240, mean: 7.4 });
    expect(scoreSources(blend)).toBe("Critic 8 · Members 7.4 from 1,240 ratings");
    const membersOnly = framewiseScore({ count: 0, mean: null }, { count: 3, mean: 7 });
    expect(scoreSources(membersOnly)).toBe("No critic review yet · Members 7.0 from 3 ratings");
    expect(noScoreText(membersOnly)).toBeNull();
  });
  it("says what is missing when there is no score yet", () => {
    const none = framewiseScore({ count: 0, mean: null }, { count: 1, mean: 9 });
    expect(none.kind).toBe("none");
    expect(noScoreText(none)).toBe("Needs 2 more member ratings or a critic review");
    expect(scoreSources(framewiseScore({ count: 0, mean: null }, { count: 0, mean: null }))).toBe("No critic review yet · No member ratings yet");
  });
});

describe("what people think", () => {
  it("shows expectations as a share from 10 answers and as counts below", () => {
    expect(expectationText({ total: 0, metOrBeat: 0, percent: 0, showPercent: false })).toBeNull();
    expect(expectationText({ total: 8, metOrBeat: 5, percent: 63, showPercent: false })).toBe("5 of 8 members say it met or beat their expectations");
    expect(expectationText({ total: 50, metOrBeat: 42, percent: 84, showPercent: true })).toBe("84% say it met or beat their expectations");
  });
  it("knows when there is nothing to group yet", () => {
    expect(hasKeyPoints(keyPoints(LENSES.action.aspects, {}))).toBe(false);
    expect(hasKeyPoints(keyPoints(LENSES.action.aspects, { villain: { loved: 3, mixed: 0, didntWork: 0 } }))).toBe(true);
  });
  it("picks the strongest loved topic and miss for a critic-review card, members only", () => {
    const groups = keyPoints(LENSES.action.aspects, {
      villain: { loved: 9, mixed: 1, didntWork: 0 },
      story: { loved: 1, mixed: 2, didntWork: 7 },
      tension: { loved: 4, mixed: 3, didntWork: 3 },
    });
    expect(verdictChips(groups)).toEqual({ loved: "Villain", other: { label: "Story", tone: "nope" } });
    const split = keyPoints(LENSES.action.aspects, { tension: { loved: 4, mixed: 3, didntWork: 3 } });
    expect(verdictChips(split)).toEqual({ loved: null, other: { label: "Tension and stakes", tone: "divided" } });
    // A topic grouped only by the critic's answer is not the members' verdict.
    const criticOnly = keyPoints(LENSES.action.aspects, {}, { villain: { verdict: "LOVED" } });
    expect(verdictChips(criticOnly)).toEqual({ loved: null, other: null });
  });
});

describe("page choices from the address", () => {
  it("opens the members tab unless the critic tab is asked for", () => {
    expect(reviewTab("critic")).toBe("critic");
    expect(reviewTab("anything")).toBe("members");
    expect(reviewTab(undefined)).toBe("members");
  });
  it("shows reviews ten at a time, never more than the ranked maximum", () => {
    expect(reviewsShown(undefined)).toBe(10);
    expect(reviewsShown("20")).toBe(20);
    expect(reviewsShown("15")).toBe(20);
    expect(reviewsShown("3")).toBe(10);
    expect(reviewsShown("99999")).toBe(10);
    expect(reviewsShown("9999")).toBe(300);
    expect(reviewsShown("-5")).toBe(10);
  });
  it("builds links that keep only the choices that differ from the default", () => {
    expect(filmPageHref("arrival-2016", {})).toBe("/movies/arrival-2016");
    expect(filmPageHref("arrival-2016", { lens: "thriller", tab: "critic" }, "reviews")).toBe("/movies/arrival-2016?lens=thriller&tab=critic#reviews");
    expect(filmPageHref("arrival-2016", { tab: "members", show: 10 })).toBe("/movies/arrival-2016");
    expect(filmPageHref("arrival-2016", { show: 30 }, "reviews")).toBe("/movies/arrival-2016?show=30#reviews");
  });
});

describe("pictures and avatars", () => {
  it("draws only TMDB image addresses of the expected shape", () => {
    expect(safeTmdbImage("https://image.tmdb.org/t/p/w1280/abc_DEF-1.jpg")).toBe("https://image.tmdb.org/t/p/w1280/abc_DEF-1.jpg");
    expect(safeTmdbImage("https://image.tmdb.org/other/abc.jpg")).toBeNull();
    expect(safeTmdbImage("http://image.tmdb.org/t/p/w780/abc.jpg")).toBeNull();
    expect(safeTmdbImage("https://evil.example/t/p/w780/abc.jpg")).toBeNull();
    expect(safeTmdbImage(null)).toBeNull();
  });
  it("gives each member the same avatar colour every time", () => {
    expect(avatarTone("ana_m")).toBe(avatarTone("ana_m"));
    expect(avatarTone("ana_m")).toBeGreaterThanOrEqual(0);
    expect(avatarTone("ana_m")).toBeLessThan(6);
  });
});
