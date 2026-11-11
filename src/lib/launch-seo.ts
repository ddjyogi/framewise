/** Public indexing is disabled until an owner-controlled HTTPS hostname is explicitly activated. */
const RESERVED_SUFFIXES = [".local", ".localhost", ".test", ".invalid", ".example", ".internal", ".example.com", ".example.org", ".example.net"];

export function canonicalOrigin(env: Record<string, string | undefined> = process.env): string | null {
  const raw = env.FRAMEWISE_PUBLIC_SITE_URL?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    if (/^https:\/\/[^/]+:443(?:\/|$)/i.test(raw) || url.protocol !== "https:" || url.username || url.password || url.port || url.search || url.hash || url.pathname !== "/") return null;
    if (host === "localhost" || host === "example.com" || host === "example.org" || host === "example.net") return null;
    if (!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(host)) return null;
    if (RESERVED_SUFFIXES.some((suffix) => host.endsWith(suffix))) return null;
    return `https://${host}`;
  } catch { return null; }
}

export function indexingOrigin(env: Record<string, string | undefined> = process.env): string | null {
  return env.FRAMEWISE_INDEXING_ENABLED === "true" ? canonicalOrigin(env) : null;
}

/** Only catalogue and public editorial paths may be advertised. */
export function safePublicPath(kind: "movie" | "book" | "article" | "author", slug: string): string | null {
  if (!/^[a-z0-9][a-z0-9_-]{0,127}$/.test(slug)) return null;
  const prefix = kind === "movie" ? "/movies" : kind === "book" ? "/books" : kind === "article" ? "/reviews" : "/authors";
  return `${prefix}/${encodeURIComponent(slug)}`;
}
