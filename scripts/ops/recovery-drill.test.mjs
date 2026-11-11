import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const script = readFileSync(new URL("./verify-staging-recovery.ps1", import.meta.url), "utf8");

test("recovery drill requires explicit phrase and stages-only env preflight", () => {
  assert.match(script, /VERIFY FRAMEWISE STAGING RESTORE/);
  assert.match(script, /check-deployment-env\.mjs \.env\.staging staging/);
  assert.match(script, /compose\.staging\.yml --env-file \.env\.staging/);
  assert.doesNotMatch(script, /compose\.production\.yml|framewise_test/);
});
test("drill verifies original record, changed record, restored record, then cleans probe", () => {
  assert.match(script, /FW_RESTORE_PROBE=\$before/);
  assert.match(script, /FW_RESTORE_PROBE=\$after/);
  assert.match(script, /restore-staging\.ps1/);
  assert.match(script, /DROP TABLE public\._framewise_restore_integrity_probe/);
});
