import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { saveMemberProfile } from "@/app/actions";

export default async function MemberProfileSettings({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const [profile, { notice }] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: user.id }, select: { handle: true, displayName: true, bio: true, avatarUrl: true } }),
    searchParams,
  ]);
  return <div className="container memberPage">
    <p><Link href="/me">← My activity</Link></p>
    <div className="eyebrow">Your FRAMEWISE identity</div>
    <h1>Edit public profile</h1>
    <p className="muted">You decide what appears publicly. Only your display name, biography and approved avatar are shown on your member page; your email, ratings history, watchlist and private notes are not published.</p>
    {notice === "invalid" && <p role="alert" className="error">Please check your display name, biography and approved HTTPS avatar URL.</p>}
    {notice === "saved" && <p role="status" className="notice">Your profile has been updated.</p>}
    <section className="panel"><form className="form" action={saveMemberProfile}>
      <label htmlFor="member-handle">Account handle (not editable)</label>
      <input id="member-handle" value={profile.handle} readOnly />
      <label htmlFor="member-display-name">Public display name (optional)</label>
      <input id="member-display-name" name="displayName" maxLength={80} defaultValue={profile.displayName ?? ""} />
      <label htmlFor="member-bio">Public biography (optional, maximum 1,000 characters)</label>
      <textarea id="member-bio" name="bio" rows={6} maxLength={1000} defaultValue={profile.bio ?? ""} />
      <label htmlFor="member-avatar">Avatar image URL (optional, approved HTTPS image host)</label>
      <input id="member-avatar" name="avatarUrl" maxLength={2048} defaultValue={profile.avatarUrl ?? ""} placeholder="https://images.unsplash.com/..." />
      <p className="muted">Leave any optional field blank to remove it. Your public handle never changes.</p>
      <button type="submit">Save public profile</button>
    </form></section>
    <p><Link href={`/members/${profile.handle}`}>View your public member page →</Link></p>
  </div>;
}
