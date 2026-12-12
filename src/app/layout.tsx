import "@fontsource-variable/inter/wght.css";
import "./globals.css";
import "./theme.css";
import Link from "next/link";
import { currentUser } from "@/lib/auth";
import type { Metadata } from "next";
import { indexingOrigin } from "@/lib/launch-seo";
import { SiteHeader } from "@/components/site-header";
import { requestTheme } from "@/lib/theme-server";

export function generateMetadata(): Metadata {
  const origin = indexingOrigin();
  const title = "FRAMEWISE — Watch Closer";
  const description = "Discover films and books, write thoughtful reviews, and curate what to watch or read.";
  return {
    title, description,
    ...(origin ? { metadataBase: new URL(origin) } : {}),
    robots: origin ? { index: true, follow: true } : { index: false, follow: false },
    openGraph: { title, description, type: "website", siteName: "FRAMEWISE" },
    twitter: { card: "summary", title, description },
  };
}

export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  // Rendered on the server, so the page arrives in the chosen theme with no flash.
  const theme = await requestTheme(user);
  return (
    <html lang="en" data-theme={theme}>
      <body>
        <a className="skipLink" href="#main-content">Skip to main content</a>
        <SiteHeader user={user} theme={theme} />
        <main id="main-content" tabIndex={-1}>{children}</main>
        <footer>
          FRAMEWISE · Independent film and book perspectives
          <div className="tmdbNotice">This product uses the TMDB API but is not endorsed or certified by TMDB. <a href="https://www.themoviedb.org" target="_blank" rel="noreferrer">TMDB</a> · <Link href="/about">About &amp; credits</Link> · <Link href="/privacy">Privacy</Link> · <Link href="/terms">Test terms</Link></div>
        </footer>
      </body>
    </html>
  );
}
