import Link from "next/link";
import { notFound } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { canEditEditorial, canWriteEditorial } from "@/lib/editorial";

export default async function StudioPage() {
  const user = await currentUser();
  if (!user || !canWriteEditorial(user.role)) notFound();
  const editor = canEditEditorial(user.role);
  const articles = await db.editorialArticle.findMany({
    where: editor ? undefined : { authorId: user.id },
    include: { author: { select: { handle: true } }, movie: { select: { title: true } } },
    orderBy: { updatedAt: "desc" }, take: 100,
  });
  return <div className="container">
    <div className="eyebrow">FRAMEWISE Editorial Studio</div>
    <h1>Editorial workspace</h1>
    <p className="muted">{editor ? "Review, approve and publish contributor submissions." : "Write and submit original film criticism for editorial review."}</p>
    <div className="studioActions"><Link href="/studio/new" className="button">New article</Link> <Link href="/studio/profile" className="secondaryButton button">Edit author profile</Link></div>
    <div className="panel"><h2>{editor ? "All submissions" : "My submissions"}</h2>
      {articles.length === 0 && <p className="muted">No articles yet.</p>}
      <div className="curationList">{articles.map((a) => <div key={a.id} className="curationRow">
        <div><Link href={`/studio/articles/${a.id}`}><strong>{a.title}</strong></Link>
          <p className="muted">{a.status.replaceAll("_", " ")} · {a.type} · @{a.author.handle}{a.movie ? ` · ${a.movie.title}` : ""} · v{a.version}</p></div>
        <Link className="secondaryButton button" href={`/studio/articles/${a.id}`} aria-label={`Open ${a.title}`}>Open</Link>
      </div>)}</div>
    </div>
  </div>;
}
