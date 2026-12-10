import Link from "next/link";
import Image from "next/image";
import { discoverLocal } from "@/lib/discovery-data";
import { db } from "@/lib/db";
import { publishedEditorialWhere } from "@/lib/editorial";
import { MovieCard } from "@/components/movie-card";
import { publicEditorialExcerpt } from "@/lib/editorial-discovery";
import { booksEnabled, searchPath } from "@/lib/features";

export const dynamic = "force-dynamic";

function uniqueMovieHighlights<T extends { id: string }>(movies: readonly T[], excludedId?: string) {
  const seen = new Set(excludedId ? [excludedId] : []);
  const selected: T[] = [];
  for (const movie of movies) {
    if (seen.has(movie.id)) continue;
    seen.add(movie.id);
    selected.push(movie);
    if (selected.length === 4) break;
  }
  return selected;
}

export default async function Home() {
  const books = booksEnabled();
  const search = searchPath(books);
  const [local, latestBooks, editorial] = await Promise.all([
    discoverLocal(),
    books
      ? db.book.findMany({
          orderBy: { createdAt: "desc" },
          take: 4,
          select: { id: true, slug: true, title: true, authorNames: true },
        })
      : Promise.resolve([]),
    db.editorialArticle.findMany({
      where: publishedEditorialWhere(),
      orderBy: { publishAt: "desc" },
      take: 3,
      include: { author: { select: { handle: true } } },
    }),
  ]);
  const feature = local.editorPicks.find((m) => m.backdropUrl) ?? local.recentlyAdded.find((m) => m.backdropUrl);
  const filmHighlights = uniqueMovieHighlights([...local.editorPicks, ...local.trending, ...local.recentlyAdded], feature?.id);
  return (
    <>
      <section className="hero heroCinema">
        {feature?.backdropUrl && (
          <Image src={feature.backdropUrl} fill priority sizes="100vw" alt="" className="heroImage" />
        )}
        <div className="heroShade" />
        <div className="container heroContent">
          <div className="eyebrow">Films, books, and the ideas they leave behind</div>
          <h1>
            Find stories worth your time.
          </h1>
          <p>
            Discover something memorable, understand why it matters, and keep track of what you want to watch or read next.
          </p>
          <div className="row">
            <Link className="button" href="/discover">
              Explore stories
            </Link>
            <Link className="secondaryButton button" href="/movies">
              Browse films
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
        <nav className="homePathways" aria-label="Explore FRAMEWISE">
          <Link href="/movies"><span>Films</span><strong>Browse the catalogue</strong></Link>
          <Link href={search}><span>Search</span><strong>Find a story</strong></Link>
          <Link href="/reviews"><span>Reviews</span><strong>Read closer</strong></Link>
          {latestBooks.length > 0 && <Link href="/books"><span>Books</span><strong>Find your next read</strong></Link>}
        </nav>
        {filmHighlights.length > 0 && (
          <section className="discoverySection homeSection">
            <div className="discoverySectionHeader">
              <div>
                <div className="eyebrow">A considered starting point</div>
                <h2>Films worth a closer look</h2>
              </div>
              <Link href="/movies">Browse all films →</Link>
            </div>
            <div className="grid mediaRail">
              {filmHighlights.map((movie) => <MovieCard movie={movie} key={movie.id} />)}
            </div>
          </section>
        )}
        {editorial.length > 0 && (
          <section className="discoverySection homeSection">
            <div className="discoverySectionHeader">
              <div>
                <div className="eyebrow">Independent criticism</div>
                <h2>Ideas beyond the credits</h2>
              </div>
              <Link href="/reviews">All reviews &amp; essays →</Link>
            </div>
            <div className="editorialGrid">
              {editorial.map((article) => (
                <article key={article.id} className="panel editorialTeaser">
                  <div className="tag">{article.type === "REVIEW" ? "Editorial review" : "Film essay"}</div>
                  <h3><Link href={`/reviews/${article.slug}`}>{article.title}</Link></h3>
                  <p>{publicEditorialExcerpt(article)}</p>
                  <p className="muted">By @{article.author.handle}{article.score !== null ? ` · ${article.score}/10` : ""}</p>
                </article>
              ))}
            </div>
          </section>
        )}
        {latestBooks.length > 0 && (
          <section className="discoverySection homeSection">
            <div className="discoverySectionHeader">
              <div>
                <div className="eyebrow">For readers</div>
                <h2>Recently added books</h2>
              </div>
              <Link href="/books">Browse books →</Link>
            </div>
            <div className="grid mediaRail compactRail">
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
          </section>
        )}
        <section className="discoverBanner">
          <div>
            <div className="eyebrow">Go beyond the familiar</div>
            <h2>Explore stories across formats and borders.</h2>
            <p className="muted">
              {books
                ? "Search films and books together, or travel through cinema by language, country, and genre."
                : "Search the film catalogue, or travel through cinema by language, country, and genre."}
            </p>
          </div>
          <div className="row">
            <Link className="button" href={search}>{books ? "Search all stories" : "Search films"}</Link>
            <Link className="secondaryButton button" href="/discover/world">World cinema</Link>
          </div>
        </section>
      </div>
    </>
  );
}
