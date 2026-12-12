#!/usr/bin/env node
// Pure Node.js: intentionally never prints DATABASE_URL or SESSION_SECRET.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function parseEnv(source) {
  const result = {};
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) throw new Error("Malformed environment assignment");
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (Object.hasOwn(result, match[1])) throw new Error(`Duplicate environment variable: ${match[1]}`);
    result[match[1]] = value;
  }
  return result;
}

export function validateDeploymentEnv(env, mode) {
  const errors = [];
  if (!["staging", "production"].includes(mode)) errors.push("Mode must be staging or production");
  const secret = env.SESSION_SECRET ?? "";
  if (secret.length < 32 || /replace|change|example|not_a_real/i.test(secret)) errors.push("SESSION_SECRET must be a unique, nonplaceholder secret of at least 32 characters");
  let db;
  try {
    db = new URL(env.DATABASE_URL ?? "");
    if (!["postgresql:", "postgres:"].includes(db.protocol)) errors.push("DATABASE_URL must use PostgreSQL");
    if (!db.username || !db.password || !db.hostname || /replace|example|localhost\.invalid/i.test(env.DATABASE_URL ?? "")) errors.push("DATABASE_URL must include nonplaceholder credentials and host");
  } catch { errors.push("DATABASE_URL must be a valid PostgreSQL URL"); }
  try {
    const site = new URL(env.FRAMEWISE_PUBLIC_SITE_URL ?? "");
    if (site.protocol !== "https:" || site.username || site.password) errors.push("FRAMEWISE_PUBLIC_SITE_URL must be an HTTPS origin");
    if (mode === "production" && (site.hostname.endsWith(".invalid") || site.hostname.includes("example"))) errors.push("Production public URL cannot be a placeholder");
    if (site.pathname !== "/" || site.search || site.hash) errors.push("Public site URL must be an origin, not a path");
  } catch { errors.push("FRAMEWISE_PUBLIC_SITE_URL must be set"); }
  if (mode === "staging") {
    const password = env.STAGING_DB_PASSWORD ?? "";
    if (password.length < 24 || /replace|example/i.test(password)) errors.push("STAGING_DB_PASSWORD must be a strong nonplaceholder random value");
    if (db && (db.hostname !== "db" || db.port !== "5432" || db.pathname !== "/framewise_stage" || decodeURIComponent(db.username) !== "framewise_stage" || decodeURIComponent(db.password) !== password)) {
      errors.push("Staging DATABASE_URL must exactly use db:5432/framewise_stage and match STAGING_DB_PASSWORD");
    }
    if (password === secret) errors.push("Staging DB password and session secret must be different");
  }
  if (mode === "production" && db) {
    if (["db", "localhost", "127.0.0.1", "host.docker.internal"].includes(db.hostname) || /framewise_stage|framewise_test/.test(db.pathname)) errors.push("Production must use an external managed database, never staging/test/local PostgreSQL");
    if (!["require", "verify-ca", "verify-full"].includes(db.searchParams.get("sslmode"))) errors.push("Production DATABASE_URL must request PostgreSQL TLS with sslmode=require or stronger");
  }
  if (![undefined, "true", "false"].includes(env.FRAMEWISE_TRUST_PROXY)) errors.push("FRAMEWISE_TRUST_PROXY must be true or false");
  // The privacy notice and test terms tell people where to send requests.
  const contact = env.FRAMEWISE_CONTACT_EMAIL ?? "";
  if (mode === "production" && (!/^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,63}$/i.test(contact) || /example|placeholder|replace/i.test(contact))) {
    errors.push("FRAMEWISE_CONTACT_EMAIL must be the real address for privacy and account requests");
  }
  return errors;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [file, mode] = process.argv.slice(2);
    if (!file || !mode) throw new Error("Usage: node scripts/ops/check-deployment-env.mjs .env.staging staging");
    const errors = validateDeploymentEnv(parseEnv(readFileSync(file, "utf8")), mode);
    if (errors.length) {
      for (const error of errors) console.error(`Deployment preflight: ${error}`);
      process.exitCode = 1;
    } else console.log(`FRAMEWISE ${mode} deployment preflight passed (secrets redacted).`);
  } catch (err) { console.error(`Deployment preflight failed: ${err.message}`); process.exitCode = 1; }
}
