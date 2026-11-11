import { describe, expect, it } from "vitest";
import { authorDirectoryPage, editorialSearchHref, parseEditorialQuery, readingTimeMinutes, publicEditorialExcerpt } from "./editorial-discovery";

describe("public editorial discovery", () => {
  it("defaults to a public, unfiltered first page", () => {
    expect(parseEditorialQuery({})).toEqual({ q: "", type: "all", author: "", sort: "newest", page: 1 });
  });
  it("accepts supported editorial types and chronological sorts", () => {
    expect(parseEditorialQuery({ type: "feature", sort: "oldest" })).toMatchObject({ type: "feature", sort: "oldest" });
    expect(parseEditorialQuery({ type: "review" }).type).toBe("review");
  });
  it("ignores unsupported filters and array inputs", () => {
    expect(parseEditorialQuery({ type: "private", sort: ["oldest"], author: ["admin"] })).toMatchObject({ type: "all", sort: "newest", author: "" });
  });
  it("limits search length and author handle characters", () => {
    const result = parseEditorialQuery({ q: "x".repeat(200), author: "in valid@", page: "-1" });
    expect(result.q.length).toBe(90);
    expect(result.author).toBe("");
    expect(result.page).toBe(1);
  });
  it("bounds page inputs and rejects non-numeric values", () => {
    expect(parseEditorialQuery({ page: "99999" }).page).toBe(9999);
    expect(parseEditorialQuery({ page: "1;DROP" }).page).toBe(1);
  });
  it("round-trips filters through safe pagination links", () => {
    const filters = parseEditorialQuery({ q: "Film & art", type: "review", author: "critic_123", sort: "oldest", page: "2" });
    const href = editorialSearchHref(filters, 3);
    expect(href).toBe("/reviews?q=Film+%26+art&type=review&author=critic_123&sort=oldest&page=3");
    expect(parseEditorialQuery(Object.fromEntries(new URL(`https://example.invalid${href}`).searchParams))).toEqual({ ...filters, page: 3 });
  });
  it("does not add unnecessary query parameters", () => {
    expect(editorialSearchHref(parseEditorialQuery({}))).toBe("/reviews");
  });
  it("estimates reading time with a minimum of one minute", () => {
    expect(readingTimeMinutes(" ")).toBe(1);
    expect(readingTimeMinutes("a ".repeat(221))).toBe(2);
  });
  it("safely parses author-directory page numbers", () => {
    expect(authorDirectoryPage("2")).toBe(2);
    expect(authorDirectoryPage(["5"])).toBe(1);
    expect(authorDirectoryPage("bad")).toBe(1);
  });
  it("masks public excerpts of spoiler-marked stories", () => {
    const secret = "The ending reveals the hidden identity";
    expect(publicEditorialExcerpt({ containsSpoilers: true, excerpt: secret })).not.toContain(secret);
  });
  it("preserves normal editorial summaries", () => {
    const text = "A thoughtful piece about cinema";
    expect(publicEditorialExcerpt({ containsSpoilers: false, excerpt: text })).toBe(text);
  });

});
