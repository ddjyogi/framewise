import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { createFilm } from "./support/films";

const originalReview = "An exceptionally thoughtful film about language, grief, and difficult choices.";
const editedReview = "On a second viewing I found the performances even more affecting and nuanced.";

// Step 2.3: rating happens in the one-tap flow; "Not now" goes back to the film with the saved notice.
async function rateInFlow(page: Page, score: number) {
  await page.locator(".filmHero").getByRole("link", { name: /^(Rate it|You rated it)/ }).click();
  await page.getByRole("radio", { name: new RegExp(`^${score} `) }).check();
  await page.getByRole("button", { name: "Save my rating" }).click();
  await expect(page.getByRole("heading", { name: `Your ${score} is in.` })).toBeVisible();
  await page.getByRole("link", { name: "Not now" }).click();
}

// The film page shows the members' and the critic's scores separately (Step 2.3 side column).
// Target the labelled score, not every ".score" element, which would violate Playwright strict mode.
function displayedScore(page: Page, audience: "community" | "editorial") {
  return page.locator(`.scoreComparison [data-score="${audience === "community" ? "members" : "critic"}"] .score`);
}

function newAccount() {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  return { email: `e2e_${suffix}@example.invalid`, handle: `e2e_${suffix}`, password: `Framewise-Test-${suffix}!` };
}

async function createTestMovie(prisma: PrismaClient) {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const movie = await createFilm(prisma, {
      slug: `e2e-film-${suffix}`,
      title: `E2E Film ${suffix}`,
      synopsis: "An isolated movie created only in the dedicated browser-test database.",
      director: "FRAMEWISE Tests",
      genres: ["Drama"],
      releaseYear: 2026,
    });
  return { path: `/movies/${movie.slug}`, title: movie.title };
}

async function signup(page: import("@playwright/test").Page, account: ReturnType<typeof newAccount>) {
  await page.goto("/signup");
  await page.getByRole("textbox", { name: "Email" }).fill(account.email);
  await page.getByRole("textbox", { name: "Handle" }).fill(account.handle);
  await page.getByLabel(/Password/).fill(account.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/movies(?:\?|$)/, { timeout: 20_000 }); // sign-up can be slow while the test server compiles
}

async function login(page: import("@playwright/test").Page, account: ReturnType<typeof newAccount>) {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email" }).fill(account.email);
  await page.getByLabel("Password").fill(account.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/movies(?:\?|$)/, { timeout: 20_000 }); // sign-in can be slow while the test server compiles
}

test("member reviews, rates, watchlists and returns with saved data", async ({ page }) => {
  const account = newAccount();
  const prisma = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const {path: moviePath, title: movieTitle} = await createTestMovie(prisma);
  await prisma.$disconnect();
  await signup(page, account);
  await page.goto(`/movies?q=${encodeURIComponent(movieTitle)}`);
  await expect(page.getByRole("link", { name: new RegExp(movieTitle) })).toHaveCount(1);
  await page.goto(moviePath);

  await rateInFlow(page, 8);
  await expect(page.getByRole("status")).toContainText("rating has been saved");
  await expect(displayedScore(page, "community")).toHaveText("8.0/10");
  await expect(displayedScore(page, "editorial")).toHaveText("Not yet rated");

  await page.getByLabel(/Review \(20/).fill(originalReview);
  await page.getByLabel(/Contains spoilers/).check();
  await page.getByRole("button", { name: "Publish review" }).click();
  await expect(page.getByRole("status")).toContainText("review has been saved");
  await expect(page.getByText("Contains spoilers — reveal review")).toBeVisible();

  await page.getByLabel(/Review \(20/).fill(editedReview);
  await page.getByLabel(/Contains spoilers/).uncheck();
  await page.getByRole("button", { name: "Update review" }).click();
  await expect(page.getByText(editedReview).last()).toBeVisible();

  await page.getByRole("button", { name: "Add to watchlist" }).click();
  await expect(page.getByRole("status")).toContainText("Added to your watchlist");
  await page.goto("/watchlist");
  await expect(page.getByRole("heading", { name: movieTitle })).toBeVisible();

  // M6.0: Sign out lives in the header account menu.
  await page.locator("[data-account-menu] > summary").click();
  await page.getByRole("button", { name: "Sign out" }).click();
  // A Server Action may still be redirecting when click() resolves.
  // Confirm that logout completed before requesting another protected page.
  await expect(page).toHaveURL("/", { timeout: 15_000 });
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect.poll(async () =>
    (await page.context().cookies()).some((cookie) => cookie.name === "framewise_session")
  ).toBe(false);
  await page.goto("/me");
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  await login(page, account);
  await page.goto(moviePath);
  await expect(page.locator("#yours")).toContainText("You rated it 8 · Very good");
  await expect(page.getByLabel(/Review \(20/)).toHaveValue(editedReview);
  await expect(page.getByRole("button", { name: "Remove from watchlist" })).toBeVisible();
  await page.goto("/me");
  await expect(page.getByText("8/10")).toBeVisible();
  await page.goto("/watchlist");
  await page.getByRole("button", { name: `Remove ${movieTitle} from watchlist`, exact: true }).click();
  await expect(page.getByText("Nothing saved yet")).toBeVisible();
});

test("moderation hides a review and its rating; editing cannot restore it", async ({ browser }) => {
  const author = newAccount();
  const mod = newAccount();
  const authorContext = await browser.newContext();
  const modContext = await browser.newContext();
  const authorPage = await authorContext.newPage();
  const modPage = await modContext.newPage();
  const prisma = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  try {
    const {path: moviePath} = await createTestMovie(prisma);
    await signup(authorPage, author);
    await authorPage.goto(moviePath);
    await rateInFlow(authorPage, 9);
    await expect(authorPage.getByRole("status")).toContainText("Your rating has been saved.");
    await authorPage.getByLabel(/Review \(20/).fill(originalReview);
    await authorPage.getByRole("button", { name: "Publish review" }).click();
    // The previous rating-saved notice can remain visible while this Server Action
    // is in flight. Require the review-specific redirect before checking the DB.
    await expect(authorPage).toHaveURL(/\/movies\/[^/?]+\?notice=review-saved$/, { timeout: 30_000 });
    await expect(authorPage.getByRole("status")).toContainText("Your review has been saved.", { timeout: 15_000 });
    await expect.poll(async () => prisma.review.count({
      where: { user: { email: author.email } },
    })).toBe(1);
    const published = await prisma.review.findFirstOrThrow({ where: { user: { email: author.email } } });
    expect(published.status).toBe("VISIBLE");

    await signup(modPage, mod);
    // Only permitted in this test because Playwright is guarded to framewise_test.
    await prisma.user.update({ where: { email: mod.email }, data: { role: "MODERATOR" } });
    await modPage.goto("/admin/moderation");
    const entry = modPage.locator(".panel").filter({ hasText: `@${author.handle}` });
    await entry.getByPlaceholder("Reason for moderation action").fill("Inappropriate review: test moderation action");
    await entry.getByRole("button", { name: "Apply moderation action" }).click();
    await expect(modPage).toHaveURL(/\/admin\/moderation/);
    await expect.poll(async () => (await prisma.review.findUniqueOrThrow({ where: { id: published.id } })).status).toBe("HIDDEN");

    await authorPage.goto(moviePath);
    await expect(authorPage.getByRole("status")).toContainText("hidden by moderation");
    await authorPage.getByLabel(/Review \(20/).fill(editedReview);
    await authorPage.getByRole("button", { name: "Update review" }).click();
    await expect(authorPage.getByRole("status").filter({ hasText: "Your review has been saved." })).toBeVisible();
    await expect.poll(async () => {
      const review = await prisma.review.findUniqueOrThrow({ where: { id: published.id } });
      return { status: review.status, body: review.body };
    }).toEqual({ status: "HIDDEN", body: editedReview });
    await expect(displayedScore(authorPage, "community")).toHaveText("Not yet rated");
    await expect(displayedScore(authorPage, "editorial")).toHaveText("Not yet rated");
    await expect(authorPage.getByRole("link", { name: "Members · 0" })).toBeVisible();
  } finally {
    await prisma.$disconnect();
    await authorContext.close();
    await modContext.close();
  }
});
