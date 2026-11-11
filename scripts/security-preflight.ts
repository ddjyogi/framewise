import { loadEnvConfig } from "@next/env";
import { existsSync } from "node:fs";

loadEnvConfig(process.cwd());
const errors: string[] = [];
const secret = process.env.SESSION_SECRET ?? "";
if (secret.length < 32 || secret === "replace-with-at-least-32-random-characters") errors.push("SESSION_SECRET must be a unique random secret of at least 32 characters");
try {
  const db = new URL(process.env.DATABASE_URL ?? "");
  if (!db.protocol.startsWith("postgresql:")) errors.push("DATABASE_URL must use postgresql://");
} catch { errors.push("DATABASE_URL must be a valid PostgreSQL connection URL"); }
if (process.env.NODE_ENV === "production") {
  const siteUrl = process.env.FRAMEWISE_PUBLIC_SITE_URL ?? "";
  try { if (new URL(siteUrl).protocol !== "https:") errors.push("Production FRAMEWISE_PUBLIC_SITE_URL must be HTTPS"); }
  catch { errors.push("Production FRAMEWISE_PUBLIC_SITE_URL is required"); }
}
if (!existsSync("prisma/schema.prisma")) errors.push("Must run from FRAMEWISE project root");
if (errors.length) {
  for (const problem of errors) process.stderr.write(`Preflight: ${problem}\n`);
  process.exit(1);
}
process.stdout.write("FRAMEWISE security preflight passed. No secrets were printed.\n");
