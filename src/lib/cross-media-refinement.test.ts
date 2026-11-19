import { describe, expect, it } from "vitest";
import { parseCrossMediaView, parseStoryFilters, storyPageHref, takeCrossMediaPicks } from "./cross-media";

const entry = (id: string, genre: string, date: string) => ({ id, title: id, genres: [genre], createdAt: new Date(date) });

describe("M5.6: cross-media view and search refinements", () => {
  it("defaults to the complete public catalogue, recency, and page one", () => {
    expect(parseStoryFilters({})).toEqual({ q: "", kind: "all", genre: "", sort: "recent", page: 1 });
  });
  it("retains bounded public search inputs and recognized sort and media values", () => {
    expect(parseStoryFilters({ q: ` ${"q".repeat(100)} `, kind: "books", genre: ` ${"g".repeat(60)} `, sort: "title", page: "8" })).toEqual({
      q: "q".repeat(80), kind: "books", genre: "g".repeat(40), sort: "title", page: 8,
    });
  });
  it("rejects malformed, negative, zero, or very large page values", () => {
    for (const page of ["0", "-1", "1.5", "1e4", "10000", " 2 ", "abc", ["2"], 3]) {
      expect(parseStoryFilters({ page }).page).toBe(1);
    }
    expect(parseStoryFilters({ page: "9999" }).page).toBe(9999);
  });
  it("rejects unexpected filter options and never turns them into query rules", () => {
    expect(parseStoryFilters({ kind: ["movies"], sort: "rating", q: ["movie"], genre: ["Drama"] })).toEqual({
      q: "", kind: "all", genre: "", sort: "recent", page: 1,
    });
  });
  it("encodes and preserves the active filters in pagination links", () => {
    const filters = parseStoryFilters({ q: "Books & Films", genre: "Science Fiction", kind: "movies", sort: "title" });
    const url = new URL(storyPageHref(filters, 2), "https://example.invalid");
    expect(url.pathname).toBe("/discover/stories");
    expect(Object.fromEntries(url.searchParams)).toEqual({ q: "Books & Films", kind: "movies", genre: "Science Fiction", sort: "title", page: "2" });
    expect(storyPageHref(filters, 0)).toContain("page=1");
  });
  it("parses only GET view controls while leaving persistent account settings unchanged", () => {
    expect(parseCrossMediaView({})).toEqual({ focus: "all", matchesOnly: false });
    expect(parseCrossMediaView({ focus: "books", matches: "only" })).toEqual({ focus: "books", matchesOnly: true });
    expect(parseCrossMediaView({ focus: "films", matches: ["only"] })).toEqual({ focus: "all", matchesOnly: false });
  });
  it("matching-only hides recency fallback instead of inventing matching reasons", () => {
    const rows = [entry("newer", "History", "2026-11-01"), entry("older", "Romance", "2026-01-01")];
    expect(takeCrossMediaPicks(rows, [{ genre: "Fantasy", weight: 3 }], "books", 8).picks).toHaveLength(2);
    expect(takeCrossMediaPicks(rows, [{ genre: "Fantasy", weight: 3 }], "books", 8, true)).toEqual({ picks: [], matched: false });
  });
  it("matching-only keeps actual weighted matches and excludes unrelated recent titles", () => {
    const rows = [entry("recent-unmatched", "History", "2026-11-01"), entry("older-match", "Fantasy", "2026-01-01")];
    const result = takeCrossMediaPicks(rows, [{ genre: "Fantasy", weight: 3 }], "movies", 8, true);
    expect(result.matched).toBe(true);
    expect(result.picks.map((x) => x.item.id)).toEqual(["older-match"]);
    expect(result.picks[0].explanation).toContain("Matches Fantasy from your film interests.");
  });
});
