/** Bounded, deterministic filters shared by the catalogue and test suite. */
export const GENRES = ["Action", "Adventure", "Animation", "Comedy", "Crime", "Documentary", "Drama", "Family", "Fantasy", "History", "Horror", "Music", "Mystery", "Romance", "Science Fiction", "Thriller", "War", "Western"] as const;
export const LANGUAGES = [
  ["en", "English"], ["hi", "Hindi"], ["fr", "French"], ["ko", "Korean"], ["ja", "Japanese"],
  ["es", "Spanish"], ["ta", "Tamil"], ["te", "Telugu"], ["ml", "Malayalam"],
  ["pa", "Punjabi"], ["de", "German"], ["ar", "Arabic"], ["zh", "Chinese"],
  ["pt", "Portuguese"], ["it", "Italian"], ["bn", "Bengali"],
] as const;
export const COUNTRIES = [
  ["US", "United States"], ["IN", "India"], ["GB", "United Kingdom"], ["CA", "Canada"],
  ["JP", "Japan"], ["KR", "South Korea"], ["FR", "France"], ["ES", "Spain"],
  ["DE", "Germany"], ["CN", "China"], ["AU", "Australia"], ["NG", "Nigeria"],
] as const;
export const TMDB_GENRES = [
  [28, "Action"], [12, "Adventure"], [16, "Animation"], [35, "Comedy"], [80, "Crime"],
  [99, "Documentary"], [18, "Drama"], [10751, "Family"], [14, "Fantasy"],
  [36, "History"], [27, "Horror"], [10402, "Music"], [9648, "Mystery"],
  [10749, "Romance"], [878, "Science Fiction"], [53, "Thriller"], [10752, "War"], [37, "Western"],
] as const;

export type CatalogueQuery = { q?: string; genre?: string; year?: string; from?: string; to?: string; language?: string; country?: string; sort?: string; page?: string; runtime?: string };
const asString = (v: unknown) => typeof v === "string" ? v : "";
const asYear = (v: unknown) => {
  const raw = asString(v);
  return /^\d{4}$/.test(raw) && +raw >= 1888 && +raw <= 2100 ? +raw : null;
};
export function parseCatalogueQuery(q: CatalogueQuery) {
  const genre = asString(q.genre);
  const language = asString(q.language).toLowerCase();
  const country = asString(q.country).toUpperCase();
  const sorts = ["title", "newest", "oldest", "recent"];
  const rawPage = asString(q.page);
  const pageNumber = /^\d+$/.test(rawPage) ? Number(rawPage) : 1;
  const from = asYear(q.from);
  const to = asYear(q.to);
  return {
    q: asString(q.q).trim().slice(0, 100),
    genre: GENRES.includes(genre as (typeof GENRES)[number]) ? genre : "",
    language: LANGUAGES.some(([key]) => key === language) ? language : "",
    country: COUNTRIES.some(([key]) => key === country) ? country : "",
    year: asYear(q.year),
    from: from !== null && to !== null && from > to ? to : from,
    to: from !== null && to !== null && from > to ? from : to,
    sort: sorts.includes(asString(q.sort)) ? asString(q.sort) : "title",
    runtime: ["short", "feature", "long"].includes(asString(q.runtime)) ? asString(q.runtime) : "",
    page: Number.isSafeInteger(pageNumber) ? Math.max(1, Math.min(1000, pageNumber)) : 1,
  };
}
export function parseWorldQuery(q: { language?: string; country?: string; genre?: string; year?: string; sort?: string; page?: string }) {
  const parsed = parseCatalogueQuery(q);
  const genre = Number(q.genre);
  // Keep the validated sort as a literal union, not the broad string type.
  const sort: "popular" | "top" | "newest" =
    q.sort === "top" || q.sort === "newest" ? q.sort : "popular";
  return {
    language: parsed.language || undefined,
    country: parsed.country || undefined,
    genre: TMDB_GENRES.some(([code]) => code === genre) ? genre : undefined,
    year: parsed.year ?? undefined,
    sort,
    page: Math.min(50, parsed.page),
  };
}

export type GenreFilm = { id: string; genres: string[] };
export function recommendFromGenres<T extends GenreFilm>(films: readonly T[], weights: ReadonlyMap<string, number>, excluded: ReadonlySet<string>, take = 8) {
  return films.filter((movie) => !excluded.has(movie.id))
    .map((movie) => {
      const matched = movie.genres.map((genre) => ({ genre, weight: weights.get(genre) ?? 0 })).filter((g) => g.weight > 0).sort((a, b) => b.weight - a.weight);
      return { movie, score: matched.reduce((acc, g) => acc + g.weight, 0), reason: matched[0]?.genre ?? "" };
    })
    .filter((match) => match.score > 0)
    .sort((a, b) => b.score - a.score || a.movie.id.localeCompare(b.movie.id))
    .slice(0, take);
}
export function activityScores(movieIds: readonly string[], reviewIds: readonly string[], watchIds: readonly string[]) {
  const scores = new Map<string, number>();
  for (const [values, weight] of [[movieIds, 1], [reviewIds, 3], [watchIds, 2]] as const) {
    for (const id of values) scores.set(id, (scores.get(id) ?? 0) + weight);
  }
  return scores;
}
