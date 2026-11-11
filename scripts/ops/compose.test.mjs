import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (name) => readFileSync(new URL(`../../${name}`, import.meta.url), "utf8");

test("stage remains a separate project, without publishing Postgres", () => {
  const stage = read("compose.staging.yml");
  assert.match(stage, /name: framewise-staging/);
  assert.match(stage, /staging_pg_data:/);
  assert.match(stage, /127\.0\.0\.1:\$\{STAGING_HOST_PORT:-3203\}:3003/);
  const dbSection = stage.split("  db:")[1].split("  migrate:")[0];
  assert.doesNotMatch(dbSection, /ports:/);
  assert.doesNotMatch(dbSection, /framewise_dev|55432/);
});
test("production does not provision a database or publicly expose Node", () => {
  const prod = read("compose.production.yml");
  assert.match(prod, /name: framewise-production/);
  assert.doesNotMatch(prod, /\n  db:/);
  assert.match(prod, /127\.0\.0\.1:\$\{PRODUCTION_HOST_PORT:-3204\}:3003/);
  assert.match(prod, /DATABASE_URL: \$\{DATABASE_URL:\?/);
});
test("Dockerfile separates migrator from non-root standalone runner", () => {
  const dockerfile = read("Dockerfile.deploy");
  assert.match(dockerfile, /FROM deps AS migrator/);
  assert.match(dockerfile, /FROM base AS runner/);
  assert.match(dockerfile, /\.next\/standalone/);
  assert.match(dockerfile, /USER node/);
});
test("Git and Docker ignore secret deploy environments and DB backups", () => {
  const ignore = read(".gitignore");
  const dockerIgnore = read(".dockerignore");
  assert.match(ignore, /\.env\.production/);
  assert.match(ignore, /backups\//);
  assert.match(dockerIgnore, /\.env\.\*/);
  assert.match(dockerIgnore, /backups/);
});
