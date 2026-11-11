import { describe, expect, it } from "vitest";
import { historyPage, memberNote, ratingSort, reviewSort, reviewStatusFilter, watchlistFilter, watchlistSort } from "./member-filters";

describe("member query and note validation", () => {
  it("restricts watchlist filters", () => {
    expect(watchlistFilter("want")).toBe("want");
    expect(watchlistFilter("watched")).toBe("watched");
    expect(watchlistFilter("secret")).toBe("all");
  });
  it("restricts watchlist sorting", () => {
    expect(watchlistSort("title")).toBe("title");
    expect(watchlistSort("oldest")).toBe("oldest");
    expect(watchlistSort("-createdAt")).toBe("recent");
  });
  it("restricts rating sort", () => {
    expect(ratingSort("highest")).toBe("highest");
    expect(ratingSort("lowest")).toBe("lowest");
    expect(ratingSort("not-real")).toBe("newest");
  });
  it("restricts review status filter", () => {
    expect(reviewStatusFilter("hidden")).toBe("hidden");
    expect(reviewStatusFilter("visible")).toBe("visible");
    expect(reviewStatusFilter("private")).toBe("all");
  });
  it("restricts review sort", () => {
    expect(reviewSort("oldest")).toBe("oldest");
    expect(reviewSort("highest")).toBe("newest");
  });
  it("rejects invalid or excessive page values", () => {
    expect(historyPage("2")).toBe(2);
    expect(historyPage("9999")).toBe(1000);
    expect(historyPage("-4")).toBe(1);
    expect(historyPage("1e6")).toBe(1);
    expect(historyPage("0")).toBe(1);
    expect(historyPage(undefined)).toBe(1);
  });
  it("allows an empty private note and trims it", () => {
    expect(memberNote("  ")).toEqual({ valid: true, note: null });
    expect(memberNote("  For later  ")).toEqual({ valid: true, note: "For later" });
  });
  it("rejects oversize and nonstring notes", () => {
    expect(memberNote("x".repeat(281)).valid).toBe(false);
    expect(memberNote(null).valid).toBe(false);
  });
});
