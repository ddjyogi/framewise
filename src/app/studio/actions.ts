"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { enforceUserWriteLimit } from "@/lib/rate-limit";
import { parseMediaForm } from "@/lib/editorial-media";
import { parseEditorialProfile } from "@/lib/editorial-profile";
import { filmWhere } from "@/lib/film";
import { parseCriticAnswersForm } from "@/lib/genre-answers";
import { canEditEditorial, canEditDraft, canReschedule, canWriteEditorial, nextEditorialStatus, parseArticleForm, safeSlug, validPublishAt, type EditorialAction } from "@/lib/editorial";

async function requireContributor() {
  const user = await currentUser();
  if (!user || !canWriteEditorial(user.role)) notFound();
  await enforceUserWriteLimit(user.id, "editor-write");
  return user;
}

async function validMovie(workId: string | null) {
  if (!workId) return true;
  return (await db.work.count({ where: filmWhere({ id: workId }) })) === 1;
}

function invalidatePublic(movieSlug?: string) {
  revalidatePath("/");
  revalidatePath("/reviews");
  revalidatePath("/discover");
  if (movieSlug) revalidatePath(`/movies/${movieSlug}`);
}

export async function createEditorial(form: FormData) {
  const user = await requireContributor();
  const parsed = parseArticleForm(form);
  if (!parsed.success) redirect("/studio/new?notice=invalid");
  if (!(await validMovie(parsed.data.workId))) redirect("/studio/new?notice=invalid");
  const data = parsed.data;
  const slug = `${safeSlug(data.title)}-${randomUUID().slice(0, 12)}`;
  const article = await db.editorialArticle.create({ data: {
    slug, title: data.title, excerpt: data.excerpt, body: data.body, type: data.type, workId: data.workId,
    score: data.score, containsSpoilers: data.containsSpoilers, authorId: user.id,
    revisions: { create: { version: 1, ...data } },
    events: { create: { actorId: user.id, action: "CREATE", toStatus: "DRAFT" } },
  } });
  revalidatePath("/studio");
  redirect(`/studio/articles/${article.id}?notice=created`);
}

export async function saveEditorial(articleId: string, form: FormData) {
  const user = await requireContributor();
  const parsed = parseArticleForm(form);
  if (!parsed.success) redirect(`/studio/articles/${articleId}?notice=invalid`);
  if (!(await validMovie(parsed.data.workId))) redirect(`/studio/articles/${articleId}?notice=invalid`);
  const expectedVersion = Number(form.get("version"));
  if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 1) redirect(`/studio/articles/${articleId}?notice=conflict`);

  const result = await db.$transaction(async (tx) => {
    const before = await tx.editorialArticle.findUnique({ where: { id: articleId }, select: { authorId: true, status: true, version: true } });
    if (!before) return "missing";
    if (before.authorId !== user.id || !canEditDraft(before.status)) return "forbidden";
    const updated = await tx.editorialArticle.updateMany({
      where: { id: articleId, authorId: user.id, status: before.status, version: expectedVersion },
      data: { ...parsed.data, version: { increment: 1 } },
    });
    if (updated.count !== 1) return "conflict";
    await tx.editorialRevision.create({ data: { articleId, version: expectedVersion + 1, ...parsed.data } });
    await tx.editorialEvent.create({ data: { articleId, actorId: user.id, action: "EDIT", fromStatus: before.status, toStatus: before.status } });
    return "saved";
  });
  if (result === "missing" || result === "forbidden") notFound();
  revalidatePath("/studio");
  revalidatePath(`/studio/articles/${articleId}`);
  redirect(`/studio/articles/${articleId}?notice=${result}`);
}

export async function transitionEditorial(articleId: string, form: FormData) {
  const user = await requireContributor();
  const action = form.get("action");
  if (!["SUBMIT", "REQUEST_CHANGES", "APPROVE", "PUBLISH", "ARCHIVE", "RESCHEDULE"].includes(String(action))) notFound();
  const requested = action as EditorialAction;
  const note = typeof form.get("note") === "string" ? String(form.get("note")).trim() : "";
  if (note.length > 1000) redirect(`/studio/articles/${articleId}?notice=invalid`);
  const rawVersion = Number(form.get("version"));
  if (!Number.isSafeInteger(rawVersion) || rawVersion < 1) redirect(`/studio/articles/${articleId}?notice=conflict`);
  const now = new Date();
  const effective = requested === "PUBLISH" || requested === "RESCHEDULE" ? validPublishAt(form.get("publishAt"), now) : null;
  if ((requested === "PUBLISH" || requested === "RESCHEDULE") && effective === undefined) redirect(`/studio/articles/${articleId}?notice=invalid-date`);
  if (requested === "REQUEST_CHANGES" && note.length < 10) redirect(`/studio/articles/${articleId}?notice=reason-required`);

  const result = await db.$transaction(async (tx) => {
    const before = await tx.editorialArticle.findUnique({ where: { id: articleId }, select: { authorId: true, status: true, version: true, workId: true, publishAt: true } });
    if (!before) return { result: "missing" as const };
    const isAuthor = before.authorId === user.id;
    const isEditor = canEditEditorial(user.role);
    if (requested === "SUBMIT" ? !isAuthor : !isEditor) return { result: "forbidden" as const };
    const after = nextEditorialStatus(before.status, requested);
    if (!after) return { result: "invalid-state" as const };
    if (requested === "RESCHEDULE" && !canReschedule(before.status, before.publishAt, now)) return { result: "invalid-state" as const };
    // Editors cannot approve their own work. An ADMIN override requires an auditable justification.
    if (requested === "APPROVE" && isAuthor && (user.role !== "ADMIN" || note.length < 15)) return { result: "approval-conflict" as const };
    const updated = await tx.editorialArticle.updateMany({
      where: { id: articleId, status: before.status, version: rawVersion },
      data: { status: after, version: { increment: 1 },
        ...(requested === "APPROVE" ? { editorId: user.id } : {}),
        ...((requested === "PUBLISH" || requested === "RESCHEDULE") ? { publishAt: effective as Date } : {}),
      },
    });
    if (updated.count !== 1) return { result: "conflict" as const };
    await tx.editorialEvent.create({ data: {
      articleId, actorId: user.id,
      action: requested === "PUBLISH" && (effective as Date).getTime() > now.getTime() + 1000 ? "SCHEDULE" : requested,
      fromStatus: before.status, toStatus: after,
      note: note || null,
    } });
    const movie = before.workId ? await tx.work.findUnique({ where: { id: before.workId }, select: { slug: true } }) : null;
    return { result: "saved" as const, movieSlug: movie?.slug };
  });
  if (result.result === "missing" || result.result === "forbidden") notFound();
  revalidatePath("/studio");
  revalidatePath(`/studio/articles/${articleId}`);
  if (result.result === "saved") invalidatePublic(result.movieSlug);
  redirect(`/studio/articles/${articleId}?notice=${result.result === "saved" ? (requested === "RESCHEDULE" ? "rescheduled" : "transitioned") : result.result}`);
}

// M3.1: immutable media records. Only an author editing a draft can attach references;
// no file bytes are accepted or stored on the application server.
export async function addEditorialMedia(articleId: string, form: FormData) {
  const user = await requireContributor();
  const parsed = parseMediaForm(form);
  if (!parsed) redirect(`/studio/articles/${articleId}?notice=invalid-media`);
  const result = await db.$transaction(async (tx) => {
    const article = await tx.editorialArticle.findUnique({ where: { id: articleId }, select: { authorId: true, status: true } });
    if (!article || article.authorId !== user.id || !canEditDraft(article.status)) return "forbidden";
    const count = await tx.editorialMedia.count({ where: { articleId } });
    if (count >= 50) return "media-limit";
    await tx.editorialMedia.create({ data: { articleId, ...parsed } });
    await tx.editorialEvent.create({ data: { articleId, actorId: user.id, action: "MEDIA_ADD", fromStatus: article.status, toStatus: article.status } });
    return "media-added";
  });
  if (result === "forbidden") notFound();
  revalidatePath(`/studio/articles/${articleId}`);
  redirect(`/studio/articles/${articleId}?notice=${result}`);
}

export async function saveEditorialProfile(form: FormData) {
  const user = await requireContributor();
  const parsed = parseEditorialProfile(form);
  if (!parsed.success) redirect("/studio/profile?notice=invalid");
  await db.user.update({ where: { id: user.id }, data: parsed.data });
  revalidatePath("/studio/profile");
  revalidatePath(`/authors/${user.handle}`);
  revalidatePath("/reviews");
  redirect("/studio/profile?notice=saved");
}

/** The critic's answers to the film's genre questions. Same edit rules as the article text. */
export async function saveEditorialAspects(articleId: string, form: FormData) {
  const user = await requireContributor();
  const result = await db.$transaction(async (tx) => {
    const article = await tx.editorialArticle.findUnique({
      where: { id: articleId }, select: { authorId: true, status: true, work: { select: { genres: true, mediaType: true } } },
    });
    if (!article || article.authorId !== user.id || !canEditDraft(article.status)) return "forbidden";
    if (!article.work || article.work.mediaType !== "FILM") return "invalid-aspects";
    const parsed = parseCriticAnswersForm(form, article.work.genres);
    if (!parsed) return "invalid-aspects";
    await tx.editorialAspectAnswer.deleteMany({ where: { articleId } });
    if (parsed.answers.length) {
      await tx.editorialAspectAnswer.createMany({ data: parsed.answers.map((a) => ({ articleId, ...a })) });
    }
    await tx.editorialArticle.update({ where: { id: articleId }, data: { lens: parsed.lens } });
    await tx.editorialEvent.create({ data: { articleId, actorId: user.id, action: "ASPECTS_EDIT", fromStatus: article.status, toStatus: article.status } });
    return "aspects-saved";
  });
  if (result === "forbidden") notFound();
  revalidatePath(`/studio/articles/${articleId}`);
  redirect(`/studio/articles/${articleId}?notice=${result}`);
}
