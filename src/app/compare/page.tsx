import Link from "next/link";
import { db } from "@/lib/db";
import { parseFilmSelection, type ComparisonQuery } from "@/lib/compare";
import { communityScore } from "@/lib/movie-score";
import { editorialScore, publishedEditorialWhere } from "@/lib/editorial";
import { MoviePoster } from "@/components/movie-poster";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Compare films | FRAMEWISE",
  description: "Compare two or three FRAMEWISE catalogue films using public metadata and separately labelled community and editorial scores.",
};

export default async function CompareFilms({ searchParams }: { searchParams: Promise<ComparisonQuery> }) {
  const selection = parseFilmSelection(await searchParams);
  const movies = selection.ready ? await db.movie.findMany({
    where: { slug: { in: selection.slugs } },
    include: {
      ratings: { select: { userId: true, score: true } },
      reviews: { select: { userId: true, status: true } },
    },
  }) : [];
  const order = new Map(selection.slugs.map((slug, i) => [slug, i]));
  movies.sort((a, b) => (order.get(a.slug) ?? 99) - (order.get(b.slug) ?? 99));
  const published = movies.length ? await db.editorialArticle.findMany({
    where: { ...publishedEditorialWhere(), movieId: { in: movies.map((movie) => movie.id) }, type: "REVIEW" },
    select: { movieId: true, score: true },
  }) : [];
  const data = movies.map((movie) => ({
    movie,
    community: communityScore(movie.ratings, movie.reviews),
    editorial: editorialScore(published.filter((review) => review.movieId === movie.id).map((review) => review.score)),
  }));

  return <div className="container">
    <div className="eyebrow">Explore the details</div>
    <h1>Compare films</h1>
    <p className="muted">Choose two or three films from the FRAMEWISE catalogue. Community scores exclude moderator-suppressed ratings; editorial scores come only from published criticism. These are distinct measures.</p>
    <div className="row"><Link className="button secondaryButton" href="/movies">Choose films from the catalogue</Link><Link className="muted" href="/genres">Browse genres</Link></div>
    {selection.invalid && <p className="notice" role="status">Please select two or three different films using the catalogue checkboxes. Invalid or excessive selections were not loaded.</p>}
    {!selection.invalid && !selection.ready && <p className="empty">Select two or three different films on the Movies page, then select “Compare selected films.”</p>}
    {selection.ready && data.length !== selection.slugs.length && <p className="notice" role="status">One or more selected films are no longer in the FRAMEWISE catalogue.</p>}
    {selection.ready && data.length === selection.slugs.length && <>
      <p id="comparison-scroll-instructions" className="muted compareScrollHint">On narrow screens, focus the comparison and scroll horizontally to view every film.</p>
      <div className="compareTableScroller" role="region" aria-label="Scrollable film comparison" aria-describedby="comparison-scroll-instructions" tabIndex={0}><table className="compareTable" aria-label="Side-by-side film comparison">
      <thead><tr><th scope="col">Compare</th>{data.map(({ movie }) => <th scope="col" key={movie.id}><MoviePoster title={movie.title} url={movie.posterUrl} /><div className="compareFilmTitle"><Link href={`/movies/${movie.slug}`}>{movie.title}</Link></div><Link className="muted" href={`/movies/${movie.slug}`}>Open film details →</Link></th>)}</tr></thead>
      <tbody>
        <tr><th scope="row">Release year</th>{data.map(({ movie }) => <td key={movie.id}>{movie.releaseYear}</td>)}</tr>
        <tr><th scope="row">Director</th>{data.map(({ movie }) => <td key={movie.id}>{movie.director}</td>)}</tr>
        <tr><th scope="row">Genres</th>{data.map(({ movie }) => <td key={movie.id}>{movie.genres.join(" · ") || "Not listed"}</td>)}</tr>
        <tr><th scope="row">Running time</th>{data.map(({ movie }) => <td key={movie.id}>{movie.runtimeMinutes ? `${movie.runtimeMinutes} minutes` : "Not listed"}</td>)}</tr>
        <tr><th scope="row">Original language</th>{data.map(({ movie }) => <td key={movie.id}>{movie.originalLanguage?.toUpperCase() ?? "Not listed"}</td>)}</tr>
        <tr><th scope="row">Production countries</th>{data.map(({ movie }) => <td key={movie.id}>{movie.originCountries.join(", ") || "Not listed"}</td>)}</tr>
        <tr><th scope="row">Community score</th>{data.map(({ movie, community }) => <td key={movie.id}><span className="compareScore">{community.mean === null ? "Not rated" : `${community.mean.toFixed(1)}/10`}</span><div className="muted">{community.count} eligible {community.count === 1 ? "rating" : "ratings"}</div></td>)}</tr>
        <tr><th scope="row">Editorial score</th>{data.map(({ movie, editorial }) => <td key={movie.id}><span className="compareScore">{editorial.mean === null ? "Not rated" : `${editorial.mean.toFixed(1)}/10`}</span><div className="muted">{editorial.count} published {editorial.count === 1 ? "score" : "scores"}</div></td>)}</tr>
      </tbody>
    </table></div></>}
  </div>;
}
