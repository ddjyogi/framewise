#!/usr/bin/env node
/** Read-only M5.7a audit. Run: node --env-file=.env scripts/ops/catalog-readiness.mjs */
import { mkdtemp, writeFile, chmod } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { analyzeCatalogue, readinessMarkdown } from './catalog-readiness-core.mjs';
import { loadReadOnlyCatalogue } from './catalog-readiness-data.mjs';

export function parseArgs(argv) {
  const options = { maxPerModel: 10000, batchSize: 250, enforce: false, allowNonlocal: false, output: null, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help') options.help = true;
    else if (arg === '--enforce') options.enforce = true;
    else if (arg === '--allow-nonlocal') options.allowNonlocal = true;
    else if (arg === '--max-per-model' || arg === '--batch-size' || arg === '--output') {
      if (!argv[i + 1]) throw new Error(`Missing value for ${arg}`);
      const value = argv[++i];
      if (arg === '--output') options.output = resolve(value);
      else {
        const number = Number(value);
        if (!/^\d+$/.test(value) || !Number.isSafeInteger(number)) throw new Error(`Invalid integer for ${arg}`);
        options[arg === '--max-per-model' ? 'maxPerModel' : 'batchSize'] = number;
      }
    } else throw new Error(`Unknown option: ${arg}`);
  }
  if (options.maxPerModel < 1 || options.maxPerModel > 100000) throw new Error('max-per-model must be between 1 and 100000');
  if (options.batchSize < 1 || options.batchSize > 1000) throw new Error('batch-size must be between 1 and 1000');
  return options;
}

export function validateDatabaseTarget(raw, allowNonlocal = false) {
  if (!raw) throw new Error('DATABASE_URL is missing; pass --env-file=.env to Node');
  let url;
  try { url = new URL(raw); } catch { throw new Error('DATABASE_URL is not a valid database URL'); }
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error('DATABASE_URL must use PostgreSQL');
  if (!allowNonlocal && !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
    throw new Error('Non-local database target refused; use --allow-nonlocal only for an explicitly authorized read-only audit');
  }
  // Deliberately report host/database but NEVER username, password or URL query parameters.
  return { host: url.hostname, database: decodeURIComponent(url.pathname.slice(1)) };
}

export async function run(options, { dbUrl = process.env.DATABASE_URL, importPrisma = () => import('@prisma/client') } = {}) {
  const destination = validateDatabaseTarget(dbUrl, options.allowNonlocal);
  const { PrismaClient, Prisma } = await importPrisma();
  const client = new PrismaClient();
  let scan;
  try {
    scan = await loadReadOnlyCatalogue(client, Prisma.dmmf, { maxPerModel: options.maxPerModel, batchSize: options.batchSize });
  } finally { await client.$disconnect(); }
  const report = { ...analyzeCatalogue(scan), target: destination };
  const folder = options.output ?? await mkdtemp(join(tmpdir(), 'framewise-catalog-readiness-'));
  // An explicit output folder may already exist; never write inside public assets by default.
  const { mkdir } = await import('node:fs/promises');
  await mkdir(folder, { recursive: true, mode: 0o700 });
  const jsonPath = join(folder, 'catalog-readiness.json');
  const mdPath = join(folder, 'catalog-readiness.md');
  await writeFile(jsonPath, JSON.stringify(report, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
  await writeFile(mdPath, readinessMarkdown(report), { encoding: 'utf8', mode: 0o600 });
  // Windows may ignore POSIX file modes. Keep report private and out of the web root.
  if (process.platform !== 'win32') await Promise.all([chmod(jsonPath, 0o600), chmod(mdPath, 0o600)]);
  return { report, jsonPath, mdPath };
}

function help() {
  return `FRAMEWISE M5.7a catalogue readiness (read-only)\n\nUsage:\n  node --env-file=.env scripts/ops/catalog-readiness.mjs [options]\n\nOptions:\n  --output FOLDER         Write JSON and Markdown to a private local folder (default: OS temp)\n  --max-per-model N       Cap per-model scan; 1..100000 (default 10000)\n  --batch-size N          Database query page size; 1..1000 (default 250)\n  --enforce               Exit nonzero for incomplete scans or blocking metadata findings\n  --allow-nonlocal        Explicitly permit non-loopback DB hosts (read-only; use with care)\n  --help                  Show usage\n\nNo schema changes, DB writes or network requests other than read-only DB queries.\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const options = parseArgs(process.argv.slice(2));
    if (options.help) console.log(help());
    else {
      const { report, jsonPath, mdPath } = await run(options);
      console.log(`Audit: ${report.assessment}`);
      console.log(`Issues: ${report.issueCounts.blocker} blockers, ${report.issueCounts.warning} warnings, ${report.issueCounts.review} manual-review items`);
      console.log(`Report JSON: ${jsonPath}`);
      console.log(`Report Markdown: ${mdPath}`);
      console.log('Not a copyright, attribution or editorial publication sign-off.');
      if (options.enforce && report.assessment !== 'REQUIRES_MANUAL_RIGHTS_AND_EDITORIAL_SIGNOFF') process.exitCode = 2;
    }
  } catch (error) {
    // Avoid logging detailed driver exceptions that might embed user data or connection strings.
    console.error(`Catalogue audit failed: ${error?.message?.replace(/postgres(?:ql)?:\/\/[^\s]+/gi, '[database URL redacted]') ?? 'unexpected error'}`);
    process.exitCode = 1;
  }
}
