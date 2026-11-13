# FRAMEWISE M5.4 — Reading Goals & Recommendation Controls

Release: **v0.5.4**. Required baseline: **v0.5.3 accepted on local staging**, including the v0.5.2a Playwright correction. This is an incremental overlay, **not a full repository**.

## Features

- **Private annual reading goal**, set for the current **UTC calendar year** on `/me/reading`; blank input removes only that year's goal. Target: 1–500 books.
- **Private completion events**: `BookReadingCompletion` records the first observed transition of a book to `READ` in each UTC year. A book is counted **at most once per year**, even if the reader later changes their shelf state or removes that shelf entry. Other years' history is retained.
- **Honest historical boundary**: existing `READ` shelf entries from M5.3 have no trustworthy completion date. M5.4 does **not** backfill dates or count them retroactively. A subsequent observed transition from another state to `READ` will record a completion.
- **Recommendation settings**, persisted per reader on `/me/reading/preferences`: personalized (M5.3 behavior) or recent additions with genre-interest ranking disabled; up to 12 excluded genres (case-insensitive, at most 40 characters each).
- **Both modes** keep excluding already-saved or rated books. Genre exclusions apply to all suggested books, not only the personalized mode. The eligible search pool remains the most recent 120 catalogue candidates.
- All private pages remain authenticated, dynamic, `noindex` and not exposed through `/members/[handle]`.
- Eight new unit tests and three new Playwright tests, including desktop/mobile axe accessibility checks.

## Package contents

13 changed/added source, test, schema and package files (including the additive migration), plus the installation guide and technical audit. No new npm dependencies. `package.json` version changes to 0.5.4; refresh the lockfile.

## 1. Install overlay and run static/unit checks

First stop the FRAMEWISE Next.js dev server, if running, to avoid a Windows Prisma query-engine DLL lock. Leave unrelated Node.js processes alone.

```powershell
cd C:\projects\framewise
Expand-Archive "$HOME\Downloads\framewise-m54-v0.5.4-reading-goals-controls.zip" -DestinationPath "C:\projects\framewise" -Force
npm install --package-lock-only
npm run db:generate
npm run typecheck
npm run lint
npm test
npm run ops:test
```

**Targets, not confirmed Windows results:** 113/113 unit; 34 operations pass with one Windows symlink-permission skip; TypeScript and ESLint pass.

## 2. Verify DEV target and apply only the additive migration

Check the target *before* running `migrate deploy`. Must be `framewise` at `127.0.0.1:55432`, not `framewise_test` or `framewise_stage`.

```powershell
npx prisma migrate status
```

Expected: 12 migration files; `20261112190000_m54_reading_goals_controls` pending. **Only after verifying the target**:

```powershell
npx prisma migrate deploy
npx prisma migrate status
```

Expected: **12 migrations applied**, none pending. Migration creates three tables and one enum without deleting or modifying existing movie/book rows. Do not reset or use `prisma migrate dev` in this established environment.

## 3. Isolated test database and browser acceptance

```powershell
.\scripts\prepare-e2e.ps1
npx playwright test e2e/reading-goals-controls.spec.ts
npx playwright test e2e/reader-personalization.spec.ts e2e/book-reviews.spec.ts
npm run test:e2e
npm run build
npm audit
node scripts/ops/verify-migrations.mjs
```

**Targets:** new M5.4 browser tests 3/3; combined full suite **51/51**; production build passes; 0 audit vulnerabilities. The M5.4 browser tests include annual goal creation/removal, no historical backfill, deduplication of completion events, persisted per-user recommendation mode/exclusions, signed-out access denial and axe-core checks at desktop/mobile widths.

If a test fails, inspect the full Playwright error and trace rather than resetting any database or weakening an assertion.

## 4. Staging promotion — ONLY after application acceptance

```powershell
node scripts/ops/verify-migrations.mjs
.\scripts\ops\deploy-staging.ps1

docker compose -f compose.staging.yml --env-file .env.staging ps
node scripts/ops/smoke.mjs http://127.0.0.1:3203 --expect-production
npm run ops:performance -- http://127.0.0.1:3203
```

The guarded staging flow must create and SHA-256 verify an isolated staging backup **before** applying the twelfth migration, with both containers healthy and a passing production-mode smoke check. Do not point local Prisma commands at staging manually. Copy the resulting verified backup to encrypted off-host storage by the established operational process.

## 5. Manual spot checks

1. Sign in, visit `/me/reading`, set an annual goal; mark an uncompleted book `READ`. Verify progress increments once. Change to `READING` and back to `READ`; it must not increment again for the current UTC year. Removing your goal must not erase completion records.
2. Visit `/me/reading/preferences`, switch between `Personalized` and `Recent additions`, and exclude a genre. Check the saved selection survives reload and excluded genres don't appear in `/books/for-you`.
3. Confirm pre-existing `READ` states did not get guessed dates. Confirm a signed-out browser is sent to login for `/me/reading`, `/me/reading/preferences` and `/books/for-you`.
4. Check other members' public pages never display annual goals, completion events, preferences or private shelf information.

## Limitations and non-goals

- A reading completion is an **observed status transition**, not a historical verified reading-date log. This release does not infer past dates, import external reading data or support repeated completions of the same book in one year.
- Goals are attached to UTC calendar years; only the current year is editable through this UI.
- Changing recommendation mode does not disable existing film or book review functions, and does not remove books already saved or rated from exclusion rules.
- Public HTTPS/TLS-cookie verification, licensing review, manual WCAG, off-host backup and launch approval are separate from local staging acceptance.
