import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getTmdbPerson, tmdbConfigured } from "@/lib/tmdb";
import { tmdbImageUrl, releaseYear } from "@/lib/tmdb-normalize";
import { db } from "@/lib/db";
import { TmdbFilmCard } from "@/components/tmdb-film-card";

export default async function Person({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const personId = Number(id);
  if (!/^\d+$/.test(id) || !Number.isSafeInteger(personId) || personId <= 0) notFound();
  if (!tmdbConfigured()) return <div className="container"><Link href="/movies">← Movies</Link><h1>Cast profiles unavailable</h1><p>TMDB is not currently configured.</p></div>;
  const person = await getTmdbPerson(personId).catch(() => null);
  if (!person) return <div className="container"><Link href="/movies">← Movies</Link><h1>Person information unavailable</h1><p>We couldn&apos;t load this TMDB profile right now.</p></div>;
  const credits = (person.movie_credits?.cast ?? []).filter((c) => !c.adult && c.title && releaseYear(c.release_date)).sort((a, b) => (b.release_date ?? "").localeCompare(a.release_date ?? "")).slice(0, 24);
  const locals = credits.length ? await db.movie.findMany({ where: { tmdbId: { in: credits.map((c) => c.id) } }, select: { tmdbId: true, slug: true } }) : [];
  const localMap = new Map(locals.map((m) => [m.tmdbId, m.slug]));
  const profile = tmdbImageUrl(person.profile_path, "w342");
  return <div className="container">
    <Link className="muted" href="/movies">← Browse movies</Link>
    <div className="personHeader">
      {profile && <div className="personPortrait"><Image src={profile} width={260} height={390} alt={`Portrait of ${person.name}`} /></div>}
      <div><div className="eyebrow">Cast &amp; crew · TMDB</div><h1>{person.name}</h1>
        {(person.birthday || person.place_of_birth) && <p className="muted">{person.birthday ? `Born ${person.birthday}` : ""}{person.place_of_birth ? ` · ${person.place_of_birth}` : ""}</p>}
        {person.biography ? <p className="personBio">{person.biography.slice(0, 3600)}</p> : <p className="muted">Biography not available from TMDB.</p>}
        <p className="muted">Source: <a href={`https://www.themoviedb.org/person/${person.id}`} target="_blank" rel="noopener noreferrer">TMDB profile</a></p>
      </div>
    </div>
    {credits.length > 0 && <section className="discoverySection"><h2>Filmography (selected acting credits)</h2><p className="muted">Local FRAMEWISE movies open here; other credits open TMDB.</p><div className="grid">{credits.map((credit) => <TmdbFilmCard key={credit.id} movie={credit} localSlug={localMap.get(credit.id)} />)}</div></section>}
  </div>;
}
