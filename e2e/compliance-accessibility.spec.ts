import { expect, test } from "@playwright/test";

test("M4.6: credits expose the required TMDB disclaimer and a source-attributed logo", async ({ page }) => {
  await page.goto("/about");
  const credits = page.getByRole("region", { name: "Movie metadata and attribution" });
  await expect(credits).toBeVisible();
  await expect(credits).toContainText("This product uses the TMDB API but is not endorsed or certified by TMDB.");
  const logo = credits.getByRole("img", { name: "The Movie Database (TMDB) logo" });
  await expect(logo).toBeVisible();
  await expect(logo).toHaveAttribute("src", /upload\.wikimedia\.org\/wikipedia\/commons\/8\/89\/Tmdb\.new\.logo\.svg/);
  await expect(credits.getByRole("link", { name: "The Movie Database (TMDB) — official website" })).toHaveAttribute("href", "https://www.themoviedb.org");
});

test("M4.6: login and signup errors are announced and associated with named inputs", async ({ page }) => {
  for (const route of ["login", "signup"]) {
    await page.goto(`/${route}?error=invalid`);
    // Next.js also injects a route announcer with role="alert". Scope this
    // assertion to the actual form error rather than matching both alerts.
    const alert = page.locator("#auth-error");
    await expect(alert).toHaveCount(1);
    await expect(alert).toHaveAttribute("role", "alert");
    await expect(alert).toBeVisible();
    const form = page.locator("form.form");
    for (const name of route === "login" ? ["Email", "Password"] : ["Email", "Handle", "Password (12+ characters)"]) {
      const input = form.getByRole("textbox", { name, exact: false });
      // Password inputs have no textbox role; check by label in that case.
      const field = name.startsWith("Password") ? form.getByLabel(name) : input;
      await expect(field).toHaveAttribute("aria-describedby", "auth-error");
    }
  }
});

test("M4.6: public navigation and authentication forms retain accessible names", async ({ page }) => {
  for (const route of ["/", "/movies", "/about", "/login", "/signup"]) {
    await page.goto(route);
    await expect(page.getByRole("main")).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
    const unnamed = await page.locator("button, input:not([type='hidden']), textarea, select").evaluateAll((nodes) =>
      nodes.filter((node) => {
        if (!(node instanceof HTMLElement)) return false;
        if (node.getAttribute("aria-label")?.trim() || node.getAttribute("aria-labelledby")?.trim() || node.getAttribute("title")?.trim()) return false;
        if (node instanceof HTMLInputElement && ["submit", "button", "reset"].includes(node.type) && node.value.trim()) return false;
        if (node instanceof HTMLInputElement && node.labels?.length) return false;
        if (node instanceof HTMLTextAreaElement && node.labels?.length) return false;
        if (node instanceof HTMLSelectElement && node.labels?.length) return false;
        return !node.textContent?.trim();
      }).map((node) => node.outerHTML.slice(0, 200)),
    );
    expect(unnamed, `${route} has unnamed interactive controls`).toEqual([]);
  }
});
