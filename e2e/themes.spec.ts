import { expect, test, type BrowserContext, type Page, type TestInfo } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { createFilm } from "./support/films";

// Step 2.3: Dark is the default, Light is a choice, and every page must read well in both.
const BASE = "http://127.0.0.1:3103";
const html = (page: Page) => page.locator("html");

function newAccount() {
  const id = randomUUID().replaceAll("-", "").slice(0, 12);
  return { email: `theme_${id}@example.invalid`, handle: `theme_${id}`, password: `Framewise-Theme-${id}!` };
}

async function signup(page: Page, account: ReturnType<typeof newAccount>) {
  await page.goto("/signup");
  await page.getByRole("textbox", { name: "Email" }).fill(account.email);
  await page.getByRole("textbox", { name: "Handle" }).fill(account.handle);
  await page.getByLabel(/Password/).fill(account.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/movies(?:\?|$)/, { timeout: 20_000 });
}

async function useTheme(context: BrowserContext, theme: "dark" | "light") {
  await context.addCookies([{ name: "fw_theme", value: theme, url: BASE }]);
}

async function audit(page: Page, testInfo: TestInfo, name: string, routes: string[], width: number) {
  await page.setViewportSize({ width, height: 900 });
  const failures = [];
  for (const route of routes) {
    const response = await page.goto(route);
    expect(response?.status(), `${route} should load`).toBe(200);
    await expect(page.getByRole("main")).toBeVisible();
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"])
      .analyze();
    for (const v of result.violations) {
      failures.push({ route, width, rule: v.id, help: v.help, nodes: v.nodes.slice(0, 5).map((n) => ({ target: n.target, summary: n.failureSummary })) });
    }
  }
  await testInfo.attach(`${name}.json`, { body: Buffer.from(JSON.stringify(failures, null, 2)), contentType: "application/json" });
  expect(failures, `${name}: axe WCAG A/AA violations\n${JSON.stringify(failures, null, 2)}`).toEqual([]);
}

test.describe("Step 2.3 themes", () => {
  let db: PrismaClient;
  let filmPath = "";
  let filmId = "";

  test.beforeAll(async () => {
    db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
    const key = randomUUID().replaceAll("-", "").slice(0, 10);
    const film = await createFilm(db, {
      slug: `theme-film-${key}`, title: `Theme Film ${key}`, releaseYear: 2026, director: "FRAMEWISE theme tests",
      synopsis: "A test-only film used to check both themes.", genres: ["Action", "Thriller"],
    });
    filmPath = `/movies/${film.slug}`;
    filmId = film.id;
  });

  test.afterAll(async () => {
    if (filmId) await db.work.deleteMany({ where: { id: filmId } });
    await db.$disconnect();
  });

  test("visitors start in Dark, even when their device prefers light", async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: "light" });
    const page = await context.newPage();
    await page.goto("/");
    await expect(html(page)).toHaveAttribute("data-theme", "dark");
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(11, 13, 15)");
    await context.close();
  });

  test("the sun and moon switch changes theme at once, and this browser keeps it", async ({ page, context }) => {
    await page.goto(filmPath);
    const toggle = page.locator("[data-theme-toggle]");
    await expect(toggle).toHaveAccessibleName("Switch to the light theme");
    await toggle.click();
    await expect(html(page)).toHaveAttribute("data-theme", "light");
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(242, 243, 247)");
    // The header stays dark in both themes.
    await expect(page.locator(".siteHeader")).toHaveCSS("background-color", "rgb(11, 13, 15)");
    await expect(toggle).toHaveAccessibleName("Switch to the dark theme");

    const cookie = (await context.cookies()).find((c) => c.name === "fw_theme");
    expect(cookie?.value).toBe("light");
    expect(cookie?.httpOnly).toBe(true);

    await page.reload();
    await expect(html(page)).toHaveAttribute("data-theme", "light");
    await page.locator("[data-theme-toggle]").click();
    await expect(html(page)).toHaveAttribute("data-theme", "dark");
    // The colours change at once; the label changes when the server has saved the choice.
    await expect(page.locator("[data-theme-toggle]")).toHaveAccessibleName("Switch to the light theme");
    await page.reload();
    await expect(html(page)).toHaveAttribute("data-theme", "dark");
  });

  test("the switch works before the page's scripts load", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/movies");
    await expect(html(page)).toHaveAttribute("data-theme", "dark");
    await page.getByRole("button", { name: "Switch to the light theme" }).click();
    await expect(html(page)).toHaveAttribute("data-theme", "light", { timeout: 15_000 });
    await page.goto("/");
    await expect(html(page)).toHaveAttribute("data-theme", "light");
    await context.close();
  });

  test("a member's choice is saved to their account and follows them to another browser", async ({ page, browser }) => {
    const account = newAccount();
    try {
      await signup(page, account);
      await page.locator("[data-account-menu] > summary").click();
      const theme = page.getByRole("group", { name: "Theme" });
      await expect(theme.getByRole("button", { name: /Dark/ })).toHaveAttribute("aria-pressed", "true");
      await theme.getByRole("button", { name: /Light/ }).click();
      await expect(html(page)).toHaveAttribute("data-theme", "light");
      await expect(theme.getByRole("button", { name: /Light/ })).toHaveAttribute("aria-pressed", "true");
      await expect.poll(async () => (await db.user.findUniqueOrThrow({ where: { email: account.email } })).theme).toBe("LIGHT");

      // A different browser with no theme cookie, and even an old Dark cookie, follows the account.
      const other = await browser.newContext();
      await useTheme(other, "dark");
      const otherPage = await other.newPage();
      await otherPage.goto("/login");
      await otherPage.getByLabel("Email").fill(account.email);
      await otherPage.getByLabel("Password").fill(account.password);
      await otherPage.getByRole("button", { name: "Sign in" }).click();
      await expect(otherPage).not.toHaveURL(/\/login/, { timeout: 20_000 });
      await expect(html(otherPage)).toHaveAttribute("data-theme", "light");
      await other.close();
    } finally {
      await db.user.deleteMany({ where: { email: account.email } });
    }
  });

  for (const theme of ["dark", "light"] as const) {
    test(`public pages pass WCAG A/AA checks in ${theme}`, async ({ page, context }, testInfo) => {
      test.setTimeout(240_000);
      await useTheme(context, theme);
      await audit(page, testInfo, `axe-${theme}-desktop`, [
        "/", "/movies", filmPath, "/genres", "/discover", "/reviews", "/authors", "/compare", "/about", "/login", "/signup",
        "/privacy", "/terms",
      ], 1280);
      await audit(page, testInfo, `axe-${theme}-phone`, ["/", "/movies", filmPath, "/reviews", "/privacy"], 360);
    });

    test(`signed-in pages and the open account menu pass WCAG A/AA checks in ${theme}`, async ({ page, context }, testInfo) => {
      test.setTimeout(240_000);
      const account = newAccount();
      try {
        await useTheme(context, theme);
        // A new member has made no choice yet, so this browser's cookie decides.
        await signup(page, account);
        await expect(html(page)).toHaveAttribute("data-theme", theme);
        await audit(page, testInfo, `axe-${theme}-member`, ["/me", "/me/profile", "/watchlist", filmPath], 1280);
        await page.goto(filmPath);
        await page.locator("[data-account-menu] > summary").click();
        await expect(page.getByRole("group", { name: "Theme" })).toBeVisible();
        const result = await new AxeBuilder({ page }).include("[data-account-menu]")
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"]).analyze();
        expect(result.violations, JSON.stringify(result.violations, null, 2)).toEqual([]);
      } finally {
        await db.user.deleteMany({ where: { email: account.email } });
      }
    });
  }
});
