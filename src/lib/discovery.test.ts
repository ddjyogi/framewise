import { describe, expect, it } from "vitest";
import { activityScores, parseCatalogueQuery, parseWorldQuery, recommendFromGenres } from "./discovery";
import { worldQuery } from "./tmdb-query";

describe("M2.1 catalogue filtering and recommendation rules", () => {
  it("normalizes search parameters and rejects unrecognized languages and countries", () => {
    expect(parseCatalogueQuery({ q: "  Actor Name  ", language: "HI", country: "in", genre: "Drama", sort: "newest" })).toMatchObject({ q: "Actor Name", language: "hi", country: "IN", genre: "Drama", sort: "newest" });
    expect(parseCatalogueQuery({ country: "ZZ", language: "something", genre: "Nope", page: "99999999" })).toMatchObject({ country: "", language: "", genre: "", page: 1000 });
  });
  it("uses non-destructive ranges and exact release year", () => {
    expect(parseCatalogueQuery({ from: "2024", to: "1994", year: "2000" })).toMatchObject({ from: 1994, to: 2024, year: 2000 });
    expect(parseCatalogueQuery({ year: "2000evil" }).year).toBeNull();
  });
  it("maps world-cinema selection to supported provider parameters", () => {
    const selection = parseWorldQuery({ language: "hi", country: "IN", genre: "18", year: "2025", sort: "top", page: "2" });
    expect(worldQuery(selection)).toEqual({ include_adult: "false", page: "2", sort_by: "vote_average.desc", "vote_count.gte": "200", with_original_language: "hi", with_origin_country: "IN", with_genres: "18", primary_release_year: "2025" });
  });
  it("ranks relevant films, excludes watched and rated items, and explains genre match", () => {
    const result = recommendFromGenres([
      { id: "one", genres: ["Drama"] }, { id: "two", genres: ["Drama", "Mystery"] }, { id: "three", genres: ["Mystery"] },
    ], new Map([["Drama", 3], ["Mystery", 2]]), new Set(["one"]));
    expect(result.map((r) => r.movie.id)).toEqual(["two", "three"]);
    expect(result[0].reason).toBe("Drama");
  });
  it("gives recent review and watchlist interactions appropriate weights", () => {
    expect(activityScores(["a", "b"], ["a"], ["b"]).get("a")).toBe(4);
    expect(activityScores(["a", "b"], ["a"], ["b"]).get("b")).toBe(3);
  });
});
