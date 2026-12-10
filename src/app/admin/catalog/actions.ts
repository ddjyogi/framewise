"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { filmCreateInput, filmDetailsData, filmInclude, filmUpdateInput, filmWhere, toFilm, workDataFromFilm } from "@/lib/film";
import { consumeRateLimit, enforceUserWriteLimit } from "@/lib/rate-limit";
import { getTmdbMovieDetails } from "@/lib/tmdb";
import { movieMetadata, slugForImportedMovie } from "@/lib/tmdb-normalize";

export async function importTmdbMovie(form: FormData) {
  const user = await currentUser();
  if (!user || user.role !== "ADMIN") notFound();
  await enforceUserWriteLimit(user.id, "editor-write");
  if (!(await consumeRateLimit("admin-import", user.id))) redirect("/admin/catalog?notice=rate-limited");
  const id = Number(form.get("tmdbId"));
  const mode = form.get("mode");
  const linkId = form.get("existingMovieId");
  if (!Number.isSafeInteger(id) || id < 1 || (mode !== "NEW" && mode !== "LINK")) redirect("/admin/catalog?notice=invalid");
  if (mode === "LINK" && (typeof linkId !== "string" || !linkId)) redirect("/admin/catalog?notice=invalid");

  let outcome: { slug: string; notice: string };
  try {
    const source = await getTmdbMovieDetails(id);
    const metadata = movieMetadata(source);
    if (mode === "LINK") {
      // Explicit admin selection, never automatic title matching.
      const found = await db.work.findFirst({ where: filmWhere({ id: linkId as string }), include: filmInclude });
      const local = found ? toFilm(found) : null;
      if (!local || local.tmdbId !== null || local.title.toLowerCase() !== metadata.title.toLowerCase() || local.releaseYear !== metadata.releaseYear) {
        outcome = { slug: "", notice: "link-mismatch" };
      } else {
        // Claim the TMDB id only if the film is still unlinked, then refresh its shared fields.
        const linked = await db.$transaction(async (tx) => {
          const claimed = await tx.filmDetails.updateMany({
            where: { workId: local.id, tmdbId: null },
            data: { tmdbId: id, ...filmDetailsData(metadata) },
          });
          if (claimed.count === 1) await tx.work.update({ where: { id: local.id }, data: workDataFromFilm(metadata) });
          return claimed.count;
        });
        outcome = linked === 1 ? { slug: local.slug, notice: "metadata-imported" } : { slug: "", notice: "conflict" };
      }
    } else {
      // tmdbId is unique, so a concurrent duplicate import fails with P2002 (reported as a conflict).
      const existing = await db.filmDetails.findUnique({ where: { tmdbId: id }, select: { workId: true } });
      const movie = existing
        ? await db.work.update({ where: { id: existing.workId }, data: filmUpdateInput(metadata), select: { slug: true } })
        : await db.work.create({
            data: filmCreateInput(slugForImportedMovie(metadata.title, metadata.releaseYear, id), { ...metadata, tmdbId: id }),
            select: { slug: true },
          });
      outcome = { slug: movie.slug, notice: existing ? "metadata-updated" : "metadata-imported" };
    }
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") redirect("/admin/catalog?notice=conflict");
    redirect("/admin/catalog?notice=import-failed");
  }
  if (!outcome.slug) redirect(`/admin/catalog?notice=${outcome.notice}`);
  revalidatePath("/movies");
  revalidatePath("/discover");
  revalidatePath("/");
  revalidatePath(`/movies/${outcome.slug}`);
  redirect(`/movies/${outcome.slug}?notice=${outcome.notice}`);
}
