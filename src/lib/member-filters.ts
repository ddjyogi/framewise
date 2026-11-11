// The query string is not trusted input. Only explicit options may affect queries.
export type WatchlistFilter = "all" | "want" | "watched";
export type WatchlistSort = "recent" | "oldest" | "title";
export type RatingSort = "newest" | "oldest" | "highest" | "lowest";
export type ReviewStatusFilter = "all" | "visible" | "hidden";
export type ReviewSort = "newest" | "oldest";

export function watchlistFilter(value: unknown): WatchlistFilter {
  return value === "want" || value === "watched" ? value : "all";
}
export function watchlistSort(value: unknown): WatchlistSort {
  return value === "oldest" || value === "title" ? value : "recent";
}
export function ratingSort(value: unknown): RatingSort {
  return value === "oldest" || value === "highest" || value === "lowest" ? value : "newest";
}
export function reviewStatusFilter(value: unknown): ReviewStatusFilter {
  return value === "visible" || value === "hidden" ? value : "all";
}
export function reviewSort(value: unknown): ReviewSort {
  return value === "oldest" ? value : "newest";
}
export function historyPage(value: unknown): number {
  if (typeof value !== "string" || !/^[1-9][0-9]{0,3}$/.test(value)) return 1;
  return Math.min(1000, Number(value));
}
export function memberNote(value: unknown): { valid: boolean; note: string | null } {
  if (typeof value !== "string") return { valid: false, note: null };
  const trimmed = value.trim();
  return trimmed.length > 280 ? { valid: false, note: null } : { valid: true, note: trimmed || null };
}
