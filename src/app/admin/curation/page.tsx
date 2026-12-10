import Link from "next/link";
import { notFound } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { filmInclude, filmWhere, toFilm } from "@/lib/film";
import { setEditorPick } from "./actions";

const noticeTexts: Record<string, string> = {
  saved: "Editor's Picks updated.",
  invalid: "Invalid selection.",
  limit: "Maximum 12 editor picks; remove one before adding another.",
  missing: "This film no longer exists.",
};
export default async function AdminCuration({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; notice?: string }>;
}) {
  const user = await currentUser();
  if (!user || user.role !== "ADMIN") notFound();
  const { q = "", notice } = await searchParams;
  const query = typeof q === "string" ? q.slice(0, 80).trim() : "";
  const movies = (await db.work.findMany({
    where: filmWhere(query ? { title: { contains: query, mode: "insensitive" } } : {}),
    include: filmInclude,
    take: 100,
    orderBy: [{ editorPick: "desc" }, { createdAt: "desc" }],
  })).map(toFilm);
  const total = await db.work.count({ where: filmWhere({ editorPick: true }) });
  return (
    <div className="container">
      <div className="eyebrow">Administrator · Editorial curation</div>
      <h1>Editor&apos;s Picks</h1>
      <p className="muted">
        Select up to 12 FRAMEWISE films to feature on the homepage and Discover page. This does not change movie
        metadata or member content.
      </p>
      <p>{total}/12 selected</p>
      {notice && noticeTexts[notice] && (
        <p className="notice" role="status">
          {noticeTexts[notice]}
        </p>
      )}
      <form method="get" className="row" style={{ marginBottom: 24 }}>
        <input
          name="q"
          className="search"
          defaultValue={query}
          placeholder="Find a movie"
          aria-label="Find a movie to curate"
        />
        <button>Search</button>
        <Link href="/admin/curation">Clear</Link>
      </form>
      <div className="curationList">
        {movies.map((movie) => (
          <article key={movie.id} className="curationRow">
            <div>
              <strong>{movie.title}</strong>
              <p className="muted">
                {movie.releaseYear} · {movie.director} · {movie.editorPick ? "Featured" : "Not featured"}
              </p>
            </div>
            <form action={setEditorPick}>
              <input type="hidden" name="movieId" value={movie.id} />
              <input type="hidden" name="desired" value={movie.editorPick ? "REMOVE" : "ADD"} />
              <button
                className={movie.editorPick ? "secondaryButton" : ""}
                aria-label={`${movie.editorPick ? "Remove pick" : "Feature film"} — ${movie.title}`}
              >
                {movie.editorPick ? "Remove pick" : "Feature film"}
              </button>
            </form>
          </article>
        ))}
      </div>
    </div>
  );
}
