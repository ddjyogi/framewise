import { expect, test, type Page, type TestInfo } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { createFilm } from "./support/films";

// All fixtures use the isolated framewise_test database enforced by playwright.config.ts.
function newAccount(prefix: string) {
  const id = randomUUID().replaceAll("-", "").slice(0, 12);
  return { email: `${prefix}_${id}@example.invalid`, handle: `${prefix}_${id}`, password: `Framewise-M48-${id}!` };
}

async function signup(page: Page, user: ReturnType<typeof newAccount>) {
  await page.goto("/signup");
  await page.getByRole("textbox", { name: "Email" }).fill(user.email);
  await page.getByRole("textbox", { name: "Handle" }).fill(user.handle);
  await page.getByLabel(/Password/).fill(user.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/movies(?:\?|$)/, { timeout: 20_000 });
}

// Preserve the full axe evidence and fail on every WCAG A/AA violation.
// Automated audits cannot replace testing with assistive technologies.
async function auditAuthenticatedRoutes(
  page: Page,
  testInfo: TestInfo,
  entries: { route: string; width: number }[],
) {
  const audits = [];
  for (const { route, width } of entries) {
    await page.setViewportSize({ width, height: 900 });
    const response = await page.goto(route);
    expect(response?.status(), `${route} must load with the signed-in test user`).toBe(200);
    await expect(page.getByRole("main")).toBeVisible();
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"])
      .analyze();
    audits.push({
      route, viewport: width,
      violations: result.violations.map((violation) => ({
        rule: violation.id,
        impact: violation.impact,
        help: violation.help,
        helpUrl: violation.helpUrl,
        nodes: violation.nodes.map((node) => ({ target: node.target, failureSummary: node.failureSummary })),
      })),
      incompleteRuleCount: result.incomplete.length,
      passedRuleCount: result.passes.length,
    });
  }
  await testInfo.attach("axe-authenticated-audit.json", {
    body: Buffer.from(JSON.stringify({
      note: "Automated WCAG A/AA checks only. Human verification of keyboard, focus, screen reader and incomplete rules remains required.",
      audits,
    }, null, 2)),
    contentType: "application/json",
  });
  const failures = audits.flatMap(({ route, viewport, violations }) =>
    violations.map((violation) => ({
      route, viewport, rule: violation.rule, impact: violation.impact,
      help: violation.help, helpUrl: violation.helpUrl,
      affected: violation.nodes.length, nodes: violation.nodes.slice(0, 5),
    })),
  );
  expect(failures, `Authenticated axe accessibility violations; see axe-authenticated-audit.json.\n${JSON.stringify(failures, null, 2)}`).toEqual([]);
}

test("M4.8: populated member account pages pass WCAG A/AA scans on desktop and mobile", async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const user = newAccount("a11ymem");
  const movieIds: string[] = [];
  try {
    await signup(page, user);
    const member = await db.user.findUniqueOrThrow({ where: { email: user.email } });
    for (let i = 0; i < 2; i++) {
      const key = randomUUID().replaceAll("-", "").slice(0, 10);
      const movie = await createFilm(db, {
        slug: `a11y-member-film-${key}`, title: `Accessibility Member Film ${key}`,
        releaseYear: 2026, director: "FRAMEWISE accessibility tests",
        synopsis: "A test-only film used to audit a populated private member workspace.", genres: ["Drama"],
      });
      movieIds.push(movie.id);
      await db.libraryEntry.create({ data: { userId: member.id, workId: movie.id, state: "WANT", note: `Private viewing note ${i + 1}` } });
      await db.rating.create({ data: { userId: member.id, workId: movie.id, score: 8 } });
      await db.review.create({ data: { userId: member.id, workId: movie.id, body: `A thoughtful review of this accessibility fixture ${i + 1}, including pacing and performances.` } });
    }
    await auditAuthenticatedRoutes(page, testInfo, [
      { route: "/me", width: 1280 },
      { route: "/me/profile", width: 1280 },
      { route: "/me/ratings", width: 1280 },
      { route: "/me/reviews", width: 1280 },
      { route: "/watchlist", width: 1280 },
      { route: "/me", width: 360 },
      { route: "/watchlist", width: 360 },
    ]);
    await page.goto("/watchlist");
    for (const id of movieIds) {
      const movie = await db.work.findUniqueOrThrow({ where: { id } });
      await expect(page.getByRole("button", { name: `Mark as watched — ${movie.title}`, exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: `Remove ${movie.title} from watchlist`, exact: true })).toBeVisible();
    }
  } finally {
    if (movieIds.length) await db.work.deleteMany({ where: { id: { in: movieIds } } });
    await db.user.deleteMany({ where: { email: user.email } });
    await db.$disconnect();
  }
});

test("M4.8: populated editor and administrator workspaces pass WCAG A/AA scans", async ({ page, browser }, testInfo) => {
  test.setTimeout(240_000);
  const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
  const admin = newAccount("a11yadm"), author = newAccount("a11yauth");
  const authorContext = await browser.newContext();
  const authorPage = await authorContext.newPage();
  let movieId: string | undefined;
  let adminId: string | undefined;
  try {
    await signup(page, admin);
    const administrator = await db.user.update({ where: { email: admin.email }, data: { role: "ADMIN" } });
    adminId = administrator.id;
    await signup(authorPage, author);
    const reviewer = await db.user.findUniqueOrThrow({ where: { email: author.email } });
    const key = randomUUID().replaceAll("-", "").slice(0, 12);
    const movie = await createFilm(db, {
      slug: `a11y-admin-film-${key}`, title: `Accessibility Admin Film ${key}`,
      releaseYear: 2026, director: "FRAMEWISE accessibility tests",
      synopsis: "A test-only film used for moderation and editorial accessibility checks.", genres: ["Drama"],
    });
    movieId = movie.id;
    const review = await db.review.create({ data: {
      userId: reviewer.id, workId: movie.id,
      body: "A complete test review of the performances, tone, and structure of this fictional film.",
    } });
    await db.reviewReport.create({ data: { reviewId: review.id, reporterId: administrator.id, reason: "SPAM" } });
    const article = await db.editorialArticle.create({ data: {
      slug: `a11y-editorial-${key}`, title: `A critical look at accessibility ${key}`,
      excerpt: "An original fictional piece used to inspect the editorial drafting experience.",
      body: "A full original review of this fictional film, created solely for a browser accessibility test. It explores acting, story, cinematography, and editing, with sufficient context to support a measured critical assessment.",
      type: "REVIEW", score: 8, workId: movie.id, authorId: administrator.id,
    } });
    await db.editorialRevision.create({ data: {
      articleId: article.id, version: 1, title: article.title, excerpt: article.excerpt,
      body: article.body, type: article.type, score: article.score, workId: movie.id,
      containsSpoilers: false,
    } });
    await auditAuthenticatedRoutes(page, testInfo, [
      { route: "/admin/curation", width: 1280 },
      { route: "/admin/moderation", width: 1280 },
      { route: "/admin/catalog", width: 1280 },
      { route: "/studio", width: 1280 },
      { route: "/studio/new", width: 1280 },
      { route: "/studio/profile", width: 1280 },
      { route: `/studio/articles/${article.id}`, width: 1280 },
      { route: "/admin/moderation", width: 360 },
    ]);
    await page.goto("/admin/moderation");
    await expect(page.getByRole("button", { name: `Resolve report — ${movie.title} by ${reviewer.handle}`, exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: `Apply moderation action — ${movie.title} by ${reviewer.handle}`, exact: true })).toBeVisible();
    await page.goto("/studio");
    await expect(page.getByRole("link", { name: `Open ${article.title}`, exact: true })).toBeVisible();
  } finally {
    if (adminId) await db.editorialArticle.deleteMany({ where: { authorId: adminId } });
    if (movieId) await db.work.deleteMany({ where: { id: movieId } });
    await db.user.deleteMany({ where: { email: { in: [admin.email, author.email] } } });
    await db.$disconnect();
    await authorContext.close();
  }
});
