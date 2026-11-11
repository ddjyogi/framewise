import Image from "next/image";
import Link from "next/link";
import { db } from "@/lib/db";
import { publishedEditorialWhere } from "@/lib/editorial";
import { safeEditorialImageUrl } from "@/lib/editorial-media";
import { authorDirectoryPage } from "@/lib/editorial-discovery";

export const dynamic = "force-dynamic";
export const metadata = { title: "Editorial writers | FRAMEWISE", description: "Meet the writers whose published film criticism and essays appear on FRAMEWISE." };
const PAGE_SIZE = 12;

export default async function EditorialAuthors({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  const requestedPage = authorDirectoryPage((await searchParams).page);
  const visible = publishedEditorialWhere(new Date());
  const where = { authoredArticles: { some: visible } };
  const count = await db.user.count({ where });
  const lastPage = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const page = Math.min(requestedPage, lastPage);
  const authors = await db.user.findMany({
    where,
    select: { id: true, handle: true, displayName: true, bio: true, avatarUrl: true,
      _count: { select: { authoredArticles: { where: visible } } } },
    orderBy: [{ handle: "asc" }],
    skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE,
  });
  return <div className="container">
    <Link href="/reviews">← FRAMEWISE Editorial</Link>
    <div className="eyebrow" style={{ marginTop: 28 }}>The voices behind the criticism</div>
    <h1>Meet our writers</h1>
    <p className="muted">Discover contributors with published work. Drafts, scheduled stories and unpublished profiles never appear in this directory.</p>
    <p className="muted" role="status">{count} {count === 1 ? "published writer" : "published writers"} · Page {page} of {lastPage}</p>
    <div className="editorialAuthorGrid">{authors.map((author) => {
      const avatar = author.avatarUrl ? safeEditorialImageUrl(author.avatarUrl) : null;
      return <article key={author.id} className="panel editorialAuthorCard">
        {avatar ? <Image unoptimized src={avatar} alt="" width={76} height={76} /> : <div className="editorialAuthorFallback" aria-hidden="true">{(author.displayName || author.handle).slice(0, 1).toUpperCase()}</div>}
        <div><h2><Link href={`/authors/${author.handle}`}>{author.displayName || `@${author.handle}`}</Link></h2>
          <p className="muted">@{author.handle} · {author._count.authoredArticles} published {author._count.authoredArticles === 1 ? "article" : "articles"}</p>
          {author.bio && <p>{author.bio.length > 230 ? `${author.bio.slice(0, 230)}…` : author.bio}</p>}
          <Link href={`/authors/${author.handle}`}>Read their work →</Link></div>
      </article>;
    })}</div>
    {authors.length === 0 && <p className="empty">Published writers will appear here as editorial articles go live.</p>}
    {count > PAGE_SIZE && <nav className="pagination" aria-label="Writers pages">
      {page > 1 && <Link href={page - 1 === 1 ? "/authors" : `/authors?page=${page - 1}`}>← Previous</Link>}
      <span>Page {page} of {lastPage}</span>
      {page < lastPage && <Link href={`/authors?page=${page + 1}`}>Next →</Link>}
    </nav>}
  </div>;
}
