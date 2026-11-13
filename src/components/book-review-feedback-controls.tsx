import Link from "next/link";
import { setBookReviewHelpful, submitBookReviewReport } from "@/app/books/actions";
import { reportReasons, reportReasonLabels } from "@/lib/review-feedback";
import type { BookReviewOrigin } from "@/lib/book-community";

/** Render only for VISIBLE book reviews; does not reveal voter or reporter identities. */
export function BookReviewFeedbackControls({ reviewId, bookTitle, helpfulCount, isHelpful, alreadyReported, viewerId, authorId, origin }: {
  reviewId: string;
  bookTitle: string;
  helpfulCount: number;
  isHelpful: boolean;
  alreadyReported: boolean;
  viewerId: string | null;
  authorId: string;
  origin: BookReviewOrigin;
}) {
  const eligible = viewerId !== null && viewerId !== authorId;
  return <div className="reviewFeedback" role="group" aria-label="Book review feedback">
    <span className="reviewHelpfulCount">{helpfulCount} {helpfulCount === 1 ? "reader found this helpful" : "readers found this helpful"}</span>
    {eligible ? <>
      <form action={setBookReviewHelpful.bind(null, reviewId, isHelpful ? "REMOVE" : "ADD", origin)}>
        <button className="secondaryButton" type="submit" aria-label={`${isHelpful ? "Remove helpful" : "Mark helpful"} — ${bookTitle}`}>{isHelpful ? "Remove helpful" : "Mark helpful"}</button>
      </form>
      {alreadyReported ? <span className="muted">You reported this book review</span> : <details className="reviewReportDisclosure">
        <summary aria-label={`Report book review — ${bookTitle}`}>Report book review</summary>
        <form className="reviewReportForm" action={submitBookReviewReport.bind(null, reviewId, origin)}>
          <label>Reason
            <select name="reason" required defaultValue="SPAM">
              {reportReasons.map((reason) => <option key={reason} value={reason}>{reportReasonLabels[reason]}</option>)}
            </select>
          </label>
          <label>Details (required for other issues)
            <textarea name="details" maxLength={500} rows={2} placeholder="Optional details for moderators" />
          </label>
          <button type="submit" className="secondaryButton" aria-label={`Submit book report — ${bookTitle}`}>Submit book report</button>
        </form>
      </details>}
    </> : !viewerId ? <Link href="/login" aria-label={`Sign in to mark helpful for ${bookTitle}`}>Sign in to mark helpful</Link> : <span className="muted">Your review</span>}
  </div>;
}
