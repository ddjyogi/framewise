"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { filmWhere } from "@/lib/film";
import { enforceUserWriteLimit } from "@/lib/rate-limit";
import { parseScore } from "@/lib/validation";
import { resolveLens } from "@/lib/genre-questions";
import { afterQuestion, flowHref, flowQuestions, type FlowStep } from "@/lib/rate-flow";
import { saveAspectAnswer, saveRatingDetails } from "@/app/genre-actions";

/**
 * Form actions for the rating flow. Each saves one step and sends the member to the next
 * step's address, so the flow works the same with or without the page's scripts.
 */

async function signedInFilm(workId: string) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const film = await db.work.findFirst({ where: filmWhere({ id: workId }), select: { id: true, slug: true, genres: true } });
  if (!film) redirect("/movies");
  return { user, film };
}

function refreshFilm(slug: string, handle?: string) {
  for (const path of ["/movies", `/movies/${slug}`, "/me", "/me/ratings", "/", "/discover"]) revalidatePath(path);
  if (handle) revalidatePath(`/members/${handle}`);
}

/** Step 1: the score. That alone is a complete rating. */
export async function rateFromFlow(workId: string, form: FormData) {
  const { user, film } = await signedInFilm(workId);
  try { await enforceUserWriteLimit(user.id); } catch { redirect(flowHref(film.slug, { kind: "score" }, { error: "busy" })); }
  let score: number;
  try { score = parseScore(form.get("score")); } catch { redirect(flowHref(film.slug, { kind: "score" }, { error: "score" })); }
  await db.rating.upsert({
    where: { userId_workId: { userId: user.id, workId } },
    create: { userId: user.id, workId, score },
    update: { score },
  });
  refreshFilm(film.slug, user.handle);
  redirect(flowHref(film.slug, { kind: "saved" }));
}

/** Step 2: start the questions, judged as the genre the member picked. */
export async function startQuestions(workId: string, form: FormData) {
  const { film } = await signedInFilm(workId);
  const lens = form.get("lens");
  if (typeof lens === "string" && lens) {
    const saved = await saveRatingDetails(workId, { lens });
    if (!saved.ok) redirect(flowHref(film.slug, saved.error === "rate-first" ? { kind: "score" } : { kind: "saved" }, { error: saved.error }));
  }
  redirect(flowHref(film.slug, { kind: "question", n: 1 }));
}

/** Step 3: one question. "Next" with no choice moves on without saving, like Skip. */
export async function answerFromFlow(workId: string, n: number, form: FormData) {
  const { user, film } = await signedInFilm(workId);
  const rating = await db.rating.findUnique({ where: { userId_workId: { userId: user.id, workId } }, select: { lens: true } });
  if (!rating) redirect(flowHref(film.slug, { kind: "score" }, { error: "rate-first" }));
  const questions = flowQuestions(resolveLens(film.genres, rating.lens));
  const question = questions[n - 1];
  if (!question) redirect(flowHref(film.slug, { kind: "question", n: 1 }));
  const here: FlowStep = { kind: "question", n };
  const choice = form.get("choice");

  if (typeof choice === "string" && choice) {
    const result = question.kind === "aspect"
      ? await saveAspectAnswer(workId, {
          aspect: question.aspect.key,
          verdict: choice,
          note: String(form.get("note") ?? ""),
          noteSpoiler: form.get("noteSpoiler") === "on",
        })
      : await saveRatingDetails(workId, { expectation: choice });
    if (!result.ok) redirect(flowHref(film.slug, here, { error: result.error }));
  }
  redirect(flowHref(film.slug, afterQuestion(n, questions.length)));
}
