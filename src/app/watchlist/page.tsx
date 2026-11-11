import Link from "next/link";
import { Prisma } from "@prisma/client";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { saveWatchlistNote, setWatchlist, setWatchlistState } from "@/app/actions";
import { MoviePoster } from "@/components/movie-poster";
import { watchlistFilter, watchlistSort } from "@/lib/member-filters";

const alerts: Record<string, string> = {
  removed: "Movie removed from your watchlist.",
  updated: "Watchlist category updated.",
  "note-saved": "Private note saved.",
  missing: "That movie is no longer on your watchlist.",
  "invalid-note": "Notes must be 280 characters or fewer.",
};

export default async function Watchlist({ searchParams }: {
  searchParams: Promise<{ notice?: string; status?: string; sort?: string }>;
}) {
  const user = await currentUser();
  if (!user) return <div className="container"><h1>Your watchlist</h1><p><Link href="/login">Sign in</Link> to save movies.</p></div>;
  const query = await searchParams;
  const status = watchlistFilter(query.status);
  const sort = watchlistSort(query.sort);
  const where: Prisma.WatchlistEntryWhereInput = {
    userId: user.id,
    ...(status === "want" ? { state: "WANT_TO_WATCH" } : status === "watched" ? { state: "WATCHED" } : {}),
  };
  const orderBy: Prisma.WatchlistEntryOrderByWithRelationInput =
    sort === "title" ? { movie: { title: "asc" } }
      : { createdAt: sort === "oldest" ? "asc" : "desc" };
  const [entries, wantCount, watchedCount] = await Promise.all([
    db.watchlistEntry.findMany({ where, include: { movie: true }, orderBy }),
    db.watchlistEntry.count({ where: { userId: user.id, state: "WANT_TO_WATCH" } }),
    db.watchlistEntry.count({ where: { userId: user.id, state: "WATCHED" } }),
  ]);
  const total = wantCount + watchedCount;
  const url = (filter: string, order: string) => `/watchlist?status=${filter}&sort=${order}`;
  return <div className="container memberPage">
    <div className="eyebrow">Your film collection</div><h1>Your watchlist</h1>
    <p className="muted">{total} saved films · Track what you want to watch and what you have seen. Notes stay private.</p>
    {query.notice && alerts[query.notice] && <p className={query.notice === "invalid-note" ? "error" : "notice"} role="status">{alerts[query.notice]}</p>}
    <nav className="memberTabs" aria-label="Watchlist categories">
      <Link aria-current={status === "all" ? "page" : undefined} href={url("all",sort)}>All ({total})</Link>
      <Link aria-current={status === "want" ? "page" : undefined} href={url("want",sort)}>Want to watch ({wantCount})</Link>
      <Link aria-current={status === "watched" ? "page" : undefined} href={url("watched",sort)}>Watched ({watchedCount})</Link>
    </nav>
    <div className="memberSort"><span>Sort:</span>
      <Link aria-current={sort === "recent" ? "page" : undefined} href={url(status,"recent")}>Recently saved</Link>
      <Link aria-current={sort === "oldest" ? "page" : undefined} href={url(status,"oldest")}>Oldest saved</Link>
      <Link aria-current={sort === "title" ? "page" : undefined} href={url(status,"title")}>Title A–Z</Link>
    </div>
    <div className="memberWatchlistGrid">
      {entries.map((entry) => <article className="card memberWatchlistCard" key={entry.movieId}>
        <MoviePoster title={entry.movie.title} url={entry.movie.posterUrl} />
        <div className="cardBody">
          <h3><Link href={`/movies/${entry.movie.slug}`}>{entry.movie.title}</Link></h3>
          <p className="muted">{entry.movie.releaseYear} · Saved {entry.createdAt.toLocaleDateString("en-CA")}</p>
          <span className="memberStateLabel">{entry.state === "WATCHED" ? "Watched" : "Want to watch"}</span>
          {entry.watchedAt && <p className="muted">Marked watched {entry.watchedAt.toLocaleDateString("en-CA")}</p>}
          <form action={setWatchlistState.bind(null, entry.movieId, entry.state === "WATCHED" ? "WANT_TO_WATCH" : "WATCHED")}>
            <button type="submit" className="secondaryButton" aria-label={`${entry.state === "WATCHED" ? "Move to Want to watch" : "Mark as watched"} — ${entry.movie.title}`}>{entry.state === "WATCHED" ? "Move to Want to watch" : "Mark as watched"}</button>
          </form>
          <details className="memberNoteEditor"><summary>{entry.note ? "Edit private note" : "Add private note"}</summary>
            <form className="form" action={saveWatchlistNote.bind(null, entry.movieId)}>
              <label htmlFor={`member-note-${entry.movieId}`}>Private note (up to 280 characters)</label>
              <textarea name="note" id={`member-note-${entry.movieId}`} maxLength={280} rows={3} defaultValue={entry.note ?? ""} />
              <button type="submit" aria-label={`Save note — ${entry.movie.title}`}>Save note</button>
            </form>
          </details>
          {entry.note && <p className="memberPrivateNote">{entry.note}</p>}
          <form action={setWatchlist.bind(null, entry.movieId, "REMOVE", "WATCHLIST")}>
            <button type="submit" className="textButton" aria-label={`Remove ${entry.movie.title} from watchlist`}>Remove</button>
          </form>
        </div>
      </article>)}
    </div>
    {entries.length === 0 && <div className="empty">{total ? "No films in this category." : <>Nothing saved yet. <Link href="/movies">Explore movies</Link>.</>}</div>}
  </div>;
}
