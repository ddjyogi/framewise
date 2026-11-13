# FRAMEWISE M5.2a — Playwright selector precision correction

This narrow patch repairs two strict-mode locator collisions discovered in the user's Windows M5.2 acceptance run (43/45 Playwright passing). It **does not change application code, migration files, seed data or dependencies**.

## Included files

- `e2e/book-community.spec.ts` — require exact accessible-name matches for title links in the community feed and member profile, avoiding a false match against `Sign in to mark helpful for <title>`.
- `e2e/book-reviews.spec.ts` — locate the book-review textbox by role instead of a broad label regex, avoiding collision with the new group named `Book review feedback`. All four review textarea interactions use the unambiguous locator. The M5.0a rating sequencing and M5.0b bookshelf sign-in fixes are preserved.

## Install from downloaded ZIP

```powershell
cd C:\projects\framewise
Expand-Archive "$HOME\Downloads\framewise-m52-v0.5.2a-playwright-selector-fix.zip" -DestinationPath "C:\projects\framewise" -Force
```

The accepted v0.5.2 source must already be installed. **No migration, Docker redeploy or database reset is needed**, because these changes affect only test source files. Staging is already running the M5.2 application, with all 11 migrations and production-mode smoke checks passing.

## Verify

```powershell
npx playwright test e2e/book-community.spec.ts e2e/book-reviews.spec.ts --repeat-each=2
npm run test:e2e
npm run typecheck
npm run lint
```

Targets: **10/10** focused repetitions (3+2 tests, twice), **45/45** full E2E, typecheck/lint green. If an unexpected test failure remains, share the full Playwright error and trace before modifying application logic.

## Validation performed here

- Source selectors compared with the M5.2 application and M5.0b test patches.
- TypeScript parsing and ZIP integrity verified.
- Windows Playwright execution and full semantic build were **not** performed in this sandbox.
