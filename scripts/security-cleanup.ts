import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());
// Safe bounded cleanup: removes only long-expired sessions and rate buckets.
async function main() {
  const { db } = await import("../src/lib/db");
  const now = Date.now();
  try {
    const [sessions, buckets] = await Promise.all([
      db.userSession.deleteMany({ where: { expiresAt: { lt: new Date(now - 30 * 86_400_000) } } }),
      db.securityRateBucket.deleteMany({ where: { expiresAt: { lt: new Date(now - 3 * 86_400_000) } } }),
    ]);
    process.stdout.write(`Expired records deleted: sessions=${sessions.count}; buckets=${buckets.count}\n`);
  } finally { await db.$disconnect(); }
}
main().catch(() => { process.stderr.write("Security cleanup failed.\n"); process.exitCode = 1; });
