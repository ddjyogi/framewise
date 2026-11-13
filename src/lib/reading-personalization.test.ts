import { describe, expect, it } from "vitest";
import { publicReviewedGenres, rankReadingSuggestions, readingGenreInterests } from "./reading-personalization";

const book = (genres: string[]) => ({ genres });
const candidate = (slug: string, genres: string[], date = "2026-01-01") =>
  ({ slug, title: slug, genres, createdAt: new Date(date) });

describe("M5.3 private reading signals and explainable suggestions", () => {
  it("handles empty accounts without fabricating preferences", () => {
    expect(readingGenreInterests([], [])).toEqual([]);
    const ranked = rankReadingSuggestions([candidate("new-book", ["Fiction"])], []);
    expect(ranked[0].affinity).toBe(0);
    expect(ranked[0].explanation).toContain("recent addition");
  });
  it("weights finished, reading and wishlist books, and accepts only positive ratings", () => {
    const interests = readingGenreInterests([
      { state: "READ", book: book(["Mystery", "Mystery"]) },
      { state: "READING", book: book(["Mystery", "Fantasy"]) },
      { state: "WANT_TO_READ", book: book(["Fantasy"]) },
    ], [
      { score: 9, book: book(["Mystery"]) },
      { score: 2, book: book(["Horror"]) },
    ]);
    expect(interests).toEqual([{ genre: "Mystery", weight: 8 }, { genre: "Fantasy", weight: 3 }]);
  });
  it("matches case-insensitively, produces transparent reasons and ranks deterministically", () => {
    const ranked = rankReadingSuggestions([
      candidate("irrelevant", ["History"], "2026-06-01"),
      candidate("match-a", ["mystery"], "2026-01-01"),
      candidate("match-b", ["Mystery"], "2026-02-01"),
    ], [{ genre: "Mystery", weight: 4 }]);
    expect(ranked.map((r) => r.book.slug)).toEqual(["match-b", "match-a", "irrelevant"]);
    expect(ranked[0]).toMatchObject({ affinity: 4, matchedGenres: ["Mystery"] });
    expect(ranked[0].explanation).toContain("Mystery");
  });
  it("ignores invalid or duplicate genres and avoids scores from low ratings", () => {
    expect(readingGenreInterests([], [{ score: 3, book: book(["Horror"]) }])).toEqual([]);
    expect(publicReviewedGenres([{ book: book(["Fiction", "fiction", "  "]) }])).toEqual([{ genre: "Fiction", count: 1 }]);
  });
  it("counts only public-review inputs; private shelf data is not part of the public helper", () => {
    const visibleReviews = [{ book: book(["Science Fiction"]) }, { book: book(["Science Fiction", "Drama"]) }];
    expect(publicReviewedGenres(visibleReviews)).toEqual([
      { genre: "Science Fiction", count: 2 }, { genre: "Drama", count: 1 },
    ]);
    expect(publicReviewedGenres([])).toEqual([]);
  });
});
