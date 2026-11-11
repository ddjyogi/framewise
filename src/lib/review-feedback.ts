/** Pure policy helpers shared by server actions, UI and unit tests. */
export const reportReasons = ["SPAM", "HARASSMENT", "SPOILERS_NOT_MARKED", "OTHER"] as const;
export type ReportReason = (typeof reportReasons)[number];

export const reportReasonLabels: Record<ReportReason, string> = {
  SPAM: "Spam or promotion",
  HARASSMENT: "Harassment or abuse",
  SPOILERS_NOT_MARKED: "Unmarked spoilers",
  OTHER: "Other issue",
};

export function canInteractWithReview(viewerId: string | null, authorId: string, status: "VISIBLE" | "HIDDEN") {
  return Boolean(viewerId && viewerId !== authorId && status === "VISIBLE");
}

export function parseReportReason(input: unknown): ReportReason | null {
  return typeof input === "string" && reportReasons.some((r) => r === input) ? input as ReportReason : null;
}

export function parseReviewReport(reasonInput: unknown, detailsInput: unknown):
  | { valid: true; reason: ReportReason; details: string | null }
  | { valid: false } {
  const reason = parseReportReason(reasonInput);
  if (!reason || typeof detailsInput !== "string") return { valid: false };
  const details = detailsInput.trim();
  if (details.length > 500 || (reason === "OTHER" && details.length < 10)) return { valid: false };
  return { valid: true, reason, details: details || null };
}

export function reviewFeedbackDestination(origin: "MOVIE" | "MEMBER", slug: string, handle: string, notice: string) {
  const path = origin === "MEMBER" ? `/members/${encodeURIComponent(handle)}` : `/movies/${encodeURIComponent(slug)}`;
  return `${path}?notice=${encodeURIComponent(notice)}`;
}
