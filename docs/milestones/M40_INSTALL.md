# FRAMEWISE M4.0 — Member Experience

**Apply at `C:\projects\framewise` only.** This patch builds on v0.3.5 and its accepted M3.4b test correction. Preserve your existing `.env`, `.env.staging`, `package-lock.json`, databases, media and existing data.

## What's new

- `/me/profile`: public display name, biography and approved HTTPS avatar settings; public handle is immutable. Existing editorial author profiles share these fields.
- `/members/[handle]`: public member page showing **visible** community reviews only. Never exposes email, private watchlists, notes, sessions or hidden reviews.
- `/me`: exact activity counts and recent history with links to full sections.
- `/me/ratings`: paginated rating history, sort by date or score, with direct edit links.
- `/me/reviews`: paginated review history, including privately visible moderator-hidden reviews and edit links. Editing a hidden review does not restore visibility.
- `/watchlist`: all / want to watch / watched categories, ordering, watched timestamp and 280-character **private** notes.
- Community review author handles link to public member profiles.

## Install

Stop `npm run dev` before patching. **Back up the normal `framewise` database before applying the migration.** The following is binary-safe because `pg_dump` writes the archive *inside* the database container before Docker copies it to Windows:

```powershell
cd C:\projects\framewise
New-Item -ItemType Directory -Force -Path .\backups\development | Out-Null
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backupPath = ".\backups\development\framewise-pre-m40-$stamp.dump"
$cid = (docker compose ps -q db).Trim()
if (-not $cid) { throw 'Development PostgreSQL container is not running' }
docker exec $cid pg_dump -U framewise -d framewise -Fc -f /tmp/framewise-pre-m40.dump
if ($LASTEXITCODE -ne 0) { throw 'Database dump failed' }
docker cp "${cid}:/tmp/framewise-pre-m40.dump" $backupPath
if ($LASTEXITCODE -ne 0) { throw 'Backup copy failed' }
Get-FileHash $backupPath -Algorithm SHA256
```

Protect the backup and keep it outside the application folder as well. Then extract the patch:

```powershell
cd C:\projects\framewise
Expand-Archive "$HOME\Downloads\framewise-m40-v0.4.0-patch.zip" -DestinationPath "C:\projects\framewise" -Force
npm install --package-lock-only
npm run db:generate
.\node_modules\.bin\prisma.cmd validate
.\node_modules\.bin\prisma.cmd migrate dev
```

**Database migration:** `20261108170000_m40_member_watchlist`. This is additive. Existing watchlist entries receive `WANT_TO_WATCH`, with no new public visibility. No accounts, reviews, editorial content, movies or ratings are deleted. Never authorize an unexpected Prisma database reset. **Do not use `prisma db push` on the normal database.**

## Acceptance

```powershell
npm run typecheck
npm run lint
npm test
npm run ops:test
.\scripts\prepare-e2e.ps1
npm run test:e2e
npm run build
npm audit
```

Expected targets: **52 unit tests** (44 baseline + 8 member validation), **18 Playwright tests** (15 baseline + 3 member workflows), **27 operations tests**. No TypeScript/ESLint errors; production build succeeds; security audit stays clean.

If unit/type errors mention missing Prisma model types after `npm ci`, run `npm run db:generate` before retrying.

## Staging deployment (after local acceptance)

Use the **existing** isolated staging environment; do not copy the dev database into it. Review existing `.env.staging` but don't publish any secrets.

```powershell
node scripts/ops/verify-migrations.mjs
.\scripts\ops\deploy-staging.ps1
node scripts/ops/smoke.mjs http://127.0.0.1:3203 --expect-production
```

The deployment script backs up staging before executing `prisma migrate deploy`. Check container health and inspect the new watchlist category flow through the app. The local staging endpoint is HTTP, so production secure-cookie acceptance remains deferred until a real domain and trusted HTTPS exist.

## Rollback and migration caveats

- Keep the pre-migration database backup and a copy of the pre-patch source.
- Reversing the source-only patch after applying the new columns is **not** a complete database rollback; do not delete the columns or downgrade the database without a validated restoration plan. The additive fields can safely remain during a temporary code rollback.
- You can deploy a previous application build against a database with the additive watchlist columns, but the old Prisma Client won't manage the new fields; avoid writing `WATCHED` data and then rolling back without planning for that classification.
- A staging restore is destructive to staging **only**; do not run that drill against development or production.

**Security:** All mutations require the authenticated session and existing server-side write throttling. Ownership is enforced in database updates. Only `VISIBLE` community reviews are selected for public member pages.
