# FRAMEWISE M4.9 — Verified staging backup release gate

**Prerequisite:** Fully accepted v0.4.8 installed in `C:\projects\framewise`, Docker Desktop running Linux engine, existing `.env.staging` correctly configured. This patch makes no Prisma schema, migration or dependency changes and does not touch application UI or data.

## Why this milestone

Staging previously generated a PostgreSQL `.dump` and recorded a SHA-256 checksum, then proceeded to migrations without independently re-reading the stored artifact. M4.9 adds a fail-closed integrity verification step after the checksum is written and **before** deployment can run migrations. A corrupt, missing, truncated, renamed, symlinked, or altered archive stops deployment.

This checks archive byte integrity only. It **does not** demonstrate restore viability, off-host/encrypted storage, authenticity if both archive and checksum are maliciously replaced, public HTTPS authentication, or production readiness.

## Install

```powershell
cd C:\projects\framewise
Expand-Archive `
  "$HOME\Downloads\framewise-m49-v0.4.9-backup-assurance.zip" `
  -DestinationPath "C:\projects\framewise" -Force

npm install --package-lock-only
npm run db:generate
npm run typecheck
npm run lint
npm test
npm run ops:test
```

**Expected:** 87 unit tests, **35 operations tests**, TypeScript/ESLint pass. Existing Playwright suite remains 39 tests.

## Validate browser and build

```powershell
.\scripts\prepare-e2e.ps1
npm run test:e2e
npm run build
npm audit
node scripts/ops/verify-migrations.mjs
```

**Expected:** 39/39 browser tests, optimized build succeeds, zero reported npm vulnerabilities, migration-chain preflight passes.

## Deploy to isolated staging and verify

```powershell
.\scripts\ops\deploy-staging.ps1

docker compose -f compose.staging.yml --env-file .env.staging ps
node scripts/ops/smoke.mjs http://127.0.0.1:3203 --expect-production
npm run ops:performance -- http://127.0.0.1:3203
```

In the deployment log, **before** the `STAGING backup created` line, look for:

```
PASS staging backup SHA-256 verified; <byte count> bytes. No database operations performed.
```

If the verification fails, **do not force a migration or bypass the check**. Diagnose the backup generation and safe storage. All regular backups still reside under `backups/staging/`; no reset, restoration or production services are invoked by verification.

## Independently re-verify your latest staging backup (read-only)

```powershell
$backup = Get-ChildItem '.\backups\staging\framewise-stage-*.dump' -File |
  Sort-Object LastWriteTime -Descending |
  Select-Object -First 1
if (-not $backup) { throw 'No staging backup found' }
node scripts/ops/verify-staging-backup.mjs "$($backup.FullName)"
if ($LASTEXITCODE -ne 0) { throw 'Backup integrity verification failed' }
```

Do not paste the dump, credentials or sensitive backup contents into chat. Copy verified backups and their `.sha256` sidecars to approved encrypted off-host storage. To prove actual recovery, use the already-existing, separately authorized staging-only restoration drill during a maintenance window; it is deliberately **not** run by M4.9.

## Files

- `package.json`: v0.4.9, new `ops:verify:staging-backup` command, verification tests included in `ops:test`.
- `scripts/ops/verify-staging-backup.mjs`: read-only streaming SHA-256 verifier, constrained to isolated staging backups.
- `scripts/ops/verify-staging-backup.test.mjs`: 7 isolated tests; does not use a database.
- `scripts/ops/backup-staging.ps1`: runs verifier immediately after creating the checksum; throws on failure.

## Release blockers not cleared

This milestone does not establish public production readiness. Still required: approved TMDB assets and relevant rights, manual accessibility/assistive-technology review, trusted HTTPS environment and cookie/session checks, encrypted off-host backups, tested restoration and appropriate real-browser performance evidence.
