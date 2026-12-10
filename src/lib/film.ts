import { Prisma } from "@prisma/client";
import type { FilmDetails, Work } from "@prisma/client";

/**
 * Films on the shared Work foundation.
 *
 * Every title FRAMEWISE covers (films now; books, shows, podcasts, games and music later)
 * is one `Work` row. Film-only facts live in `FilmDetails`. Pages keep working with the
 * familiar film fields (`synopsis`, `posterUrl`, `originCountries`, …) through `toFilm`,
 * so the change of storage stays behind the scenes.
 *
 * Kept free of `server-only` so unit tests can import it.
 */

export const filmInclude = { film: true } as const satisfies Prisma.WorkInclude;
export type WorkWithFilm = Work & { film: FilmDetails | null };

/** Every film query goes through here, so later media types never appear on film pages. */
export function filmWhere(where: Prisma.WorkWhereInput = {}): Prisma.WorkWhereInput {
  return { ...where, mediaType: "FILM" };
}

/** Matches the database's search text (lower-cased title, synopsis and credits, trigram-indexed). */
export function filmSearchWhere(query: string): Prisma.WorkWhereInput {
  const needle = query.trim().toLowerCase();
  return needle ? { searchText: { contains: needle } } : {};
}

export type Film = {
  id: string;
  slug: string;
  title: string;
  synopsis: string;
  releaseYear: number;
  releaseDate: Date | null;
  genres: string[];
  posterUrl: string | null;
  backdropUrl: string | null;
  originalLanguage: string | null;
  originCountries: string[];
  editorPick: boolean;
  createdAt: Date;
  updatedAt: Date;
  director: string;
  tmdbId: number | null;
  runtimeMinutes: number | null;
  tagline: string | null;
  castMembers: Prisma.JsonValue | null;
  castSearchText: string | null;
  tmdbLastSyncedAt: Date | null;
  ratingCount: number;
  ratingSum: number;
  reviewCount: number;
};

export function toFilm(work: WorkWithFilm): Film {
  const film = work.film;
  return {
    id: work.id,
    slug: work.slug,
    title: work.title,
    synopsis: work.summary,
    // Film writes always supply a year (see filmCreateInput); 0 only guards bad legacy rows.
    releaseYear: work.releaseYear ?? 0,
    releaseDate: work.releaseDate,
    genres: work.genres,
    posterUrl: work.imageUrl,
    backdropUrl: work.backdropUrl,
    originalLanguage: work.originalLanguage,
    originCountries: work.countries,
    editorPick: work.editorPick,
    createdAt: work.createdAt,
    updatedAt: work.updatedAt,
    director: film?.director ?? "",
    tmdbId: film?.tmdbId ?? null,
    runtimeMinutes: film?.runtimeMinutes ?? null,
    tagline: film?.tagline ?? null,
    castMembers: film?.castMembers ?? null,
    castSearchText: film?.castSearchText ?? null,
    tmdbLastSyncedAt: film?.tmdbLastSyncedAt ?? null,
    ratingCount: work.ratingCount,
    ratingSum: work.ratingSum,
    reviewCount: work.reviewCount,
  };
}

/**
 * Community score from the totals the database keeps on every Work. Same rule as
 * `communityScore`: ratings from members whose review a moderator hid are left out.
 */
export function storedScore(work: { ratingCount: number; ratingSum: number }) {
  return {
    count: work.ratingCount,
    mean: work.ratingCount > 0 ? work.ratingSum / work.ratingCount : null,
  };
}

/** Film fields as the TMDB importer, seed and tests describe them (the old Movie shape). */
export type FilmFields = {
  title: string;
  synopsis: string;
  releaseYear: number;
  director: string;
  genres?: string[];
  releaseDate?: Date | null;
  posterUrl?: string | null;
  backdropUrl?: string | null;
  originalLanguage?: string | null;
  originCountries?: string[];
  editorPick?: boolean;
  tmdbId?: number | null;
  runtimeMinutes?: number | null;
  tagline?: string | null;
  castMembers?: Prisma.InputJsonValue | null;
  castSearchText?: string | null;
  tmdbLastSyncedAt?: Date | null;
  createdAt?: Date;
};

function has<K extends keyof FilmFields>(fields: Partial<FilmFields>, key: K) {
  return Object.prototype.hasOwnProperty.call(fields, key) && fields[key] !== undefined;
}

/** Shared-title columns from film fields; only keys that are present are written. */
export function workDataFromFilm(fields: Partial<FilmFields>) {
  return {
    ...(has(fields, "title") && { title: fields.title }),
    ...(has(fields, "synopsis") && { summary: fields.synopsis }),
    ...(has(fields, "releaseYear") && { releaseYear: fields.releaseYear }),
    ...(has(fields, "releaseDate") && { releaseDate: fields.releaseDate }),
    ...(has(fields, "genres") && { genres: fields.genres }),
    ...(has(fields, "posterUrl") && { imageUrl: fields.posterUrl }),
    ...(has(fields, "backdropUrl") && { backdropUrl: fields.backdropUrl }),
    ...(has(fields, "originalLanguage") && { originalLanguage: fields.originalLanguage }),
    ...(has(fields, "originCountries") && { countries: fields.originCountries }),
    ...(has(fields, "editorPick") && { editorPick: fields.editorPick }),
    ...(has(fields, "createdAt") && { createdAt: fields.createdAt }),
  } satisfies Prisma.WorkUpdateInput;
}

function jsonOrNull(value: Prisma.InputJsonValue | null | undefined) {
  return value === null ? Prisma.DbNull : value;
}

/** Film-only columns from film fields; only keys that are present are written. */
export function filmDetailsData(fields: Partial<FilmFields>) {
  return {
    ...(has(fields, "director") && { director: fields.director }),
    ...(has(fields, "tmdbId") && { tmdbId: fields.tmdbId }),
    ...(has(fields, "runtimeMinutes") && { runtimeMinutes: fields.runtimeMinutes }),
    ...(has(fields, "tagline") && { tagline: fields.tagline }),
    ...(has(fields, "castMembers") && { castMembers: jsonOrNull(fields.castMembers) }),
    ...(has(fields, "castSearchText") && { castSearchText: fields.castSearchText }),
    ...(has(fields, "tmdbLastSyncedAt") && { tmdbLastSyncedAt: fields.tmdbLastSyncedAt }),
  } satisfies Prisma.FilmDetailsUpdateWithoutWorkInput;
}

/** Create input for a new film: one Work row plus its FilmDetails, written together. */
export function filmCreateInput(slug: string, fields: FilmFields): Prisma.WorkCreateInput {
  return {
    mediaType: "FILM",
    slug,
    title: fields.title,
    summary: fields.synopsis,
    ...workDataFromFilm(fields),
    film: { create: { director: fields.director, ...filmDetailsData(fields) } },
  };
}

/** Update input for an existing film; FilmDetails is created if a legacy row lacks it. */
export function filmUpdateInput(fields: Partial<FilmFields>): Prisma.WorkUpdateInput {
  const details = filmDetailsData(fields);
  return {
    ...workDataFromFilm(fields),
    ...(Object.keys(details).length > 0 && {
      film: { upsert: { create: { director: fields.director ?? "", ...details }, update: details } },
    }),
  };
}
