import { describe, expect, it } from "vitest";
import { canonicalOrigin, indexingOrigin, safePublicPath } from "./launch-seo";

describe("M4.4 opt-in indexing safety", () => {
  it("leaves all previews unindexed without explicit opt in", () => {
    expect(indexingOrigin({ FRAMEWISE_PUBLIC_SITE_URL: "https://cinema.example.ca" })).toBeNull();
    expect(indexingOrigin({ FRAMEWISE_INDEXING_ENABLED: "true" })).toBeNull();
  });
  it("rejects localhost, IP hosts, staging placeholders and non-HTTPS", () => {
    for (const url of ["http://framewise.film", "https://localhost", "https://127.0.0.1", "https://staging.example.com", "https://cinema.example", "https://framewise.test"]) {
      expect(canonicalOrigin({ FRAMEWISE_PUBLIC_SITE_URL: url })).toBeNull();
    }
  });
  it("rejects credentialed, path-based and explicit-port origins", () => {
    for (const url of ["https://user:pass@framewise.film/", "https://framewise.film:443/", "https://framewise.film/page", "https://framewise.film/?q=1"]) {
      expect(canonicalOrigin({ FRAMEWISE_PUBLIC_SITE_URL: url })).toBeNull();
    }
  });
  it("allows only a valid explicitly enabled HTTPS hostname", () => {
    expect(indexingOrigin({ FRAMEWISE_INDEXING_ENABLED: "true", FRAMEWISE_PUBLIC_SITE_URL: "https://cinema.framewise.film/" })).toBe("https://cinema.framewise.film");
  });
  it("never allows private paths in public sitemap composition", () => {
    expect(safePublicPath("movie", "the-movie-2026")).toBe("/movies/the-movie-2026");
    expect(safePublicPath("article", "a-feature")).toBe("/reviews/a-feature");
    expect(safePublicPath("author", "cinephile_01")).toBe("/authors/cinephile_01");
    expect(safePublicPath("author", "../me/profile")).toBeNull();
    expect(safePublicPath("movie", "a?b=1")).toBeNull();
  });
});
