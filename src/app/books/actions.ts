"use server";

import { randomUUID } from "node:crypto";
import { Prisma, type ReadingState } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser, canModerate } from "@/lib/auth";
import { enforceUserWriteLimit } from "@/lib/rate-limit";
import { parseBookInput, bookWorkKey } from "@/lib/book-input";
import { parseScore, reviewSchema } from "@/lib/validation";
import { canInteractWithReview, parseReviewReport } from "@/lib/review-feedback";
import { bookFeedbackDestination, type BookReviewOrigin } from "@/lib/book-community";
import { requireBooks } from "@/lib/features-server";

async function bookOr404(bookId: string) {
  const book = await db.book.findUnique({ where: { id: bookId }, select: { id: true, slug: true } });
  if (!book) notFound();
  return book;
}

export async function createBook(form: FormData) {
  requireBooks();
  const user = await requireUser();
  if (user.role !== "ADMIN") notFound();
  await enforceUserWriteLimit(user.id);
  const parsed = parseBookInput(form);
  if (!parsed) redirect("/admin/books?notice=invalid");
  const { isbn13, edition, coverId, ...data } = parsed;
  const workKey = bookWorkKey(data.title, data.authorNames);
  const existing = await db.book.findUnique({ where: { workKey }, select: { id: true, slug: true } });
  if (existing) {
    const linked = isbn13 ? await db.bookEdition.findUnique({ where: { isbn13 }, select: { bookId: true } }) : null;
    if (linked && linked.bookId !== existing.id) redirect("/admin/books?notice=duplicate");
    if (isbn13 && !linked) {
      try {
        await db.bookEdition.create({ data: { bookId: existing.id, isbn13, ...edition } });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") redirect("/admin/books?notice=duplicate");
        throw error;
      }
    }
    revalidatePath(`/books/${existing.slug}`);
    redirect(`/books/${existing.slug}?notice=${isbn13 && !linked ? "edition-added" : "already-listed"}`);
  }
  const slugBase = data.title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 65) || "book";
  try {
    const book = await db.book.create({
      data: { ...data, workKey, coverId, slug: `${slugBase}-${randomUUID().slice(0, 8)}`, ...(isbn13 ? { editions: { create: { isbn13, ...edition } } } : {}) },
      select: { slug: true },
    });
    revalidatePath("/books");
    redirect(`/books/${book.slug}?notice=added`);
  } catch (error) {
    // A recorded edition may not be associated with multiple works.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") redirect("/admin/books?notice=duplicate");
    throw error;
  }
}

export async function rateBook(bookId: string, form: FormData) {
  requireBooks();
  const user = await requireUser();
  await enforceUserWriteLimit(user.id);
  const book = await bookOr404(bookId);
  let score: number;
  try { score = parseScore(form.get("score")); }
  catch { redirect(`/books/${book.slug}?notice=invalid-rating`); }
  await db.bookRating.upsert({
    where: { userId_bookId: { userId: user.id, bookId } },
    create: { userId: user.id, bookId, score }, update: { score },
  });
  revalidatePath(`/books/${book.slug}`);
  revalidatePath("/books");
  redirect(`/books/${book.slug}?notice=rating-saved`);
}

export async function saveBookReview(bookId: string, form: FormData) {
  requireBooks();
  const user = await requireUser();
  await enforceUserWriteLimit(user.id);
  const book = await bookOr404(bookId);
  const parsed = reviewSchema.safeParse({ body: form.get("body"), containsSpoilers: form.get("spoilers") === "on" });
  if (!parsed.success) redirect(`/books/${book.slug}?notice=invalid-review`);
  // Do not update status: editing a moderator-hidden review cannot make it public.
  await db.bookReview.upsert({
    where: { userId_bookId: { userId: user.id, bookId } },
    create: { userId: user.id, bookId, ...parsed.data },
    update: { ...parsed.data },
  });
  revalidatePath(`/books/${book.slug}`);
  revalidatePath("/books");
  revalidatePath("/admin/books");
  revalidatePath("/books/community");
  revalidatePath(`/members/${user.handle}`);
  redirect(`/books/${book.slug}?notice=review-saved`);
}

const STATES: ReadingState[] = ["WANT_TO_READ", "READING", "READ"];
export async function setBookshelf(bookId: string, desired: ReadingState | "REMOVE", source: "BOOK" | "SHELF") {
  requireBooks();
  const user = await requireUser();
  await enforceUserWriteLimit(user.id);
  if (source !== "BOOK" && source !== "SHELF") throw new Error("Invalid destination");
  if (desired !== "REMOVE" && !STATES.includes(desired)) throw new Error("Invalid reading state");
  const book = await bookOr404(bookId);
  if (desired === "REMOVE") {
    await db.bookshelfEntry.deleteMany({ where: { userId: user.id, bookId } });
  } else if (desired === "READ") {
    // A completion is recorded only for an observed transition to READ, not
    // inferred from M5.3-era shelf records (which have no completion dates).
    // One event per book per UTC year, retained even if the shelf later changes.
    const completedAt = new Date();
    await db.$transaction(async (tx) => {
      const previous = await tx.bookshelfEntry.findUnique({
        where: { userId_bookId: { userId: user.id, bookId } }, select: { state: true },
      });
      await tx.bookshelfEntry.upsert({
        where: { userId_bookId: { userId: user.id, bookId } },
        create: { userId: user.id, bookId, state: desired }, update: { state: desired },
      });
      if (previous?.state !== "READ") {
        await tx.bookReadingCompletion.createMany({
          data: [{ userId: user.id, bookId, year: completedAt.getUTCFullYear(), completedAt }],
          skipDuplicates: true,
        });
      }
    });
  } else {
    await db.bookshelfEntry.upsert({
      where: { userId_bookId: { userId: user.id, bookId } },
      create: { userId: user.id, bookId, state: desired }, update: { state: desired },
    });
  }
  revalidatePath("/bookshelf");
  revalidatePath("/me/reading");
  revalidatePath("/books/for-you");
  revalidatePath(`/books/${book.slug}`);
  redirect(source === "SHELF" ? "/bookshelf?notice=updated" : `/books/${book.slug}?notice=shelf-updated`);
}

export async function moderateBookReview(reviewId: string, form: FormData) {
  requireBooks();
  const user = await requireUser();
  if (!canModerate(user.role)) notFound();
  await enforceUserWriteLimit(user.id);
  const action = form.get("action");
  const reason = form.get("reason");
  if (action !== "HIDE" && action !== "RESTORE") throw new Error("Invalid moderation action");
  if (typeof reason !== "string" || reason.trim().length < 5 || reason.trim().length > 500) throw new Error("Invalid moderation reason");
  const bookSlug = await db.$transaction(async (tx) => {
    const updated = await tx.bookReview.update({
      where: { id: reviewId }, data: { status: action === "HIDE" ? "HIDDEN" : "VISIBLE" },
      select: { book: { select: { slug: true } }, user: { select: { handle: true } } },
    });
    await tx.bookModerationAction.create({ data: { reviewId, moderatorId: user.id, action, reason: reason.trim() } });
    return { slug: updated.book.slug, handle: updated.user.handle };
  });
  revalidatePath(`/books/${bookSlug.slug}`);
  revalidatePath(`/members/${bookSlug.handle}`);
  revalidatePath("/books/community");
  revalidatePath("/books");
  revalidatePath("/admin/books");
  redirect("/admin/books?notice=moderated");
}

// M5.2: Book-review feedback uses a separate table from film feedback.
// Only visible reviews by other members can be voted on or reported.
export async function setBookReviewHelpful(reviewId: string, desired: "ADD" | "REMOVE", origin: BookReviewOrigin) {
  requireBooks();
  const user = await requireUser();
  await enforceUserWriteLimit(user.id);
  if ((desired !== "ADD" && desired !== "REMOVE") || !["BOOK", "MEMBER", "COMMUNITY"].includes(origin)) throw new Error("Invalid feedback operation");
  const review = await db.bookReview.findUnique({ where: { id: reviewId }, select: {
    id: true, userId: true, status: true, book: { select: { slug: true } }, user: { select: { handle: true } },
  } });
  if (!review) notFound();
  if (!canInteractWithReview(user.id, review.userId, review.status)) throw new Error("Book review feedback is not allowed");
  if (desired === "ADD") {
    await db.bookReviewHelpfulVote.createMany({ data: [{ reviewId, userId: user.id }], skipDuplicates: true });
  } else {
    await db.bookReviewHelpfulVote.deleteMany({ where: { reviewId, userId: user.id } });
  }
  revalidatePath(`/books/${review.book.slug}`);
  revalidatePath(`/members/${review.user.handle}`);
  revalidatePath("/books/community");
  redirect(bookFeedbackDestination(origin, review.book.slug, review.user.handle, desired === "ADD" ? "helpful-added" : "helpful-removed"));
}

export async function submitBookReviewReport(reviewId: string, origin: BookReviewOrigin, form: FormData) {
  requireBooks();
  const user = await requireUser();
  await enforceUserWriteLimit(user.id);
  if (!["BOOK", "MEMBER", "COMMUNITY"].includes(origin)) throw new Error("Invalid report origin");
  const review = await db.bookReview.findUnique({ where: { id: reviewId }, select: {
    id: true, userId: true, status: true, book: { select: { slug: true } }, user: { select: { handle: true } },
  } });
  if (!review) notFound();
  if (!canInteractWithReview(user.id, review.userId, review.status)) throw new Error("Book review reporting is not allowed");
  const parsed = parseReviewReport(form.get("reason"), form.get("details"));
  if (!parsed.valid) redirect(bookFeedbackDestination(origin, review.book.slug, review.user.handle, "invalid-report"));
  await db.bookReviewReport.createMany({ data: [{ reviewId, reporterId: user.id, reason: parsed.reason, details: parsed.details }], skipDuplicates: true });
  revalidatePath("/admin/books");
  revalidatePath(`/books/${review.book.slug}`);
  revalidatePath(`/members/${review.user.handle}`);
  revalidatePath("/books/community");
  redirect(bookFeedbackDestination(origin, review.book.slug, review.user.handle, "report-sent"));
}

export async function decideBookReviewReport(reportId: string, decision: "RESOLVE" | "DISMISS", form: FormData) {
  requireBooks();
  const user = await requireUser();
  if (!canModerate(user.role)) notFound();
  await enforceUserWriteLimit(user.id);
  if (decision !== "RESOLVE" && decision !== "DISMISS") throw new Error("Invalid report decision");
  const note = form.get("moderatorNote");
  if (typeof note !== "string" || note.trim().length > 500) throw new Error("Invalid moderator note");
  await db.bookReviewReport.updateMany({ where: { id: reportId, status: "OPEN" }, data: {
    status: decision === "RESOLVE" ? "RESOLVED" : "DISMISSED", reviewedAt: new Date(),
    reviewedById: user.id, moderatorNote: note.trim() || null,
  } });
  revalidatePath("/admin/books");
  redirect("/admin/books?notice=report-reviewed");
}
