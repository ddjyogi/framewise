import Link from "next/link";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { historyPage, ratingSort } from "@/lib/member-filters";

const perPage = 20;
export default async function RatingHistory({ searchParams }: { searchParams: Promise<{ page?: string; sort?: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const query = await searchParams;
  const sort = ratingSort(query.sort);
  const total = await db.rating.count({ where: { userId: user.id } });
  const pageCount = Math.max(1, Math.ceil(total / perPage));
  const page = Math.min(pageCount, historyPage(query.page));
  const orderBy: Prisma.RatingOrderByWithRelationInput = sort === "highest" ? { score: "desc" } : sort === "lowest" ? { score: "asc" } : { updatedAt: sort === "oldest" ? "asc" : "desc" };
  const ratings = await db.rating.findMany({ where: { userId: user.id }, include: { movie: { select: { title: true, slug: true, releaseYear: true } } }, orderBy: [orderBy, { id: "asc" }], skip: (page-1)*perPage, take: perPage });
  const url = (order: string, pg: number) => `/me/ratings?sort=${order}&page=${pg}`;
  return <div className="container memberPage">
    <p><Link href="/me">← Film activity</Link></p><div className="eyebrow">Your personal film history</div><h1>Ratings</h1>
    <p className="muted">{total} rated films. These are your saved scores, including scores excluded from public averages by moderation.</p>
    <nav className="memberTabs" aria-label="Rating sort order">
      {([ ["newest","Recently rated"], ["oldest","Oldest first"], ["highest","Highest score"], ["lowest","Lowest score"] ] as const).map(([value,label]) => <Link key={value} aria-current={sort===value?"page":undefined} href={url(value,1)}>{label}</Link>)}
    </nav>
    {ratings.length === 0 && <div className="empty">No ratings yet. <Link href="/movies">Find a movie</Link>.</div>}
    <div className="memberHistoryRows">{ratings.map((rating) => <article key={rating.id} className="memberHistoryRow">
      <div><h2><Link href={`/movies/${rating.movie.slug}`}>{rating.movie.title}</Link></h2><p className="muted">{rating.movie.releaseYear} · Updated {rating.updatedAt.toLocaleDateString("en-CA")}</p></div>
      <div className="memberScore"><strong>{rating.score}/10</strong><Link href={`/movies/${rating.movie.slug}`}>Edit rating</Link></div>
    </article>)}</div>
    {pageCount > 1 && <nav className="memberPagination" aria-label="Rating history pages">
      {page > 1 && <Link href={url(sort,page-1)}>← Previous</Link>}<span>Page {page} of {pageCount}</span>{page < pageCount && <Link href={url(sort,page+1)}>Next →</Link>}
    </nav>}
  </div>;
}
