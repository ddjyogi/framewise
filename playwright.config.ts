import { defineConfig, devices } from "@playwright/test";
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());
const testDbUrl = process.env.TEST_DATABASE_URL;
if (!testDbUrl) {
  throw new Error("TEST_DATABASE_URL is missing. Run .\\scripts\\prepare-e2e.ps1 first.");
}
const parsed = new URL(testDbUrl);
if (
  !["127.0.0.1", "localhost"].includes(parsed.hostname) ||
  parsed.port !== "55432" ||
  parsed.pathname !== "/framewise_test" ||
  testDbUrl === process.env.DATABASE_URL
) {
  throw new Error("Safety guard: E2E tests require a SEPARATE local framewise_test database on port 55432.");
}

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: "list",
  timeout: 60_000,
  use: {
    baseURL: "http://127.0.0.1:3103",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    ...devices["Desktop Chrome"],
  },
  webServer: {
    command: "node node_modules/next/dist/bin/next dev -p 3103",
    // Books are off by default until Phase 2; tests keep the existing book features covered.
    env: { DATABASE_URL: testDbUrl, FRAMEWISE_E2E: "1", FRAMEWISE_BOOKS_ENABLED: "1" },
    url: "http://127.0.0.1:3103",
    timeout: 120_000,
    reuseExistingServer: false,
  },
});
