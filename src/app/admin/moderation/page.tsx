import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { currentUser, canModerate } from "@/lib/auth";
import { moderateReview, decideReviewReport } from "@/app/actions";
import { reportReasonLabels } from "@/lib/review-feedback";

export const dynamic = "force-dynamic";

export default async function Moderation({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const user = await currentUser();
  if (!user || !canModerate(user.role)) notFound();
  const { notice } = await searchParams;
  const [reviews, reports] = await Promise.all([
    db.review.findMany({ include: { user: { select: { handle: true } }, movie: { select: { title: true } } }, orderBy: { createdAt: "desc" }, take: 100 }),
    db.reviewReport.findMany({ where: { status: "OPEN" }, include: {
      reporter: { select: { handle: true } },
      review: { select: { id: true, status: true, body: true, movie: { select: { slug: true, title: true } }, user: { select: { handle: true } } } },
    }, orderBy: { createdAt: "asc" }, take: 50 }),
  ]);
  return <div className="container">
    <h1>Review moderation</h1>
    {notice === "report-reviewed" && <p className="notice" role="status">Community report reviewed.</p>}
    <section aria-label="Open community reports">
      <h2>Open community reports ({reports.length}{reports.length === 50 ? "+" : ""})</h2>
      <p className="muted">Reports are private. Reviewers cannot see who reported them. Resolve or dismiss each report; hiding a review is a separate, audited moderation action below.</p>
      {reports.length === 0 && <p className="empty">No open community reports.</p>}
      {reports.map((report) => <article key={report.id} className="panel" data-testid={`community-report-${report.id}`}>
        <h3><Link href={`/movies/${report.review.movie.slug}`}>{report.review.movie.title}</Link></h3>
        <p className="muted">Review by @{report.review.user.handle} · {report.review.status} · Reported by @{report.reporter.handle} on {report.createdAt.toLocaleDateString("en-CA")}</p>
        <p><strong>Reason:</strong> {reportReasonLabels[report.reason]}{report.details ? ` — ${report.details}` : ""}</p>
        <details><summary>Review text</summary><p className="memberReviewBody">{report.review.body}</p></details>
        <form className="form" action={decideReviewReport.bind(null, report.id, "RESOLVE")}>
          <label>Moderator note (optional)<textarea name="moderatorNote" maxLength={500} rows={2}/></label>
          <button type="submit" aria-label={`Resolve report — ${report.review.movie.title} by ${report.review.user.handle}`}>Resolve report</button>
        </form>
        <form action={decideReviewReport.bind(null, report.id, "DISMISS")}><input name="moderatorNote" type="hidden" value=""/><button type="submit" className="secondaryButton" aria-label={`Dismiss report — ${report.review.movie.title} by ${report.review.user.handle}`}>Dismiss report</button></form>
      </article>)}
    </section>
    <section aria-label="Recent reviews" style={{ marginTop: 48 }}>
      <h2>Recent reviews</h2>
      <p className="muted">Most recent 100 reviews · Hide/restore actions are audited.</p>
      {reviews.map((review) => <article className="panel" key={review.id}>
        <strong>{review.movie.title}</strong> · @{review.user.handle} · {review.status}
        <p>{review.body}</p>
        <form className="form" action={moderateReview.bind(null, review.id)}>
          <label>Reason for moderation action<input name="reason" minLength={5} maxLength={500} required placeholder="Reason for moderation action"/></label>
          <label>Moderation action<select name="action" defaultValue={review.status === "VISIBLE" ? "HIDE" : "RESTORE"}>
            <option value="HIDE">Hide</option><option value="RESTORE">Restore</option>
          </select></label>
          <button aria-label={`Apply moderation action — ${review.movie.title} by ${review.user.handle}`}>Apply moderation action</button>
        </form>
      </article>)}
    </section>
  </div>;
}
