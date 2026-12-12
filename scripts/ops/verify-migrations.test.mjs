import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { verifyMigrations } from "./verify-migrations.mjs";
const later = ["20261106194000_m2_movie_metadata", "20261106210000_m21_discovery", "20261106230000_m3_editorial_workflow", "20261107010000_m31_editorial_rich_media", "20261107180000_m33_session_security", "20261108170000_m40_member_watchlist", "20261108190000_m41_review_engagement", "20261119200000_m61_work_foundation", "20261210200000_m62_genre_reviews", "20261211200000_m64_invites"];

test("full migration chain accepted, no database accessed", () => {
  const root = mkdtempSync(join(tmpdir(), "framewise-ops-"));
  try {
    const m = join(root, "prisma", "migrations"); mkdirSync(m, {recursive:true});
    for (const [name,sql] of [["20261106010101_init", 'CREATE TABLE "User" (id int); CREATE TABLE "Movie" (id int);'],...later.map(v=>[v,'SELECT 1;'])]) {
      mkdirSync(join(m, name)); writeFileSync(join(m, name, "migration.sql"), sql);
    }
    assert.deepEqual(verifyMigrations(root), []);
    rmSync(join(m,"20261106010101_init"),{recursive:true});
    assert.match(verifyMigrations(root).join(" "),/Initial M1 migration/);
  } finally {rmSync(root,{recursive:true,force:true});}
});
