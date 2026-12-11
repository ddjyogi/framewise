import Link from "next/link";
import { ASPECTS, aspectsForLens, LENSES, type LensKey } from "@/lib/genre-questions";
import { NOTE_MAX } from "@/lib/genre-answers";
import { lensPhrase } from "@/lib/film-page";
import { VERDICT_OPTIONS } from "@/lib/rate-flow";

type Answer = { aspect: string; verdict: string; note: string | null };

type Props = {
  articleId: string;
  filmTitle: string;
  lens: LensKey;
  lenses: LensKey[];
  /** The lens already saved on the article, if any. */
  savedLens: LensKey | null;
  answers: Answer[];
  /** Author while the review is still a draft: show the form. Otherwise a read-only summary. */
  editable: boolean;
  published: boolean;
  action?: (form: FormData) => Promise<void>;
};

const verdictLabel = (verdict: string) => VERDICT_OPTIONS.find((o) => o.value === verdict);

/**
 * Studio: the critic's answers to the film's genre questions. They appear on the film page
 * (grouping, "critic agrees", the critic's note) only once the review is published.
 */
export function CriticAnswers({ articleId, filmTitle, lens, lenses, savedLens, answers, editable, published, action }: Props) {
  const byAspect = new Map(answers.map((a) => [a.aspect, a]));
  const questions = aspectsForLens(lens);
  // Read-only list in the order the genre asks its questions.
  const order = (aspect: string) => { const i = LENSES[savedLens ?? lens].aspects.indexOf(aspect); return i < 0 ? 99 : i; };
  const listed = answers.filter((a) => ASPECTS[a.aspect]).sort((a, b) => order(a.aspect) - order(b.aspect));

  if (!editable) {
    return (
      <section className="panel criticAnswers" id="critic-answers" aria-labelledby="critic-answers-heading">
        <h2 id="critic-answers-heading">Answers for the film page</h2>
        {answers.length === 0 ? (
          <p className="muted">The critic has not answered {filmTitle}&apos;s questions.</p>
        ) : (
          <>
            <p className="muted">
              Judged as {lensPhrase(savedLens ?? lens)}. {published ? "Shown on the film page." : "Shown on the film page once published."}
            </p>
            <ul className="criticAnswerList">
              {listed.map((a) => {
                const option = verdictLabel(a.verdict);
                return (
                  <li key={a.aspect}>
                    <strong>{ASPECTS[a.aspect].label}</strong>
                    {option && <span className={`toneChip toneChip-${option.tone}`}>{option.label}</span>}
                    {a.note && <span className="muted">“{a.note}”</span>}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
    );
  }

  // Answers to topics this genre doesn't ask about are dropped on save (shared topics such as Story stay).
  const asked = new Set(questions.map((q) => q.key));
  const dropped = answers.filter((a) => !asked.has(a.aspect) && ASPECTS[a.aspect]);
  return (
    <section className="panel criticAnswers" id="critic-answers" aria-labelledby="critic-answers-heading">
      <h2 id="critic-answers-heading">Your answers for the film page</h2>
      <p className="muted">
        One tap per question, like members. Once the review is published, {filmTitle}&apos;s page shows where you
        agree with members, and your note when no member has written one. Leave out anything you didn&apos;t judge.
      </p>
      {lenses.length > 1 && (
        <nav className="lensLinks" aria-label="Judge the film as">
          <span className="muted">Judge it as</span>
          {lenses.map((key) => (
            <Link
              key={key}
              href={`/studio/articles/${articleId}?lens=${key}#critic-answers`}
              aria-current={key === lens ? "true" : undefined}
            >
              {LENSES[key].label}
            </Link>
          ))}
        </nav>
      )}
      {dropped.length > 0 && (
        <p className="criticDrop" role="note">
          Saving as {LENSES[lens].label.toLowerCase()} removes your answers on{" "}
          {dropped.map((a) => ASPECTS[a.aspect].label).join(", ")}, which this genre doesn&apos;t ask about.
        </p>
      )}
      <form className="form criticAnswersForm" action={action}>
        <input type="hidden" name="lens" value={lens} />
        {questions.map((q) => {
          const saved = byAspect.get(q.key);
          return (
            <fieldset key={q.key} className="criticQuestion">
              <legend>{q.question}</legend>
              <div className="criticChoices">
                {VERDICT_OPTIONS.map((o) => (
                  <label key={o.value} className={`criticChoice criticChoice-${o.tone}`}>
                    <input type="radio" name={`verdict:${q.key}`} value={o.value} defaultChecked={saved?.verdict === o.value} />
                    <span>{o.label}</span>
                  </label>
                ))}
                <label className="criticChoice criticChoice-none">
                  <input type="radio" name={`verdict:${q.key}`} value="" defaultChecked={!saved} />
                  <span>Leave out</span>
                </label>
              </div>
              <label className="criticNote">
                Note, kept with your answer (optional, {NOTE_MAX} characters)
                <input name={`note:${q.key}`} maxLength={NOTE_MAX} defaultValue={saved?.note ?? ""} placeholder={`e.g. ${q.example}`} />
              </label>
            </fieldset>
          );
        })}
        <button type="submit">Save answers</button>
      </form>
    </section>
  );
}
