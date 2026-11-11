/** Public editorial discovery is read-only. Never accept a status or publishAt filter from URL input. */
export type EditorialSort = "newest" | "oldest";
export type EditorialCategory = "all" | "review" | "feature";
export type EditorialQuery = {
  q: string;
  type: EditorialCategory;
  author: string;
  sort: EditorialSort;
  page: number;
};
export type EditorialQueryParams = Record<string, string | string[] | undefined>;

function single(raw: string | string[] | undefined): string {
  return typeof raw === "string" ? raw : "";
}

export function parseEditorialQuery(raw: EditorialQueryParams): EditorialQuery {
  const q = single(raw.q).trim().slice(0, 90);
  const category = single(raw.type);
  const sort = single(raw.sort);
  const handle = single(raw.author).trim().toLowerCase();
  const pageValue = single(raw.page);
  const page = /^\d{1,5}$/.test(pageValue) ? Number(pageValue) : 1;
  return {
    q,
    type: category === "review" || category === "feature" ? category : "all",
    author: /^[a-z0-9_]{3,32}$/.test(handle) ? handle : "",
    sort: sort === "oldest" ? "oldest" : "newest",
    page: Math.max(1, Math.min(9999, page)),
  };
}

export function editorialSearchHref(filters: EditorialQuery, page = filters.page): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.type !== "all") params.set("type", filters.type);
  if (filters.author) params.set("author", filters.author);
  if (filters.sort !== "newest") params.set("sort", filters.sort);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return `/reviews${query ? `?${query}` : ""}`;
}

export function readingTimeMinutes(body: string): number {
  const words = body.trim().split(/\s+/u).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 220));
}

export function authorDirectoryPage(raw: string | string[] | undefined): number {
  const value = single(raw);
  return /^\d{1,5}$/.test(value) ? Math.max(1, Math.min(9999, Number(value))) : 1;
}

/** Safe copy for public previews and discovery metadata. Spoiler-flagged summaries remain behind consent. */
export function publicEditorialExcerpt(article: { containsSpoilers: boolean; excerpt: string }): string {
  return article.containsSpoilers
    ? "This article contains spoilers. Open the article to reveal its content."
    : article.excerpt;
}
