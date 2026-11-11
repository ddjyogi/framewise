# FRAMEWISE M4.7 — Automated Accessibility Audit (v0.4.7)

**Apply only after v0.4.6 + M4.6a has passed acceptance** (your last Windows log confirms this).

## Purpose and scope

- Adds repeatable axe-core Playwright WCAG A/AA scans of public film, editorial, comparison, about and authentication pages at desktop and mobile widths.
- Fixes accessible-name/visible-label inconsistency on the catalogue search input and compare checkboxes, preserving existing `Compare <title>` test locators.
- Provides explicit text labels for moderator action and reason inputs.
- Does not alter Prisma, historical migrations, existing records, auth, roles, domain configuration, or deployment topology.
- **Adds one development-only dependency:** `@axe-core/playwright@4.14.0` (MPL-2.0). `npm install` is required to install it and update `package-lock.json` before Docker builds. `npm install --package-lock-only` alone will not install the new module.

## Install (PowerShell)

```powershell
cd C:\projects\framewise
Expand-Archive "$HOME\Downloads\framewise-m47-v0.4.7-accessibility-audit.zip" -DestinationPath "C:\projects\framewise" -Force
npm install
npm run db:generate
npm run typecheck
npm run lint
npm test
npm run ops:test
```

**Expected existing tests:** 87 unit; 28 operations; zero TypeScript or ESLint errors. No database migration or reset.

## Test the new audit first

```powershell
.\scripts\prepare-e2e.ps1
npx playwright test e2e/accessibility-audit.spec.ts
```

Five new tests run. Four of them use axe-core against 17 public/authentication page-and-viewport combinations. The fifth checks matching visible and accessible names in the catalogue. Every failing axe rule and affected element is included in the assertion message, and each audit group attaches `axe-wcag-audit.json` to the Playwright test result.

**Important:** These are new automated audits, not tests already proven in the Windows environment. They may reveal genuine accessibility defects. Do NOT suppress, blanket-disable, or bypass rules merely to make acceptance green. If the audit fails, share the test output and attached JSON so we can fix the actual issue. No WCAG conformance claim is made on passing automated tests alone.

## Full acceptance only after the new scans are clean

```powershell
npm run test:e2e
npm run build
npm audit
node scripts/ops/verify-migrations.mjs
```

Full suite target: **37/37 Playwright tests** (32 previously accepted + 5 new), 87/87 unit, 28/28 operations, production build, and security audit. Existing staging migration count: eight.

## Staging promotion after acceptance

```powershell
.\scripts\ops\deploy-staging.ps1
docker compose -f compose.staging.yml --env-file .env.staging ps
node scripts/ops/smoke.mjs http://127.0.0.1:3203 --expect-production
npm run ops:performance -- http://127.0.0.1:3203
```

Keep the staging backup and its SHA-256 file, copy securely off-host as appropriate. Preserve the existing staging database.

## Out of scope / not an accessibility certificate

Automated axe scans cannot validate every WCAG 2.2 criterion, screen-reader behavior, cognitive usability, logical focus order, zoom/reflow at all combinations, real-user performance, or all member/admin workflows. Continue manual keyboard and screen-reader testing; resolve all recorded issues before public launch. Approved/current TMDB branding, commercial API eligibility, domain, HTTPS authentication, and production launch sign-off remain separate gates.
