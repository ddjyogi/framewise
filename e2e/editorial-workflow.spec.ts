import { test, expect, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { createFilm } from "./support/films";

function account() {
  const id = randomUUID().replaceAll("-", "").slice(0, 12);
  return { handle: `ed_${id}`, email: `ed_${id}@example.invalid`, password: `Framewise-Test-${id}!` };
}
async function signup(page: Page, user: ReturnType<typeof account>) {
  await page.goto("/signup");
  await page.getByRole("textbox", { name: "Email" }).fill(user.email);
  await page.getByRole("textbox", { name: "Handle" }).fill(user.handle);
  await page.getByLabel(/Password/).fill(user.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/movies(?:\?|$)/, { timeout: 20_000 }); // sign-up can be slow while the test server compiles
}
async function enterArticle(page: Page, movieTitle: string, suffix: string) {
  await page.goto("/studio/new");
  await page.getByLabel("Headline").fill(`A considered review of ${suffix}`);
  await page.getByLabel("Article type").selectOption("REVIEW");
  await page.getByLabel("Associated movie (required for reviews)").selectOption({ label: movieTitle });
  await page.getByLabel(/Editorial score from 1/).selectOption("9");
  await page.getByLabel(/Summary/).fill("A thoughtful and measured editorial verdict about this film.");
  await page.getByLabel(/Article \(80/).fill("A considered film review that examines the performances, storytelling, and visual language without borrowing community scores. The work builds a detailed, original critical argument.");
  await page.getByRole("button", { name: "Create draft" }).click();
  await expect(page).toHaveURL(/\/studio\/articles\//);
}

test("editorial: contributor submits, editor requests changes, approves, publishes and archives", async ({ browser }) => {
  // About 25 page loads by three people; on the development test server this runs close to the default 60 s.
  test.setTimeout(120_000);
  const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const author = account(), editor = account();
  const id = randomUUID().slice(0, 8);
  const title = `Editorial Film ${id}`;
  const movie = await createFilm(db, { slug: `editorial-film-${id}`, title, releaseYear: 2026, director: "Test Director", synopsis: "A standalone test movie.", genres: ["Drama"] });
  const authorContext = await browser.newContext(), editorContext = await browser.newContext();
  const authorPage = await authorContext.newPage(), editorPage = await editorContext.newPage();
  try {
    await signup(authorPage, author);
    await db.user.update({ where: { email: author.email }, data: { role: "CONTRIBUTOR" } });
    await enterArticle(authorPage, `${title} (2026)`, id);
    const articleUrl = new URL(authorPage.url()).pathname;
    const article = await db.editorialArticle.findFirstOrThrow({ where: { author: { email: author.email } } });
    expect(article.status).toBe("DRAFT");
    expect(await db.editorialRevision.count({ where: { articleId: article.id } })).toBe(1);
    const publicUrl = `/reviews/${article.slug}`;
    expect((await authorPage.goto(publicUrl))?.status()).toBe(404);
    await authorPage.goto(articleUrl);
    await authorPage.getByRole("button", { name: "Submit for editorial review" }).click();
    await expect(authorPage.getByText("Editorial status updated.")).toBeVisible();

    await signup(editorPage, editor);
    await db.user.update({ where: { email: editor.email }, data: { role: "EDITOR" } });
    await editorPage.goto(articleUrl);
    await editorPage.getByLabel("Required changes").fill("Please expand the analysis of the performances.");
    await editorPage.getByRole("button", { name: "Request changes" }).click();
    await expect(editorPage.getByText("Editorial status updated.")).toBeVisible();
    await authorPage.goto(articleUrl);
    await authorPage.getByLabel(/Article \(80/).fill("This revised piece expands the analysis of acting, direction, editing and story. The interplay of performances and pacing now grounds the original critical argument and supports the editorial score.");
    await authorPage.getByRole("button", { name: "Save draft changes" }).click();
    await expect(authorPage.getByText("Draft changes saved.")).toBeVisible();
    await authorPage.getByRole("button", { name: "Submit for editorial review" }).click();
    await expect(authorPage.getByText("Editorial status updated.")).toBeVisible();
    await editorPage.goto(articleUrl);
    await editorPage.getByRole("button", { name: "Approve article" }).click();
    await expect(editorPage.getByText("Editorial status updated.")).toBeVisible();
    await editorPage.getByRole("button", { name: "Publish or schedule" }).click();
    await expect(editorPage.getByRole("link", { name: /Read published article/ })).toBeVisible();
    await authorPage.goto(publicUrl);
    await expect(authorPage.getByRole("heading", { name: `A considered review of ${id}` })).toBeVisible();
    await expect(authorPage.getByText("9/10")).toBeVisible();
    await authorPage.goto(`/movies/${movie.slug}`);
    await expect(authorPage.locator('.scoreComparison [data-score="critic"]')).toContainText("1 critic review");
    await expect(authorPage.locator('.scoreComparison [data-score="members"]')).toContainText("from 0 ratings");
    const existingMovieId = (await db.work.findUniqueOrThrow({ where: { id: movie.id } })).id;
    expect(existingMovieId).toBe(movie.id);
    await editorPage.goto(articleUrl);
    await editorPage.getByRole("button", { name: "Archive publication" }).click();
    await expect(editorPage.getByText("Editorial status updated.")).toBeVisible();
    expect((await authorPage.goto(publicUrl))?.status()).toBe(404);
    expect(await db.editorialEvent.count({ where: { articleId: article.id } })).toBeGreaterThanOrEqual(7);
    expect(await db.editorialRevision.count({ where: { articleId: article.id } })).toBe(2);
  } finally {
    await db.editorialArticle.deleteMany({ where: { workId: movie.id } });
    await db.work.delete({ where: { id: movie.id } });
    await db.user.deleteMany({ where: { email: { in: [author.email, editor.email] } } });
    await authorContext.close(); await editorContext.close(); await db.$disconnect();
  }
});

test("editorial: scheduled article stays private and member cannot enter Studio", async ({ page }) => {
  const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const admin = account();
  const id = randomUUID().slice(0, 8);
  const movie = await createFilm(db, { slug: `scheduled-film-${id}`, title: `Scheduled Film ${id}`, releaseYear: 2025, director: "Test Director", synopsis: "Schedule test film.", genres: ["Drama"] });
  try {
    await signup(page, admin);
    expect((await page.goto("/studio"))?.status()).toBe(404);
    await db.user.update({ where: { email: admin.email }, data: { role: "ADMIN" } });
    await enterArticle(page, `${movie.title} (2025)`, id);
    const path = new URL(page.url()).pathname;
    const article = await db.editorialArticle.findFirstOrThrow({ where: { workId: movie.id } });
    await page.getByRole("button", { name: "Submit for editorial review" }).click();
    await expect(page.getByText("Editorial status updated.")).toBeVisible();
    await page.getByLabel("Override explanation").fill("Administrative bootstrap override for an isolated test article.");
    await page.getByRole("button", { name: "Approve article" }).click();
    await expect(page.getByText("Editorial status updated.")).toBeVisible();
    const future = new Date(Date.now() + 7 * 24 * 3600_000).toISOString().replace(/\.\d{3}Z$/, "Z");
    await page.getByLabel(/Publish at/).fill(future);
    await page.getByRole("button", { name: "Publish or schedule" }).click();
    await expect(page.getByText(/Scheduled for/)).toBeVisible();
    expect((await page.goto(`/reviews/${article.slug}`))?.status()).toBe(404);
    await page.goto("/reviews");
    await expect(page.getByText(`A considered review of ${id}`)).toHaveCount(0);
    await page.goto(path);
    await expect(page.getByText(/Scheduled for/)).toBeVisible();
  } finally {
    await db.editorialArticle.deleteMany({ where: { workId: movie.id } });
    await db.work.delete({ where: { id: movie.id } });
    await db.user.deleteMany({ where: { email: admin.email } });
    await db.$disconnect();
  }
});
