import { test, expect } from "@playwright/test";

test("M4.4: first keyboard focus is skip navigation, then main content", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to main content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main-content$/);
  await expect(page.locator("main#main-content")).toBeVisible();
});

test("M4.4: 320px viewport keeps primary navigation reachable and main pages within viewport", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  for (const route of ["/", "/genres", "/reviews", "/movies"]) {
    await page.goto(route);
    await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
    const horizontal = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(horizontal, `${route} must not create page-level horizontal scrolling`).toBeLessThanOrEqual(2);
  }
});

test("M4.4: local preview blocks bots, never advertises a production sitemap, and keeps private pages noindex", async ({ page, request }) => {
  const robots = await request.get("/robots.txt");
  expect(robots.ok()).toBeTruthy();
  expect(await robots.text()).toMatch(/Disallow:\s*\//i);
  expect(await robots.text()).not.toContain("Sitemap:");
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.ok()).toBeTruthy();
  expect(await sitemap.text()).not.toContain("<loc>");
  await page.goto("/login");
  await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
});
