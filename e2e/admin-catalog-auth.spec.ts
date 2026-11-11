import { test, expect } from "@playwright/test";

test("anonymous visitors cannot use the TMDB import workspace", async ({ page }) => {
  const response = await page.goto("/admin/catalog");
  expect(response?.status()).toBe(404);
});
