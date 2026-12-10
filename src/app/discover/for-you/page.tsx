import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { filmInclude, filmWhere, toFilm } from "@/lib/film";
import { MovieCard } from "@/components/movie-card";
import { booksEnabled } from "@/lib/features";
import { BookCover } from "@/app/books/book-cover";
import { readingGenreInterests } from "@/lib/reading-personalization";
import { excludeRecommendationGenres } from "@/lib/reading-goal-controls";
import { filmGenreInterests, parseCrossMediaView, takeCrossMediaPicks } from "@/lib/cross-media";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Across books and films for you | FRAMEWISE", robots: { index: false, follow: false } };

/** This route is strictly account-specific. Every signal query is keyed by the session user. */
export default async function CrossMediaForYou({ searchParams }: { searchParams: Promise<{ focus?: string; matches?: string }> }) {
  // Cross-media picks need books; while they are off, film picks live on /discover.
  if (!booksEnabled()) redirect("/discover");
  const user = await currentUser();
  if (!user) redirect("/login");
  const view = parseCrossMediaView(await searchParams);
  const showMovies = view.focus !== "books";
  const showBooks = view.focus !== "movies";
  const settings = await db.bookRecommendationSetting.findUnique({ where: { userId: user.id }, select: { mode: true, excludedGenres: true } });
  const recentMode = settings?.mode === "RECENT";
  const [bookShelf, bookRatings, movieRatings, movieWatchlist, movieCandidates, bookCandidates] = await Promise.all([
    recentMode ? Promise.resolve([]) : db.bookshelfEntry.findMany({ where: { userId: user.id }, orderBy: { updatedAt: "desc" }, take: 500, select: { state: true, book: { select: { genres: true } } } }),
    recentMode ? Promise.resolve([]) : db.bookRating.findMany({ where: { userId: user.id }, orderBy: { updatedAt: "desc" }, take: 500, select: { score: true, book: { select: { genres: true } } } }),
    recentMode ? Promise.resolve([]) : db.rating.findMany({ where: { userId: user.id, work: { mediaType: "FILM" } }, orderBy: { updatedAt: "desc" }, take: 500, select: { score: true, work: { select: { genres: true } } } })
      .then((rows) => rows.map((row) => ({ score: row.score, movie: row.work }))),
    recentMode ? Promise.resolve([]) : db.libraryEntry.findMany({ where: { userId: user.id, work: { mediaType: "FILM" } }, orderBy: { createdAt: "desc" }, take: 500, select: { work: { select: { genres: true } } } })
      .then((rows) => rows.map((row) => ({ movie: row.work }))),
    // Exclude every rated or watchlisted movie, not only the 500 signal records above.
    showMovies ? db.work.findMany({ where: filmWhere({ ratings: { none: { userId: user.id } }, libraryEntries: { none: { userId: user.id } } }),
      orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: 120, include: filmInclude }).then((rows) => rows.map(toFilm)) : Promise.resolve([]),
    // Exclude every rated or shelved book, including old entries outside the signal pool.
    showBooks ? db.book.findMany({ where: { ratings: { none: { userId: user.id } }, bookshelf: { none: { userId: user.id } } },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: 120,
      select: { id: true, slug: true, title: true, genres: true, createdAt: true, authorNames: true, summary: true, coverId: true } }) : Promise.resolve([]),
  ]);
  // M5.4's RECENT setting is honored here across both media types.
  const readingInterests = recentMode ? [] : readingGenreInterests(bookShelf, bookRatings);
  const filmInterests = recentMode ? [] : filmGenreInterests(movieRatings, movieWatchlist);
  const movies = takeCrossMediaPicks(movieCandidates, readingInterests, "books", 8, view.matchesOnly);
  const eligibleBooks = excludeRecommendationGenres(bookCandidates, settings?.excludedGenres ?? []);
  const books = takeCrossMediaPicks(eligibleBooks, filmInterests, "movies", 8, view.matchesOnly);
  return <div className="container">
    <div className="eyebrow">Private cross-media discovery</div>
    <h1>Across books and films for you</h1>
    <p className="muted">Your own reading and film activity can suggest stories in the other medium. Only matching catalogue genre names count; this does not assert that a film is based on a book.</p>
    <p className="muted">{recentMode
      ? "Recent additions mode is on. Your reading and film interests are not used to rank these suggestions."
      : "Genre suggestions use only your account's saved and positively rated items; each match has a visible reason. When nothing matches, recently added titles are shown instead."}</p>
    <p className="muted">Each list checks up to 120 recently added eligible titles, always excluding movies you have rated or watchlisted and books you have rated or shelved. Your book genre exclusions apply to book results in either mode. No private signals appear in public search or reader profiles.</p>
    <p><Link href="/discover/stories">Search both public catalogues →</Link> · <Link href="/me/reading/preferences">Recommendation settings →</Link> · <Link href="/books/for-you">Books for you →</Link></p>
    <form method="get" className="filters filtersAdvanced" aria-label="Refine cross-media suggestions">
      <label>Show suggestions<select name="focus" defaultValue={view.focus}><option value="all">Books and films</option><option value="movies">Films from reading</option><option value="books">Books from films</option></select></label>
      <label>Suggestion type<select name="matches" defaultValue={view.matchesOnly ? "only" : "any"}><option value="any">Matches or recent alternatives</option><option value="only">Matching genres only</option></select></label>
      <button type="submit">Apply suggestion filters</button>
      <Link href="/discover/for-you" className="muted">Clear view filters</Link>
    </form>
    {view.matchesOnly && <p className="muted" role="status">Matching genres only is enabled. Unmatched recent alternatives are hidden.{recentMode ? " Recent additions mode disables personal genre matches; switch to Personalized in recommendation settings to see matches." : ""}</p>}
    {showMovies && <section className="discoverySection" aria-label="Film suggestions from reading">
      <div className="discoverySectionHeader"><div><h2>Films from your reading interests</h2><p className="muted">{recentMode ? "Recent films (personal ranking off)." : movies.matched ? "Genre matches from your reading activity." : view.matchesOnly ? "No shared genre match in the candidate pool; recent alternatives are hidden." : "No shared genre match in the candidate pool; showing recent films."}</p></div></div>
      {movies.picks.length ? <div className="grid">{movies.picks.map(({ item, explanation, matchedGenres }) => <div key={item.id}>
        <MovieCard movie={item} subtitle={explanation} />
        {matchedGenres.length > 0 && <p className="muted"><Link href={`/discover/stories?genre=${encodeURIComponent(matchedGenres[0])}`}>Explore {matchedGenres[0]} across books and films →</Link></p>}
      </div>)}</div>
        : <p className="empty">{view.matchesOnly ? "No matching films in the eligible recent catalogue pool." : "No eligible films to suggest."} <Link href="/movies">Browse all films</Link>.</p>}
    </section>}
    {showBooks && <section className="discoverySection" aria-label="Book suggestions from film interests">
      <div className="discoverySectionHeader"><div><h2>Books from your film interests</h2><p className="muted">{recentMode ? "Recent books (personal ranking off)." : books.matched ? "Genre matches from your film activity." : view.matchesOnly ? "No shared genre match in the candidate pool; recent alternatives are hidden." : "No shared genre match in the candidate pool; showing recent books."}</p></div></div>
      {books.picks.length ? <div className="grid">{books.picks.map(({ item, explanation, matchedGenres }) => <article className="card" key={item.id}><div className="cardBody">
        <BookCover coverId={item.coverId} title={item.title} small />
        <h3><Link href={`/books/${item.slug}`}>{item.title}</Link></h3>
        <p className="muted">By {item.authorNames.join(", ")}</p>
        <p>{item.summary.slice(0, 150)}{item.summary.length > 150 ? "…" : ""}</p>
        <p className="muted"><strong>Why this book:</strong> {explanation}</p>
        {matchedGenres.length > 0 && <p className="muted"><Link href={`/discover/stories?genre=${encodeURIComponent(matchedGenres[0])}`}>Explore {matchedGenres[0]} across books and films →</Link></p>}
      </div></article>)}</div> : <p className="empty">{view.matchesOnly ? "No matching books in the eligible recent catalogue pool." : "No eligible books to suggest."} <Link href="/books">Browse all books</Link>.</p>}
    </section>}
  </div>;
}
