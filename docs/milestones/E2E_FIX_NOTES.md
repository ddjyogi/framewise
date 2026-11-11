# FRAMEWISE v0.1.4 — E2E synchronization patch

Project root: `C:\projects\framewise` (NOT `C:\projects\framewise\framewise-m1`).

This is a targeted overlay for v0.1.3. No schema changes, migrations, Docker changes, secrets, or production database writes.

## What it changes

- `e2e/member-journey.spec.ts` waits for the sign-out Server Action to redirect to the home page and for its session cookie to disappear before testing `/me` access. If the session remains valid, the test will still fail and identify a real auth defect.
- In the moderation test, rating/review form submission is verified using visible success messages before Prisma queries read the database. The review's creation and hidden-state preservation are asserted using auto-retrying database checks, not immediate reads.
- `next.config.ts` permits the loopback development origin `127.0.0.1` when `FRAMEWISE_E2E=1`; the normal dev server remains unchanged. This resolves the Next.js warning about an extra development origin.

## Installation and validation (Windows PowerShell)

Stop any server on port 3103, if running. Do NOT delete or reset any database.

```powershell
cd C:\projects\framewise
Expand-Archive "$HOME\Downloads\framewise-v0.1.4-e2e-fix.zip" -DestinationPath . -Force
npm run typecheck
npm run lint
npm test
npm run test:e2e
```

The existing v0.1.3 test setup already created a separate `framewise_test` database, so there is no need to re-run `prepare-e2e.ps1` or install Chromium again. If Playwright's test database is missing, run `./scripts/prepare-e2e.ps1` before `npm run test:e2e`.

## Expected output

```
Running 2 tests using 1 worker
  ✓ member reviews, rates, watchlists and returns with saved data
  ✓ moderation hides a review and its rating; editing cannot restore it
2 passed
```

This is the expected result; it has **not** been confirmed in the packaging environment. If a browser test still fails, provide its full failure text and `test-results/.../error-context.md` or trace. In particular, an absent session-cookie deletion after logout is an application issue, not something to suppress in the test.

Dependency audit warnings remain a separate production-release blocker; do not use `npm audit fix --force` without reviewing the major version upgrades.
