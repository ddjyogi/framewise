# FRAMEWISE M4.6 — Launch Compliance & Accessibility

**Version:** 0.4.6  
**Baseline:** Validated Windows v0.4.5 + successful isolated staging promotion  
**Scope:** TMDB attribution improvements, accessible authentication errors, targeted accessibility browser regression checks  
**Schema changes:** None. No Prisma migration or data reset.  
**Dependencies:** No new runtime or npm dependencies.

## What changes

1. `/about` shows the TMDB logo, the exact non-endorsement notice, direct links to TMDB, the logo's file provenance and its Wikimedia Commons CC BY-SA 4.0 credit. The SVG is referenced **unmodified** at `https://upload.wikimedia.org/wikipedia/commons/8/89/Tmdb.new.logo.svg` (Wikimedia credits the original TMDB source and Travis Bell). The external logo requires access to Wikimedia's image host; this release does not bundle the SVG.
2. Authentication errors on `/login` and `/signup` have `role="alert"` and are associated with inputs using `aria-describedby`, without altering sign-in throttling, error messages, or backend authentication logic.
3. Three Playwright tests cover TMDB About-page attribution, form error announcements/associations, and accessible control names on key public routes.
4. Focused CSS keeps logo visually subordinate to the FRAMEWISE brand and makes attribution readable.

## Install (PowerShell)

```powershell
cd C:\projects\framewise
Expand-Archive "$HOME\Downloads\framewise-m46-v0.4.6-compliance-accessibility.zip" -DestinationPath "C:\projects\framewise" -Force
npm install --package-lock-only
npm run db:generate
```

Do not reset/migrate any database. Before extracting, preserve any local changes to the five overwritten source files.

## Application acceptance

```powershell
cd C:\projects\framewise
npm run typecheck
npm run lint
npm test
npm run ops:test
.\scripts\prepare-e2e.ps1
npx playwright test e2e/compliance-accessibility.spec.ts
npm run test:e2e
npm run build
npm audit
```

Expected (subject to Windows acceptance): **87/87 unit tests, 28/28 operations tests, 3/3 focused tests, 32/32 total browser tests**, successful typecheck, lint and build, zero npm vulnerabilities.

**Manual check:** Open `http://localhost:3003/about` (or the Playwright environment). Confirm the TMDB logo actually loads from Wikimedia on your network. Confirm the logo is smaller than FRAMEWISE branding, and that the precise disclaimer is clearly legible. A broken external image is a release issue even if markup passes the browser test. If it fails, obtain an approved SVG directly from TMDB's official asset page and embed it as a local asset without altering its colours, proportions or contents; then update the `src` URL accordingly and rerun acceptance.

## Promote to isolated staging **only after acceptance**

```powershell
node scripts/ops/verify-migrations.mjs
.\scripts\ops\deploy-staging.ps1
docker compose -f compose.staging.yml --env-file .env.staging ps
node scripts/ops/smoke.mjs http://127.0.0.1:3203 --expect-production
npm run ops:performance -- http://127.0.0.1:3203
```

Expected: preflight pass, backup creation, **eight recorded migrations with none pending**, two healthy containers and smoke pass. Preserve staging volume and development DB.

## Outstanding public-launch gates

- **TMDB branding and license:** Confirm that the archived 2020 logo remains in TMDB's current approved set; check the active TMDB API agreement and commercial license requirements. This patch is **not** legal clearance.
- **Trusted HTTPS login/cookies:** Verify on a genuine owned public domain and host when available. Do not disable secure-cookie protections to force loopback login.
- **Comprehensive accessibility:** Three Playwright tests are smoke/regression checks, not an axe-core audit, WCAG 2.2 conformance assessment, screen-reader test, or mobile-device certification. Complete contrast, text zoom/reflow, keyboard paths, labels, validation, target sizes, and VoiceOver/NVDA testing before production.
- **Browser performance:** The local HTTP performance snapshot is not Lighthouse or Web Vitals. Collect browser-measured LCP, INP and CLS before public launch.

## Local verification performed when preparing patch

- Reconstructed baseline from released patch ZIPs, then changed only the listed files.
- 105 TypeScript/TSX source/test files parsed with no syntax diagnostics; global stylesheet parsed without CSS errors.
- 27 available operations tests passed. The 28th migration-history test could not be independently run: the original initial M1 migration file is missing in the reconstructed archive but exists in the accepted Windows tree. The patch does not touch migrations.
- Full TypeScript checking, Next.js build and database-backed Playwright tests require Windows acceptance.
