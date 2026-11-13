import { describe, expect, it } from "vitest";
import { bookFeedbackDestination, bookReviewIsPublic } from "./book-community";
import { canInteractWithReview, parseReviewReport } from "./review-feedback";

describe("M5.2 book review privacy and feedback", () => {
  it("only visible reviews are public and a member cannot vote for their own review", () => {
    expect(bookReviewIsPublic("VISIBLE")).toBe(true);
    expect(bookReviewIsPublic("HIDDEN")).toBe(false);
    expect(canInteractWithReview("reader", "writer", "VISIBLE")).toBe(true);
    expect(canInteractWithReview("writer", "writer", "VISIBLE")).toBe(false);
    expect(canInteractWithReview("reader", "writer", "HIDDEN")).toBe(false);
    expect(canInteractWithReview(null, "writer", "VISIBLE")).toBe(false);
  });
  it("uses fixed, encoded destinations for the three book review contexts", () => {
    expect(bookFeedbackDestination("BOOK", "some-book", "handle", "helpful-added")).toBe("/books/some-book?notice=helpful-added");
    expect(bookFeedbackDestination("MEMBER", "some-book", "reader", "report-sent")).toBe("/members/reader?notice=report-sent");
    expect(bookFeedbackDestination("COMMUNITY", "some-book", "reader", "report-sent")).toBe("/books/community?notice=report-sent");
  });
  it("uses the existing validated reasons for book reports", () => {
    expect(parseReviewReport("SPAM", "")).toEqual({ valid: true, reason: "SPAM", details: null });
    expect(parseReviewReport("OTHER", "short")).toEqual({ valid: false });
  });
});
