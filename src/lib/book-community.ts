/** Pure book community policy. Redirect paths are fixed; never accept a URL from a form. */
export type BookReviewOrigin = "BOOK" | "MEMBER" | "COMMUNITY";

export function bookFeedbackDestination(origin: BookReviewOrigin, slug: string, handle: string, notice: string) {
  const path = origin === "BOOK" ? `/books/${encodeURIComponent(slug)}`
    : origin === "MEMBER" ? `/members/${encodeURIComponent(handle)}` : "/books/community";
  return `${path}?notice=${encodeURIComponent(notice)}`;
}

/** All public book review views use this shared moderation predicate. */
export function bookReviewIsPublic(status: "VISIBLE" | "HIDDEN") {
  return status === "VISIBLE";
}
