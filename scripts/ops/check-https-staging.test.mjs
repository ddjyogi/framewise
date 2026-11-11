import test from "node:test";
import assert from "node:assert/strict";
import { checkHttpsStaging } from "./check-https-staging.mjs";

function response(path, { badHeader = false } = {}) {
  return { status: 200, headers: new Headers({
    "strict-transport-security": badHeader ? "" : "max-age=63072000; includeSubDomains",
    "content-security-policy": "default-src 'self'",
    "x-content-type-options": "nosniff",
  }) };
}
test("HTTPS verifier accepts a working origin with strict headers", async () => {
  const result = await checkHttpsStaging("https://stage.film.example.org", {fetcher: async (url) => response(url.pathname)});
  assert.deepEqual(result, []);
});
test("HTTPS verifier refuses insecure or non-public origins", async () => {
  assert.ok((await checkHttpsStaging("http://stage.film.example.org")).length);
  assert.ok((await checkHttpsStaging("https://localhost")).length);
  assert.ok((await checkHttpsStaging("https://stage.example.invalid")).length);
});
test("HTTPS verifier detects missing HSTS", async () => {
  const result = await checkHttpsStaging("https://stage.film.example.org", {fetcher: async (url) => response(url.pathname, {badHeader: true})});
  assert.ok(result.some(x => x.includes("HSTS")));
});
test("HTTPS verifier fails on a missing route", async () => {
  const result = await checkHttpsStaging("https://stage.film.example.org", {fetcher: async (url) => url.pathname === "/login" ? {status: 503, headers:new Headers()} : response(url.pathname)});
  assert.ok(result.some(x => x.includes("/login")));
});
