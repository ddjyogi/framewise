import { describe, expect, it } from "vitest";
import { excludeRecommendationGenres, parseAnnualGoal, parseExcludedGenres, parseRecommendationMode, readingGoalProgress } from "./reading-goal-controls";

describe("M5.4 private reading goals and recommendation preferences", () => {
  it("allows a bounded annual goal or opt-out", () => {
    expect(parseAnnualGoal("12")).toEqual({ valid: true, target: 12 });
    expect(parseAnnualGoal("  ")).toEqual({ valid: true, target: null });
    expect(parseAnnualGoal("500")).toEqual({ valid: true, target: 500 });
  });
  it("rejects malformed goals and oversized targets", () => {
    for (const value of [null, "0", "501", "-1", "1.5", "1e2", "abc", "01"]) expect(parseAnnualGoal(value)).toEqual({ valid: false });
  });
  it("calculates progress and caps the HTML progress meter", () => {
    expect(readingGoalProgress(3, 12)).toEqual({ count: 3, goal: 12, remaining: 9, progressValue: 3, reached: false });
    expect(readingGoalProgress(15, 12)).toEqual({ count: 15, goal: 12, remaining: 0, progressValue: 12, reached: true });
  });
  it("accepts only explicit preference modes", () => {
    expect(parseRecommendationMode("PERSONALIZED")).toBe("PERSONALIZED");
    expect(parseRecommendationMode("RECENT")).toBe("RECENT");
    expect(parseRecommendationMode("HYBRID")).toBeNull();
    expect(parseRecommendationMode(null)).toBeNull();
  });
  it("parses exclusions case-insensitively without duplicate labels", () => {
    expect(parseExcludedGenres(" Fantasy, mystery\nFANTASY ")).toEqual({ valid: true, genres: ["Fantasy", "mystery"] });
  });
  it("rejects excessively long or numerous exclusions", () => {
    expect(parseExcludedGenres("a".repeat(41))).toEqual({ valid: false });
    expect(parseExcludedGenres(Array.from({ length: 13 }, (_, i) => `genre${i}`).join(","))).toEqual({ valid: false });
    expect(parseExcludedGenres(null)).toEqual({ valid: false });
  });
  it("filters a book if any of its genres are excluded", () => {
    const books = [{ genres: ["History", "Mystery"], id: 1 }, { genres: ["fantasy"], id: 2 }, { genres: [], id: 3 }];
    expect(excludeRecommendationGenres(books, ["FANTASY", "history"]).map((item) => item.id)).toEqual([3]);
  });
  it("does not mutate candidate arrays or remove books for blank exclusions", () => {
    const books = [{ genres: ["Fiction"], id: 1 }];
    expect(excludeRecommendationGenres(books, [" "])).toEqual(books);
    expect(books).toHaveLength(1);
  });
});
