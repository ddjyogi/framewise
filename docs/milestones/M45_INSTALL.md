# FRAMEWISE M4.5 — Launch-quality review and targeted corrections

## Scope

This is a small follow-up to the accepted v0.4.4 release. The patch closes two source-confirmed quality gaps:

- **Spoiler-safe previews**: Published, spoiler-marked editorials no longer expose their excerpt on the homepage, article-detail introductory preview, or social/search description. Spoiler-free editorials preserve their existing summaries. The full article body remains behind the existing disclosure.
- **Accessible horizontal comparison**: On narrow screens, the side-by-side comparison scroll container is keyboard-focusable, has a named region and associated instructions, and uses a clearly visible focus outline.

The patch adds two unit assertions and two Playwright tests; it changes no migrations, privileges, dependency versions, persistence formats or server-side authentication rules. Version changes to 0.4.5 in package.json.

## Installation in PowerShell

From the *existing*, accepted v0.4.4 repository at `C:\projects\framewise`:

```powershell
cd C:\projects\framewise
Expand-Archive "$HOME\Downloads\framewise-m45-v0.4.5-quality-fixes.zip" -DestinationPath "C:\projects\framewise" -Force
npm install --package-lock-only
npm run db:generate
npm run typecheck
npm run lint
npm test
npm run ops:test
.\scripts\prepare-e2e.ps1
npx playwright test e2e/quality-audit.spec.ts
npm run test:e2e
npm run build
npm audit
```

Expected (assuming previously accepted tests remain stable): **87 unit**, **28 operations**, **29 browser tests**. Full browser and production build acceptance must be confirmed on Windows. Do not reset, push or seed the real development or staging databases for these checks. The `prepare-e2e` script prepares the isolated `framewise_test` database.

## Staging promotion (only after tests pass)

```powershell
node scripts/ops/verify-migrations.mjs
.\scripts\ops\deploy-staging.ps1
docker compose -f compose.staging.yml --env-file .env.staging ps
node scripts/ops/smoke.mjs http://127.0.0.1:3203 --expect-production
npm run ops:performance -- http://127.0.0.1:3203
```

Expect **8 migrations**, none pending, two healthy containers and passing smoke checks. This patch has no schema changes. Backups must still be copied to encrypted off-host storage. HTTPS-auth browser testing awaits purchased hosting and a trusted domain.

## Validation in reconstructed source environment

The 28 operations tests pass. All changed TypeScript/TSX files have passed syntax parsing, and archive integrity was verified. Full compilation, Prisma tests, Playwright and Docker staging remain **unverified here**; Windows acceptance is required.

Read `M45_AUDIT.md` for findings and remaining public-launch gates.
