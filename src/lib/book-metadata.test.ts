import { describe, expect, it } from "vitest";
import { mergeOpenLibraryEdition, parseOpenLibrarySearch } from "./book-metadata";

const isbn = "9780140328721";
const search = {
  docs: [
    { isbn: ["9780000000002"], title: "Other book", author_name: ["Other"] },
    { isbn: ["0140328726", "9780140328721"], title: "Fantastic Mr. Fox", author_name: ["Roald Dahl"],
      first_publish_year: 1970, cover_i: 123456, publisher: ["Sample publisher"], subject: ["Children's fiction", "Animal stories"] },
  ],
};

describe("M5.1 Open Library book metadata", () => {
  it("requires an exact ISBN match, not the first unrelated work", () => {
    const result = parseOpenLibrarySearch(search, isbn);
    expect(result).toMatchObject({ isbn13: isbn, title: "Fantastic Mr. Fox", authors: ["Roald Dahl"], coverId: 123456 });
    expect(result?.subjectSuggestions).toContain("Animal stories");
    expect(result?.publicationYear).toBeNull(); // Work publication is not an edition date.
  });
  it("rejects missing ISBNs, invalid records, and unsafe cover ids", () => {
    expect(parseOpenLibrarySearch({ docs: [{ ...search.docs[1], isbn: ["9781111111111"] }] }, isbn)).toBeNull();
    expect(parseOpenLibrarySearch({ docs: [{ ...search.docs[1], author_name: [] }] }, isbn)).toBeNull();
    expect(parseOpenLibrarySearch({ docs: [{ ...search.docs[1], cover_i: -1 }] }, isbn)?.coverId).toBeNull();
    expect(parseOpenLibrarySearch({ docs: "not-an-array" }, isbn)).toBeNull();
  });
  it("adds only edition-specific details confirmed by the requested ISBN", () => {
    const work = parseOpenLibrarySearch(search, isbn)!;
    const result = mergeOpenLibraryEdition(work, {
      isbn_13: [isbn], publish_date: "September 1988", publishers: ["Puffin"],
      languages: [{ key: "/languages/eng" }], covers: [777], number_of_pages: 96,
    });
    expect(result).toMatchObject({ publisher: "Puffin", publicationDate: "September 1988",
      publicationYear: 1988, languageCode: "eng", coverId: 777, pageCount: 96 });
  });
  it("does not merge metadata from a different edition", () => {
    const work = parseOpenLibrarySearch(search, isbn)!;
    const result = mergeOpenLibraryEdition(work, { isbn_13: ["9780000000002"], publishers: ["Wrong publisher"], covers: [222] });
    expect(result).toEqual(work);
  });
});
