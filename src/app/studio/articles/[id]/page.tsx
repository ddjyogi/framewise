import Link from "next/link";
import { notFound } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { filmWhere } from "@/lib/film";
import { canEditDraft, canEditEditorial, canReschedule, canWriteEditorial } from "@/lib/editorial";
import { ArticleContent } from "@/components/article-content";
import { PublicationTimeField } from "@/components/publication-time-field";
import { addEditorialMedia } from "../../actions";
import { EditorialForm } from "@/components/editorial-form";
import { saveEditorial, transitionEditorial } from "../../actions";

const messages: Record<string, string> = {
  created: "Draft created.",
  saved: "Draft changes saved.",
  transitioned: "Editorial status updated.",
  rescheduled: "Publication schedule updated.",
  invalid: "Check the editorial content and required fields.",
  conflict: "This article changed while you were editing it. Reload and try again.",
  "invalid-state": "This action is not available in the current state.",
  "invalid-date":
    "Use a valid future UTC timestamp such as 2027-01-10T14:00:00Z, or leave the field blank for immediate publishing.",
  "reason-required": "Explain the requested changes in at least 10 characters.",
  "approval-conflict":
    "An author cannot approve their own article. Admins may override with a documented reason of at least 15 characters.",
  "invalid-media": "Choose an approved HTTPS image or YouTube URL with descriptive text.",
  "media-added": "Media added to the article library. Insert its token in your draft and save.",
  "media-limit": "The 50 media-item limit has been reached.",
};

export default async function EditorialWorkspace({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const user = await currentUser();
  if (!user || !canWriteEditorial(user.role)) notFound();
  const { id } = await params;
  const { notice } = await searchParams;
  const article = await db.editorialArticle.findUnique({
    where: { id },
    include: {
      author: { select: { handle: true } },
      editor: { select: { handle: true } },
      work: { select: { title: true, slug: true, releaseYear: true } },
      media: { orderBy: { createdAt: "asc" } },
      revisions: { orderBy: { version: "desc" }, take: 20 },
      events: { orderBy: { createdAt: "desc" }, take: 30, include: { actor: { select: { handle: true } } } },
    },
  });
  if (!article || (article.authorId !== user.id && !canEditEditorial(user.role))) notFound();
  const editor = canEditEditorial(user.role);
  const isAuthor = article.authorId === user.id;
  const canSave = isAuthor && canEditDraft(article.status);
  const movies = canSave
    ? await db.work.findMany({
        where: filmWhere(),
        select: { id: true, title: true, releaseYear: true },
        orderBy: { title: "asc" },
        take: 250,
      })
    : [];
  if (canSave && article.workId && !movies.some((movie) => movie.id === article.workId) && article.work) {
    movies.push({ id: article.workId, title: article.work.title, releaseYear: article.work.releaseYear });
  }

  return (
    <div className="container">
      <Link href="/studio">← Editorial workspace</Link>
      <div className="eyebrow">
        {article.type} · {article.status.replaceAll("_", " ")} · Revision {article.version}
      </div>
      <h1>{article.title}</h1>
      <p>
        <Link href={`/studio/articles/${article.id}/preview`}>Preview saved version →</Link>
      </p>
      <p className="muted">
        Written by @{article.author.handle}
        {article.editor ? ` · Editor @${article.editor.handle}` : ""}
        {article.work ? ` · ${article.work.title}` : ""}
      </p>
      {notice && messages[notice] && (
        <p className="notice" role="status">
          {messages[notice]}
        </p>
      )}
      {article.status === "PUBLISHED" && (
        <p className="notice">
          {article.publishAt && article.publishAt > new Date() ? (
            `Scheduled for ${article.publishAt.toISOString()} (UTC)`
          ) : (
            <Link href={`/reviews/${article.slug}`}>This article is public. Read published article →</Link>
          )}
        </p>
      )}
      {canSave && (
        <section className="panel">
          <h2>Edit draft</h2>
          <EditorialForm
            article={article}
            movies={movies}
            media={article.media}
            action={saveEditorial.bind(null, id)}
          />
        </section>
      )}
      {!canSave && (
        <section className="panel">
          <h2>Read-only version</h2>
          <p>{article.excerpt}</p>
          <ArticleContent body={article.body} media={article.media} />
          {article.score !== null && <p className="score">Editorial score: {article.score}/10</p>}
        </section>
      )}

      {canSave && (
        <section className="panel">
          <h2>Media library (approved remote URLs)</h2>
          <p className="muted">
            Attach a hosted image or YouTube video to your draft, then use Insert into article above. Media records
            remain immutable so older revisions can still render.
          </p>
          <form className="form" action={addEditorialMedia.bind(null, id)}>
            <label htmlFor="media-kind">Media type</label>
            <select id="media-kind" name="kind">
              <option value="IMAGE">Hosted image</option>
              <option value="VIDEO">YouTube video</option>
            </select>
            <label htmlFor="media-url">Media URL</label>
            <input
              id="media-url"
              name="url"
              required
              placeholder="https://image.tmdb.org/t/p/original/... or a YouTube link"
            />
            <label htmlFor="media-alt">Descriptive text / video title</label>
            <input id="media-alt" name="altText" required minLength={5} maxLength={160} />
            <label htmlFor="media-caption">Caption (optional)</label>
            <input id="media-caption" name="caption" maxLength={250} />
            <label htmlFor="media-credit">Creator or source credit (optional)</label>
            <input id="media-credit" name="credit" maxLength={150} />
            <button>Add media reference</button>
          </form>
          {article.media.length > 0 && (
            <div className="mediaInsertList">
              {article.media.map((m) => (
                <p key={m.id}>
                  <strong>{m.kind}</strong> — {m.altText} <code>{`[media:${m.id}]`}</code>
                </p>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="panel">
        <h2>Editorial workflow</h2>
        {isAuthor && canEditDraft(article.status) && (
          <form action={transitionEditorial.bind(null, id)} className="form">
            <input type="hidden" name="version" value={article.version} />
            <input type="hidden" name="action" value="SUBMIT" />
            <button>Submit for editorial review</button>
          </form>
        )}
        {editor && article.status === "IN_REVIEW" && (
          <div className="editorialControls">
            <form action={transitionEditorial.bind(null, id)} className="form">
              <input type="hidden" name="version" value={article.version} />
              <input type="hidden" name="action" value="REQUEST_CHANGES" />
              <label htmlFor="changes-note">Required changes</label>
              <textarea name="note" id="changes-note" minLength={10} maxLength={1000} required />
              <button className="secondaryButton">Request changes</button>
            </form>
            {(!isAuthor || user.role === "ADMIN") && (
              <form action={transitionEditorial.bind(null, id)} className="form">
                <input type="hidden" name="version" value={article.version} />
                <input type="hidden" name="action" value="APPROVE" />
                {isAuthor && (
                  <>
                    <p className="muted">
                      Admin self-approval override requires an explanation; contributors and editors cannot approve
                      their own submissions.
                    </p>
                    <label htmlFor="approve-note">Override explanation</label>
                    <textarea id="approve-note" name="note" minLength={15} maxLength={1000} required />
                  </>
                )}
                <button>Approve article</button>
              </form>
            )}
          </div>
        )}
        {editor && article.status === "APPROVED" && (
          <form action={transitionEditorial.bind(null, id)} className="form">
            <input type="hidden" name="version" value={article.version} />
            <input type="hidden" name="action" value="PUBLISH" />
            <PublicationTimeField />
            <button>Publish or schedule</button>
          </form>
        )}
        {editor && canReschedule(article.status, article.publishAt) && (
          <form action={transitionEditorial.bind(null, id)} className="form">
            <h3>Change scheduled publication time</h3>
            <input type="hidden" name="version" value={article.version} />
            <input type="hidden" name="action" value="RESCHEDULE" />
            <PublicationTimeField initial={article.publishAt?.toISOString().replace(/\.\d{3}Z$/, "Z")} />
            <button className="secondaryButton">Update schedule</button>
          </form>
        )}
        {editor && article.status === "PUBLISHED" && (
          <form action={transitionEditorial.bind(null, id)} className="form">
            <input type="hidden" name="version" value={article.version} />
            <input type="hidden" name="action" value="ARCHIVE" />
            <button className="secondaryButton">Archive publication</button>
          </form>
        )}
        {article.status === "ARCHIVED" && (
          <p className="muted">Archived articles are not public and cannot be changed in M3.</p>
        )}
      </section>

      <section className="panel">
        <h2>Content revisions</h2>
        <p className="muted">Immutable snapshots of the original and each successful content edit.</p>
        {article.revisions.map((r) => (
          <details key={r.id} className="revision">
            <summary>
              Version {r.version} · {r.createdAt.toLocaleString("en-CA")}
            </summary>
            <h3>{r.title}</h3>
            <p>{r.excerpt}</p>
            <ArticleContent body={r.body} media={article.media} />
            {r.score !== null && <p>Score: {r.score}/10</p>}
          </details>
        ))}
      </section>
      <section className="panel">
        <h2>Audit events</h2>
        {article.events.map((e) => (
          <p key={e.id} className="auditRow">
            <strong>{e.action}</strong> · @{e.actor.handle} · {e.createdAt.toLocaleString("en-CA")} ·{" "}
            {e.fromStatus ?? "NEW"} → {e.toStatus}
            {e.note ? <span className="muted"> · {e.note}</span> : null}
          </p>
        ))}
      </section>
    </div>
  );
}
