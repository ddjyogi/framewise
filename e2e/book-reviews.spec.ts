import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";

const reviewText = "A moving narrative with strong characters, carefully paced chapters and a memorable ending.";
const changedText = "Re-reading this book revealed more detail in the structure and in the characters' choices.";

function account() {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  return { email: `book_${suffix}@example.invalid`, handle: `book_${suffix}`, password: `Framewise-Test-${suffix}!` };
}
async function signup(page: Page, details: ReturnType<typeof account>) {
  await page.goto("/signup");
  await page.getByRole("textbox", { name: "Email" }).fill(details.email);
  await page.getByRole("textbox", { name: "Handle" }).fill(details.handle);
  await page.getByLabel(/Password/).fill(details.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/movies(?:\?|$)/, { timeout: 20_000 }); // sign-up can be slow while the test server compiles
}

test("M5.0: member rates and reviews a book, manages private shelf, and keeps data after sign-in", async ({ page }) => {
  const prisma = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const reader = account();
  const suffix = randomUUID().slice(0, 9);
  const book = await prisma.book.create({ data: {
    slug: `e2e-book-${suffix}`, workKey: randomUUID(), title: `E2E Book ${suffix}`, authorNames: ["Test Writer"],
    authorSearchText: "Test Writer", summary: "A standalone test book, created in the isolated browser-test database.", genres: ["Fiction"],
  } });
  try {
    await signup(page, reader);
    await page.goto(`/books?q=${encodeURIComponent(book.title)}`);
    await expect(page.getByRole("link", { name: book.title })).toBeVisible();
    await page.goto(`/books/${book.slug}`);
    await page.getByLabel("Score from 1 to 10").selectOption("8");
    await page.getByRole("button", { name: "Save book rating" }).click();
    await expect(page.getByRole("status")).toContainText("book rating has been saved");
    await expect(page.getByText("8.0/10")).toBeVisible();
    await page.getByRole("textbox", { name: /Book review/ }).fill(reviewText);
    await page.getByLabel("Contains spoilers").check();
    await page.getByRole("button", { name: "Publish book review" }).click();
    await expect(page.getByRole("status")).toContainText("book review has been saved");
    await expect(page.getByText("Contains spoilers — reveal review")).toBeVisible();
    await page.getByRole("button", { name: "Reading", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("reading shelf has been updated");
    await page.goto("/bookshelf");
    await expect(page.getByRole("link", { name: book.title })).toBeVisible();
    await expect(page.getByText("Reading", { exact: true }).last()).toBeVisible();
    // M6.0: Sign out lives in the header account menu.
    await page.locator("[data-account-menu] > summary").click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL("/", { timeout: 15_000 });
    await page.goto("/bookshelf");
    await expect(page.locator("#main-content").getByRole("link", { name: "Sign in", exact: true })).toBeVisible();
    await page.goto("/login");
    await page.getByRole("textbox", { name: "Email" }).fill(reader.email);
    await page.getByLabel("Password").fill(reader.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/movies(?:\?|$)/, { timeout: 20_000 }); // sign-in can be slow while the test server compiles
    await page.goto(`/books/${book.slug}`);
    await expect(page.getByLabel("Score from 1 to 10")).toHaveValue("8");
    await expect(page.getByRole("textbox", { name: /Book review/ })).toHaveValue(reviewText);
    await expect(page.getByText("Current status: Reading")).toBeVisible();
  } finally {
    await prisma.$disconnect();
  }
});

test("M5.0: admin adds an ISBN edition, moderates a review, and editing cannot make a hidden review public", async ({ browser }) => {
  const prisma = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const adminAccount = account();
  const authorAccount = account();
  const adminContext = await browser.newContext();
  const authorContext = await browser.newContext();
  const adminPage = await adminContext.newPage();
  const authorPage = await authorContext.newPage();
  const title = `E2E Moderated Book ${randomUUID().slice(0, 10)}`;
  try {
    await signup(adminPage, adminAccount);
    await prisma.user.update({ where: { email: adminAccount.email }, data: { role: "ADMIN" } });
    await adminPage.goto("/admin/books");
    await adminPage.getByLabel("Title").fill(title);
    await adminPage.getByLabel(/Authors/).fill("Test Author");
    await adminPage.getByLabel(/Summary/).fill("A detailed sample book description for isolated integration testing.");
    await adminPage.getByLabel(/Genres/).fill("Fiction");
    await adminPage.getByLabel(/First published/).fill("2020");
    await adminPage.getByRole("button", { name: "Add book to catalogue" }).click();
    await expect(adminPage).toHaveURL(/\/books\/[^/?]+\?notice=added/);
    const book = await prisma.book.findFirstOrThrow({ where: { title } });
    await signup(authorPage, authorAccount);
    await authorPage.goto(`/books/${book.slug}`);
    await authorPage.getByLabel("Score from 1 to 10").selectOption("9");
    await authorPage.getByRole("button", { name: "Save book rating" }).click();
    // Wait for the rating action and its redirect to finish before submitting a review.
    // Two pending Server Action redirects can otherwise race and hide review confirmation.
    await expect(authorPage).toHaveURL(/\?notice=rating-saved/, { timeout: 30_000 });
    await expect(authorPage.getByRole("status")).toContainText("book rating has been saved");
    await authorPage.getByRole("textbox", { name: /Book review/ }).fill(reviewText);
    await authorPage.getByRole("button", { name: "Publish book review" }).click();
    await expect(authorPage).toHaveURL(/\?notice=review-saved/, { timeout: 30_000 });
    await adminPage.goto("/admin/books");
    const card = adminPage.locator("article.panel").filter({ hasText: `@${authorAccount.handle}` });
    await card.getByLabel("Reason for moderation action").fill("Test moderation decision for hidden book review");
    await card.getByRole("button", { name: /Apply moderation action/ }).click();
    await expect.poll(async () => (await prisma.bookReview.findFirstOrThrow({ where: { bookId: book.id, user: { email: authorAccount.email } } })).status).toBe("HIDDEN");
    await authorPage.goto(`/books/${book.slug}`);
    await expect(authorPage.getByRole("status")).toContainText("hidden by moderation");
    await expect(authorPage.getByText("Not yet rated")).toBeVisible();
    await authorPage.getByRole("textbox", { name: /Book review/ }).fill(changedText);
    await authorPage.getByRole("button", { name: "Update book review" }).click();
    await expect.poll(async () => {
      const review = await prisma.bookReview.findFirstOrThrow({ where: { bookId: book.id, user: { email: authorAccount.email } } });
      return { status: review.status, body: review.body };
    }).toEqual({ status: "HIDDEN", body: changedText });
    await expect.poll(async () => prisma.bookModerationAction.count({ where: { review: { bookId: book.id } } })).toBe(1);
  } finally {
    await prisma.$disconnect();
    await adminContext.close();
    await authorContext.close();
  }
});
