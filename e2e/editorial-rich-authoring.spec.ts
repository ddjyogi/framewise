import { test, expect, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { createFilm } from "./support/films";

function account() {
  const id = randomUUID().replaceAll("-", "").slice(0, 12);
  return { handle: `rich_${id}`, email: `rich_${id}@example.invalid`, password: `Framewise-Test-${id}!` };
}
async function signup(page: Page, user: ReturnType<typeof account>) {
  await page.goto("/signup");
  await page.getByRole("textbox", { name: "Email" }).fill(user.email);
  await page.getByRole("textbox", { name: "Handle" }).fill(user.handle);
  await page.getByLabel(/Password/).fill(user.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/movies(?:\?|$)/, { timeout: 20_000 }); // sign-up can be slow while the test server compiles
}
async function createReview(page: Page, movieLabel: string, id: string) {
  await page.goto("/studio/new");
  await page.getByLabel("Headline").fill(`The language of cinema in ${id}`);
  await page.getByLabel("Associated movie (required for reviews)").selectOption({ label: movieLabel });
  await page.getByLabel(/Editorial score from 1/).selectOption("8");
  await page.getByLabel(/Summary/).fill("A thoughtful review that considers the artistic and social context of the film.");
  await page.getByLabel(/Article \(80/).fill("A detailed consideration of visual language, pacing, performances and the context of this film. Every scene contributes to the meaning of the entire story in a new way.");
  await page.getByRole("button", { name: "Create draft" }).click();
  // The Next.js server action may take longer than Playwright's default 5s
  // on a cold Windows test server; wait for the confirmed create redirect.
  await expect(page).toHaveURL(/\/studio\/articles\/[^/?]+\?notice=created$/, { timeout: 20_000 });
}

test("rich editorial: author profile, safe media, preview, and published SEO", async ({ browser }) => {
  // Two sign-ups, media, preview and a full review workflow on a cold dev server: allow the
  // same budget as the other multi-account tests (it exceeded the 60s default at the last step).
  test.setTimeout(150_000);
  const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const author = account(), editor = account(), id = randomUUID().slice(0, 8);
  const film = await createFilm(db, { slug: `rich-film-${id}`, title: `Rich Film ${id}`, releaseYear: 2026, director: "Test Director", synopsis: "Test film.", genres: ["Drama"] });
  const authorContext = await browser.newContext(), editorContext = await browser.newContext();
  const authorPage = await authorContext.newPage(), editorPage = await editorContext.newPage();
  try {
    await signup(authorPage, author);
    await db.user.update({ where: { email: author.email }, data: { role: "CONTRIBUTOR" } });
    await authorPage.goto("/studio/profile");
    await authorPage.getByLabel(/Public display name/).fill(`Critic ${id}`);
    await authorPage.getByLabel(/Author biography/).fill("A contributor who writes about cinema and its cultural significance.");
    await authorPage.getByRole("button", { name: "Save author profile" }).click();
    await expect(authorPage.getByRole("status")).toContainText("profile updated");
    await createReview(authorPage, `${film.title} (2026)`, id);
    const studioPath = new URL(authorPage.url()).pathname;
    const article = await db.editorialArticle.findFirstOrThrow({ where: { workId: film.id } });
    expect((await authorPage.goto(`/reviews/${article.slug}`))?.status()).toBe(404);
    await authorPage.goto(studioPath);
    await authorPage.getByLabel("Media URL").fill("javascript:alert(1)");
    await authorPage.getByLabel("Descriptive text / video title").fill("A still frame showing dramatic lighting");
    await authorPage.getByRole("button", { name: "Add media reference" }).click();
    await expect(authorPage.getByRole("status")).toContainText("approved HTTPS");
    expect(await db.editorialMedia.count({ where: { articleId: article.id } })).toBe(0);

    await authorPage.getByLabel("Media URL").fill("https://image.tmdb.org/t/p/original/test-image.jpg");
    await authorPage.getByLabel("Descriptive text / video title").fill("A still frame showing dramatic lighting");
    await authorPage.getByRole("button", { name: "Add media reference" }).click();
    await expect(authorPage.getByRole("status")).toContainText("Media added");
    const asset = await db.editorialMedia.findFirstOrThrow({ where: { articleId: article.id } });
    await authorPage.getByRole("button", { name: "Insert into article" }).click();
    await authorPage.getByLabel(/Search title/).fill(`Film criticism ${id}`);
    await authorPage.getByLabel(/Search description/).fill("An independent film analysis about the visual storytelling and performances that shape a cinematic experience.");
    await authorPage.getByLabel(/Cover image URL/).fill("https://image.tmdb.org/t/p/original/test-image.jpg");
    await authorPage.getByLabel(/Cover image alternative text/).fill("A dramatic scene from the fictional film");
    await authorPage.getByRole("button", { name: "Preview formatting" }).click();
    await expect(authorPage.getByLabel("Live article preview")).toBeVisible();
    await authorPage.getByRole("button", { name: "Save draft changes" }).click();
    await expect(authorPage.getByRole("status")).toContainText("Draft changes saved");
    const changed = await db.editorialArticle.findUniqueOrThrow({ where: { id: article.id } });
    expect(changed.body).toContain(`[media:${asset.id}]`);
    expect(changed.seoTitle).toBe(`Film criticism ${id}`);
    // The feature under test is the authenticated saved preview, not the
    // timing of Next.js client-side link hydration on a cold test server.
    // Verify the actual rendered link target, load it, and assert the response.
    const previewPath = `${studioPath}/preview`;
    await expect(authorPage.getByRole("link", { name: /Preview saved version/ }))
      .toHaveAttribute("href", previewPath);
    const previewResponse = await authorPage.goto(previewPath, { waitUntil: "domcontentloaded" });
    expect(previewResponse?.status()).toBe(200);
    await expect(authorPage).toHaveURL(/\/studio\/articles\/[^/?]+\/preview$/);
    await expect(authorPage.getByRole("status")).toContainText("Private preview", { timeout: 20_000 });
    await expect(authorPage.getByRole("heading", { name: `The language of cinema in ${id}` }))
      .toBeVisible();
    await authorPage.goto(studioPath);
    await authorPage.getByRole("button", { name: "Submit for editorial review" }).click();
    await expect(authorPage.getByRole("status")).toContainText("Editorial status updated");
    await signup(editorPage, editor);
    await db.user.update({ where: { email: editor.email }, data: { role: "EDITOR" } });
    await editorPage.goto(studioPath);
    await editorPage.getByRole("button", { name: "Approve article" }).click();
    await expect(editorPage.getByRole("status")).toContainText("Editorial status updated");
    await editorPage.getByRole("button", { name: "Publish or schedule" }).click();
    await expect(editorPage.getByRole("link", { name: /Read published article/ })).toBeVisible();
    await authorPage.goto(`/reviews/${article.slug}`);
    await expect(authorPage.getByRole("heading", { name: `The language of cinema in ${id}` })).toBeVisible();
    await expect(authorPage.locator('meta[name="description"]')).toHaveAttribute("content", /An independent film analysis/);
    const authorLink = authorPage.getByRole("link", { name: `Critic ${id}` });
    await expect(authorLink).toHaveAttribute("href", `/authors/${author.handle}`);
    await authorLink.click();
    // On Windows, a cold Next.js dynamic author page may render after click()
    // resolves. Check actual client navigation, not just link visibility.
    await expect(authorPage).toHaveURL(new RegExp(`/authors/${author.handle}(?:[?]|$)`), { timeout: 30_000 });
    await expect(authorPage.getByText("A contributor who writes about cinema", { exact: false })).toBeVisible({ timeout: 15_000 });
  } finally {
    await db.editorialArticle.deleteMany({ where: { workId: film.id } });
    await db.work.delete({ where: { id: film.id } });
    await db.user.deleteMany({ where: { email: { in: [author.email, editor.email] } } });
    await authorContext.close(); await editorContext.close(); await db.$disconnect();
  }
});

test("rich editorial: approved future publications can be rescheduled, never exposed early", async ({ page }) => {
  const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const admin = account(), id = randomUUID().slice(0, 8);
  const movie = await createFilm(db, { slug: `reschedule-film-${id}`, title: `Reschedule Film ${id}`, releaseYear: 2026, director: "Test Director", synopsis: "Schedule test.", genres: ["Drama"] });
  try {
    await signup(page, admin);
    await db.user.update({ where: { email: admin.email }, data: { role: "ADMIN" } });
    await createReview(page, `${movie.title} (2026)`, id);
    const path = new URL(page.url()).pathname;
    const article = await db.editorialArticle.findFirstOrThrow({ where: { workId: movie.id } });
    await page.getByRole("button", { name: "Submit for editorial review" }).click();
    await expect(page.getByRole("status")).toContainText("Editorial status updated");
    await page.getByLabel("Override explanation").fill("Administrative override for isolated automated rescheduling.");
    await page.getByRole("button", { name: "Approve article" }).click();
    await expect(page.getByRole("status")).toContainText("Editorial status updated");
    const date1 = new Date(Date.now() + 5 * 86400000).toISOString().replace(/\.\d{3}Z$/, "Z");
    await page.getByLabel(/Publish at/).fill(date1);
    await page.getByRole("button", { name: "Publish or schedule" }).click();
    await expect(page.getByText(/Scheduled for/)).toBeVisible();
    const date2 = new Date(Date.now() + 7 * 86400000).toISOString().replace(/\.\d{3}Z$/, "Z");
    await page.getByLabel(/Publish at/).fill(date2);
    await expect(page.getByLabel(/Publish at/)).toHaveValue(date2);
    await page.getByRole("button", { name: "Update schedule" }).click();
    // The generic status message from initial publication may still be on the page.
    // Use the action-specific confirmation, then independently verify persistence.
    await expect(page.getByRole("status")).toContainText("Publication schedule updated.", { timeout: 20_000 });
    await expect.poll(async () => {
      const saved = await db.editorialArticle.findUniqueOrThrow({ where: { id: article.id } });
      return saved.publishAt?.toISOString();
    }, { timeout: 20_000, message: "Rescheduled publication time was not persisted" }).toBe(new Date(date2).toISOString());
    await expect(page.getByText(`Scheduled for ${new Date(date2).toISOString()} (UTC)`)).toBeVisible();
    expect(await db.editorialEvent.count({ where: { articleId: article.id, action: "RESCHEDULE" } })).toBe(1);
    expect((await page.goto(`/reviews/${article.slug}`))?.status()).toBe(404);
    await page.goto(path);
    await expect(page.getByText(/Scheduled for/)).toBeVisible();
  } finally {
    await db.editorialArticle.deleteMany({ where: { workId: movie.id } });
    await db.work.delete({ where: { id: movie.id } });
    await db.user.deleteMany({ where: { email: admin.email } });
    await db.$disconnect();
  }
});
