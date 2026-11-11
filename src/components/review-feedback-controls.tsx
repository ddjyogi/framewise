import Link from "next/link";
import { submitReviewReport, setReviewHelpful } from "@/app/actions";
import { reportReasons, reportReasonLabels } from "@/lib/review-feedback";

/** Rendered only with reviews known to be publicly VISIBLE. No voter identities are exposed. */
export function ReviewFeedbackControls({ reviewId, helpfulCount, isHelpful, viewerId, authorId, origin, alreadyReported }: {
  reviewId: string;
  helpfulCount: number;
  isHelpful: boolean;
  viewerId: string | null;
  authorId: string;
  origin: "MOVIE" | "MEMBER";
  alreadyReported: boolean;
}) {
  const eligible = viewerId !== null && viewerId !== authorId;
  return <div className="reviewFeedback" aria-label="Community review feedback">
    <span className="reviewHelpfulCount">{helpfulCount} {helpfulCount === 1 ? "member found this helpful" : "members found this helpful"}</span>
    {eligible ? <>
      <form action={setReviewHelpful.bind(null, reviewId, isHelpful ? "REMOVE" : "ADD", origin)}>
        <button className="secondaryButton" type="submit">{isHelpful ? "Remove helpful" : "Mark helpful"}</button>
      </form>
      {alreadyReported ? <span className="muted">You reported this review</span> : <details className="reviewReportDisclosure">
        <summary>Report review</summary>
        <form className="reviewReportForm" action={submitReviewReport.bind(null, reviewId, origin)}>
          <label>Reason
            <select name="reason" required defaultValue="SPAM">
              {reportReasons.map((reason) => <option key={reason} value={reason}>{reportReasonLabels[reason]}</option>)}
            </select>
          </label>
          <label>Details (required for other issues)
            <textarea name="details" maxLength={500} rows={2} placeholder="Optional details for moderators" />
          </label>
          <button type="submit" className="secondaryButton">Submit report</button>
        </form>
      </details>}
    </> : !viewerId ? <Link href="/login">Sign in to mark helpful</Link> : <span className="muted">Your review</span>}
  </div>;
}
