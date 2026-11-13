import { describe, expect, it } from "vitest";
import { crossMediaGenreKey, crossMediaMatches, filmGenreInterests, parseStoryQuery, takeCrossMediaPicks } from "./cross-media";

const candidate = (id: string, genres: string[], time = "2026-01-01") => ({ id, title: id, genres, createdAt: new Date(time) });

describe("M5.5 cross-media discovery", () => {
  it("bounds public search input and validates the medium", () => {
    expect(parseStoryQuery({ q: `  ${"a".repeat(120)}  `, kind: "invalid" })).toEqual({ q: "a".repeat(80), kind: "all" });
    expect(parseStoryQuery({ q: " film ", kind: "movies" })).toEqual({ q: "film", kind: "movies" });
    expect(parseStoryQuery({ q: 1, kind: "books" })).toEqual({ q: "", kind: "books" });
  });
  it("normalizes only genuine genre-name matches, not inferred related subjects", () => {
    expect(crossMediaGenreKey("  Science  Fiction ")).toBe("science fiction");
    expect(crossMediaGenreKey(" ")).toBeNull();
    expect(crossMediaMatches([candidate("x", ["History"])], [{ genre: "Historical Fiction", weight: 3 }], "books")[0].score).toBe(0);
  });
  it("film tastes use positive ratings and watchlist signals, deduplicating per title", () => {
    const interests = filmGenreInterests([
      { score: 9, movie: { genres: ["Fantasy", "fantasy", "Drama"] } },
      { score: 2, movie: { genres: ["Horror"] } },
    ], [{ movie: { genres: ["Fantasy"] } }]);
    expect(interests).toEqual([{ genre: "Fantasy", weight: 4 }, { genre: "Drama", weight: 3 }]);
  });
  it("ranks matched works ahead of recent unmatched works and explains the actual match", () => {
    const ranked = crossMediaMatches([
      candidate("unmatched", ["Romance"], "2026-06-01"),
      candidate("match", ["FANTASY", "Fantasy"], "2026-01-01"),
    ], [{ genre: "Fantasy", weight: 3 }], "books");
    expect(ranked[0]).toMatchObject({ item: { id: "match" }, score: 3, matchedGenres: ["FANTASY"] });
    expect(ranked[0].explanation).toContain("from your reading interests");
    expect(takeCrossMediaPicks(ranked.map((r) => r.item), [{ genre: "Fantasy", weight: 3 }], "books").picks).toHaveLength(1);
  });
  it("uses a transparent recent fallback when no cross-media interest matches", () => {
    const items = [candidate("older", ["Drama"], "2025-01-01"), candidate("newer", ["Mystery"], "2026-01-01")];
    const result = takeCrossMediaPicks(items, [{ genre: "Fantasy", weight: 2 }], "movies", 2);
    expect(result.matched).toBe(false);
    expect(result.picks.map((p) => p.item.id)).toEqual(["newer", "older"]);
    expect(result.picks[0].explanation).toContain("Recently added");
  });
});
