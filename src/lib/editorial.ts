import { EditorialStatus, EditorialType } from "@prisma/client";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { safeEditorialImageUrl } from "./editorial-media";

export function canWriteEditorial(role: string) {
  return role === "CONTRIBUTOR" || role === "EDITOR" || role === "ADMIN";
}
export function canEditEditorial(role: string) {
  return role === "EDITOR" || role === "ADMIN";
}
export function canEditDraft(status: EditorialStatus) {
  return status === "DRAFT" || status === "CHANGES_REQUESTED";
}
export type EditorialAction = "SUBMIT" | "REQUEST_CHANGES" | "APPROVE" | "PUBLISH" | "ARCHIVE" | "RESCHEDULE";

export function nextEditorialStatus(status: EditorialStatus, action: EditorialAction): EditorialStatus | null {
  if ((status === "DRAFT" || status === "CHANGES_REQUESTED") && action === "SUBMIT") return "IN_REVIEW";
  if (status === "IN_REVIEW" && action === "REQUEST_CHANGES") return "CHANGES_REQUESTED";
  if (status === "IN_REVIEW" && action === "APPROVE") return "APPROVED";
  if (status === "APPROVED" && action === "PUBLISH") return "PUBLISHED";
  if (status === "PUBLISHED" && action === "ARCHIVE") return "ARCHIVED";
  if (status === "PUBLISHED" && action === "RESCHEDULE") return "PUBLISHED";
  return null;
}

const articleContent = z.object({
  title: z.string().trim().min(8).max(150),
  excerpt: z.string().trim().min(20).max(350),
  body: z.string().trim().min(80).max(30_000),
  type: z.enum(EditorialType),
  // The film (any Work later) the article is about; the form field is still named movieId.
  workId: z.string().trim().max(100).nullable(),
  score: z.number().int().min(1).max(10).nullable(),
  containsSpoilers: z.boolean(),
  seoTitle: z.string().trim().max(70).nullable(),
  seoDescription: z.string().trim().min(30).max(160).nullable(),
  coverUrl: z.string().trim().max(2048).nullable(),
  coverAlt: z.string().trim().max(160).nullable(),
  coverCredit: z.string().trim().max(150).nullable(),
}).superRefine((value, ctx) => {
  if (value.type === "REVIEW" && (!value.workId || value.score === null)) {
    ctx.addIssue({ code: "custom", message: "A film review must name a movie and include a score." });
  }
  if (value.type === "FEATURE" && value.score !== null) {
    ctx.addIssue({ code: "custom", message: "Features do not receive editorial scores." });
  }
  if (value.coverUrl && (!safeEditorialImageUrl(value.coverUrl) || !value.coverAlt || value.coverAlt.length < 5)) {
    ctx.addIssue({ code: "custom", message: "Covers require an approved HTTPS image URL and descriptive alternative text." });
  }
});

export function parseArticleForm(form: FormData) {
  const optional = (key: string) => typeof form.get(key) === "string" && String(form.get(key)).trim() ? String(form.get(key)).trim() : null;
  const rawScore = form.get("score");
  return articleContent.safeParse({
    title: form.get("title"), excerpt: form.get("excerpt"), body: form.get("body"),
    type: form.get("type"),
    workId: typeof form.get("movieId") === "string" && String(form.get("movieId")).trim() ? String(form.get("movieId")) : null,
    score: typeof rawScore === "string" && rawScore.trim() !== "" ? Number(rawScore) : null,
    containsSpoilers: form.get("containsSpoilers") === "on",
    seoTitle: optional("seoTitle"), seoDescription: optional("seoDescription"),
    coverUrl: optional("coverUrl"), coverAlt: optional("coverUrl") ? optional("coverAlt") : null,
    coverCredit: optional("coverUrl") ? optional("coverCredit") : null,
  });
}

export function safeSlug(title: string) {
  const base = title.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60).replace(/-$/g, "");
  return base || "editorial";
}

export function publishedEditorialWhere(now = new Date()): Prisma.EditorialArticleWhereInput {
  return { status: "PUBLISHED", publishAt: { lte: now } };
}

export function editorialScore(scores: readonly (number | null)[]) {
  const valid = scores.filter((score): score is number => score !== null && Number.isInteger(score) && score >= 1 && score <= 10);
  return { count: valid.length, mean: valid.length ? valid.reduce((sum, n) => sum + n, 0) / valid.length : null };
}

export function validPublishAt(raw: FormDataEntryValue | null, now = new Date()): Date | undefined {
  if (raw == null || raw === "") return now;
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?Z$/.test(raw)) return undefined;
  const parsed = new Date(raw);
  return Number.isFinite(parsed.valueOf()) && parsed.valueOf() >= now.valueOf() ? parsed : undefined;
}

export function canReschedule(status: EditorialStatus, publishAt: Date | null, now = new Date()): boolean {
  return status === "PUBLISHED" && publishAt !== null && publishAt.getTime() > now.getTime();
}
