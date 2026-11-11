import Link from "next/link";
import Image from "next/image";
import { discoverLocal } from "@/lib/discovery-data";
import { db } from "@/lib/db";
import { publishedEditorialWhere } from "@/lib/editorial";
import { MovieCard } from "@/components/movie-card";
import { publicEditorialExcerpt } from "@/lib/editorial-discovery";

export const dynamic = "force-dynamic";

export default async function Home() {
  const local = await discoverLocal();
  const latestBooks = await db.book.findMany({
    orderBy: { createdAt: "desc" },
    take: 4,
    select: { id: true, slug: true, title: true, authorNames: true },
  });
  const editorial = await db.editorialArticle.findMany({
    where: publishedEditorialWhere(),
    orderBy: { publishAt: "desc" },
    take: 3,
    include: { author: { select: { handle: true } } },
  });
  const feature = local.editorPicks.find((m) => m.backdropUrl) ?? local.recentlyAdded.find((m) => m.backdropUrl);
  return (
    <>
      <section className="hero heroCinema">
        {feature?.backdropUrl && (
          <Image src={feature.backdropUrl} fill priority sizes="100vw" alt="" className="heroImage" />
        )}
        <div className="heroShade" />
        <div className="container heroContent">
          <div className="eyebrow">Cinema is better when we talk about it</div>
          <h1>
            Watch closer.
            <br />
            Think deeper.
          </h1>
          <p>
            Find films that stay with you. Explore thoughtful perspectives, discover world cinema, and share your own.
          </p>
          <div className="row">
            <Link className="button" href="/discover">
              Discover films
            </Link>
            <Link className="secondaryButton button" href="/books">
              Explore books
            </Link>
          </div>
          {feature && (
            <p className="heroFeatured">
              In focus: <Link href={`/movies/${feature.slug}`}>{feature.title}</Link>
            </p>
          )}
        </div>
      </section>
      <div className="container">
        <section className="discoverySection">
          <div className="discoverySectionHeader">
            <div>
              <div className="eyebrow">FRAMEWISE for readers</div>
              <h2>Books &amp; reviews</h2>
            </div>
            <Link href="/books">Browse books →</Link>
          </div>
          <p className="muted">
            Read thoughtful book reviews, rate books from 1 to 10, and build a private reading shelf.
          </p>
          {latestBooks.length > 0 && (
            <div className="grid">
              {latestBooks.map((book) => (
                <article className="card" key={book.id}>
                  <div className="cardBody">
                    <h3>
                      <Link href={`/books/${book.slug}`}>{book.title}</Link>
                    </h3>
                    <p className="muted">By {book.authorNames.join(", ")}</p>
                    <Link href={`/books/${book.slug}`}>See book reviews →</Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
        {editorial.length > 0 && (
          <section className="discoverySection">
            <div className="discoverySectionHeader">
              <div>
                <div className="eyebrow">Independent criticism</div>
                <h2>From FRAMEWISE Editorial</h2>
              </div>
              <Link href="/reviews">All articles →</Link>
            </div>
            <div className="editorialGrid">
              {editorial.map((article) => (
                <article key={article.id} className="panel editorialTeaser">
                  <div className="tag">{article.type === "REVIEW" ? "Editorial review" : "Film feature"}</div>
                  <h3>
                    <Link href={`/reviews/${article.slug}`}>{article.title}</Link>
                  </h3>
                  <p>{publicEditorialExcerpt(article)}</p>
                  <p className="muted">
                    By @{article.author.handle}
                    {article.score !== null ? ` · Editorial ${article.score}/10` : ""}
                  </p>
                </article>
              ))}
            </div>
          </section>
        )}
        {local.editorPicks.length > 0 && (
          <section className="discoverySection">
            <div className="discoverySectionHeader">
              <div>
                <div className="eyebrow">Chosen for the spotlight</div>
                <h2>Editor&apos;s picks</h2>
              </div>
              <Link href="/discover">Explore all →</Link>
            </div>
            <div className="grid">
              {local.editorPicks.slice(0, 4).map((movie) => (
                <MovieCard movie={movie} key={movie.id} />
              ))}
            </div>
          </section>
        )}
        {local.trending.length > 0 && (
          <section className="discoverySection">
            <div className="discoverySectionHeader">
              <div>
                <div className="eyebrow">Community activity · Past 30 days</div>
                <h2>Trending on FRAMEWISE</h2>
              </div>
              <Link href="/discover">Explore all →</Link>
            </div>
            <div className="grid">
              {local.trending.slice(0, 4).map((movie) => (
                <MovieCard movie={movie} key={movie.id} />
              ))}
            </div>
          </section>
        )}
        <section className="discoverySection">
          <div className="discoverySectionHeader">
            <div>
              <div className="eyebrow">Fresh to our catalogue</div>
              <h2>Recently added</h2>
            </div>
            <Link href="/movies?sort=recent">View catalogue →</Link>
          </div>
          <div className="grid">
            {local.recentlyAdded.slice(0, 4).map((movie) => (
              <MovieCard movie={movie} key={movie.id} />
            ))}
          </div>
        </section>
        <section className="discoverBanner">
          <div>
            <div className="eyebrow">Beyond borders</div>
            <h2>Stories from every corner of the world.</h2>
            <p className="muted">
              Discover films by language, country, and genre using TMDB, then see which titles are already part of
              FRAMEWISE.
            </p>
          </div>
          <Link className="button" href="/discover/world">
            Discover world cinema
          </Link>
        </section>
      </div>
    </>
  );
}
