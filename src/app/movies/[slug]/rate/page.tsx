import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { filmWhere } from "@/lib/film";
import { lensesForGenres, resolveLens, LENSES } from "@/lib/genre-questions";
import { memberActivities, myFilmAnswers } from "@/lib/key-points-data";
import { lensPhrase, safeTmdbImage } from "@/lib/film-page";
import {
  answerChips, EXPECTATION_OPTIONS, flowHref, flowQuestions, nextBadge, parseFlowStep, SCORE_WORDS, scoreLabel,
  VERDICT_OPTIONS, afterQuestion, type FlowStep, type Verdict,
} from "@/lib/rate-flow";
import { answerFromFlow, rateFromFlow, startQuestions } from "@/app/rate-actions";
import { SiteIcon } from "@/components/site-icons";

export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  score: "Choose a score from 1 to 10.",
  busy: "You're going a little fast. Wait a moment, then try again.",
  "rate-first": "Save a score first. Then you can answer the questions.",
  invalid: "That answer couldn't be saved. Please choose again.",
  "not-found": "That film couldn't be found.",
  "sign-in": "Please sign in again.",
};

type Search = Promise<{ step?: string; n?: string; error?: string }>;

const SCORES = Array.from({ length: 10 }, (_, i) => i + 1);

function stepName(step: FlowStep, total: number) {
  if (step.kind === "saved") return "Saved";
  if (step.kind === "done") return "Done";
  if (step.kind === "question") return `Question ${step.n} of ${total}`;
  return "Your score";
}

export async function generateMetadata({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Search }): Promise<Metadata> {
  const { slug } = await params;
  const query = await searchParams;
  const work = await db.work.findFirst({ where: filmWhere({ slug }), select: { title: true, genres: true } });
  if (!work) return { robots: { index: false, follow: false } };
  const total = flowQuestions(resolveLens(work.genres, null)).length;
  return {
    title: `Rate ${work.title} · ${stepName(parseFlowStep(query, total), total)} | FRAMEWISE`,
    robots: { index: false, follow: false },
  };
}

export default async function RateFilm({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Search }) {
  const { slug } = await params;
  const query = await searchParams;
  const user = await currentUser();
  if (!user) redirect("/login");
  const work = await db.work.findFirst({
    where: filmWhere({ slug }),
    select: { id: true, slug: true, title: true, releaseYear: true, genres: true, backdropUrl: true, imageUrl: true },
  });
  if (!work) notFound();

  const mine = await myFilmAnswers(user.id, work.id);
  const lenses = lensesForGenres(work.genres);
  const lens = resolveLens(work.genres, mine.rating?.lens);
  const questions = flowQuestions(lens);
  // Questions need a score first; anyone who skipped ahead starts at the score.
  const step: FlowStep = mine.rating ? parseFlowStep(query, questions.length) : { kind: "score" };
  const error = query.error ? ERRORS[query.error] : null;
  const filmHref = `/movies/${work.slug}`;
  const backdrop = safeTmdbImage(work.backdropUrl);
  const poster = safeTmdbImage(work.imageUrl);
  const answerFor = (aspect: string) => mine.answers.find((a) => a.aspect === aspect);
  const genreLine = [work.genres.slice(0, 2).join(" · "), work.releaseYear || null].filter(Boolean).join(" · ");

  return (
    <div className="ratePage">
      {backdrop && <Image src={backdrop} alt="" fill sizes="100vw" className="rateBackdrop" style={{ objectFit: "cover" }} />}
      <div className="rateShade" aria-hidden="true" />
      <section className={`rateCard${step.kind === "question" ? " rateCardQuestion" : ""}`} aria-labelledby="rate-heading">
        <header className="rateCardHead">
          {poster
            ? <Image src={poster} alt="" width={36} height={54} className="rateThumb" />
            : <span className="rateThumb rateThumbBlank" aria-hidden="true">{work.title.charAt(0)}</span>}
          <div className="rateFilm">
            <strong>{work.title}</strong>
            {genreLine && <span className="muted">{genreLine}</span>}
          </div>
          <Link className="rateClose" href={filmHref} aria-label={`Close and go back to ${work.title}`}>
            <SiteIcon name="close" size={18} />
          </Link>
        </header>

        {error && <p className="rateError" role="alert">{error}</p>}

        {step.kind === "score" && (
          <form className="rateBody rateCenter rateScoreStep" action={rateFromFlow.bind(null, work.id)}>
            <h1 id="rate-heading">How was it?</h1>
            <fieldset className="rateScores">
              <legend className="srOnly">Your score out of 10</legend>
              {SCORES.map((n) => (
                <label key={n} className="rateScoreOption">
                  <input type="radio" name="score" value={n} required defaultChecked={mine.rating?.score === n} />
                  <span>{n}<span className="srOnly"> · {SCORE_WORDS[n]}</span></span>
                </label>
              ))}
            </fieldset>
            <p className="rateWord" aria-hidden="true">
              <span className="rateWordEmpty">Tap a number</span>
              {SCORES.map((n) => <span key={n} data-n={n}>{scoreLabel(n)}</span>)}
            </p>
            <button type="submit" className="button rateSave">Save my rating</button>
            <p className="muted rateSmall">That&apos;s all you need. You can add more afterwards.</p>
          </form>
        )}

        {step.kind === "saved" && mine.rating && (
          <div className="rateBody rateCenter">
            <span className="rateTick" aria-hidden="true"><SiteIcon name="check" size={30} /></span>
            <h1 id="rate-heading">Your {mine.rating.score} is in.</h1>
            <p className="rateLead">
              Got 30 seconds? Tell people how it works as <em>{lensPhrase(lens)}</em>. {questions.length} quick taps.
              It&apos;s what makes FRAMEWISE reviews useful.
            </p>
            <form className="rateStart" action={startQuestions.bind(null, work.id)}>
              {lenses.length > 1 && (
                <fieldset className="rateLens">
                  <legend>Judge it as</legend>
                  {lenses.map((key) => (
                    <label key={key} className="rateLensOption">
                      <input type="radio" name="lens" value={key} defaultChecked={key === lens} />
                      <span>{LENSES[key].label}</span>
                    </label>
                  ))}
                </fieldset>
              )}
              <div className="rateActions">
                <button type="submit" className="button">
                  {mine.answers.length ? "Go through the questions" : `Answer ${questions.length} quick questions`}
                </button>
                <Link className="button secondaryButton" href={`${filmHref}#review`}>Write a review</Link>
              </div>
            </form>
            <Link className="rateNotNow" href={`${filmHref}?notice=rating-saved`}>Not now</Link>
          </div>
        )}

        {step.kind === "question" && (() => {
          const question = questions[step.n - 1];
          const total = questions.length;
          const isAspect = question.kind === "aspect";
          const title = isAspect ? question.aspect.question : question.question;
          const hint = isAspect ? question.aspect.hint : question.hint;
          const saved = isAspect ? answerFor(question.aspect.key) : null;
          const current = isAspect ? saved?.verdict : mine.rating?.expectation;
          const options = isAspect
            ? VERDICT_OPTIONS.map((o) => ({ value: o.value as string, label: o.label, tone: o.tone, icon: o.icon }))
            : EXPECTATION_OPTIONS.map((o) => ({ value: o.value as string, label: o.label, tone: o.tone, icon: null }));
          return (
            <form className="rateBody rateQuestion" action={answerFromFlow.bind(null, work.id, step.n)}>
              <div className="rateProgress">
                <span>Question {step.n} of {total}</span>
                <span className="rateDots" aria-hidden="true">
                  {questions.map((_, i) => (
                    <span key={i} className={i + 1 < step.n ? "rateDotDone" : i + 1 === step.n ? "rateDotNow" : undefined} />
                  ))}
                </span>
              </div>
              <div>
                <h1 id="rate-heading">{title}</h1>
                <p className="muted rateHint">{hint}</p>
              </div>
              <fieldset className={`rateChoices${isAspect ? "" : " rateChoicesWide"}`}>
                <legend className="srOnly">{title}</legend>
                {options.map((o) => (
                  <label key={o.value} className={`rateChoice rateChoice-${o.tone}`}>
                    <input type="radio" name="choice" value={o.value} defaultChecked={current === o.value} />
                    <span>{o.icon && <SiteIcon name={o.icon} size={28} />}{o.label}</span>
                  </label>
                ))}
              </fieldset>
              {isAspect && (
                <div className="rateNoteFields">
                  <label className="rateNote">
                    Add a line (optional)
                    <input name="note" maxLength={140} placeholder={`e.g. ${question.aspect.example}`} defaultValue={saved?.note ?? ""} />
                  </label>
                  <label className="checkbox rateSpoiler">
                    <input type="checkbox" name="noteSpoiler" defaultChecked={saved?.noteSpoiler ?? false} />
                    My line gives away part of the plot
                  </label>
                </div>
              )}
              <div className="rateNav">
                <Link className="rateSkip" href={flowHref(work.slug, afterQuestion(step.n, total))}>Skip</Link>
                <button type="submit" className="button">{step.n === total ? "Finish" : "Next"}</button>
              </div>
            </form>
          );
        })()}

        {step.kind === "done" && mine.rating && (
          <DoneStep
            userId={user.id}
            workId={work.id}
            lens={lens}
            title={work.title}
            filmHref={filmHref}
            answers={mine.answers.map((a) => ({ aspect: a.aspect, verdict: a.verdict as Verdict }))}
            expectation={mine.rating.expectation}
          />
        )}
      </section>
    </div>
  );
}

const BADGE_ICON = { reviewer: "pen", specialist: "bolt", helpful: "thumb" } as const;

async function DoneStep({ userId, workId, lens, title, filmHref, answers, expectation }: {
  userId: string;
  workId: string;
  lens: ReturnType<typeof resolveLens>;
  title: string;
  filmHref: string;
  answers: { aspect: string; verdict: Verdict }[];
  expectation: "BEAT" | "MET" | "FELL_SHORT" | null;
}) {
  const [activity, review] = await Promise.all([
    memberActivities([userId]).then((m) => m.get(userId)),
    db.review.findUnique({ where: { userId_workId: { userId, workId } }, select: { id: true } }),
  ]);
  const badge = activity ? nextBadge(activity, lens) : null;
  const chips = answerChips(answers, lens);
  const expectationOption = EXPECTATION_OPTIONS.find((o) => o.value === expectation);
  const dash = badge ? Math.round((badge.done / badge.of) * 264) : 0;
  return (
    <div className="rateBody rateCenter">
      {badge && (
        <span className={`rateBadge rateBadge-${badge.kind}`} role="img" aria-label={`${badge.name}: ${badge.done} of ${badge.of}`}>
          <svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true" focusable="false">
            <circle cx="48" cy="48" r="42" className="rateBadgeTrack" strokeWidth="8" fill="none" />
            {dash > 0 && <circle cx="48" cy="48" r="42" className="rateBadgeArc" strokeWidth="8" fill="none" strokeLinecap="round" strokeDasharray={`${dash} 264`} transform="rotate(-90 48 48)" />}
          </svg>
          <span className="rateBadgeCore"><SiteIcon name={BADGE_ICON[badge.kind]} size={26} /></span>
        </span>
      )}
      <h1 id="rate-heading">{chips.length || expectationOption ? "Your answers are live." : "Your rating is in."}</h1>
      <p className="rateLead">
        {chips.length || expectationOption
          ? <>They now count towards what people think of {title}. </>
          : <>You skipped the questions. You can answer them any time from the film page. </>}
        {badge?.message}
      </p>
      {(chips.length > 0 || expectationOption) && (
        <ul className="rateChips">
          {chips.map((c) => <li key={c.key} className={`toneChip toneChip-${c.tone}`}>{c.text}</li>)}
          {expectationOption && <li className={`toneChip toneChip-${expectationOption.tone}`}>{expectationOption.label}</li>}
        </ul>
      )}
      <div className="rateActions">
        <Link className="button" href={`${filmHref}#review`}>{review ? "Edit your review" : "Write a review too"}</Link>
        <Link className="button secondaryButton" href={`${filmHref}?notice=answers-saved`}>Back to the film</Link>
      </div>
    </div>
  );
}
