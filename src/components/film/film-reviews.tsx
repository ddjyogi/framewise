import Link from "next/link";
import { BadgeChip, BadgeChips } from "@/components/badge-chips";
import { MemberAvatar } from "@/components/member-avatar";
import { ReviewFeedbackControls } from "@/components/review-feedback-controls";
import { SiteIcon } from "@/components/site-icons";
import type { MemberReview } from "@/lib/film-page-data";
import { filmPageHref, formatScore, longDate, REVIEWS_PAGE, REVIEWS_RANKED } from "@/lib/film-page";

type CriticReview = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  score: number | null;
  publishAt: Date | null;
  author: { id: string; handle: string; displayName: string | null; avatarUrl: string | null };
};

type Props = {
  slug: string;
  lens: string | null;
  tab: "members" | "critic";
  show: number;
  members: { total: number; ranked: number; reviews: MemberReview[] };
  critics: CriticReview[];
  viewerId: string | null;
  /** Where "Write a review" goes for this visitor. */
  reviewHref: string;
};

const CRITIC_BADGE = { key: "critic" as const, name: "FRAMEWISE critic" };

function MemberReviewCard({ review, viewerId }: { review: MemberReview; viewerId: string | null }) {
  const { author } = review;
  return (
    <article className="reviewCard">
      <header className="reviewCardHead">
        <MemberAvatar handle={author.handle} name={author.displayName} url={author.avatarUrl} />
        <div className="reviewCardWho">
          <span className="reviewCardName">
            <Link href={`/members/${author.handle}`}>{author.displayName ?? `@${author.handle}`}</Link>
            <BadgeChips badges={review.badges} small />
          </span>
          <span className="muted">{author.displayName ? `@${author.handle} · ` : ""}{longDate(review.createdAt)}</span>
        </div>
        {review.score !== null && (
          <span className="reviewCardScore"><span className="srOnly">Rated </span>{review.score}<span className="reviewCardOutOf"> /10</span></span>
        )}
      </header>
      {review.containsSpoilers ? (
        <details className="spoilerReveal">
          <summary>
            <span className="spoilerBlur" aria-hidden="true"><span /><span /><span /></span>
            <span className="spoilerButton">Contains spoilers — reveal review</span>
          </summary>
          <p className="reviewCardBody">{review.body}</p>
        </details>
      ) : (
        <p className="reviewCardBody">{review.body}</p>
      )}
      {review.tags.length > 0 && (
        <ul className="reviewTags" aria-label="Topics in their genre answers">
          {review.tags.map((tag) => (
            <li key={tag.label} className={`toneChip toneChip-${tag.tone}`}>{tag.tone === "loved" ? "Loved" : "Missed"}: {tag.label}</li>
          ))}
        </ul>
      )}
      <ReviewFeedbackControls
        reviewId={review.id}
        helpfulCount={review.helpfulCount}
        isHelpful={review.viewerFoundHelpful}
        alreadyReported={review.viewerReported}
        viewerId={viewerId}
        authorId={review.userId}
        origin="MOVIE"
      />
    </article>
  );
}

function CriticReviewCard({ review }: { review: CriticReview }) {
  const { author } = review;
  return (
    <article className="reviewCard reviewCardCritic">
      <header className="reviewCardHead">
        <MemberAvatar handle={author.handle} name={author.displayName} url={author.avatarUrl} />
        <div className="reviewCardWho">
          <span className="reviewCardName">
            <Link href={`/authors/${author.handle}`}>{author.displayName ?? `@${author.handle}`}</Link>
            <BadgeChip badge={CRITIC_BADGE} small />
          </span>
          {review.publishAt && <span className="muted">{longDate(review.publishAt)}</span>}
        </div>
        {review.score !== null && (
          <span className="reviewCardScore"><span className="srOnly">Scored </span>{formatScore(review.score)}<span className="reviewCardOutOf"> /10</span></span>
        )}
      </header>
      <h3 className="reviewCardTitle"><Link href={`/reviews/${review.slug}`}>{review.title}</Link></h3>
      <p className="reviewCardBody">{review.excerpt}</p>
      <Link className="arrowLink" href={`/reviews/${review.slug}`}>
        Read the full critique<span className="srOnly">: {review.title}</span> <SiteIcon name="arrow" size={18} />
      </Link>
    </article>
  );
}

/** Reviews, with Members and Critic tabs as links so they work without scripts and can be shared. */
export function FilmReviews({ slug, lens, tab, show, members, critics, viewerId, reviewHref }: Props) {
  const remaining = Math.min(members.total, members.ranked) - members.reviews.length;
  return (
    <section className="filmSection" id="reviews" aria-labelledby="reviews-heading">
      <h2 id="reviews-heading">Reviews</h2>
      <nav className="reviewTabs" aria-label="Review source">
        <Link href={filmPageHref(slug, { lens }, "reviews")} aria-current={tab === "members" ? "true" : undefined}>
          Members · {members.total.toLocaleString("en-US")}
        </Link>
        <Link href={filmPageHref(slug, { lens, tab: "critic" }, "reviews")} aria-current={tab === "critic" ? "true" : undefined}>
          Critic · {critics.length}
        </Link>
      </nav>

      {tab === "members" ? (
        <div className="reviewList">
          {members.reviews.length === 0 ? (
            <div className="filmEmpty">
              <p><strong>No member reviews yet.</strong> Be the first to say what you thought.</p>
              <Link className="button" href={reviewHref}>Write a review</Link>
            </div>
          ) : (
            members.reviews.map((review) => <MemberReviewCard key={review.id} review={review} viewerId={viewerId} />)
          )}
          {remaining > 0 && (
            <Link className="button secondaryButton reviewMore" href={filmPageHref(slug, { lens, show: show + REVIEWS_PAGE }, "reviews")} scroll={false}>
              Show {Math.min(REVIEWS_PAGE, remaining)} more member review{Math.min(REVIEWS_PAGE, remaining) === 1 ? "" : "s"}
            </Link>
          )}
          {remaining <= 0 && members.total > members.ranked && (
            <p className="muted">Showing the {REVIEWS_RANKED} most helpful reviews.</p>
          )}
        </div>
      ) : (
        <div className="reviewList">
          {critics.length === 0 ? (
            <p className="filmEmpty"><strong>No critic review yet.</strong> FRAMEWISE critics haven&apos;t reviewed this film.</p>
          ) : (
            critics.map((review) => <CriticReviewCard key={review.id} review={review} />)
          )}
        </div>
      )}
    </section>
  );
}
