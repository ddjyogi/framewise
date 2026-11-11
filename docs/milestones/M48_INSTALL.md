# FRAMEWISE M4.8 — Authenticated accessibility & action clarity

**Prerequisite:** Accepted M4.7b source in `C:\projects\framewise`, with working Docker Desktop and the isolated `framewise_test` database.

**Patch contents:** Seven files: five application/package files, one updated existing Playwright test, and one new Playwright test. No Prisma schema or migration changes. No new npm dependencies.

## Install

```powershell
cd C:\projects\framewise
Expand-Archive `
  "$HOME\Downloads\framewise-m48-v0.4.8-authenticated-accessibility.zip" `
  -DestinationPath "C:\projects\framewise" -Force

npm install --package-lock-only
npm run db:generate
npm run typecheck
npm run lint
npm test
npm run ops:test
```

If you've independently modified any of the patch's target files, compare changes rather than blindly overwriting them.

## First run the new test gate

```powershell
.\scripts\prepare-e2e.ps1
npx playwright test e2e/authenticated-accessibility.spec.ts
```

**Target: 2/2 focused Playwright tests.** Tests will intentionally fail if axe-core detects real WCAG A/AA rule violations in populated authenticated screens. In that event, provide the failing command output and the **`axe-authenticated-audit.json`** attachment (and trace if needed), so we can correct actual findings. **Do not disable or allowlist failures.**

The test uses only the isolated `framewise_test` database. It creates temporary member/administrator/author accounts, movies, watchlist entries, reviews, a report and one editorial draft, then removes its own fixtures. It does not touch development, staging or production data. No database reset is needed.

## Finish application acceptance

```powershell
npm run test:e2e
npm run build
npm audit
node scripts/ops/verify-migrations.mjs
```

Expected after new audits pass:

| Gate | Target |
|---|---|
| Unit tests | 87/87 |
| Operations tests | 28/28 |
| New authenticated browser tests | 2/2 |
| Full browser suite | 39/39 |
| TypeScript / ESLint / optimized build | Pass |
| npm audit | 0 vulnerabilities |

## Promote to isolated staging

```powershell
.\scripts\ops\deploy-staging.ps1
docker compose -f compose.staging.yml --env-file .env.staging ps
node scripts/ops/smoke.mjs http://127.0.0.1:3203 --expect-production
npm run ops:performance -- http://127.0.0.1:3203
```

Expected: staging preflight, backup/hash generation, no pending migrations, healthy app and database, smoke PASS, and 200 for monitored routes. Copy the staging backup securely to encrypted off-host storage. Staging is local and is not a substitute for trusted HTTPS authentication/cookie checks on a public domain.

## Limitations

- Axe-core tests selected WCAG 2.0/2.1/2.2 A/AA rules only, not full WCAG conformance.
- Manual screen-reader, zoom/reflow, keyboard workflows, focus/order and real-device testing are still required.
- TMDB commercial permission, logo approval, and HTTPS staging verification remain independent launch gates.
- This patch was syntax-checked and had 27 locally executable operations tests pass. Full TypeScript/build/Playwright execution must be verified on your Windows host.
