# FRAMEWISE M4.2 — Film Discovery, Genres and Comparison

Release: **v0.4.2**. Apply over validated FRAMEWISE v0.4.1 at **C:\projects\framewise**. Do not use a nested project folder.

## Scope

- `/genres`: browse 18 genres with live counts from the local FRAMEWISE database.
- `/movies`: search title, director, cast, synopsis and tagline; filter by running time (`<=90`, `91–150`, `>=151` minutes), with the filter preserved across pagination.
- `/movies`: select **two or three** catalogue films and submit the accessible comparison form.
- `/compare?film=slug1&film=slug2` (optionally third film): shareable, server-rendered side-by-side facts, community ratings, and *separately labelled* published editorial scores.
- `/movies/[slug]`: related films ranked deterministically by genre overlap, language, and release-period proximity; explainable match and one-click comparison links.
- Discovery navigation and page metadata.

All comparisons use local catalogue entries. External TMDB data is not imported, and neither private watchlists nor unpublished or moderator-hidden reviews are disclosed. Moderator-suppressed ratings are excluded from community comparison scores. The two score types remain separate and are never combined.

**No schema change or new database migration. No new npm dependencies. Existing 8 migrations are unchanged.**

## Installation

1. Stop the normal Next.js development server if it is running. Keep the PostgreSQL container and the staging stack intact. Optionally save a source backup.
2. From PowerShell:

```powershell
cd C:\projects\framewise
Expand-Archive "$HOME\Downloads\framewise-m42-v0.4.2-patch.zip" -DestinationPath "C:\projects\framewise" -Force
npm install --package-lock-only
npm run db:generate
```

`npm install --package-lock-only` synchronizes the version in package-lock.json; it does not add new packages. Do **not** run `prisma migrate dev`, `db push`, or reset a database solely for M4.2.

## Windows acceptance tests

```powershell
cd C:\projects\framewise
npm run typecheck
npm run lint
npm test
npm run ops:test
.\scripts\prepare-e2e.ps1
npx playwright test e2e/discovery-comparison.spec.ts
npm run test:e2e
npm run build
npm audit
```

Expected: **71 unit tests**, **22 Playwright tests**, **27 operational tests**; TypeScript, ESLint, optimized build and npm audit pass. If an E2E test fails, save the failure context and trace and do not reset your development database. `prepare-e2e.ps1` operates on isolated `framewise_test` only.

Check manually in the development site (`http://localhost:3003`): visit **Genres**, then **Movies**; search by synopsis, try runtime filtering, check two different films and compare; on a film page open an explanation-based *Compare with ...* link. Unknown runtime is excluded only when a runtime filter is selected.

## Staging upgrade (only after acceptance)

```powershell
node scripts/ops/verify-migrations.mjs
.\scripts\ops\deploy-staging.ps1
docker compose -f compose.staging.yml --env-file .env.staging ps
node scripts/ops/smoke.mjs http://127.0.0.1:3203 --expect-production
```

The staging release process creates a backup and reuses the isolated staging database. Expect **eight migrations with none pending**. Do not run the destructive restore script merely to deploy M4.2. Trusted HTTPS verification remains deferred until the user acquires hosting/domain.

## Notes and limitations

- The comparison selector intentionally rejects more than three selected films instead of guessing which to compare.
- Genre counts run database reads against local catalogue data. For very large catalogues, a cached/faceted-search approach can be considered in a later performance milestone.
- Search over synopsis/tagline uses case-insensitive matching. Relevance ranking and PostgreSQL full-text indexing are future enhancements; M4.2 does not claim them.
- Related-film suggestions are a transparent rules-based match, not machine learning or an external recommendation score.
- Local TypeScript compilation, Prisma-backed unit/browser tests and full Next.js build must be verified on Windows. This patch was checked with source syntax parsing, focused non-database JS checks, and the 27 operations tests.
