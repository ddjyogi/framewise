import Link from "next/link";
import type { Prisma } from "@prisma/client";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { filmInclude, filmSearchWhere, filmWhere, toFilm } from "@/lib/film";
import { parseStoryFilters, storyPageHref } from "@/lib/cross-media";
import { MovieCard } from "@/components/movie-card";
import { booksEnabled } from "@/lib/features";
import { redirect } from "next/navigation";
import { BookCover } from "@/app/books/book-cover";

export const dynamic = "force-dynamic";
// Public catalogue entries only: this route never reads private ratings or shelves.
export const metadata: Metadata = { title: "Stories across books and films | FRAMEWISE" };
const LIMIT = 12;

export default async function StoriesAcrossMedia({ searchParams }: {
  searchParams: Promise<{ q?: string; kind?: string; genre?: string; sort?: string; page?: string }>;
}) {
  const filters = parseStoryFilters(await searchParams);
  const { q, kind, genre, sort } = filters;
  // While books are off, searching "stories" is searching films.
  if (!booksEnabled()) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (genre) params.set("genre", genre);
    redirect(params.size ? `/movies?${params}` : "/movies");
  }
  const showMovies = kind !== "books";
  const showBooks = kind !== "movies";
  const movieWhere: Prisma.WorkWhereInput = filmWhere({
    ...(q ? filmSearchWhere(q) : {}),
    ...(genre ? { genres: { has: genre } } : {}),
  });
  const bookWhere: Prisma.BookWhereInput = {
    ...(q ? { OR: [
      { title: { contains: q, mode: "insensitive" as const } },
      { authorSearchText: { contains: q, mode: "insensitive" as const } },
      { summary: { contains: q, mode: "insensitive" as const } },
    ] } : {}),
    ...(genre ? { genres: { has: genre } } : {}),
  };
  const [movieCount, bookCount] = await Promise.all([
    showMovies ? db.work.count({ where: movieWhere }) : Promise.resolve(0),
    showBooks ? db.book.count({ where: bookWhere }) : Promise.resolve(0),
  ]);
  // A single shared page number preserves result continuity across both media.
  // A catalogue with fewer pages becomes empty rather than repeating its last page.
  const lastPage = Math.max(1, Math.ceil(movieCount / LIMIT), Math.ceil(bookCount / LIMIT));
  const page = Math.min(filters.page, lastPage);
  const skip = (page - 1) * LIMIT;
  const [movies, books] = await Promise.all([
    showMovies ? db.work.findMany({ where: movieWhere,
      orderBy: sort === "title" ? [{ title: "asc" }, { id: "asc" }] : [{ createdAt: "desc" }, { id: "asc" }],
      skip, take: LIMIT, include: filmInclude }).then((rows) => rows.map(toFilm)) : Promise.resolve([]),
    showBooks ? db.book.findMany({ where: bookWhere,
      orderBy: sort === "title" ? [{ title: "asc" }, { id: "asc" }] : [{ createdAt: "desc" }, { id: "asc" }],
      skip, take: LIMIT,
      select: { id: true, slug: true, title: true, authorNames: true, summary: true, genres: true, coverId: true } }) : Promise.resolve([]),
  ]);
  return <div className="container">
    <div className="eyebrow">One local catalogue · Two ways to experience stories</div>
    <h1>Stories across books and films</h1>
    <p className="muted">Search FRAMEWISE books and movies together. The two catalogues are independent: results do not imply a book-to-film adaptation or a shared review score.</p>
    <form method="get" className="filters filtersAdvanced" aria-label="Search stories across media">
      <label className="filterSearch">Story, creator, or subject<input type="search" name="q" defaultValue={q} maxLength={80} placeholder="Search both catalogues" /></label>
      <label>Media type<select name="kind" defaultValue={kind}><option value="all">Books and movies</option><option value="movies">Movies only</option><option value="books">Books only</option></select></label>
      <label>Exact genre<input name="genre" defaultValue={genre} maxLength={40} placeholder="e.g. Adventure" aria-describedby="story-genre-hint" /></label>
      <label>Sort by<select name="sort" defaultValue={sort}><option value="recent">Recently added</option><option value="title">Title A–Z</option></select></label>
      <button type="submit">Find stories</button><Link href="/discover/stories" className="muted">Clear filters</Link>
    </form>
    <p id="story-genre-hint" className="muted">Genre uses the exact catalogue label, including capitalization. Search returns up to {LIMIT} results from each selected catalogue per page.</p>
    <p className="muted" role="status">{movieCount} matching films · {bookCount} matching books · Page {page} of {lastPage}</p>
    {showMovies && <section className="discoverySection" aria-label="Film search results">
      <div className="discoverySectionHeader"><div><h2>Films</h2><p className="muted">{movieCount} matching films · Local FRAMEWISE catalogue</p></div><Link href="/movies">All films →</Link></div>
      {movies.length ? <div className="grid">{movies.map((movie) => <MovieCard movie={movie} key={movie.id} />)}</div> : <p className="empty">{movieCount ? "No more matching films on this page." : "No matching films."}</p>}
    </section>}
    {showBooks && <section className="discoverySection" aria-label="Book search results">
      <div className="discoverySectionHeader"><div><h2>Books</h2><p className="muted">{bookCount} matching books · Local FRAMEWISE catalogue</p></div><Link href="/books">All books →</Link></div>
      {books.length ? <div className="grid">{books.map((book) => <article className="card" key={book.id}><div className="cardBody">
        <BookCover coverId={book.coverId} title={book.title} small />
        <div className="eyebrow">{book.genres.join(" · ") || "Book"}</div>
        <h3><Link href={`/books/${book.slug}`}>{book.title}</Link></h3>
        <p className="muted">By {book.authorNames.join(", ")}</p>
        <p>{book.summary.slice(0, 140)}{book.summary.length > 140 ? "…" : ""}</p>
      </div></article>)}</div> : <p className="empty">{bookCount ? "No more matching books on this page." : "No matching books."}</p>}
    </section>}
    {lastPage > 1 && <nav className="pagination" aria-label="Cross-media result pages">
      {page > 1 && <Link href={storyPageHref(filters, page - 1)}>← Previous</Link>}
      <span>Page {page} of {lastPage}</span>
      {page < lastPage && <Link href={storyPageHref(filters, page + 1)}>Next →</Link>}
    </nav>}
    <p><Link href="/discover/for-you">Explore private cross-media suggestions →</Link></p>
  </div>;
}
