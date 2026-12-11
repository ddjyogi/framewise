import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { PrismaClient } from "@prisma/client";
import { createFilm } from "./support/films";

const id = () => randomUUID().replaceAll("-", "").slice(0, 12);
const account = () => { const token = id(); return { email: `m56_${token}@example.invalid`, handle: `m56_${token}`, password: `Framewise-Test-${token}!` }; };
async function signup(page: Page, details: ReturnType<typeof account>) {
  await page.goto("/signup");
  await page.getByRole("textbox", { name: "Email" }).fill(details.email);
  await page.getByRole("textbox", { name: "Handle" }).fill(details.handle);
  await page.getByLabel(/Password/).fill(details.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/movies(?:\?|$)/, { timeout: 20_000 }); // sign-up can be slow while the test server compiles
}
async function book(db: PrismaClient, title: string, genres: string[]) {
  return db.book.create({ data: { slug: `m56-book-${id()}`, workKey: randomUUID(), title,
    authorNames: ["M5.6 Author"], authorSearchText: "M5.6 Author",
    summary: "A catalogue story for isolated cross-media filter and privacy checks.", genres } });
}
async function movie(db: PrismaClient, title: string, genres: string[]) {
  return createFilm(db, { slug: `m56-film-${id()}`, title, synopsis: "A catalogue film used for isolated recommendation tests.",
    director: "M5.6 Director", releaseYear: 2025, genres });
}
async function axeCheck(page: Page, path: string) {
  const response = await page.goto(path);
  expect(response?.status(), `GET ${path}`).toBe(200);
  await expect(page.getByRole("main")).toBeVisible();
  const scan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"]).analyze();
  expect(scan.violations.map((v) => ({ rule: v.id, nodes: v.nodes.map((n) => n.target) })), `Accessibility: ${path}`).toEqual([]);
}

test("M5.6: public genre/sort filters and shared pagination keep exact results without repeating exhausted films", async ({ page }) => {
  test.setTimeout(180_000);
  const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const token = id(), genre = `M56Genre${id()}`;
  const prefix = `M56Story${token}`;
  const bookIds: string[] = [], movieIds: string[] = [];
  try {
    for (let n = 1; n <= 14; n++) {
      const created = await book(db, `${prefix} ${String(n).padStart(2, "0")}`, [genre]);
      bookIds.push(created.id);
    }
    const outsideGenre = await book(db, `${prefix} other genre`, ["M56Unrelated"]); bookIds.push(outsideGenre.id);
    for (let n = 1; n <= 2; n++) {
      const created = await movie(db, `${prefix} Film ${n}`, [genre]); movieIds.push(created.id);
    }
    await page.goto(`/discover/stories?q=${encodeURIComponent(prefix)}&genre=${genre}&sort=title`);
    const films = page.getByRole("region", { name: "Film search results" });
    const books = page.getByRole("region", { name: "Book search results" });
    await expect(page.getByRole("status")).toContainText("2 matching films · 14 matching books · Page 1 of 2");
    await expect(films.locator("a.movieCard")).toHaveCount(2);
    await expect(books.locator("article")).toHaveCount(12);
    await expect(books.locator("article").first()).toContainText(`${prefix} 01`);
    await expect(books).not.toContainText(`${prefix} other genre`);
    const next = page.getByRole("navigation", { name: "Cross-media result pages" }).getByRole("link", { name: /Next/ });
    const nextUrl = new URL((await next.getAttribute("href"))!, "http://127.0.0.1:3103");
    expect(Object.fromEntries(nextUrl.searchParams)).toEqual({ q: prefix, genre, sort: "title", page: "2" });
    await next.click();
    await expect(page.getByRole("status")).toContainText("Page 2 of 2");
    await expect(books.locator("article")).toHaveCount(2);
    await expect(books).toContainText(`${prefix} 14`);
    await expect(films.locator("a.movieCard")).toHaveCount(0);
    await expect(films).toContainText("No more matching films on this page.");
    await page.getByRole("combobox", { name: "Media type" }).selectOption("books");
    await page.getByRole("button", { name: "Find stories" }).click();
    await expect(page.getByRole("region", { name: "Film search results" })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Book search results" }).locator("article")).toHaveCount(12);
  } finally {
    await db.book.deleteMany({ where: { id: { in: bookIds } } });
    await db.work.deleteMany({ where: { id: { in: movieIds } } });
    await db.$disconnect();
  }
});

test("M5.6: private matching-only and media focus honor true genres, exclusions and account opt-out", async ({ page }) => {
  test.setTimeout(180_000);
  const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const person = account();
  const bookIds: string[] = [], movieIds: string[] = [];
  const readingGenre = `M56Read${id()}`, filmGenre = `M56Film${id()}`, excludedGenre = `M56Avoid${id()}`;
  try {
    await signup(page, person);
    const user = await db.user.findUniqueOrThrow({ where: { email: person.email } });
    const savedBook = await book(db, `M56 Saved ${id()}`, [readingGenre]); bookIds.push(savedBook.id);
    const ratedFilm = await movie(db, `M56 Rated ${id()}`, [filmGenre]); movieIds.push(ratedFilm.id);
    const recommendedFilm = await movie(db, `M56 Film Match ${id()}`, [readingGenre]); movieIds.push(recommendedFilm.id);
    const recommendedBook = await book(db, `M56 Book Match ${id()}`, [filmGenre]); bookIds.push(recommendedBook.id);
    const excludedBook = await book(db, `M56 Excluded ${id()}`, [filmGenre, excludedGenre]); bookIds.push(excludedBook.id);
    const unrelatedBook = await book(db, `M56 Unrelated ${id()}`, [`M56Other${id()}`]); bookIds.push(unrelatedBook.id);
    await db.bookshelfEntry.create({ data: { userId: user.id, bookId: savedBook.id, state: "READ" } });
    await db.rating.create({ data: { userId: user.id, workId: ratedFilm.id, score: 9 } });
    await db.bookRecommendationSetting.upsert({ where: { userId: user.id }, create: { userId: user.id, mode: "PERSONALIZED", excludedGenres: [excludedGenre] }, update: { mode: "PERSONALIZED", excludedGenres: [excludedGenre] } });
    await page.goto("/discover/for-you?focus=books&matches=only");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    const books = page.getByRole("region", { name: "Book suggestions from film interests" });
    await expect(page.getByRole("region", { name: "Film suggestions from reading" })).toHaveCount(0);
    await expect(books.getByRole("link", { name: recommendedBook.title, exact: true })).toBeVisible();
    await expect(books).toContainText(`Matches ${filmGenre} from your film interests.`);
    await expect(books.getByRole("link", { name: excludedBook.title, exact: true })).toHaveCount(0);
    await expect(books.getByRole("link", { name: unrelatedBook.title, exact: true })).toHaveCount(0);
    await expect(books.getByRole("link", { name: `Explore ${filmGenre} across books and films` })).toHaveAttribute("href", `/discover/stories?genre=${filmGenre}`);
    await page.getByRole("combobox", { name: "Show suggestions" }).selectOption("movies");
    await page.getByRole("button", { name: "Apply suggestion filters" }).click();
    const films = page.getByRole("region", { name: "Film suggestions from reading" });
    await expect(page.getByRole("region", { name: "Book suggestions from film interests" })).toHaveCount(0);
    await expect(films.getByRole("heading", { name: recommendedFilm.title })).toBeVisible();
    await expect(films).toContainText(`Matches ${readingGenre} from your reading interests.`);
    await db.bookRecommendationSetting.update({ where: { userId: user.id }, data: { mode: "RECENT" } });
    await page.goto("/discover/for-you?focus=movies&matches=only");
    await expect(page.getByRole("status")).toContainText("Recent additions mode disables personal genre matches");
    await expect(films).toContainText("No matching films in the eligible recent catalogue pool.");
    await expect(films.getByRole("heading", { name: recommendedFilm.title })).toHaveCount(0);
  } finally {
    await db.book.deleteMany({ where: { id: { in: bookIds } } });
    await db.work.deleteMany({ where: { id: { in: movieIds } } });
    await db.$disconnect();
  }
});

test("M5.6: refined public and private discovery pass desktop/mobile automated WCAG scans", async ({ page }) => {
  test.setTimeout(180_000);
  const person = account();
  await signup(page, person);
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 900 });
    await axeCheck(page, "/discover/stories?kind=books&sort=title&genre=Adventure");
    await axeCheck(page, "/discover/for-you?focus=books&matches=only");
  }
});
