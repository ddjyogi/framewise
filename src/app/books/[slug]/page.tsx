import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { communityScore } from "@/lib/movie-score";
import { indexingOrigin } from "@/lib/launch-seo";
import { rateBook, saveBookReview, setBookshelf } from "@/app/books/actions";
import { BookCover } from "@/app/books/book-cover";
import { BookReviewFeedbackControls } from "@/components/book-review-feedback-controls";
import { bookReviewIsPublic } from "@/lib/book-community";

export const dynamic = "force-dynamic";

const notices: Record<string, string> = {
  added: "Book added to the catalogue.",
  "edition-added": "New ISBN edition linked to the existing book and its reviews.",
  "already-listed": "This book is already in the catalogue.",
  "rating-saved": "Your book rating has been saved.",
  "review-saved": "Your book review has been saved.",
  "shelf-updated": "Your reading shelf has been updated.",
  "invalid-rating": "Choose a score from 1 to 10.",
  "invalid-review": "Reviews must contain 20 to 5,000 characters.",
  "helpful-added": "Thank you for marking that book review helpful.",
  "helpful-removed": "Your helpful vote was removed.",
  "report-sent": "Your book review report was sent privately to moderators.",
  "invalid-report": "Choose a valid report reason and add details when required.",
};

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const book = await db.book.findUnique({ where: { slug }, select: { title: true, slug: true, summary: true, authorNames: true } });
  if (!book) return { robots: { index: false, follow: false } };
  const title = `${book.title} by ${book.authorNames.join(", ")} | FRAMEWISE`;
  const description = book.summary.replace(/\s+/g, " ").slice(0, 155);
  const origin = indexingOrigin();
  return { title, description, ...(origin ? { alternates: { canonical: `${origin}/books/${encodeURIComponent(book.slug)}` } } : {}),
    openGraph: { type: "article", title, description }, twitter: { card: "summary", title, description } };
}

export default async function BookDetail({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const { slug } = await params;
  const { notice } = await searchParams;
  const user = await currentUser();
  const book = await db.book.findUnique({ where: { slug }, include: {
    editions: { orderBy: { createdAt: "asc" }, take: 20 },
    ratings: { select: { userId: true, score: true } },
    reviews: { include: {
      user: { select: { handle: true } },
      _count: { select: { helpfulVotes: true } },
      helpfulVotes: { where: { userId: user?.id ?? "" }, select: { userId: true } },
      reports: { where: { reporterId: user?.id ?? "" }, select: { id: true } },
    }, orderBy: { createdAt: "desc" } },
  } });
  if (!book) notFound();
  const score = communityScore(book.ratings, book.reviews);
  const visibleReviews = book.reviews.filter((review) => bookReviewIsPublic(review.status));
  const ownRating = book.ratings.find((rating) => rating.userId === user?.id);
  const ownReview = book.reviews.find((review) => review.userId === user?.id);
  const saved = user ? await db.bookshelfEntry.findUnique({ where: { userId_bookId: { userId: user.id, bookId: book.id } } }) : null;

  return <div className="container">
    <Link className="muted" href="/books">← All books</Link>
    {notice && notices[notice] && <p className="notice" role="status">{notices[notice]}</p>}
    <div className="eyebrow" style={{ marginTop: 26 }}>{book.genres.join(" · ") || "Books"}</div>
    <h1>{book.title}</h1>
    <BookCover coverId={book.coverId} title={book.title} />
    <p className="muted">By {book.authorNames.join(", ")}{book.firstPublishedYear ? ` · First published ${book.firstPublishedYear}` : ""}</p>
    <p>{book.summary}</p>
    {book.coverId && <p className="muted">Cover image supplied by <a href="https://openlibrary.org" target="_blank" rel="noopener noreferrer">Open Library</a>; image rights may vary by edition.</p>}
    <div className="ratingBox"><strong className="score">{score.mean === null ? "Not yet rated" : `${score.mean.toFixed(1)}/10`}</strong><p className="muted">FRAMEWISE book community · {score.count} eligible ratings</p></div>
    {book.editions.length > 0 && <details className="panel" style={{ marginTop: 20 }}><summary>Edition details</summary><ul>{book.editions.map((edition) => <li key={edition.id}>{edition.isbn13 ? `ISBN-13 ${edition.isbn13}` : "Edition"}{edition.publisher ? ` · ${edition.publisher}` : ""}{edition.publicationYear ? ` · ${edition.publicationYear}` : ""}{edition.publicationDate ? ` · ${edition.publicationDate}` : ""}{edition.languageCode ? ` · ${edition.languageCode}` : ""}{edition.pageCount ? ` · ${edition.pageCount} pages` : ""}{edition.metadataSource === "OPEN_LIBRARY" && edition.isbn13 && <> · <a href={`https://openlibrary.org/isbn/${edition.isbn13}`} target="_blank" rel="noopener noreferrer">Metadata: Open Library</a></>}</li>)}</ul></details>}
    {user ? <>
      <section className="panel">
        <h2>Your reading shelf</h2>
        <p className="muted">{saved ? `Current status: ${saved.state === "WANT_TO_READ" ? "Want to read" : saved.state === "READING" ? "Reading" : "Read"}` : "Not on your shelf"}</p>
        <div className="row">
          <form action={setBookshelf.bind(null, book.id, "WANT_TO_READ", "BOOK")}><button className="secondaryButton">Want to read</button></form>
          <form action={setBookshelf.bind(null, book.id, "READING", "BOOK")}><button className="secondaryButton">Reading</button></form>
          <form action={setBookshelf.bind(null, book.id, "READ", "BOOK")}><button className="secondaryButton">Read</button></form>
          {saved && <form action={setBookshelf.bind(null, book.id, "REMOVE", "BOOK")}><button className="secondaryButton">Remove from shelf</button></form>}
          <Link href="/bookshelf">My bookshelf →</Link>
        </div>
      </section>
      <section className="panel">
        <h2>Your book rating</h2>
        <form className="form" action={rateBook.bind(null, book.id)}>
          <label htmlFor="book-score">Score from 1 to 10</label>
          <select id="book-score" name="score" defaultValue={ownRating?.score ?? ""} required>
            <option value="" disabled>Choose a rating</option>
            {Array.from({ length: 10 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}/10</option>)}
          </select><button>Save book rating</button>
        </form>
        <h2>Your book review</h2>
        {ownReview?.status === "HIDDEN" && <p className="notice" role="status">Your review is hidden by moderation. Editing cannot restore it, and your rating does not contribute to the public score while the review is hidden.</p>}
        <form className="form" action={saveBookReview.bind(null, book.id)}>
          <label htmlFor="book-review-body">Book review (20–5,000 characters)</label>
          <textarea name="body" id="book-review-body" required minLength={20} maxLength={5000} defaultValue={ownReview?.body ?? ""} />
          <label className="checkbox"><input type="checkbox" name="spoilers" defaultChecked={ownReview?.containsSpoilers ?? false} />Contains spoilers</label>
          <button>{ownReview ? "Update book review" : "Publish book review"}</button>
        </form>
      </section>
    </> : <p><Link href="/login">Sign in</Link> to rate books, publish reviews, and manage your reading shelf.</p>}
    <p><Link href="/books/community">Explore recent community book reviews →</Link></p>
    <section className="panel">
      <h2>Community book reviews ({visibleReviews.length})</h2>
      {visibleReviews.length === 0 && <p className="muted">No published reviews yet.</p>}
      {visibleReviews.map((review) => <article key={review.id} style={{ borderTop: "1px solid var(--line)", padding: "16px 0" }}>
        <p className="muted"><Link href={`/members/${review.user.handle}`}>@{review.user.handle}</Link> · {review.createdAt.toLocaleDateString("en-CA")}</p>
        {review.containsSpoilers ? <details><summary>Contains spoilers — reveal review</summary><p className="memberReviewBody">{review.body}</p></details>
          : <p className="memberReviewBody">{review.body}</p>}
        <BookReviewFeedbackControls reviewId={review.id} bookTitle={book.title} helpfulCount={review._count.helpfulVotes}
          isHelpful={review.helpfulVotes.length > 0} alreadyReported={review.reports.length > 0}
          viewerId={user?.id ?? null} authorId={review.userId} origin="BOOK" />
      </article>)}
    </section>
  </div>;
}
