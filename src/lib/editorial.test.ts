import { describe, expect, it } from "vitest";
import { editorialScore, nextEditorialStatus, safeSlug, validPublishAt, canWriteEditorial, canEditEditorial, publishedEditorialWhere, canReschedule, parseArticleForm } from "./editorial";

describe("editorial policy and public scores", () => {
  it("allows contributors to write, but only editors to approve", () => {
    expect(canWriteEditorial("CONTRIBUTOR")).toBe(true);
    expect(canEditEditorial("CONTRIBUTOR")).toBe(false);
    expect(canEditEditorial("MODERATOR")).toBe(false);
    expect(canEditEditorial("EDITOR")).toBe(true);
    expect(canEditEditorial("ADMIN")).toBe(true);
  });
  it("requires an explicit review/approval/publication sequence", () => {
    expect(nextEditorialStatus("DRAFT", "SUBMIT")).toBe("IN_REVIEW");
    expect(nextEditorialStatus("IN_REVIEW", "REQUEST_CHANGES")).toBe("CHANGES_REQUESTED");
    expect(nextEditorialStatus("CHANGES_REQUESTED", "SUBMIT")).toBe("IN_REVIEW");
    expect(nextEditorialStatus("IN_REVIEW", "APPROVE")).toBe("APPROVED");
    expect(nextEditorialStatus("APPROVED", "PUBLISH")).toBe("PUBLISHED");
    expect(nextEditorialStatus("PUBLISHED", "ARCHIVE")).toBe("ARCHIVED");
    expect(nextEditorialStatus("DRAFT", "PUBLISH")).toBeNull();
    expect(nextEditorialStatus("ARCHIVED", "SUBMIT")).toBeNull();
    expect(nextEditorialStatus("PUBLISHED", "RESCHEDULE")).toBe("PUBLISHED");
    expect(nextEditorialStatus("DRAFT", "RESCHEDULE")).toBeNull();
  });
  it("scores only eligible published editorial reviews", () => {
    expect(editorialScore([9, 7, null, 12, 0])).toEqual({ count: 2, mean: 8 });
    expect(editorialScore([])).toEqual({ count: 0, mean: null });
  });
  it("generates safe URL slugs", () => {
    expect(safeSlug("  The Cinema & Its Meaning  ")).toBe("the-cinema-its-meaning");
  });
  it("selects only published articles whose UTC publication time has arrived", () => {
    const when = new Date("2026-11-06T12:00:00Z");
    expect(publishedEditorialWhere(when)).toEqual({ status: "PUBLISHED", publishAt: { lte: when } });
  });
  it("only reschedules publications while still in the future", () => {
    const now = new Date("2026-11-06T12:00:00Z");
    expect(canReschedule("PUBLISHED", new Date("2026-11-07T12:00:00Z"), now)).toBe(true);
    expect(canReschedule("PUBLISHED", new Date("2026-11-05T12:00:00Z"), now)).toBe(false);
    expect(canReschedule("APPROVED", new Date("2026-11-07T12:00:00Z"), now)).toBe(false);
  });
  it("validates cover images and optional SEO text", () => {
    const form = new FormData();
    form.set("title", "A detailed movie review"); form.set("excerpt", "An original examination of film and its craft.");
    form.set("body", "A thoughtful analysis of direction and performances, and of what the story communicates to its audience over the course of the full film.");
    form.set("type", "REVIEW"); form.set("movieId", "movie_123"); form.set("score", "8");
    expect(parseArticleForm(form).success).toBe(true);
    form.set("coverUrl", "https://image.tmdb.org/t/p/original/a.jpg"); expect(parseArticleForm(form).success).toBe(false);
    form.set("coverAlt", "A movie poster with two figures"); expect(parseArticleForm(form).success).toBe(true);
    form.set("seoDescription", "too short"); expect(parseArticleForm(form).success).toBe(false);
  });
  it("accepts immediate or future UTC publication, not malformed timestamps", () => {
    const now = new Date("2026-11-06T12:00:00Z");
    expect(validPublishAt("", now)).toEqual(now);
    expect(validPublishAt("2026-12-01T09:00:00Z", now)).toEqual(new Date("2026-12-01T09:00:00Z"));
    expect(validPublishAt("2026-01-01T09:00:00Z", now)).toBeUndefined();
    expect(validPublishAt("2026-12-01T09:00", now)).toBeUndefined();
  });
});
