// Server-side validation shared with the editor preview. All embedded media is referenced
// through EditorialMedia records; raw HTML is never interpreted as trusted markup.
export type EditorialKind = "IMAGE" | "VIDEO";

// Keep the validated discriminant narrow enough for Prisma's EditorialMediaKind.
// An explicit result type prevents TypeScript from widening object properties to string.
export type ParsedMediaForm = {
  kind: EditorialKind;
  url: string;
  altText: string;
  caption: string | null;
  credit: string | null;
};

const builtInImageHosts = new Set(["image.tmdb.org", "images.unsplash.com", "upload.wikimedia.org"]);

export function safeExternalLink(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username || url.password || !url.hostname || value.length > 2048) return null;
    if (url.port && url.port !== "443") return null;
    return url.toString();
  } catch { return null; }
}

// Optionally add exact trusted CDN hostnames via FRAMEWISE_IMAGE_HOSTS="media.example.com,cdn.example.com".
export function safeEditorialImageUrl(value: string, extraHosts = process.env.FRAMEWISE_IMAGE_HOSTS ?? ""): string | null {
  const normalized = safeExternalLink(value);
  if (!normalized) return null;
  const url = new URL(normalized);
  const custom = extraHosts.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (!builtInImageHosts.has(url.hostname) && !custom.includes(url.hostname)) return null;
  if (url.hostname === "image.tmdb.org" && !url.pathname.startsWith("/t/p/")) return null;
  if (url.hostname === "upload.wikimedia.org" && !url.pathname.startsWith("/wikipedia/")) return null;
  return normalized;
}

export function safeEditorialVideoUrl(value: string): string | null {
  const normalized = safeExternalLink(value);
  if (!normalized) return null;
  const url = new URL(normalized);
  const host = url.hostname.toLowerCase();
  let id: string | null = null;
  if (host === "youtu.be") {
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts.length === 1) id = parts[0];
  } else if (["youtube.com", "www.youtube.com", "m.youtube.com", "www.youtube-nocookie.com"].includes(host)) {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else if (/^\/(?:embed|shorts)\/[A-Za-z0-9_-]{11}\/?$/.test(url.pathname)) id = url.pathname.split("/")[2];
  }
  if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
  return `https://www.youtube-nocookie.com/embed/${id}`;
}

export function normalizedMediaUrl(kind: EditorialKind, value: string): string | null {
  return kind === "IMAGE" ? safeEditorialImageUrl(value) : safeEditorialVideoUrl(value);
}

export function parseMediaForm(form: FormData): ParsedMediaForm | null {
  const kind = form.get("kind");
  const originalUrl = form.get("url");
  const originalAlt = form.get("altText");
  const originalCaption = form.get("caption");
  const originalCredit = form.get("credit");
  if (kind !== "IMAGE" && kind !== "VIDEO") return null;
  if (typeof originalUrl !== "string" || typeof originalAlt !== "string" || typeof originalCaption !== "string" || typeof originalCredit !== "string") return null;
  const url = normalizedMediaUrl(kind, originalUrl);
  const altText = originalAlt.trim();
  const caption = originalCaption.trim();
  const credit = originalCredit.trim();
  if (!url || altText.length < 5 || altText.length > 160 || caption.length > 250 || credit.length > 150) return null;
  return { kind, url, altText, caption: caption || null, credit: credit || null };
}
