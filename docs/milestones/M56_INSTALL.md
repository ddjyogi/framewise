# FRAMEWISE v0.5.6 — M5.6 Cross-Media Experience Refinement

## Baseline and scope
- Apply **only to the accepted v0.5.5 working repository** at `C:\projects\framewise`.
- Minimal overlay: `package.json`, `src/lib/cross-media.ts`, `src/lib/cross-media-refinement.test.ts`, two `/discover` route files, and `e2e/cross-media-refinement.spec.ts`.
- No new dependency. **No Prisma model change, migration, seed, or destructive database operation.** Existing 12 migrations remain unchanged.
- Preserves M5.2a book-review selector corrections and all M5.4/M5.5 preference/goal data.

## Changes
1. `/discover/stories`: bound genre query, recent/title sorting, stable shared pagination across independent book and film lists (12 results per medium/page). A shorter list never repeats after it is exhausted. Explicit exact-case genre label behavior. Filter state retained in next/previous links.
2. `/discover/for-you`: GET-only view filters for book/film focus and genuine genre matches only. The default recent fallback remains unchanged. A matching-only empty state is explicit, including when the saved RECENT mode disables personal matching.
3. Genre explanation links open public cross-media discovery with the matched catalogue genre. These are **genre matches, never claims of adaptations**.
4. Account-scoped personalization, saved/rated exclusions, book genre exclusions, `noindex`, authentication and public/private boundaries stay in place.

## Install and verify (Windows PowerShell)
Close the FRAMEWISE Next.js dev server before Prisma generation to release the Windows query-engine DLL.

```powershell
cd C:\projects\framewise
Expand-Archive "$HOME\Downloads\framewise-m56-v0.5.6-cross-media-refinement.zip" -DestinationPath "C:\projects\framewise" -Force
npm install --package-lock-only
npm run db:generate
npm run typecheck
npm run lint
npm test
npm run ops:test
npx prisma migrate status
```

Confirm that `prisma migrate status` targets **PostgreSQL database `framewise` at `127.0.0.1:55432`**. Expected: **12 migrations, up to date**. M5.6 has no migration: do not run `migrate dev`, reset, or perform a development/staging data drop.

```powershell
.\scripts\prepare-e2e.ps1
npx playwright test e2e/cross-media-refinement.spec.ts
npx playwright test e2e/cross-media-discovery.spec.ts
npx playwright test e2e/reading-goals-controls.spec.ts
npm run test:e2e
npm run build
npm audit
node scripts/ops/verify-migrations.mjs
```

Expected acceptance targets: **126/126 Vitest**, **35 operations pass + 1 Windows symlink skip**, **3/3 new M5.6 browser**, **57/57 complete Playwright**, clean typecheck, lint and production build, npm audit zero vulnerabilities, migration preflight pass.

### Staging — only after full acceptance succeeds

```powershell
.\scripts\ops\deploy-staging.ps1
docker compose -f compose.staging.yml --env-file .env.staging ps
node scripts/ops/smoke.mjs http://127.0.0.1:3203 --expect-production
npm run ops:performance -- http://127.0.0.1:3203
```

The staging script must create and verify a new SHA-256 staging database backup, apply no pending migration, start both healthy containers and pass the smoke check. Production internet access, HTTPS/session cookies and off-host encrypted backups remain **separate public launch gates**.

Manual exploratory checks on staging:
- `/discover/stories?q=<a title>&genre=<exact label>&sort=title` with Next/Previous pagination.
- `/discover/for-you?focus=books&matches=only` while signed in and with suitable reading/film signals.
- Switch M5.4 saved preference to RECENT and confirm matching-only shows a truthful empty state, not false personal matches.
- At mobile width (360px), keyboard navigation, headings, and focus order; verify public profiles do not expose private recommendations.

**M5.6 is not accepted until the user's Windows tests and staging verification pass.**
