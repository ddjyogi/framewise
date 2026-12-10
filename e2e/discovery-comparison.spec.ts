import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { createFilm } from "./support/films";

const suffix = () => randomUUID().replaceAll("-", "").slice(0, 12);
const dbForTests = () => new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });

async function comparisonFilm(db: PrismaClient, name: string, token: string, runtimeMinutes: number, genres: string[]) {
  return createFilm(db, {
    title: name, slug: `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${suffix()}`,
    director: "M42 Test Director", synopsis: `A quiet voyage through ${token} and a difficult family decision.`,
    tagline: `M42 ${token} story`, genres, releaseYear: 2025,
    runtimeMinutes, originalLanguage: "en", originCountries: ["CA"],
  });
}

test("M4.2 compare two catalogue films and distinguish community from editorial scores", async ({ page }) => {
  test.setTimeout(120_000);
  const db = dbForTests();
  const token = suffix();
  const films = [];
  try {
    films.push(await comparisonFilm(db, `M42 Alpha ${token}`, token, 82, ["Drama", "Mystery"]));
    films.push(await comparisonFilm(db, `M42 Beta ${token}`, token, 134, ["Drama", "Mystery"]));
    await page.goto(`/movies?q=${token}`);
    for (const film of films) await expect(page.getByRole("checkbox", { name: `Compare ${film.title}` })).toBeVisible();
    for (const film of films) await page.getByRole("checkbox", { name: `Compare ${film.title}` }).check();
    await page.getByRole("button", { name: "Compare selected films" }).click();
    await expect(page).toHaveURL(/\/compare\?/, { timeout: 20_000 });
    await expect(page.getByRole("heading", { name: "Compare films" })).toBeVisible();
    await expect(page.getByRole("table", { name: "Side-by-side film comparison" })).toBeVisible();
    for (const film of films) await expect(page.getByRole("columnheader").filter({ hasText: film.title })).toBeVisible();
    await expect(page.getByRole("cell", { name: "82 minutes" })).toBeVisible();
    await expect(page.getByRole("cell", { name: "134 minutes" })).toBeVisible();
    await expect(page.getByRole("rowheader", { name: "Community score" })).toBeVisible();
    await expect(page.getByRole("rowheader", { name: "Editorial score" })).toBeVisible();
    await page.goto(`/compare?film=${films[0].slug}&film=${films[0].slug}`);
    await expect(page.getByText("Select two or three different films on the Movies page")).toBeVisible();
  } finally {
    if (films.length) await db.work.deleteMany({ where: { id: { in: films.map((film) => film.id) } } });
    await db.$disconnect();
  }
});

test("M4.2 genre hub, running-time filters, and explainable related-film comparison", async ({ page }) => {
  test.setTimeout(120_000);
  const db = dbForTests();
  const token = suffix();
  const films = [];
  try {
    films.push(await comparisonFilm(db, `M42 Short ${token}`, token, 86, ["Documentary", "Mystery"]));
    films.push(await comparisonFilm(db, `M42 Long ${token}`, token, 164, ["Documentary", "Mystery"]));
    await page.goto("/genres");
    await expect(page.getByRole("heading", { name: "Browse genres" })).toBeVisible();
    const documentary = page.getByRole("link", { name: /Documentary\s+\d+\s+films?\s+in FRAMEWISE\s+Explore films/ });
    await expect(documentary).toBeVisible();
    await expect(documentary).not.toHaveAttribute("aria-label");
    await page.goto(`/movies?q=${token}&runtime=short`);
    await expect(page.getByRole("heading", { name: films[0].title })).toBeVisible();
    await expect(page.getByRole("heading", { name: films[1].title })).toHaveCount(0);
    await page.goto(`/movies?q=${token}&runtime=long`);
    await expect(page.getByRole("heading", { name: films[1].title })).toBeVisible();
    await expect(page.getByRole("heading", { name: films[0].title })).toHaveCount(0);
    await page.goto(`/movies/${films[0].slug}`);
    await expect(page.getByRole("link", { name: `Compare with ${films[1].title}` })).toBeVisible();
    await page.getByRole("link", { name: `Compare with ${films[1].title}` }).click();
    await expect(page).toHaveURL(/\/compare\?/, { timeout: 20_000 });
    await expect(page.getByRole("columnheader").filter({ hasText: films[1].title })).toBeVisible();
  } finally {
    if (films.length) await db.work.deleteMany({ where: { id: { in: films.map((film) => film.id) } } });
    await db.$disconnect();
  }
});
