import { describe, expect, it } from "vitest";
import { Prisma } from "@prisma/client";
import { filmCreateInput, filmSearchWhere, filmUpdateInput, filmWhere, storedScore, toFilm, type WorkWithFilm } from "./film";
import { communityScore } from "./movie-score";

const created = new Date("2026-11-01T00:00:00Z");
const work: WorkWithFilm = {
  id: "w1", mediaType: "FILM", slug: "arrival-2016", title: "Arrival", summary: "A linguist meets visitors.",
  releaseYear: 2016, releaseDate: new Date("2016-11-11"), genres: ["Science Fiction", "Drama"],
  originalLanguage: "en", countries: ["US"], imageUrl: "https://image.tmdb.org/t/p/w500/a.jpg", backdropUrl: null,
  editorPick: true, searchText: "", ratingCount: 2, ratingSum: 14, reviewCount: 1, expectBeat: 0, expectMet: 0, expectFellShort: 0, createdAt: created, updatedAt: created,
  film: {
    workId: "w1", tmdbId: 329865, director: "Denis Villeneuve", runtimeMinutes: 116, tagline: "Why are they here?",
    castMembers: [{ id: 1, name: "Amy Adams", character: "Louise", profilePath: null }], castSearchText: "Amy Adams",
    tmdbLastSyncedAt: created,
  },
};

describe("film mapping on the shared Work foundation", () => {
  it("exposes the familiar film fields", () => {
    const film = toFilm(work);
    expect(film).toMatchObject({
      id: "w1", slug: "arrival-2016", synopsis: "A linguist meets visitors.", posterUrl: work.imageUrl,
      originCountries: ["US"], director: "Denis Villeneuve", tmdbId: 329865, runtimeMinutes: 116,
      tagline: "Why are they here?", castSearchText: "Amy Adams", ratingCount: 2, ratingSum: 14, reviewCount: 1,
    });
  });

  it("tolerates a legacy row without film details", () => {
    const film = toFilm({ ...work, film: null, releaseYear: null });
    expect(film.director).toBe("");
    expect(film.tmdbId).toBeNull();
    expect(film.releaseYear).toBe(0);
  });

  it("always scopes film queries to films", () => {
    expect(filmWhere()).toEqual({ mediaType: "FILM" });
    expect(filmWhere({ slug: "x", mediaType: undefined })).toEqual({ slug: "x", mediaType: "FILM" });
  });

  it("searches the lower-cased search text and ignores blank queries", () => {
    expect(filmSearchWhere("  Villeneuve ")).toEqual({ searchText: { contains: "villeneuve" } });
    expect(filmSearchWhere("   ")).toEqual({});
  });
});

describe("stored community score", () => {
  it("matches the moderation-aware score computed from raw rows", () => {
    const ratings = [{ userId: "a", score: 8 }, { userId: "b", score: 6 }, { userId: "c", score: 10 }];
    const reviews = [{ userId: "a", status: "VISIBLE" as const }, { userId: "c", status: "HIDDEN" as const }];
    const live = communityScore(ratings, reviews);
    // What the database trigger stores for this film: hidden reviewer "c" excluded.
    expect(storedScore({ ratingCount: 2, ratingSum: 14 })).toEqual(live);
  });

  it("reports no mean when nothing is rated", () => {
    expect(storedScore({ ratingCount: 0, ratingSum: 0 })).toEqual({ count: 0, mean: null });
  });
});

describe("film write inputs", () => {
  it("creates a Work and its FilmDetails together", () => {
    const input = filmCreateInput("arrival-2016", {
      title: "Arrival", synopsis: "Linguist.", releaseYear: 2016, director: "Denis Villeneuve",
      genres: ["Drama"], posterUrl: "p", originCountries: ["US"], tmdbId: 329865, castMembers: [{ name: "Amy Adams" }],
    });
    expect(input).toMatchObject({
      mediaType: "FILM", slug: "arrival-2016", title: "Arrival", summary: "Linguist.", releaseYear: 2016,
      genres: ["Drama"], imageUrl: "p", countries: ["US"],
      film: { create: { director: "Denis Villeneuve", tmdbId: 329865, castMembers: [{ name: "Amy Adams" }] } },
    });
    expect(input).not.toHaveProperty("searchText");
  });

  it("updates only the fields supplied and stores a cleared cast as database NULL", () => {
    const input = filmUpdateInput({ title: "Arrival (2016)", castMembers: null });
    expect(input).toEqual({
      title: "Arrival (2016)",
      film: { upsert: { create: { director: "", castMembers: Prisma.DbNull }, update: { castMembers: Prisma.DbNull } } },
    });
    expect(filmUpdateInput({ editorPick: false })).toEqual({ editorPick: false });
  });
});
