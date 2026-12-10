import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { createFilm } from "./support/films";

const testDb = () => new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
const token = () => randomUUID().replaceAll("-", "").slice(0, 10);

test("M4.5: spoiler-marked editorial summaries never leak on homepage or article previews", async ({ page }) => {
  test.setTimeout(120_000);
  const db = testDb(), id = token();
  const secret = `M45-SPOILER-ENDING-${id}`;
  const writer = await db.user.create({ data: {
    email: `m45_editor_${id}@example.invalid`, handle: `m45_editor_${id}`, passwordHash: "unused-in-e2e", role: "CONTRIBUTOR",
  } });
  const article = await db.editorialArticle.create({ data: {
    slug: `m45-spoiler-${id}`, title: `M45 Spoiler warning ${id}`,
    excerpt: `This article reveals ${secret} before the reader opts in.`,
    seoDescription: `The unexpected final secret is ${secret} and changes the ending.`,
    body: `The opening is intentionally safe. The ending is ${secret}. The rest is a deliberate article-fixture spoiler.`,
    type: "FEATURE", status: "PUBLISHED", publishAt: new Date(Date.now() - 60_000),
    containsSpoilers: true, authorId: writer.id,
  } });
  try {
    await page.goto("/");
    const teaser = page.locator("article").filter({ has: page.getByRole("link", { name: article.title }) });
    await expect(teaser).toBeVisible();
    await expect(teaser).not.toContainText(secret);
    await expect(teaser).toContainText("contains spoilers");

    await page.goto(`/reviews/${article.slug}`);
    await expect(page.locator(".editorialDek")).not.toContainText(secret);
    const metadataDescriptions = await page.locator('meta[name="description"]').evaluateAll(
      (nodes) => nodes.map((node) => node.getAttribute("content") ?? ""),
    );
    expect(metadataDescriptions.join(" ")).not.toContain(secret);
    const disclosure = page.locator("details").filter({ has: page.getByText("This article contains spoilers — reveal the full text") });
    await expect(disclosure).toBeVisible();
    const protectedText = disclosure.getByText(new RegExp(secret));
    await expect(protectedText).toBeHidden();
    await disclosure.locator("summary").click();
    await expect(protectedText).toBeVisible();
  } finally {
    await db.editorialArticle.delete({ where: { id: article.id } });
    await db.user.delete({ where: { id: writer.id } });
    await db.$disconnect();
  }
});

test("M4.5: film comparison data can be focused and scrolled by keyboard on narrow screens", async ({ page }) => {
  const db = testDb(), id = token();
  const films = await Promise.all(["Alpha", "Beta"].map((name) => createFilm(db, {
    slug: `m45-${name.toLowerCase()}-${id}`, title: `M45 ${name} ${id}`,
    releaseYear: 2025, director: "Test director", synopsis: "A film for accessible comparison testing.", genres: ["Drama"],
  })));
  try {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto(`/compare?film=${films[0].slug}&film=${films[1].slug}`);
    const scroll = page.getByRole("region", { name: "Scrollable film comparison" });
    await expect(scroll).toBeVisible();
    await expect(scroll).toHaveAttribute("tabindex", "0");
    await scroll.focus();
    await expect(scroll).toBeFocused();
    const dims = await scroll.evaluate((element) => ({ client: element.clientWidth, full: element.scrollWidth }));
    expect(dims.full).toBeGreaterThan(dims.client);
    await expect(page.getByRole("table", { name: "Side-by-side film comparison" })).toBeVisible();
  } finally {
    await db.work.deleteMany({ where: { id: { in: films.map((movie) => movie.id) } } });
    await db.$disconnect();
  }
});
