#!/usr/bin/env node
// HTTPS verifier with trusted TLS: no --insecure, no certificate bypass.
import { pathToFileURL } from "node:url";

export async function checkHttpsStaging(origin, { fetcher = fetch } = {}) {
  const problems = [];
  let base;
  try {
    base = new URL(origin);
    if (base.protocol !== "https:" || base.username || base.password || base.port || base.pathname !== "/" || base.search || base.hash) {
      return ["Expected a clean https://<real-hostname> origin without credentials, port or path"];
    }
    if (base.hostname.endsWith(".invalid") || base.hostname === "localhost" || base.hostname.endsWith(".localhost")) return ["A trusted public HTTPS hostname is required"];
  } catch { return ["Invalid HTTPS origin"]; }
  for (const route of ["/api/health/live", "/api/health/ready", "/signup", "/login", "/movies"]) {
    try {
      const response = await fetcher(new URL(route, base), { redirect: "manual", signal: AbortSignal.timeout(10000) });
      if (response.status !== 200) problems.push(`${route}: HTTP ${response.status}`);
      if (route === "/signup") {
        if (response.headers.get("strict-transport-security")?.includes("max-age=") !== true) problems.push("HTTPS HSTS missing");
        if (!response.headers.get("content-security-policy")) problems.push("HTTPS CSP missing");
        if (response.headers.get("x-content-type-options") !== "nosniff") problems.push("X-Content-Type-Options missing");
      }
    } catch { problems.push(`${route}: HTTPS request failed (DNS, TLS certificate, proxy or service)`); }
  }
  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const target = process.argv[2];
  if (!target) { console.error("Usage: node scripts/ops/check-https-staging.mjs https://your.real.staging.domain"); process.exitCode = 1; }
  else {
    const issues = await checkHttpsStaging(target);
    if (issues.length) { issues.forEach(x => console.error(`FAIL ${x}`)); process.exitCode = 1; }
    else console.log("PASS FRAMEWISE public HTTPS staging: trusted certificate, public pages, health and security headers. Browser cookie flow remains a separate check.");
  }
}
