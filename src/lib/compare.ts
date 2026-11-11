/** Public, shareable comparison state. Never use unbounded query arrays as database input. */
export type ComparisonQuery = { film?: string | string[] };
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function parseFilmSelection(query: ComparisonQuery) {
  const input = Array.isArray(query.film) ? query.film : query.film ? [query.film] : [];
  const selected: string[] = [];
  let invalid = input.length > 3;
  for (const value of input) {
    if (typeof value !== "string" || value.length > 120 || !SLUG.test(value)) { invalid = true; continue; }
    if (!selected.includes(value)) selected.push(value);
  }
  if (selected.length > 3) invalid = true;
  return { slugs: selected.slice(0, 3), invalid, ready: selected.length >= 2 && selected.length <= 3 && !invalid };
}

export type RelatedFilm = { id: string; slug: string; title: string; genres: string[]; originalLanguage: string | null; releaseYear: number };
export function rankRelatedFilms<T extends RelatedFilm>(source: RelatedFilm, candidates: readonly T[], take = 4) {
  const sourceGenres = new Set(source.genres);
  return candidates.filter((candidate) => candidate.id !== source.id)
    .map((candidate) => {
      const common = candidate.genres.filter((genre) => sourceGenres.has(genre));
      const score = common.length * 4
        + (source.originalLanguage && source.originalLanguage === candidate.originalLanguage ? 2 : 0)
        + (Math.abs(source.releaseYear - candidate.releaseYear) <= 5 ? 1 : 0);
      return { movie: candidate, score, reason: common.join(" · ") };
    })
    .filter((match) => match.reason.length > 0)
    .sort((a, b) => b.score - a.score || a.movie.title.localeCompare(b.movie.title) || a.movie.id.localeCompare(b.movie.id))
    .slice(0, Math.max(0, Math.min(8, Math.trunc(take))));
}
