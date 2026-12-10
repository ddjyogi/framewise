import Image from "next/image";
import Link from "next/link";
import { SiteIcon } from "@/components/site-icons";
import { formatScore, safeTmdbImage } from "@/lib/film-page";

type Verdict = {
  id: string;
  slug: string;
  title: string;
  score: number | null;
  work: { title: string; releaseYear: number | null; backdropUrl: string | null; imageUrl: string | null };
  chips: { loved: string | null; other: { label: string; tone: "nope" | "divided" } | null };
};

/** "More verdicts": the newest critic reviews of other films. Shown only when there are some. */
export function MoreVerdicts({ verdicts }: { verdicts: Verdict[] }) {
  if (!verdicts.length) return null;
  return (
    <section className="filmSection moreVerdicts" aria-labelledby="more-heading">
      <div className="filmSectionHead">
        <div>
          <p className="eyebrow">From the critic&apos;s notebook</p>
          <h2 id="more-heading">More verdicts</h2>
        </div>
        <Link className="arrowLink" href="/reviews">All critic reviews <SiteIcon name="arrow" size={18} /></Link>
      </div>
      <ul className="verdictCards">
        {verdicts.map((v) => {
          const picture = safeTmdbImage(v.work.backdropUrl) ?? safeTmdbImage(v.work.imageUrl);
          return (
            <li key={v.id}>
              <Link className="verdictCard" href={`/reviews/${v.slug}`}>
                <span className="verdictPicture">
                  {picture
                    ? <Image src={picture} alt="" fill sizes="(max-width: 760px) 90vw, 380px" style={{ objectFit: "cover" }} />
                    : <span className="verdictPictureFallback" aria-hidden="true">{v.work.title.charAt(0)}</span>}
                  {v.score !== null && (
                    <span className="verdictScore"><span className="srOnly">Critic score </span>{formatScore(v.score)}<span className="verdictOutOf">/10</span></span>
                  )}
                </span>
                <span className="verdictFilm">{v.work.title}{v.work.releaseYear ? <span className="muted"> · {v.work.releaseYear}</span> : null}</span>
                <strong className="verdictHeadline">{v.title}</strong>
                {(v.chips.loved || v.chips.other) && (
                  <span className="verdictChips">
                    {v.chips.loved && <span className="toneChip toneChip-loved">Loved: {v.chips.loved}</span>}
                    {v.chips.other && (
                      <span className={`toneChip toneChip-${v.chips.other.tone}`}>
                        {v.chips.other.tone === "nope" ? "Missed" : "Divided"}: {v.chips.other.label}
                      </span>
                    )}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
