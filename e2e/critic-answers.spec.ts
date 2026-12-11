import { expect, test, type Page, type TestInfo } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { createFilm } from "./support/films";

// Step 2.3: critics answer the film's genre questions in Studio; the film page uses them once published.
const BASE = "http://127.0.0.1:3103";
const key = () => randomUUID().replaceAll("-", "").slice(0, 10);

function newAccount(prefix: string) {
  const id = key();
  return { email: `${prefix}_${id}@example.invalid`, handle: `${prefix}_${id}`, password: `Framewise-Critic-${id}!` };
}

async function signup(page: Page, account: ReturnType<typeof newAccount>) {
  await page.goto("/signup");
  await page.getByRole("textbox", { name: "Email" }).fill(account.email);
  await page.getByRole("textbox", { name: "Handle" }).fill(account.handle);
  await page.getByLabel(/Password/).fill(account.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/movies(?:\?|$)/, { timeout: 20_000 });
}

test.describe("Step 2.3 critic answers in Studio", () => {
  const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const run = key();
  const emails: string[] = [];
  const articleIds: string[] = [];
  let film = { id: "", slug: "" };

  test.beforeAll(async () => {
    const created = await createFilm(db, {
      slug: `critic-answers-${run}`, title: `Critic Answers ${run}`, releaseYear: 2025, director: "FRAMEWISE tests",
      synopsis: "A film used to test critic answers.", genres: ["Action", "Thriller"],
    });
    film = { id: created.id, slug: created.slug };
  });

  test.afterAll(async () => {
    await db.editorialArticle.deleteMany({ where: { id: { in: articleIds } } });
    await db.user.deleteMany({ where: { email: { in: emails } } });
    await db.work.deleteMany({ where: { id: film.id } });
    await db.$disconnect();
  });

  async function critic(page: Page) {
    const account = newAccount("critic");
    emails.push(account.email);
    await signup(page, account);
    const user = await db.user.update({ where: { email: account.email }, data: { role: "CONTRIBUTOR" } });
    const article = await db.editorialArticle.create({ data: {
      slug: `critic-answers-${key()}`, title: `A test review ${run}`, type: "REVIEW", excerpt: "A short test excerpt for the review.",
      body: "A test review body that is long enough.", score: 7, workId: film.id, authorId: user.id,
    } });
    articleIds.push(article.id);
    return { user, article };
  }

  test("a critic answers in Studio, and the film page shows it only once published", async ({ page }) => {
    const { article } = await critic(page);
    await page.goto(`/studio/articles/${article.id}`);
    const section = page.getByRole("region", { name: "Your answers for the film page" });
    await expect(section).toBeVisible();
    await expect(section.getByRole("link", { name: "Action" })).toHaveAttribute("aria-current", "true");

    const villain = section.getByRole("group", { name: "How was the villain?" });
    await villain.getByRole("radio", { name: "Loved it" }).check();
    await villain.getByLabel(/Note/).fill(`Menacing in every scene ${run}`);
    await section.getByRole("group", { name: "Could you follow the fights and stunts?" }).getByRole("radio", { name: "Mixed" }).check();
    await section.getByRole("button", { name: "Save answers" }).click();
    await expect(page.locator("p.notice[role=status]")).toHaveText("Your answers for the film page are saved.");

    const saved = await db.editorialArticle.findUniqueOrThrow({ where: { id: article.id }, include: { aspectAnswers: true } });
    expect(saved.lens).toBe("action");
    expect(saved.aspectAnswers.map((a) => [a.aspect, a.verdict, a.note]).sort()).toEqual([
      ["fights-stunts", "MIXED", null],
      ["villain", "LOVED", `Menacing in every scene ${run}`],
    ]);
    await expect(villain.getByRole("radio", { name: "Loved it" })).toBeChecked();
    await expect(page.locator(".auditRow").filter({ hasText: "ASPECTS_EDIT" })).toHaveCount(1);

    // A draft's answers never reach the public film page.
    await page.goto(`/movies/${film.slug}`);
    await expect(page.getByText("Too early to tell.")).toBeVisible();
    await expect(page.getByText(`Menacing in every scene ${run}`)).toHaveCount(0);

    await db.editorialArticle.update({ where: { id: article.id }, data: { status: "PUBLISHED", publishAt: new Date(Date.now() - 60_000) } });
    await page.goto(`/movies/${film.slug}`);
    const loved = page.locator(".keyGroup-loved");
    await expect(loved.getByText("Villain")).toBeVisible();
    await expect(loved.getByText(`“Menacing in every scene ${run}”`)).toBeVisible();
    await expect(loved.getByText("The critic", { exact: true })).toBeVisible();
    await expect(page.locator(".keyGroup-divided").getByText("Critic: mixed")).toBeVisible();
  });

  test("switching genre keeps shared topics and says which answers go", async ({ page }) => {
    const { article } = await critic(page);
    await page.goto(`/studio/articles/${article.id}`);
    const section = page.getByRole("region", { name: "Your answers for the film page" });
    await section.getByRole("group", { name: "How was the villain?" }).getByRole("radio", { name: "Loved it" }).check();
    await section.getByRole("group", { name: "Did the story hold together?" }).getByRole("radio", { name: "Didn't work" }).check();
    await section.getByRole("button", { name: "Save answers" }).click();
    await expect(page.locator("p.notice[role=status]")).toContainText("saved");

    await section.getByRole("link", { name: "Thriller" }).click();
    await expect(page).toHaveURL(/\?lens=thriller#critic-answers$/);
    await expect(section.getByRole("note")).toContainText("removes your answers on Villain");
    await expect(section.getByRole("group", { name: "Did the story hold together?" }).getByRole("radio", { name: "Didn't work" })).toBeChecked();
    await section.getByRole("button", { name: "Save answers" }).click();
    await expect(page.locator("p.notice[role=status]")).toContainText("saved");

    const saved = await db.editorialArticle.findUniqueOrThrow({ where: { id: article.id }, include: { aspectAnswers: true } });
    expect(saved.lens).toBe("thriller");
    expect(saved.aspectAnswers.map((a) => a.aspect)).toEqual(["story"]);
  });

  test("editors see the answers but cannot change them", async ({ page, browser }) => {
    const { article } = await critic(page);
    await db.editorialAspectAnswer.create({ data: { articleId: article.id, aspect: "villain", verdict: "LOVED", note: "Menacing" } });
    await db.editorialArticle.update({ where: { id: article.id }, data: { lens: "action" } });

    const editorContext = await browser.newContext();
    const editorPage = await editorContext.newPage();
    const editor = newAccount("editor");
    emails.push(editor.email);
    await signup(editorPage, editor);
    await db.user.update({ where: { email: editor.email }, data: { role: "EDITOR" } });
    await editorPage.goto(`/studio/articles/${article.id}`);
    const section = editorPage.getByRole("region", { name: "Answers for the film page" });
    await expect(section).toContainText("Villain");
    await expect(section).toContainText("Loved it");
    await expect(section.getByRole("button", { name: "Save answers" })).toHaveCount(0);
    await editorContext.close();
  });

  for (const theme of ["dark", "light"] as const) {
    test(`the Studio answers pass WCAG A/AA checks in ${theme}`, async ({ page, context }, testInfo: TestInfo) => {
      await context.addCookies([{ name: "fw_theme", value: theme, url: BASE }]);
      const { article } = await critic(page);
      for (const width of [1280, 360]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/studio/articles/${article.id}#critic-answers`);
        await page.getByRole("group", { name: "How was the villain?" }).getByRole("radio", { name: "Loved it" }).check();
        const result = await new AxeBuilder({ page }).include("#critic-answers")
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"]).analyze();
        await testInfo.attach(`critic-${theme}-${width}.json`, { body: Buffer.from(JSON.stringify(result.violations, null, 2)), contentType: "application/json" });
        expect(result.violations, JSON.stringify(result.violations, null, 2)).toEqual([]);
      }
    });
  }
});
