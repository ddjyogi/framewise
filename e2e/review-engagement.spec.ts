import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { createFilm } from "./support/films";

function member() {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  return { email: `feedback_${suffix}@example.invalid`, handle: `feedback_${suffix}`, password: `StrongFramewise-${suffix}!` };
}

async function signup(page: Page, account: ReturnType<typeof member>) {
  await page.goto("/signup");
  await page.getByRole("textbox", { name: "Email" }).fill(account.email);
  await page.getByRole("textbox", { name: "Handle" }).fill(account.handle);
  await page.getByLabel(/Password/).fill(account.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/movies(?:\?|$)/, { timeout: 20_000 });
}

async function reviewFixture(db: PrismaClient, authorEmail: string) {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const movie = await createFilm(db, {
    slug: `feedback-movie-${suffix}`, title: `Feedback Movie ${suffix}`,
    synopsis: "A review-feedback test film in the isolated E2E database.", releaseYear: 2026, director: "FRAMEWISE test", genres: ["Drama"],
  });
  const author = await db.user.findUniqueOrThrow({ where: { email: authorEmail } });
  const review = await db.review.create({ data: {
    userId: author.id, workId: movie.id, body: "An insightful film about how thoughtful choices change a community over time.",
  } });
  return { movie, review, author };
}

test("M4.1 helpful votes are one-per-member, removable, public only on visible reviews, and never self-votes", async ({ browser }) => {
  test.setTimeout(120_000);
  const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const authorAccount = member(), visitor = member();
  const authorContext = await browser.newContext(), visitorContext = await browser.newContext();
  const authorPage = await authorContext.newPage(), visitorPage = await visitorContext.newPage();
  try {
    await signup(authorPage, authorAccount);
    const { movie, review } = await reviewFixture(db, authorAccount.email);
    await authorPage.goto(`/movies/${movie.slug}`);
    await expect(authorPage.getByText("Your review").last()).toBeVisible();
    await expect(authorPage.getByRole("button", { name: "Mark helpful" })).toHaveCount(0);
    await signup(visitorPage, visitor);
    await visitorPage.goto(`/movies/${movie.slug}`);
    await visitorPage.getByRole("button", { name: "Mark helpful" }).click();
    await expect(visitorPage).toHaveURL(/notice=helpful-added/, { timeout: 20_000 });
    await expect(visitorPage.getByText("1 member found this helpful")).toBeVisible();
    expect(await db.reviewHelpfulVote.count({ where: { reviewId: review.id } })).toBe(1);
    await visitorPage.goto(`/members/${authorAccount.handle}`);
    await expect(visitorPage.getByText("1 member found this helpful")).toBeVisible();
    await visitorPage.getByRole("button", { name: "Remove helpful" }).click();
    await expect(visitorPage).toHaveURL(/notice=helpful-removed/, { timeout: 20_000 });
    expect(await db.reviewHelpfulVote.count({ where: { reviewId: review.id } })).toBe(0);
    await db.review.update({ where: { id: review.id }, data: { status: "HIDDEN" } });
    await visitorPage.goto(`/members/${authorAccount.handle}`);
    await expect(visitorPage.getByText("No public reviews yet.")).toBeVisible();
    await visitorPage.goto(`/movies/${movie.slug}`);
    await expect(visitorPage.getByRole("button", { name: "Mark helpful" })).toHaveCount(0);
  } finally {
    await authorContext.close();
    await visitorContext.close();
    await db.$disconnect();
  }
});

test("M4.1 private review reports are unique and moderator decisions are recorded", async ({ browser }) => {
  test.setTimeout(120_000);
  const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const authorAccount = member(), reporter = member(), moderator = member();
  const authorContext = await browser.newContext(), reporterContext = await browser.newContext(), modContext = await browser.newContext();
  const authorPage = await authorContext.newPage(), reporterPage = await reporterContext.newPage(), modPage = await modContext.newPage();
  try {
    await signup(authorPage, authorAccount);
    const { movie, review } = await reviewFixture(db, authorAccount.email);
    await signup(reporterPage, reporter);
    await reporterPage.goto(`/movies/${movie.slug}`);
    await reporterPage.getByText("Report review").click();
    await reporterPage.getByLabel("Reason").selectOption("SPAM");
    await reporterPage.getByRole("button", { name: "Submit report" }).click();
    await expect(reporterPage).toHaveURL(/notice=report-sent/, { timeout: 20_000 });
    await expect(reporterPage.getByText("You reported this review")).toBeVisible();
    const report = await db.reviewReport.findFirstOrThrow({ where: { reviewId: review.id, reporter: { email: reporter.email } } });
    expect(report.status).toBe("OPEN");
    await reporterPage.goto(`/members/${authorAccount.handle}`);
    await expect(reporterPage.getByText("You reported this review")).toBeVisible();
    await signup(modPage, moderator);
    const mod = await db.user.update({ where: { email: moderator.email }, data: { role: "MODERATOR" } });
    await modPage.goto("/admin/moderation");
    const card = modPage.getByTestId(`community-report-${report.id}`);
    await expect(card.getByText("Spam or promotion")).toBeVisible();
    await card.getByLabel("Moderator note (optional)").fill("Reviewed report and determined action in test.");
    await card.getByRole("button", { name: "Resolve report" }).click();
    await expect(modPage).toHaveURL(/notice=report-reviewed/, { timeout: 20_000 });
    await expect(card).toHaveCount(0);
    const decided = await db.reviewReport.findUniqueOrThrow({ where: { id: report.id } });
    expect(decided.status).toBe("RESOLVED");
    expect(decided.reviewedById).toBe(mod.id);
    expect(decided.reviewedAt).toBeTruthy();
    await authorPage.goto(`/movies/${movie.slug}`);
    await expect(authorPage.getByText(reporter.email)).toHaveCount(0);
    await expect(authorPage.getByText(reporter.handle)).toHaveCount(0);
  } finally {
    await authorContext.close();
    await reporterContext.close();
    await modContext.close();
    await db.$disconnect();
  }
});
