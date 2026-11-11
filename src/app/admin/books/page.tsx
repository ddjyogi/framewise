import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { currentUser, canModerate } from "@/lib/auth";
import { db } from "@/lib/db";
import { createBook, moderateBookReview } from "@/app/books/actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

const notices: Record<string, string> = {
  invalid: "Check the title, authors, summary, publication year and ISBN-13 checksum.",
  duplicate: "That ISBN is already attached to a book in the catalogue.",
  moderated: "Book review moderation decision recorded.",
};

export default async function BookAdmin({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const user = await currentUser();
  if (!user || !canModerate(user.role)) notFound();
  const { notice } = await searchParams;
  const reviews = await db.bookReview.findMany({
    include: { user: { select: { handle: true } }, book: { select: { title: true, slug: true } } },
    orderBy: { createdAt: "desc" }, take: 100,
  });
  return <div className="container">
    <div className="eyebrow">Books administration</div>
    <h1>Book catalogue and review moderation</h1>
    {notice && notices[notice] && <p className="notice" role="status">{notices[notice]}</p>}
    {user.role === "ADMIN" && <section className="panel">
      <h2>Add a book</h2>
      <p className="muted">Create one catalogue entry per work. Optional ISBN-13 identifies an edition. The same title and authors reuse an existing book and link new ISBNs. Duplicate ISBNs are rejected. Use metadata you have permission to publish.</p>
      <form action={createBook} className="form">
        <label>Title<input name="title" minLength={2} maxLength={200} required /></label>
        <label>Authors (comma-separated)<input name="authors" minLength={2} maxLength={300} required /></label>
        <label>Summary (20–5,000 characters)<textarea name="summary" minLength={20} maxLength={5000} required /></label>
        <label>Genres (comma-separated)<input name="genres" maxLength={200} placeholder="Fiction, History" /></label>
        <label>First published year (optional)<input name="firstPublishedYear" type="number" min={1450} max={2100} /></label>
        <label>ISBN-13 (optional)<input name="isbn13" maxLength={24} placeholder="978…" /></label>
        <button type="submit">Add book to catalogue</button>
      </form>
    </section>}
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
