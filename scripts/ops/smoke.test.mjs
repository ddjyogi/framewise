import test from "node:test";
import assert from "node:assert/strict";
import { probeDeployment } from "./smoke.mjs";

const fetcher = async (url) => {
  const path = url.pathname;
  if (path.startsWith("/api/health")) {
    const status = path.endsWith("/ready") ? "ready" : "live";
    return new Response(JSON.stringify({ status, service: "framewise" }), {
      status: 200, headers: { "cache-control": "no-store", "content-type": "application/json" },
    });
  }
  return new Response("ok", {
    status: 200,
    headers: {
      "x-content-type-options": "nosniff",
      "x-frame-options": "DENY",
      "content-security-policy": "default-src 'self'",
      "strict-transport-security": "max-age=15552000",
    },
  });
};
test("smoke succeeds when all response contracts pass", async () => {
  assert.deepEqual(await probeDeployment("https://framewise.example.org", { production: true, fetcher }), []);
});
test("smoke fails closed when readiness is unavailable", async () => {
  const failing = async (url) => url.pathname.endsWith("/ready") ? new Response("down", { status: 503 }) : fetcher(url);
  assert.match((await probeDeployment("https://framewise.example.org", { fetcher: failing })).join(" "), /ready.*503/);
});
test("smoke requires security headers in production", async () => {
  const missing = async (url) => url.pathname === "/" ? new Response("ok", { status: 200 }) : fetcher(url);
  assert.match((await probeDeployment("https://framewise.example.org", { production: true, fetcher: missing })).join(" "), /CSP header missing/);
});
test("M5.5 production smoke also probes public cross-media discovery", async () => {
  const visited = [];
  const tracked = async (url) => { visited.push(url.pathname); return fetcher(url); };
  assert.deepEqual(await probeDeployment("https://framewise.example.org", { production: true, fetcher: tracked }), []);
  assert.ok(visited.includes("/discover/stories"));
});
