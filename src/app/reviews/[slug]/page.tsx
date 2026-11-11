import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { publishedEditorialWhere } from "@/lib/editorial";
import { safeEditorialImageUrl } from "@/lib/editorial-media";
import { ArticleContent } from "@/components/article-content";
import { readingTimeMinutes, publicEditorialExcerpt } from "@/lib/editorial-discovery";
import { indexingOrigin } from "@/lib/launch-seo";

// Scheduled articles must become visible at the designated UTC time.
export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const article = await db.editorialArticle.findFirst({ where: { ...publishedEditorialWhere(), slug }, select: {
    title: true, excerpt: true, containsSpoilers: true, seoTitle: true, seoDescription: true, coverUrl: true, publishAt: true, author: { select: { handle: true, displayName: true } },
  } });
  if (!article) return { robots: { index: false, follow: false } };
  const title = `${article.seoTitle || article.title} | FRAMEWISE`;
  const description = article.containsSpoilers ? publicEditorialExcerpt(article) : (article.seoDescription || article.excerpt);
  const cover = article.coverUrl ? safeEditorialImageUrl(article.coverUrl) : null;
  // A canonical domain must be explicitly configured for deployment; never publish localhost as canonical.
  const origin = indexingOrigin();
  return {
    title, description,
    ...(origin ? { alternates: { canonical: `${origin}/reviews/${slug}` } } : {}),
    openGraph: { title, description, type: "article", publishedTime: article.publishAt?.toISOString(),
      authors: [article.author.displayName || article.author.handle], ...(cover ? { images: [{ url: cover }] } : {}) },
    twitter: { card: cover ? "summary_large_image" : "summary", title, description, ...(cover ? { images: [cover] } : {}) },
  };
}

export default async function EditorialStory({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const article = await db.editorialArticle.findFirst({
    where: { ...publishedEditorialWhere(), slug },
    include: { author: { select: { handle: true, displayName: true } }, editor: { select: { handle: true } },
      movie: { select: { slug: true, title: true } }, media: { orderBy: { createdAt: "asc" } } },
  });
  if (!article) notFound();
  const cover = article.coverUrl ? safeEditorialImageUrl(article.coverUrl) : null;
  // Every suggested article must independently satisfy the public publication gate.
  const related = await db.editorialArticle.findMany({
    where: {
      ...publishedEditorialWhere(), id: { not: article.id },
      OR: [
        { authorId: article.authorId },
        ...(article.movieId ? [{ movieId: article.movieId }] : []),
      ],
    },
    select: { id: true, slug: true, title: true, type: true, containsSpoilers: true,
      author: { select: { handle: true, displayName: true } } },
    orderBy: [{ publishAt: "desc" }, { id: "desc" }],
    take: 3,
  });
  return <article className="container editorialArticle">
    <nav className="editorialBreadcrumb" aria-label="Editorial breadcrumb"><Link href="/reviews">← Editorial</Link><Link href="/authors">Writers</Link></nav>
    <div className="eyebrow">FRAMEWISE Editorial · {article.type === "REVIEW" ? "Review" : "Feature"}</div>
    <h1>{article.title}</h1><p className="editorialDek">{publicEditorialExcerpt(article)}</p>
    <p className="muted">By <Link href={`/authors/${article.author.handle}`}>{article.author.displayName || `@${article.author.handle}`}</Link> · {article.publishAt?.toLocaleDateString("en-CA", { timeZone: "UTC" })} · {readingTimeMinutes(article.body)} min read{article.editor ? ` · Edited by @${article.editor.handle}` : ""}</p>
    {article.movie && <p><Link href={`/movies/${article.movie.slug}`}>Film: {article.movie.title} →</Link></p>}
    {cover && <figure className="editorialCover"><Image unoptimized src={cover} alt={article.coverAlt || "Editorial cover"} width={1200} height={675} />{article.coverCredit && <figcaption>Credit: {article.coverCredit}</figcaption>}</figure>}
    {article.score !== null && <div className="editorialRating"><strong>{article.score}/10</strong><span>FRAMEWISE editorial review score<br />Not a community rating</span></div>}
    {article.containsSpoilers ? <details className="panel"><summary><strong>This article contains spoilers — reveal the full text</strong></summary><ArticleContent body={article.body} media={article.media} /></details> : <ArticleContent body={article.body} media={article.media} />}
    {related.length > 0 && <section className="editorialRelated" aria-labelledby="related-editorial-heading">
      <h2 id="related-editorial-heading">More editorial reading</h2>
      <div className="editorialGrid">{related.map((story) => <article key={story.id} className="panel editorialTeaser">
        <span className="tag">{story.type === "REVIEW" ? "Film review" : "Feature"}{story.containsSpoilers ? " · Contains spoilers" : ""}</span>
        <h3><Link href={`/reviews/${story.slug}`}>{story.title}</Link></h3>
        <p className="muted">By <Link href={`/authors/${story.author.handle}`}>{story.author.displayName || `@${story.author.handle}`}</Link></p>
        <Link href={`/reviews/${story.slug}`}>Read article →</Link>
      </article>)}</div>
    </section>}
    <p className="editorialReturn"><Link href="/reviews">Browse all published editorial →</Link></p>
  </article>;
}
