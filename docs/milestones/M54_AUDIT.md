# FRAMEWISE M5.4 Technical Audit — v0.5.4

## Baseline and implementation boundaries

Base reconstructed from milestone overlays through v0.5.3, including M5.2a Playwright corrections. The release is a **minimal overlay**, not a full source tree. It changes no existing movie, review-moderation, session-authentication or editor workflow.

- `prisma/schema.prisma`: one enum, `AnnualReadingGoal`, `BookReadingCompletion` and `BookRecommendationSetting` with user-scoped relations and cascading cleanup.
- `prisma/migrations/20261112190000_m54_reading_goals_controls/migration.sql`: additive tables, foreign keys, uniqueness, year and goal limits. No DROP, DELETE, TRUNCATE or historical data backfill.
- `src/app/books/actions.ts`: on the first observed transition to READ, inserts an idempotent completion event in the same transaction as the shelf upsert. Repeated clicks or later shelf changes cannot create multiple rows for the same book and year; timestamp and year derive from the same UTC instant.
- `src/app/me/reading/actions.ts`: authenticated, rate-limited server actions for current-year goal changes and per-user recommendation controls. Inputs are validated before Prisma writes; both redirect to bounded status notices.
- `src/app/me/reading/page.tsx`: current-year goal progress and accurate historical-data disclaimer; reuses private reading dashboard.
- `src/app/me/reading/preferences/page.tsx`: authenticated, noindex preference UI, with explicitly labelled controls and error/status feedback.
- `src/app/books/for-you/page.tsx`: reads only viewer's preference row; recent mode does not load or score genre signals, both modes honor exclusions and exclude saved/rated books; preserves bounded candidate pool.
- `src/lib/reading-goal-controls.ts`: pure parser, input validation, progress and filter helpers (no raw SQL).
- `src/app/me/page.tsx` and `src/app/bookshelf/page.tsx`: private navigation links.
- `e2e/reading-goals-controls.spec.ts`: 3 new browser tests, including no historical backfill, 1 completion/book/year, settings persistence, access control and axe scans.
- `src/lib/reading-goal-controls.test.ts`: 8 pure unit tests.

## Security and data integrity

- Goal, completion and preference records are private to their owning `userId`. Public member pages are unchanged and never query these tables.
- All mutations use server-authenticated user IDs; form data cannot choose another user ID, target year or arbitrary mode.
- Goals: nullable by absence of row, 1–500 target; migration includes DB CHECKs. No retroactive dates invented for old shelf entries.
- Completion uniqueness: `@@id([userId, bookId, year])`; guarded by `createMany(... skipDuplicates: true)` within an interactive transaction.
- Excluded genres: up to 12 distinct labels, max 40 characters each, 600 UTF-16 code-unit input cap, case-insensitive matching. Suggestions are not public.
- No changes to password/session logic, spoiler controls, review status, private shelf exposure, existing film data or licensed cover URL behavior.

## Verification performed in assistant environment

- Confirmed TypeScript parser acceptance for all changed/new `.ts` and `.tsx` sources.
- Executed 13 direct runtime assertions against the compiled pure validation/filter helper.
- Verified new table names match between Prisma schema and migration SQL; checked SQL is additive and private routes include auth redirects and non-index metadata.
- ZIP integrity and package paths should be checked before handoff.

**Not performed here:** Prisma code generation/semantic schema validation, full TypeScript check, Vitest, Playwright on a live database, build, npm audit and staging deployment. Only the user's Windows checks establish those results.

## Acceptance targets (not yet confirmed)

- `npm test`: **113/113** (105 previous + 8 new).
- `npm run ops:test`: **34 passed / 1 Windows symlink skipped**.
- New M5.4 Playwright: **3/3**.
- Full browser suite: **51/51** (48 previous + 3 new).
- 12 migrations total, healthy staging containers, verified backup and smoke checks.

The latest fully accepted staging version before these checks is **v0.5.3**.
