import { expect, test, type Page, type TestInfo } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { createFilm } from "./support/films";
import { ASPECTS, LENSES } from "../src/lib/genre-questions";

// Step 2.3 part 3: the one-tap rating flow and the genre questions.
const BASE = "http://127.0.0.1:3103";
const key = () => randomUUID().replaceAll("-", "").slice(0, 10);

function newAccount() {
  const id = key();
  return { email: `rate_${id}@example.invalid`, handle: `rate_${id}`, password: `Framewise-Rate-${id}!` };
}

async function signup(page: Page, account: ReturnType<typeof newAccount>) {
  await page.goto("/signup");
  await page.getByRole("textbox", { name: "Email" }).fill(account.email);
  await page.getByRole("textbox", { name: "Handle" }).fill(account.handle);
  await page.getByLabel(/Password/).fill(account.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/movies(?:\?|$)/, { timeout: 20_000 });
}

async function axe(page: Page, testInfo: TestInfo, name: string) {
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"]).analyze();
  const failures = result.violations.map((v) => ({ rule: v.id, help: v.help, nodes: v.nodes.slice(0, 5).map((n) => n.target) }));
  await testInfo.attach(`${name}.json`, { body: Buffer.from(JSON.stringify(failures, null, 2)), contentType: "application/json" });
  expect(failures, `${name}: axe WCAG A/AA violations\n${JSON.stringify(failures, null, 2)}`).toEqual([]);
}

test.describe("Step 2.3 rating flow", () => {
  const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const run = key();
  const emails: string[] = [];
  let film = { id: "", slug: "", title: "" };

  test.beforeAll(async () => {
    const created = await createFilm(db, {
      slug: `rate-flow-${run}`, title: `Rate Flow ${run}`, releaseYear: 2025, director: "FRAMEWISE tests",
      synopsis: "A film used to test the rating flow.", genres: ["Action", "Thriller"],
    });
    film = { id: created.id, slug: created.slug, title: created.title };
  });

  test.afterAll(async () => {
    await db.user.deleteMany({ where: { email: { in: emails } } });
    await db.work.deleteMany({ where: { id: film.id } });
    await db.$disconnect();
  });

  test("rate in one tap, switch genre, answer, skip, and finish with expectations", async ({ page }) => {
    const account = newAccount();
    emails.push(account.email);
    await signup(page, account);
    await page.goto(`/movies/${film.slug}`);
    await page.locator(".filmHero").getByRole("link", { name: "Rate it" }).click();
    await expect(page).toHaveURL(new RegExp(`/movies/${film.slug}/rate$`));
    await expect(page).toHaveTitle(`Rate ${film.title} · Your score | FRAMEWISE`);
    await expect(page.getByRole("heading", { level: 1, name: "How was it?" })).toBeVisible();
    await expect(page.locator(".rateWord")).toHaveText("Tap a number", { useInnerText: true });

    await page.getByRole("radio", { name: "8 · Very good" }).check();
    // The word changes with the choice, by style rules alone (no script).
    await expect(page.locator(".rateWord")).toHaveText("8 · Very good", { useInnerText: true });
    await page.getByRole("button", { name: "Save my rating" }).click();
    await expect(page.getByRole("heading", { name: "Your 8 is in." })).toBeVisible();
    await expect.poll(async () => (await db.rating.findFirst({ where: { workId: film.id, user: { email: account.email } } }))?.score).toBe(8);

    // Judge it as a thriller instead of the default action lens.
    const lens = page.getByRole("group", { name: "Judge it as" });
    await expect(lens.getByRole("radio", { name: "Action" })).toBeChecked();
    await lens.getByRole("radio", { name: "Thriller" }).check();
    await page.getByRole("button", { name: "Answer 7 quick questions" }).click();

    const thriller = LENSES.thriller.aspects.map((k) => ASPECTS[k]);
    await expect(page).toHaveURL(/step=q&n=1$/);
    await expect(page.getByText("Question 1 of 7", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: thriller[0].question })).toBeVisible();
    await page.getByRole("radio", { name: "Loved it" }).check();
    await page.getByLabel("Add a line (optional)").fill(`Kept me guessing ${run}`);
    await page.getByRole("button", { name: "Next", exact: true }).click();

    await expect(page.getByRole("heading", { level: 1, name: thriller[1].question })).toBeVisible();
    await page.getByRole("link", { name: "Skip", exact: true }).click();

    await expect(page.getByRole("heading", { level: 1, name: thriller[2].question })).toBeVisible();
    await page.getByRole("radio", { name: "Didn't work" }).check();
    await page.getByLabel("My line gives away part of the plot").check();
    await page.getByLabel("Add a line (optional)").fill(`The twist is obvious ${run}`);
    await page.getByRole("button", { name: "Next", exact: true }).click();

    // "Next" with nothing chosen moves on like Skip.
    for (const q of thriller.slice(3)) {
      await expect(page.getByRole("heading", { level: 1, name: q.question })).toBeVisible();
      await page.getByRole("button", { name: "Next", exact: true }).click();
    }
    await expect(page.getByText("Question 7 of 7", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "How did it compare with what you expected?" })).toBeVisible();
    await page.getByRole("radio", { name: "Better than I expected" }).check();
    await page.getByRole("button", { name: "Finish" }).click();

    await expect(page.getByRole("heading", { name: "Your answers are live." })).toBeVisible();
    await expect(page.getByRole("img", { name: "Reviewer · 5: 0 of 5" })).toBeVisible();
    await expect(page.getByText("5 more reviews and you earn Reviewer · 5.")).toBeVisible();
    const chips = page.locator(".rateChips");
    await expect(chips).toContainText(`${thriller[0].label}: loved it`);
    await expect(chips).toContainText(`${thriller[2].label}: didn't work`);
    await expect(chips).toContainText("Better than I expected");

    const saved = await db.rating.findFirstOrThrow({ where: { workId: film.id, user: { email: account.email } } });
    expect(saved).toMatchObject({ score: 8, lens: "thriller", expectation: "BEAT" });
    const answers = await db.aspectAnswer.findMany({ where: { workId: film.id, userId: saved.userId }, orderBy: { aspect: "asc" } });
    expect(answers.map((a) => [a.aspect, a.verdict, a.note, a.noteSpoiler]).sort()).toEqual([
      [thriller[0].key, "LOVED", `Kept me guessing ${run}`, false],
      [thriller[2].key, "DIDNT_WORK", `The twist is obvious ${run}`, true],
    ].sort());

    await page.getByRole("link", { name: "Back to the film" }).click();
    await expect(page.getByRole("status")).toContainText("Your rating and answers have been saved.");
    await expect(page.locator(".filmHero").getByRole("link", { name: "You rated it 8 · Change" })).toBeVisible();
    const yours = page.locator("#yours");
    await expect(yours).toContainText("You rated it 8 · Very good.");
    await expect(yours.getByRole("list", { name: "Your answers" })).toContainText(`${thriller[0].label}: loved it`);

    // Coming back to edit shows the earlier answer and note.
    await yours.getByRole("link", { name: /Edit your answers/ }).click();
    await expect(page.getByRole("radio", { name: "Loved it" })).toBeChecked();
    await expect(page.getByLabel("Add a line (optional)")).toHaveValue(`Kept me guessing ${run}`);
  });

  test("every step works before the page's scripts load", async ({ browser }) => {
    const account = newAccount();
    emails.push(account.email);
    const withScripts = await browser.newContext();
    await signup(await withScripts.newPage(), account);
    const storageState = await withScripts.storageState();
    await withScripts.close();

    const context = await browser.newContext({ storageState, javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(`/movies/${film.slug}/rate`);
    await page.getByRole("radio", { name: "6 · Decent" }).check();
    await page.getByRole("button", { name: "Save my rating" }).click();
    await expect(page.getByRole("heading", { name: "Your 6 is in." })).toBeVisible();
    await page.getByRole("button", { name: "Answer 7 quick questions" }).click();
    await expect(page.getByText("Question 1 of 7", { exact: true })).toBeVisible();
    await page.getByRole("radio", { name: "Mixed" }).check();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByText("Question 2 of 7", { exact: true })).toBeVisible();
    await expect.poll(async () => db.aspectAnswer.count({ where: { workId: film.id, user: { email: account.email }, verdict: "MIXED" } })).toBe(1);
    await context.close();
  });

  test("questions wait for a score, and visitors are asked to sign in", async ({ page, browser }) => {
    const guest = await browser.newContext();
    const guestPage = await guest.newPage();
    await guestPage.goto(`/movies/${film.slug}/rate`);
    await expect(guestPage).toHaveURL(/\/login$/);
    await guest.close();

    const account = newAccount();
    emails.push(account.email);
    await signup(page, account);
    await page.goto(`/movies/${film.slug}/rate?step=q&n=3`);
    await expect(page.getByRole("heading", { level: 1, name: "How was it?" })).toBeVisible();
  });

  test("Rate a film in the header finds the film", async ({ page }) => {
    const account = newAccount();
    emails.push(account.email);
    await signup(page, account);
    await page.getByRole("banner").getByRole("link", { name: "Rate a film" }).click();
    // Only this test opens /rate, so the test server compiles it here first: allow for that.
    await expect(page).toHaveURL(/\/rate$/, { timeout: 30_000 });
    await expect(page.getByRole("heading", { level: 1, name: "Which film did you watch?" })).toBeVisible();
    await page.getByRole("searchbox", { name: "Search films to rate" }).fill(film.title);
    await page.getByRole("button", { name: "Search" }).click();
    await page.getByRole("list", { name: `Films matching ${film.title}` }).getByRole("link", { name: new RegExp(film.title) }).click();
    await expect(page.getByRole("heading", { level: 1, name: "How was it?" })).toBeVisible();
  });

  for (const theme of ["dark", "light"] as const) {
    test(`every step passes WCAG A/AA checks in ${theme}, desktop and phone`, async ({ page, context }, testInfo) => {
      test.setTimeout(180_000);
      await context.addCookies([{ name: "fw_theme", value: theme, url: BASE }]);
      const account = newAccount();
      emails.push(account.email);
      await signup(page, account);
      for (const width of [1280, 360]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/movies/${film.slug}/rate`);
        await page.getByRole("radio", { name: "7 · Good" }).check();
        await axe(page, testInfo, `rate-score-${theme}-${width}`);
        await page.getByRole("button", { name: "Save my rating" }).click();
        await expect(page.getByRole("heading", { name: "Your 7 is in." })).toBeVisible();
        await axe(page, testInfo, `rate-saved-${theme}-${width}`);
        await page.getByRole("button", { name: /quick questions|Go through the questions/ }).click();
        await page.getByRole("radio", { name: "Loved it" }).check();
        await axe(page, testInfo, `rate-question-${theme}-${width}`);
        await page.goto(`/movies/${film.slug}/rate?step=q&n=7`);
        await axe(page, testInfo, `rate-expectation-${theme}-${width}`);
        await page.goto(`/movies/${film.slug}/rate?step=done`);
        await axe(page, testInfo, `rate-done-${theme}-${width}`);
        await page.goto(`/rate`);
        await axe(page, testInfo, `rate-picker-${theme}-${width}`);
      }
    });
  }
});
