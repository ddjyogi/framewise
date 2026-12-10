import Link from "next/link";
import type { Metadata } from "next";
import { currentUser } from "@/lib/auth";
import { localSlugsByTmdbId } from "@/lib/film-data";
import { discoverLocal, discoverForUser } from "@/lib/discovery-data";
import { getTmdbShelf, tmdbConfigured, type TmdbShelf } from "@/lib/tmdb";
import { MovieCard } from "@/components/movie-card";
import { TmdbFilmCard } from "@/components/tmdb-film-card";
import type { TmdbSearchMovie } from "@/lib/tmdb-normalize";
import { booksEnabled, searchPath } from "@/lib/features";

function LocalRail({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return <section className="discoverySection"><div className="discoverySectionHeader"><div><h2>{title}</h2><p className="muted">{subtitle}</p></div></div><div className="grid mediaRail">{children}</div></section>;
}

function takeUnique<T, K>(items: readonly T[], used: Set<K>, key: (item: T) => K, limit: number) {
  const selected: T[] = [];
  for (const item of items) {
    const id = key(item);
    if (used.has(id)) continue;
    used.add(id);
    selected.push(item);
    if (selected.length === limit) break;
  }
  return selected;
}

export const metadata: Metadata = { title: "Explore films and books | FRAMEWISE", description: "Discover films, books, reviews, and stories from around the world." };

export default async function Discover() {
  const books = booksEnabled();
  const user = await currentUser();
  const [local, forYou] = await Promise.all([discoverLocal(), user ? discoverForUser(user.id) : Promise.resolve([])]);
  // External lists are read-only and never auto-imported. Skip external network in isolated E2E tests.
  const shelves: TmdbShelf[] = ["trending", "popular", "top_rated", "now_playing"];
  const external = tmdbConfigured() && process.env.FRAMEWISE_E2E !== "1"
    ? await Promise.allSettled(shelves.map((shelf) => getTmdbShelf(shelf)))
    : [];
  const publicShelves = new Map<TmdbShelf, TmdbSearchMovie[]>();
  external.forEach((result, index) => { if (result.status === "fulfilled") publicShelves.set(shelves[index], result.value.results.slice(0, 8)); });
  const ids = [...new Set([...publicShelves.values()].flatMap((movies) => movies.map((movie) => movie.id)))];
  const known = await localSlugsByTmdbId(ids);
  const usedExternal = new Set<number>();
  const worldwideNow = takeUnique([...(publicShelves.get("trending") ?? []), ...(publicShelves.get("popular") ?? []), ...(publicShelves.get("now_playing") ?? [])], usedExternal, (movie) => movie.id, 4);
  const acclaimed = takeUnique(publicShelves.get("top_rated") ?? [], usedExternal, (movie) => movie.id, 4);

  const usedLocal = new Set<string>();
  const personalized = takeUnique(forYou, usedLocal, ({ movie }) => movie.id, 6);
  const editorPicks = takeUnique(local.editorPicks, usedLocal, (movie) => movie.id, 6);
  const trending = takeUnique(local.trending, usedLocal, (movie) => movie.id, 6);
  const favourites = takeUnique(local.top.filter(({ rating }) => rating.count >= 3), usedLocal, ({ movie }) => movie.id, 6);
  const fresh = takeUnique([...local.recentReleases, ...local.recentlyAdded], usedLocal, (movie) => movie.id, 6);
  return <div className="container">
    <div className="exploreIntro">
      <div className="eyebrow">One place to begin</div>
      <h1 className="discoveryHeadline">Explore stories.</h1>
      <p className="muted">{books ? "Search across films and books" : "Search the film catalogue"}, browse thoughtful collections, or step into cinema from around the world.</p>
      <form action={searchPath(books)} method="get" className="exploreSearch" role="search">
        <label htmlFor="explore-search" className="srOnly">{books ? "Search films and books" : "Search films"}</label>
        <input id="explore-search" type="search" name="q" maxLength={80} placeholder="Search a title, creator, or subject" />
        <button type="submit">Search stories</button>
      </form>
    </div>
    <nav className="exploreSwitch" aria-label="Browse by media">
      <Link href="/movies"><span>Films</span><small>Browse and compare</small></Link>
      {books && <Link href="/books"><span>Books</span><small>Read and collect</small></Link>}
      <Link href="/reviews"><span>Reviews</span><small>Criticism and essays</small></Link>
      <Link href="/discover/world"><span>World cinema</span><small>Language and country</small></Link>
    </nav>
    <div className="discoveryTopics"><Link href="/genres">Browse genres</Link><Link href="/movies?genre=Science+Fiction">Science fiction</Link><Link href="/movies?genre=Drama">Drama</Link>{books && <Link href="/discover/for-you">For you</Link>}</div>
    {personalized.length > 0 && <LocalRail title="Because of your taste" subtitle="Suggestions connected to films you rated highly or saved.">{personalized.map(({ movie, reason }) => <MovieCard key={movie.id} movie={movie} subtitle={`Because you enjoy ${reason}`} />)}</LocalRail>}
    {editorPicks.length > 0 && <LocalRail title="Editor's picks" subtitle="A focused selection from FRAMEWISE editors.">{editorPicks.map((movie) => <MovieCard key={movie.id} movie={movie} />)}</LocalRail>}
    {trending.length > 0 && <LocalRail title="Trending in the community" subtitle="Films receiving the most member activity in the past 30 days.">{trending.map((movie) => <MovieCard key={movie.id} movie={movie} />)}</LocalRail>}
    {favourites.length > 0 && <LocalRail title="Community favourites" subtitle="Highly rated films with at least three eligible community ratings.">{favourites.map(({ movie, rating }) => <MovieCard key={movie.id} movie={movie} subtitle={`${rating.mean!.toFixed(1)}/10 from ${rating.count} members`} />)}</LocalRail>}
    {fresh.length > 0 && <LocalRail title="Fresh to FRAMEWISE" subtitle="Recent releases and newly added catalogue films.">{fresh.map((movie) => <MovieCard key={movie.id} movie={movie} />)}</LocalRail>}
    {worldwideNow.length > 0 && <LocalRail title="Around the world now" subtitle="A deduplicated selection from TMDB trending, popular, and now-playing lists.">{worldwideNow.map((movie) => <TmdbFilmCard key={`world-${movie.id}`} movie={movie} localSlug={known.get(movie.id)} />)}</LocalRail>}
    {acclaimed.length > 0 && <LocalRail title="Acclaimed on TMDB" subtitle="External TMDB ratings are separate from FRAMEWISE community scores.">{acclaimed.map((movie) => <TmdbFilmCard key={`rated-${movie.id}`} movie={movie} localSlug={known.get(movie.id)} />)}</LocalRail>}
    {!worldwideNow.length && !acclaimed.length && <aside className="empty exploreEmpty"><h2>Keep exploring</h2><p>Browse the FRAMEWISE catalogue now, or search the worldwide catalogue by language, country, and genre.</p><Link className="button" href="/discover/world">Explore world cinema</Link></aside>}
    {(worldwideNow.length > 0 || acclaimed.length > 0) && <p className="tmdbNotice">External results open TMDB unless the film is already part of FRAMEWISE.</p>}
  </div>;
}
