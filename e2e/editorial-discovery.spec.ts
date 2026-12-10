import { test, expect } from "@playwright/test";
import { PrismaClient, type EditorialType, type EditorialStatus } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { createFilm } from "./support/films";

function suffix() { return randomUUID().replaceAll("-", "").slice(0, 10); }
function testDb() { return new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } }); }
function publication(status: EditorialStatus, daysFromNow = -1) {
  return status === "DRAFT" ? null : new Date(Date.now() + daysFromNow * 86400_000);
}

async function seedArticle(db: PrismaClient, data: {
  token: string; name: string; authorId: string; type?: EditorialType;
  status?: EditorialStatus; workId?: string; daysFromNow?: number; containsSpoilers?: boolean;
}) {
  const type = data.type ?? "REVIEW", status = data.status ?? "PUBLISHED";
  return db.editorialArticle.create({ data: {
    slug: `m43-${data.token}-${data.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    title: `M43 ${data.name} ${data.token}`,
    excerpt: `An original FRAMEWISE ${data.name} synopsis about cinema and film criticism.`,
    body: `In-depth editorial coverage of cinema. ${"The performances and visual storytelling merit careful attention. ".repeat(5)}`,
    authorId: data.authorId, type, status,
    workId: type === "REVIEW" ? data.workId : null,
    score: type === "REVIEW" ? 8 : null,
    publishAt: publication(status, data.daysFromNow),
    containsSpoilers: data.containsSpoilers ?? false,
  } });
}

test("M4.3 editorial search, category and author filters expose only live published articles", async ({ page }) => {
  const db = testDb(), token = suffix();
  const writer = await db.user.create({ data: { email: `m43_writer_${token}@example.invalid`, handle: `m43_writer_${token}`, passwordHash: "not-used", role: "CONTRIBUTOR", displayName: `M43 Critic ${token}` } });
  const hiddenWriter = await db.user.create({ data: { email: `m43_private_${token}@example.invalid`, handle: `m43_private_${token}`, passwordHash: "not-used", role: "CONTRIBUTOR" } });
  const movie = await createFilm(db, { slug: `m43-movie-${token}`, title: `M43 Movie ${token}`, releaseYear: 2026, director: "Test Director", synopsis: "Movie fixture for public editorial discovery.", genres: ["Drama"] });
  try {
    const review = await seedArticle(db, { token, name: "Published Review", authorId: writer.id, workId: movie.id });
    const feature = await seedArticle(db, { token, name: "Published Feature", authorId: writer.id, type: "FEATURE", containsSpoilers: true });
    const future = await seedArticle(db, { token, name: "Future Story", authorId: hiddenWriter.id, type: "FEATURE", daysFromNow: 10 });
    const draft = await seedArticle(db, { token, name: "Private Draft", authorId: hiddenWriter.id, type: "FEATURE", status: "DRAFT" });
    const archive = await seedArticle(db, { token, name: "Archived Story", authorId: hiddenWriter.id, type: "FEATURE", status: "ARCHIVED" });

    await page.goto(`/reviews?q=${token}`);
    await expect(page.getByRole("heading", { name: review.title })).toBeVisible();
    await expect(page.getByRole("heading", { name: feature.title })).toBeVisible();
    for (const privateArticle of [future, draft, archive]) await expect(page.getByText(privateArticle.title)).toHaveCount(0);
    await expect(page.getByText("Contains spoilers — open to reveal the full article.")).toBeVisible();

    await page.goto(`/reviews?q=${token}&type=review`);
    await expect(page.getByRole("heading", { name: review.title })).toBeVisible();
    await expect(page.getByText(feature.title)).toHaveCount(0);
    await page.goto(`/reviews?q=${token}&type=feature&author=${writer.handle}`);
    await expect(page.getByRole("heading", { name: feature.title })).toBeVisible();
    await expect(page.getByText(review.title)).toHaveCount(0);

    await page.goto("/authors");
    await expect(page.getByRole("link", { name: `M43 Critic ${token}` })).toBeVisible();
    await expect(page.getByText(`@${hiddenWriter.handle}`)).toHaveCount(0);
    await page.goto(`/authors/${writer.handle}`);
    await expect(page.getByRole("heading", { name: "Published work (2)" })).toBeVisible();
    await expect(page.getByRole("link", { name: review.title })).toBeVisible();
    await expect(page.getByRole("link", { name: feature.title })).toBeVisible();
    expect((await page.goto(`/reviews/${future.slug}`))?.status()).toBe(404);
  } finally {
    await db.editorialArticle.deleteMany({ where: { authorId: { in: [writer.id, hiddenWriter.id] } } });
    await db.work.delete({ where: { id: movie.id } });
    await db.user.deleteMany({ where: { id: { in: [writer.id, hiddenWriter.id] } } });
    await db.$disconnect();
  }
});

test("M4.3 editorial pagination and related reading preserve public publication boundary", async ({ page }) => {
  const db = testDb(), token = suffix();
  const author = await db.user.create({ data: { email: `m43_many_${token}@example.invalid`, handle: `m43_many_${token}`, passwordHash: "not-used", role: "EDITOR" } });
  const movie = await createFilm(db, { slug: `m43-many-${token}`, title: `M43 Shared Movie ${token}`, releaseYear: 2026, director: "Test Director", synopsis: "Movie fixture for a paginated editorial test.", genres: ["Mystery"] });
  try {
    const stories = [];
    for (let i = 1; i <= 14; i++) {
      stories.push(await seedArticle(db, { token, name: `Series ${i.toString().padStart(2, "0")}`, authorId: author.id, workId: movie.id, daysFromNow: -i }));
    }
    const scheduled = await seedArticle(db, { token, name: "Scheduled Extra", authorId: author.id, workId: movie.id, daysFromNow: 12 });
    const draft = await seedArticle(db, { token, name: "Hidden Extra", authorId: author.id, workId: movie.id, status: "DRAFT" });
    await page.goto(`/reviews?q=${token}`);
    await expect(page.getByRole("status")).toContainText("14 published articles · Page 1 of 2");
    await expect(page.getByRole("link", { name: stories[0].title })).toBeVisible();
    await expect(page.getByRole("link", { name: stories[12].title })).toHaveCount(0);
    const nextHref = await page.getByRole("navigation", { name: "Editorial pages" }).getByRole("link", { name: /Next/ }).getAttribute("href");
    expect(nextHref).toMatch(/page=2/);
    expect((await page.goto(nextHref!, { waitUntil: "domcontentloaded" }))?.status()).toBe(200);
    await expect(page.getByRole("heading", { name: stories[12].title })).toBeVisible();
    await expect(page.getByRole("heading", { name: stories[13].title })).toBeVisible();
    await page.goto(`/reviews/${stories[0].slug}`);
    await expect(page.getByRole("heading", { name: "More editorial reading" })).toBeVisible();
    await expect(page.getByRole("link", { name: stories[1].title })).toBeVisible();
    await expect(page.getByText(scheduled.title)).toHaveCount(0);
    await expect(page.getByText(draft.title)).toHaveCount(0);
    await expect(page.getByText("1 min read", { exact: false })).toBeVisible();
  } finally {
    await db.editorialArticle.deleteMany({ where: { authorId: author.id } });
    await db.work.delete({ where: { id: movie.id } });
    await db.user.delete({ where: { id: author.id } });
    await db.$disconnect();
  }
});
