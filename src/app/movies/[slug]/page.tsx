import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { indexingOrigin } from "@/lib/launch-seo";
import { notFound } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { filmInclude, filmWhere, storedScore, toFilm } from "@/lib/film";
import { rankRelatedFilms } from "@/lib/compare";
import { editorialScore, publishedEditorialWhere } from "@/lib/editorial";
import { rateMovie, saveReview, setWatchlist } from "@/app/actions";
import { getTmdbMovieDetails, tmdbConfigured } from "@/lib/tmdb";
import { castFor, parseStoredCast, pickTrailer, tmdbImageUrl } from "@/lib/tmdb-normalize";
import { MoviePoster } from "@/components/movie-poster";
import { MovieCard } from "@/components/movie-card";
import { ReviewFeedbackControls } from "@/components/review-feedback-controls";

const notices: Record<string, string> = {
  "rating-saved": "Your rating has been saved.",
  "review-saved": "Your review has been saved.",
  "watchlist-added": "Added to your watchlist.",
  "watchlist-removed": "Removed from your watchlist.",
  "invalid-rating": "Select a rating from 1 to 10.",
  "invalid-review": "Reviews must contain 20 to 5,000 characters.",
  "metadata-imported": "Movie metadata imported successfully.",
  "metadata-updated": "Movie metadata refreshed successfully.",
  "helpful-added": "Thank you for marking that review helpful.",
  "helpful-removed": "Your helpful vote was removed.",
  "report-sent": "Your report was sent privately to moderators.",
  "invalid-report": "Select a valid report reason and provide details when needed.",
};

export const dynamic = "force-dynamic";
const REVIEWS_SHOWN = 50;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const work = await db.work.findFirst({
    where: filmWhere({ slug }),
    select: { slug: true, title: true, summary: true, releaseYear: true, imageUrl: true },
  });
  if (!work) return { robots: { index: false, follow: false } };
  const movie = { slug: work.slug, title: work.title, posterUrl: work.imageUrl };
  const title = `${work.title} (${work.releaseYear}) | FRAMEWISE`;
  const description = work.summary.replace(/\s+/g, " ").slice(0, 155);
  const origin = indexingOrigin();
  // Only known provider poster URLs can be advertised as rich-media metadata.
  const image = movie.posterUrl?.startsWith("https://image.tmdb.org/t/p/") ? movie.posterUrl : null;
  return {
    title,
    description,
    ...(origin ? { alternates: { canonical: `${origin}/movies/${encodeURIComponent(movie.slug)}` } } : {}),
    openGraph: { type: "article", title, description, ...(image ? { images: [{ url: image }] } : {}) },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title,
      description,
      ...(image ? { images: [image] } : {}),
    },
  };
}

export default async function MovieDetail({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const { slug } = await params;
  const { notice } = await searchParams;
  const user = await currentUser();
  const work = await db.work.findFirst({ where: filmWhere({ slug }), include: filmInclude });
  if (!work) notFound();
  const movie = toFilm(work);
  // Totals are kept on the film by the database; only the reviews shown are loaded.
  const [publicReviews, ownRating, ownReview, saved] = await Promise.all([
    db.review.findMany({
      where: { workId: movie.id, status: "VISIBLE" },
      include: {
        user: { select: { handle: true } },
        _count: { select: { helpfulVotes: true } },
        helpfulVotes: { where: { userId: user?.id ?? "" }, select: { userId: true } },
        reports: { where: { reporterId: user?.id ?? "" }, select: { id: true } },
      },
      orderBy: { createdAt: "desc" },
      take: REVIEWS_SHOWN,
    }),
    user ? db.rating.findUnique({ where: { userId_workId: { userId: user.id, workId: movie.id } } }) : null,
    user ? db.review.findUnique({ where: { userId_workId: { userId: user.id, workId: movie.id } } }) : null,
    user ? db.libraryEntry.findUnique({ where: { userId_workId: { userId: user.id, workId: movie.id } } }) : null,
  ]);
  // Cached provider data is optional. Member actions and local details work offline.
  const external =
    movie.tmdbId && tmdbConfigured() && process.env.FRAMEWISE_E2E !== "1"
      ? await getTmdbMovieDetails(movie.tmdbId).catch(() => null)
      : null;
  const cast = parseStoredCast(movie.castMembers).length
    ? parseStoredCast(movie.castMembers)
    : external
      ? castFor(external).map((c) => ({
          id: c.id ?? null,
          name: c.name,
          character: c.character ?? "",
          profilePath: c.profile_path,
        }))
      : [];
  const trailer = external ? pickTrailer(external) : null;
  const relatedCandidates = movie.genres.length
    ? (await db.work.findMany({
        where: filmWhere({ id: { not: movie.id }, genres: { hasSome: movie.genres } }),
        include: filmInclude,
        orderBy: { createdAt: "desc" },
        take: 80,
      })).map(toFilm)
    : [];
  const related = rankRelatedFilms(movie, relatedCandidates, 4);
  const score = storedScore(movie);
  const editorialReviews = await db.editorialArticle.findMany({
    where: { ...publishedEditorialWhere(), workId: movie.id, type: "REVIEW" },
    select: { id: true, slug: true, title: true, score: true, author: { select: { handle: true } } },
    orderBy: { publishAt: "desc" },
  });
  const critic = editorialScore(editorialReviews.map((article) => article.score));

  return (
    <div className="container">
      <Link className="muted" href="/movies">
        ← All movies
      </Link>
      {notice && notices[notice] && (
        <p className="notice" role="status">
          {notices[notice]}
        </p>
      )}
      {movie.backdropUrl && (
        <Image
          src={movie.backdropUrl}
          width={1120}
          height={360}
          alt={`${movie.title} film backdrop`}
          className="movieBackdrop"
        />
      )}
      <div className="detail movieDetailHeader">
        <MoviePoster title={movie.title} url={movie.posterUrl} detail />
        <div>
          <div className="eyebrow">{movie.genres.join(" · ")}</div>
          <h1 className="movieDetailTitle">{movie.title}</h1>
          <p className="muted movieDetailMeta">
            {movie.releaseYear} · Directed by {movie.director}
            {movie.runtimeMinutes ? ` · ${movie.runtimeMinutes} min` : ""}
            {movie.originalLanguage ? ` · ${movie.originalLanguage.toUpperCase()}` : ""}
            {movie.originCountries.length ? ` · ${movie.originCountries.join(", ")}` : ""}
          </p>
          {movie.tagline && (
            <p>
              <em>{movie.tagline}</em>
            </p>
          )}
          <p>{movie.synopsis}</p>
          <div className="row scoreComparison">
            <div className="ratingBox">
              <strong className="score">{score.mean !== null ? `${score.mean.toFixed(1)}/10` : "Not yet rated"}</strong>
              <p className="muted">FRAMEWISE community · {score.count} eligible ratings</p>
            </div>
            <div className="ratingBox">
              <strong className="score">
                {critic.mean !== null ? `${critic.mean.toFixed(1)}/10` : "Not yet rated"}
              </strong>
              <p className="muted">FRAMEWISE editorial · {critic.count} published critic scores</p>
            </div>
          </div>
          <div className="row">
            {trailer && (
              <a
                className="button secondaryButton"
                href={`https://www.youtube.com/watch?v=${trailer.key}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Watch trailer <span className="externalNote">(YouTube)</span>
              </a>
            )}
            {user ? (
              <form action={setWatchlist.bind(null, movie.id, saved ? "REMOVE" : "ADD", "MOVIE")}>
                <button>{saved ? "Remove from watchlist" : "Add to watchlist"}</button>
              </form>
            ) : (
              <Link className="button" href="/login">
                Sign in to rate or review
              </Link>
            )}
          </div>
        </div>
      </div>
      {cast.length > 0 && (
        <section className="panel">
          <h2>Cast &amp; characters</h2>
          <div className="castGrid">
            {cast.slice(0, 12).map((person, i) => {
              const portrait = tmdbImageUrl(person.profilePath, "w185");
              const content = (
                <>
                  {portrait ? (
                    <Image src={portrait} alt="" width={100} height={150} />
                  ) : (
                    <div className="castPlaceholder" aria-hidden="true">
                      {person.name.slice(0, 1)}
                    </div>
                  )}
                  <div>
                    <strong>{person.name}</strong>
                    {person.character && <p className="muted">{person.character}</p>}
                  </div>
                </>
              );
              return person.id ? (
                <Link key={`${person.id}-${i}`} className="castPerson" href={`/people/${person.id}`}>
                  {content}
                </Link>
              ) : (
                <div key={`${person.name}-${i}`} className="castPerson">
                  {content}
                </div>
              );
            })}
          </div>
        </section>
      )}
      {movie.tmdbId && (
        <p className="muted attributionText">
          Metadata:{" "}
          <a href={`https://www.themoviedb.org/movie/${movie.tmdbId}`} target="_blank" rel="noopener noreferrer">
            TMDB
          </a>
          . Community scores and reviews belong to FRAMEWISE.
        </p>
      )}
      {user && (
        <div className="panel">
          <h2>Your rating</h2>
          <form className="form" action={rateMovie.bind(null, movie.id)}>
            <label htmlFor="score">Score from 1 to 10</label>
            <select name="score" id="score" defaultValue={ownRating?.score ?? ""} required>
              <option value="" disabled>
                Choose a rating
              </option>
              {Array.from({ length: 10 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {i + 1}/10
                </option>
              ))}
            </select>
            <button>Save rating</button>
          </form>
          <h2 style={{ marginTop: 35 }}>Your review</h2>
          {ownReview?.status === "HIDDEN" && (
            <p className="notice" role="status">
              Your review is hidden by moderation. Editing cannot restore it. Its rating remains excluded from public
              scores while hidden.
            </p>
          )}
          <form className="form" action={saveReview.bind(null, movie.id)}>
            <label htmlFor="body">Review (20–5,000 characters)</label>
            <textarea
              name="body"
              id="body"
              required
              minLength={20}
              maxLength={5000}
              defaultValue={ownReview?.body ?? ""}
            />
            <label className="checkbox">
              <input name="spoilers" type="checkbox" defaultChecked={ownReview?.containsSpoilers ?? false} />
              Contains spoilers
            </label>
            <button>{ownReview ? "Update review" : "Publish review"}</button>
          </form>
        </div>
      )}
      {editorialReviews.length > 0 && (
        <section className="panel">
          <h2>Editorial reviews ({editorialReviews.length})</h2>
          {editorialReviews.map((review) => (
            <p key={review.id} className="review">
              <Link href={`/reviews/${review.slug}`}>
                <strong>{review.title}</strong>
              </Link>{" "}
              · @{review.author.handle}
              {review.score !== null ? ` · ${review.score}/10 editorial` : ""}
            </p>
          ))}
        </section>
      )}
      <section className="panel">
        <h2>Community reviews ({movie.reviewCount})</h2>
        {publicReviews.length === 0 && <p className="muted">Be the first to write a public review.</p>}
        {movie.reviewCount > publicReviews.length && (
          <p className="muted">Showing the {publicReviews.length} most recent reviews.</p>
        )}
        {publicReviews.map((review) => (
          <article className="review" key={review.id}>
            <strong>
              <Link href={`/members/${review.user.handle}`}>@{review.user.handle}</Link>
            </strong>
            <span className="muted"> · {review.createdAt.toLocaleDateString("en-CA")}</span>
            {review.containsSpoilers ? (
              <details>
                <summary>Contains spoilers — reveal review</summary>
                <p>{review.body}</p>
              </details>
            ) : (
              <p>{review.body}</p>
            )}
            <ReviewFeedbackControls
              reviewId={review.id}
              helpfulCount={review._count.helpfulVotes}
              isHelpful={review.helpfulVotes.length > 0}
              alreadyReported={review.reports.length > 0}
              viewerId={user?.id ?? null}
              authorId={review.userId}
              origin="MOVIE"
            />
          </article>
        ))}
      </section>
      {related.length > 0 && (
        <section className="discoverySection">
          <div className="discoverySectionHeader">
            <div>
              <h2>More films like this</h2>
              <p className="muted">
                Ranked by shared genres, original language and release period. Catalogue films only.
              </p>
            </div>
            <Link href={`/movies?genre=${encodeURIComponent(movie.genres[0])}`}>Explore genre →</Link>
          </div>
          <div className="grid mediaRail relatedRail">
            {related.map(({ movie: relatedMovie, reason }) => (
              <div className="relatedCompare" key={relatedMovie.id}>
                <MovieCard movie={relatedMovie} subtitle={`Shared: ${reason}`} />
                <Link
                  className="compareRelatedLink"
                  href={`/compare?film=${encodeURIComponent(movie.slug)}&film=${encodeURIComponent(relatedMovie.slug)}`}
                >
                  Compare with {relatedMovie.title}
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}
      {external?.recommendations?.results && external.recommendations.results.length > 0 && (
        <p className="muted attributionText">
          For more film recommendations, browse the <Link href="/discover/world">world cinema collection</Link>.
        </p>
      )}
    </div>
  );
}
