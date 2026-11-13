#!/usr/bin/env node
// Deployment smoke test. HTTP over loopback is for infrastructure rehearsal;
// the real public release must be tested via its HTTPS URL as well.
import { pathToFileURL } from "node:url";

export async function probeDeployment(base, { production = false, fetcher = fetch } = {}) {
  const checks = [
    { path: "/api/health/live", expected: "live" },
    { path: "/api/health/ready", expected: "ready" },
    { path: "/" },
    { path: "/movies" },
    { path: "/books" },
    { path: "/books/community" },
    { path: "/discover/stories" },
    { path: "/reviews" },
  ];
  const failures = [];
  for (const check of checks) {
    try {
      const response = await fetcher(new URL(check.path, base), { redirect: "manual", signal: AbortSignal.timeout(8000) });
      if (response.status !== 200) { failures.push(`${check.path}: HTTP ${response.status}, expected 200`); continue; }
      if (check.expected) {
        const payload = await response.json();
        if (payload.status !== check.expected || payload.service !== "framewise") failures.push(`${check.path}: unexpected health response`);
        if (!(response.headers.get("cache-control") ?? "").includes("no-store")) failures.push(`${check.path}: Cache-Control no-store missing`);
      }
      if (check.path === "/") {
        if (response.headers.get("x-content-type-options") !== "nosniff") failures.push("Missing X-Content-Type-Options");
        if (response.headers.get("x-frame-options") !== "DENY") failures.push("Missing X-Frame-Options");
        if (production) {
          if (!response.headers.get("content-security-policy")) failures.push("Production CSP header missing");
          if (!response.headers.get("strict-transport-security")) failures.push("Production HSTS header missing");
        }
      }
    } catch { failures.push(`${check.path}: request or response failed`); }
  }
  return failures;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const base = process.argv[2];
  const production = process.argv.includes("--expect-production");
  try {
    if (!base) throw new Error("Usage: node scripts/ops/smoke.mjs https://your-domain.example --expect-production");
    const target = new URL(base);
    if (!["https:", "http:"].includes(target.protocol)) throw new Error("Only HTTP(S) URLs are supported");
    if (target.username || target.password) throw new Error("Do not include credentials in smoke URL");
    if (production && target.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(target.hostname)) throw new Error("Production smoke must use HTTPS, except loopback-only infrastructure rehearsal");
    const failures = await probeDeployment(target, { production });
    if (failures.length) { failures.forEach((error) => console.error(`FAIL ${error}`)); process.exitCode = 1; }
    else console.log(`PASS FRAMEWISE ${production ? "production" : "staging"} smoke: health, pages and security headers`);
  } catch (error) { console.error(`FAIL ${error.message}`); process.exitCode = 1; }
}
