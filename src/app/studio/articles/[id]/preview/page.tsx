import Link from "next/link";
import { notFound } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { canEditEditorial, canWriteEditorial } from "@/lib/editorial";
import { ArticleContent } from "@/components/article-content";
import Image from "next/image";
import { safeEditorialImageUrl } from "@/lib/editorial-media";

export const metadata = { robots: { index: false, follow: false }, title: "Private editorial preview | FRAMEWISE" };
export default async function DraftPreview({ params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user || !canWriteEditorial(user.role)) notFound();
  const { id } = await params;
  const article = await db.editorialArticle.findUnique({ where: { id }, include: { author: { select: { handle: true, displayName: true } }, media: true } });
  if (!article || (article.authorId !== user.id && !canEditEditorial(user.role))) notFound();
  const cover = article.coverUrl ? safeEditorialImageUrl(article.coverUrl) : null;
  return <article className="container editorialArticle">
    <Link href={`/studio/articles/${article.id}`}>← Back to editing and approvals</Link>
    <p className="notice" role="status">Private preview · {article.status.replaceAll("_", " ")} · Not publicly indexed</p>
    <div className="eyebrow">FRAMEWISE Editorial · {article.type}</div><h1>{article.title}</h1><p className="editorialDek">{article.excerpt}</p>
    <p>By {article.author.displayName || `@${article.author.handle}`}</p>
    {cover && <figure className="editorialCover"><Image unoptimized src={cover} alt={article.coverAlt || "Editorial cover"} width={1200} height={675} />{article.coverCredit && <figcaption>{article.coverCredit}</figcaption>}</figure>}
    {article.score !== null && <div className="editorialRating"><strong>{article.score}/10</strong><span>Editorial score (preview only)</span></div>}
    {article.containsSpoilers ? <details className="panel"><summary><strong>Contains spoilers — reveal article</strong></summary><ArticleContent body={article.body} media={article.media}/></details> : <ArticleContent body={article.body} media={article.media}/>}
  </article>;
}
