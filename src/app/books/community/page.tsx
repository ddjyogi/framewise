import Link from "next/link";
import type { Metadata } from "next";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { BookCover } from "@/app/books/book-cover";
import { BookReviewFeedbackControls } from "@/components/book-review-feedback-controls";

const PAGE_SIZE = 12;
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Reader book reviews | FRAMEWISE",
  description: "Read recent public book reviews and discover your next book through the FRAMEWISE community.",
};
const notices: Record<string, string> = {
  "helpful-added": "Thank you for marking that book review helpful.",
  "helpful-removed": "Your helpful vote was removed.",
  "report-sent": "Your book review report was sent privately to moderators.",
  "invalid-report": "Choose a valid report reason and add details when required.",
};

export default async function BookCommunity({ searchParams }: {
  searchParams: Promise<{ q?: string; page?: string; notice?: string }>;
}) {
  const query = await searchParams;
  const search = typeof query.q === "string" ? query.q.trim().slice(0, 80) : "";
  const parsedPage = Number(query.page);
  const requestedPage = Number.isSafeInteger(parsedPage) && parsedPage > 0 ? Math.min(parsedPage, 10000) : 1;
  const viewer = await currentUser();
  // Never count or fetch hidden book reviews, regardless of author, keyword or pagination.
  const where: Prisma.BookReviewWhereInput = {
    status: "VISIBLE",
    ...(search ? { OR: [
      { book: { is: { title: { contains: search, mode: "insensitive" } } } },
      { book: { is: { authorSearchText: { contains: search, mode: "insensitive" } } } },
      { user: { is: { handle: { contains: search, mode: "insensitive" } } } },
    ] } : {}),
  };
  const total = await db.bookReview.count({ where });
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(requestedPage, lastPage);
  const reviews = await db.bookReview.findMany({ where, orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE,
    select: { id: true, userId: true, body: true, containsSpoilers: true, updatedAt: true,
      user: { select: { handle: true } },
      book: { select: { slug: true, title: true, authorNames: true, coverId: true } },
      _count: { select: { helpfulVotes: true } },
      helpfulVotes: { where: { userId: viewer?.id ?? "" }, select: { userId: true } },
      reports: { where: { reporterId: viewer?.id ?? "" }, select: { id: true } },
    },
  });
  const href = (next: number) => `/books/community?${new URLSearchParams({ ...(search ? { q: search } : {}), page: String(next) })}`;
  return <div className="container memberPage">
    <div className="eyebrow">FRAMEWISE readers</div>
    <h1>Community book reviews</h1>
    <p className="muted">Discover books through recent public reader reviews. Spoilers stay collapsed; moderated reviews and private reading shelves are not shown.</p>
    <p><Link href="/books">← Browse the book catalogue</Link></p>
    {query.notice && notices[query.notice] && <p className="notice" role="status">{notices[query.notice]}</p>}
    <form method="get" className="filters" aria-label="Search public book reviews">
      <label>Book, author or member<input type="search" name="q" maxLength={80} defaultValue={search} placeholder="Find reader reviews" /></label>
      <button type="submit">Search reviews</button>
      <Link href="/books/community" className="muted">Clear filters</Link>
    </form>
    <p className="muted">{total} public {total === 1 ? "review" : "reviews"} · Page {page} of {lastPage}</p>
    {reviews.length === 0 && <p className="empty">No public book reviews match your search.</p>}
    <div className="memberReviewList">
      {reviews.map((review) => <article key={review.id} className="panel">
        <BookCover coverId={review.book.coverId} title={review.book.title} small />
        <h2><Link href={`/books/${review.book.slug}`}>{review.book.title}</Link></h2>
        <p className="muted">By {review.book.authorNames.join(", ")} · Reviewed by <Link href={`/members/${review.user.handle}`}>@{review.user.handle}</Link> · Updated {review.updatedAt.toLocaleDateString("en-CA")}</p>
        {review.containsSpoilers ? <details><summary>Contains spoilers — reveal review</summary><p className="memberReviewBody">{review.body}</p></details>
          : <p className="memberReviewBody">{review.body}</p>}
        <BookReviewFeedbackControls reviewId={review.id} bookTitle={review.book.title} helpfulCount={review._count.helpfulVotes}
          isHelpful={review.helpfulVotes.length > 0} alreadyReported={review.reports.length > 0}
          viewerId={viewer?.id ?? null} authorId={review.userId} origin="COMMUNITY" />
      </article>)}
    </div>
    {total > PAGE_SIZE && <nav className="pagination" aria-label="Community book review pages">
      {page > 1 && <Link href={href(page - 1)}>← Previous</Link>}
      <span>Page {page} of {lastPage}</span>
      {page < lastPage && <Link href={href(page + 1)}>Next →</Link>}
    </nav>}
  </div>;
}
