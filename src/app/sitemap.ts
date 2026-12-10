import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { filmWhere } from "@/lib/film";
import { booksEnabled } from "@/lib/features";
import { publishedEditorialWhere } from "@/lib/editorial";
import { indexingOrigin, safePublicPath } from "@/lib/launch-seo";

// No database read or public URLs until indexing is explicitly enabled.
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = indexingOrigin();
  if (!origin) return [];
  const now = new Date();
  const visible = publishedEditorialWhere(now);
  const [movies, books, articles, authors] = await Promise.all([
    db.work.findMany({ where: filmWhere(), select: { slug: true, updatedAt: true }, orderBy: { createdAt: "desc" }, take: 10000 }),
    booksEnabled() ? db.book.findMany({ select: { slug: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 10000 }) : Promise.resolve([]),
    db.editorialArticle.findMany({ where: visible, select: { slug: true, updatedAt: true }, orderBy: { publishAt: "desc" }, take: 10000 }),
    db.user.findMany({ where: { authoredArticles: { some: visible } }, select: { handle: true }, orderBy: { handle: "asc" }, take: 5000 }),
  ]);
  const bookPages = booksEnabled() ? ["/books", "/books/community"] : [];
  const pages: MetadataRoute.Sitemap = ["/", "/movies", ...bookPages, "/discover", "/discover/world", "/genres", "/reviews", "/authors", "/about"].map((path) => ({
    url: `${origin}${path}`, changeFrequency: "weekly" as const, priority: path === "/" ? 1 : 0.6,
  }));
  for (const movie of movies) {
    const path = safePublicPath("movie", movie.slug);
    if (path) pages.push({ url: origin + path, lastModified: movie.updatedAt, changeFrequency: "monthly", priority: 0.7 });
  }
  for (const book of books) {
    const path = safePublicPath("book", book.slug);
    if (path) pages.push({ url: origin + path, lastModified: book.createdAt, changeFrequency: "monthly", priority: 0.7 });
  }
  for (const article of articles) {
    const path = safePublicPath("article", article.slug);
    if (path) pages.push({ url: origin + path, lastModified: article.updatedAt, changeFrequency: "monthly", priority: 0.7 });
  }
  for (const author of authors) {
    const path = safePublicPath("author", author.handle);
    if (path) pages.push({ url: origin + path, changeFrequency: "monthly", priority: 0.4 });
  }
  return pages;
}
