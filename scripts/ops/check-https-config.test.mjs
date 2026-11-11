import test from "node:test";
import assert from "node:assert/strict";
import { validateHttpsStaging } from "./check-https-config.mjs";
import { readFileSync } from "node:fs";

const sample = () => ({
  STAGING_DB_PASSWORD: "5".repeat(64),
  DATABASE_URL: `postgresql://framewise_stage:${"5".repeat(64)}@db:5432/framewise_stage?schema=public`,
  SESSION_SECRET: "7".repeat(64),
  FRAMEWISE_PUBLIC_SITE_URL: "https://stage.film.example.org",
  FRAMEWISE_STAGING_DOMAIN: "stage.film.example.org",
  FRAMEWISE_TRUST_PROXY: "true",
  STAGING_HTTPS_BIND_IP: "0.0.0.0",
});

test("accepts explicit public staging origin and controlled proxy trust", () => {
  assert.deepEqual(validateHttpsStaging(sample()), []);
});
test("rejects placeholder and non-DNS hostnames", () => {
  for (const domain of ["staging.example.invalid", "localhost", "stage.localhost", "stage.example.test", "bad_domain"]) {
    assert.ok(validateHttpsStaging({ ...sample(), FRAMEWISE_STAGING_DOMAIN: domain }).length > 0);
  }
});
test("rejects mismatched host and unsigned proxy trust", () => {
  assert.ok(validateHttpsStaging({ ...sample(), FRAMEWISE_PUBLIC_SITE_URL: "https://not-our-stage.example.org" }).some(x => x.includes("exactly match")));
  assert.ok(validateHttpsStaging({ ...sample(), FRAMEWISE_TRUST_PROXY: "false" }).some(x => x.includes("TRUST_PROXY")));
});
test("refuses accidental public port exposure", () => {
  assert.ok(validateHttpsStaging({ ...sample(), STAGING_HTTPS_BIND_IP: undefined }).some(x => x.includes("BIND_IP")));
});
test("overlay only publishes Caddy and pins the expected official image", () => {
  const source = readFileSync(new URL("../../compose.staging.https.yml", import.meta.url), "utf8");
  assert.match(source, /caddy:2\.11\.9-alpine/);
  assert.match(source, /STAGING_HTTPS_BIND_IP/);
  assert.doesNotMatch(source, /\n  db:/);
  assert.doesNotMatch(source, /\n  app:/);
  const config = readFileSync(new URL("../../deploy/Caddyfile.staging", import.meta.url), "utf8");
  assert.match(config, /header_up X-Real-IP \{remote_host\}/);
  assert.match(config, /reverse_proxy app:3003/);
});
