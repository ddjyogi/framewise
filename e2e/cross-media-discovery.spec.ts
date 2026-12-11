import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { PrismaClient } from "@prisma/client";
import { createFilm } from "./support/films";

const id = () => randomUUID().replaceAll("-", "").slice(0, 12);
const account = () => { const token = id(); return { email: `m55_${token}@example.invalid`, handle: `m55_${token}`, password: `Framewise-Test-${token}!` }; };
async function signup(page: Page, details: ReturnType<typeof account>) {
  await page.goto("/signup");
  await page.getByRole("textbox", { name: "Email" }).fill(details.email);
  await page.getByRole("textbox", { name: "Handle" }).fill(details.handle);
  await page.getByLabel(/Password/).fill(details.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/movies(?:\?|$)/, { timeout: 20_000 }); // sign-up can be slow while the test server compiles
}
async function book(db: PrismaClient, label: string, genres: string[]) {
  const token = id();
  return db.book.create({ data: { slug: `m55-book-${token}`, workKey: randomUUID(), title: `${label} ${token}`,
    authorNames: ["M5.5 Writer"], authorSearchText: "M5.5 Writer",
    summary: "An isolated test book for cross-media discovery and privacy validation.", genres } });
}
async function movie(db: PrismaClient, label: string, genres: string[]) {
  const token = id();
  return createFilm(db, { slug: `m55-film-${token}`, title: `${label} ${token}`, synopsis: "A film used to test cross-media catalogue searches and recommendations.",
    director: "M5.5 Director", releaseYear: 2025, genres });
}
async function axeCheck(page: Page, path: string) {
  const response = await page.goto(path);
  expect(response?.status(), `GET ${path}`).toBe(200);
  await expect(page.getByRole("main")).toBeVisible();
  const scan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"]).analyze();
  expect(scan.violations.map((v) => ({ rule: v.id, nodes: v.nodes.map((n) => n.target) })), `Accessibility: ${path}`).toEqual([]);
}

test("M5.5: public search finds catalogue books and movies without exposing private activity", async ({ page }) => {
  test.setTimeout(120_000);
  const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const token = id();
  const film = await movie(db, `M55Story${token}`, ["Adventure"]);
  const written = await book(db, `M55Story${token}`, ["Adventure"]);
  try {
    const q = encodeURIComponent(`M55Story${token}`);
    await page.goto(`/discover/stories?q=${q}`);
    await expect(page.getByRole("heading", { name: "Stories across books and films" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Film search results" }).getByRole("heading", { name: film.title })).toBeVisible();
    await expect(page.getByRole("region", { name: "Book search results" }).getByRole("link", { name: written.title, exact: true })).toBeVisible();
    // M6.0: the site header also has a search box named q, so target this page's own field.
    await expect(page.getByRole("searchbox", { name: "Story, creator, or subject" })).toHaveValue(`M55Story${token}`);
    await page.getByRole("combobox", { name: "Media type" }).selectOption("books");
    await page.getByRole("button", { name: "Find stories" }).click();
    await expect(page.getByRole("region", { name: "Film search results" })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Book search results" })).toContainText(written.title);
    await page.goto("/discover/for-you");
    await expect(page).toHaveURL(/\/login(?:\?|$)/);
  } finally {
    await db.book.delete({ where: { id: written.id } });
    await db.work.delete({ where: { id: film.id } });
    await db.$disconnect();
  }
});

test("M5.5: personal cross-media suggestions explain true matches, exclude saved titles and respect opt-out", async ({ page }) => {
  test.setTimeout(180_000);
  const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const person = account();
  const bookIds: string[] = [], movieIds: string[] = [];
  const filmGenre = `M55Film${id()}`;
  const readingGenre = `M55Reading${id()}`;
  const avoidGenre = `M55Avoid${id()}`;
  try {
    await signup(page, person);
    const user = await db.user.findUniqueOrThrow({ where: { email: person.email } });
    const ratedFilm = await movie(db, "M55 Rated Film", [filmGenre]); movieIds.push(ratedFilm.id);
    const recommendedBook = await book(db, "M55 Suggested Book", [filmGenre]); bookIds.push(recommendedBook.id);
    const excludedBook = await book(db, "M55 Excluded Book", [filmGenre, avoidGenre]); bookIds.push(excludedBook.id);
    const savedBook = await book(db, "M55 Saved Book", [readingGenre]); bookIds.push(savedBook.id);
    const recommendedFilm = await movie(db, "M55 Suggested Film", [readingGenre]); movieIds.push(recommendedFilm.id);
    const watchedFilm = await movie(db, "M55 Watchlisted Film", [readingGenre]); movieIds.push(watchedFilm.id);
    const alreadyRatedBook = await book(db, "M55 Rated Book", [filmGenre]); bookIds.push(alreadyRatedBook.id);
    await db.rating.create({ data: { userId: user.id, workId: ratedFilm.id, score: 9 } });
    await db.bookshelfEntry.create({ data: { userId: user.id, bookId: savedBook.id, state: "READ" } });
    await db.libraryEntry.create({ data: { userId: user.id, workId: watchedFilm.id } });
    await db.bookRating.create({ data: { userId: user.id, bookId: alreadyRatedBook.id, score: 8 } });
    await db.bookRecommendationSetting.upsert({ where: { userId: user.id }, create: { userId: user.id, mode: "PERSONALIZED", excludedGenres: [avoidGenre] }, update: { mode: "PERSONALIZED", excludedGenres: [avoidGenre] } });
    await page.goto("/discover/for-you");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    const movieResults = page.getByRole("region", { name: "Film suggestions from reading" });
    const bookResults = page.getByRole("region", { name: "Book suggestions from film interests" });
    await expect(movieResults.getByRole("heading", { name: recommendedFilm.title })).toBeVisible();
    await expect(movieResults).toContainText(`Matches ${readingGenre} from your reading interests.`);
    await expect(bookResults.getByRole("link", { name: recommendedBook.title, exact: true })).toBeVisible();
    await expect(bookResults).toContainText(`Matches ${filmGenre} from your film interests.`);
    for (const excluded of [ratedFilm.title, watchedFilm.title, savedBook.title, alreadyRatedBook.title, excludedBook.title]) {
      await expect(page.getByText(excluded, { exact: true })).toHaveCount(0);
    }
    await db.bookRecommendationSetting.update({ where: { userId: user.id }, data: { mode: "RECENT" } });
    await page.goto("/discover/for-you");
    await expect(page.getByText("Recent additions mode is on.", { exact: false })).toBeVisible();
    await expect(page.getByText(/from your (reading|film) interests\./)).toHaveCount(0);
    await expect(bookResults.getByRole("link", { name: excludedBook.title, exact: true })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: recommendedFilm.title })).toBeVisible();
    await expect(bookResults.getByRole("link", { name: recommendedBook.title, exact: true })).toBeVisible();
  } finally {
    await db.book.deleteMany({ where: { id: { in: bookIds } } });
    await db.work.deleteMany({ where: { id: { in: movieIds } } });
    await db.$disconnect();
  }
});

test("M5.5: public cross-media search and private suggestions pass desktop/mobile WCAG scans", async ({ page }) => {
  test.setTimeout(180_000);
  const person = account();
  await signup(page, person);
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 900 });
    await axeCheck(page, "/discover/stories");
    await axeCheck(page, "/discover/for-you");
  }
});
