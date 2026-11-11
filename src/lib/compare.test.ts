import { describe, expect, it } from "vitest";
import { parseFilmSelection, rankRelatedFilms } from "./compare";
import { parseCatalogueQuery } from "./discovery";

const film = (id: string, genres: string[], originalLanguage: string | null = "en", releaseYear = 2020) =>
  ({ id, slug: `movie-${id}`, title: `Movie ${id}`, genres, originalLanguage, releaseYear });

describe("M4.2 catalogue comparison and explainable discovery", () => {
  it("accepts a shareable selection of two valid slugs", () => {
    expect(parseFilmSelection({ film: ["alpha-film", "beta-film"] })).toEqual({ slugs: ["alpha-film", "beta-film"], invalid: false, ready: true });
  });
  it("preserves the order of exactly three selected films", () => {
    expect(parseFilmSelection({ film: ["zeta", "alpha", "middle"] }).slugs).toEqual(["zeta", "alpha", "middle"]);
  });
  it("deduplicates repeated films without allowing a single film to compare to itself", () => {
    expect(parseFilmSelection({ film: ["alpha", "alpha"] })).toEqual({ slugs: ["alpha"], invalid: false, ready: false });
  });
  it("rejects more than three films rather than silently dropping one", () => {
    expect(parseFilmSelection({ film: ["a", "b", "c", "d"] })).toMatchObject({ invalid: true, ready: false });
  });
  it("rejects malformed slugs and excessively long identifiers", () => {
    expect(parseFilmSelection({ film: ["okay", "../secrets"] }).invalid).toBe(true);
    expect(parseFilmSelection({ film: ["okay", "b".repeat(121)] }).invalid).toBe(true);
  });
  it("does not accept an empty film selection", () => {
    expect(parseFilmSelection({})).toEqual({ slugs: [], invalid: false, ready: false });
  });
  it("normalizes the short, feature-length and long runtime filters", () => {
    expect(parseCatalogueQuery({ runtime: "short" }).runtime).toBe("short");
    expect(parseCatalogueQuery({ runtime: "feature" }).runtime).toBe("feature");
    expect(parseCatalogueQuery({ runtime: "long" }).runtime).toBe("long");
    expect(parseCatalogueQuery({ runtime: "invalid" }).runtime).toBe("");
  });
  it("ranks additional genre matches ahead of only release-year similarities", () => {
    const source = film("base", ["Drama", "Mystery"]);
    const ranking = rankRelatedFilms(source, [film("one", ["Drama", "Mystery"], "fr", 2000), film("two", ["Drama"], "en", 2020)]);
    expect(ranking.map(({ movie }) => movie.id)).toEqual(["one", "two"]);
    expect(ranking[0].reason).toBe("Drama · Mystery");
  });
  it("never recommends the source film or a film without shared genres", () => {
    expect(rankRelatedFilms(film("base", ["Drama"]), [film("base", ["Drama"]), film("none", ["Comedy"])])).toEqual([]);
  });
  it("breaks equal scores deterministically by movie title", () => {
    const ranked = rankRelatedFilms(film("base", ["Drama"]), [film("z", ["Drama"]), film("a", ["Drama"])]);
    expect(ranked.map(({ movie }) => movie.id)).toEqual(["a", "z"]);
  });
  it("bounds the number of related suggestions", () => {
    const matches = Array.from({ length: 10 }, (_, i) => film(`${i}`, ["Drama"]));
    expect(rankRelatedFilms(film("base", ["Drama"]), matches, 50)).toHaveLength(8);
  });
});
