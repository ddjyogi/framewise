import Link from "next/link";
import type { Movie } from "@prisma/client";
import { MoviePoster } from "./movie-poster";

export type MovieCardData = Pick<Movie, "id" | "slug" | "title" | "genres" | "releaseYear" | "posterUrl" | "director">;
export function MovieCard({ movie, subtitle }: { movie: MovieCardData; subtitle?: string }) {
  return <Link href={`/movies/${movie.slug}`} className="card movieCard">
    <MoviePoster title={movie.title} url={movie.posterUrl} />
    <div className="cardBody">
      <span className="tag">{movie.genres.slice(0, 2).join(" · ") || "Cinema"}</span>
      <h3>{movie.title}</h3>
      <p className="muted">{movie.releaseYear} · {movie.director}</p>
      {subtitle && <p className="discoveryCaption">{subtitle}</p>}
    </div>
  </Link>;
}
