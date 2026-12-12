"use server";

import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { clearSession, requireUser, setSession, canModerate, revokeAllSessions } from "@/lib/auth";
import { loginSchema, signupSchema, parseScore, reviewSchema } from "@/lib/validation";
import { consumeRateLimit, clearRateLimit, enforceUserWriteLimit, trustedClientIp } from "@/lib/rate-limit";
import { parseEditorialProfile } from "@/lib/editorial-profile";
import { memberNote } from "@/lib/member-filters";
import { filmWhere } from "@/lib/film";
import { canInteractWithReview, parseReviewReport, reviewFeedbackDestination } from "@/lib/review-feedback";
import { normalizeInviteCode } from "@/lib/invites";
import { InviteRejected, signupMode, takeInviteUse } from "@/lib/invite-data";

export async function signup(form: FormData) {
  // During the closed test an invite code is required; it stays filled in when another field needs fixing.
  const invite = (await signupMode()) === "invite" ? normalizeInviteCode(form.get("invite")) ?? "" : null;
  const back: (error: string) => never = (error) => redirect(`/signup?error=${error}${invite ? `&invite=${encodeURIComponent(invite)}` : ""}`);
  if (!(await consumeRateLimit("signup-global", "global"))) back("throttled");
  const signupIp = await trustedClientIp();
  if (signupIp && !(await consumeRateLimit("signup-client", signupIp))) back("throttled");
  if (invite === "") redirect("/signup?error=invite");
  const parsed = signupSchema.safeParse({ email: form.get("email"), handle: form.get("handle"), password: form.get("password") });
  if (!parsed.success) back("invalid");
  if (!(await consumeRateLimit("signup-account", parsed.data.email))) back("throttled");
  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  let userId: string;
  try {
    const user = await db.$transaction(async (tx) => {
      const inviteId = invite ? await takeInviteUse(tx, invite) : null;
      return tx.user.create({ data: { email: parsed.data.email, handle: parsed.data.handle, passwordHash, inviteId } });
    });
    userId = user.id;
  } catch (error) {
    if (error instanceof InviteRejected) redirect("/signup?error=invite");
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") back("exists");
    throw error;
  }
  await setSession(userId);
  redirect("/movies");
}

export async function login(form: FormData) {
  if (!(await consumeRateLimit("login-global", "global"))) redirect("/login?error=throttled");
  const loginIp = await trustedClientIp();
  if (loginIp && !(await consumeRateLimit("login-client", loginIp))) redirect("/login?error=throttled");
  const parsed = loginSchema.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) redirect("/login?error=invalid");
  if (!(await consumeRateLimit("login-account", parsed.data.email))) redirect("/login?error=throttled");
  const user = await db.user.findUnique({ where: { email: parsed.data.email } });
  if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) redirect("/login?error=invalid");
  await clearRateLimit("login-account", parsed.data.email);
  await setSession(user.id);
  redirect("/movies");
}

export async function logout() {
  await clearSession();
  redirect("/");
}

export async function logoutAllDevices() {
  const user = await requireUser();
  await revokeAllSessions(user.id);
  redirect("/login?notice=all-sessions-ended");
}

async function movieOr404(movieId: string) {
  const movie = await db.work.findFirst({ where: filmWhere({ id: movieId }), select: { id: true, slug: true } });
  if (!movie) notFound();
  return movie;
}

export async function rateMovie(movieId: string, form: FormData) {
  const user = await requireUser();
  await enforceUserWriteLimit(user.id);
  const movie = await movieOr404(movieId);
  let score: number;
  try { score = parseScore(form.get("score")); }
  catch { redirect(`/movies/${movie.slug}?notice=invalid-rating`); }
  await db.rating.upsert({
    where: { userId_workId: { userId: user.id, workId: movieId } },
    create: { userId: user.id, workId: movieId, score },
    update: { score },
  });
  revalidatePath("/movies");
  revalidatePath(`/movies/${movie.slug}`);
  revalidatePath("/me");
  revalidatePath("/me/ratings");
  revalidatePath("/");
  revalidatePath("/discover");
  redirect(`/movies/${movie.slug}?notice=rating-saved`);
}

export async function saveReview(movieId: string, form: FormData) {
  const user = await requireUser();
  await enforceUserWriteLimit(user.id);
  const movie = await movieOr404(movieId);
  const parsed = reviewSchema.safeParse({ body: form.get("body"), containsSpoilers: form.get("spoilers") === "on" });
  if (!parsed.success) redirect(`/movies/${movie.slug}?notice=invalid-review`);
  // Deliberately omit `status` from updates: authors cannot undo a moderator hide.
  await db.review.upsert({
    where: { userId_workId: { userId: user.id, workId: movieId } },
    create: { userId: user.id, workId: movieId, ...parsed.data },
    update: { ...parsed.data },
  });
  revalidatePath("/movies");
  revalidatePath(`/movies/${movie.slug}`);
  revalidatePath("/me");
  revalidatePath("/me/reviews");
  revalidatePath(`/members/${user.handle}`);
  revalidatePath("/");
  revalidatePath("/discover");
  revalidatePath("/admin/moderation");
  redirect(`/movies/${movie.slug}?notice=review-saved`);
}

/** Explicit state is idempotent; it cannot flip twice on duplicate form submissions. */
export async function setWatchlist(movieId: string, desired: "ADD" | "REMOVE", returnTo: "MOVIE" | "WATCHLIST") {
  const user = await requireUser();
  await enforceUserWriteLimit(user.id);
  if (desired !== "ADD" && desired !== "REMOVE") throw new Error("Invalid watchlist operation");
  if (returnTo !== "MOVIE" && returnTo !== "WATCHLIST") throw new Error("Invalid return destination");
  const movie = await movieOr404(movieId);
  if (desired === "ADD") {
    await db.libraryEntry.createMany({ data: [{ userId: user.id, workId: movieId }], skipDuplicates: true });
  } else {
    await db.libraryEntry.deleteMany({ where: { userId: user.id, workId: movieId } });
  }
  revalidatePath("/watchlist");
  revalidatePath(`/movies/${movie.slug}`);
  revalidatePath("/me");
  revalidatePath("/");
  revalidatePath("/discover");
  redirect(returnTo === "WATCHLIST" ? "/watchlist?notice=removed" : `/movies/${movie.slug}?notice=${desired === "ADD" ? "watchlist-added" : "watchlist-removed"}`);
}

export async function moderateReview(reviewId: string, form: FormData) {
  const user = await requireUser();
  if (!canModerate(user.role)) throw new Error("Forbidden");
  await enforceUserWriteLimit(user.id);
  const action = form.get("action");
  if (action !== "HIDE" && action !== "RESTORE") throw new Error("Invalid action");
  const reason = String(form.get("reason") ?? "").trim();
  if (reason.length < 5 || reason.length > 500) throw new Error("Reason must be 5–500 characters");
  const movieSlug = await db.$transaction(async (tx) => {
    const updated = await tx.review.update({
      where: { id: reviewId }, data: { status: action === "HIDE" ? "HIDDEN" : "VISIBLE" },
      select: { work: { select: { slug: true } } },
    });
    await tx.moderationAction.create({ data: { reviewId, moderatorId: user.id, action, reason } });
    return updated.work.slug;
  });
  revalidatePath("/admin/moderation");
  revalidatePath("/movies");
  revalidatePath(`/movies/${movieSlug}`);
  revalidatePath("/me");
  revalidatePath("/me/reviews");
  revalidatePath("/");
  revalidatePath("/discover");
  redirect("/admin/moderation");
}


// M4.0: All members may edit their public presentation; handle and email remain immutable.
// Editorial contributors share these same fields, so their author profiles stay in sync.
export async function saveMemberProfile(form: FormData) {
  const user = await requireUser();
  await enforceUserWriteLimit(user.id);
  const parsed = parseEditorialProfile(form);
  if (!parsed.success) redirect("/me/profile?notice=invalid");
  await db.user.update({ where: { id: user.id }, data: parsed.data });
  revalidatePath("/me");
  revalidatePath("/me/profile");
  revalidatePath(`/members/${user.handle}`);
  revalidatePath(`/authors/${user.handle}`);
  revalidatePath("/studio/profile");
  redirect("/me/profile?notice=saved");
}

/** Films use two library states: WANT ("Want to watch") and DONE ("Watched"). */
export async function setWatchlistState(movieId: string, desired: "WANT" | "DONE") {
  const user = await requireUser();
  await enforceUserWriteLimit(user.id);
  if (desired !== "WANT" && desired !== "DONE") throw new Error("Invalid state");
  // Do not create a save, do not update finishedAt on duplicate submissions.
  const updated = await db.libraryEntry.updateMany({
    where: { userId: user.id, workId: movieId, state: { not: desired } },
    data: { state: desired, finishedAt: desired === "DONE" ? new Date() : null },
  });
  if (updated.count === 0) {
    const exists = await db.libraryEntry.count({ where: { userId: user.id, workId: movieId } });
    if (exists === 0) redirect("/watchlist?notice=missing");
  }
  revalidatePath("/watchlist");
  revalidatePath("/me");
  revalidatePath(`/members/${user.handle}`);
  redirect("/watchlist?notice=updated");
}

export async function saveWatchlistNote(movieId: string, form: FormData) {
  const user = await requireUser();
  await enforceUserWriteLimit(user.id);
  const parsed = memberNote(form.get("note"));
  if (!parsed.valid) redirect("/watchlist?notice=invalid-note");
  // updateMany protects ownership and never creates a save from an arbitrary ID.
  const updated = await db.libraryEntry.updateMany({
    where: { userId: user.id, workId: movieId }, data: { note: parsed.note },
  });
  revalidatePath("/watchlist");
  redirect(`/watchlist?notice=${updated.count ? "note-saved" : "missing"}`);
}

// M4.1 — Helpful votes and reports are independent of movie ratings.
// All return destinations are derived from database records and a fixed origin enum.
export async function setReviewHelpful(reviewId: string, desired: "ADD" | "REMOVE", origin: "MOVIE" | "MEMBER") {
  const user = await requireUser();
  await enforceUserWriteLimit(user.id);
  if ((desired !== "ADD" && desired !== "REMOVE") || (origin !== "MOVIE" && origin !== "MEMBER")) throw new Error("Invalid review feedback operation");
  const review = await db.review.findUnique({
    where: { id: reviewId }, select: { id: true, userId: true, status: true, work: { select: { slug: true } }, user: { select: { handle: true } } },
  });
  if (!review) notFound();
  if (!canInteractWithReview(user.id, review.userId, review.status)) throw new Error("Review feedback is not allowed");
  if (desired === "ADD") {
    await db.reviewHelpfulVote.createMany({ data: [{ reviewId, userId: user.id }], skipDuplicates: true });
  } else {
    await db.reviewHelpfulVote.deleteMany({ where: { reviewId, userId: user.id } });
  }
  revalidatePath(`/movies/${review.work.slug}`);
  revalidatePath(`/members/${review.user.handle}`);
  redirect(reviewFeedbackDestination(origin, review.work.slug, review.user.handle, desired === "ADD" ? "helpful-added" : "helpful-removed"));
}

export async function submitReviewReport(reviewId: string, origin: "MOVIE" | "MEMBER", form: FormData) {
  const user = await requireUser();
  await enforceUserWriteLimit(user.id);
  if (origin !== "MOVIE" && origin !== "MEMBER") throw new Error("Invalid report origin");
  const review = await db.review.findUnique({
    where: { id: reviewId }, select: { id: true, userId: true, status: true, work: { select: { slug: true } }, user: { select: { handle: true } } },
  });
  if (!review) notFound();
  if (!canInteractWithReview(user.id, review.userId, review.status)) throw new Error("Review reporting is not allowed");
  const parsed = parseReviewReport(form.get("reason"), form.get("details"));
  if (!parsed.valid) {
    redirect(reviewFeedbackDestination(origin, review.work.slug, review.user.handle, "invalid-report"));
  }
  // Unique index prevents repeated reports by the same member. The author's identity
  // and reporter details are never exposed in public feedback counts.
  await db.reviewReport.createMany({ data: [{ reviewId, reporterId: user.id, reason: parsed.reason, details: parsed.details }], skipDuplicates: true });
  revalidatePath("/admin/moderation");
  revalidatePath(`/movies/${review.work.slug}`);
  revalidatePath(`/members/${review.user.handle}`);
  redirect(reviewFeedbackDestination(origin, review.work.slug, review.user.handle, "report-sent"));
}

export async function decideReviewReport(reportId: string, decision: "RESOLVE" | "DISMISS", form: FormData) {
  const user = await requireUser();
  if (!canModerate(user.role)) throw new Error("Forbidden");
  await enforceUserWriteLimit(user.id);
  if (decision !== "RESOLVE" && decision !== "DISMISS") throw new Error("Invalid report decision");
  const note = form.get("moderatorNote");
  if (typeof note !== "string" || note.trim().length > 500) throw new Error("Invalid moderator note");
  await db.reviewReport.updateMany({
    where: { id: reportId, status: "OPEN" },
    data: { status: decision === "RESOLVE" ? "RESOLVED" : "DISMISSED", reviewedAt: new Date(), reviewedById: user.id, moderatorNote: note.trim() || null },
  });
  revalidatePath("/admin/moderation");
  redirect("/admin/moderation?notice=report-reviewed");
}
