"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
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
      const local = await db.movie.findUnique({ where: { id: linkId as string } });
      if (!local || local.tmdbId !== null || local.title.toLowerCase() !== metadata.title.toLowerCase() || local.releaseYear !== metadata.releaseYear) {
        outcome = { slug: "", notice: "link-mismatch" };
      } else {
        const linked = await db.movie.updateMany({
          where: { id: local.id, tmdbId: null },
          data: { tmdbId: id, ...metadata },
        });
        outcome = linked.count === 1 ? { slug: local.slug, notice: "metadata-imported" } : { slug: "", notice: "conflict" };
      }
    } else {
      const existing = await db.movie.findUnique({ where: { tmdbId: id }, select: { slug: true } });
      const movie = await db.movie.upsert({
        where: { tmdbId: id },
        create: { ...metadata, tmdbId: id, slug: slugForImportedMovie(metadata.title, metadata.releaseYear, id) },
        update: metadata,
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
