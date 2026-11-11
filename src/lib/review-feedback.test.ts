import { describe, expect, it } from "vitest";
import { canInteractWithReview, parseReviewReport, reviewFeedbackDestination, reportReasons } from "./review-feedback";

describe("review engagement security rules", () => {
  it("allows other signed-in members to interact with visible reviews", () => expect(canInteractWithReview("visitor", "author", "VISIBLE")).toBe(true));
  it("blocks self-voting and self-reporting", () => expect(canInteractWithReview("author", "author", "VISIBLE")).toBe(false));
  it("blocks anonymous interactions", () => expect(canInteractWithReview(null, "author", "VISIBLE")).toBe(false));
  it("blocks interactions with hidden reviews", () => expect(canInteractWithReview("visitor", "author", "HIDDEN")).toBe(false));
  it("accepts all fixed report reasons", () => {
    for (const reason of reportReasons) expect(parseReviewReport(reason, "Context for moderator")).toMatchObject({ valid: true, reason });
  });
  it("rejects invalid reasons", () => expect(parseReviewReport("BAN_AUTHOR", "details")).toEqual({ valid: false }));
  it("requires detail for other and limits detail length", () => {
    expect(parseReviewReport("OTHER", "short")).toEqual({ valid: false });
    expect(parseReviewReport("SPAM", "x".repeat(501))).toEqual({ valid: false });
    expect(parseReviewReport("OTHER", "A clear description")).toMatchObject({ valid: true });
  });
  it("builds only known in-app destinations", () => {
    expect(reviewFeedbackDestination("MOVIE", "film", "member", "helpful-added")).toBe("/movies/film?notice=helpful-added");
    expect(reviewFeedbackDestination("MEMBER", "film", "member", "report-sent")).toBe("/members/member?notice=report-sent");
  });
});
