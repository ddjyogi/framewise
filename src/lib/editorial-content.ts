export type EditorialMediaRef = {
  id: string;
  kind: "IMAGE" | "VIDEO";
  url: string;
  altText: string;
  caption: string | null;
  credit: string | null;
};

export type ArticleBlock =
  | { type: "heading"; level: number; content: string }
  | { type: "paragraph"; content: string }
  | { type: "quote"; content: string }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "media"; id: string };

const mediaPattern = /^\[media:([a-z0-9]{15,40})\]$/i;
function isSpecial(line: string) {
  return /^#{1,3}\s|^>\s|^[-*]\s|^\d+\.\s/.test(line) || mediaPattern.test(line.trim());
}

// Conservative Markdown subset: no HTML parsing, no executable markup, no remote image syntax.
export function parseArticleBlocks(markdown: string): ArticleBlock[] {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const blocks: ArticleBlock[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) { i++; continue; }
    const media = mediaPattern.exec(line);
    if (media) { blocks.push({ type: "media", id: media[1] }); i++; continue; }
    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    if (heading) { blocks.push({ type: "heading", level: heading[1].length, content: heading[2] }); i++; continue; }
    if (line.startsWith("> ")) {
      const text: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("> ")) text.push(lines[i++].trim().slice(2));
      blocks.push({ type: "quote", content: text.join(" ") }); continue;
    }
    const ordered = /^\d+\.\s/.test(line);
    const unordered = /^[-*]\s/.test(line);
    if (ordered || unordered) {
      const marker = ordered ? /^\d+\.\s+/ : /^[-*]\s+/;
      const items: string[] = [];
      while (i < lines.length && marker.test(lines[i].trim())) items.push(lines[i++].trim().replace(marker, ""));
      blocks.push({ type: "list", ordered, items }); continue;
    }
    const content: string[] = [line];
    i++;
    while (i < lines.length && lines[i].trim() && !isSpecial(lines[i].trim())) content.push(lines[i++].trim());
    blocks.push({ type: "paragraph", content: content.join("\n") });
  }
  return blocks;
}
