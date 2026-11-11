import Link from "next/link";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { historyPage, reviewSort, reviewStatusFilter } from "@/lib/member-filters";

const perPage = 20;
export default async function ReviewHistory({ searchParams }: { searchParams: Promise<{ page?: string; sort?: string; status?: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const query = await searchParams;
  const sort = reviewSort(query.sort);
  const status = reviewStatusFilter(query.status);
  const where: Prisma.ReviewWhereInput = { userId: user.id, ...(status === "hidden" ? { status: "HIDDEN" } : status === "visible" ? { status: "VISIBLE" } : {}) };
  const total = await db.review.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / perPage));
  const page = Math.min(pageCount, historyPage(query.page));
  const reviews = await db.review.findMany({ where, orderBy: [{ updatedAt: sort === "oldest" ? "asc" : "desc" }, { id: "asc" }], skip: (page-1)*perPage, take: perPage, include: { movie: { select: { title: true, slug: true } } } });
  const url = (filter: string, order: string, pg: number) => `/me/reviews?status=${filter}&sort=${order}&page=${pg}`;
  return <div className="container memberPage">
    <p><Link href="/me">← Film activity</Link></p><div className="eyebrow">Your personal film history</div><h1>Reviews</h1>
    <p className="muted">Browse and edit your reviews. Reviews hidden by moderation remain visible to you here; editing cannot make them public again.</p>
    <nav className="memberTabs" aria-label="Review visibility">
      {([ ["all","All"], ["visible","Published"], ["hidden","Hidden by moderation"] ] as const).map(([value,label]) => <Link key={value} aria-current={status===value?"page":undefined} href={url(value,sort,1)}>{label}</Link>)}
    </nav>
    <div className="memberSort"><span>Sort:</span><Link aria-current={sort==="newest"?"page":undefined} href={url(status,"newest",1)}>Recently updated</Link><Link aria-current={sort==="oldest"?"page":undefined} href={url(status,"oldest",1)}>Oldest first</Link></div>
    {reviews.length === 0 && <div className="empty">No reviews in this category. <Link href="/movies">Explore movies</Link>.</div>}
    <div className="memberHistoryRows">{reviews.map((review) => <article key={review.id} className="memberHistoryRow">
      <div><h2><Link href={`/movies/${review.movie.slug}`}>{review.movie.title}</Link></h2><p className="muted">Updated {review.updatedAt.toLocaleDateString("en-CA")} · {review.containsSpoilers ? "Contains spoilers" : "No spoiler flag"}</p>
        <p className="memberReviewExcerpt">{review.body}</p>
        <span className={review.status === "HIDDEN" ? "error" : "muted"}>{review.status === "HIDDEN" ? "Hidden by moderation" : "Published"}</span>
      </div><Link href={`/movies/${review.movie.slug}`}>Edit review →</Link>
    </article>)}</div>
    {pageCount > 1 && <nav className="memberPagination" aria-label="Review history pages">
      {page > 1 && <Link href={url(status,sort,page-1)}>← Previous</Link>}<span>Page {page} of {pageCount}</span>{page < pageCount && <Link href={url(status,sort,page+1)}>Next →</Link>}
    </nav>}
  </div>;
}
