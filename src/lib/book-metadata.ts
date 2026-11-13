import { normalizeIsbn } from "./book-input";

/** A reviewed suggestion, not a substitute for an editor checking the edition. */
export type BookLookup = {
  isbn13: string;
  title: string;
  authors: string[];
  firstPublishedYear: number | null;
  subjectSuggestions: string[];
  publisher: string;
  publicationYear: number | null;
  publicationDate: string;
  languageCode: string;
  pageCount: number | null;
  coverId: number | null;
  sourceUrl: string;
};
export type LookupOutcome =
  | { status: "found"; metadata: BookLookup }
  | { status: "invalid" | "not-found" | "unavailable" };

type RecordLike = Record<string, unknown>;
function record(value: unknown): RecordLike | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as RecordLike : null;
}
function strings(value: unknown, max = 20): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string").map((s) => s.trim()).filter(Boolean).slice(0, max) : [];
}
function text(value: unknown, max: number): string {
  return typeof value === "string" && value.trim().length <= max ? value.trim() : "";
}
function year(value: unknown): number | null {
  return Number.isInteger(value) && (value as number) >= 1450 && (value as number) <= 2100 ? value as number : null;
}
function positiveInt(value: unknown, max = 2147483647): number | null {
  return Number.isSafeInteger(value) && (value as number) > 0 && (value as number) <= max ? value as number : null;
}
function language(value: unknown): string {
  return typeof value === "string" && /^[a-z]{3}$/.test(value) ? value : "";
}

/** Require an exact ISBN hit: do not substitute a similar title or another edition. */
export function parseOpenLibrarySearch(payload: unknown, isbn13: string): BookLookup | null {
  const docs = record(payload)?.docs;
  if (!Array.isArray(docs)) return null;
  for (const value of docs.slice(0, 5)) {
    const doc = record(value);
    if (!doc || !strings(doc.isbn, 5000).some((candidate) => normalizeIsbn(candidate) === isbn13)) continue;
    const title = text(doc.title, 200);
    const authors = strings(doc.author_name, 8).filter((name) => name.length <= 90);
    if (title.length < 2 || authors.length === 0 || authors.join(", ").length > 300) continue;
    return {
      isbn13, title, authors,
      firstPublishedYear: year(doc.first_publish_year),
      // Search subjects may not be genres; show suggestions without auto-saving them.
      subjectSuggestions: strings(doc.subject, 20).filter((s) => s.length <= 40).slice(0, 6),
      publisher: text(strings(doc.publisher, 1)[0], 200),
      publicationYear: null, publicationDate: "", languageCode: "", pageCount: null,
      coverId: positiveInt(doc.cover_i), sourceUrl: `https://openlibrary.org/isbn/${isbn13}`,
    };
  }
  return null;
}

/** Edition-only fields, checked against the actual requested ISBN. */
export function mergeOpenLibraryEdition(work: BookLookup, payload: unknown): BookLookup {
  const edition = record(payload);
  if (!edition) return work;
  const matched = strings(edition.isbn_13, 30).some((isbn) => normalizeIsbn(isbn) === work.isbn13)
    || strings(edition.isbn_10, 30).some((isbn) => normalizeIsbn(isbn) === work.isbn13);
  if (!matched) return work;
  const publisher = strings(edition.publishers, 5).map((p) => text(p, 200)).find(Boolean);
  const publicationDate = text(edition.publish_date, 80);
  const yearMatch = publicationDate.match(/\b(1[4-9]\d{2}|20\d{2}|2100)\b/);
  const editionLanguages = Array.isArray(edition.languages) ? edition.languages : [];
  const lang = editionLanguages.map((entry) => record(entry)?.key).find((v) => typeof v === "string" && /^\/languages\/[a-z]{3}$/.test(v));
  const covers = Array.isArray(edition.covers) ? edition.covers : [];
  return {
    ...work,
    publisher: publisher || work.publisher,
    publicationDate,
    publicationYear: yearMatch ? Number(yearMatch[0]) : null,
    languageCode: typeof lang === "string" ? language(lang.slice(-3)) : work.languageCode,
    pageCount: positiveInt(edition.number_of_pages, 100000),
    coverId: covers.map((v) => positiveInt(v)).find((v): v is number => v !== null) ?? work.coverId,
  };
}

// These are fixed trusted hosts, not URLs accepted from users. Server-only lookup, admin initiated.
async function getOpenLibraryJson(url: string): Promise<unknown> {
  const email = process.env.OPEN_LIBRARY_CONTACT_EMAIL;
  const agent = email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ? `FRAMEWISE/0.5.1 (${email})` : "FRAMEWISE/0.5.1 (manual ISBN lookup)";
  const result = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": agent },
    next: { revalidate: 86400 },
    signal: AbortSignal.timeout(6500),
  });
  if (!result.ok) throw new Error(`Open Library HTTP ${result.status}`);
  // Bound data volume; avoid unexpectedly loading enormous catalogue responses.
  const contentLength = Number(result.headers.get("content-length"));
  if (contentLength > 750_000) throw new Error("Open Library response exceeds limit");
  const body = await result.text();
  if (body.length > 750_000) throw new Error("Open Library response exceeds limit");
  return JSON.parse(body) as unknown;
}

export async function lookupBookByIsbn(input: string): Promise<LookupOutcome> {
  const isbn13 = normalizeIsbn(input);
  if (!isbn13) return { status: "invalid" };
  const params = new URLSearchParams({
    isbn: isbn13,
    fields: "key,title,author_name,first_publish_year,cover_i,publisher,isbn,subject",
    limit: "5",
  });
  let metadata: BookLookup | null;
  try {
    metadata = parseOpenLibrarySearch(await getOpenLibraryJson(`https://openlibrary.org/search.json?${params}`), isbn13);
  } catch {
    return { status: "unavailable" };
  }
  if (!metadata) return { status: "not-found" };
  // Courtesy pacing for Open Library's anonymous 1-request/second limit.
  // Edition enrichment is best-effort; search-level metadata remains editable if unavailable.
  try {
    await new Promise((resolve) => setTimeout(resolve, 1050));
    metadata = mergeOpenLibraryEdition(metadata, await getOpenLibraryJson(`https://openlibrary.org/isbn/${isbn13}.json`));
  } catch {
    // The provider may not have detailed edition data; never block manual entry.
  }
  return { status: "found", metadata };
}
