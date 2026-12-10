import { describe, expect, it } from "vitest";
import {
  ASPECTS, LENSES, MAX_ASPECTS_PER_LENS, TMDB_GENRE_LENS,
  aspectKeysForGenres, aspectsForLens, defaultLens, isAspectKey, isLensKey, lensesForGenres, resolveLens,
} from "./genre-questions";

describe("genre questions", () => {
  it("keeps every lens to at most six known, unique aspects", () => {
    for (const lens of Object.values(LENSES)) {
      expect(lens.aspects.length).toBeGreaterThanOrEqual(4);
      expect(lens.aspects.length).toBeLessThanOrEqual(MAX_ASPECTS_PER_LENS);
      expect(new Set(lens.aspects).size).toBe(lens.aspects.length);
      for (const key of lens.aspects) expect(isAspectKey(key)).toBe(true);
    }
  });

  it("uses keys that fit the database column and check", () => {
    for (const key of Object.keys(ASPECTS)) expect(key).toMatch(/^[a-z][a-z-]{1,38}[a-z]$/);
    for (const key of Object.keys(LENSES)) expect(key).toMatch(/^[a-z]{2,20}$/);
  });

  it("gives every aspect the words the pages need", () => {
    for (const a of Object.values(ASPECTS)) {
      expect(a.label.length).toBeGreaterThan(2);
      expect(a.phrase.startsWith("the ")).toBe(true);
      expect(a.question.endsWith("?")).toBe(true);
      expect(a.hint.length).toBeGreaterThan(3);
    }
  });

  it("uses every aspect in at least one lens", () => {
    const used = new Set(Object.values(LENSES).flatMap((l) => l.aspects));
    expect([...Object.keys(ASPECTS)].filter((k) => !used.has(k))).toEqual([]);
  });

  it("maps TMDB genres to lenses, first genre first", () => {
    expect(lensesForGenres(["Action", "Crime", "Thriller"])).toEqual(["action", "thriller"]);
    expect(defaultLens(["Science Fiction", "Adventure"])).toBe("scifi");
    expect(defaultLens(["Animation", "Fantasy"])).toBe("animation");
    expect(defaultLens(["Thriller", "Drama"])).toBe("thriller");
    for (const lens of Object.values(TMDB_GENRE_LENS)) expect(isLensKey(lens)).toBe(true);
  });

  it("falls back to the general lens for unknown or missing genres", () => {
    expect(lensesForGenres([])).toEqual(["general"]);
    expect(defaultLens(["Experimental"])).toBe("general");
  });

  it("lets a member switch only to a lens the film has", () => {
    const genres = ["Action", "Crime", "Thriller"];
    expect(resolveLens(genres, "thriller")).toBe("thriller");
    expect(resolveLens(genres, "comedy")).toBe("action");
    expect(resolveLens(genres, "not-a-lens")).toBe("action");
    expect(resolveLens(genres, null)).toBe("action");
  });

  it("asks Story and Performances alongside the genre questions", () => {
    expect(aspectsForLens("action").map((a) => a.key)).toEqual(
      ["action-scenes", "fights-stunts", "tension", "villain", "story", "performances"],
    );
    expect(aspectKeysForGenres(["Action", "Thriller"]).has("twists")).toBe(true);
    expect(aspectKeysForGenres(["Action"]).has("twists")).toBe(false);
  });
});
