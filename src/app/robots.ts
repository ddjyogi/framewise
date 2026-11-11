import type { MetadataRoute } from "next";
import { indexingOrigin } from "@/lib/launch-seo";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const origin = indexingOrigin();
  if (!origin) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api", "/login", "/signup", "/me", "/studio", "/watchlist", "/bookshelf"] },
    sitemap: `${origin}/sitemap.xml`,
  };
}
