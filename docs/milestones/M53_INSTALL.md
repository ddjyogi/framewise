# FRAMEWISE M5.3 — Reader Profiles & Personalization

Release: **v0.5.3**. Base: accepted **v0.5.2** (including v0.5.2a test selector corrections).

## Scope

- `/me/reading`: private reading insights (exact current shelf-state counts, rating count and average, personal review count, inferred genre interests). Counts represent the **current shelf**, not completion history; genres are sampled from at most 500 recent shelf and 500 recent rating signals.
- `/books/for-you`: authenticated explainable book suggestions drawn from up to 120 recently added books. Books already saved **or** rated are excluded in the database query. Matching genres are prioritized; an explicitly labeled recent-additions fallback is used when none match. No external tracking/personalization service.
- `/members/[handle]`: top genres derived **only** from up to 20 recent `VISIBLE` book reviews. Hidden reviews, shelf states, ratings and reading insights are not selected or exposed in the public profile.
- Links from the book catalogue, bookshelf and My Activity page to insights and recommendations.
- Five new pure unit tests and three Playwright tests, including signed-out access, saved/rated exclusions, moderation privacy, and desktop/mobile axe-core WCAG A/AA scans.

**No migrations. No Prisma schema changes. No new dependencies.** All 11 migrations from v0.5.2 remain intact. The version change requires updating the lockfile before a Docker build.

## Install to the existing Windows development checkout

Do not use this as a full-project ZIP; it overlays existing files. Stop any FRAMEWISE dev server before Prisma generation if Windows is holding the query-engine DLL.

```powershell
cd C:\projects\framewise
Expand-Archive "$HOME\Downloads\framewise-m53-v0.5.3-reader-personalization.zip" -DestinationPath "C:\projects\framewise" -Force
npm install --package-lock-only
npm run db:generate
npm run typecheck
npm run lint
npm test
npm run ops:test
```

### Development database check

```powershell
npx prisma migrate status
```

Confirm datasource `framewise` at `127.0.0.1:55432` and **11 applied migrations, no pending migrations**. **Do not run a reset or migrate deploy** for M5.3: there is no new migration.

### Isolated Playwright database and browser acceptance

```powershell
.\scripts\prepare-e2e.ps1
npx playwright test e2e/reader-personalization.spec.ts
npx playwright test e2e/book-community.spec.ts e2e/book-reviews.spec.ts
npm run test:e2e
npm run build
npm audit
node scripts/ops/verify-migrations.mjs
```

Targets: **105/105 unit tests**, **34 operations pass, 1 Windows-only symlink skip**, **3/3 focused M5.3 tests**, **48/48 full browser tests**, typecheck/lint/build clean and 0 audit vulnerabilities. These are **targets**, not yet verified on Windows.

If a browser test fails, capture the complete Playwright error and trace path. Do not weaken assertions or change database schemas to accommodate test failures.

### Promote to local staging ONLY after application acceptance

```powershell
.\scripts\ops\deploy-staging.ps1
docker compose -f compose.staging.yml --env-file .env.staging ps
node scripts/ops/smoke.mjs http://127.0.0.1:3203 --expect-production
npm run ops:performance -- http://127.0.0.1:3203
```

Expect the guarded backup + SHA-256 verification, healthy app and database containers, and **no pending migrations**. New signed-in pages require separate manual spot checks and are deliberately excluded from anonymous HTTP-200 performance samples. Current staging remains accepted **v0.5.2** until these checks pass.

### Manual privacy and product spot checks

1. Sign in and visit `/me/reading` and `/books/for-you`. Confirm stats change after adding a book to your shelf, that saved/rated books do not reappear in suggestions, and each pick explains the genre match or fallback.
2. Sign out; both private URLs must redirect to login and be marked non-indexable when rendered to an authenticated user.
3. Visit a member profile in a separate signed-out browser. Only genres from their visible book reviews may appear; changing a review to `HIDDEN` must remove its contribution. Their bookshelf and private insights must not appear.
4. At narrow viewport width, confirm reading insights, recommendation cards and public genre summaries are operable by keyboard and do not overflow.

## Non-goals / limitations

- No completion timestamps or annual reading goal timeline (the schema stores current reading state, not a reliable historic `finishedAt`).
- No collaborative filtering, off-site behavioral tracking or recommendations based on private activity of other members.
- The suggestion pool is capped and recent-first, **not** a complete ranking of every book in the catalogue.
- Automated axe checks support accessibility assurance but are not a substitute for manual WCAG testing.
- Public HTTPS, trusted-cookie production checks, rights/licensing and off-host encrypted backups remain separate launch gates.
