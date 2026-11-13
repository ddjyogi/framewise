import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { saveBookRecommendationSettings } from "@/app/me/reading/actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Book recommendation settings | FRAMEWISE", robots: { index: false, follow: false } };

export default async function BookRecommendationPreferences({ searchParams }: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const [settings, query] = await Promise.all([
    db.bookRecommendationSetting.findUnique({ where: { userId: user.id } }), searchParams,
  ]);
  return <div className="container memberPage">
    <div className="eyebrow">Private reading preferences</div>
    <h1>Book recommendation settings</h1>
    <p className="muted">Only you can view or change these settings. They affect your Books for you page and private cross-media suggestions, not your public profile or anyone else&apos;s recommendations.</p>
    <div className="memberQuickLinks"><Link href="/books/for-you">Books for you</Link><Link href="/me/reading">My reading insights</Link></div>
    {query.notice === "saved" && <p role="status" className="notice">Your recommendation settings have been saved.</p>}
    {query.notice === "invalid" && <p role="alert" className="error">Choose a valid mode and enter no more than twelve genre names (maximum 40 characters each).</p>}
    <section className="panel" aria-label="Recommendation controls">
      <h2>Customize your suggestions</h2>
      <form className="form" action={saveBookRecommendationSettings}>
        <label htmlFor="recommendation-mode">Recommendation order</label>
        <select id="recommendation-mode" name="mode" defaultValue={settings?.mode ?? "PERSONALIZED"}>
          <option value="PERSONALIZED">Personalized: genres from my reading activity</option>
          <option value="RECENT">Recent additions: do not use my genre interests for ranking</option>
        </select>
        <label htmlFor="excluded-genres">Genres to exclude</label>
        <textarea id="excluded-genres" name="excludedGenres" rows={3} maxLength={600} defaultValue={settings?.excludedGenres.join(", ") ?? ""} aria-describedby="excluded-genres-help" />
        <p id="excluded-genres-help" className="muted">Optional. Separate genres with commas or new lines; up to twelve. Any book with an excluded genre is removed from your suggestions, regardless of recommendation order. Clear this field to remove exclusions.</p>
        <button type="submit">Save recommendation settings</button>
      </form>
    </section>
    <p className="muted">Saved or rated books are excluded in either mode. Suggestions still come from a limited recent catalogue pool.</p>
  </div>;
}
