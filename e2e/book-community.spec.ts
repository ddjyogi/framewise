import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { PrismaClient } from "@prisma/client";

function account() {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  return { email: `reader_${suffix}@example.invalid`, handle: `reader_${suffix}`, password: `Framewise-Test-${suffix}!` };
}
async function signup(page: Page, details: ReturnType<typeof account>) {
  await page.goto("/signup");
  await page.getByRole("textbox", { name: "Email" }).fill(details.email);
  await page.getByRole("textbox", { name: "Handle" }).fill(details.handle);
  await page.getByLabel(/Password/).fill(details.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/movies(?:\?|$)/, { timeout: 20_000 }); // sign-up can be slow while the test server compiles
}
async function sampleBook(db: PrismaClient) {
  const suffix = randomUUID().slice(0, 11);
  return db.book.create({ data: {
    slug: `community-book-${suffix}`, workKey: randomUUID(),
    title: `Community Book ${suffix}`, authorNames: ["Book Writer"], authorSearchText: "Book Writer",
    summary: "A book used for validating visible reviews and privacy in the isolated browser tests.",
    genres: ["Fiction"],
  } });
}

const spoiler = "The final paragraph changes everything about how the characters understand the story.";
const hidden = "HIDDEN REVIEW CONTENT SHOULD NEVER APPEAR ON A PUBLIC BOOK PAGE.";

test("M5.2: public book discovery and member profiles show only visible reviews and protect spoilers", async ({ browser, page }) => {
  test.setTimeout(120_000);
  const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const author = account();
  const authorContext = await browser.newContext();
  let visibleBookId: string | undefined, hiddenBookId: string | undefined;
  try {
    const authorPage = await authorContext.newPage();
    await signup(authorPage, author);
    const user = await db.user.findUniqueOrThrow({ where: { email: author.email } });
    const visibleBook = await sampleBook(db); visibleBookId = visibleBook.id;
    const hiddenBook = await sampleBook(db); hiddenBookId = hiddenBook.id;
    await db.bookReview.create({ data: { bookId: visibleBook.id, userId: user.id, body: spoiler, containsSpoilers: true } });
    await db.bookReview.create({ data: { bookId: hiddenBook.id, userId: user.id, body: hidden, status: "HIDDEN" } });
    await db.bookshelfEntry.create({ data: { bookId: hiddenBook.id, userId: user.id, state: "WANT_TO_READ" } });
    await page.goto(`/books/community?q=${encodeURIComponent(visibleBook.title)}`);
    await expect(page.getByRole("link", { name: visibleBook.title, exact: true })).toBeVisible();
    await expect(page.getByText("Contains spoilers — reveal review")).toBeVisible();
    await expect(page.getByText(spoiler)).toBeHidden();
    await page.getByText("Contains spoilers — reveal review").click();
    await expect(page.getByText(spoiler)).toBeVisible();
    await page.goto(`/books/community?q=${encodeURIComponent(hiddenBook.title)}`);
    await expect(page.getByText("No public book reviews match your search.")).toBeVisible();
    await expect(page.getByText(hidden)).toHaveCount(0);
    await page.goto(`/members/${author.handle}`);
    await expect(page.getByRole("heading", { name: "Public book reviews" })).toBeVisible();
    await expect(page.getByRole("link", { name: visibleBook.title, exact: true })).toBeVisible();
    await expect(page.getByText(hidden)).toHaveCount(0);
    await expect(page.getByRole("link", { name: hiddenBook.title, exact: true })).toHaveCount(0);
    // No private shelves or reader status in the public profile response.
    await expect(page.getByText("Want to read", { exact: true })).toHaveCount(0);
  } finally {
    if (visibleBookId) await db.book.delete({ where: { id: visibleBookId } });
    if (hiddenBookId) await db.book.delete({ where: { id: hiddenBookId } });
    await db.$disconnect();
    await authorContext.close();
  }
});

test("M5.2: book helpful votes, private reports and moderator decisions obey permissions", async ({ browser }) => {
  test.setTimeout(180_000);
  const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const author = account(), reader = account(), moderator = account();
  const contexts = await Promise.all([browser.newContext(), browser.newContext(), browser.newContext()]);
  const [authorPage, readerPage, modPage] = await Promise.all(contexts.map((c) => c.newPage()));
  let bookId: string | undefined;
  try {
    await signup(authorPage, author);
    await signup(readerPage, reader);
    await signup(modPage, moderator);
    const authorUser = await db.user.findUniqueOrThrow({ where: { email: author.email } });
    const modUser = await db.user.update({ where: { email: moderator.email }, data: { role: "MODERATOR" } });
    const book = await sampleBook(db); bookId = book.id;
    const review = await db.bookReview.create({ data: {
      bookId: book.id, userId: authorUser.id, body: "A thoughtful commentary about story structure and the writer's difficult choices.",
    } });
    await authorPage.goto(`/books/${book.slug}`);
    await expect(authorPage.getByRole("button", { name: "Mark helpful" })).toHaveCount(0);
    await readerPage.goto(`/books/community?q=${encodeURIComponent(book.title)}`);
    await readerPage.getByRole("button", { name: "Mark helpful" }).click();
    await expect(readerPage).toHaveURL(/notice=helpful-added/);
    await expect(readerPage.getByText("1 reader found this helpful")).toBeVisible();
    expect(await db.bookReviewHelpfulVote.count({ where: { reviewId: review.id } })).toBe(1);
    await readerPage.goto(`/books/${book.slug}`);
    await readerPage.getByRole("button", { name: "Remove helpful" }).click();
    await expect(readerPage).toHaveURL(/notice=helpful-removed/);
    expect(await db.bookReviewHelpfulVote.count({ where: { reviewId: review.id } })).toBe(0);
    await readerPage.goto(`/members/${author.handle}`);
    await readerPage.getByRole("button", { name: "Mark helpful" }).click();
    await expect(readerPage).toHaveURL(/notice=helpful-added/);
    expect(await db.bookReviewHelpfulVote.count({ where: { reviewId: review.id } })).toBe(1);
    await readerPage.goto(`/books/community?q=${encodeURIComponent(book.title)}`);
    await readerPage.getByText("Report book review").click();
    await readerPage.getByLabel("Reason").selectOption("SPAM");
    await readerPage.getByRole("button", { name: "Submit book report" }).click();
    await expect(readerPage).toHaveURL(/notice=report-sent/);
    await expect(readerPage.getByText("You reported this book review")).toBeVisible();
    const report = await db.bookReviewReport.findFirstOrThrow({ where: { reviewId: review.id, reporter: { email: reader.email } } });
    expect(report.status).toBe("OPEN");
    await modPage.goto("/admin/books");
    const reportCard = modPage.getByTestId(`book-report-${report.id}`);
    await expect(reportCard.getByText("Spam or promotion")).toBeVisible();
    await reportCard.getByLabel("Moderator note (optional)").fill("Checked the report in the isolated test database.");
    await reportCard.getByRole("button", { name: /Resolve book report/ }).click();
    await expect(modPage).toHaveURL(/notice=report-reviewed/);
    await expect(reportCard).toHaveCount(0);
    const decided = await db.bookReviewReport.findUniqueOrThrow({ where: { id: report.id } });
    expect(decided.status).toBe("RESOLVED");
    expect(decided.reviewedById).toBe(modUser.id);
    await authorPage.goto(`/books/${book.slug}`);
    await expect(authorPage.getByText(reader.handle)).toHaveCount(0);
    await db.bookReview.update({ where: { id: review.id }, data: { status: "HIDDEN" } });
    await readerPage.goto(`/books/${book.slug}`);
    await expect(readerPage.getByRole("button", { name: "Mark helpful" })).toHaveCount(0);
    await readerPage.goto(`/members/${author.handle}`);
    await expect(readerPage.getByText("No public book reviews yet.")).toBeVisible();
  } finally {
    if (bookId) await db.book.delete({ where: { id: bookId } });
    await db.$disconnect();
    await Promise.all(contexts.map((c) => c.close()));
  }
});

test("M5.2: book catalogue, community feed, detail and member profile pass desktop/mobile WCAG A/AA scans", async ({ browser, page }, testInfo) => {
  test.setTimeout(180_000);
  const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const author = account();
  const context = await browser.newContext();
  let bookId: string | undefined;
  try {
    const authorPage = await context.newPage();
    await signup(authorPage, author);
    const user = await db.user.findUniqueOrThrow({ where: { email: author.email } });
    const book = await sampleBook(db); bookId = book.id;
    await db.bookReview.create({ data: { bookId: book.id, userId: user.id, body: "This review provides a nuanced, original response to the book's central themes." } });
    const paths = ["/books", "/books/community", `/books/${book.slug}`, `/members/${author.handle}`];
    const scans: { path: string; width: number; violations: unknown[] }[] = [];
    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 900 });
      for (const path of paths) {
        const response = await page.goto(path);
        expect(response?.status(), `${path} must load for accessibility scanning`).toBe(200);
        await expect(page.getByRole("main")).toBeVisible();
        const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"]).analyze();
        scans.push({ path, width, violations: axe.violations.map((v) => ({ rule: v.id, nodes: v.nodes.map((n) => n.target), help: v.help })) });
      }
    }
    await testInfo.attach("m52-book-accessibility.json", { body: Buffer.from(JSON.stringify(scans, null, 2)), contentType: "application/json" });
    expect(scans.filter((scan) => scan.violations.length), "Book accessibility violations; inspect m52-book-accessibility.json").toEqual([]);
  } finally {
    if (bookId) await db.book.delete({ where: { id: bookId } });
    await db.$disconnect();
    await context.close();
  }
});
