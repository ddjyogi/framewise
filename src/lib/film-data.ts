import "server-only";
import { db } from "@/lib/db";

/** FRAMEWISE slugs for films already in the catalogue, keyed by their TMDB id. */
export async function localSlugsByTmdbId(tmdbIds: readonly number[]) {
  const ids = [...new Set(tmdbIds)];
  if (!ids.length) return new Map<number, string>();
  const rows = await db.filmDetails.findMany({
    where: { tmdbId: { in: ids }, work: { mediaType: "FILM" } },
    select: { tmdbId: true, work: { select: { slug: true } } },
  });
  return new Map(rows.flatMap((row) => (row.tmdbId === null ? [] : [[row.tmdbId, row.work.slug] as const])));
}
