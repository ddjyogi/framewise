import { createHash } from "node:crypto";
import { z } from "zod";

export const bookInputSchema = z.object({
  title: z.string().trim().min(2).max(200),
  authors: z.string().trim().min(2).max(300),
  summary: z.string().trim().min(20).max(5000),
  genres: z.string().max(200),
  firstPublishedYear: z.union([z.literal(""), z.coerce.number().int().min(1450).max(2100)]),
  isbn13: z.string().trim().max(24),
});

export function normalizeIsbn13(input: string) {
  const digits = input.replace(/[ -]/g, "");
  if (!digits) return null;
  if (!/^97[89]\d{10}$/.test(digits)) return null;
  const total = digits.slice(0, 12).split("").reduce((sum, char, index) => sum + Number(char) * (index % 2 ? 3 : 1), 0);
  return (10 - total % 10) % 10 === Number(digits[12]) ? digits : null;
}

export function parseBookInput(form: FormData) {
  const parsed = bookInputSchema.safeParse({
    title: form.get("title"), authors: form.get("authors"), summary: form.get("summary"),
    genres: form.get("genres"), firstPublishedYear: form.get("firstPublishedYear") ?? "", isbn13: form.get("isbn13") ?? "",
  });
  if (!parsed.success) return null;
  const input = parsed.data;
  const authorNames = input.authors.split(",").map((s) => s.trim()).filter(Boolean);
  const genres = input.genres.split(",").map((s) => s.trim()).filter(Boolean);
  if (!authorNames.length || authorNames.length > 8 || genres.length > 8 || genres.some((g) => g.length > 40)) return null;
  const isbn13 = input.isbn13 ? normalizeIsbn13(input.isbn13) : null;
  if (input.isbn13 && !isbn13) return null;
  return {
    title: input.title, authorNames, authorSearchText: authorNames.join(" "), summary: input.summary,
    genres, firstPublishedYear: input.firstPublishedYear === "" ? null : input.firstPublishedYear, isbn13,
  };
}

// A stable identity for a title plus named authors; ISBNs belong to editions.
export function bookWorkKey(title: string, authors: readonly string[]) {
  const normalize = (value: string) => value.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("en");
  return createHash("sha256").update(JSON.stringify([normalize(title), authors.map(normalize)])).digest("hex");
}
