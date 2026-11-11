import Link from "next/link";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { discoverLocal, discoverForUser } from "@/lib/discovery-data";
import { getTmdbShelf, tmdbConfigured, type TmdbShelf } from "@/lib/tmdb";
import { MovieCard } from "@/components/movie-card";
import { TmdbFilmCard } from "@/components/tmdb-film-card";
import type { TmdbSearchMovie } from "@/lib/tmdb-normalize";

function LocalRail({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <section className="discoverySection">
      <div className="discoverySectionHeader">
        <div>
          <h2>{title}</h2>
          <p className="muted">{subtitle}</p>
        </div>
      </div>
      <div className="grid">{children}</div>
    </section>
  );
}

export default async function Discover() {
  const user = await currentUser();
  const [local, forYou] = await Promise.all([discoverLocal(), user ? discoverForUser(user.id) : Promise.resolve([])]);
  // External lists are read-only and never auto-imported. Skip external network in isolated E2E tests.
  const shelves: TmdbShelf[] = ["trending", "popular", "top_rated", "now_playing"];
  const external =
    tmdbConfigured() && process.env.FRAMEWISE_E2E !== "1"
      ? await Promise.allSettled(shelves.map((shelf) => getTmdbShelf(shelf)))
      : [];
  const publicShelves = new Map<TmdbShelf, TmdbSearchMovie[]>();
  external.forEach((result, index) => {
    if (result.status === "fulfilled") publicShelves.set(shelves[index], result.value.results.slice(0, 8));
  });
  const ids = [...new Set([...publicShelves.values()].flatMap((movies) => movies.map((movie) => movie.id)))];
  const imported = ids.length
    ? await db.movie.findMany({ where: { tmdbId: { in: ids } }, select: { tmdbId: true, slug: true } })
    : [];
  const known = new Map(imported.map((m) => [m.tmdbId, m.slug]));
  const shelfLabels: Record<TmdbShelf, [string, string]> = {
    trending: ["Trending worldwide", "TMDB weekly trending · External provider activity, not FRAMEWISE reviews"],
    popular: ["Popular on TMDB", "TMDB's own popularity ranking; external results open TMDB"],
    top_rated: ["Top rated on TMDB", "TMDB scores are separate from FRAMEWISE community ratings"],
    now_playing: ["Now playing (TMDB)", "TMDB now-playing catalogue; local cinema schedules may differ"],
  };
  return (
    <div className="container">
      <div className="eyebrow">Explore stories, cultures and perspectives</div>
      <h1 className="discoveryHeadline">Discover cinema.</h1>
      <p className="muted" style={{ maxWidth: 720 }}>
        Find your next watch through FRAMEWISE member activity, curated collections, your favourite genres, and
        worldwide film discovery.
      </p>
      <div className="discoveryTopics">
        <Link href="/genres">Explore all genres</Link>
        <Link href="/movies">Compare local films</Link>
        <Link href="/movies?genre=Science+Fiction">Science fiction</Link>
        <Link href="/movies?genre=Drama">Drama</Link>
        <Link href="/movies?language=hi">Hindi cinema</Link>
        <Link href="/movies?language=ko">Korean cinema</Link>
        <Link href="/discover/world">Worldwide catalogue</Link>
      </div>
      {forYou.length > 0 && (
        <LocalRail
          title="Because of your taste"
          subtitle="Simple genre matches from movies you rated 7+ or saved. Not an AI-generated score."
        >
          {forYou.map(({ movie, reason }) => (
            <MovieCard key={movie.id} movie={movie} subtitle={`Because you enjoy ${reason}`} />
          ))}
        </LocalRail>
      )}
      {local.editorPicks.length > 0 && (
        <LocalRail title="Editor's picks" subtitle="Movies explicitly selected by FRAMEWISE administrators.">
          {local.editorPicks.map((movie) => (
            <MovieCard key={movie.id} movie={movie} />
          ))}
        </LocalRail>
      )}
      {local.trending.length > 0 && (
        <LocalRail
          title="Trending on FRAMEWISE"
          subtitle="Most member activity in the past 30 days: ratings, public reviews, and watchlists."
        >
          {local.trending.map((movie) => (
            <MovieCard key={movie.id} movie={movie} />
          ))}
        </LocalRail>
      )}
      {local.top.length > 0 && (
        <LocalRail
          title="Community favourites"
          subtitle="Highest average eligible FRAMEWISE ratings among recently added catalogue entries; small samples may rank highly."
        >
          {local.top.map(({ movie, rating }) => (
            <MovieCard
              key={movie.id}
              movie={movie}
              subtitle={`${rating.mean!.toFixed(1)}/10 from ${rating.count} members`}
            />
          ))}
        </LocalRail>
      )}
      {local.recentReleases.length > 0 && (
        <LocalRail
          title="Recently released"
          subtitle="Local catalogue films with a verified TMDB release date in the past 120 days."
        >
          {local.recentReleases.map((movie) => (
            <MovieCard key={movie.id} movie={movie} />
          ))}
        </LocalRail>
      )}
      <LocalRail title="Recently added to FRAMEWISE" subtitle="Newest additions to our local movie catalogue.">
        {local.recentlyAdded.map((movie) => (
          <MovieCard key={movie.id} movie={movie} />
        ))}
      </LocalRail>
      {publicShelves.size > 0 ? (
        shelves
          .filter((shelf) => (publicShelves.get(shelf)?.length ?? 0) > 0)
          .map((shelf) => (
            <LocalRail key={shelf} title={shelfLabels[shelf][0]} subtitle={shelfLabels[shelf][1]}>
              {publicShelves.get(shelf)!.map((movie) => (
                <TmdbFilmCard key={`${shelf}-${movie.id}`} movie={movie} localSlug={known.get(movie.id)} />
              ))}
            </LocalRail>
          ))
      ) : (
        <p className="muted">
          Worldwide TMDB shelves require an available server-side TMDB token. FRAMEWISE local discovery remains
          available.
        </p>
      )}
      <p className="tmdbNotice">
        External films are not automatically added to FRAMEWISE. TMDB information is subject to its attribution and
        licensing terms.
      </p>
    </div>
  );
}
