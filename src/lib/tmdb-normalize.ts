import { z } from "zod";

const imagePathSchema = z.string().regex(/^\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i);
export type ImageSize = "w185" | "w342" | "w500" | "w780" | "original";
export function tmdbImageUrl(path: string | null | undefined, size: ImageSize = "w500") {
  if (!path || !imagePathSchema.safeParse(path).success) return null;
  return `https://image.tmdb.org/t/p/${size}${path}`;
}

export const searchMovieSchema = z.object({
  id: z.number().int().positive(),
  title: z.string(),
  overview: z.string().nullish(),
  release_date: z.string().nullish(),
  poster_path: z.string().nullish(),
  adult: z.boolean().optional(),
  genre_ids: z.array(z.number().int()).optional(),
});

const castSchema = z.object({
  id: z.number().int().positive().optional(),
  name: z.string(), character: z.string().nullish(), order: z.number().int().optional(),
  profile_path: z.string().nullish(),
});
const videoSchema = z.object({
  id: z.string(), key: z.string(), site: z.string(), type: z.string(), name: z.string().default("Trailer"),
  official: z.boolean().optional(),
});
export const detailMovieSchema = searchMovieSchema.extend({
  genres: z.array(z.object({ id: z.number(), name: z.string() })).default([]),
  backdrop_path: z.string().nullish(),
  runtime: z.number().int().nullish(),
  tagline: z.string().nullish(),
  original_language: z.string().nullish(),
  production_countries: z.array(z.object({ iso_3166_1: z.string(), name: z.string() })).default([]),
  credits: z.object({
    cast: z.array(castSchema).default([]),
    crew: z.array(z.object({ name: z.string(), job: z.string() })).default([]),
  }).optional(),
  videos: z.object({ results: z.array(videoSchema).default([]) }).optional(),
  recommendations: z.object({ results: z.array(searchMovieSchema).default([]) }).optional(),
});
export const tmdbMovieListSchema = z.object({
  page: z.number().int().positive().default(1),
  total_pages: z.number().int().min(0).default(0),
  results: z.array(searchMovieSchema).default([]),
});
export const tmdbPersonSchema = z.object({
  id: z.number().int().positive(), name: z.string(), biography: z.string().nullish(),
  profile_path: z.string().nullish(), birthday: z.string().nullish(), place_of_birth: z.string().nullish(),
  movie_credits: z.object({
    cast: z.array(z.object({ id: z.number().int().positive(), title: z.string(), character: z.string().nullish(), release_date: z.string().nullish(), poster_path: z.string().nullish(), adult: z.boolean().optional() })).default([]),
  }).optional(),
});
export type TmdbSearchMovie = z.infer<typeof searchMovieSchema>;
export type TmdbMovieDetails = z.infer<typeof detailMovieSchema>;
export type TmdbPerson = z.infer<typeof tmdbPersonSchema>;
export type TmdbMovieList = z.infer<typeof tmdbMovieListSchema>;
export type CastMember = z.infer<typeof castSchema>;

export function releaseYear(date: string | null | undefined): number | null {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const d = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== date) return null;
  return d.getUTCFullYear();
}
export function slugForImportedMovie(title: string, year: number, externalId: number) {
  const base = title.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 64).replace(/-$/g, "");
  return `${base || "movie"}-${year}-tmdb-${externalId}`;
}
export function directorFor(details: TmdbMovieDetails) {
  return details.credits?.crew.find((c) => c.job === "Director")?.name ?? "Unknown";
}
export function castFor(details: TmdbMovieDetails) {
  return (details.credits?.cast ?? []).slice().sort((a, b) => (a.order ?? 999) - (b.order ?? 999)).slice(0, 30);
}
export function pickTrailer(details: TmdbMovieDetails) {
  const trailers = (details.videos?.results ?? []).filter((v) => v.site === "YouTube" && v.type === "Trailer" && /^[A-Za-z0-9_-]{11}$/.test(v.key));
  return trailers.find((v) => v.official) ?? trailers[0] ?? null;
}
export function movieMetadata(details: TmdbMovieDetails) {
  const year = releaseYear(details.release_date);
  if (year === null) throw new Error("TMDB movie has no valid release date");
  if (details.adult) throw new Error("Adult titles are not supported by this importer");
  const cast = castFor(details);
  return {
    title: details.title.slice(0, 300),
    synopsis: (details.overview ?? "No synopsis available.").slice(0, 10_000),
    releaseYear: year,
    releaseDate: new Date(`${details.release_date}T00:00:00.000Z`),
    director: directorFor(details).slice(0, 300),
    genres: details.genres.map((g) => g.name).slice(0, 15),
    posterUrl: tmdbImageUrl(details.poster_path, "w500"),
    backdropUrl: tmdbImageUrl(details.backdrop_path, "w780"),
    runtimeMinutes: details.runtime && details.runtime > 0 ? details.runtime : null,
    tagline: details.tagline?.slice(0, 500) || null,
    originalLanguage: details.original_language?.slice(0, 15).toLowerCase() || null,
    originCountries: details.production_countries.map((c) => c.iso_3166_1.toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c)).slice(0, 12),
    castSearchText: cast.map((person) => person.name.trim()).filter(Boolean).join(" | ").slice(0, 5000),
    castMembers: cast.map((person) => ({ id: person.id ?? null, name: person.name.slice(0, 200), character: (person.character ?? "").slice(0, 200), profilePath: person.profile_path ?? null })),
    tmdbLastSyncedAt: new Date(),
  };
}

const storedCastSchema = z.array(z.object({
  id: z.number().int().positive().nullish(),
  name: z.string(), character: z.string().optional(), profilePath: z.string().nullish(),
}));
export function parseStoredCast(value: unknown) {
  const parsed = storedCastSchema.safeParse(value);
  return parsed.success ? parsed.data : [];
}
