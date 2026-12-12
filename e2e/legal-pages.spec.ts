import { expect, test } from "@playwright/test";

// M6.4 closed test: the privacy notice and test terms are linked from every page and from sign-up.
test("the privacy notice and test terms are one click away, and say they are drafts until approved", async ({ page }) => {
  await page.goto("/movies");
  const footer = page.getByRole("contentinfo");
  await footer.getByRole("link", { name: "Privacy" }).click();
  // The development test server builds each page on its first visit, so allow for that here.
  await expect(page).toHaveURL(/\/privacy$/, { timeout: 30_000 });
  await expect(page.getByRole("heading", { level: 1, name: "Privacy notice" })).toBeVisible();
  await expect(page.getByRole("note")).toContainText("Draft");
  for (const heading of ["What we keep", "Who can see it", "Cookies", "How long we keep it", "Your choices"]) {
    await expect(page.getByRole("heading", { level: 2, name: heading })).toBeVisible();
  }
  await expect(page.getByText("framewise_session")).toBeVisible();

  await page.getByRole("contentinfo").getByRole("link", { name: "Test terms" }).click();
  await expect(page).toHaveURL(/\/terms$/, { timeout: 30_000 });
  await expect(page.getByRole("heading", { level: 1, name: "Test terms" })).toBeVisible();
  await expect(page.getByText("This product uses the TMDB API but is not endorsed or certified by TMDB.").first()).toBeVisible();

  await page.goto("/signup");
  const form = page.locator("form").filter({ has: page.getByRole("button", { name: "Create account" }) });
  await expect(form.getByRole("link", { name: "test terms" })).toHaveAttribute("href", "/terms");
  await expect(form.getByRole("link", { name: "privacy notice" })).toHaveAttribute("href", "/privacy");
});
