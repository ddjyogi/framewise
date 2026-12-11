import { describe, expect, it } from "vitest";
import { afterQuestion, answerChips, flowHref, flowQuestions, nextBadge, parseFlowStep, scoreLabel } from "./rate-flow";
import type { MemberActivity } from "./badges";

const activity = (over: Partial<MemberActivity> = {}): MemberActivity => ({
  createdAt: new Date("2026-12-01"), emailVerifiedAt: null, publishedCriticReviews: 0, visibleReviews: 0, hiddenReviews: 0,
  helpfulVoters: 0, helpfulReviewsByLens: {}, upheldSpoilerReports: 0, ...over,
});

describe("rating flow steps", () => {
  it("asks the lens's questions, then the expectation question last", () => {
    const questions = flowQuestions("action");
    expect(questions).toHaveLength(7);
    expect(questions[0]).toMatchObject({ kind: "aspect", aspect: { key: "action-scenes" } });
    expect(questions[6]).toMatchObject({ kind: "expectation", question: "How did it compare with what you expected?" });
    // The documentary lens has its own four questions.
    expect(flowQuestions("documentary")).toHaveLength(5);
  });
  it("reads the step from the address and falls back safely", () => {
    expect(parseFlowStep({}, 7)).toEqual({ kind: "score" });
    expect(parseFlowStep({ step: "saved" }, 7)).toEqual({ kind: "saved" });
    expect(parseFlowStep({ step: "q", n: "3" }, 7)).toEqual({ kind: "question", n: 3 });
    expect(parseFlowStep({ step: "q", n: "8" }, 7)).toEqual({ kind: "question", n: 1 });
    expect(parseFlowStep({ step: "q", n: "0" }, 7)).toEqual({ kind: "question", n: 1 });
    expect(parseFlowStep({ step: "q", n: "x" }, 7)).toEqual({ kind: "question", n: 1 });
    expect(parseFlowStep({ step: "done" }, 7)).toEqual({ kind: "done" });
    expect(parseFlowStep({ step: "anything" }, 7)).toEqual({ kind: "score" });
  });
  it("moves on question by question and finishes after the last", () => {
    expect(afterQuestion(1, 7)).toEqual({ kind: "question", n: 2 });
    expect(afterQuestion(7, 7)).toEqual({ kind: "done" });
  });
  it("builds each step's address", () => {
    expect(flowHref("arrival-2016", { kind: "score" })).toBe("/movies/arrival-2016/rate");
    expect(flowHref("arrival-2016", { kind: "saved" })).toBe("/movies/arrival-2016/rate?step=saved");
    expect(flowHref("arrival-2016", { kind: "question", n: 2 }, { error: "busy" })).toBe("/movies/arrival-2016/rate?step=q&n=2&error=busy");
    expect(flowHref("arrival-2016", { kind: "done" })).toBe("/movies/arrival-2016/rate?step=done");
  });
  it("names each score", () => {
    expect(scoreLabel(8)).toBe("8 · Very good");
    expect(scoreLabel(10)).toBe("10 · Masterpiece");
    expect(scoreLabel(1)).toBe("1 · Awful");
  });
});

describe("the badge a member is closest to", () => {
  it("points a new member at their first reviews", () => {
    expect(nextBadge(activity(), "action")).toEqual({
      kind: "reviewer", name: "Reviewer · 5", done: 0, of: 5, message: "5 more reviews and you earn Reviewer · 5.",
    });
  });
  it("picks the badge with the most progress", () => {
    const a = activity({ visibleReviews: 2, helpfulReviewsByLens: { action: 7 } });
    expect(nextBadge(a, "action")).toMatchObject({
      kind: "specialist", name: "Action specialist", done: 7, of: 10,
      message: "3 more helpful action reviews and you earn Action specialist.",
    });
    // Specialist progress counts only in the genre being rated.
    expect(nextBadge(a, "comedy")).toMatchObject({ kind: "reviewer", done: 2, of: 5 });
  });
  it("moves to the next reviewer tier and says one review, not one reviews", () => {
    expect(nextBadge(activity({ visibleReviews: 24 }), "drama")).toMatchObject({
      name: "Reviewer · 25", message: "1 more review and you earn Reviewer · 25.",
    });
  });
  it("counts helpful votes from different members", () => {
    expect(nextBadge(activity({ visibleReviews: 100, helpfulVoters: 20, helpfulReviewsByLens: { drama: 10 } }), "drama")).toMatchObject({
      kind: "helpful", done: 20, of: 25, message: "5 more members finding your reviews helpful and you earn Helpful.",
    });
  });
  it("has nothing left to suggest once everything is earned", () => {
    expect(nextBadge(activity({ visibleReviews: 100, helpfulVoters: 25, helpfulReviewsByLens: { drama: 10 } }), "drama")).toBeNull();
  });
});

describe("answer chips", () => {
  it("lists answers in the lens's question order and leaves out unknown topics", () => {
    const chips = answerChips([
      { aspect: "story", verdict: "DIDNT_WORK" },
      { aspect: "villain", verdict: "LOVED" },
      { aspect: "no-such-topic", verdict: "LOVED" },
      { aspect: "action-scenes", verdict: "MIXED" },
    ], "action");
    expect(chips.map((c) => c.text)).toEqual(["Action scenes: mixed", "Villain: loved it", "Story: didn't work"]);
    expect(chips.map((c) => c.tone)).toEqual(["divided", "loved", "nope"]);
  });
});
