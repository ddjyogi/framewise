import { describe, expect, it } from "vitest";
import { normalizeIsbn13, parseBookInput, bookWorkKey } from "./book-input";

describe("book work and edition input", () => {
  it("validates ISBN-13 checksums and normalizes separators", () => {
    expect(normalizeIsbn13("978-0-7432-7356-5")).toBe("9780743273565");
    expect(normalizeIsbn13("9780743273566")).toBeNull();
    expect(normalizeIsbn13("")).toBeNull();
  });
  it("parses one book with distinct author and edition identifiers", () => {
    const form = new FormData();
    for (const [key,value] of Object.entries({
      title: "An Example Novel", authors: "A. Writer, B. Editor", summary: "A sample narrative of sufficient length for this field.",
      genres: "Fiction, Literary", firstPublishedYear: "2001", isbn13: "9780743273565",
    })) form.set(key,value);
    expect(parseBookInput(form)).toMatchObject({authorNames:["A. Writer", "B. Editor"], genres:["Fiction", "Literary"], firstPublishedYear:2001});
  });
  it("identifies the same book work independent of case and spacing", () => {
    expect(bookWorkKey("The Example  Novel", ["A. Writer"]))
      .toBe(bookWorkKey("  the example novel ", ["a. writer"]));
    expect(bookWorkKey("A Different Novel", ["A. Writer"]))
      .not.toBe(bookWorkKey("The Example Novel", ["A. Writer"]));
  });
  it("rejects malformed ISBNs rather than silently ignoring them", () => {
    const form = new FormData();
    for (const [key,value] of Object.entries({title:"An Example Novel",authors:"A. Writer",summary:"A sample narrative of sufficient length for this field.",genres:"Fiction",firstPublishedYear:"",isbn13:"invalid"})) form.set(key,value);
    expect(parseBookInput(form)).toBeNull();
  });
});
