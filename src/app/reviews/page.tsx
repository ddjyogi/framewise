import Link from "next/link";
import Image from "next/image";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { publishedEditorialWhere } from "@/lib/editorial";
import { safeEditorialImageUrl } from "@/lib/editorial-media";
import { editorialSearchHref, parseEditorialQuery, readingTimeMinutes, type EditorialQueryParams } from "@/lib/editorial-discovery";

const PAGE_SIZE = 12;
// Public editorial indexes include only explicitly published articles whose date has arrived.
export const dynamic = "force-dynamic";
export const metadata = { title: "Editorial reviews and film essays | FRAMEWISE", description: "Discover independent film reviews, criticism, features and their authors at FRAMEWISE." };

export default async function EditorialIndex({ searchParams }: { searchParams: Promise<EditorialQueryParams> }) {
  const filters = parseEditorialQuery(await searchParams);
  const published = publishedEditorialWhere(new Date());
  const where: Prisma.EditorialArticleWhereInput = {
    ...published,
    ...(filters.type !== "all" && { type: filters.type === "review" ? "REVIEW" : "FEATURE" }),
    ...(filters.author && { author: { handle: filters.author } }),
    ...(filters.q && { OR: [
      { title: { contains: filters.q, mode: "insensitive" } },
      { excerpt: { contains: filters.q, mode: "insensitive" } },
      { movie: { is: { title: { contains: filters.q, mode: "insensitive" } } } },
    ] }),
  };
  const [count, authors] = await Promise.all([
    db.editorialArticle.count({ where }),
    db.user.findMany({
      where: { authoredArticles: { some: published } },
      select: { handle: true, displayName: true },
      orderBy: { handle: "asc" },
      take: 200,
    }),
  ]);
  const lastPage = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const page = Math.min(filters.page, lastPage);
  const articles = await db.editorialArticle.findMany({
    where,
    select: {
      id: true, slug: true, title: true, excerpt: true, type: true, score: true,
      coverUrl: true, coverAlt: true, containsSpoilers: true, publishAt: true, body: true,
      author: { select: { handle: true, displayName: true } },
      movie: { select: { title: true } },
    },
    orderBy: [{ publishAt: filters.sort === "newest" ? "desc" : "asc" }, { id: "desc" }],
    skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE,
  });
  const hasFilters = Boolean(filters.q || filters.author || filters.type !== "all" || filters.sort !== "newest");
  return <div className="container">
    <div className="catalogueIntro editorialIntro">
      <div className="eyebrow">Independent criticism</div>
      <h1>Reviews &amp; essays</h1>
      <p className="muted">Thoughtful writing about films, the people who make them, and the ideas that stay after the credits.</p>
      <div className="editorialHubLinks"><Link href="/authors">Meet the writers</Link><Link href="/discover">Explore stories</Link></div>
    </div>
    <form method="get" className="filters editorialFilters" aria-label="Filter published editorial articles">
      <label className="editorialSearch">Search editorial<input name="q" type="search" defaultValue={filters.q} maxLength={90} placeholder="Title, summary, or film" /></label>
      <label>Article type<select name="type" defaultValue={filters.type}><option value="all">All articles</option><option value="review">Reviews</option><option value="feature">Features</option></select></label>
      <label>Writer<select name="author" defaultValue={filters.author}><option value="">All writers</option>{authors.map((a) => <option key={a.handle} value={a.handle}>{a.displayName || `@${a.handle}`}</option>)}</select></label>
      <label>Sort<select name="sort" defaultValue={filters.sort}><option value="newest">Latest first</option><option value="oldest">Oldest first</option></select></label>
      <button type="submit">Find articles</button>{hasFilters && <Link href="/reviews" className="filterClear">Clear</Link>}
    </form>
    <p className="muted" role="status">{count} published {count === 1 ? "article" : "articles"} · Page {page} of {lastPage}</p>
    <div className="editorialGrid">{articles.map((article) => {
      const cover = article.coverUrl ? safeEditorialImageUrl(article.coverUrl) : null;
      return <article className="panel editorialTeaser editorialDiscoveryCard" key={article.id}>
        {cover && <Link className="editorialTeaserCover" href={`/reviews/${article.slug}`}><Image unoptimized src={cover} alt={article.coverAlt || "Editorial cover"} width={600} height={338} /></Link>}
        <div className="editorialTeaserBody">
          <span className="tag">{article.type === "REVIEW" ? "Movie review" : "Feature"}{article.movie ? ` · ${article.movie.title}` : ""}</span>
          <h2><Link href={`/reviews/${article.slug}`}>{article.title}</Link></h2>
          {article.containsSpoilers ? <p className="muted">Contains spoilers — open to reveal the full article.</p> : <p>{article.excerpt}</p>}
          <p className="muted">By <Link href={`/authors/${article.author.handle}`}>{article.author.displayName || `@${article.author.handle}`}</Link>
            {article.publishAt ? ` · ${article.publishAt.toLocaleDateString("en-CA", { timeZone: "UTC" })}` : ""}
            {` · ${readingTimeMinutes(article.body)} min read`}{article.score !== null ? ` · Editorial ${article.score}/10` : ""}</p>
          <Link href={`/reviews/${article.slug}`}>Read article →</Link>
        </div>
      </article>;
    })}</div>
    {articles.length === 0 && (hasFilters
      ? <p className="empty">No published writing matched those filters. <Link href="/reviews">View all articles</Link>.</p>
      : <aside className="empty catalogueEmpty"><h2>New writing is on the way.</h2><p>Published reviews and essays will appear here. Until then, explore the film catalogue and community recommendations.</p><Link className="button" href="/discover">Explore stories</Link></aside>)}
    {count > PAGE_SIZE && <nav className="pagination" aria-label="Editorial pages">
      {page > 1 && <Link href={editorialSearchHref(filters, page - 1)}>← Previous</Link>}
      <span>Page {page} of {lastPage}</span>
      {page < lastPage && <Link href={editorialSearchHref(filters, page + 1)}>Next →</Link>}
    </nav>}
  </div>;
}
