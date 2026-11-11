import { describe, it, expect } from "vitest";
import { castFor, directorFor, movieMetadata, pickTrailer, parseStoredCast, releaseYear, slugForImportedMovie, tmdbImageUrl, type TmdbMovieDetails } from "./tmdb-normalize";

const movie: TmdbMovieDetails = {
  id: 123,
  title: "Café de Film",
  overview: "A fictional test film.",
  release_date: "2023-10-02",
  poster_path: "/ABC123.jpg",
  backdrop_path: "/Backdrop123.png",
  adult: false,
  genres: [{ id: 18, name: "Drama" }, { id: 53, name: "Thriller" }],
  runtime: 102,
  tagline: "Look again",
  original_language: "fr",
  production_countries: [],
  credits: {
    cast: [{ name: "First actor", character: "Lead", order: 0 }, { name: "Second actor", character: "Supporting", order: 1 }],
    crew: [{ name: "Director Test", job: "Director" }],
  },
};

describe("TMDB metadata normalization", () => {
  it("builds only safe TMDB image URLs", () => {
    expect(tmdbImageUrl("/ABC123.jpg", "w342")).toBe("https://image.tmdb.org/t/p/w342/ABC123.jpg");
    expect(tmdbImageUrl("//evil.com/path.jpg")).toBeNull();
    expect(tmdbImageUrl("/../secret.jpg")).toBeNull();
    expect(tmdbImageUrl(null)).toBeNull();
  });
  it("rejects invalid release dates and preserves valid year", () => {
    expect(releaseYear("2023-10-02")).toBe(2023);
    expect(releaseYear("2023-02-30")).toBeNull();
    expect(releaseYear(undefined)).toBeNull();
  });
  it("normalizes imported metadata without importing TMDB ratings", () => {
    const result = movieMetadata(movie);
    expect(result).toMatchObject({ title: "Café de Film", releaseYear: 2023, director: "Director Test", genres: ["Drama", "Thriller"], runtimeMinutes: 102 });
    expect(Object.hasOwn(result, "score")).toBe(false);
  });
  it("rejects adult entries and incomplete release dates", () => {
    expect(() => movieMetadata({ ...movie, adult: true })).toThrow();
    expect(() => movieMetadata({ ...movie, release_date: "" })).toThrow();
  });
  it("persists language, production countries and searchable cast without changing FRAMEWISE scores", () => {
    const enriched = movieMetadata({
      ...movie,
      production_countries: [{ iso_3166_1: "FR", name: "France" }, { iso_3166_1: "CA", name: "Canada" }],
      credits: { cast: [{ id: 71, name: "Actor Example", character: "Lead", order: 0, profile_path: "/AB12.jpg" }], crew: [] },
    });
    expect(enriched.originCountries).toEqual(["FR", "CA"]);
    expect(enriched.castSearchText).toContain("Actor Example");
    expect(enriched.castMembers[0]).toMatchObject({ id: 71, name: "Actor Example" });
    expect(enriched.releaseDate.toISOString()).toBe("2023-10-02T00:00:00.000Z");
  });
  it("only accepts safe YouTube trailer keys and prefers official trailers", () => {
    expect(pickTrailer({ ...movie, videos: { results: [
      { id: "x", key: "bad-url", site: "YouTube", type: "Trailer", name: "Bad" },
      { id: "y", key: "12345678901", site: "YouTube", type: "Trailer", name: "Valid", official: true },
    ] } })?.key).toBe("12345678901");
    expect(pickTrailer(movie)).toBeNull();
  });
  it("validates stored cast JSON defensively", () => {
    expect(parseStoredCast([{ id: 5, name: "Actor", character: "Lead", profilePath: null }])).toHaveLength(1);
    expect(parseStoredCast({ malicious: true })).toEqual([]);
  });
  it("provides stable unique slugs and ordered cast", () => {
    expect(slugForImportedMovie(movie.title, 2023, movie.id)).toBe("cafe-de-film-2023-tmdb-123");
    expect(directorFor(movie)).toBe("Director Test");
    expect(castFor(movie).map((p) => p.name)).toEqual(["First actor", "Second actor"]);
  });
});
