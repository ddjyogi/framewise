import { describe, expect, it } from "vitest";
import { normalizeIsbn13, normalizeIsbn, parseBookInput, bookWorkKey } from "./book-input";

describe("book work and edition input", () => {
  it("validates ISBN-13 checksums and normalizes separators", () => {
    expect(normalizeIsbn13("978-0-7432-7356-5")).toBe("9780743273565");
    expect(normalizeIsbn13("9780743273566")).toBeNull();
    expect(normalizeIsbn13("")).toBeNull();
  });
  it("accepts valid ISBN-10 and converts it to ISBN-13 without mistaking the check digit", () => {
    expect(normalizeIsbn("0-14-032872-6")).toBe("9780140328721");
    expect(normalizeIsbn("0140328727")).toBeNull();
    expect(normalizeIsbn("0-8044-2957-X")).toBe("9780804429573");
    expect(normalizeIsbn("9780140328721")).toBe("9780140328721");
  });
  it("retains edition details, and attributes only a matching metadata ISBN", () => {
    const form = new FormData();
    for (const [key, value] of Object.entries({ title: "Sample Book", authors: "Test Writer", summary: "A sample narrative of sufficient length for this field.",
      genres: "Fiction", firstPublishedYear: "1980", isbn13: "0140328726", publisher: "Example Books", publicationDate: "May 1980",
      publicationYear: "1980", languageCode: "eng", pageCount: "200", coverId: "12345", metadataIsbn13: "9780140328721" })) form.set(key, value);
    expect(parseBookInput(form)).toMatchObject({ isbn13: "9780140328721", coverId: 12345,
      edition: { publisher: "Example Books", publicationDate: "May 1980", publicationYear: 1980, languageCode: "eng", pageCount: 200, metadataSource: "OPEN_LIBRARY" } });
    form.set("metadataIsbn13", "9780743273565");
    expect(parseBookInput(form)).toMatchObject({ coverId: null, edition: { metadataSource: null } });
    form.set("languageCode", "invalid");
    expect(parseBookInput(form)).toBeNull();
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
