import Link from "next/link";
import { notFound } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { filmInclude, filmWhere, toFilm } from "@/lib/film";
import { searchTmdbMovies, tmdbConfigured } from "@/lib/tmdb";
import { releaseYear, tmdbImageUrl } from "@/lib/tmdb-normalize";
import { MoviePoster } from "@/components/movie-poster";
import { importTmdbMovie } from "./actions";

const notices: Record<string, string> = {
  invalid: "Invalid movie selection.",
  "link-mismatch": "The selected local movie no longer matches the TMDB title and year.",
  conflict: "The metadata link changed concurrently. Please search again.",
  "import-failed": "Could not import movie metadata. Check your token, release date, and TMDB availability.",
};

export default async function CatalogAdmin({ searchParams }: { searchParams: Promise<{ q?: string; notice?: string }> }) {
  const user = await currentUser();
  if (!user || user.role !== "ADMIN") notFound();
  const { q = "", notice } = await searchParams;
  const query = q.trim().slice(0, 80);
  const configured = tmdbConfigured();
  let error = "";
  let results: Awaited<ReturnType<typeof searchTmdbMovies>> = [];
  if (configured && query.length >= 2) {
    try { results = await searchTmdbMovies(query); } catch { error = "TMDB search is unavailable. Check the API token or try again later."; }
  }
  const ids = results.map((r) => r.id);
  const titles = results.map((r) => r.title);
  const locals = ids.length ? (await db.work.findMany({
    where: filmWhere({ OR: [{ film: { is: { tmdbId: { in: ids } } } }, { title: { in: titles } }] }),
    include: filmInclude,
  })).map(toFilm) : [];

  return <div className="container">
    <div className="eyebrow">Administrator workspace</div>
    <h1>Movie metadata import</h1>
    <p className="muted">Search TMDB and explicitly import or link a movie. Existing FRAMEWISE ratings, reviews, and watchlists retain their internal movie IDs.</p>
    {notice && notices[notice] && <p className="notice" role="status">{notices[notice]}</p>}
    {!configured && <p className="notice" role="status">Set <code>TMDB_READ_TOKEN</code> in your server-side <code>.env</code> file, then restart Next.js. No credential should be exposed in client code.</p>}
    <form method="get" className="catalogSearch">
      <label htmlFor="tmdb-search">Search movie title</label>
      <input id="tmdb-search" className="search" name="q" defaultValue={query} minLength={2} maxLength={80} placeholder="Search TMDB movies" />
      <button type="submit">Search TMDB</button>
    </form>
    {error && <p role="alert" className="error">{error}</p>}
    {results.length === 0 && query.length >= 2 && configured && !error && <p className="muted">No results found.</p>}
    <div className="catalogResults">
      {results.map((result) => {
        const year = releaseYear(result.release_date);
        const imported = locals.find((movie) => movie.tmdbId === result.id);
        const candidate = locals.find((movie) => movie.tmdbId === null && movie.title.toLowerCase() === result.title.toLowerCase() && movie.releaseYear === year);
        return <article className="catalogResult" key={result.id}>
          <MoviePoster title={result.title} url={tmdbImageUrl(result.poster_path, "w342")} />
          <div>
            <h2>{result.title} <span className="muted">({year ?? "Year unknown"})</span></h2>
            <p className="muted">TMDB ID {result.id}</p>
            <p>{result.overview?.slice(0, 300) || "No synopsis provided."}</p>
            {imported ? <div className="row"><Link className="button" href={`/movies/${imported.slug}`}>Open imported movie</Link>
              <form action={importTmdbMovie}><input type="hidden" name="tmdbId" value={result.id} /><input type="hidden" name="mode" value="NEW" /><button className="secondaryButton">Refresh metadata</button></form></div> : <div className="row">
              <form action={importTmdbMovie}>
                <input type="hidden" name="tmdbId" value={result.id} />
                <input type="hidden" name="mode" value="NEW" />
                <button disabled={!year}>Import as new</button>
              </form>
              {candidate && <form action={importTmdbMovie}>
                <input type="hidden" name="tmdbId" value={result.id} />
                <input type="hidden" name="mode" value="LINK" />
                <input type="hidden" name="existingMovieId" value={candidate.id} />
                <button disabled={!year} className="secondaryButton">Link to existing FRAMEWISE movie</button>
              </form>}
            </div>}
            {candidate && <p className="muted">Matching local entry: {candidate.title} ({candidate.releaseYear}). Linking preserves its existing review and watchlist relationships.</p>}
          </div>
        </article>;
      })}
    </div>
  </div>;
}
