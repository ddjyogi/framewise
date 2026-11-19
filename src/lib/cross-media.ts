/** M5.5: deterministic, inspectable cross-media genre matching.
 * No user data is persisted, exported, or used on public routes by this module.
 */
export type StoryKind = "all" | "movies" | "books";
export type StorySort = "recent" | "title";
export type StorySearchFilters = { q: string; kind: StoryKind; genre: string; sort: StorySort; page: number };
export type CrossMediaView = { focus: StoryKind; matchesOnly: boolean };
export type GenreInterest = { genre: string; weight: number };
export type MovieTasteRating = { score: number; movie: { genres: readonly string[] } };
export type MovieTasteWatch = { movie: { genres: readonly string[] } };
export type CrossMediaCandidate = { id: string; title: string; genres: readonly string[]; createdAt: Date };

export function parseStoryQuery(raw: { q?: unknown; kind?: unknown }): { q: string; kind: StoryKind } {
  const q = typeof raw.q === "string" ? raw.q.trim().slice(0, 80) : "";
  const kind: StoryKind = raw.kind === "movies" || raw.kind === "books" ? raw.kind : "all";
  return { q, kind };
}

/** M5.6: reject unexpected URL values and bind pagination to a bounded page number.
 * Public catalogue filters never read member data or become raw SQL.
 */
export function parseStoryFilters(raw: { q?: unknown; kind?: unknown; genre?: unknown; sort?: unknown; page?: unknown }): StorySearchFilters {
  const { q, kind } = parseStoryQuery(raw);
  const genre = typeof raw.genre === "string" ? raw.genre.trim().slice(0, 40) : "";
  const sort: StorySort = raw.sort === "title" ? "title" : "recent";
  const rawPage = typeof raw.page === "string" ? raw.page : "";
  const page = /^[1-9]\d{0,3}$/.test(rawPage) ? Number(rawPage) : 1;
  return { q, kind, genre, sort, page };
}

/** Filter state must survive navigation, while invalid input is never echoed. */
export function storyPageHref(filters: StorySearchFilters, page: number) {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.kind !== "all") params.set("kind", filters.kind);
  if (filters.genre) params.set("genre", filters.genre);
  if (filters.sort !== "recent") params.set("sort", filters.sort);
  params.set("page", String(Math.max(1, Math.min(9999, Math.trunc(page) || 1))));
  return `/discover/stories?${params.toString()}`;
}

/** GET-only view preferences; account-wide settings remain controlled by M5.4. */
export function parseCrossMediaView(raw: { focus?: unknown; matches?: unknown }): CrossMediaView {
  const focus: StoryKind = raw.focus === "movies" || raw.focus === "books" ? raw.focus : "all";
  return { focus, matchesOnly: raw.matches === "only" };
}

/** Only exact normalized genre names are matched across books and movies.
 * Similar-sounding but different genres are deliberately NOT inferred to match.
 */
export function crossMediaGenreKey(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 40) return null;
  return trimmed.toLocaleLowerCase("en").replace(/\s+/g, " ");
}

/** Positive film ratings count more strongly than watchlist interest. */
export function filmGenreInterests(
  ratings: readonly MovieTasteRating[],
  watchlist: readonly MovieTasteWatch[],
): GenreInterest[] {
  const weights = new Map<string, GenreInterest>();
  const add = (genres: readonly string[], weight: number) => {
    const seen = new Set<string>();
    for (const genre of genres.slice(0, 8)) {
      const key = crossMediaGenreKey(genre);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const existing = weights.get(key);
      weights.set(key, { genre: existing?.genre ?? genre.trim(), weight: (existing?.weight ?? 0) + weight });
    }
  };
  for (const rating of ratings) if (rating.score >= 7 && rating.score <= 10) add(rating.movie.genres, rating.score >= 9 ? 3 : 2);
  for (const saved of watchlist) add(saved.movie.genres, 1);
  return [...weights.values()].sort((a, b) => b.weight - a.weight || a.genre.localeCompare(b.genre, "en"));
}

/** Bound and deterministically rank candidates with an explicit explanation. */
export function crossMediaMatches<T extends CrossMediaCandidate>(
  candidates: readonly T[],
  interests: readonly GenreInterest[],
  origin: "books" | "movies",
): { item: T; score: number; matchedGenres: string[]; explanation: string }[] {
  const weights = new Map<string, number>();
  for (const interest of interests) {
    const key = crossMediaGenreKey(interest.genre);
    if (key && Number.isFinite(interest.weight) && interest.weight > 0) {
      weights.set(key, Math.max(weights.get(key) ?? 0, interest.weight));
    }
  }
  return candidates.map((item) => {
    const matches: string[] = [];
    const seen = new Set<string>();
    let score = 0;
    for (const genre of item.genres.slice(0, 12)) {
      const key = crossMediaGenreKey(genre);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const value = weights.get(key) ?? 0;
      if (value) { score += value; matches.push(genre.trim()); }
    }
    return { item, score, matchedGenres: matches, explanation: matches.length
      ? `Matches ${matches.slice(0, 2).join(" and ")} from your ${origin === "books" ? "reading" : "film"} interests.`
      : "Recently added to the FRAMEWISE catalogue." };
  }).sort((a, b) => b.score - a.score || b.item.createdAt.getTime() - a.item.createdAt.getTime() || a.item.id.localeCompare(b.item.id));
}

/** When no matching genre exists, show transparent recency fallback rather than an invented match. */
export function takeCrossMediaPicks<T extends CrossMediaCandidate>(
  candidates: readonly T[], interests: readonly GenreInterest[], origin: "books" | "movies", limit = 8, matchesOnly = false,
) {
  const ranked = crossMediaMatches(candidates, interests, origin);
  const matching = ranked.filter((entry) => entry.score > 0);
  return { picks: (matchesOnly ? matching : matching.length ? matching : ranked).slice(0, Math.max(0, Math.min(limit, 20))), matched: matching.length > 0 };
}
