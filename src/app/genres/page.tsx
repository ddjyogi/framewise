import Link from "next/link";
import { db } from "@/lib/db";
import { filmWhere } from "@/lib/film";
import { GENRES } from "@/lib/discovery";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Explore film genres | FRAMEWISE",
  description: "Browse films by genre and see how many titles are currently in the FRAMEWISE catalogue.",
};

export default async function GenreDirectory() {
  // Counts are sourced from the local catalogue, not external TMDB results.
  // One grouped query instead of a count per genre.
  const [rows, total] = await Promise.all([
    db.$queryRaw<{ genre: string; count: number }[]>`
      SELECT g AS genre, COUNT(*)::int AS count
      FROM "Work", unnest("genres") AS g
      WHERE "mediaType" = 'FILM'
      GROUP BY g`,
    db.work.count({ where: filmWhere() }),
  ]);
  const byGenre = new Map(rows.map((row) => [row.genre, row.count]));
  const counts = GENRES.map((genre) => byGenre.get(genre) ?? 0);
  return <div className="container">
    <div className="eyebrow">Explore cinema your way</div>
    <h1>Browse genres</h1>
    <p className="muted">Find films by story and mood. Counts reflect only movies in the FRAMEWISE catalogue; one film may appear in several genres. {total} {total === 1 ? "film" : "films"} catalogued.</p>
    <div className="genreDirectory">
      {GENRES.map((genre, index) => <Link className="genreTile" key={genre} href={`/movies?genre=${encodeURIComponent(genre)}`}>
        <h2>{genre}</h2><span>{counts[index]} {counts[index] === 1 ? "film" : "films"} in FRAMEWISE</span>
        <span>Explore films →</span>
      </Link>)}
    </div>
  </div>;
}
