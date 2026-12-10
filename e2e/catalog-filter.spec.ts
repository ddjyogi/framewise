import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { createFilm } from "./support/films";

test("local catalogue filters preserve movie identity and navigation", async ({ page }) => {
  const prisma = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const suffix = randomUUID().replaceAll("-", "").slice(0, 8);
  const title = `Filter Sample ${suffix}`;
  const slug = `filter-sample-${suffix}`;
  try {
    await createFilm(prisma, { title, slug, releaseYear: 2025, director: "Test Director", genres: ["Drama"], synopsis: "Isolated catalogue filter acceptance test movie." });
    await page.goto(`/movies?q=${encodeURIComponent(title)}&genre=Drama&year=2025`);
    await expect(page.getByRole("link", { name: new RegExp(title) })).toHaveCount(1);
    await page.getByRole("link", { name: new RegExp(title) }).click();
    // The dev server may compile the film page on first visit (4.8s seen on Windows), so allow for it.
    await expect(page).toHaveURL(new RegExp(`/movies/${slug}`), { timeout: 15_000 });
    await page.goto(`/movies?q=${encodeURIComponent(title)}&genre=Comedy`);
    await expect(page.getByText("No movies found")).toBeVisible();
  } finally {
    await prisma.work.deleteMany({ where: { slug } });
    await prisma.$disconnect();
  }
});
