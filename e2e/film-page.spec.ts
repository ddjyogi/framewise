import { expect, test, type Page, type TestInfo } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { createFilm } from "./support/films";
import { criticAverage, framewiseScore } from "../src/lib/framewise-score";

// Step 2.3 part 2: the film page built from the approved design, on a film with real activity.
const BASE = "http://127.0.0.1:3103";
const key = () => randomUUID().replaceAll("-", "").slice(0, 10);

type Verdict = "LOVED" | "MIXED" | "DIDNT_WORK";

async function axe(page: Page, testInfo: TestInfo, name: string) {
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"])
    .analyze();
  const failures = result.violations.map((v) => ({ rule: v.id, help: v.help, nodes: v.nodes.slice(0, 5).map((n) => n.target) }));
  await testInfo.attach(`${name}.json`, { body: Buffer.from(JSON.stringify(failures, null, 2)), contentType: "application/json" });
  expect(failures, `${name}: axe WCAG A/AA violations\n${JSON.stringify(failures, null, 2)}`).toEqual([]);
}

test.describe("Step 2.3 film page", () => {
  const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const run = key();
  const workIds: string[] = [];
  const userIds: string[] = [];
  const articleIds: string[] = [];
  let film = { slug: "", title: "" };
  let emptyFilm = { slug: "" };
  const scores = [9, 8, 7, 8, 9, 7, 8, 9, 6, 9, 8, 8];
  const articleTitle = `A ferocious thriller that never knows when to cut ${run}`;
  const otherHeadline = `A quiet triumph of nerve ${run}`;
  const spoilerBody = `The hero dies in the final reel, which changes everything ${run}.`;
  const veteranBody = `A veteran reviewer's careful take on the set pieces and the villain ${run}.`;

  test.beforeAll(async () => {
    const created = await createFilm(db, {
      slug: `film-page-${run}`, title: `Film Page ${run}`, releaseYear: 2025, director: "FRAMEWISE tests",
      synopsis: "An undercover operative enters the underworld to dismantle it from within.",
      genres: ["Action", "Thriller"], runtimeMinutes: 214, originalLanguage: "hi", originCountries: ["IN"],
    });
    film = { slug: created.slug, title: created.title };
    workIds.push(created.id);
    const empty = await createFilm(db, {
      slug: `film-page-empty-${run}`, title: `Quiet Film ${run}`, releaseYear: 2024, director: "FRAMEWISE tests",
      synopsis: "A film nobody has rated yet.", genres: ["Drama"],
    });
    emptyFilm = { slug: empty.slug };
    workIds.push(empty.id);

    // Twelve members rate and answer; their answers put Villain in Loved, Story in Didn't land and Tension in Divided.
    const members = await Promise.all(scores.map((_, i) => db.user.create({
      data: { email: `fp_${run}_${i}@example.invalid`, handle: `fp_${run}_${i}`, passwordHash: "x" },
    })));
    userIds.push(...members.map((m) => m.id));
    const answer = (i: number, aspect: string, verdict: Verdict, note?: string) =>
      ({ userId: members[i].id, workId: created.id, aspect, verdict, note: note ?? null });
    await db.rating.createMany({ data: members.map((m, i) => ({ userId: m.id, workId: created.id, score: scores[i], lens: "action", expectation: i < 10 ? "MET" as const : "FELL_SHORT" as const })) });
    await db.aspectAnswer.createMany({
      data: members.flatMap((_, i) => [
        answer(i, "villain", i < 11 ? "LOVED" : "MIXED", i === 0 ? `Menacing in every scene ${run}` : undefined),
        answer(i, "story", i < 8 ? "DIDNT_WORK" : "MIXED", i === 1 ? `An hour too long ${run}` : undefined),
        answer(i, "tension", (["LOVED", "MIXED", "DIDNT_WORK"] as Verdict[])[i % 3]),
      ]),
    });
    // Member 11 is a veteran: four other reviewed films give them the Reviewer · 5 badge.
    for (let n = 0; n < 4; n++) {
      const other = await createFilm(db, {
        slug: `film-page-vet-${run}-${n}`, title: `Veteran Film ${run} ${n}`, releaseYear: 2020, director: "FRAMEWISE tests",
        synopsis: "A film the veteran reviewed.", genres: ["Drama"],
      });
      workIds.push(other.id);
      await db.review.create({ data: { userId: members[11].id, workId: other.id, body: `Another thoughtful review number ${n} for the badge.` } });
    }
    await db.review.createMany({
      data: members.map((m, i) => ({
        userId: m.id, workId: created.id,
        body: i === 11 ? veteranBody : i === 3 ? spoilerBody : `Member ${i} thought the action was strong and the story too long ${run}.`,
        containsSpoilers: i === 3,
        createdAt: new Date(Date.now() - (12 - i) * 60_000),
      })),
    });

    const critic = await db.user.create({ data: { email: `fp_critic_${run}@example.invalid`, handle: `critic_${run}`, passwordHash: "x", role: "EDITOR", displayName: "Yogi Critic" } });
    userIds.push(critic.id);
    const publishAt = new Date(Date.now() - 3_600_000);
    const article = await db.editorialArticle.create({ data: {
      slug: `fp-review-${run}`, title: articleTitle, type: "REVIEW", status: "PUBLISHED", publishAt, score: 8,
      excerpt: "The underworld has real menace and the action lands hard, but length is mistaken for weight.",
      body: "A full test critique.", workId: created.id, authorId: critic.id, lens: "action",
      aspectAnswers: { create: [{ aspect: "villain", verdict: "LOVED" }, { aspect: "fights-stunts", verdict: "MIXED", note: "Cut too fast" }] },
    } });
    articleIds.push(article.id);
    const other = await createFilm(db, {
      slug: `film-page-other-${run}`, title: `Other Verdict Film ${run}`, releaseYear: 2019, director: "FRAMEWISE tests",
      synopsis: "Another film with a critic review.", genres: ["Drama"],
    });
    workIds.push(other.id);
    const otherArticle = await db.editorialArticle.create({ data: {
      // Newest of all, so it is among the three verdicts whatever other tests published earlier.
      slug: `fp-other-${run}`, title: otherHeadline, type: "REVIEW", status: "PUBLISHED", publishAt: new Date(Date.now() - 1000), score: 9,
      excerpt: "A second review.", body: "A full test critique.", workId: other.id, authorId: critic.id,
    } });
    articleIds.push(otherArticle.id);
  });

  test.afterAll(async () => {
    await db.editorialArticle.deleteMany({ where: { id: { in: articleIds } } });
    await db.work.deleteMany({ where: { id: { in: workIds } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
    await db.$disconnect();
  });

  test("shows the blended score, the critic's verdict and what people think", async ({ page }) => {
    await page.goto(`/movies/${film.slug}`);
    const members = { count: scores.length, mean: scores.reduce((a, b) => a + b, 0) / scores.length };
    const expected = framewiseScore(criticAverage([8]), members);
    if (expected.kind === "none") throw new Error("fixture should have a score");
    await expect(page.getByRole("img", { name: `FRAMEWISE score ${expected.value.toFixed(1).replace(/\.0$/, "")} out of 10` })).toBeVisible();
    await expect(page.getByText(`Critic 8 · Members ${members.mean.toFixed(1)} from 12 ratings`)).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: film.title })).toBeVisible();
    await expect(page.getByText("3 h 34 min").first()).toBeVisible();
    await expect(page.locator(".filmFacts")).toContainText("Hindi");
    await expect(page.locator(".filmFacts")).toContainText("India");

    await expect(page.getByRole("heading", { name: articleTitle })).toBeVisible();
    await expect(page.getByText("The critic's verdict · 8 out of 10")).toBeVisible();
    await expect(page.getByRole("link", { name: /Read the full critique/ }).first()).toHaveAttribute("href", `/reviews/fp-review-${run}`);

    await expect(page.getByText("Judged as an action film · 12 member ratings and the critic")).toBeVisible();
    await expect(page.getByText("83% say it met or beat their expectations")).toBeVisible();
    await expect(page.getByText("Members loved the villain.")).toBeVisible();
    const loved = page.locator(".keyGroup-loved");
    await expect(loved.getByText("Villain")).toBeVisible();
    await expect(loved.getByText(`“Menacing in every scene ${run}”`)).toBeVisible();
    await expect(page.locator(".keyGroup-nope").getByText("Story")).toBeVisible();
    await expect(page.locator(".keyGroup-divided").getByText("Tension and stakes")).toBeVisible();
    // Fights were answered only by the critic: grouped by the critic and labelled as theirs.
    await expect(page.locator(".keyGroup-divided").getByText("Critic: mixed")).toBeVisible();

    await page.getByText("See the full breakdown").click();
    await expect(page.getByRole("img", { name: /^Villain: 92% loved it, 8% mixed, 0% didn't work, of 12$/ })).toBeVisible();
  });

  test("can be judged as another of the film's genres", async ({ page }) => {
    await page.goto(`/movies/${film.slug}`);
    await page.getByRole("navigation", { name: "Judge it as another of its genres" }).getByRole("link", { name: "Thriller" }).click();
    await expect(page).toHaveURL(/\?lens=thriller#think$/);
    await expect(page.getByText(/^Judged as a thriller/)).toBeVisible();
    await expect(page.locator(".keyGroup-nope").getByText("Story")).toBeVisible();
    await expect(page.locator(".filmFacts")).toContainText("Thriller");
  });

  test("reviews put badge holders first, hide spoilers until asked, page by ten and have a critic tab", async ({ page }) => {
    await page.goto(`/movies/${film.slug}`);
    await expect(page.getByRole("link", { name: "Members · 12" })).toHaveAttribute("aria-current", "true");
    const cards = page.locator("#reviews .reviewCard");
    await expect(cards).toHaveCount(10);
    await expect(cards.first()).toContainText(veteranBody);
    await expect(cards.first().getByText("Reviewer · 5")).toBeVisible();
    await expect(cards.first()).toContainText("8 /10");

    await expect(page.getByText(spoilerBody)).toBeHidden();
    const spoiler = page.locator("#reviews .spoilerReveal");
    await spoiler.getByText("Contains spoilers — reveal review").click();
    await expect(page.getByText(spoilerBody)).toBeVisible();

    await page.getByRole("link", { name: "Show 2 more member reviews" }).click();
    await expect(page).toHaveURL(/show=20#reviews$/);
    await expect(cards).toHaveCount(12);
    await expect(page.getByRole("link", { name: /Show .* more member review/ })).toHaveCount(0);

    await page.getByRole("link", { name: "Critic · 1" }).click();
    await expect(page).toHaveURL(/tab=critic#reviews$/);
    await expect(page.getByRole("link", { name: "Critic · 1" })).toHaveAttribute("aria-current", "true");
    await expect(page.locator("#reviews").getByRole("heading", { name: articleTitle })).toBeVisible();
    await expect(page.locator("#reviews").getByText("FRAMEWISE critic")).toBeVisible();
  });

  test("shows other critics' verdicts", async ({ page }) => {
    await page.goto(`/movies/${film.slug}`);
    const more = page.getByRole("region", { name: "More verdicts" });
    await expect(more.getByText(otherHeadline)).toBeVisible();
    await expect(more.getByText(articleTitle)).toHaveCount(0);
  });

  test("a film with no activity says so plainly", async ({ page }) => {
    await page.goto(`/movies/${emptyFilm.slug}`);
    await expect(page.getByRole("img", { name: "No FRAMEWISE score yet" })).toBeVisible();
    await expect(page.getByText("Needs 3 more member ratings or a critic review")).toBeVisible();
    await expect(page.getByText("No FRAMEWISE critic has reviewed this film yet.", { exact: false })).toBeVisible();
    await expect(page.getByText("Too early to tell.")).toBeVisible();
    await expect(page.getByText("No member reviews yet.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Sign in to rate" })).toHaveAttribute("href", "/login");
  });

  for (const theme of ["dark", "light"] as const) {
    test(`the full film page passes WCAG A/AA checks in ${theme}, desktop and phone`, async ({ page, context }, testInfo) => {
      test.setTimeout(120_000);
      await context.addCookies([{ name: "fw_theme", value: theme, url: BASE }]);
      for (const width of [1280, 360]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/movies/${film.slug}`);
        await page.getByText("See the full breakdown").click();
        await page.locator("#reviews .spoilerReveal summary").click();
        await axe(page, testInfo, `film-${theme}-${width}`);
        await page.goto(`/movies/${film.slug}?tab=critic#reviews`);
        await axe(page, testInfo, `film-critic-${theme}-${width}`);
      }
    });
  }
});
