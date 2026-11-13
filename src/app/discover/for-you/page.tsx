import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { MovieCard } from "@/components/movie-card";
import { BookCover } from "@/app/books/book-cover";
import { readingGenreInterests } from "@/lib/reading-personalization";
import { excludeRecommendationGenres } from "@/lib/reading-goal-controls";
import { filmGenreInterests, takeCrossMediaPicks } from "@/lib/cross-media";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Across books and films for you | FRAMEWISE", robots: { index: false, follow: false } };

/** This route is strictly account-specific. Every signal query is keyed by the session user. */
export default async function CrossMediaForYou() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const settings = await db.bookRecommendationSetting.findUnique({ where: { userId: user.id }, select: { mode: true, excludedGenres: true } });
  const recentMode = settings?.mode === "RECENT";
  const [bookShelf, bookRatings, movieRatings, movieWatchlist, movieCandidates, bookCandidates] = await Promise.all([
    recentMode ? Promise.resolve([]) : db.bookshelfEntry.findMany({ where: { userId: user.id }, orderBy: { updatedAt: "desc" }, take: 500, select: { state: true, book: { select: { genres: true } } } }),
    recentMode ? Promise.resolve([]) : db.bookRating.findMany({ where: { userId: user.id }, orderBy: { updatedAt: "desc" }, take: 500, select: { score: true, book: { select: { genres: true } } } }),
    recentMode ? Promise.resolve([]) : db.rating.findMany({ where: { userId: user.id }, orderBy: { updatedAt: "desc" }, take: 500, select: { score: true, movie: { select: { genres: true } } } }),
    recentMode ? Promise.resolve([]) : db.watchlistEntry.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 500, select: { movie: { select: { genres: true } } } }),
    // Exclude every rated or watchlisted movie, not only the 500 signal records above.
    db.movie.findMany({ where: { ratings: { none: { userId: user.id } }, watchlist: { none: { userId: user.id } } },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: 120,
      select: { id: true, slug: true, title: true, genres: true, createdAt: true, releaseYear: true, director: true, posterUrl: true } }),
    // Exclude every rated or shelved book, including old entries outside the signal pool.
    db.book.findMany({ where: { ratings: { none: { userId: user.id } }, bookshelf: { none: { userId: user.id } } },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: 120,
      select: { id: true, slug: true, title: true, genres: true, createdAt: true, authorNames: true, summary: true, coverId: true } }),
  ]);
  // M5.4's RECENT setting is honored here across both media types.
  const readingInterests = recentMode ? [] : readingGenreInterests(bookShelf, bookRatings);
  const filmInterests = recentMode ? [] : filmGenreInterests(movieRatings, movieWatchlist);
  const movies = takeCrossMediaPicks(movieCandidates, readingInterests, "books");
  const eligibleBooks = excludeRecommendationGenres(bookCandidates, settings?.excludedGenres ?? []);
  const books = takeCrossMediaPicks(eligibleBooks, filmInterests, "movies");
  return <div className="container">
    <div className="eyebrow">Private cross-media discovery</div>
    <h1>Across books and films for you</h1>
    <p className="muted">Your own reading and film activity can suggest stories in the other medium. Only matching catalogue genre names count; this does not assert that a film is based on a book.</p>
    <p className="muted">{recentMode
      ? "Recent additions mode is on. Your reading and film interests are not used to rank these suggestions."
      : "Genre suggestions use only your account's saved and positively rated items; each match has a visible reason. When nothing matches, recently added titles are shown instead."}</p>
    <p className="muted">Each list checks up to 120 recently added eligible titles, always excluding movies you have rated or watchlisted and books you have rated or shelved. Your book genre exclusions apply to book results in either mode. No private signals appear in public search or reader profiles.</p>
    <p><Link href="/discover/stories">Search both public catalogues →</Link> · <Link href="/me/reading/preferences">Recommendation settings →</Link> · <Link href="/books/for-you">Books for you →</Link></p>
    <section className="discoverySection" aria-label="Film suggestions from reading">
      <div className="discoverySectionHeader"><div><h2>Films from your reading interests</h2><p className="muted">{recentMode ? "Recent films (personal ranking off)." : movies.matched ? "Genre matches from your reading activity." : "No shared genre match in the candidate pool; showing recent films."}</p></div></div>
      {movies.picks.length ? <div className="grid">{movies.picks.map(({ item, explanation }) => <MovieCard key={item.id} movie={item} subtitle={explanation} />)}</div>
        : <p className="empty">No eligible films to suggest. <Link href="/movies">Browse all films</Link>.</p>}
    </section>
    <section className="discoverySection" aria-label="Book suggestions from film interests">
      <div className="discoverySectionHeader"><div><h2>Books from your film interests</h2><p className="muted">{recentMode ? "Recent books (personal ranking off)." : books.matched ? "Genre matches from your film activity." : "No shared genre match in the candidate pool; showing recent books."}</p></div></div>
      {books.picks.length ? <div className="grid">{books.picks.map(({ item, explanation }) => <article className="card" key={item.id}><div className="cardBody">
        <BookCover coverId={item.coverId} title={item.title} small />
        <h3><Link href={`/books/${item.slug}`}>{item.title}</Link></h3>
        <p className="muted">By {item.authorNames.join(", ")}</p>
        <p>{item.summary.slice(0, 150)}{item.summary.length > 150 ? "…" : ""}</p>
        <p className="muted"><strong>Why this book:</strong> {explanation}</p>
      </div></article>)}</div> : <p className="empty">No eligible books to suggest. <Link href="/books">Browse all books</Link>.</p>}
    </section>
  </div>;
}
