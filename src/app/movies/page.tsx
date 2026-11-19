import Link from "next/link";
import type { Metadata } from "next";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { communityScore } from "@/lib/movie-score";
import { GENRES, LANGUAGES, COUNTRIES, parseCatalogueQuery, type CatalogueQuery } from "@/lib/discovery";
import { MovieCard } from "@/components/movie-card";

const PAGE_SIZE = 24;
export const metadata: Metadata = { title: "Browse films | FRAMEWISE", description: "Search and compare films in the FRAMEWISE catalogue." };

export default async function Movies({ searchParams }: { searchParams: Promise<CatalogueQuery> }) {
  const raw = await searchParams;
  const filters = parseCatalogueQuery(raw);
  const { q, genre, language, country, year, from, to, sort, runtime } = filters;
  const where: Prisma.MovieWhereInput = {
    ...(q && { OR: [
      { title: { contains: q, mode: "insensitive" } },
      { director: { contains: q, mode: "insensitive" } },
      { castSearchText: { contains: q, mode: "insensitive" } },
      { synopsis: { contains: q, mode: "insensitive" } },
      { tagline: { contains: q, mode: "insensitive" } },
    ] }),
    ...(genre && { genres: { has: genre } }),
    ...(runtime && { runtimeMinutes: runtime === "short" ? { lte: 90 } : runtime === "feature" ? { gte: 91, lte: 150 } : { gte: 151 } }),
    ...(language && { originalLanguage: language }),
    ...(country && { originCountries: { has: country } }),
    ...(year ? { releaseYear: year } : (from || to) ? { releaseYear: { ...(from && { gte: from }), ...(to && { lte: to }) } } : {}),
  };
  const count = await db.movie.count({ where });
  const lastPage = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const page = Math.min(filters.page, lastPage);
  const movies = await db.movie.findMany({
    where,
    orderBy: sort === "newest" ? [{ releaseYear: "desc" }, { title: "asc" }] : sort === "oldest" ? [{ releaseYear: "asc" }, { title: "asc" }] : sort === "recent" ? [{ createdAt: "desc" }] : [{ title: "asc" }],
    skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE,
    include: { ratings: { select: { score: true, userId: true } }, reviews: { select: { userId: true, status: true } } },
  });
  const advancedFilterCount = [genre, language, country, year, from, to, runtime, sort !== "title" ? sort : ""].filter(Boolean).length;
  const hasAnyFilter = Boolean(q || advancedFilterCount);
  function queryLink(nextPage: number) {
    const params = new URLSearchParams();
    for (const key of ["q", "genre", "language", "country", "sort", "runtime"] as const) if (filters[key] && (key !== "sort" || sort !== "title")) params.set(key, filters[key]);
    for (const key of ["year", "from", "to"] as const) if (filters[key] !== null) params.set(key, String(filters[key]));
    params.set("page", String(nextPage));
    return `/movies?${params.toString()}`;
  }
  return <div className="container">
    <div className="catalogueIntro">
      <div className="eyebrow">Films on FRAMEWISE</div>
      <h1>Find a film worth watching.</h1>
      <p className="muted">Search the catalogue, then narrow the results only when you need to.</p>
    </div>
    <form method="get" className="catalogueFilters">
      <div className="quickFilterRow">
        <label>Title, filmmaker, cast, or story
        <input className="search" type="search" name="q" defaultValue={q} placeholder="Title, director, cast or story" aria-label="Search film catalogue — Movie, cast, or story" />
        </label>
        <button type="submit">Search films</button>
        {hasAnyFilter && <Link className="filterClear" href="/movies">Clear</Link>}
      </div>
      <details className="filterDisclosure" open={advancedFilterCount > 0}>
        <summary>More filters{advancedFilterCount > 0 ? ` · ${advancedFilterCount} applied` : ""}</summary>
        <div className="filters filtersAdvanced filtersPanel">
          <label>Genre<select name="genre" defaultValue={genre}><option value="">All genres</option>{GENRES.map((g) => <option key={g} value={g}>{g}</option>)}</select></label>
          <label>Original language<select name="language" defaultValue={language}><option value="">Any language</option>{LANGUAGES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select></label>
          <label>Production country<select name="country" defaultValue={country}><option value="">Any country</option>{COUNTRIES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select></label>
          <label>Running time<select name="runtime" defaultValue={runtime}><option value="">Any length</option><option value="short">90 minutes or less</option><option value="feature">91–150 minutes</option><option value="long">151 minutes or longer</option></select></label>
          <label>Released in<input type="number" name="year" min="1888" max="2100" defaultValue={year ?? ""} placeholder="Any year" /></label>
          <label>Or from<input type="number" name="from" min="1888" max="2100" defaultValue={from ?? ""} placeholder="Start year" /></label>
          <label>Through<input type="number" name="to" min="1888" max="2100" defaultValue={to ?? ""} placeholder="End year" /></label>
          <label>Sort by<select name="sort" defaultValue={sort}><option value="title">Title A–Z</option><option value="newest">Newest release year</option><option value="oldest">Oldest release year</option><option value="recent">Recently added</option></select></label>
          <button type="submit">Apply filters</button>
        </div>
      </details>
    </form>
    <div className="catalogueSummary">
      <p className="muted">{count} {count === 1 ? "film" : "films"} in FRAMEWISE · Page {page}/{lastPage}</p>
      <div className="row"><Link href="/genres">Browse genres</Link><Link href="/discover/world">World cinema</Link></div>
    </div>
    <form method="get" action="/compare" aria-label="Select films to compare">
      <div className="compareToolbar"><span>Compare two or three films from this page. Only FRAMEWISE catalogue films are available.</span><button type="submit">Compare selected films</button></div>
      <div className="grid catalogGrid">
        {movies.map((movie) => {
          const score = communityScore(movie.ratings, movie.reviews);
          return <div className="comparePicker" key={movie.id}>
            <MovieCard movie={movie} subtitle={score.mean === null ? "Not yet rated" : `${score.mean.toFixed(1)}/10 · ${score.count} FRAMEWISE ${score.count === 1 ? "rating" : "ratings"}`} />
            <label className="comparePickerControl"><input type="checkbox" name="film" value={movie.slug} aria-label={`Compare ${movie.title} — Add to comparison`} /> Add to comparison</label>
          </div>;
        })}
      </div>
    </form>
    {movies.length === 0 && <p className="empty">No movies found. Try different filters, or explore films beyond the FRAMEWISE catalogue.</p>}
    {count > PAGE_SIZE && <nav className="pagination" aria-label="Catalogue pages">
      {page > 1 && <Link href={queryLink(page - 1)}>← Previous</Link>}
      <span>Page {page} of {lastPage}</span>
      {page < lastPage && <Link href={queryLink(page + 1)}>Next →</Link>}
    </nav>}
  </div>;
}
