import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { currentUser, canModerate } from "@/lib/auth";
import { db } from "@/lib/db";
import { createBook, moderateBookReview, decideBookReviewReport } from "@/app/books/actions";
import { reportReasonLabels } from "@/lib/review-feedback";
import { normalizeIsbn } from "@/lib/book-input";
import { lookupBookByIsbn } from "@/lib/book-metadata";
import { BookCover } from "@/app/books/book-cover";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

const notices: Record<string, string> = {
  invalid: "Check the title, authors, summary, publication details and ISBN checksum.",
  duplicate: "That ISBN is already attached to a different book in the catalogue.",
  moderated: "Book review moderation decision recorded.",
  "report-reviewed": "Book review report decision recorded.",
};

export default async function BookAdmin({ searchParams }: { searchParams: Promise<{ notice?: string; isbn?: string }> }) {
  const user = await currentUser();
  if (!user || !canModerate(user.role)) notFound();
  const { notice, isbn } = await searchParams;
  const lookupInput = user.role === "ADMIN" && typeof isbn === "string" ? isbn.trim().slice(0, 40) : "";
  const normalized = lookupInput ? normalizeIsbn(lookupInput) : null;
  // Check our own DB before making a request to a third party.
  const existingEdition = normalized ? await db.bookEdition.findUnique({
    where: { isbn13: normalized }, include: { book: { select: { slug: true, title: true } } },
  }) : null;
  const lookup = lookupInput && !existingEdition
    ? await lookupBookByIsbn(lookupInput)
    : null;
  const suggestion = lookup?.status === "found" ? lookup.metadata : null;
  const reports = await db.bookReviewReport.findMany({ where: { status: "OPEN" }, include: {
    reporter: { select: { handle: true } },
    review: { select: { id: true, status: true, body: true, user: { select: { handle: true } }, book: { select: { slug: true, title: true } } } },
  }, orderBy: { createdAt: "asc" }, take: 50 });
  const reviews = await db.bookReview.findMany({
    include: { user: { select: { handle: true } }, book: { select: { title: true, slug: true } } },
    orderBy: { createdAt: "desc" }, take: 100,
  });
  return <div className="container">
    <div className="eyebrow">Books administration</div>
    <h1>Book catalogue and review moderation</h1>
    {notice && notices[notice] && <p className="notice" role="status">{notices[notice]}</p>}
    {user.role === "ADMIN" && <>
      <section className="panel">
        <h2>Look up an ISBN</h2>
        <p className="muted">Fetch a book suggestion from Open Library. Review the work and edition details before adding. This lookup is optional; manual entry remains available.</p>
        <form className="form" method="get" action="/admin/books">
          <label>ISBN for metadata lookup<input name="isbn" type="text" placeholder="ISBN-10 or ISBN-13" maxLength={24} defaultValue={lookupInput} /></label>
          <button type="submit" className="secondaryButton">Look up book metadata</button>
        </form>
        {lookupInput && !normalized && <p className="notice" role="status">Enter a valid ISBN-10 or ISBN-13 checksum to search.</p>}
        {existingEdition && <p className="notice" role="status">This ISBN is already linked to <Link href={`/books/${existingEdition.book.slug}`}>{existingEdition.book.title}</Link>. No new entry is needed.</p>}
        {lookup?.status === "not-found" && <p className="notice" role="status">No exact ISBN match in Open Library. You can enter the book manually below.</p>}
        {lookup?.status === "unavailable" && <p className="notice" role="status">The book metadata service is temporarily unavailable. Manual entry is still possible.</p>}
        {suggestion && <div className="panel" role="status">
          <strong>Suggested: {suggestion.title}</strong>
          <BookCover coverId={suggestion.coverId} title={suggestion.title} small />
          <p className="muted">By {suggestion.authors.join(", ")} · ISBN-13 {suggestion.isbn13}</p>
          <p>Publisher: {suggestion.publisher || "Not supplied"} · First published: {suggestion.firstPublishedYear ?? "Unknown"} · Edition date: {suggestion.publicationDate || "Not supplied"} · Language: {suggestion.languageCode || "Not supplied"}</p>
          {suggestion.subjectSuggestions.length > 0 && <p className="muted">Subject suggestions (not automatically saved as genres): {suggestion.subjectSuggestions.join(", ")}</p>}
          <p><a href={suggestion.sourceUrl} target="_blank" rel="noopener noreferrer">Review this edition on Open Library</a></p>
          <p className="muted">Verify these suggestions against the edition. You must write or provide an authorized summary before saving.</p>
        </div>}
      </section>
      <section className="panel">
        <h2>Add a book</h2>
        <p className="muted">One catalogue entry per work. ISBN-10 is converted to ISBN-13. Matching titles and authors reuse an existing work; duplicate ISBNs cannot create another edition. Existing book metadata is not overwritten.</p>
        <form action={createBook} className="form">
          <label>Title<input name="title" minLength={2} maxLength={200} defaultValue={suggestion?.title ?? ""} required /></label>
          <label>Authors (comma-separated)<input name="authors" minLength={2} maxLength={300} defaultValue={suggestion?.authors.join(", ") ?? ""} required /></label>
          <label>Summary (20–5,000 characters)<textarea name="summary" minLength={20} maxLength={5000} required /></label>
          <label>Genres (comma-separated)<input name="genres" maxLength={200} placeholder="Fiction, History" /></label>
          <label>First published year (optional)<input name="firstPublishedYear" type="number" min={1450} max={2100} defaultValue={suggestion?.firstPublishedYear ?? ""} /></label>
          <label>ISBN-13 or ISBN-10 (optional)<input name="isbn13" maxLength={24} placeholder="978…" defaultValue={suggestion?.isbn13 ?? (normalized && !existingEdition ? normalized : "")} /></label>
          <h3>Edition information (optional)</h3>
          <p className="muted">Edition details are saved when an ISBN is provided; check publisher, date, and language against the specific edition.</p>
          <label>Publisher<input name="publisher" maxLength={200} defaultValue={suggestion?.publisher ?? ""} /></label>
          <label>Publication year<input name="publicationYear" type="number" min={1450} max={2100} defaultValue={suggestion?.publicationYear ?? ""} /></label>
          <label>Publication date<input name="publicationDate" maxLength={80} defaultValue={suggestion?.publicationDate ?? ""} placeholder="e.g. 15 September 2020" /></label>
          <label>Language code (ISO 639-2)<input name="languageCode" maxLength={3} pattern="[a-z]{3}" placeholder="eng" defaultValue={suggestion?.languageCode ?? ""} /></label>
          <label>Page count<input name="pageCount" type="number" min={1} max={100000} defaultValue={suggestion?.pageCount ?? ""} /></label>
          {suggestion && <><input type="hidden" name="metadataIsbn13" value={suggestion.isbn13} /><input type="hidden" name="coverId" value={suggestion.coverId ?? ""} /></>}
          <button type="submit">Add book to catalogue</button>
        </form>
      </section>
    </>}
    <section id="book-reports" aria-label="Open book review reports">
      <h2>Open book review reports ({reports.length}{reports.length === 50 ? "+" : ""})</h2>
      <p className="muted">Reports are private and do not automatically hide reviews. Resolve or dismiss a report; review visibility is controlled separately below.</p>
      {reports.length === 0 && <p className="empty">No open book review reports.</p>}
      {reports.map((report) => <article className="panel" key={report.id} data-testid={`book-report-${report.id}`}>
        <h3><Link href={`/books/${report.review.book.slug}`}>{report.review.book.title}</Link></h3>
        <p className="muted">Review by @{report.review.user.handle} · {report.review.status} · Reported privately by @{report.reporter.handle}</p>
        <p><strong>Reason:</strong> {reportReasonLabels[report.reason]}{report.details ? ` — ${report.details}` : ""}</p>
        <details><summary>Review text</summary><p className="memberReviewBody">{report.review.body}</p></details>
        <form className="form" action={decideBookReviewReport.bind(null, report.id, "RESOLVE")}>
          <label>Moderator note (optional)<textarea name="moderatorNote" maxLength={500} rows={2} /></label>
          <button type="submit" aria-label={`Resolve book report — ${report.review.book.title}`}>Resolve book report</button>
        </form>
        <form action={decideBookReviewReport.bind(null, report.id, "DISMISS")}>
          <input type="hidden" name="moderatorNote" value="" />
          <button className="secondaryButton" aria-label={`Dismiss book report — ${report.review.book.title}`}>Dismiss book report</button>
        </form>
      </article>)}
    </section>
    <section>
      <h2>Recent book reviews</h2>
      <p className="muted">Last 100 book reviews. Hide and restore actions are recorded and cannot be undone by the reviewer.</p>
      {reviews.length === 0 && <p className="empty">No book reviews yet.</p>}
      {reviews.map((review) => <article className="panel" key={review.id}>
        <h3><Link href={`/books/${review.book.slug}`}>{review.book.title}</Link></h3>
        <p className="muted">@{review.user.handle} · {review.status}</p>
        <p className="memberReviewBody">{review.body}</p>
        <form className="form" action={moderateBookReview.bind(null, review.id)}>
          <label>Reason for moderation action<input name="reason" minLength={5} maxLength={500} required /></label>
          <label>Moderation action<select name="action" defaultValue={review.status === "VISIBLE" ? "HIDE" : "RESTORE"}><option value="HIDE">Hide</option><option value="RESTORE">Restore</option></select></label>
          <button aria-label={`Apply moderation action — ${review.book.title} by ${review.user.handle}`}>Apply moderation action</button>
        </form>
      </article>)}
    </section>
  </div>;
}
