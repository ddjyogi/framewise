import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { createFilm } from "./support/films";

function account() {
  const code = randomUUID().replaceAll("-", "").slice(0, 12);
  return { email: `m40_${code}@example.invalid`, handle: `m40_${code}`, password: `Framewise-M4-Test-${code}!` };
}
async function register(page: Page, user: ReturnType<typeof account>) {
  await page.goto("/signup");
  await page.getByRole("textbox", { name: "Email" }).fill(user.email);
  await page.getByRole("textbox", { name: "Handle" }).fill(user.handle);
  await page.getByLabel(/Password/).fill(user.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/movies(?:\?|$)/, { timeout: 20_000 });
}
async function testMovie(db: PrismaClient) {
  const code = randomUUID().replaceAll("-", "").slice(0, 12);
  return createFilm(db, {
    slug: `m4-film-${code}`, title: `M4 Member Film ${code}`, synopsis: "A unique movie added only to the isolated FRAMEWISE E2E database.", releaseYear: 2026, director: "FRAMEWISE Test", genres: ["Drama"],
  });
}

test("M4 profile: members can edit public fields without exposing their email or private saves", async ({ page }) => {
  test.setTimeout(90_000);
  const member = account();
  await register(page, member);
  await page.goto("/me/profile");
  await expect(page.getByRole("heading", { name: "Edit public profile" })).toBeVisible();
  await page.getByLabel("Public display name (optional)").fill("Member Cinephile");
  await page.getByLabel(/Public biography/).fill("I like thoughtful independent cinema and classic mysteries.");
  await page.getByRole("button", { name: "Save public profile" }).click();
  await expect(page).toHaveURL(/\/me\/profile\?notice=saved$/, { timeout: 15_000 });
  await page.goto(`/members/${member.handle}`);
  await expect(page.getByRole("heading", { name: "Member Cinephile" })).toBeVisible();
  await expect(page.getByText("I like thoughtful independent cinema and classic mysteries.")).toBeVisible();
  await expect(page.getByText(member.email)).toHaveCount(0);
  await expect(page.getByText("No public reviews yet.")).toBeVisible();
  await page.goto("/me/profile");
  await page.getByLabel(/Avatar image URL/).fill("http://untrusted.example.invalid/unsafe.jpg");
  await page.getByRole("button", { name: "Save public profile" }).click();
  await expect(page).toHaveURL(/notice=invalid/, { timeout: 15_000 });
  await page.goto(`/members/${member.handle}`);
  await expect(page.getByRole("heading", { name: "Member Cinephile" })).toBeVisible();
});

test("M4 watchlist: categorization and personal notes persist and remain private", async ({ page }) => {
  test.setTimeout(120_000);
  const member = account();
  const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  try {
    const movie = await testMovie(db);
    await register(page, member);
    await page.goto(`/movies/${movie.slug}`);
    await page.getByRole("button", { name: "Add to watchlist" }).click();
    await expect(page).toHaveURL(/notice=watchlist-added/, { timeout: 15_000 });
    await page.goto("/watchlist");
    await expect(page.getByRole("heading", { name: movie.title })).toBeVisible();
    await page.getByText("Add private note").click();
    const note = "Watch with friends next weekend";
    await page.getByLabel(/Private note \(up to 280 characters\)/).fill(note);
    await page.getByRole("button", { name: "Save note" }).click();
    await expect(page).toHaveURL(/notice=note-saved/, { timeout: 15_000 });
    await expect(page.locator("p.memberPrivateNote", { hasText: note })).toBeVisible();
    await page.getByRole("button", { name: "Mark as watched" }).click();
    await expect(page).toHaveURL(/notice=updated/, { timeout: 15_000 });
    await page.goto("/watchlist?status=watched");
    await expect(page.getByRole("heading", { name: movie.title })).toBeVisible();
    await expect(page.locator("p.memberPrivateNote", { hasText: note })).toBeVisible();
    await page.goto("/watchlist?status=want");
    await expect(page.getByText("No films in this category.")).toBeVisible();
    const saved = await db.libraryEntry.findFirstOrThrow({ where: { workId: movie.id, user: { email: member.email } } });
    expect(saved.state).toBe("DONE");
    expect(saved.note).toBe(note);
    expect(saved.finishedAt).toBeTruthy();
    await page.goto(`/members/${member.handle}`);
    await expect(page.getByText(note)).toHaveCount(0);
    await page.goto("/watchlist?status=watched");
    await page.getByRole("button", { name: "Move to Want to watch" }).click();
    await expect(page).toHaveURL(/notice=updated/, { timeout: 15_000 });
    const moved = await db.libraryEntry.findFirstOrThrow({ where: { workId: movie.id, user: { email: member.email } } });
    expect(moved.state).toBe("WANT");
    expect(moved.finishedAt).toBeNull();
    expect(moved.note).toBe(note);
  } finally { await db.$disconnect(); }
});

test("M4 history: own moderated reviews stay accessible but never appear on public member pages", async ({ page }) => {
  test.setTimeout(90_000);
  const member = account();
  const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  try {
    const movie = await testMovie(db);
    await register(page, member);
    const user = await db.user.findUniqueOrThrow({ where: { email: member.email } });
    const privateReview = "My test review must remain hidden when the moderator removes it from the community.";
    await db.rating.create({ data: { userId: user.id, workId: movie.id, score: 9 } });
    const review = await db.review.create({ data: { userId: user.id, workId: movie.id, body: privateReview, containsSpoilers: true, status: "HIDDEN" } });
    await page.goto("/me");
    await expect(page.getByRole("link", { name: "View rating history" })).toBeVisible();
    await expect(page.getByText("9/10")).toBeVisible();
    await page.goto("/me/ratings?sort=highest");
    await expect(page.getByRole("heading", { name: movie.title })).toBeVisible();
    await expect(page.getByText("9/10")).toBeVisible();
    await page.goto("/me/reviews?status=hidden");
    await expect(page.getByText("Hidden by moderation").last()).toBeVisible();
    await expect(page.getByText(privateReview)).toBeVisible();
    await page.goto(`/members/${member.handle}`);
    await expect(page.getByText(privateReview)).toHaveCount(0);
    await expect(page.getByText("No public reviews yet.")).toBeVisible();
    await db.review.update({ where: { id: review.id }, data: { status: "VISIBLE" } });
    await page.reload();
    await expect(page.getByText("Contains spoilers — reveal review")).toBeVisible();
    await page.getByText("Contains spoilers — reveal review").click();
    await expect(page.getByText(privateReview)).toBeVisible();
  } finally { await db.$disconnect(); }
});
