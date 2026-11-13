import Link from "next/link";
import type { Metadata } from "next";
import type { ReadingState } from "@prisma/client";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { setBookshelf } from "@/app/books/actions";
import { BookCover } from "@/app/books/book-cover";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };
const names: Record<ReadingState, string> = { WANT_TO_READ: "Want to read", READING: "Reading", READ: "Read" };

export default async function Bookshelf({ searchParams }: { searchParams: Promise<{ notice?: string; state?: string }> }) {
  const user = await currentUser();
  if (!user) return <div className="container"><h1>My bookshelf</h1><p><Link href="/login">Sign in</Link> to track books.</p></div>;
  const query = await searchParams;
  const states = ["WANT_TO_READ", "READING", "READ"] as const;
  const state = states.find((s) => s === query.state) ?? "ALL";
  const entries = await db.bookshelfEntry.findMany({
    where: { userId: user.id, ...(state !== "ALL" ? { state } : {}) },
    include: { book: { select: { slug: true, title: true, authorNames: true, coverId: true } } },
    orderBy: { updatedAt: "desc" }, take: 200,
  });
  return <div className="container memberPage">
    <div className="eyebrow">Your reading collection</div><h1>My bookshelf</h1>
    <p className="muted">Books you want to read, are reading, or have finished. Only you can see your shelf.</p>
    <p><Link href="/me/reading">My reading insights →</Link> · <Link href="/books/for-you">Find books for me →</Link> · <Link href="/me/reading/preferences">Recommendation settings →</Link></p>
    {query.notice === "updated" && <p className="notice" role="status">Your reading shelf has been updated.</p>}
    <nav className="memberTabs" aria-label="Bookshelf categories">
      <Link href="/bookshelf" aria-current={state === "ALL" ? "page" : undefined}>All</Link>
      {states.map((key) => <Link key={key} href={`/bookshelf?state=${key}`} aria-current={state === key ? "page" : undefined}>{names[key]}</Link>)}
    </nav>
    <p className="muted">Showing {entries.length} {entries.length === 1 ? "book" : "books"}{entries.length === 200 ? " (first 200)" : ""}.</p>
    <div className="memberWatchlistGrid">
      {entries.map((entry) => <article className="card memberWatchlistCard" key={entry.bookId}>
        <div className="cardBody">
          <BookCover coverId={entry.book.coverId} title={entry.book.title} small />
          <h2><Link href={`/books/${entry.book.slug}`}>{entry.book.title}</Link></h2>
          <p className="muted">By {entry.book.authorNames.join(", ")}</p>
          <span className="memberStateLabel">{names[entry.state]}</span>
          <form className="form" action={setBookshelf.bind(null, entry.bookId, "WANT_TO_READ", "SHELF")}><button className="secondaryButton" aria-label={`Mark ${entry.book.title} Want to read`}>Want to read</button></form>
          <form className="form" action={setBookshelf.bind(null, entry.bookId, "READING", "SHELF")}><button className="secondaryButton" aria-label={`Mark ${entry.book.title} Reading`}>Reading</button></form>
          <form className="form" action={setBookshelf.bind(null, entry.bookId, "READ", "SHELF")}><button className="secondaryButton" aria-label={`Mark ${entry.book.title} Read`}>Read</button></form>
          <form className="form" action={setBookshelf.bind(null, entry.bookId, "REMOVE", "SHELF")}><button className="secondaryButton" aria-label={`Remove ${entry.book.title} from bookshelf`}>Remove from shelf</button></form>
        </div>
      </article>)}
    </div>
    {entries.length === 0 && <p className="empty">No books on this shelf. <Link href="/books">Browse books</Link> to start reading.</p>}
  </div>;
}
