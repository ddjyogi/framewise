import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";

const testUrl = process.env.TEST_DATABASE_URL!;

test("security: liveness/readiness endpoints and response headers", async ({ request }) => {
  const live = await request.get("/api/health/live");
  expect(live.ok()).toBe(true);
  expect((await live.json()).status).toBe("live");
  expect(live.headers()["cache-control"]).toContain("no-store");
  const ready = await request.get("/api/health/ready");
  expect(ready.ok()).toBe(true);
  expect((await ready.json()).status).toBe("ready");
  const home = await request.get("/");
  expect(home.headers()["x-content-type-options"]).toBe("nosniff");
  expect(home.headers()["x-frame-options"]).toBe("DENY");
});

test("security: stolen session cookie cannot be reused after sign-out", async ({ page, context }) => {
  const db = new PrismaClient({ datasources: { db: { url: testUrl } } });
  const id = randomUUID().replaceAll("-", "").slice(0, 10);
  const email = `security-${id}@example.org`, handle = `sec_${id}`;
  try {
    await page.goto("/signup");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Handle").fill(handle);
    await page.getByLabel(/Password/).fill("StrongDevelopmentPassword!123");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/movies/);
    const old = (await context.cookies()).find((c) => c.name === "framewise_session");
    expect(old).toBeTruthy();
    const session = await db.userSession.findFirstOrThrow({ where: { user: { email } } });
    expect(session.revokedAt).toBeNull();
    // M6.0: Sign out lives in the header account menu.
    await page.locator("[data-account-menu] > summary").click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/127\.0\.0\.1:3103\/$/);
    const revoked = await db.userSession.findUniqueOrThrow({ where: { id: session.id } });
    expect(revoked.revokedAt).toBeTruthy();
    await context.addCookies([old!]);
    await page.goto("/me");
    await expect(page).toHaveURL(/\/login/);
  } finally {
    await db.user.deleteMany({ where: { email } });
    await db.$disconnect();
  }
});

test("security: account-based login throttle returns a generic block", async ({ page }) => {
  const id = randomUUID().slice(0, 12);
  const email = `throttle-${id}@example.org`;
  for (let i = 0; i < 13; i++) {
    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("not-the-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    if (i < 12) await expect(page).toHaveURL(/error=invalid/);
  }
  await expect(page).toHaveURL(/error=throttled/);
  await expect(page.getByText("Too many sign-in attempts. Try again later.")).toBeVisible();
});

test("security: sign out all devices revokes another active session", async ({ page, browser }) => {
  const db = new PrismaClient({ datasources: { db: { url: testUrl } } });
  const id = randomUUID().replaceAll("-", "").slice(0, 10);
  const email = `all-sessions-${id}@example.org`;
  const password = "AnotherStrongDevelopmentPassword!123";
  const second = await browser.newContext();
  const otherPage = await second.newPage();
  try {
    await page.goto("/signup");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Handle").fill(`all_${id}`);
    await page.getByLabel(/Password/).fill(password);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/movies/);
    await otherPage.goto("/login");
    await otherPage.getByLabel("Email").fill(email);
    await otherPage.getByLabel("Password").fill(password);
    await otherPage.getByRole("button", { name: "Sign in" }).click();
    await expect(otherPage).toHaveURL(/\/movies/);
    await page.goto("/me");
    await page.getByRole("button", { name: "Log out everywhere" }).click();
    await expect(page).toHaveURL(/\/login/);
    await otherPage.goto("/me");
    await expect(otherPage).toHaveURL(/\/login/);
    expect(await db.userSession.count({ where: { user: { email }, revokedAt: null } })).toBe(0);
  } finally {
    await db.user.deleteMany({ where: { email } });
    await second.close();
    await db.$disconnect();
  }
});
