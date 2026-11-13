/**
 * M5.3: inspectable, deterministic reading recommendations and insight helpers.
 * Inputs here are private only when called from an authenticated route. Public
 * profile interests must be derived exclusively from visible review records.
 */
export type ShelfState = "WANT_TO_READ" | "READING" | "READ";
export type ShelfGenreSignal = { state: ShelfState; book: { genres: readonly string[] } };
export type RatingGenreSignal = { score: number; book: { genres: readonly string[] } };
export type GenreInterest = { genre: string; weight: number };
export type BookSuggestion = {
  slug: string;
  title: string;
  genres: readonly string[];
  createdAt: Date;
};
export type RankedSuggestion<T extends BookSuggestion> = {
  book: T;
  matchedGenres: string[];
  affinity: number;
  explanation: string;
};

function normalizedGenre(value: string): string | null {
  const trimmed = value.trim();
  return trimmed && trimmed.length <= 40 ? trimmed.toLocaleLowerCase("en") : null;
}

/** Prefer finished/current books over wishlists; positive ratings also inform taste. */
export function readingGenreInterests(
  shelf: readonly ShelfGenreSignal[],
  ratings: readonly RatingGenreSignal[],
): GenreInterest[] {
  const preferences = new Map<string, GenreInterest>();
  const add = (genres: readonly string[], weight: number) => {
    const seen = new Set<string>();
    for (const genre of genres.slice(0, 8)) {
      const key = normalizedGenre(genre);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const existing = preferences.get(key);
      preferences.set(key, { genre: existing?.genre ?? genre.trim(), weight: (existing?.weight ?? 0) + weight });
    }
  };
  for (const entry of shelf) add(entry.book.genres, entry.state === "READ" ? 3 : entry.state === "READING" ? 2 : 1);
  for (const rating of ratings) {
    if (rating.score >= 7 && rating.score <= 10) add(rating.book.genres, rating.score >= 9 ? 3 : 2);
  }
  return [...preferences.values()].sort((a, b) => b.weight - a.weight || a.genre.localeCompare(b.genre, "en"));
}

/** Recommendations never use private data for a public page; callers authorize. */
export function rankReadingSuggestions<T extends BookSuggestion>(
  books: readonly T[], interests: readonly GenreInterest[],
): RankedSuggestion<T>[] {
  const genreWeights = new Map(interests.map((interest) => [normalizedGenre(interest.genre), interest.weight]));
  return books.map((book) => {
    const matchedGenres: string[] = [];
    const seen = new Set<string>();
    let affinity = 0;
    for (const genre of book.genres) {
      const key = normalizedGenre(genre);
      const weight = key ? genreWeights.get(key) : undefined;
      if (key && !seen.has(key) && weight) {
        matchedGenres.push(genre);
        seen.add(key);
        affinity += weight;
      }
    }
    return {
      book, matchedGenres, affinity,
      explanation: matchedGenres.length
        ? `Matches your interest in ${matchedGenres.slice(0, 2).join(" and ")}.`
        : "A recent addition to the FRAMEWISE book catalogue.",
    };
  }).sort((a, b) => b.affinity - a.affinity || b.book.createdAt.getTime() - a.book.createdAt.getTime() || a.book.title.localeCompare(b.book.title, "en"));
}

/** Public genre tags must be passed *only* the already-filtered VISIBLE reviews. */
export function publicReviewedGenres(reviews: readonly { book: { genres: readonly string[] } }[]): { genre: string; count: number }[] {
  const counts = new Map<string, { genre: string; count: number }>();
  for (const review of reviews) {
    const seen = new Set<string>();
    for (const genre of review.book.genres.slice(0, 8)) {
      const key = normalizedGenre(genre);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const prior = counts.get(key);
      counts.set(key, { genre: prior?.genre ?? genre.trim(), count: (prior?.count ?? 0) + 1 });
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.genre.localeCompare(b.genre, "en")).slice(0, 5);
}
