# FRAMEWISE M5.5 — Cross-Media Discovery & Personalization

**Version:** `0.5.5`  
**Baseline required:** fully accepted FRAMEWISE `0.5.4` (12 migrations)  
**Scope:** additive source-code overlay; **no schema change, no migration, no new npm dependency**.

## Summary

- Public `/discover/stories`: bounded text search across local film and book catalogues, with a media-type filter, independent results and explicit links to each complete catalogue.
- Private `/discover/for-you`: genre-based, explainable cross-media recommendations. Book shelf/rating signals suggest films; film watchlist/rating signals suggest books.
- The page requires authentication, declares `noindex` and is dynamically rendered. It does not read other members' private signals.
- Items already rated or saved by the current user are excluded **in the database query** for both media types, without relying on only the latest 500 signal records.
- Existing recommendation settings are respected: `RECENT` disables interest-based ranking across the new page and skips fetching personal genre signals; excluded book genres still filter book recommendations. The existing `/books/for-you` behavior is preserved.
- Genre matching is literal, normalized (case, surrounding and repeated whitespace), **not** inferred adaptation relationships or unverified links between works.
- Adds tests for public search, authentication, private suggestions, preference opt-out, exclusions and WCAG A/AA (desktop/mobile).
- Adds `/discover/stories` to staging smoke and performance probes.

## Install (Windows PowerShell)

Stop FRAMEWISE's dev server before Prisma Client generation to avoid Windows Prisma DLL locks.

```powershell
cd C:\projects\framewise
Expand-Archive `
  "$HOME\Downloads\framewise-m55-v0.5.5-cross-media-discovery.zip" `
  -DestinationPath "C:\projects\framewise" -Force

npm install --package-lock-only
npm run db:generate
npm run typecheck
npm run lint
npm test
npm run ops:test
```

Expected: 118 unit tests. The operations suite contains **36 tests**: normally 35 pass plus one Windows symlink permission skip.

## Database check (read-only)

```powershell
npx prisma migrate status
```

Confirm the datasource is `framewise` at `127.0.0.1:55432` and the database has **12 applied migrations, none pending**. M5.5 does **not** add a migration. Do not run `prisma migrate reset` and do not use `db push` on development/staging.

## Browser acceptance

The test preparation script must point to the **separate isolated `framewise_test`** database.

```powershell
.\scripts\prepare-e2e.ps1
npx playwright test e2e/cross-media-discovery.spec.ts
npx playwright test e2e/reading-goals-controls.spec.ts e2e/reader-personalization.spec.ts
npm run test:e2e
npm run build
npm audit
node scripts/ops/verify-migrations.mjs
```

Targets:

| Check | Expectation |
|---|---|
| M5.5 E2E | 3/3 |
| Full Playwright | **54/54** |
| Unit tests | **118/118** |
| Operations tests | **35 passed, 1 skipped** (host-permission dependent) |
| TypeScript, lint, production build | Pass |
| Dependency audit | No vulnerabilities |
| Migration preflight | Pass; 12 unchanged migrations |

The new E2E tests use random fixtures and `TEST_DATABASE_URL`. They do not intentionally modify your development or staging data.

## Promote to protected local staging, only after all tests pass

```powershell
node scripts/ops/verify-migrations.mjs
.\scripts\ops\deploy-staging.ps1

docker compose -f compose.staging.yml --env-file .env.staging ps
node scripts/ops/smoke.mjs http://127.0.0.1:3203 --expect-production
npm run ops:performance -- http://127.0.0.1:3203
```

Deployment must create and verify its SHA-256 staging backup **before** starting/replacing the application. Expect no pending migrations and both containers healthy. The performance probe now checks 10 public routes, including `/discover/stories`.

Manually verify on local staging:

- `http://127.0.0.1:3203/discover/stories` works without signing in; both book/movie filters work.
- `http://127.0.0.1:3203/discover/for-you` redirects logged-out visitors to login.
- An authenticated reader gets explanations and no already-saved/rated titles; switch to RECENT mode in `/me/reading/preferences` to verify the opt-out.
- Sign-in, cookies and HTTPS must still be checked on a real trusted production hostname before any public promotion.

## Known scope boundaries

No book-to-film adaptation mapping, cross-media editorial aggregation, external provider ingestion, new data model, public user taste exposure or realtime learning. Limited recent catalogue pools may yield zero matches; recency fallback is disclosed. Pre-production validation is not equivalent to a public launch.
