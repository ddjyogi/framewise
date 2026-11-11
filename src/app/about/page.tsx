import Link from "next/link";
import Image from "next/image";

// Unmodified TMDB v2 logo, originally published by TMDB and archived on Wikimedia Commons.
// Its current inclusion in TMDB's approved brand kit must be reconfirmed before public launch.
const tmdbLogo = "https://upload.wikimedia.org/wikipedia/commons/8/89/Tmdb.new.logo.svg";

export default function About() {
  return (
    <div className="container">
      <div className="eyebrow">About &amp; credits</div>
      <h1>About FRAMEWISE</h1>
      <p>
        FRAMEWISE brings independent movie criticism together with member reviews, ratings, and personal film
        collections.
      </p>
      <section className="tmdbCredits" aria-labelledby="tmdb-credits-heading">
        <h2 id="tmdb-credits-heading">Movie metadata and attribution</h2>
        <a
          className="tmdbBrand"
          href="https://www.themoviedb.org"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="The Movie Database (TMDB) — official website"
        >
          <Image src={tmdbLogo} alt="The Movie Database (TMDB) logo" width={144} height={104} unoptimized />
        </a>
        <p className="tmdbRequiredNotice">This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
        <p>
          Movie metadata and some artwork come from{" "}
          <a href="https://www.themoviedb.org" target="_blank" rel="noopener noreferrer">
            The Movie Database (TMDB)
          </a>
          . Member reviews, member ratings and FRAMEWISE editorial scores are independent of TMDB.
        </p>
        <p className="tmdbLicenseNote">
          TMDB logo: original artwork by Travis Bell, reproduced unmodified from{" "}
          <a href="https://commons.wikimedia.org/wiki/File:Tmdb.new.logo.svg" target="_blank" rel="noopener noreferrer">
            Wikimedia Commons
          </a>{" "}
          (
          <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">
            CC BY-SA 4.0
          </a>
          ). See{" "}
          <a href="https://www.themoviedb.org/about/logos-attribution" target="_blank" rel="noopener noreferrer">
            TMDB&apos;s official brand assets
          </a>
          . Reconfirm that this variant remains approved and verify applicable API/commercial licensing before public
          launch.
        </p>
      </section>
      <p>
        <Link href="/movies">Browse the catalogue</Link>
      </p>
    </div>
  );
}
