import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { hasAdminHome } from "@/lib/site-nav";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin home | FRAMEWISE" };

// One screen with every queue an administrator acts on. Counts only; each card opens the existing tool.
export default async function AdminHome() {
  const user = await currentUser();
  if (!user || !hasAdminHome(user.role)) notFound();
  const [filmReports, bookReports, inReview, approved, films, books, picks] = await Promise.all([
    db.reviewReport.count({ where: { status: "OPEN" } }),
    db.bookReviewReport.count({ where: { status: "OPEN" } }),
    db.editorialArticle.count({ where: { status: "IN_REVIEW" } }),
    db.editorialArticle.count({ where: { status: "APPROVED" } }),
    db.movie.count(),
    db.book.count(),
    db.movie.count({ where: { editorPick: true } }),
  ]);
  const queues = [
    { href: "/admin/moderation", label: "Film review reports", value: filmReports },
    { href: "/admin/books#book-reports", label: "Book review reports", value: bookReports },
    { href: "/studio", label: "Articles awaiting review", value: inReview },
    { href: "/studio", label: "Approved, not yet published", value: approved },
  ];
  const catalogue = [
    { href: "/admin/catalog", label: "Films in catalogue", value: films, action: "Import films" },
    { href: "/admin/books", label: "Books in catalogue", value: books, action: "Manage books" },
    { href: "/admin/curation", label: "Editor's picks", value: picks, action: "Edit picks" },
  ];
  return (
    <div className="container">
      <div className="eyebrow">Workspace</div>
      <h1>Admin home</h1>
      <h2>Queues</h2>
      <div className="adminCards">
        {queues.map((q) => (
          <Link key={q.label} href={q.href} className="panel adminCard">
            <strong className={q.value > 0 ? "adminCardValue adminCardWaiting" : "adminCardValue"}>{q.value}</strong>
            <span>{q.label}</span>
          </Link>
        ))}
      </div>
      <h2>Catalogue</h2>
      <div className="adminCards">
        {catalogue.map((c) => (
          <Link key={c.label} href={c.href} className="panel adminCard">
            <strong className="adminCardValue">{c.value}</strong>
            <span>{c.label}</span>
            <span className="adminCardAction">{c.action} →</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
