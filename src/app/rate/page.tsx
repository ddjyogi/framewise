import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { filmSearchWhere, filmWhere } from "@/lib/film";
import { safeTmdbImage } from "@/lib/film-page";
import { SiteIcon } from "@/components/site-icons";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Rate a film | FRAMEWISE", robots: { index: false, follow: false } };

const select = { id: true, slug: true, title: true, releaseYear: true, genres: true, imageUrl: true } as const;
type FilmChoice = { id: string; slug: string; title: string; releaseYear: number | null; genres: string[]; imageUrl: string | null };

function FilmChoices({ films, scores, label }: { films: FilmChoice[]; scores: Map<string, number>; label: string }) {
  if (!films.length) return null;
  return (
    <ul className="rateList" aria-label={label}>
      {films.map((film) => {
        const poster = safeTmdbImage(film.imageUrl);
        const score = scores.get(film.id);
        return (
          <li key={film.id}>
            <Link className="rateListItem" href={`/movies/${film.slug}/rate`}>
              {poster
                ? <Image src={poster} alt="" width={46} height={69} className="rateListPoster" />
                : <span className="rateListPoster rateThumbBlank" aria-hidden="true">{film.title.charAt(0)}</span>}
              <span className="rateListText">
                <strong>{film.title}</strong>
                <span className="muted">{[film.releaseYear || null, film.genres.slice(0, 2).join(" · ") || null].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="rateListAction">{score ? `You rated ${score} · Change` : "Rate"}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** "Rate a film" in the header: find the film, then the rating flow. */
export default async function RatePicker({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const raw = (await searchParams).q;
  const q = typeof raw === "string" ? raw.slice(0, 80).trim() : "";
  const [results, watchlist, recent] = await Promise.all([
    q ? db.work.findMany({ where: filmWhere(filmSearchWhere(q)), select, orderBy: [{ ratingCount: "desc" }, { title: "asc" }], take: 20 }) : [],
    q ? [] : db.libraryEntry.findMany({
      where: { userId: user.id, state: "WANT", work: { mediaType: "FILM", ratings: { none: { userId: user.id } } } },
      select: { work: { select } }, orderBy: { createdAt: "desc" }, take: 8,
    }).then((rows) => rows.map((r) => r.work)),
    q ? [] : db.work.findMany({ where: filmWhere({}), select, orderBy: { createdAt: "desc" }, take: 12 }),
  ]);
  const shown = [...results, ...watchlist, ...recent];
  const ratings = shown.length
    ? await db.rating.findMany({ where: { userId: user.id, workId: { in: shown.map((f) => f.id) } }, select: { workId: true, score: true } })
    : [];
  const scores = new Map(ratings.map((r) => [r.workId, r.score]));

  return (
    <div className="container ratePicker">
      <h1>Which film did you watch?</h1>
      <form role="search" method="get" className="ratePickerSearch">
        <label htmlFor="rate-search" className="srOnly">Search films to rate</label>
        <SiteIcon name="search" size={18} />
        <input id="rate-search" type="search" name="q" defaultValue={q} maxLength={80} placeholder="Search by title, director or cast" />
        <button type="submit" className="button">Search</button>
      </form>
      {q ? (
        results.length ? (
          <FilmChoices films={results} scores={scores} label={`Films matching ${q}`} />
        ) : (
          <p className="filmEmpty">No films match “{q}”. Try fewer words, or <Link href="/movies">browse all films</Link>.</p>
        )
      ) : (
        <>
          {watchlist.length > 0 && (
            <section aria-labelledby="rate-watchlist">
              <h2 id="rate-watchlist">From your watchlist</h2>
              <FilmChoices films={watchlist} scores={scores} label="Films on your watchlist" />
            </section>
          )}
          <section aria-labelledby="rate-recent">
            <h2 id="rate-recent">Recently added</h2>
            <FilmChoices films={recent} scores={scores} label="Recently added films" />
          </section>
        </>
      )}
    </div>
  );
}
