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

async function bookOr404(bookId: string) {
  const book = await db.book.findUnique({ where: { id: bookId }, select: { id: true, slug: true } });
  if (!book) notFound();
  return book;
}

export async function createBook(form: FormData) {
  const user = await requireUser();
  if (user.role !== "ADMIN") notFound();
  await enforceUserWriteLimit(user.id);
  const parsed = parseBookInput(form);
  if (!parsed) redirect("/admin/books?notice=invalid");
  const { isbn13, ...data } = parsed;
  const workKey = bookWorkKey(data.title, data.authorNames);
  const existing = await db.book.findUnique({ where: { workKey }, select: { id: true, slug: true } });
  if (existing) {
    const linked = isbn13 ? await db.bookEdition.findUnique({ where: { isbn13 }, select: { bookId: true } }) : null;
    if (linked && linked.bookId !== existing.id) redirect("/admin/books?notice=duplicate");
    if (isbn13 && !linked) {
      try {
        await db.bookEdition.create({ data: { bookId: existing.id, isbn13 } });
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
      data: { ...data, workKey, slug: `${slugBase}-${randomUUID().slice(0, 8)}`, ...(isbn13 ? { editions: { create: { isbn13 } } } : {}) },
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
  redirect(`/books/${book.slug}?notice=review-saved`);
}

const STATES: ReadingState[] = ["WANT_TO_READ", "READING", "READ"];
export async function setBookshelf(bookId: string, desired: ReadingState | "REMOVE", source: "BOOK" | "SHELF") {
  const user = await requireUser();
  await enforceUserWriteLimit(user.id);
  if (source !== "BOOK" && source !== "SHELF") throw new Error("Invalid destination");
  if (desired !== "REMOVE" && !STATES.includes(desired)) throw new Error("Invalid reading state");
  const book = await bookOr404(bookId);
  if (desired === "REMOVE") {
    await db.bookshelfEntry.deleteMany({ where: { userId: user.id, bookId } });
  } else {
    await db.bookshelfEntry.upsert({
      where: { userId_bookId: { userId: user.id, bookId } },
      create: { userId: user.id, bookId, state: desired }, update: { state: desired },
    });
  }
  revalidatePath("/bookshelf");
  revalidatePath(`/books/${book.slug}`);
  redirect(source === "SHELF" ? "/bookshelf?notice=updated" : `/books/${book.slug}?notice=shelf-updated`);
}

export async function moderateBookReview(reviewId: string, form: FormData) {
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
      select: { book: { select: { slug: true } } },
    });
    await tx.bookModerationAction.create({ data: { reviewId, moderatorId: user.id, action, reason: reason.trim() } });
    return updated.book.slug;
  });
  revalidatePath(`/books/${bookSlug}`);
  revalidatePath("/books");
  revalidatePath("/admin/books");
  redirect("/admin/books?notice=moderated");
}
