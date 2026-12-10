import type { PrismaClient } from "@prisma/client";
import { filmCreateInput, filmInclude, toFilm, type FilmFields } from "../../src/lib/film";

/**
 * Test fixtures for films on the shared Work foundation. A film is one `Work` row plus its
 * `FilmDetails`; this writes both, exactly like the admin importer, and returns the familiar
 * film fields. Delete fixtures with `db.work.deleteMany` (film details cascade with it).
 */
export async function createFilm(db: PrismaClient, { slug, ...fields }: FilmFields & { slug: string }) {
  return toFilm(await db.work.create({ data: filmCreateInput(slug, fields), include: filmInclude }));
}
