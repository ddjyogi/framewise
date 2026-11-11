# FRAMEWISE M4.4 — Launch Quality (v0.4.4)

## Baseline and data safety

Patch is relative to the validated FRAMEWISE v0.4.3a source in `C:\projects\framewise`. **No schema modifications, database migration, new npm package, DB reset, TLS enablement or public exposure.** Existing Docker staging is preserved. Before replacing CSS or layout files, back up local customizations. As always, maintain a database backup before deployment.

## Improvements

- **Keyboard:** visible “Skip to main content” first in tab order; focus outlines on interactive components.
- **Accessible visual behavior:** reduced-motion stylesheet, improved 320px responsive behavior and minimum nav-link tap sizing on small screens. These are improvements, not a claim of full WCAG 2.2 AA conformance.
- **Private page indexing:** noindex metadata on `/admin`, `/studio`, `/me`, `/watchlist`, `/login`, `/signup` and all nested routes.
- **Safe SEO:** dynamic `/robots.txt`, `/sitemap.xml`; default `Disallow: /` and an empty sitemap until *both* a real HTTPS hostname and explicit `FRAMEWISE_INDEXING_ENABLED=true`. Local/staging Docker Compose explicitly disables indexing. The sitemap includes approved public catalogue, author profiles with published work and published-and-due editorial articles, excluding drafts, archives and scheduled items.
- **Rich movie metadata:** title, synopsis excerpt, safe poster and conditional canonical URL; article canonical URLs now use the same opt-in rule.
- **Performance snapshot:** an HTTP-only local diagnostic captures header-response timings, full HTML sizes and statuses for seven major routes. It does **not** measure Core Web Vitals (LCP/INP/CLS), real-browser Lighthouse scores or user experience.
- Updated source tests for SEO and keyboard/viewport/metadata behavior.

## Installation

Use PowerShell, not WSL:

```powershell
cd C:\projects\framewise
Expand-Archive "$HOME\Downloads\framewise-m44-v0.4.4-patch.zip" -DestinationPath "C:\projects\framewise" -Force
npm install --package-lock-only
npm run db:generate
```

Do not run `prisma migrate dev` because there is no schema change. Keep Prisma 6.19.3 and Next.js 15.5.28 pinned at the existing tested versions.

## Local acceptance

```powershell
npm run typecheck
npm run lint
npm test
npm run ops:test
.\scripts\prepare-e2e.ps1
npx playwright test e2e/launch-quality.spec.ts
npm run test:e2e
npm run build
npm audit
```

Expected **85 unit tests**, **27 E2E tests**, **28 operations tests**, clean TypeScript/lint/build and 0 npm audit vulnerabilities. Full browser/Next checks must run on your Windows machine; they were not run in this packaging environment.

If the new 320px horizontal-overflow test fails, provide the Playwright error/trace and route. Do not remove the accessibility assertion to force a pass.

## Preview verification

Run the site as usual at http://localhost:3003 or isolated E2E at http://127.0.0.1:3103. With *no verified public domain*, check:
- Keyboard `Tab` first reveals “Skip to main content”; `Enter` jumps to `<main>`.
- `/robots.txt` disallows all crawlers, and `/sitemap.xml` contains no public URL entries.
- `/login`, `/signup`, `/me` pages include `noindex` metadata.
- At mobile width 320px, page-level horizontal scrolling is not required on homepage, catalogue, genres and editorial list. The film-comparison table can scroll **within its own scroller**.

## Staging promotion (only after all tests pass)

```powershell
node scripts/ops/verify-migrations.mjs
.\scripts\ops\deploy-staging.ps1
docker compose -f compose.staging.yml --env-file .env.staging ps
node scripts/ops/smoke.mjs http://127.0.0.1:3203 --expect-production
npm run ops:performance -- http://127.0.0.1:3203
```

Expected eight existing migrations, no pending migrations and two healthy containers. `ops:performance` prints diagnostics; no invented timing target or LCP/INP/CLS claim. Protect the generated staging backup and store a copy encrypted off-host.

## Later, when you own a real domain and deploy externally

Set `FRAMEWISE_PUBLIC_SITE_URL=https://your-owned-domain.tld` and, **only after verifying ownership, content, privacy and HTTPS**, set `FRAMEWISE_INDEXING_ENABLED=true` in production environment. Keep it `false` in staging. Rebuild/redeploy after changing deployment configuration and check output `/robots.txt`, `/sitemap.xml`, per-page metadata and search engine verification. Before the actual public launch, run automated axe/Lighthouse plus **manual** keyboard/screen-reader, color contrast, mobile real-device, and real-user Core Web Vitals audits. Robots rules and noindex metadata do not replace authorization of private data.

## Scope and limitations

No domain was purchased, no public production deployment, no claims of full accessibility compliance, no performance budget based on this environment. The migration history in our reconstructed offline workspace lacks the original M1 migration file; your Windows repository is authoritative and previously passed migration preflight. The patch contains **no migration files**.
