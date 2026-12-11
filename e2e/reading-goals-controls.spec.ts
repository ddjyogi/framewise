import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { PrismaClient } from "@prisma/client";

const suffix = () => randomUUID().replaceAll("-", "").slice(0, 11);
function account() {
  const id = suffix();
  return { email: `m54_${id}@example.invalid`, handle: `m54_${id}`, password: `Framewise-Test-${id}!` };
}
async function signup(page: Page, user: ReturnType<typeof account>) {
  await page.goto("/signup");
  await page.getByRole("textbox", { name: "Email" }).fill(user.email);
  await page.getByRole("textbox", { name: "Handle" }).fill(user.handle);
  await page.getByLabel(/Password/).fill(user.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/movies(?:\?|$)/, { timeout: 20_000 }); // sign-up can be slow while the test server compiles
}
async function createBook(db: PrismaClient, name: string, genres: string[]) {
  const id = suffix();
  return db.book.create({ data: {
    slug: `m54-${id}`, workKey: randomUUID(), title: `${name} ${id}`,
    authorNames: ["M5.4 Test Writer"], authorSearchText: "M5.4 Test Writer",
    summary: "A unique test book to verify reading goals, recommendation preferences, and privacy boundaries.",
    genres,
  } });
}
async function axeCheck(page: Page, path: string) {
  const response = await page.goto(path);
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("main")).toBeVisible();
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"]).analyze();
  expect(result.violations.map((v) => ({ rule: v.id, nodes: v.nodes.map((n) => n.target) })), `Accessibility scan: ${path}`).toEqual([]);
}

test("M5.4: goals and recommendation settings are private to signed-in readers", async ({ page }) => {
  for (const path of ["/me/reading", "/me/reading/preferences", "/books/for-you"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login(?:\?|$)/);
  }
});

test("M5.4: annual goals count recorded completions once and do not guess legacy dates", async ({ page }) => {
  test.setTimeout(120_000);
  const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const reader = account();
  const ids: string[] = [];
  const year = new Date().getUTCFullYear();
  try {
    await signup(page, reader);
    const user = await db.user.findUniqueOrThrow({ where: { email: reader.email } });
    const oldBook = await createBook(db, "M54 Previously Read", ["History"]); ids.push(oldBook.id);
    const current = await createBook(db, "M54 Newly Finished", ["History"]); ids.push(current.id);
    // Existing READ state has no timestamp. It is not attributed to the current year.
    await db.bookshelfEntry.create({ data: { userId: user.id, bookId: oldBook.id, state: "READ" } });
    await page.goto("/me/reading");
    const goalSection = page.getByRole("region", { name: "Annual reading goal" });
    await expect(goalSection).toContainText(`0 books recorded as completed in ${year}`);
    await goalSection.getByRole("spinbutton", { name: new RegExp(`Annual book goal for ${year}`) }).fill("1");
    await goalSection.getByRole("button", { name: "Save reading goal" }).click();
    await expect(page.getByRole("status")).toHaveText("Your annual reading goal has been saved.");
    await expect(page.getByRole("region", { name: "Annual reading goal" })).toContainText("0 of 1");
    await page.goto(`/books/${current.slug}`);
    await page.getByRole("button", { name: "Read", exact: true }).click();
    await expect(page).toHaveURL(/\?notice=shelf-updated/);
    await page.goto("/me/reading");
    await expect(page.getByRole("region", { name: "Annual reading goal" })).toContainText("1 of 1");
    await expect(page.getByRole("region", { name: "Annual reading goal" })).toContainText("Goal reached.");
    await expect(page.getByRole("progressbar", { name: `${year} reading goal progress` })).toHaveAttribute("value", "1");
    await page.goto(`/books/${current.slug}`);
    await page.getByRole("button", { name: "Read", exact: true }).click();
    await expect(page).toHaveURL(/\?notice=shelf-updated/);
    await page.getByRole("button", { name: "Reading", exact: true }).click();
    await expect(page).toHaveURL(/\?notice=shelf-updated/);
    await page.getByRole("button", { name: "Read", exact: true }).click();
    await expect(page).toHaveURL(/\?notice=shelf-updated/);
    await page.getByRole("button", { name: "Remove from shelf" }).click();
    await expect(page).toHaveURL(/\?notice=shelf-updated/);
    expect(await db.bookReadingCompletion.count({ where: { userId: user.id, year, bookId: current.id } })).toBe(1);
    await page.goto("/me/reading");
    await expect(page.getByRole("region", { name: "Annual reading goal" })).toContainText("1 of 1");
    const goalAfterCompletion = page.getByRole("region", { name: "Annual reading goal" });
    await goalAfterCompletion.getByRole("spinbutton", { name: new RegExp(`Annual book goal for ${year}`) }).fill("");
    await goalAfterCompletion.getByRole("button", { name: "Save reading goal" }).click();
    await expect(page.getByRole("region", { name: "Annual reading goal" })).toContainText(`1 book recorded as completed in ${year}`);
    expect(await db.bookReadingCompletion.count({ where: { userId: user.id, year, bookId: current.id } })).toBe(1);
    await page.goto(`/members/${reader.handle}`);
    await expect(page.getByText(`${year} reading goal`)).toHaveCount(0);
    await expect(page.getByText("Goal reached.")).toHaveCount(0);
  } finally {
    await db.book.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  }
});

test("M5.4: ranking opt-out and genre exclusions persist privately and pass accessibility scans", async ({ page }) => {
  test.setTimeout(180_000);
  const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const reader = account();
  const ids: string[] = [];
  const preferredGenre = `M54Fav${suffix()}`;
  const excludedGenre = `M54Avoid${suffix()}`;
  try {
    await signup(page, reader);
    const user = await db.user.findUniqueOrThrow({ where: { email: reader.email } });
    const saved = await createBook(db, "M54 Favorite", [preferredGenre]); ids.push(saved.id);
    const matching = await createBook(db, "M54 Matching Pick", [preferredGenre]); ids.push(matching.id);
    const excluded = await createBook(db, "M54 Excluded Pick", [preferredGenre, excludedGenre]); ids.push(excluded.id);
    const recent = await createBook(db, "M54 Recent Pick", ["Travel"]); ids.push(recent.id);
    await db.bookshelfEntry.create({ data: { userId: user.id, bookId: saved.id, state: "READING" } });
    await page.goto("/books/for-you");
    await expect(page.getByRole("link", { name: matching.title, exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: saved.title, exact: true })).toHaveCount(0);
    await page.goto("/me/reading/preferences");
    await expect(page.getByRole("heading", { name: "Book recommendation settings" })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await page.getByRole("combobox", { name: "Recommendation order" }).selectOption("RECENT");
    await page.getByRole("textbox", { name: "Genres to exclude" }).fill(excludedGenre);
    await page.getByRole("button", { name: "Save recommendation settings" }).click();
    await expect(page.getByRole("status")).toContainText("settings have been saved");
    await page.reload();
    await expect(page.getByRole("combobox", { name: "Recommendation order" })).toHaveValue("RECENT");
    await expect(page.getByRole("textbox", { name: "Genres to exclude" })).toHaveValue(excludedGenre);
    await page.goto("/books/for-you");
    await expect(page.getByText("Recent additions mode is on.", { exact: false })).toBeVisible();
    await expect(page.getByRole("link", { name: excluded.title, exact: true })).toHaveCount(0);
    await expect(page.getByRole("link", { name: matching.title, exact: true })).toBeVisible();
    await expect(page.getByText(`Matches your interest in ${preferredGenre}.`)).toHaveCount(0);
    await page.goto("/me/reading/preferences");
    await page.getByRole("combobox", { name: "Recommendation order" }).selectOption("PERSONALIZED");
    await page.getByRole("button", { name: "Save recommendation settings" }).click();
    await expect(page.getByRole("status")).toContainText("settings have been saved");
    await page.goto("/books/for-you");
    await expect(page.getByText(`Matches your interest in ${preferredGenre}.`)).toBeVisible();
    await expect(page.getByRole("link", { name: excluded.title, exact: true })).toHaveCount(0);
    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 900 });
      await axeCheck(page, "/me/reading");
      await axeCheck(page, "/me/reading/preferences");
      await axeCheck(page, "/books/for-you");
    }
  } finally {
    await db.book.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  }
});
