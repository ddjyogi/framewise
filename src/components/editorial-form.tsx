"use client";

import { useRef, useState } from "react";
import type { EditorialArticle } from "@prisma/client";
import type { EditorialMediaRef } from "@/lib/editorial-content";
import { ArticleContent } from "@/components/article-content";

type MovieOption = { id: string; title: string; releaseYear: number | null };
type Fields = Pick<EditorialArticle, "title" | "excerpt" | "body" | "type" | "workId" | "score" | "containsSpoilers" | "version" | "seoTitle" | "seoDescription" | "coverUrl" | "coverAlt" | "coverCredit">;

export function EditorialForm({ action, article, movies, media = [] }: {
  action: (form: FormData) => Promise<void>;
  article?: Fields;
  movies: MovieOption[];
  media?: EditorialMediaRef[];
}) {
  const [body, setBody] = useState(article?.body ?? "");
  const [preview, setPreview] = useState(false);
  const editor = useRef<HTMLTextAreaElement>(null);

  function insert(before: string, after = "", defaultText = "text") {
    const field = editor.current;
    const start = field?.selectionStart ?? body.length;
    const end = field?.selectionEnd ?? body.length;
    const selection = body.slice(start, end) || defaultText;
    const next = body.slice(0, start) + before + selection + after + body.slice(end);
    setBody(next);
    requestAnimationFrame(() => {
      field?.focus();
      field?.setSelectionRange(start + before.length, start + before.length + selection.length);
    });
  }
  function insertAsset(id: string) {
    const field = editor.current;
    const start = field?.selectionStart ?? body.length;
    setBody(body.slice(0, start) + `\n\n[media:${id}]\n\n` + body.slice(start));
    requestAnimationFrame(() => field?.focus());
  }

  return <form className="form editorialForm" action={action}>
    {article && <input type="hidden" name="version" value={article.version} />}
    <label htmlFor="article-title">Headline</label>
    <input id="article-title" name="title" required minLength={8} maxLength={150} defaultValue={article?.title} placeholder="An original, considered headline" />
    <label htmlFor="article-type">Article type</label>
    <select id="article-type" name="type" defaultValue={article?.type ?? "REVIEW"}>
      <option value="REVIEW">Scored movie review</option><option value="FEATURE">Film essay / feature (unscored)</option>
    </select>
    <label htmlFor="article-movie">Associated movie (required for reviews)</label>
    <select id="article-movie" name="movieId" defaultValue={article?.workId ?? ""}>
      <option value="">No movie — features only</option>
      {movies.map((movie) => <option key={movie.id} value={movie.id}>{movie.title} ({movie.releaseYear})</option>)}
    </select>
    <label htmlFor="article-score">Editorial score from 1–10 (required for reviews; blank for features)</label>
    <select id="article-score" name="score" defaultValue={article?.score ?? ""}>
      <option value="">No score</option>
      {Array.from({ length: 10 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}/10</option>)}
    </select>
    <label htmlFor="article-excerpt">Summary (20–350 characters)</label>
    <textarea id="article-excerpt" name="excerpt" required minLength={20} maxLength={350} defaultValue={article?.excerpt} rows={3} />

    <div className="editorHeader"><label htmlFor="article-body">Article (80–30,000 characters, Markdown)</label>
      <button type="button" className="secondaryButton" onClick={() => setPreview(!preview)}>{preview ? "Show editor" : "Preview formatting"}</button>
    </div>
    <div className="markdownToolbar" role="toolbar" aria-label="Article formatting">
      <button type="button" onClick={() => insert("**", "**", "bold text")}>Bold</button>
      <button type="button" onClick={() => insert("*", "*", "emphasized text")}>Italic</button>
      <button type="button" onClick={() => insert("\n## ", "", "Section title")}>Heading</button>
      <button type="button" onClick={() => insert("\n- ", "", "List item")}>List</button>
      <button type="button" onClick={() => insert("[", "](https://example.com)", "link title")}>Link</button>
      <button type="button" onClick={() => insert("\n> ", "", "Quoted text")}>Quote</button>
    </div>
    <textarea ref={editor} id="article-body" name="body" required minLength={80} maxLength={30000} rows={18} value={body} onChange={(event) => setBody(event.target.value)} aria-describedby="body-help" />
    <p className="muted" id="body-help">Supports headings, bold, italics, lists, quotes, code, and HTTPS links. Raw HTML is shown as text. Insert library media as [media:id].</p>
    <p className="muted">{body.length.toLocaleString("en-CA")} / 30,000 characters</p>
    {media.length > 0 && <div className="mediaInsertList"><strong>Insert a media item</strong>
      {media.map((item) => <div key={item.id} className="mediaInsertRow"><span>{item.kind === "IMAGE" ? "Image" : "Video"}: {item.altText}</span><button type="button" className="secondaryButton" onClick={() => insertAsset(item.id)}>Insert into article</button></div>)}
    </div>}
    {preview && <section className="editorPreview" aria-label="Live article preview"><h3>Live preview (unsaved)</h3><ArticleContent body={body} media={media} /></section>}

    <details className="formDetails" open><summary><strong>Cover image and search visibility</strong></summary>
      <label htmlFor="cover-url">Cover image URL (approved HTTPS host, optional)</label>
      <input id="cover-url" name="coverUrl" defaultValue={article?.coverUrl ?? ""} placeholder="https://image.tmdb.org/t/p/original/..." />
      <label htmlFor="cover-alt">Cover image alternative text (required if cover is provided)</label>
      <input id="cover-alt" name="coverAlt" maxLength={160} defaultValue={article?.coverAlt ?? ""} />
      <label htmlFor="cover-credit">Cover credit (optional)</label>
      <input id="cover-credit" name="coverCredit" maxLength={150} defaultValue={article?.coverCredit ?? ""} />
      <label htmlFor="seo-title">Search title (optional, max 70 characters)</label>
      <input id="seo-title" name="seoTitle" maxLength={70} defaultValue={article?.seoTitle ?? ""} placeholder="Defaults to the headline" />
      <label htmlFor="seo-description">Search description (optional, 30–160 characters)</label>
      <textarea id="seo-description" name="seoDescription" minLength={30} maxLength={160} rows={3} defaultValue={article?.seoDescription ?? ""} placeholder="Defaults to the summary" />
      <p className="muted">Search snippets are available only after approval and publication. Use images you have permission to publish.</p>
    </details>
    <label className="checkbox"><input type="checkbox" name="containsSpoilers" defaultChecked={article?.containsSpoilers ?? false} />Contains spoilers</label>
    <p className="muted">Save is available only while an article is in Draft or Changes Requested. Published content stays immutable.</p>
    <button type="submit">{article ? "Save draft changes" : "Create draft"}</button>
  </form>;
}
