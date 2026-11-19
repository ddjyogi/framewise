import Link from "next/link";
import { MoviePoster } from "./movie-poster";
import { releaseYear, tmdbImageUrl, type TmdbSearchMovie } from "@/lib/tmdb-normalize";

export function TmdbFilmCard({ movie, localSlug }: { movie: TmdbSearchMovie; localSlug?: string }) {
  const destination = localSlug ? `/movies/${localSlug}` : `https://www.themoviedb.org/movie/${movie.id}`;
  const content = <>
    <MoviePoster title={movie.title} url={tmdbImageUrl(movie.poster_path, "w342")} />
    <div className="cardBody">
      <span className="tag">{localSlug ? "On FRAMEWISE" : "TMDB · External"}</span>
      <h3>{movie.title}</h3>
      <p className="muted">{releaseYear(movie.release_date) ?? "Release date unavailable"}</p>
    </div>
  </>;
  return localSlug ? <Link href={destination} className="card movieCard">{content}</Link>
    : <a href={destination} target="_blank" rel="noopener noreferrer" className="card movieCard">{content}<span className="srOnly"> — view on TMDB (opens in a new tab)</span></a>;
}
