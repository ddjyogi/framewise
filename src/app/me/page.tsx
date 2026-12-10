import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { logoutAllDevices } from "@/app/actions";
import { booksEnabled } from "@/lib/features";

export default async function MyActivity() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const [ratingCount, reviewCount, watchlistCount, ratings, reviews, profile] = await Promise.all([
    db.rating.count({ where: { userId: user.id } }),
    db.review.count({ where: { userId: user.id } }),
    db.libraryEntry.count({ where: { userId: user.id, work: { mediaType: "FILM" } } }),
    db.rating.findMany({ where: { userId: user.id }, include: { work: { select: { title: true, slug: true } } }, orderBy: { updatedAt: "desc" }, take: 5 }),
    db.review.findMany({ where: { userId: user.id }, include: { work: { select: { title: true, slug: true } } }, orderBy: { updatedAt: "desc" }, take: 5 }),
    db.user.findUniqueOrThrow({ where: { id: user.id }, select: { displayName: true } }),
  ]);
  return <div className="container memberPage">
    <div className="eyebrow">Your FRAMEWISE</div><h1>Film activity</h1>
    <p className="muted">Signed in as @{user.handle}. Welcome{profile.displayName ? `, ${profile.displayName}` : ""}. Your personal ratings, review history and saved films stay attached to your account.</p>
    <div className="memberQuickLinks"><Link href="/me/profile">Edit public profile</Link><Link href={`/members/${user.handle}`}>View public profile</Link><Link href="/watchlist">Organize watchlist</Link>{booksEnabled() && <><Link href="/me/reading">My reading insights</Link><Link href="/books/for-you">Books for me</Link><Link href="/me/reading/preferences">Book recommendation settings</Link><Link href="/discover/for-you">Across books and films for me</Link></>}</div>
    <div className="metrics">
      <div className="panel"><strong>{ratingCount}</strong><span><Link href="/me/ratings">Ratings</Link></span></div>
      <div className="panel"><strong>{reviewCount}</strong><span><Link href="/me/reviews">Reviews (including moderated)</Link></span></div>
      <div className="panel"><strong>{watchlistCount}</strong><span><Link href="/watchlist">Watchlisted movies</Link></span></div>
    </div>
    <section className="memberHistorySection"><div className="memberSectionHead"><h2>Your recent ratings</h2><Link href="/me/ratings">View rating history →</Link></div>
      {ratings.length === 0 && <p className="muted">You have not rated a movie yet.</p>}
      <div className="activityList">{ratings.map((rating) => <p key={rating.id}><Link href={`/movies/${rating.work.slug}`}>{rating.work.title}</Link><span className="score">{rating.score}/10</span></p>)}</div>
    </section>
    <section className="memberHistorySection"><div className="memberSectionHead"><h2>Your recent reviews</h2><Link href="/me/reviews">Manage review history →</Link></div>
      {reviews.length === 0 && <p className="muted">You have not written a review yet.</p>}
      <div className="activityList">{reviews.map((review) => <p key={review.id}><Link href={`/movies/${review.work.slug}`}>{review.work.title}</Link><span className={review.status === "HIDDEN" ? "error" : "muted"}>{review.status === "HIDDEN" ? "Hidden by moderation" : "Published"}</span></p>)}</div>
    </section>
    <section className="panel"><h2>Account security</h2><p className="muted">Sign out every browser and device associated with this account, including this session.</p><form action={logoutAllDevices}><button type="submit">Log out everywhere</button></form></section>
  </div>;
}
