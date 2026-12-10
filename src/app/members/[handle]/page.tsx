import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { safeEditorialImageUrl } from "@/lib/editorial-media";
import { currentUser } from "@/lib/auth";
import { ReviewFeedbackControls } from "@/components/review-feedback-controls";
import { BookReviewFeedbackControls } from "@/components/book-review-feedback-controls";
import { publicReviewedGenres } from "@/lib/reading-personalization";
import { booksEnabled } from "@/lib/features";

export const dynamic = "force-dynamic";

export default async function PublicMemberProfile({ params, searchParams }: { params: Promise<{ handle: string }>; searchParams: Promise<{ notice?: string }> }) {
  const { handle } = await params;
  const { notice } = await searchParams;
  const viewer = await currentUser();
  const member = await db.user.findUnique({
    where: { handle },
    select: { id: true, handle: true, displayName: true, bio: true, avatarUrl: true, createdAt: true },
  });
  if (!member) notFound();
  // Public community visibility is solely the existing moderation status.
  // Never select email, passwordHash, sessions, hidden reviews or private saves.
  const reviews = await db.review.findMany({
    where: { userId: member.id, status: "VISIBLE" },
    orderBy: { updatedAt: "desc" }, take: 20,
    select: { id: true, userId: true, body: true, containsSpoilers: true, updatedAt: true,
      _count: { select: { helpfulVotes: true } },
      helpfulVotes: { where: { userId: viewer?.id ?? "" }, select: { userId: true } },
      reports: { where: { reporterId: viewer?.id ?? "" }, select: { id: true } },
      work: { select: { slug: true, title: true } } },
  });
  const books = booksEnabled();
  const bookReviews = !books ? [] : await db.bookReview.findMany({
    where: { userId: member.id, status: "VISIBLE" }, orderBy: { updatedAt: "desc" }, take: 20,
    select: { id: true, userId: true, body: true, containsSpoilers: true, updatedAt: true,
      _count: { select: { helpfulVotes: true } },
      helpfulVotes: { where: { userId: viewer?.id ?? "" }, select: { userId: true } },
      reports: { where: { reporterId: viewer?.id ?? "" }, select: { id: true } },
      book: { select: { slug: true, title: true, authorNames: true, genres: true } } },
  });
  const publicGenres = publicReviewedGenres(bookReviews);
  const avatar = member.avatarUrl ? safeEditorialImageUrl(member.avatarUrl) : null;
  return <div className="container memberPage">
    <div className="eyebrow">FRAMEWISE community</div>
    {notice === "helpful-added" && <p className="notice" role="status">Thank you for marking that review helpful.</p>}
    {notice === "helpful-removed" && <p className="notice" role="status">Your helpful vote was removed.</p>}
    {notice === "report-sent" && <p className="notice" role="status">Your report was sent privately to moderators.</p>}
    {notice === "invalid-report" && <p className="error" role="status">Select a valid report reason and add details when required.</p>}
    <div className="memberIdentity">
      {avatar ? <Image unoptimized src={avatar} width={100} height={100} alt={`Avatar of ${member.displayName ?? member.handle}`} className="memberAvatar" />
        : <span className="memberAvatarPlaceholder" aria-hidden="true">{(member.displayName ?? member.handle).charAt(0).toUpperCase()}</span>}
      <div><h1>{member.displayName ?? `@${member.handle}`}</h1><p className="muted">@{member.handle} · Member since {member.createdAt.toLocaleDateString("en-CA")}</p></div>
    </div>
    {member.bio && <p className="memberBio">{member.bio}</p>}
    {publicGenres.length > 0 && <section className="panel" aria-label="Publicly reviewed genres">
      <h2>Publicly reviewed genres</h2>
      <p className="muted">Genres from up to 20 recent visible book reviews. Private reading shelves, ratings and hidden reviews are not used.</p>
      <ul>{publicGenres.map(({ genre, count }) => <li key={genre}>{genre} · {count} {count === 1 ? "review" : "reviews"}</li>)}</ul>
    </section>}
    <h2>Community reviews</h2>
    <p className="muted">Up to 20 recent public reviews. Moderated or unpublished reviews are not listed.</p>
    {reviews.length === 0 && <div className="empty">No public reviews yet.</div>}
    <div className="memberReviewList">
      {reviews.map((review) => <article className="panel" key={review.id}>
        <h3><Link href={`/movies/${review.work.slug}`}>{review.work.title}</Link></h3>
        <p className="muted">Updated {review.updatedAt.toLocaleDateString("en-CA")}</p>
        {review.containsSpoilers ? <details><summary>Contains spoilers — reveal review</summary><p className="memberReviewBody">{review.body}</p></details> : <p className="memberReviewBody">{review.body}</p>}
        <ReviewFeedbackControls reviewId={review.id} helpfulCount={review._count.helpfulVotes} isHelpful={review.helpfulVotes.length > 0} alreadyReported={review.reports.length > 0} viewerId={viewer?.id ?? null} authorId={review.userId} origin="MEMBER" />
        <Link href={`/movies/${review.work.slug}`}>Movie details →</Link>
      </article>)}
    </div>
    {books && <>
    <h2>Public book reviews</h2>
    <p className="muted">Recent public book reviews. Private reading shelves and moderated reviews are never listed.</p>
    {bookReviews.length === 0 && <p className="empty">No public book reviews yet.</p>}
    <div className="memberReviewList">
      {bookReviews.map((review) => <article className="panel" key={review.id}>
        <h3><Link href={`/books/${review.book.slug}`}>{review.book.title}</Link></h3>
        <p className="muted">By {review.book.authorNames.join(", ")} · Updated {review.updatedAt.toLocaleDateString("en-CA")}</p>
        {review.containsSpoilers ? <details><summary>Contains spoilers — reveal review</summary><p className="memberReviewBody">{review.body}</p></details> : <p className="memberReviewBody">{review.body}</p>}
        <BookReviewFeedbackControls reviewId={review.id} bookTitle={review.book.title} helpfulCount={review._count.helpfulVotes}
          isHelpful={review.helpfulVotes.length > 0} alreadyReported={review.reports.length > 0}
          viewerId={viewer?.id ?? null} authorId={review.userId} origin="MEMBER" />
      </article>)}
    </div>
    </>}
  </div>;
}
