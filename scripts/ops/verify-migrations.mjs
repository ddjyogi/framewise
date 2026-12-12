#!/usr/bin/env node
// Prisma migrate deploy must have the complete M1→M4.1 history for fresh DBs.
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export function verifyMigrations(root) {
  const folder = join(root, "prisma", "migrations");
  if (!existsSync(folder)) return ["prisma/migrations missing — cannot deploy a fresh staging database"];
  const entries = readdirSync(folder, { withFileTypes: true })
    .filter(e => e.isDirectory()).map(e => e.name).sort();
  if (!entries.length) return ["No migration files found"];
  const sql = entries.map(n => {
    const file = join(folder, n, "migration.sql");
    return existsSync(file) ? readFileSync(file, "utf8") : "";
  });
  const errors = [];
  if (entries.some((name, i) => !sql[i].trim())) errors.push("Some Prisma migrations have no migration.sql");
  const initIndex = sql.findIndex(text => /CREATE\s+TABLE\s+"User"/i.test(text) && /CREATE\s+TABLE\s+"Movie"/i.test(text));
  if (initIndex < 0) errors.push("Initial M1 migration creating User and Movie tables is missing. Recover your actual initial migration from your working project; do not invent a replacement.");
  for (const required of [
    "20261106194000_m2_movie_metadata",
    "20261106210000_m21_discovery",
    "20261106230000_m3_editorial_workflow",
    "20261107010000_m31_editorial_rich_media",
    "20261107180000_m33_session_security",
    "20261108170000_m40_member_watchlist",
    "20261108190000_m41_review_engagement",
    "20261119200000_m61_work_foundation",
    "20261210200000_m62_genre_reviews",
    "20261211200000_m64_invites",
  ]) if (!entries.includes(required)) errors.push(`Missing migration ${required}`);
  if (initIndex >= 0 && entries[initIndex] >= "20261106194000_m2_movie_metadata") errors.push("M1 migration must sort before M2 migration");
  return errors;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const failures = verifyMigrations(process.cwd());
  if (failures.length) {
    failures.forEach(error => console.error(`Migration preflight: ${error}`));
    process.exitCode = 1;
  } else console.log("FRAMEWISE migration chain preflight passed. Migration history verified.");
}
