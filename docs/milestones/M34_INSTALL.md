# FRAMEWISE M3.4 — Production Deployment & Operational Readiness

Version **0.3.4**; patch over a validated **0.3.3 / 0.3.3a** baseline at `C:\projects\framewise`. No Prisma schema changes. No pre-existing data is reset. Do not deploy this directly to a public domain without the checks below.

## What this patch delivers

- A **multi-stage Dockerfile** building the Next.js 15 standalone Node runtime with Prisma 6's generated client, and a separate one-shot migration image. Runtime container runs as unprivileged `node`.
- **Isolated staging** (`compose.staging.yml`): its own PostgreSQL 16 named volume, explicit migrations, localhost-bound port 3203, readiness probes and backup/restore tooling. It **never uses** the existing development `docker-compose.yml`/`framewise` database at `127.0.0.1:55432`.
- **Production definition** (`compose.production.yml`) requiring an **external managed PostgreSQL** database, TLS terminator, public HTTPS URL, and deliberate release approval. No production database container, and app port 3204 is bound only to host loopback.
- Migration-chain verification, environment sanity checks, backup checksum verification, guarded staging restore, local/HTTPS smoke tests, operations tests and a sample Nginx proxy file.

**Limitations:** No hosting provider, DNS, SSL certificate, real managed PostgreSQL account, offsite backup, observability platform or production credential is provisioned. The production release requires manual infrastructure verification. Deployment is **not** certified by a successful source build alone.

## 1. Patch the Windows source safely

Close the `npm run dev` server. Optional backup of overwritten files:

```powershell
cd C:\projects\framewise
$backup = Join-Path $PWD ("before-m34-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
New-Item -ItemType Directory -Path $backup | Out-Null
Copy-Item .\next.config.ts, .\package.json, .\.gitignore $backup
```

Download and extract `framewise-m34-v0.3.4-deployment-patch.zip` to `C:\projects\framewise` (flat root, **not** a new nested folder).

```powershell
Expand-Archive "$HOME\Downloads\framewise-m34-v0.3.4-deployment-patch.zip" -DestinationPath "C:\projects\framewise" -Force
npm install --package-lock-only
npm ci
npm run ops:test
npm run typecheck
npm run lint
npm test
.\scripts\prepare-e2e.ps1
npm run test:e2e
npm run build
npm audit
```

**Important:** `npm install --package-lock-only` updates the root package version in `package-lock.json` to match v0.3.4; the dependencies themselves are unchanged from v0.3.3. `npm ci` then uses the existing resolved dependency graph and overrides. If the audit changes unexpectedly, inspect before proceeding.

Expected unchanged application regressions: **44 unit tests and 15 Playwright tests**; operations tests: **16**. `npm run build` should produce `.next/standalone/server.js` (the new `output: "standalone"` setting).

## 2. Prepare isolated staging

Docker Desktop must be using Linux containers with Docker Compose v2 available. Create the environment file:

```powershell
Copy-Item .\deploy\staging.env.example .\.env.staging
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
notepad .env.staging
```

Use **two different random values**: put the first in `STAGING_DB_PASSWORD` and in the password section of staging `DATABASE_URL`; put the second in `SESSION_SECRET`. Staging must point **only** to `db:5432/framewise_stage`, not localhost, production, or development. `FRAMEWISE_PUBLIC_SITE_URL` is the eventual HTTPS staging origin; a test-only hostname may be used for loopback infrastructure rehearsal but **not** for full cookie/browser acceptance. Populate `TMDB_READ_TOKEN` only if staging needs live TMDB. If using other image hosts, set `FRAMEWISE_IMAGE_HOSTS` before image build. Keep `.env.staging` private and out of source control.

```powershell
node scripts/ops/check-deployment-env.mjs .env.staging staging
node scripts/ops/verify-migrations.mjs
.\scripts\ops\deploy-staging.ps1
```

The script builds containers, starts staging PostgreSQL, **creates a binary-safe pre-migration backup**, runs `prisma migrate deploy` **only** against staging, starts the app, waits for readiness and performs smoke checks. The application binds `127.0.0.1:3203` by default. Run `docker compose -f compose.staging.yml --env-file .env.staging ps` and inspect logs:

```powershell
docker compose -f compose.staging.yml --env-file .env.staging logs --tail 100 app
node scripts/ops/smoke.mjs http://127.0.0.1:3203 --expect-production
```

A staging HTTPS proxy is needed to test **registration and secure cookies** properly; HTTP loopback smoke alone is **not** sufficient. Use an actual HTTPS hostname and a trusted proxy. Run full member, admin, authoring, session-revocation and logout checks against the HTTPS staging domain before production promotion. Never send E2E's destructive reset tooling to staging; `prepare-e2e.ps1` is restricted to the separate local `framewise_test` database.

**Migration history prerequisite:** Your source must contain the original M1 migration creating `User` and `Movie`, as well as the M2→M3.3 migrations. `verify-migrations.mjs` refuses fresh deployment without it. Do not generate a fake baseline or run `prisma db push` against staging/production.

## 3. Staging backup and recovery drill

The deployment makes a `.dump` in `backups/staging/` and a `.dump.sha256`. Archives contain sensitive user data; encrypt them, restrict access, and copy off-host. Manually test restoration **only** in staging:

```powershell
.\scripts\ops\backup-staging.ps1
.\scripts\ops\restore-staging.ps1 -BackupFile "backups/staging/framewise-stage-YYYYMMDD-HHMMSS.dump" -ConfirmPhrase "RESTORE FRAMEWISE STAGING"
```

Replace the sample filename with an actual existing backup. The restore script verifies its SHA-256, stops staging app, replaces **only** database `framewise_stage`, restores, reapplies any pending migrations, waits for app readiness and runs smoke checks. **This deletes the current staging data.** It cannot target development/production. Do not test this on the only copy of irreplaceable data.

For each rehearsal, record backup timestamp, checksum, recovery completion, pages tested, measured RTO/RPO and any missing files. A checksum verifies file integrity, not recoverability; the actual restore drill is required.

## 4. Configure production (infrastructure must exist first)

Provision a managed PostgreSQL instance with TLS, retention policy, access control, restore/PITR verification, and a trusted HTTPS reverse proxy. Copy:

```powershell
Copy-Item .\deploy\production.env.example .\.env.production
notepad .env.production
```

Set a unique strong `SESSION_SECRET`, managed PostgreSQL `DATABASE_URL` (not the dev or staging DB) with `sslmode=require` or stronger, real HTTPS `FRAMEWISE_PUBLIC_SITE_URL` and optional TMDB token. `FRAMEWISE_TRUST_PROXY=true` is safe only if the network makes the proxy the **sole** entry point and it **overwrites** `X-Real-IP` rather than trusting the client's value. This patch binds production Node to loopback `127.0.0.1:3204`; use `deploy/nginx-framewise.example.conf` as a starting template for HTTPS proxy configuration, with valid DNS and certificate paths.

Before the first production deployment, verify all source migrations, confirm a managed PostgreSQL snapshot/PITR recovery path and (optionally) create another logical dump using:

```powershell
node scripts/ops/check-deployment-env.mjs .env.production production
.\scripts\ops\deploy-production.ps1  # preflight + dry run; does NOT deploy
.\scripts\ops\backup-production.ps1 -ConfirmProduction
```

The logical dump command uses the `postgres:16-alpine` client by default. If your managed database major version is newer, set `POSTGRES_BACKUP_MAJOR` in `.env.production` to a compatible `pg_dump` client major. Backups land in `backups/production/`; encrypt and copy them off-host. A dump is NOT a substitute for managed snapshots/PITR or an independently tested restore.

**Only after staging acceptance and backup verification**, apply explicitly:

```powershell
.\scripts\ops\deploy-production.ps1 -Apply -BackupVerified
node scripts/ops/smoke.mjs https://YOUR_REAL_DOMAIN --expect-production
```

The production script builds the release images, runs `prisma migrate deploy` as a one-shot step, starts the app and checks local readiness. Verify public TLS, proxy forwarding, secure cookies, Server Action submissions, TMDB, admin permissions and no secrets in logs separately. Do not run `prisma migrate dev`, `db push` or seed in production.

## 5. Rollback, diagnostics and deployment acceptance

- **Application rollback:** keep the previous exact application image and manifest, stop new traffic if needed, redeploy the prior image **only if the already-applied database schema remains backward-compatible**. A migration does not roll back automatically when you revert an image.
- **Database rollback:** use an approved database snapshot/PITR restore or reviewed forward-fix migration. Restoration is destructive; use separate target validation and require a disaster-recovery decision. Do **not** run `prisma migrate reset`.
- **Diagnostics:** `docker compose -f compose.production.yml --env-file .env.production ps`, `... logs --tail 200 app`, health `/api/health/live` and `/api/health/ready`. Avoid including `.env.production` or raw `docker inspect` output in public logs/tickets.
- **Production acceptance:** HTTPS and secure cookies, signed-in workflows, authorized write actions, expected 403/404 boundaries, readiness loss when DB unavailable, alert delivery and escalation paths, certificate expiration monitoring, backup restore drill, documented RTO/RPO, no exposed DB port, host firewall, rotating credentials, and review of data privacy/retention.

## 6. What is deliberately outside M3.4

No full CD pipeline, deploy approval service, multi-region high availability, automated off-site backups, secret manager integration, nonce-based CSP, MFA, mail verification/recovery, structured per-request event logging, automated on-call alerts, or third-party penetration test. They are future hardening work before wide public launch. App-level tests must still pass on your Windows root and staging/production deployments must be verified on their actual infrastructure.

### Official source context

- [Next.js 15 self-hosting](https://nextjs.org/docs/15/app/guides/self-hosting)
- [Next.js deployment options](https://nextjs.org/docs/15/app/getting-started/deploying)
- [Prisma ORM 6 development vs production migrations](https://www.prisma.io/docs/orm/v6/prisma-migrate/workflows/development-and-production)
- [Docker's Next.js containerization guide](https://docs.docker.com/guides/nextjs/)
