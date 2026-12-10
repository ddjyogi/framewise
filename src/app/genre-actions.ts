"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { filmWhere } from "@/lib/film";
import { answerSchema, aspectFitsFilm, expectationSchema, lensFitsFilm, lensSchema } from "@/lib/genre-answers";
import { enforceUserWriteLimit } from "@/lib/rate-limit";
import { parseTheme, preferenceFromTheme, THEME_COOKIE, THEME_COOKIE_MAX_AGE } from "@/lib/theme";

/**
 * Actions for the one-tap rating flow. They return a result instead of redirecting,
 * so the flow can move on to the next question without a page load.
 */
export type GenreActionResult =
  | { ok: true }
  | { ok: false; error: "sign-in" | "not-found" | "rate-first" | "invalid" | "busy" };

async function memberFor(workId: string) {
  const user = await currentUser();
  if (!user) return { ok: false as const, error: "sign-in" as const };
  try { await enforceUserWriteLimit(user.id); } catch { return { ok: false as const, error: "busy" as const }; }
  const film = await db.work.findFirst({ where: filmWhere({ id: workId }), select: { id: true, slug: true, genres: true } });
  if (!film) return { ok: false as const, error: "not-found" as const };
  return { ok: true as const, user, film };
}

function refresh(slug: string) {
  revalidatePath(`/movies/${slug}`);
}

/** Save (or clear, with verdict null) one answer. The member must have rated the film. */
export async function saveAspectAnswer(workId: string, input: unknown): Promise<GenreActionResult> {
  const parsed = answerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const ctx = await memberFor(workId);
  if (!ctx.ok) return ctx;
  const { user, film } = ctx;
  if (!aspectFitsFilm(parsed.data.aspect, film.genres)) return { ok: false, error: "invalid" };
  const rated = await db.rating.count({ where: { userId: user.id, workId } });
  if (!rated) return { ok: false, error: "rate-first" };
  const key = { userId_workId_aspect: { userId: user.id, workId, aspect: parsed.data.aspect } };
  if (parsed.data.verdict === null) {
    await db.aspectAnswer.deleteMany({ where: { userId: user.id, workId, aspect: parsed.data.aspect } });
  } else {
    const data = { verdict: parsed.data.verdict, note: parsed.data.note, noteSpoiler: parsed.data.note ? parsed.data.noteSpoiler : false };
    await db.aspectAnswer.upsert({ where: key, create: { userId: user.id, workId, aspect: parsed.data.aspect, ...data }, update: data });
  }
  refresh(film.slug);
  return { ok: true };
}

/** The genre the member rated under, and how it compared with what they expected. */
export async function saveRatingDetails(workId: string, input: { lens?: unknown; expectation?: unknown }): Promise<GenreActionResult> {
  const data: { lens?: string | null; expectation?: "BEAT" | "MET" | "FELL_SHORT" | null } = {};
  if (input.lens !== undefined) {
    if (input.lens === null) data.lens = null;
    else {
      const lens = lensSchema.safeParse(input.lens);
      if (!lens.success) return { ok: false, error: "invalid" };
      data.lens = lens.data;
    }
  }
  if (input.expectation !== undefined) {
    const expectation = expectationSchema.safeParse(input.expectation);
    if (!expectation.success) return { ok: false, error: "invalid" };
    data.expectation = expectation.data;
  }
  const ctx = await memberFor(workId);
  if (!ctx.ok) return ctx;
  if (data.lens && !lensFitsFilm(data.lens, ctx.film.genres)) return { ok: false, error: "invalid" };
  const updated = await db.rating.updateMany({ where: { userId: ctx.user.id, workId }, data });
  if (!updated.count) return { ok: false, error: "rate-first" };
  refresh(ctx.film.slug);
  return { ok: true };
}

/** Switch between the dark and light themes: saved to the account, and in a cookie for visitors. */
export async function chooseTheme(theme: unknown): Promise<GenreActionResult> {
  const choice = parseTheme(theme);
  if (!choice) return { ok: false, error: "invalid" };
  const user = await currentUser();
  if (user) {
    try { await enforceUserWriteLimit(user.id); } catch { return { ok: false, error: "busy" }; }
    await db.user.update({ where: { id: user.id }, data: { theme: preferenceFromTheme(choice) } });
  }
  (await cookies()).set(THEME_COOKIE, choice, {
    path: "/", maxAge: THEME_COOKIE_MAX_AGE, sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production",
  });
  revalidatePath("/", "layout");
  return { ok: true };
}
