import test from "node:test";
import assert from "node:assert/strict";
import { parseEnv, validateDeploymentEnv } from "./check-deployment-env.mjs";

const dbPass = "b".repeat(64);
const secret = "a".repeat(64);
const stage = () => ({
  STAGING_DB_PASSWORD: dbPass,
  DATABASE_URL: `postgresql://framewise_stage:${dbPass}@db:5432/framewise_stage?schema=public`,
  SESSION_SECRET: secret,
  FRAMEWISE_PUBLIC_SITE_URL: "https://staging.framewise.test",
  FRAMEWISE_TRUST_PROXY: "false",
});
const prod = () => ({
  DATABASE_URL: "postgresql://framewise:encoded%40password@prod-db.internal:5432/framewise?schema=public&sslmode=verify-full",
  SESSION_SECRET: secret,
  FRAMEWISE_PUBLIC_SITE_URL: "https://framewise.films",
  FRAMEWISE_CONTACT_EMAIL: "privacy@framewise.films",
});

test("parses standard environment lines without exposing values", () => {
  assert.deepEqual(parseEnv('#comment\nA=1\nB="hello world"\n'), { A: "1", B: "hello world" });
});
test("rejects duplicate environment names", () => {
  assert.throws(() => parseEnv("A=1\nA=2"), /Duplicate/);
});
test("accepts isolated staging settings", () => {
  assert.deepEqual(validateDeploymentEnv(stage(), "staging"), []);
});
test("rejects staging connection pointed at developer database", () => {
  const env = stage(); env.DATABASE_URL = env.DATABASE_URL.replace("/framewise_stage?", "/framewise?");
  assert.match(validateDeploymentEnv(env, "staging").join(" "), /Staging DATABASE_URL/);
});
test("rejects secret placeholders and matching staging credentials", () => {
  const env = stage(); env.SESSION_SECRET = dbPass;
  assert.match(validateDeploymentEnv(env, "staging").join(" "), /must be different/);
});
test("accepts external production database with required TLS", () => {
  assert.deepEqual(validateDeploymentEnv(prod(), "production"), []);
});
test("requires a real contact address in production for privacy requests", () => {
  for (const contact of [undefined, "", "not-an-email", "privacy@example.com"]) {
    const env = prod(); env.FRAMEWISE_CONTACT_EMAIL = contact;
    assert.match(validateDeploymentEnv(env, "production").join(" "), /FRAMEWISE_CONTACT_EMAIL/);
  }
  assert.deepEqual(validateDeploymentEnv(stage(), "staging"), []);
});
test("rejects a development database as production", () => {
  const env = prod(); env.DATABASE_URL = "postgresql://framewise:password@127.0.0.1:55432/framewise?sslmode=require";
  assert.match(validateDeploymentEnv(env, "production").join(" "), /external managed/);
});
test("rejects non-TLS production DB and placeholder public domain", () => {
  const env = prod(); env.DATABASE_URL = env.DATABASE_URL.replace("verify-full", "disable");
  env.FRAMEWISE_PUBLIC_SITE_URL = "https://framewise.example.invalid";
  const errors = validateDeploymentEnv(env, "production").join(" ");
  assert.match(errors, /PostgreSQL TLS/);
  assert.match(errors, /placeholder/);
});
