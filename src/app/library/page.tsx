import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your library | FRAMEWISE", robots: { index: false, follow: false } };

// Private hub for everything a member has saved, rated or written, across films and books.
export default async function Library() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const [toWatch, watched, shelf, filmRatings, bookRatings, filmReviews, bookReviews] = await Promise.all([
    db.watchlistEntry.count({ where: { userId: user.id, state: "WANT_TO_WATCH" } }),
    db.watchlistEntry.count({ where: { userId: user.id, state: "WATCHED" } }),
    db.bookshelfEntry.count({ where: { userId: user.id } }),
    db.rating.count({ where: { userId: user.id } }),
    db.bookRating.count({ where: { userId: user.id } }),
    db.review.count({ where: { userId: user.id } }),
    db.bookReview.count({ where: { userId: user.id } }),
  ]);
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const cards = [
    { href: "/watchlist", label: "Watchlist", detail: `${plural(toWatch, "film", "films")} to watch · ${watched} watched` },
    { href: "/bookshelf", label: "Bookshelf", detail: plural(shelf, "book", "books") },
    { href: "/me/ratings", label: "Film ratings & reviews", detail: `${plural(filmRatings, "rating", "ratings")} · ${plural(filmReviews, "review", "reviews")}` },
    { href: "/me/reading", label: "Book ratings & reviews", detail: `${plural(bookRatings, "rating", "ratings")} · ${plural(bookReviews, "review", "reviews")}` },
  ];
  return (
    <div className="container">
      <div className="eyebrow">Private to you</div>
      <h1>Your library</h1>
      <div className="adminCards">
        {cards.map((card) => (
          <Link key={card.href} href={card.href} className="panel adminCard">
            <strong className="libraryCardTitle">{card.label}</strong>
            <span>{card.detail}</span>
          </Link>
        ))}
      </div>
      <p className="libraryLinks">
        <Link href="/me">Film activity</Link>
        <Link href="/me/reading">Reading insights</Link>
        <Link href="/discover/for-you">Recommendations</Link>
        <Link href="/me/profile">Profile &amp; settings</Link>
      </p>
    </div>
  );
}
