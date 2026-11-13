import { createHash } from "node:crypto";
import { z } from "zod";

export const bookInputSchema = z.object({
  title: z.string().trim().min(2).max(200),
  authors: z.string().trim().min(2).max(300),
  summary: z.string().trim().min(20).max(5000),
  genres: z.string().max(200),
  firstPublishedYear: z.union([z.literal(""), z.coerce.number().int().min(1450).max(2100)]),
  isbn13: z.string().trim().max(24),
  publisher: z.string().trim().max(200).default(""),
  publicationYear: z.union([z.literal(""), z.coerce.number().int().min(1450).max(2100)]).default(""),
  publicationDate: z.string().trim().max(80).default(""),
  languageCode: z.string().trim().max(3).default(""),
  pageCount: z.union([z.literal(""), z.coerce.number().int().min(1).max(100000)]).default(""),
  coverId: z.string().trim().max(12).default(""),
  metadataIsbn13: z.string().trim().max(24).default(""),
});

export function normalizeIsbn13(input: string) {
  const digits = input.replace(/[ -]/g, "");
  if (!digits) return null;
  if (!/^97[89]\d{10}$/.test(digits)) return null;
  const total = digits.slice(0, 12).split("").reduce((sum, char, index) => sum + Number(char) * (index % 2 ? 3 : 1), 0);
  return (10 - total % 10) % 10 === Number(digits[12]) ? digits : null;
}

/** Validate ISBN-10 and normalize it to its equivalent ISBN-13. */
export function normalizeIsbn(input: string): string | null {
  const compact = input.replace(/[ -]/g, "");
  if (/^\d{13}$/.test(compact)) return normalizeIsbn13(compact);
  if (!/^\d{9}[\dXx]$/.test(compact)) return null;
  const checksum = compact.split("").reduce((sum, char, index) =>
    sum + (10 - index) * (char.toUpperCase() === "X" ? 10 : Number(char)), 0);
  if (checksum % 11 !== 0) return null;
  const prefix = `978${compact.slice(0, 9)}`;
  const total = prefix.split("").reduce((sum, char, index) => sum + Number(char) * (index % 2 ? 3 : 1), 0);
  return `${prefix}${(10 - total % 10) % 10}`;
}

export function parseBookInput(form: FormData) {
  const parsed = bookInputSchema.safeParse({
    title: form.get("title"), authors: form.get("authors"), summary: form.get("summary"),
    genres: form.get("genres"), firstPublishedYear: form.get("firstPublishedYear") ?? "", isbn13: form.get("isbn13") ?? "",
    publisher: form.get("publisher") ?? "", publicationYear: form.get("publicationYear") ?? "",
    publicationDate: form.get("publicationDate") ?? "", languageCode: form.get("languageCode") ?? "",
    pageCount: form.get("pageCount") ?? "", coverId: form.get("coverId") ?? "",
    metadataIsbn13: form.get("metadataIsbn13") ?? "",
  });
  if (!parsed.success) return null;
  const input = parsed.data;
  const authorNames = input.authors.split(",").map((s) => s.trim()).filter(Boolean);
  const genres = input.genres.split(",").map((s) => s.trim()).filter(Boolean);
  if (!authorNames.length || authorNames.length > 8 || genres.length > 8 || genres.some((g) => g.length > 40)) return null;
  const isbn13 = input.isbn13 ? normalizeIsbn(input.isbn13) : null;
  if (input.isbn13 && !isbn13) return null;
  if (input.languageCode && !/^[a-z]{3}$/.test(input.languageCode)) return null;
  if (input.publicationDate && !/^[\p{L}0-9 .,/-]+$/u.test(input.publicationDate)) return null;
  const parsedCoverId = input.coverId ? Number(input.coverId) : null;
  if (parsedCoverId !== null && (!Number.isSafeInteger(parsedCoverId) || parsedCoverId <= 0 || parsedCoverId > 2147483647)) return null;
  const sourced = Boolean(isbn13 && input.metadataIsbn13 && normalizeIsbn(input.metadataIsbn13) === isbn13);
  const edition = {
    publisher: input.publisher || null, publicationYear: input.publicationYear === "" ? null : input.publicationYear,
    publicationDate: input.publicationDate || null, languageCode: input.languageCode || null,
    pageCount: input.pageCount === "" ? null : input.pageCount,
    metadataSource: sourced ? "OPEN_LIBRARY" : null,
  };
  return {
    title: input.title, authorNames, authorSearchText: authorNames.join(" "), summary: input.summary,
    genres, firstPublishedYear: input.firstPublishedYear === "" ? null : input.firstPublishedYear, isbn13,
    edition, coverId: sourced ? parsedCoverId : null,
  };
}

// A stable identity for a title plus named authors; ISBNs belong to editions.
export function bookWorkKey(title: string, authors: readonly string[]) {
  const normalize = (value: string) => value.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("en");
  return createHash("sha256").update(JSON.stringify([normalize(title), authors.map(normalize)])).digest("hex");
}
