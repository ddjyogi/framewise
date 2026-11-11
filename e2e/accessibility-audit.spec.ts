import { expect, test, type Page, type TestInfo } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// Axe selectors may include cross-frame and shadow-DOM paths, not only string[];
// retain the library's exact selector type so reports preserve full evidence.
type AxeTarget = Awaited<ReturnType<AxeBuilder["analyze"]>>["violations"][number]["nodes"][number]["target"];

type Finding = {
  id: string;
  impact: string | null | undefined;
  help: string;
  helpUrl: string;
  affectedNodes: { target: AxeTarget; failureSummary: string | null | undefined }[];
};
type RouteAudit = {
  route: string;
  viewport: number;
  violations: Finding[];
  incompleteRuleCount: number;
  passedRuleCount: number;
};

async function auditRoute(page: Page, route: string): Promise<RouteAudit> {
  const response = await page.goto(route);
  expect(response?.status(), `${route} should load before accessibility scanning`).toBe(200);
  await expect(page.getByRole("main")).toBeVisible();

  // Automated axe-core WCAG A/AA checks; this is not a complete WCAG 2.2 audit.
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"])
    .analyze();

  return {
    route,
    viewport: page.viewportSize()?.width ?? 0,
    violations: result.violations.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      help: violation.help,
      helpUrl: violation.helpUrl,
      affectedNodes: violation.nodes.map((node) => ({
        target: node.target,
        failureSummary: node.failureSummary,
      })),
    })),
    incompleteRuleCount: result.incomplete.length,
    passedRuleCount: result.passes.length,
  };
}

async function assertAudits(page: Page, testInfo: TestInfo, routes: string[], width: number) {
  await page.setViewportSize({ width, height: 900 });
  const audits: RouteAudit[] = [];
  for (const route of routes) audits.push(await auditRoute(page, route));

  await testInfo.attach("axe-wcag-audit.json", {
    body: Buffer.from(JSON.stringify({
      note: "Automated checks only. Review incomplete rules, keyboard and screen-reader behavior manually.",
      audits,
    }, null, 2)),
    contentType: "application/json",
  });

  const failures = audits.flatMap(({ route, viewport, violations }) =>
    violations.map((v) => ({
      route,
      viewport,
      rule: v.id,
      severity: v.impact,
      help: v.help,
      helpUrl: v.helpUrl,
      nodes: v.affectedNodes.slice(0, 5),
      totalAffected: v.affectedNodes.length,
    })),
  );
  expect(failures, `axe reported WCAG A/AA violations. See the attached axe-wcag-audit.json for details.\n${JSON.stringify(failures, null, 2)}`).toEqual([]);
}

test("M4.7: public film discovery passes automated WCAG A/AA checks", async ({ page }, testInfo) => {
  test.setTimeout(150_000);
  await assertAudits(page, testInfo, ["/", "/movies", "/genres", "/discover", "/discover/world"], 1280);
});

test("M4.7: editorial, comparison and attribution pages pass automated WCAG A/AA checks", async ({ page }, testInfo) => {
  test.setTimeout(150_000);
  await assertAudits(page, testInfo, ["/reviews", "/authors", "/compare", "/about"], 1280);
});

test("M4.7: authentication and error messages pass automated WCAG A/AA checks", async ({ page }, testInfo) => {
  test.setTimeout(150_000);
  await assertAudits(page, testInfo, ["/login", "/signup", "/login?error=invalid", "/signup?error=invalid"], 1280);
});

test("M4.7: key public pages pass automated WCAG A/AA checks at 360px", async ({ page }, testInfo) => {
  test.setTimeout(150_000);
  await assertAudits(page, testInfo, ["/", "/movies", "/reviews", "/compare"], 360);
});

test("M4.7: search and film-comparison names include their visible labels", async ({ page }) => {
  await page.goto("/movies");
  const search = page.getByRole("searchbox", { name: /Search film catalogue.*Movie, cast, or story/i });
  await expect(search).toBeVisible();
  const choices = page.getByRole("checkbox", { name: /Compare .+ — Add to comparison/ });
  await expect(choices.first()).toBeVisible();
  await expect(choices.first()).toHaveAttribute("aria-label", /Add to comparison/);
});
