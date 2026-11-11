export type WorldFilters = {
  language?: string; country?: string; genre?: number; year?: number;
  sort?: "popular" | "top" | "newest"; page?: number;
};
export function worldQuery(filters: WorldFilters): Record<string, string> {
  const query: Record<string, string> = {
    include_adult: "false", page: String(filters.page ?? 1),
    sort_by: filters.sort === "top" ? "vote_average.desc" : filters.sort === "newest" ? "primary_release_date.desc" : "popularity.desc",
  };
  if (filters.sort === "top") query["vote_count.gte"] = "200";
  if (filters.language) query.with_original_language = filters.language;
  if (filters.country) query.with_origin_country = filters.country;
  if (filters.genre) query.with_genres = String(filters.genre);
  if (filters.year) query.primary_release_year = String(filters.year);
  return query;
}
