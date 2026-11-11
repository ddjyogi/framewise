import Link from "next/link";
import { notFound } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { canWriteEditorial } from "@/lib/editorial";
import { saveEditorialProfile } from "../actions";

export default async function EditorialProfile({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const session = await currentUser();
  if (!session || !canWriteEditorial(session.role)) notFound();
  const profile = await db.user.findUniqueOrThrow({ where: { id: session.id }, select: { handle: true, displayName: true, bio: true, avatarUrl: true } });
  const { notice } = await searchParams;
  return <div className="container"><Link href="/studio">← Editorial Studio</Link><h1>Author profile</h1>
    <p className="muted">Your public biography appears on author pages after at least one article is published. Your handle remains unchanged.</p>
    {notice === "invalid" && <p role="alert" className="error">Check the name, biography and approved avatar URL.</p>}
    {notice === "saved" && <p role="status" className="notice">Author profile updated.</p>}
    <div className="panel"><form className="form editorialForm" action={saveEditorialProfile}>
      <label htmlFor="public-handle">Public handle</label><input id="public-handle" value={profile.handle} readOnly />
      <label htmlFor="display-name">Public display name (optional)</label><input id="display-name" name="displayName" maxLength={80} defaultValue={profile.displayName ?? ""} />
      <label htmlFor="author-bio">Author biography (up to 1,000 characters)</label><textarea id="author-bio" name="bio" maxLength={1000} rows={7} defaultValue={profile.bio ?? ""} />
      <label htmlFor="avatar-url">Avatar image URL (approved HTTPS host, optional)</label><input id="avatar-url" name="avatarUrl" defaultValue={profile.avatarUrl ?? ""} />
      <button>Save author profile</button>
    </form></div>
    <p><Link href={`/authors/${profile.handle}`}>View public author page (visible after publishing) →</Link></p>
  </div>;
}
