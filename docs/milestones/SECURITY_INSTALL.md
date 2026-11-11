# FRAMEWISE M3.2 — Controlled dependency-security patch (v0.3.2)

This patch changes **only** `package.json` plus this guide. It has **not** been installed or regression-tested against the Windows FRAMEWISE project; you must validate it locally.

## Scope

- Keeps Next.js `15.5.28`, Prisma and @prisma/client `6.19.3`, the database schema, and existing application source unchanged.
- Upgrades development-only `vitest` from `^3.2.0` to `5.1.0` to receive patched `@vitest/mocker` and stop using the old `tinypool` dependency chain. Vitest 5 requires Node >=22.12 (Node 24 is supported).
- Adds npm overrides for PostCSS `8.5.32` (patched 8.x) and `deepmerge-ts` `8.0.2` (patched 8.x). The latter changes a transitive dependency major version; test Prisma CLI configuration loading and the app.
- Leaves `minimatch` to npm's supported, nonbreaking fix; **do not force minimatch 11 across every dependency**.
- Does **not** contain a `package-lock.json`: npm must regenerate the lockfile on your machine. Commit the regenerated lockfile with the manifest after validating.

## Installation on Windows PowerShell

1. Stop `npm run dev`, `npm run test:e2e`, Prisma Studio, etc. if running.
2. Back up manifest and lockfile:

```powershell
cd C:\projects\framewise
$backup = Join-Path $PWD ("dependency-backup-" + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $backup | Out-Null
Copy-Item .\package.json $backup
if (Test-Path .\package-lock.json) { Copy-Item .\package-lock.json $backup }
Write-Host "Backup saved to $backup"
```

3. Extract `framewise-m32-v0.3.2-security-patch.zip` to `C:\projects\framewise` with `-Force` and install:

```powershell
Expand-Archive "$HOME\Downloads\framewise-m32-v0.3.2-security-patch.zip" -DestinationPath 'C:\projects\framewise' -Force
node --version
npm install
```

4. Check installed package graph and the audit before running any further fixes:

```powershell
npm ls next prisma @prisma/client vitest @vitest/mocker tinypool postcss deepmerge-ts minimatch
npm audit --omit=dev
npm audit
```

`npm ls` may omit `tinypool` entirely after the Vitest upgrade (that is fine). If `minimatch` remains vulnerable, first review the proposed changes, then use the non-force command:

```powershell
npm audit fix --dry-run
npm audit fix
npm audit
```

**Do not use `npm audit fix --force`.** If npm reports dependency conflicts, stop and share those errors rather than deleting the lockfile or forcibly upgrading Next/Prisma.

5. Run complete regression validation:

```powershell
.\node_modules\.bin\prisma.cmd validate
.\node_modules\.bin\prisma.cmd generate
npm run typecheck
npm run lint
npm test
npm run test:e2e
npm run build
```

Expected test baseline (only if no further changes): **40 unit tests, 11 Playwright tests**. This candidate is not certified secure until both audits and regression tests are reviewed.

## Rollback (if install fails)

Restore the two backed-up files (using the actual `$backup` path printed above), then reinstall the exact lockfile:

```powershell
Copy-Item (Join-Path $backup 'package.json') .\package.json -Force
if (Test-Path (Join-Path $backup 'package-lock.json')) {
  Copy-Item (Join-Path $backup 'package-lock.json') .\package-lock.json -Force
  npm ci
} else { npm install }
.\node_modules\.bin\prisma.cmd generate
```

No PostgreSQL migration or reset is required; no data should be changed by these dependency-management commands.

## Upstream references

- PostCSS patched >=8.5.23, 8.5.32 available by Nov 2026: https://github.com/advisories/GHSA-fxqj-rqcc-2cmp
- DeepmergeTS patched >=8.0.0: https://github.com/advisories/GHSA-ggr8-5vv4-36mx
- Tinypool patched >=2.1.2: https://github.com/advisories/GHSA-85c8-ppgw-ccpr
- Vitest mocker patched >=5.0.3 or 4.1.12: https://github.com/advisories/GHSA-qxg6-89mg-rqv8
- Vitest 5 migration: https://vitest.dev/guide/migration/
