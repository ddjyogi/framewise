import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { indexingOrigin } from "@/lib/launch-seo";
import { notFound } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { filmInclude, filmWhere, storedScore, toFilm } from "@/lib/film";
import { rankRelatedFilms } from "@/lib/compare";
import { saveReview, setWatchlist } from "@/app/actions";
import { getTmdbMovieDetails, tmdbConfigured } from "@/lib/tmdb";
import { castFor, parseStoredCast, pickTrailer, tmdbImageUrl } from "@/lib/tmdb-normalize";
import { criticAverage, framewiseScore } from "@/lib/framewise-score";
import { filmKeyPoints, myFilmAnswers } from "@/lib/key-points-data";
import { answerChips, EXPECTATION_OPTIONS, scoreLabel, type Verdict } from "@/lib/rate-flow";
import { resolveLens } from "@/lib/genre-questions";
import { criticReviewsFor, moreVerdicts, rankedMemberReviews } from "@/lib/film-page-data";
import {
  countryNames, formatRuntime, formatScore, languageName, lensLabel, longDate, noScoreText,
  reviewsShown, reviewTab, safeTmdbImage, scoreSources,
} from "@/lib/film-page";
import { MoviePoster } from "@/components/movie-poster";
import { MovieCard } from "@/components/movie-card";
import { MemberAvatar } from "@/components/member-avatar";
import { BadgeChip } from "@/components/badge-chips";
import { SiteIcon } from "@/components/site-icons";
import { ScoreRing } from "@/components/film/score-ring";
import { FilmKeyPoints } from "@/components/film/film-key-points";
import { FilmReviews } from "@/components/film/film-reviews";
import { MoreVerdicts } from "@/components/film/more-verdicts";

const notices: Record<string, string> = {
  "rating-saved": "Your rating has been saved.",
  "answers-saved": "Your rating and answers have been saved.",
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
  searchParams: Promise<{ notice?: string; lens?: string; tab?: string; show?: string }>;
}) {
  const { slug } = await params;
  const query = await searchParams;
  const user = await currentUser();
  const work = await db.work.findFirst({ where: filmWhere({ slug }), include: filmInclude });
  if (!work) notFound();
  const movie = toFilm(work);
  const tab = reviewTab(query.tab);
  const show = reviewsShown(query.show);

  // Totals are kept on the film by the database; only the reviews on screen are loaded in full.
  const [mine, ownReview, saved, critics, think] = await Promise.all([
    user ? myFilmAnswers(user.id, movie.id) : null,
    user ? db.review.findUnique({ where: { userId_workId: { userId: user.id, workId: movie.id } } }) : null,
    user ? db.libraryEntry.findUnique({ where: { userId_workId: { userId: user.id, workId: movie.id } } }) : null,
    criticReviewsFor(movie.id),
    filmKeyPoints(work, typeof query.lens === "string" ? query.lens : null),
  ]);
  const lensParam = think.lens === think.lenses[0] ? null : think.lens;
  const [members, verdicts] = await Promise.all([
    rankedMemberReviews(movie.id, think.lens, user?.id ?? null, show),
    moreVerdicts(movie.id),
  ]);
  const score = framewiseScore(criticAverage(critics.map((c) => c.score)), storedScore(movie));
  const memberScore = score.members;
  const criticScore = score.critic;
  const verdict = critics[0] ?? null;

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

  const backdrop = safeTmdbImage(movie.backdropUrl);
  const runtime = formatRuntime(movie.runtimeMinutes);
  const language = languageName(movie.originalLanguage);
  const countries = countryNames(movie.originCountries);
  const ownRating = mine?.rating ?? null;
  const rateHref = user ? `/movies/${movie.slug}/rate` : "/login";
  const reviewHref = user ? "#review" : "/login";
  const myChips = mine && ownRating ? answerChips(mine.answers.map((a) => ({ aspect: a.aspect, verdict: a.verdict as Verdict })), resolveLens(movie.genres, ownRating.lens)) : [];
  const myExpectation = EXPECTATION_OPTIONS.find((o) => o.value === ownRating?.expectation);

  return (
    <div className="filmPage">
      {query.notice && notices[query.notice] && (
        <div className="filmNotice">
          <p className="notice" role="status">{notices[query.notice]}</p>
        </div>
      )}

      <section className={`filmHero${backdrop ? "" : " filmHeroPlain"}`} aria-labelledby="film-title">
        {backdrop && (
          <Image src={backdrop} alt="" fill priority sizes="100vw" className="filmHeroImage" style={{ objectFit: "cover" }} />
        )}
        <div className="filmHeroShade" aria-hidden="true" />
        <div className="filmHeroInner">
          <Link className="filmBack" href="/movies">← All films</Link>
          <p className="filmHeroMeta">
            {movie.genres.length > 0 && <span className="filmHeroGenres">{movie.genres.join(" · ")}</span>}
            <span>{[movie.releaseYear || null, runtime, language].filter(Boolean).join(" · ")}</span>
          </p>
          <h1 id="film-title" className="filmTitle">{movie.title}</h1>
          {movie.director && <p className="filmDirector">Directed by {movie.director}</p>}
          {movie.tagline && <p className="filmTagline"><em>{movie.tagline}</em></p>}
          <p className="filmSynopsis">{movie.synopsis}</p>
          <div className="filmHeroActions">
            <div className="filmScore">
              <ScoreRing value={score.kind === "none" ? null : score.value} />
              <div className="filmScoreText">
                <strong>FRAMEWISE score</strong>
                <span>{scoreSources(score)}</span>
                {noScoreText(score) && <span>{noScoreText(score)}</span>}
              </div>
            </div>
            <div className="filmButtons">
              <Link className="button filmRate" href={rateHref}>
                <SiteIcon name="star" size={18} />
                {!user ? "Sign in to rate" : ownRating ? `You rated it ${ownRating.score} · Change` : "Rate it"}
              </Link>
              {user ? (
                <form action={setWatchlist.bind(null, movie.id, saved ? "REMOVE" : "ADD", "MOVIE")}>
                  <button className="filmGhostButton" type="submit">
                    <SiteIcon name="bookmark" size={18} />
                    {saved ? "Remove from watchlist" : "Add to watchlist"}
                  </button>
                </form>
              ) : (
                <Link className="filmGhostButton" href="/login" aria-label="Sign in to add to your watchlist">
                  <SiteIcon name="bookmark" size={18} />
                  Watchlist
                </Link>
              )}
              {trailer && (
                <a
                  className="filmGhostButton"
                  href={`https://www.youtube.com/watch?v=${trailer.key}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <SiteIcon name="play" size={16} />
                  Trailer <span className="srOnly">(opens YouTube)</span>
                </a>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="filmBody">
        <aside className="filmAside" aria-label="About the film">
          <MoviePoster title={movie.title} url={movie.posterUrl} detail />
          <div className="scoreComparison">
            <div className="ratingBox filmSideScore filmSideScoreCritic" data-score="critic">
              <span className="filmSideLabel">Critic</span>
              <strong className={criticScore.mean !== null ? "score filmSideNumber" : "score filmSideNone"}>
                {criticScore.mean !== null ? <>{formatScore(criticScore.mean)}<span className="filmSideOutOf">/10</span></> : "Not yet rated"}
              </strong>
              <span className="muted">{criticScore.count === 1 ? "1 critic review" : `${criticScore.count} critic reviews`}</span>
            </div>
            <div className="ratingBox filmSideScore" data-score="members">
              <span className="filmSideLabel">Members</span>
              <strong className={memberScore.mean !== null ? "score filmSideNumber" : "score filmSideNone"}>
                {memberScore.mean !== null ? <>{formatScore(memberScore.mean, true)}<span className="filmSideOutOf">/10</span></> : "Not yet rated"}
              </strong>
              <span className="muted">from {memberScore.count.toLocaleString("en-US")} {memberScore.count === 1 ? "rating" : "ratings"}</span>
            </div>
          </div>
          <dl className="filmFacts">
            {movie.director && <><dt>Director</dt><dd>{movie.director}</dd></>}
            {movie.releaseYear > 0 && <><dt>Released</dt><dd>{movie.releaseYear}</dd></>}
            {runtime && <><dt>Runtime</dt><dd>{runtime}</dd></>}
            {language && <><dt>Language</dt><dd>{language}</dd></>}
            {countries.length > 0 && <><dt>{countries.length === 1 ? "Country" : "Countries"}</dt><dd>{countries.join(", ")}</dd></>}
            <dt>Judged as</dt><dd>{lensLabel(think.lens)}</dd>
          </dl>
        </aside>

        <div className="filmMain">
          {verdict ? (
            <section className="filmVerdict" aria-labelledby="verdict-heading">
              <p className="eyebrow" id="verdict-heading">
                The critic&apos;s verdict{verdict.score !== null ? ` · ${verdict.score} out of 10` : ""}
              </p>
              <h2 className="filmVerdictTitle">{verdict.title}</h2>
              <p className="filmVerdictText">{verdict.excerpt}</p>
              <div className="filmVerdictBy">
                <MemberAvatar handle={verdict.author.handle} name={verdict.author.displayName} url={verdict.author.avatarUrl} />
                <div className="reviewCardWho">
                  <span className="reviewCardName">
                    <Link href={`/authors/${verdict.author.handle}`}>{verdict.author.displayName ?? `@${verdict.author.handle}`}</Link>
                    <BadgeChip badge={{ key: "critic", name: "FRAMEWISE critic" }} small />
                  </span>
                  {verdict.publishAt && <span className="muted">{longDate(verdict.publishAt)}</span>}
                </div>
                <Link className="arrowLink" href={`/reviews/${verdict.slug}`}>
                  Read the full critique <SiteIcon name="arrow" size={18} />
                </Link>
              </div>
            </section>
          ) : (
            <p className="filmNoVerdict muted">No FRAMEWISE critic has reviewed this film yet. Members&apos; ratings and answers are below.</p>
          )}

          <FilmKeyPoints
            slug={movie.slug}
            lens={think.lens}
            lenses={think.lenses}
            groups={think.groups}
            summary={think.summary}
            expectations={think.expectations}
            quotes={think.quotes}
            memberRatings={movie.ratingCount}
            hasCritic={Boolean(think.critic)}
            rateHref={rateHref}
          />

          <FilmReviews
            slug={movie.slug}
            lens={lensParam}
            tab={tab}
            show={show}
            members={members}
            critics={critics}
            viewerId={user?.id ?? null}
            reviewHref={reviewHref}
          />

          {user && (
            <section className="filmSection filmYours" id="yours" aria-labelledby="yours-heading">
              <h2 id="yours-heading">Your rating and review</h2>
              {ownRating ? (
                <div className="filmYourRating">
                  <p>
                    You rated it <strong>{scoreLabel(ownRating.score)}</strong>.{" "}
                    <Link href={rateHref}>Change your rating</Link>
                  </p>
                  {myChips.length > 0 || myExpectation ? (
                    <>
                      <ul className="rateChips" aria-label="Your answers">
                        {myChips.map((c) => <li key={c.key} className={`toneChip toneChip-${c.tone}`}>{c.text}</li>)}
                        {myExpectation && <li className={`toneChip toneChip-${myExpectation.tone}`}>{myExpectation.label}</li>}
                      </ul>
                      <Link className="arrowLink" href={`/movies/${movie.slug}/rate?step=q&n=1`}>
                        Edit your answers <SiteIcon name="arrow" size={18} />
                      </Link>
                    </>
                  ) : (
                    <Link className="arrowLink" href={`/movies/${movie.slug}/rate?step=saved`}>
                      Answer a few quick questions <SiteIcon name="arrow" size={18} />
                    </Link>
                  )}
                </div>
              ) : (
                <div className="filmYourRating">
                  <p>You haven&apos;t rated it yet. One tap is enough.</p>
                  <Link className="button" href={rateHref}>Rate it</Link>
                </div>
              )}
              <h3 id="review">Your review</h3>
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
            </section>
          )}

          {cast.length > 0 && (
            <section className="filmSection" aria-labelledby="cast-heading">
              <h2 id="cast-heading">Cast &amp; characters</h2>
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
        </div>
      </div>

      <div className="filmWide">
        <MoreVerdicts verdicts={verdicts} />

        {related.length > 0 && (
          <section className="filmSection" aria-labelledby="related-heading">
            <div className="filmSectionHead">
              <div>
                <h2 id="related-heading">More films like this</h2>
                <p className="muted">
                  Ranked by shared genres, original language and release period. Catalogue films only.
                </p>
              </div>
              <Link className="arrowLink" href={`/movies?genre=${encodeURIComponent(movie.genres[0])}`}>
                Explore genre <SiteIcon name="arrow" size={18} />
              </Link>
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

        {movie.tmdbId && (
          <p className="muted attributionText">
            Metadata:{" "}
            <a href={`https://www.themoviedb.org/movie/${movie.tmdbId}`} target="_blank" rel="noopener noreferrer">
              TMDB
            </a>
            . Scores, answers and reviews belong to FRAMEWISE.
          </p>
        )}
        {external?.recommendations?.results && external.recommendations.results.length > 0 && (
          <p className="muted attributionText">
            For more film recommendations, browse the <Link href="/discover/world">world cinema collection</Link>.
          </p>
        )}
      </div>
    </div>
  );
}
