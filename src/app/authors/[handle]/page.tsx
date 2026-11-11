import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { publishedEditorialWhere } from "@/lib/editorial";
import { safeEditorialImageUrl } from "@/lib/editorial-media";
import { readingTimeMinutes } from "@/lib/editorial-discovery";

export const dynamic = "force-dynamic";
export default async function AuthorProfile({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const author = await db.user.findUnique({ where: { handle }, select: { id: true, displayName: true, handle: true, bio: true, avatarUrl: true } });
  if (!author) notFound();
  const articles = await db.editorialArticle.findMany({ where: { ...publishedEditorialWhere(), authorId: author.id }, orderBy: { publishAt: "desc" }, select: { id: true, slug: true, title: true, excerpt: true, type: true, score: true, publishAt: true, body: true, containsSpoilers: true } });
  if (!articles.length) notFound();
  const avatar = author.avatarUrl ? safeEditorialImageUrl(author.avatarUrl) : null;
  return <div className="container"><nav className="editorialBreadcrumb" aria-label="Writer navigation"><Link href="/reviews">← All editorial stories</Link><Link href="/authors">All writers</Link></nav>
    <div className="authorProfile">{avatar && <Image unoptimized src={avatar} alt={`Portrait of ${author.displayName ?? author.handle}`} width={110} height={110} />}
      <div><div className="eyebrow">FRAMEWISE editorial contributor</div><h1>{author.displayName ?? `@${author.handle}`}</h1><p className="muted">@{author.handle}</p>{author.bio && <p>{author.bio}</p>}</div></div>
    <h2>Published work ({articles.length})</h2><div className="editorialGrid">{articles.map((article) => <article key={article.id} className="panel editorialTeaser"><span className="tag">{article.type === "REVIEW" ? "Review" : "Feature"}</span>
      <h3><Link href={`/reviews/${article.slug}`}>{article.title}</Link></h3><p>{article.containsSpoilers ? "Contains spoilers — open the article to read." : article.excerpt}</p>
      <p className="muted">{article.publishAt?.toLocaleDateString("en-CA", { timeZone: "UTC" })}{article.score !== null ? ` · Editorial ${article.score}/10` : ""} · {readingTimeMinutes(article.body)} min read</p>
      <Link href={`/reviews/${article.slug}`}>Read story →</Link></article>)}</div>
  </div>;
}
