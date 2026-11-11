import Link from "next/link";
import { db } from "@/lib/db";
import { discoverTmdbMovies, tmdbConfigured } from "@/lib/tmdb";
import { COUNTRIES, LANGUAGES, TMDB_GENRES, parseWorldQuery } from "@/lib/discovery";
import { TmdbFilmCard } from "@/components/tmdb-film-card";

type Params = { language?: string; country?: string; genre?: string; year?: string; sort?: string; page?: string };
export default async function WorldDiscovery({ searchParams }: { searchParams: Promise<Params> }) {
  const filters = parseWorldQuery(await searchParams);
  const ready = tmdbConfigured() && process.env.FRAMEWISE_E2E !== "1";
  let movies: Awaited<ReturnType<typeof discoverTmdbMovies>> | null = null;
  let error = "";
  if (ready) try { movies = await discoverTmdbMovies(filters); } catch { error = "TMDB is temporarily unavailable. Please try again later."; }
  const importedIds = movies?.results.map((m) => m.id) ?? [];
  const localMovies = importedIds.length ? await db.movie.findMany({ where: { tmdbId: { in: importedIds } }, select: { tmdbId: true, slug: true } }) : [];
  const localById = new Map(localMovies.map((m) => [m.tmdbId, m.slug]));
  function pageLink(p: number) {
    const query = new URLSearchParams();
    for (const key of ["language", "country", "genre", "year", "sort"] as const) if (filters[key]) query.set(key, String(filters[key]));
    query.set("page", String(p));
    return `/discover/world?${query.toString()}`;
  }
  return <div className="container">
    <Link className="muted" href="/discover">← All discovery</Link>
    <div className="eyebrow" style={{ marginTop: 24 }}>Explore beyond FRAMEWISE</div>
    <h1>World cinema</h1>
    <p className="muted">Search TMDB&apos;s movie discovery catalogue by original language, country of origin, genre, and year. Non-imported results open TMDB in a new tab.</p>
    <form method="get" className="filters filtersAdvanced">
      <label>Original language<select name="language" defaultValue={filters.language ?? ""}><option value="">All languages</option>{LANGUAGES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select></label>
      <label>Country of origin<select name="country" defaultValue={filters.country ?? ""}><option value="">Any country</option>{COUNTRIES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select></label>
      <label>Genre<select name="genre" defaultValue={filters.genre ?? ""}><option value="">All genres</option>{TMDB_GENRES.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
      <label>Release year<input name="year" type="number" min="1888" max="2100" defaultValue={filters.year ?? ""} placeholder="Any year" /></label>
      <label>Sort by<select name="sort" defaultValue={filters.sort}><option value="popular">TMDB popularity</option><option value="top">TMDB rating (200+ votes)</option><option value="newest">Newest releases</option></select></label>
      <button type="submit">Discover films</button><Link className="muted" href="/discover/world">Clear</Link>
    </form>
    {!ready && <p className="notice">World cinema requires a configured server-side TMDB token. Local catalogue browsing remains available.</p>}
    {error && <p className="error" role="alert">{error}</p>}
    {movies && <><p className="muted">Page {movies.page} of {Math.min(50, movies.total_pages)} on TMDB · FRAMEWISE community data is independent.</p>
      <div className="grid">{movies.results.map((movie) => <TmdbFilmCard key={movie.id} movie={movie} localSlug={localById.get(movie.id)} />)}</div>
      {movies.results.length === 0 && <p className="empty">No titles for this combination. Change a filter and try again.</p>}
      <nav className="pagination" aria-label="World cinema pages">{filters.page! > 1 && <Link href={pageLink(filters.page! - 1)}>← Previous</Link>}<span>Page {movies.page}</span>{filters.page! < Math.min(50, movies.total_pages) && <Link href={pageLink(filters.page! + 1)}>Next →</Link>}</nav>
    </>}
  </div>;
}
