import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { communityScore } from "@/lib/movie-score";
import { BookCover } from "@/app/books/book-cover";
import { normalizeIsbn } from "@/lib/book-input";

const PAGE_SIZE = 24;
export const dynamic = "force-dynamic";

export default async function Books({ searchParams }: { searchParams: Promise<{ q?: string; genre?: string; sort?: string; page?: string }> }) {
  const query = await searchParams;
  const q = typeof query.q === "string" ? query.q.trim().slice(0, 80) : "";
  const isbn = normalizeIsbn(q);
  const genre = typeof query.genre === "string" ? query.genre.trim().slice(0, 40) : "";
  const sort = query.sort === "year" || query.sort === "recent" ? query.sort : "title";
  const parsedPage = Number(query.page);
  const requestedPage = Number.isSafeInteger(parsedPage) && parsedPage > 0 ? Math.min(parsedPage, 10000) : 1;
  const where: Prisma.BookWhereInput = {
    ...(q ? { OR: [
      { title: { contains: q, mode: "insensitive" } },
      { authorSearchText: { contains: q, mode: "insensitive" } },
      { summary: { contains: q, mode: "insensitive" } },
      ...(isbn ? [{ editions: { some: { isbn13: isbn } } }] : []),
    ] } : {}),
    ...(genre ? { genres: { has: genre } } : {}),
  };
  const count = await db.book.count({ where });
  const lastPage = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const page = Math.min(requestedPage, lastPage);
  const books = await db.book.findMany({
    where,
    orderBy: sort === "year" ? [{ firstPublishedYear: "desc" }, { title: "asc" }] : sort === "recent" ? [{ createdAt: "desc" }] : [{ title: "asc" }],
    skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE,
    include: { ratings: { select: { userId: true, score: true } }, reviews: { select: { userId: true, status: true } } },
  });
  const href = (next: number) => `/books?${new URLSearchParams({ ...(q && { q }), ...(genre && { genre }), ...(sort !== "title" && { sort: sort ?? "title" }), page: String(next) }).toString()}`;
  return <div className="container">
    <div className="eyebrow">FRAMEWISE books</div>
    <h1>Discover your next read.</h1>
    <p className="muted">Explore books, rate what you have read, write thoughtful reviews, and organize your reading shelf. Books are reviewed as works, not duplicated for each ISBN edition.</p>
    <p><Link href="/books/community">Explore latest reader reviews →</Link> · <Link href="/books/for-you">Books for you →</Link> · <Link href="/discover/stories">Search books and films →</Link></p>
    <form method="get" className="filters filtersAdvanced">
      <label>Book, author, or ISBN<input className="search" type="search" name="q" defaultValue={q} placeholder="Search titles or authors" /></label>
      <label>Genre<input name="genre" defaultValue={genre} placeholder="e.g. Fiction" maxLength={40} /></label>
      <label>Sort by<select name="sort" defaultValue={sort}><option value="title">Title A–Z</option><option value="year">First published (newest)</option><option value="recent">Recently added</option></select></label>
      <button type="submit">Search books</button><Link href="/books" className="muted">Clear filters</Link>
    </form>
    <p className="muted">{count} {count === 1 ? "book" : "books"} in FRAMEWISE · Page {page}/{lastPage}</p>
    <div className="grid">
      {books.map((book) => {
        const score = communityScore(book.ratings, book.reviews);
        return <article className="card" key={book.id}>
          <div className="cardBody">
            <BookCover coverId={book.coverId} title={book.title} small />
            <div className="eyebrow">{book.genres.join(" · ") || "Book"}</div>
            <h2><Link href={`/books/${book.slug}`}>{book.title}</Link></h2>
            <p className="muted">By {book.authorNames.join(", ")}{book.firstPublishedYear ? ` · ${book.firstPublishedYear}` : ""}</p>
            <p>{book.summary.slice(0, 200)}{book.summary.length > 200 ? "…" : ""}</p>
            <p className="muted">{score.mean === null ? "Not yet rated" : `${score.mean.toFixed(1)}/10 · ${score.count} community ratings`}</p>
            <Link href={`/books/${book.slug}`}>Read reviews →</Link>
          </div>
        </article>;
      })}
    </div>
    {books.length === 0 && <p className="empty">No books found. Try a different title, author or genre.</p>}
    {count > PAGE_SIZE && <nav className="pagination" aria-label="Book catalogue pages">{page > 1 && <Link href={href(page - 1)}>← Previous</Link>}<span>Page {page} of {lastPage}</span>{page < lastPage && <Link href={href(page + 1)}>Next →</Link>}</nav>}
  </div>;
}
