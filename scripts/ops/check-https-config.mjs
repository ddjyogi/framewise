#!/usr/bin/env node
// No secrets printed. Does not modify Docker or DNS.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parseEnv, validateDeploymentEnv } from "./check-deployment-env.mjs";

export function validateHttpsStaging(env) {
  const errors = [...validateDeploymentEnv(env, "staging")];
  const hostname = (env.FRAMEWISE_STAGING_DOMAIN ?? "").trim().toLowerCase();
  const validDns = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(hostname);
  if (!validDns || hostname.endsWith(".invalid") || hostname.endsWith(".example") || hostname.endsWith(".local") || hostname.endsWith(".localhost") || hostname.endsWith(".test")) {
    errors.push("FRAMEWISE_STAGING_DOMAIN must be a real staging DNS hostname, not a placeholder or local domain");
  }
  try {
    const origin = new URL(env.FRAMEWISE_PUBLIC_SITE_URL);
    if (origin.hostname.toLowerCase() !== hostname || origin.port) errors.push("FRAMEWISE_PUBLIC_SITE_URL must exactly match https://FRAMEWISE_STAGING_DOMAIN without a port");
  } catch { /* Base environment validation reports this */ }
  if (env.FRAMEWISE_TRUST_PROXY !== "true") errors.push("FRAMEWISE_TRUST_PROXY must be true behind the dedicated Caddy proxy");
  if (env.STAGING_HTTPS_BIND_IP !== "0.0.0.0") errors.push("STAGING_HTTPS_BIND_IP must explicitly be 0.0.0.0 to acknowledge external exposure");
  if (hostname === "localhost" || hostname.endsWith(".localhost")) errors.push("localhost is not valid for public ACME certificates");
  return errors;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const file = process.argv[2] ?? ".env.staging";
    const errors = validateHttpsStaging(parseEnv(readFileSync(file, "utf8")));
    if (errors.length) {
      errors.forEach((message) => console.error(`HTTPS staging preflight: ${message}`));
      process.exitCode = 1;
    } else console.log("FRAMEWISE public HTTPS staging configuration passed (no secrets disclosed). DNS/reachability still require live verification.");
  } catch (error) {
    console.error(`HTTPS staging preflight: ${error.message}`);
    process.exitCode = 1;
  }
}
