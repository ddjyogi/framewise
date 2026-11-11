import { describe, expect, it } from "vitest";
import { communityScore } from "./movie-score";

describe("communityScore", () => {
  it("returns unrated when no eligible ratings exist", () => {
    expect(communityScore([], [])).toEqual({ count: 0, mean: null });
  });
  it("calculates a community average from ratings", () => {
    expect(communityScore([{ userId: "a", score: 8 }, { userId: "b", score: 6 }], [])).toEqual({ count: 2, mean: 7 });
  });
  it("does not count a moderated author's rating", () => {
    expect(communityScore([{ userId: "a", score: 10 }, { userId: "b", score: 6 }], [
      { userId: "a", status: "HIDDEN" }, { userId: "b", status: "VISIBLE" },
    ])).toEqual({ count: 1, mean: 6 });
  });
  it("restores eligibility only when moderation restores visibility", () => {
    expect(communityScore([{ userId: "a", score: 8 }], [{ userId: "a", status: "VISIBLE" }])).toEqual({count: 1, mean: 8});
  });
});
