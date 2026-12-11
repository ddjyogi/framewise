import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { createFilm } from "./support/films";

test("cast, original language, production country and genre filters find imported catalogue metadata", async ({ page }) => {
  const prisma = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const id = randomUUID().slice(0, 8);
  const title = `World Film ${id}`;
  const actor = `Fictional Actor ${id}`;
  const slug = `world-film-${id}`;
  try {
    await createFilm(prisma, {
      slug, title, releaseYear: 2024, synopsis: "Fictional international film for discovery testing.", director: "Director Test",
      genres: ["Drama"], originalLanguage: "hi", originCountries: ["IN"], castSearchText: actor,
    });
    await page.goto(`/movies?q=${encodeURIComponent(actor)}&language=hi&country=IN&genre=Drama&year=2024`);
    const movieLink = page.getByRole("link", { name: new RegExp(title) });
    await expect(movieLink).toHaveCount(1);
    // Check the destination before clicking so a broken href cannot appear as a slow route.
    await expect(movieLink).toHaveAttribute("href", `/movies/${slug}`);
    // Subscribe before clicking; a busy Next.js dev server can take longer than
    // Playwright's default 5-second assertion timeout to finish route navigation.
    await Promise.all([
      page.waitForURL((url) => url.pathname === `/movies/${slug}`, { timeout: 30_000 }),
      movieLink.click(),
    ]);
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible({ timeout: 15_000 });
    await page.goto(`/movies?q=${encodeURIComponent(actor)}&language=fr`);
    await expect(page.getByText("No movies found")).toBeVisible();
  } finally {
    await prisma.work.deleteMany({ where: { slug } });
    await prisma.$disconnect();
  }
});

test("Discover shows only explicitly curated films in the editorial section", async ({ page }) => {
  const prisma = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const id = randomUUID().slice(0, 8);
  const slug = `editor-pick-${id}`;
  const title = `Editor's Choice ${id}`;
  try {
    await createFilm(prisma, {
      slug, title, synopsis: "An isolated curated movie.", releaseYear: 2023,
      director: "FRAMEWISE Tests", genres: ["Drama"], editorPick: true,
    });
    await page.goto("/discover");
    const section = page.locator(".discoverySection").filter({ has: page.getByRole("heading", { name: "Editor's picks" }) });
    await expect(section.getByRole("link", { name: new RegExp(title) })).toBeVisible();
    const denied = await page.goto("/admin/curation");
    expect(denied?.status()).toBe(404);
  } finally {
    await prisma.work.deleteMany({ where: { slug } });
    await prisma.$disconnect();
  }
});

test("administrator can feature and unfeature a film without changing its identity", async ({ page }) => {
  const prisma = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const id = randomUUID().slice(0, 8);
  const handle = `curator_${id}`;
  const title = `Curated Film ${id}`;
  const slug = `curated-film-${id}`;
  try {
    const movie = await createFilm(prisma, { title, slug, releaseYear: 2021, director: "Test Curator", synopsis: "Curated E2E fixture.", genres: ["Drama"] });
    await page.goto("/signup");
    await page.getByRole("textbox", { name: "Email" }).fill(`${handle}@example.invalid`);
    await page.getByRole("textbox", { name: "Handle" }).fill(handle);
    await page.getByLabel(/Password/).fill(`Framewise-Test-${id}!`);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/movies(?:\?|$)/, { timeout: 20_000 }); // sign-up can be slow while the test server compiles
    const user = await prisma.user.findUniqueOrThrow({ where: { handle } });
    await prisma.user.update({ where: { id: user.id }, data: { role: "ADMIN" } });
    await page.goto(`/admin/curation?q=${encodeURIComponent(title)}`);
    await expect(page.getByRole("heading", { name: "Editor's Picks" })).toBeVisible();
    await page.getByRole("button", { name: "Feature film" }).click();
    await expect.poll(async () => (await prisma.work.findUniqueOrThrow({ where: { id: movie.id } })).editorPick).toBe(true);
    await page.goto("/discover");
    const picks = page.locator(".discoverySection").filter({ has: page.getByRole("heading", { name: "Editor's picks" }) });
    await expect(picks.getByRole("link", { name: new RegExp(title) })).toBeVisible();
    await page.goto(`/admin/curation?q=${encodeURIComponent(title)}`);
    await page.getByRole("button", { name: "Remove pick" }).click();
    await expect.poll(async () => (await prisma.work.findUniqueOrThrow({ where: { id: movie.id } })).editorPick).toBe(false);
    await expect(prisma.work.findUniqueOrThrow({ where: { id: movie.id } })).resolves.toMatchObject({ slug, id: movie.id });
  } finally {
    await prisma.work.deleteMany({ where: { slug } });
    await prisma.user.deleteMany({ where: { handle } });
    await prisma.$disconnect();
  }
});
