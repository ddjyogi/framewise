# FRAMEWISE M3.3 — Application Security & Deployment Readiness

**Version:** 0.3.3 (patch over validated v0.3.2a). **Windows root:** `C:\projects\framewise`.

## What this first security slice does

- PostgreSQL-backed, revocable 7-day login sessions. Each JWT carries a `jti`; signing out revokes its record, not just the cookie. `/me` can revoke all sessions.
- Database-backed throttles for login and signup (global + per-account + optional trusted-proxy client IP), member writes, editorial actions, and TMDB imports. Fixed time windows with serializable transactions to prevent concurrent bypass. HMAC keys avoid storing email/IP values in throttle tables.
- Security headers, a transitional production CSP, and tighter Server Action request body limits. Next's built-in same-origin Server Action checks are left enabled. No wildcard CORS/allowedOrigins.
- `/api/health/live` (process liveness) and `/api/health/ready` (DB + session secret readiness), with `Cache-Control: no-store` and no sensitive diagnostics.
- `npm run security:preflight`, `npm run security:cleanup`, tests and a test-only throttling-counter reset.

**Limitations:** This is a hardening slice, **not** a complete penetration test or public-release certification. The production CSP temporarily allows inline scripts to maintain Next 15 hydration; nonce-based CSP remains future work. Fixed windows are not a substitute for a CDN/WAF-level adaptive rate limiter. No MFA, email verification, password reset, secrets manager, or disaster-recovery drill is included. Use TLS termination and a trusted reverse proxy in production. Rate limits are intentionally conservative defaults and may need monitored tuning.

## Important behaviour change

**All currently signed-in browsers must sign in once again after installation** because old JWTs do not have a server-side session ID. No accounts, passwords, films, article drafts, reviews or watchlists are deleted.

## 1. Create a database backup BEFORE applying the migration

Stop the Next.js server and use PowerShell. This example creates a binary custom-format backup **inside Docker**, then copies bytes to your Downloads folder (not through PowerShell's text redirection):

```powershell
cd C:\projects\framewise
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$container = (docker compose ps -q db).Trim()
if (-not $container) { throw "Database container is not running" }
docker compose exec -T db pg_dump -U framewise -d framewise -Fc -f /tmp/framewise-before-m33.dump
if ($LASTEXITCODE -ne 0) { throw "pg_dump failed" }
$backupPath = Join-Path $HOME "Downloads\framewise-before-m33-$stamp.dump"
docker cp "${container}:/tmp/framewise-before-m33.dump" "$backupPath"
if ($LASTEXITCODE -ne 0) { throw "docker cp failed" }
Write-Host "Backup: $backupPath"
```

Also make a copy of source files that this patch will overwrite if you have local custom changes. Do not copy `.env` into a shared ZIP.

## 2. Install patch (development)

```powershell
cd C:\projects\framewise
Expand-Archive "$HOME\Downloads\framewise-m33-v0.3.3-patch.zip" -DestinationPath "C:\projects\framewise" -Force
npm install
.\node_modules\.bin\prisma.cmd validate
.\node_modules\.bin\prisma.cmd generate
.\node_modules\.bin\prisma.cmd migrate dev
npm run security:preflight
```

**Never approve a Prisma database-reset prompt.** Stop and inspect migration history if one appears. The migration creates only `UserSession` and `SecurityRateBucket` tables and their indexes and foreign key. It does not modify existing tables.

## 3. Validate

```powershell
npm run typecheck
npm run lint
npm test
.\scripts\prepare-e2e.ps1
npm run test:e2e
npm run build
npm audit
npm run dev
```

Targets: **44 unit tests**, **15 Playwright tests**, successful build and npm audit with zero reported vulnerabilities. The 4 new E2E scenarios cover health headers/readiness, cookie replay after logout, account login throttling, and cross-device session revocation. These tests must use the isolated `framewise_test` database. The preparation script clears only test-database throttle counters and seeds test films.

Check in a browser:

- `http://localhost:3003/api/health/live` → `200`, `status: live`
- `http://localhost:3003/api/health/ready` → `200`, `status: ready`
- `/me` → “Log out everywhere” button for authenticated users
- Previously signed-in browser → log in again after migration

## 4. Production deployment outline (not automated)

1. Set `NODE_ENV=production`, a strong unique `SESSION_SECRET`, production `DATABASE_URL` and `FRAMEWISE_PUBLIC_SITE_URL=https://...`. Keep all values in a real secrets manager; never commit `.env`.
2. Terminate TLS at a trusted HTTPS reverse proxy. Configure HSTS on the same domain, protect all admin routes, set safe proxy headers, and monitor abuse. **Only** set `FRAMEWISE_TRUST_PROXY=true` if your proxy overwrites client-supplied `X-Real-IP` with its trusted value.
3. Back up PostgreSQL and perform a tested restoration drill in a separate environment before going live.
4. On the release image/run directory execute `npm ci`, `npm run security:preflight`, `npx prisma migrate deploy`, `npm run build`. Never use `prisma db push` or `migrate dev` in production.
5. Start with `npm run start` behind the proxy, probe `/api/health/live` and `/api/health/ready`, and run a smoke test for login, watchlist, editorial permissions, logout, and an unpublished draft.
6. Schedule `npm run security:cleanup` daily to remove only long-expired sessions and rate-limit counters; monitor job errors, backups, rate-limit failures, and database health. Add deployment-specific access logs with PII redaction.
7. Review response CSP and optimize to nonce-based script execution; check HTTPS, image hosts and YouTube playback. Set up incident response, email recovery/MFA, and backups before public beta.

## Rollback safety

If any test fails, **do not deploy**. For a local application-code rollback, restore your backed-up source and dependency files; retain the additive M3.3 database tables until you can safely roll back migrations. **Critical:** Downgrading to pre-M3.3 session code removes server-side revocation enforcement; if a rollback is necessary, **rotate `SESSION_SECRET`** so all old cookies become invalid. Never drop tables or run `prisma migrate reset` on your main database to fix this.

## Notes

- This patch deliberately carries no `.env` or `package-lock.json` and no Prisma or Next major-version upgrade.
- The compiler, database migration, E2E and production build were **not** run in the packaging environment. Your Windows execution is the acceptance evidence.
- Existing clean `npm audit` results do not guarantee application security; continue OWASP ASVS and infrastructure review.
