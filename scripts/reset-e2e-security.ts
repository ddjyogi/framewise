import { PrismaClient } from "@prisma/client";
const value = process.env.DATABASE_URL ?? "";
const url = new URL(value);
if (!["localhost", "127.0.0.1"].includes(url.hostname) || url.port !== "55432" || url.pathname !== "/framewise_test") {
  throw new Error("Refusing to reset security counters outside the local framewise_test database");
}
const db = new PrismaClient();
async function main() {
  const { count } = await db.securityRateBucket.deleteMany();
  process.stdout.write(`Test-only throttle buckets cleared: ${count}\n`);
}
main().catch((error) => { process.stderr.write(`Test preparation failed: ${String(error)}\n`); process.exitCode = 1; }).finally(() => db.$disconnect());
