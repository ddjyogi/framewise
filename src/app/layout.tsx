import "./globals.css";
import Link from "next/link";
import { currentUser, canModerate } from "@/lib/auth";
import { logout } from "./actions";
import { canWriteEditorial } from "@/lib/editorial";
import type { Metadata } from "next";
import { indexingOrigin } from "@/lib/launch-seo";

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
  return (
    <html lang="en">
      <body>
        <a className="skipLink" href="#main-content">Skip to main content</a>
        <header className="header">
          <Link className="brand" href="/">FRAMEWISE<span>.</span></Link>
          <nav aria-label="Main navigation">
            <Link href="/movies">Movies</Link>
            <Link href="/books">Books</Link>
            <Link href="/books/community">Book reviews</Link>
            <Link href="/discover">Discover</Link>
            <Link href="/genres">Genres</Link>
            <Link href="/reviews">Editorial</Link>
            {user && canWriteEditorial(user.role) && <Link href="/studio">Studio</Link>}
            {user?.role === "ADMIN" && <Link href="/admin/curation">Editor picks</Link>}
            {user?.role === "ADMIN" && <Link href="/admin/catalog">Import movies</Link>}
            {user && canModerate(user.role) && <Link href="/admin/books">Manage books</Link>}
            <Link href="/watchlist">Watchlist</Link>
            <Link href="/bookshelf">Bookshelf</Link>
            {user && <Link href="/me">My activity</Link>}
            {user && canModerate(user.role) && <Link href="/admin/moderation">Moderation</Link>}
          </nav>
          <div className="account">
            {user ? <><span>@{user.handle}</span><form action={logout}><button className="textButton">Sign out</button></form></>
              : <><Link href="/login">Sign in</Link><Link className="button small" href="/signup">Join</Link></>}
          </div>
        </header>
        <main id="main-content" tabIndex={-1}>{children}</main>
        <footer>
          FRAMEWISE · Independent film and book perspectives
          <div className="tmdbNotice">This product uses the TMDB API but is not endorsed or certified by TMDB. <a href="https://www.themoviedb.org" target="_blank" rel="noreferrer">TMDB</a> · <Link href="/about">About &amp; credits</Link></div>
        </footer>
      </body>
    </html>
  );
}
