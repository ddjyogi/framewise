import "server-only";
import { z } from "zod";
import { worldQuery, type WorldFilters } from "./tmdb-query";
import {
  detailMovieSchema, searchMovieSchema, tmdbMovieListSchema, tmdbPersonSchema,
  type TmdbMovieDetails, type TmdbMovieList, type TmdbPerson, type TmdbSearchMovie,
} from "./tmdb-normalize";

export function tmdbConfigured(): boolean {
  return Boolean(process.env.TMDB_READ_TOKEN?.trim());
}

async function tmdbGet(path: string, query?: Record<string, string>): Promise<unknown> {
  const token = process.env.TMDB_READ_TOKEN?.trim();
  if (!token) throw new Error("TMDB is not configured");
  // Only internal call sites with fixed paths and validated numeric IDs should call this function.
  const url = new URL(`https://api.themoviedb.org/3${path}`);
  url.searchParams.set("language", "en-US");
  if (query) for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
  const response = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
    next: { revalidate: 3600 },
  });
  if (!response.ok) throw new Error(`TMDB lookup failed (${response.status})`);
  return response.json() as Promise<unknown>;
}

export async function searchTmdbMovies(input: string): Promise<TmdbSearchMovie[]> {
  const query = input.trim().slice(0, 80);
  if (query.length < 2) return [];
  const raw = await tmdbGet("/search/movie", { query, include_adult: "false", page: "1" });
  const parsed = z.object({ results: z.array(searchMovieSchema).default([]) }).parse(raw);
  return parsed.results.filter((movie) => movie.adult !== true && movie.title.trim() && movie.release_date);
}

export async function getTmdbMovieDetails(tmdbId: number): Promise<TmdbMovieDetails> {
  if (!Number.isSafeInteger(tmdbId) || tmdbId < 1) throw new Error("Invalid TMDB ID");
  const raw = await tmdbGet(`/movie/${tmdbId}`, { append_to_response: "credits,videos,recommendations" });
  const parsed = detailMovieSchema.parse(raw);
  if (parsed.id !== tmdbId || parsed.adult) throw new Error("Unexpected TMDB movie response");
  return parsed;
}

export type TmdbShelf = "trending" | "popular" | "top_rated" | "now_playing";
const shelfPaths: Record<TmdbShelf, string> = {
  trending: "/trending/movie/week",
  popular: "/movie/popular",
  top_rated: "/movie/top_rated",
  now_playing: "/movie/now_playing",
};
export async function getTmdbShelf(shelf: TmdbShelf): Promise<TmdbMovieList> {
  const raw = await tmdbGet(shelfPaths[shelf], { page: "1" });
  const parsed = tmdbMovieListSchema.parse(raw);
  return { ...parsed, results: parsed.results.filter((movie) => !movie.adult && movie.title.trim()) };
}

export async function discoverTmdbMovies(filters: WorldFilters): Promise<TmdbMovieList> {
  const raw = await tmdbGet("/discover/movie", worldQuery(filters));
  const parsed = tmdbMovieListSchema.parse(raw);
  return { ...parsed, results: parsed.results.filter((movie) => !movie.adult && movie.title.trim()) };
}

export async function getTmdbPerson(tmdbPersonId: number): Promise<TmdbPerson> {
  if (!Number.isSafeInteger(tmdbPersonId) || tmdbPersonId < 1) throw new Error("Invalid TMDB person ID");
  const raw = await tmdbGet(`/person/${tmdbPersonId}`, { append_to_response: "movie_credits" });
  const person = tmdbPersonSchema.parse(raw);
  if (person.id !== tmdbPersonId) throw new Error("Unexpected TMDB person response");
  return person;
}
