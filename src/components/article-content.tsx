import Image from "next/image";
import { parseArticleBlocks, type EditorialMediaRef } from "@/lib/editorial-content";
import { safeExternalLink, safeEditorialVideoUrl } from "@/lib/editorial-media";

// The rendered result is built from React text nodes, never from dangerouslySetInnerHTML.
const inlinePattern = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|`[^`\n]+`|\[[^\]\n]+\]\([^()\n]+\))/g;

function inlineText(raw: string) {
  const parts = raw.split(inlinePattern);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("*") && part.endsWith("*")) return <em key={i}>{part.slice(1, -1)}</em>;
    if (part.startsWith("`") && part.endsWith("`")) return <code key={i}>{part.slice(1, -1)}</code>;
    const link = /^\[([^\]\n]+)\]\(([^()\n]+)\)$/.exec(part);
    if (link) {
      const url = safeExternalLink(link[2]);
      return url ? <a key={i} href={url} rel="noopener noreferrer" target="_blank">{link[1]}</a> : <span key={i}>{link[1]}</span>;
    }
    return <span key={i}>{part}</span>;
  });
}

function MediaElement({ item }: { item: EditorialMediaRef }) {
  const url = item.kind === "IMAGE" ? safeExternalLink(item.url) : safeEditorialVideoUrl(item.url);
  if (!url) return null;
  return <figure className="editorialMedia">
    {item.kind === "IMAGE" ? <Image unoptimized src={url} alt={item.altText} width={1100} height={630} /> :
      <div className="videoFrame"><iframe src={url} loading="lazy" title={item.altText} referrerPolicy="strict-origin-when-cross-origin" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowFullScreen /></div>}
    {(item.caption || item.credit) && <figcaption>{item.caption}{item.caption && item.credit ? " · " : ""}{item.credit ? `Credit: ${item.credit}` : ""}</figcaption>}
  </figure>;
}

export function ArticleContent({ body, media = [] }: { body: string; media?: EditorialMediaRef[] }) {
  const available = new Map(media.map((item) => [item.id, item]));
  const blocks = parseArticleBlocks(body);
  return <div className="richArticleBody">
    {blocks.map((block, i) => {
      switch (block.type) {
        case "heading": return block.level === 1 ? <h2 key={i}>{inlineText(block.content)}</h2> : block.level === 2 ? <h3 key={i}>{inlineText(block.content)}</h3> : <h4 key={i}>{inlineText(block.content)}</h4>;
        case "quote": return <blockquote key={i}>{inlineText(block.content)}</blockquote>;
        case "list": return block.ordered ? <ol key={i}>{block.items.map((s, j) => <li key={j}>{inlineText(s)}</li>)}</ol> : <ul key={i}>{block.items.map((s, j) => <li key={j}>{inlineText(s)}</li>)}</ul>;
        case "media": {
          const item = available.get(block.id);
          return item ? <MediaElement key={i} item={item} /> : null;
        }
        case "paragraph": return <p key={i}>{block.content.split("\n").map((line, j) => <span key={j}>{j > 0 && <br />}{inlineText(line)}</span>)}</p>;
      }
    })}
  </div>;
}
