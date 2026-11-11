import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("./performance-snapshot.mjs", import.meta.url), "utf8");
test("M4.4 performance sample limits host to loopback and documents metrics honestly", () => {
  assert.match(src, /127\.0\.0\.1/);
  assert.match(src, /AbortSignal\.timeout/);
  assert.match(src, /not LCP\/INP\/CLS/);
});
