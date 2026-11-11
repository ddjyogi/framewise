# FRAMEWISE M3.5 — Recovery Proof and Trusted HTTPS Staging

Apply **after** validated v0.3.4 + M3.4a + M3.4b. Root is always `C:\projects\framewise`. This patch includes no Prisma migration, no change to movie/user/editorial schema, and no change to regular development Docker services. **The Windows/Docker workflows have not been executed in the assistant's container; run the acceptance steps locally.**

## Security notice

The previous console upload included generated secrets. **Rotate all staging credentials and the staging `SESSION_SECRET` that might have been copied from those displayed values before exposing staging through a public network.** When changing `STAGING_DB_PASSWORD` on an already-initialized `postgres:16` staging volume, changing the environment file alone does **not** rotate the PostgreSQL role's password. Use an approved role-password rotation procedure inside PostgreSQL, then update `STAGING_DB_PASSWORD` and the matching `DATABASE_URL` together. If the staging data is entirely disposable, you can deliberately re-create the staging DB from scratch *only after* backing it up and verifying isolation, but never remove your development/production volumes. Do not paste secrets into chats, tickets, or logs.

## 1. Apply and validate

Stop local `npm run dev` only if you want to avoid concurrent process load. Apply ZIP to the existing root; ZIP contains only the files listed in its manifest.

```powershell
cd C:\projects\framewise
Expand-Archive "$HOME\Downloads\framewise-m35-v0.3.5-patch.zip" -DestinationPath "C:\projects\framewise" -Force
npm install --package-lock-only
npm run ops:test
npm run db:generate
npm run typecheck
npm run lint
npm test
npm run test:e2e
npm run build
npm audit
```

The `package.json` version bumps to 0.3.5 and operations tests expand from 16 to **27** (16 existing + 11 new). No dependency version change and no `npm ci` needed for this patch.

## 2. Prove that staging DATA survives restoration

This is a **destructive STAGING-ONLY rehearsal**. It works on `framewise_stage` via `compose.staging.yml`; it does not touch `framewise`, `framewise_test` or production. Ensure your existing staging app and DB are healthy. Ensure staging data can be overwritten from the deliberately captured backup. The script:

1. Checks `.env.staging`, Docker staging DB and absence of an existing recovery-probe table.
2. Takes an untouched pre-drill safety backup.
3. Creates one synthetic record in staging and takes a separate archive of that record.
4. Changes the synthetic record **after** the archive and verifies that the change committed.
5. Calls the existing checksum-guarded `restore-staging.ps1` to replace staging with the saved snapshot.
6. Verifies the **original** synthetic value returned and the post-backup mutation disappeared; drops only its synthetic probe table.
7. Uses the existing restore script's application health and security-header smoke checks.

```powershell
cd C:\projects\framewise
.\scripts\ops\verify-staging-recovery.ps1 -ConfirmPhrase "VERIFY FRAMEWISE STAGING RESTORE"
```

Expected last line begins `PASS: staging backup restored original marker`. If the script fails after creating a probe, leave the table in place for diagnosis; do **not** manually retry a destructive restore until the cause is understood. Copies of backups are still local; plan off-host encrypted backup and separately prove recovery from it.

## 3. Set up trusted HTTPS staging (optional until you have a real domain)

This is an **opt-in public-network operation**, NOT required to prove data recovery. Prerequisites: staging hostname controlled by you, its DNS resolving to the machine running Caddy, public inbound TCP 80 and 443 reaching it (router and firewall rules), and approval to expose the staging web application. Caddy 2.11.9 handles automatic public TLS renewal. Keep PostgreSQL unexposed. A local workstation behind carrier-grade NAT or restricted routers may not satisfy public certificate challenges; use an appropriately hosted staging instance in that case. See [Caddy Automatic HTTPS](https://caddyserver.com/docs/automatic-https).

After **rotating previously exposed secrets safely** (see notice above), update `.env.staging` to include:

```dotenv
FRAMEWISE_PUBLIC_SITE_URL=https://staging.your-real-domain.com
FRAMEWISE_STAGING_DOMAIN=staging.your-real-domain.com
FRAMEWISE_TRUST_PROXY=true
STAGING_HTTPS_BIND_IP=0.0.0.0
```

Keep the existing staging DB credentials and the `DATABASE_URL=...@db:5432/framewise_stage?schema=public` in place. Do not paste actual `.env.staging` content anywhere.

Before opening ports, verify correct DNS, router port forwarding, host firewall, and that only authorized testers can access staging. Registration is currently public; use network access control in front of staging or accept that public visitors could create accounts.

```powershell
npm run ops:preflight:https
.\scripts\ops\start-https-staging.ps1 -ConfirmPhrase "EXPOSE FRAMEWISE STAGING HTTPS"
node scripts/ops/check-https-staging.mjs https://staging.your-real-domain.com
```

The start command uses `compose.staging.yml` plus `compose.staging.https.yml`. It restarts staging **app** with `FRAMEWISE_TRUST_PROXY=true` and adds **proxy** but does not migrate, reset or reseed PostgreSQL. Caddy uses `X-Real-IP` overwritten with its peer address; do not substitute a proxy that passes browser-supplied `X-Real-IP` unchanged. If another TLS proxy is already in use, do not install a second listener on ports 80/443; adapt the trusted reverse-proxy path instead.

Production-style security headers and TLS are checked using a real CA trust store; the tool will NOT ignore certificate failures.

### Browser session security acceptance (creates one disposable staging user)

```powershell
node scripts/ops/verify-https-auth.mjs --create-test-account
```

The script tests registration over real HTTPS, `Secure`, `HttpOnly`, `SameSite=Lax` session-cookie flags, logout, and denial when replaying the revoked cookie. It creates one dummy account in *staging only* and leaves it for deliberate cleanup; it does **not** reset the database or alter production. If any step fails, do not promote to production.

Inspect proxy logs without sharing credentials:

```powershell
docker compose -f compose.staging.yml -f compose.staging.https.yml --env-file .env.staging ps
docker compose -f compose.staging.yml -f compose.staging.https.yml --env-file .env.staging logs --tail 100 proxy
```

If no real staging hostname is available, **stop after section 2** and keep the existing localhost staging stack. Do not use self-signed TLS or `--insecure` as evidence of trusted public HTTPS.

## 4. Definition of done and limits

- 27 operations tests, 44 unit tests, 15 E2E tests pass; TypeScript, ESLint, build, audit pass.
- Staging data probe proves a committed change is rolled back to backed-up contents; application healthy after restoration.
- Actual public HTTPS DNS, trusted certificate, secure-cookie sign-in/sign-out, Server Actions and security-header checks pass (only when a real domain is configured).
- Encrypted off-host retention, backup recovery from off-host, alerting, audit logging and production rollback rehearsal remain for future milestones. No deployment to a live domain is claimed by this patch.

### Sources
- https://caddyserver.com/docs/automatic-https
- https://caddyserver.com/docs/caddyfile/directives/reverse_proxy
- https://nextjs.org/docs/15/app/guides/self-hosting
- https://nextjs.org/docs/15/app/guides/data-security
