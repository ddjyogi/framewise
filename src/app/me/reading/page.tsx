import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { readingGenreInterests } from "@/lib/reading-personalization";
import { readingGoalProgress } from "@/lib/reading-goal-controls";
import { saveAnnualReadingGoal } from "@/app/me/reading/actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My reading insights | FRAMEWISE", robots: { index: false, follow: false } };

export default async function MyReadingInsights({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const query = await searchParams;
  // The current user ID is the sole data boundary; never reuse this query on a public profile.
  const year = new Date().getUTCFullYear();
  const [states, ratingStats, reviewCount, shelfSignals, ratingSignals, goal, completed] = await Promise.all([
    db.bookshelfEntry.groupBy({ by: ["state"], where: { userId: user.id }, _count: { _all: true } }),
    db.bookRating.aggregate({ where: { userId: user.id }, _count: { _all: true }, _avg: { score: true } }),
    db.bookReview.count({ where: { userId: user.id } }),
    db.bookshelfEntry.findMany({ where: { userId: user.id }, select: { state: true, book: { select: { genres: true } } }, orderBy: { updatedAt: "desc" }, take: 500 }),
    db.bookRating.findMany({ where: { userId: user.id }, select: { score: true, book: { select: { genres: true } } }, orderBy: { updatedAt: "desc" }, take: 500 }),
    db.annualReadingGoal.findUnique({ where: { userId_year: { userId: user.id, year } } }),
    db.bookReadingCompletion.count({ where: { userId: user.id, year } }),
  ]);
  const count = (state: "WANT_TO_READ" | "READING" | "READ") => states.find((item) => item.state === state)?._count._all ?? 0;
  const total = states.reduce((sum, item) => sum + item._count._all, 0);
  const interests = readingGenreInterests(shelfSignals, ratingSignals).slice(0, 5);
  const progress = goal ? readingGoalProgress(completed, goal.target) : null;
  return <div className="container memberPage">
    <div className="eyebrow">Private reading dashboard</div>
    <h1>My reading insights</h1>
    <p className="muted">Only you can view these statistics and inferred interests. Reading states reflect your current shelf, not a historical completion timeline.</p>
    <div className="memberQuickLinks"><Link href="/bookshelf">Manage bookshelf</Link><Link href="/books/for-you">Find books for me</Link><Link href="/me">Film activity</Link><Link href="/me/reading/preferences">Recommendation settings</Link></div>
    <section aria-label="Reading totals" className="metrics">
      <div className="panel"><strong>{total}</strong><span>Books on your shelf</span></div>
      <div className="panel"><strong>{count("WANT_TO_READ")}</strong><span>Want to read</span></div>
      <div className="panel"><strong>{count("READING")}</strong><span>Reading</span></div>
      <div className="panel"><strong>{count("READ")}</strong><span>Read</span></div>
    </section>
    {query.notice === "goal-saved" && <p className="notice" role="status">Your annual reading goal has been saved.</p>}
    {query.notice === "goal-invalid" && <p className="error" role="alert">Enter a whole number between 1 and 500, or leave the goal blank to remove it.</p>}
    <section className="panel" aria-label="Annual reading goal">
      <h2>{year} reading goal</h2>
      <p className="muted">Goals and completed-book history are private. Counts use the UTC calendar year and begin with Read transitions recorded by M5.4. Earlier Read states have no reliable completion date and are not retroactively counted. A book counts at most once per year, even if you move it off your shelf later.</p>
      {progress ? <>
        <p><strong>{progress.count} of {progress.goal}</strong> books completed in {year}. {progress.reached ? "Goal reached." : `${progress.remaining} to go.`}</p>
        <progress value={progress.progressValue} max={progress.goal} aria-label={`${year} reading goal progress`} />
      </> : <p>{completed} {completed === 1 ? "book" : "books"} recorded as completed in {year}. Set a goal to track your progress.</p>}
      <form className="form" action={saveAnnualReadingGoal}>
        <label htmlFor="reading-goal-target">Annual book goal for {year} (1–500)</label>
        <input id="reading-goal-target" name="target" type="number" min={1} max={500} step={1} defaultValue={goal?.target ?? ""} aria-describedby="reading-goal-help" />
        <p className="muted" id="reading-goal-help">Leave blank and save to remove this year&apos;s goal without deleting reading history.</p>
        <button type="submit">Save reading goal</button>
      </form>
    </section>
    <section className="panel" aria-label="Book contributions">
      <h2>Your book contributions</h2>
      <p>{ratingStats._count._all} rated books{ratingStats._avg.score !== null ? ` · Average rating ${ratingStats._avg.score.toFixed(1)}/10` : ""}</p>
      <p>{reviewCount} written book reviews (including any moderated reviews).</p>
    </section>
    <section className="panel" aria-label="Your reading interests">
      <h2>Your reading interests</h2>
      <p className="muted">Inferred from your current shelf and positively rated books, using up to 500 of each most recent signals. These interests are private, editable indirectly through your reading activity, and not shared on your public profile.</p>
      {interests.length ? <ol>{interests.map((interest) => <li key={interest.genre}>{interest.genre}</li>)}</ol>
        : <p className="empty">Add books to your shelf or rate books you enjoy to build your reading interests.</p>}
    </section>
  </div>;
}
