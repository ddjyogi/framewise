import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { PrismaClient } from "@prisma/client";

const suffix = () => randomUUID().replaceAll("-", "").slice(0, 11);
function account() {
  const id = suffix();
  return { email: `m53_${id}@example.invalid`, handle: `m53_${id}`, password: `Framewise-Test-${id}!` };
}
async function signup(page: Page, user: ReturnType<typeof account>) {
  await page.goto("/signup");
  await page.getByRole("textbox", { name: "Email" }).fill(user.email);
  await page.getByRole("textbox", { name: "Handle" }).fill(user.handle);
  await page.getByLabel(/Password/).fill(user.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/movies(?:\?|$)/, { timeout: 20_000 }); // sign-up can be slow while the test server compiles
}
async function addBook(db: PrismaClient, name: string, genres: string[]) {
  const id = suffix();
  return db.book.create({ data: {
    slug: `m53-${id}`, workKey: randomUUID(), title: `${name} ${id}`,
    authorNames: ["Example Reader"], authorSearchText: "Example Reader",
    summary: "A unique book to verify reading activity, recommendation relevance and public privacy boundaries.",
    genres,
  } });
}
async function axeCheck(page: Page, path: string) {
  const result = await page.goto(path);
  expect(result?.status(), `Expected ${path} to load`).toBe(200);
  await expect(page.getByRole("main")).toBeVisible();
  const scan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"]).analyze();
  expect(scan.violations.map((v) => ({ rule: v.id, nodes: v.nodes.map((n) => n.target) })), `Accessibility scan: ${path}`).toEqual([]);
}

test("M5.3: signed-out visitors cannot access private insights or recommendations", async ({ page }) => {
  await page.goto("/me/reading");
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  await page.goto("/books/for-you");
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
});

test("M5.3: private reading totals and explainable picks exclude saved and rated books", async ({ page }) => {
  test.setTimeout(120_000);
  const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const reader = account();
  const ids: string[] = [];
  const uniqueGenre = `M53Genre${suffix()}`;
  try {
    await signup(page, reader);
    const user = await db.user.findUniqueOrThrow({ where: { email: reader.email } });
    await page.goto("/me/reading");
    await expect(page.getByRole("region", { name: "Your reading interests" })).toContainText("Add books to your shelf");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await page.goto("/books/for-you");
    await expect(page.getByRole("heading", { name: "Books for you" })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    const read = await addBook(db, "M53 Finished", [uniqueGenre]); ids.push(read.id);
    const reading = await addBook(db, "M53 Currently Reading", [uniqueGenre]); ids.push(reading.id);
    const rated = await addBook(db, "M53 Rated Already", [uniqueGenre]); ids.push(rated.id);
    const suggestion = await addBook(db, "M53 Suggested", [uniqueGenre]); ids.push(suggestion.id);
    await db.bookshelfEntry.createMany({ data: [
      { userId: user.id, bookId: read.id, state: "READ" },
      { userId: user.id, bookId: reading.id, state: "READING" },
    ] });
    await db.bookRating.createMany({ data: [
      { userId: user.id, bookId: read.id, score: 9 },
      { userId: user.id, bookId: rated.id, score: 8 },
    ] });
    await db.bookReview.create({ data: {
      userId: user.id, bookId: read.id, status: "HIDDEN",
      body: "Private test content must not show up in the public reader interest summary.",
    } });
    await page.goto("/me/reading");
    await expect(page.getByRole("heading", { name: "My reading insights" })).toBeVisible();
    const totals = page.getByRole("region", { name: "Reading totals" });
    await expect(totals.getByText("Books on your shelf", { exact: true }).locator("..").locator("strong")).toHaveText("2");
    await expect(totals.getByText("Want to read", { exact: true }).locator("..").locator("strong")).toHaveText("0");
    await expect(totals.getByText("Reading", { exact: true }).locator("..").locator("strong")).toHaveText("1");
    await expect(totals.getByText("Read", { exact: true }).locator("..").locator("strong")).toHaveText("1");
    await expect(page.getByRole("region", { name: "Book contributions" })).toContainText("2 rated books");
    await expect(page.getByRole("region", { name: "Book contributions" })).toContainText("1 written book reviews");
    await expect(page.getByRole("region", { name: "Your reading interests" })).toContainText(uniqueGenre);
    await page.goto("/books/for-you");
    await expect(page.getByRole("heading", { name: "Books for you" })).toBeVisible();
    const pick = page.locator("article.card").filter({ has: page.getByRole("link", { name: suggestion.title, exact: true }) });
    await expect(pick).toBeVisible();
    await expect(pick).toContainText(`Matches your interest in ${uniqueGenre}.`);
    await expect(page.getByRole("link", { name: read.title, exact: true })).toHaveCount(0);
    await expect(page.getByRole("link", { name: reading.title, exact: true })).toHaveCount(0);
    await expect(page.getByRole("link", { name: rated.title, exact: true })).toHaveCount(0);
    await page.goto(`/members/${reader.handle}`);
    await expect(page.getByRole("heading", { name: "Publicly reviewed genres" })).toHaveCount(0);
    await expect(page.getByText("No public book reviews yet.")).toBeVisible();
    await expect(page.getByText(uniqueGenre)).toHaveCount(0);
  } finally {
    await db.book.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  }
});

test("M5.3: public interests use visible reviews only; new reading pages pass desktop/mobile WCAG scans", async ({ browser, page }) => {
  test.setTimeout(180_000);
  const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const reader = account();
  const context = await browser.newContext();
  const ids: string[] = [];
  const publicGenre = `M53Public${suffix()}`;
  const privateGenre = `M53Private${suffix()}`;
  try {
    const signedIn = await context.newPage();
    await signup(signedIn, reader);
    const user = await db.user.findUniqueOrThrow({ where: { email: reader.email } });
    const publicBook = await addBook(db, "M53 Public Review", [publicGenre]); ids.push(publicBook.id);
    const hiddenBook = await addBook(db, "M53 Hidden Review", [privateGenre]); ids.push(hiddenBook.id);
    await db.bookReview.createMany({ data: [
      { userId: user.id, bookId: publicBook.id, status: "VISIBLE", body: "A public review with original notes on this particular book and its genre." },
      { userId: user.id, bookId: hiddenBook.id, status: "HIDDEN", body: "This hidden review must never contribute to any public interests." },
    ] });
    await db.bookshelfEntry.create({ data: { userId: user.id, bookId: hiddenBook.id, state: "WANT_TO_READ" } });
    await page.goto(`/members/${reader.handle}`);
    const publicInterest = page.getByRole("region", { name: "Publicly reviewed genres" });
    await expect(publicInterest).toContainText(publicGenre);
    await expect(publicInterest).not.toContainText(privateGenre);
    await expect(page.getByRole("link", { name: publicBook.title, exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: hiddenBook.title, exact: true })).toHaveCount(0);
    await expect(page.getByText("Want to read", { exact: true })).toHaveCount(0);
    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 900 });
      await signedIn.setViewportSize({ width, height: 900 });
      await axeCheck(page, `/members/${reader.handle}`);
      await axeCheck(signedIn, "/me/reading");
      await axeCheck(signedIn, "/books/for-you");
    }
  } finally {
    await db.book.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
    await context.close();
  }
});
