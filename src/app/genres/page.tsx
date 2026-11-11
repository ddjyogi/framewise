import Link from "next/link";
import { db } from "@/lib/db";
import { GENRES } from "@/lib/discovery";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Explore film genres | FRAMEWISE",
  description: "Browse films by genre and see how many titles are currently in the FRAMEWISE catalogue.",
};

export default async function GenreDirectory() {
  // Counts are sourced from the local catalogue, not external TMDB results.
  const counts = await Promise.all(GENRES.map((genre) => db.movie.count({ where: { genres: { has: genre } } })));
  const total = await db.movie.count();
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
