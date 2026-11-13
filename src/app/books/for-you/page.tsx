import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { BookCover } from "@/app/books/book-cover";
import { rankReadingSuggestions, readingGenreInterests } from "@/lib/reading-personalization";
import { excludeRecommendationGenres } from "@/lib/reading-goal-controls";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Books for you | FRAMEWISE", robots: { index: false, follow: false } };

export default async function BooksForYou() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const settings = await db.bookRecommendationSetting.findUnique({ where: { userId: user.id } });
  const mode = settings?.mode ?? "PERSONALIZED";
  const [shelfSignals, ratingSignals, candidates] = await Promise.all([
    mode === "PERSONALIZED" ? db.bookshelfEntry.findMany({ where: { userId: user.id }, select: { state: true, book: { select: { genres: true } } }, orderBy: { updatedAt: "desc" }, take: 500 }) : Promise.resolve([]),
    mode === "PERSONALIZED" ? db.bookRating.findMany({ where: { userId: user.id }, select: { score: true, book: { select: { genres: true } } }, orderBy: { updatedAt: "desc" }, take: 500 }) : Promise.resolve([]),
    db.book.findMany({
      // Exclude *all* saved and rated works in SQL, not just the 500 used to infer taste.
      where: { bookshelf: { none: { userId: user.id } }, ratings: { none: { userId: user.id } } },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: 120,
      select: { id: true, slug: true, title: true, authorNames: true, summary: true, coverId: true, genres: true, createdAt: true },
    }),
  ]);
  const eligible = excludeRecommendationGenres(candidates, settings?.excludedGenres ?? []);
  const interests = mode === "PERSONALIZED" ? readingGenreInterests(shelfSignals, ratingSignals) : [];
  const ranked = rankReadingSuggestions(eligible, interests);
  const matching = ranked.filter((item) => item.affinity > 0);
  const personalized = mode === "PERSONALIZED" && matching.length > 0;
  const suggestions = (personalized ? matching : ranked).slice(0, 12);
  return <div className="container">
    <div className="eyebrow">Private book discovery</div>
    <h1>Books for you</h1>
    <p className="muted">{mode === "RECENT"
      ? "Recent additions mode is on. Your genre interests are not used to rank these suggestions."
      : personalized
        ? "Suggested using the genres in your saved and positively rated books. Each recommendation shows why it matches."
        : "No matching preferences in the recent candidate pool yet. Explore recently added books to get started."}</p>
    <p className="muted">Suggestions are drawn from up to 120 recently added eligible books, excluding every book you have already saved or rated and any books matching your excluded genres. No external tracking or automated profiling service is used.</p>
    <p><Link href="/me/reading">My private reading insights →</Link> · <Link href="/me/reading/preferences">Recommendation settings →</Link> · <Link href="/books">Browse all books →</Link> · <Link href="/discover/for-you">Across books and films →</Link></p>
    {suggestions.length === 0 && <p className="empty">No unread book suggestions are available right now. <Link href="/books">Browse the full catalogue</Link>.</p>}
    <div className="grid">
      {suggestions.map(({ book, explanation }) => <article className="card" key={book.id}>
        <div className="cardBody">
          <BookCover coverId={book.coverId} title={book.title} small />
          <h2><Link href={`/books/${book.slug}`}>{book.title}</Link></h2>
          <p className="muted">By {book.authorNames.join(", ")}</p>
          <p>{book.summary.slice(0, 180)}{book.summary.length > 180 ? "…" : ""}</p>
          <p className="muted"><strong>Why this book:</strong> {explanation}</p>
        </div>
      </article>)}
    </div>
  </div>;
}
