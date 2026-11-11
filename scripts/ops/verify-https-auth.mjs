#!/usr/bin/env node
// Creates ONE disposable signup account on *validated* HTTPS staging only.
// Verifies Secure/HttpOnly/SameSite cookies and revocation of a stolen cookie.
// No TLS bypass, no production use, no database resets, no password output.
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { parseEnv } from "./check-deployment-env.mjs";
import { validateHttpsStaging } from "./check-https-config.mjs";

async function run() {
  if (process.argv[2] !== "--create-test-account") {
    throw new Error('Explicit opt-in required: node scripts/ops/verify-https-auth.mjs --create-test-account');
  }
  const env = parseEnv(readFileSync(".env.staging", "utf8"));
  const problems = validateHttpsStaging(env);
  if (problems.length) throw new Error("HTTPS staging preflight failed; no account created");
  const origin = env.FRAMEWISE_PUBLIC_SITE_URL;
  const { chromium } = await import("@playwright/test");
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ ignoreHTTPSErrors: false });
  try {
    const page = await context.newPage();
    const id = randomBytes(7).toString("hex");
    const password = randomBytes(24).toString("hex");
    const email = `fw_stage_tls_${id}@example.invalid`;
    const handle = `fwstage_${id}`;
    const response = await page.goto(`${origin}/signup`, { waitUntil: "domcontentloaded" });
    if (response?.status() !== 200) throw new Error("Signup page did not return HTTP 200 over trusted TLS");
    await page.getByRole("textbox", { name: "Email" }).fill(email);
    await page.getByRole("textbox", { name: "Handle" }).fill(handle);
    await page.getByLabel(/Password/).fill(password);
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL(/\/movies(?:\?|$)/, { timeout: 30000 });
    const token = (await context.cookies()).find((c) => c.name === "framewise_session");
    if (!token || !token.secure || !token.httpOnly || token.sameSite !== "Lax") {
      throw new Error("Session cookie missing Secure, HttpOnly or SameSite=Lax");
    }
    const saved = { ...token };
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await page.waitForURL(origin + "/", { timeout: 30000 });
    const stolen = await browser.newContext({ ignoreHTTPSErrors: false });
    try {
      await stolen.addCookies([saved]);
      const stolenPage = await stolen.newPage();
      await stolenPage.goto(`${origin}/me`, { waitUntil: "domcontentloaded" });
      await stolenPage.waitForURL(/\/login(?:\?|$)/, { timeout: 30000 });
    } finally { await stolen.close(); }
    console.log("PASS: trusted HTTPS staging signup, Secure/HttpOnly/SameSite cookie, sign-out and replay rejection.");
    console.log("One synthetic test account was left in staging; no real identity data was used.");
  } finally {
    await context.close();
    await browser.close();
  }
}
run().catch((err) => { console.error(`FAIL HTTPS staging browser check: ${err.message}`); process.exitCode = 1; });
