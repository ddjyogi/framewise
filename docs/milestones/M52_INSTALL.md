# FRAMEWISE M5.2 — Book discovery and community

**Base:** fully accepted v0.5.1. **Target:** v0.5.2. **Migration:** one additive migration (`20261112050000_m52_book_community`), bringing total migrations to 11. No npm dependency changes. Do not reset the development, test or staging databases.

## Scope

- `/books/community`: searchable, paginated public reader-review discovery (book title, author or member handle). Shows only `VISIBLE` reviews; spoiler content is initially collapsed.
- `/books/[slug]`: reader profile links, contextual helpful votes and private review reports.
- `/members/[handle]`: public book reviews in a separate section from film reviews. Private bookshelf entries and moderation-hidden reviews are not exposed.
- `/admin/books`: private book-report inbox with moderator resolve/dismiss decisions and notes, separately from the audited hide/restore action.
- Unique `(reviewId, userId)` helpful votes and `(reviewId, reporterId)` reports are enforced by PostgreSQL; sign-in, author/self-vote exclusion, visibility checks, and existing rate limits apply.
- Sitemap advertises the public community page only when the existing trusted-HTTPS indexing gate permits public URLs. Staging smoke and local HTTP timing checks now cover `/books` and `/books/community`.

## Installation

**Before generating Prisma Client:** stop the FRAMEWISE Next.js development server in its terminal (`Ctrl+C`) so Windows releases `query_engine-windows.dll.node`. Do not stop unrelated Node services. Keep Docker Desktop running and retain the existing files `.env`, `.env.staging`, backups and `prisma/migrations/*`.

```powershell
cd C:\projects\framewise
Expand-Archive "$HOME\Downloads\framewise-m52-v0.5.2-book-discovery-community.zip" -DestinationPath "C:\projects\framewise" -Force
npm install --package-lock-only
npm run db:generate
npm run typecheck
npm run lint
npm test
npm run ops:test
```

Expected **100 unit tests**, **35 operations tests** (Windows may skip the one symlink-permission test), and clean TypeScript and ESLint checks. Do not continue after a failed `db:generate` or typecheck. This release's ZIP does not include `package-lock.json`; `npm install --package-lock-only` updates it to version 0.5.2.

## Development migration: safety gate

```powershell
npx prisma migrate status
```

Confirm the output explicitly says `PostgreSQL database "framewise"` at `127.0.0.1:55432`, **not** `framewise_stage`, `framewise_test` or an external database. Expect 11 local migrations and one pending migration named `20261112050000_m52_book_community`. Review its `migration.sql`, which creates two new feedback tables and one index on book review visibility and update time, without changing existing records.

```powershell
npx prisma migrate deploy
npx prisma migrate status
```

Expect 11 migrations with none pending. **Never use `prisma migrate reset` or a destructive `db push`.**

## Test in isolated framewise_test

Do not start the FRAMEWISE development server before `prepare-e2e.ps1` has completed; it can lock the Prisma engine on Windows. This script synchronizes **only** the separate `framewise_test` DB.

```powershell
.\scripts\prepare-e2e.ps1
npx playwright test e2e/book-community.spec.ts
npx playwright test e2e/book-reviews.spec.ts
npm run test:e2e
npm run build
npm audit
```

Expected **3/3 new book-community tests**, existing **2/2 book-review tests**, full **45/45 Playwright tests**, successful Next.js build, and zero npm audit vulnerabilities. The new browser tests exercise spoiler privacy, hidden-review filtering, public member profiles, isolated feedback, report resolution, and 8 automated desktop/mobile axe-core scans.

If a test fails, preserve the Playwright trace and report from `test-results`, and do **not** promote this patch to staging. If Prisma generation reports `EPERM`, close only the identified FRAMEWISE Next.js process, retry `npm run db:generate`, then run `prepare-e2e.ps1` again. Do not delete the DLL while a process holds it.

## Staging deployment: after all application acceptance tests pass

```powershell
node scripts/ops/verify-migrations.mjs
.\scripts\ops\deploy-staging.ps1
docker compose -f compose.staging.yml --env-file .env.staging ps
node scripts/ops/smoke.mjs http://127.0.0.1:3203 --expect-production
npm run ops:performance -- http://127.0.0.1:3203
```

Deployment must verify a fresh staging backup with SHA-256 **before** applying `20261112050000_m52_book_community`. Confirm that both containers are healthy, no migrations remain pending, and that `/books` and `/books/community` return HTTP 200. Copy the staging backup to protected, encrypted off-host storage according to your operational policy.

## Manual checks

1. Open `http://127.0.0.1:3203/books/community`; search by a real book title, author or visible member handle, and follow review/book/profile links. Empty results should not reveal hidden reviews.
2. As a signed-in member viewing someone else's **visible** book review, mark it helpful, remove your vote, and submit a report. Confirm the report is not displayed to readers.
3. Sign in as a moderator, open `/admin/books` and resolve/dismiss the report with a note. Confirm that report triage does not silently hide or restore a review.
4. Confirm an author cannot vote for or report their own review, private bookshelf state stays private, and a hidden review remains hidden after editing.
5. Check keyboard navigation, labels and spoiler controls manually; axe-core only automates some accessibility criteria.

## Deferred work / launch gates

This release does not share personal reading shelves, import external book ratings, publish book-specific editorial articles, merge authors as entity records, or establish full WCAG certification. Public HTTPS auth/cookies, backup restoration, Open Library cover rights, TMDB approval and production-domain verification remain separate launch gates. The v0.5.1 staging build remains the accepted fallback until this milestone's staging smoke succeeds.
