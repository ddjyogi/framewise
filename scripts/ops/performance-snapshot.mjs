#!/usr/bin/env node
// A deterministic HTTP snapshot, NOT a substitute for real-user Core Web Vitals or Lighthouse.
const base = process.argv[2] ?? "http://127.0.0.1:3203";
let origin;
try {
  origin = new URL(base);
  if (origin.protocol !== "http:" && origin.protocol !== "https:") throw new Error("Unsupported protocol");
  if (origin.pathname !== "/" || origin.search || origin.hash || origin.username || origin.password) throw new Error("Use only a bare origin");
  if (!["127.0.0.1", "localhost"].includes(origin.hostname)) throw new Error("Only loopback targets are permitted by this local diagnostic");
} catch (err) { console.error(`Invalid loopback target: ${err.message}`); process.exit(2); }
const paths = ["/", "/movies", "/books", "/books/community", "/discover", "/discover/stories", "/genres", "/reviews", "/authors", "/compare"];
let failed = false;
for (const path of paths) {
  const started = performance.now();
  try {
    const response = await fetch(new URL(path, origin), { signal: AbortSignal.timeout(12000) });
    const headersMs = Math.round(performance.now() - started);
    const bytes = Buffer.byteLength(await response.text(), "utf8");
    const totalMs = Math.round(performance.now() - started);
    if (!response.ok) failed = true;
    console.log(`${response.ok ? "OK" : "FAIL"} ${String(response.status)} ${path.padEnd(17)} headers=${headersMs}ms total=${totalMs}ms HTML=${Math.round(bytes/1024)}KiB`);
  } catch (err) {
    failed = true;
    console.error(`FAIL ${path}: ${err.message}`);
  }
}
console.log("Diagnostic only: server timings are not LCP/INP/CLS and do not establish a production performance budget.");
process.exitCode = failed ? 1 : 0;
