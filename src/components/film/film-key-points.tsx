import Link from "next/link";
import { criticText, statText, type KeyPoint, type KeyPointGroups } from "@/lib/key-points";
import type { Quote } from "@/lib/key-points-data";
import { expectationText, filmPageHref, hasKeyPoints, lensLabel, lensPhrase } from "@/lib/film-page";
import type { LensKey } from "@/lib/genre-questions";
import type { IconName } from "@/lib/site-nav";
import { SiteIcon } from "@/components/site-icons";

type Props = {
  slug: string;
  lens: LensKey;
  lenses: LensKey[];
  groups: KeyPointGroups;
  summary: string | null;
  expectations: { total: number; metOrBeat: number; percent: number; showPercent: boolean };
  quotes: Record<string, Quote>;
  memberRatings: number;
  hasCritic: boolean;
  /** Where "Rate it" goes for this visitor. */
  rateHref: string;
};

const GROUPS: { key: "loved" | "divided" | "didntLand"; label: string; tone: "loved" | "divided" | "nope"; icon: IconName }[] = [
  { key: "loved", label: "Loved", tone: "loved", icon: "heart" },
  { key: "divided", label: "Divided", tone: "divided", icon: "split" },
  { key: "didntLand", label: "Didn't land", tone: "nope", icon: "thumbDown" },
];

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

function Point({ point, quote }: { point: KeyPoint; quote?: Quote }) {
  const critic = criticText(point);
  return (
    <li className="keyPoint">
      <strong className="keyPointName">{point.aspect.label}</strong>
      <span className="keyPointStat">{statText(point)}{critic ? ` · ${critic}` : ""}</span>
      {quote && (
        <figure className="keyPointQuote">
          <blockquote><p>“{quote.text}”</p></blockquote>
          <figcaption>@{quote.handle}</figcaption>
        </figure>
      )}
      {!quote && point.source === "critic" && point.critic?.note && (
        <figure className="keyPointQuote">
          <blockquote><p>“{point.critic.note}”</p></blockquote>
          <figcaption>The critic</figcaption>
        </figure>
      )}
    </li>
  );
}

function Bar({ point }: { point: KeyPoint }) {
  const { totals: t, total, percent: q, showPercent } = point;
  const label = total === 0
    ? `${point.aspect.label}: no answers yet`
    : showPercent
      ? `${point.aspect.label}: ${q.loved}% loved it, ${q.mixed}% mixed, ${q.didntWork}% didn't work, of ${total.toLocaleString("en-US")}`
      : `${point.aspect.label}: ${t.loved} loved it, ${t.mixed} mixed, ${t.didntWork} didn't work`;
  const width = (n: number) => `${total ? (n / total) * 100 : 0}%`;
  return (
    <li className="breakdownRow">
      <strong>{point.aspect.label}</strong>
      <span className="breakdownBar" role="img" aria-label={label}>
        <span className="breakdownLoved" style={{ width: width(t.loved) }} />
        <span className="breakdownMixed" style={{ width: width(t.mixed) }} />
        <span className="breakdownNope" style={{ width: width(t.didntWork) }} />
      </span>
      <span className="breakdownNumbers" aria-hidden="true">
        {total === 0 ? "No answers" : showPercent ? `${q.loved} · ${q.mixed} · ${q.didntWork}% of ${total.toLocaleString("en-US")}` : `${t.loved} · ${t.mixed} · ${t.didntWork} of ${total}`}
      </span>
    </li>
  );
}

/** "What people think": the summary, the Loved / Divided / Didn't land columns and the full breakdown. */
export function FilmKeyPoints(props: Props) {
  const { slug, lens, lenses, groups, summary, expectations, quotes, memberRatings, hasCritic, rateHref } = props;
  const expectation = expectationText(expectations);
  const all = [...groups.loved, ...groups.divided, ...groups.didntLand, ...groups.early];
  // Topics with a few answers but not yet enough to group; unanswered ones are left out.
  const early = groups.early.filter((p) => p.total > 0);
  const who = [memberRatings > 0 ? plural(memberRatings, "member rating", "member ratings") : null, hasCritic ? "the critic" : null]
    .filter(Boolean).join(" and ");
  return (
    <section className="filmSection" id="think" aria-labelledby="think-heading">
      <div className="filmSectionHead">
        <div>
          <h2 id="think-heading">What people think</h2>
          <p className="muted">Judged as {lensPhrase(lens)}{who ? ` · ${who}` : ""}</p>
        </div>
        {expectation && <p className="filmExpect">{expectation}</p>}
      </div>

      {lenses.length > 1 && (
        <nav className="lensLinks" aria-label="Judge it as another of its genres">
          <span className="muted">Judge it as</span>
          {lenses.map((key) => (
            <Link key={key} href={filmPageHref(slug, { lens: key === lenses[0] ? null : key }, "think")} aria-current={key === lens ? "true" : undefined}>
              {lensLabel(key)}
            </Link>
          ))}
        </nav>
      )}

      {summary && <p className="filmSummary">{summary}</p>}

      {hasKeyPoints(groups) ? (
        <div className="keyGroups">
          {GROUPS.map((g) => {
            const points = groups[g.key];
            return (
              <div key={g.key} className={`keyGroup keyGroup-${g.tone}`}>
                <h3 className="keyGroupHead">
                  <SiteIcon name={g.icon} size={20} />
                  <span>{g.label}</span>
                  <span className="keyGroupCount">{plural(points.length, "topic", "topics")}</span>
                </h3>
                {points.length ? (
                  <ul className="keyPoints">
                    {points.map((p) => <Point key={p.aspect.key} point={p} quote={quotes[p.aspect.key]} />)}
                  </ul>
                ) : (
                  <p className="muted keyGroupEmpty">Nothing here yet.</p>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="filmEmpty">
          <p><strong>Too early to tell.</strong> A topic appears here once 3 members have answered it, or the critic has.</p>
          <Link className="button" href={rateHref}>Rate it and answer a few questions</Link>
        </div>
      )}

      {early.length > 0 && hasKeyPoints(groups) && (
        <p className="muted keyEarly">
          Too early to say: {early.map((p) => `${p.aspect.label} (${plural(p.total, "answer", "answers")})`).join(", ")}.
        </p>
      )}

      {all.some((p) => p.total > 0) && (
        <details className="breakdown">
          <summary>See the full breakdown</summary>
          <ul className="breakdownRows">
            {all.map((p) => <Bar key={p.aspect.key} point={p} />)}
          </ul>
          <p className="muted breakdownKey">
            <span className="breakdownSwatch breakdownLoved" aria-hidden="true" /> Loved it
            <span className="breakdownSwatch breakdownMixed" aria-hidden="true" /> Mixed
            <span className="breakdownSwatch breakdownNope" aria-hidden="true" /> Didn&apos;t work.
            Percentages show once a topic has 10 answers.
          </p>
        </details>
      )}
    </section>
  );
}
