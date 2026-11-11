# FRAMEWISE M4.3 — Editorial Discovery and Writer Navigation

**Release:** v0.4.3. Install over the validated **v0.4.2** project at `C:\projects\framewise` (never into a nested folder).

## What changes

- `/reviews` becomes a searchable, filterable, paginated editorial library, using title/summary/film-name search, **Review vs Feature**, writer and chronological sort. Article covers and approximate reading time are displayed when available.
- `/authors` is a public, paginated directory of writers **with at least one currently published article**. Authors with only drafts, future-scheduled articles or archived work remain absent.
- `/authors/[handle]` adds writer-directory navigation, a count of public work, and reading-time labels. The existing URL, biography and published articles remain intact.
- `/reviews/[slug]` adds breadcrumbs, reading-time estimates, and **More editorial reading** recommendations from the same author or associated movie, limited to currently published articles.
- New public queries reuse `publishedEditorialWhere()`: `status=PUBLISHED` and `publishAt <= now`. Private drafts, archived pieces, and future-scheduled content are never returned. Spoiler-marked stories do not expose their excerpts in discovery cards. The existing article's full body remains behind the spoiler disclosure.
- New query-parser unit tests (9) and Playwright tests (2) cover public visibility, search and filters, writer directory, pagination and related article links.

There is **no schema change, no migration, no new npm dependency**. The 8 existing Prisma migrations are unchanged. Existing authors, articles, movie identities, member accounts, ratings, reports and community reviews are preserved.

## Installation (PowerShell)

Stop `npm run dev` if it is running. Keep local Docker PostgreSQL and staging intact. Optionally back up your project files. Then:

```powershell
cd C:\projects\framewise
Expand-Archive "$HOME\Downloads\framewise-m43-v0.4.3-patch.zip" -DestinationPath "C:\projects\framewise" -Force
npm install --package-lock-only
npm run db:generate
```

`npm install --package-lock-only` synchronizes the package version without installing a new dependency. **Do not run `prisma migrate dev`, `prisma db push`, or reset your databases solely for M4.3.**

## Automated acceptance

```powershell
cd C:\projects\framewise
npm run typecheck
npm run lint
npm test
npm run ops:test
.\scripts\prepare-e2e.ps1
npx playwright test e2e/editorial-discovery.spec.ts
npm run test:e2e
npm run build
npm audit
```

**Expected:** 80 unit tests (71 existing + 9 new), 24 Playwright tests (22 existing + 2 new), 27 ops tests; typecheck, lint, production build and npm audit pass. `prepare-e2e.ps1` uses the isolated `framewise_test` database; do not reset your development database.

Manually check at `http://localhost:3003`:

1. Visit **Editorial**, search for a published article or associated film, then use **Article type**, **Writer**, **Sort**, and **Find articles**. Check paging if there are more than 12 published matches.
2. Open **Meet the writers**. Confirm only contributors with published material are listed, and open an author's work.
3. From a published article, open a related story; verify the list does not show drafts or future publications. Check the reading-time label and spoiler disclosure.
4. Check existing Studio review workflow, private preview, and published article SEO are still available.

## Local staging upgrade (only after application tests pass)

```powershell
cd C:\projects\framewise
node scripts/ops/verify-migrations.mjs
.\scripts\ops\deploy-staging.ps1
docker compose -f compose.staging.yml --env-file .env.staging ps
node scripts/ops/smoke.mjs http://127.0.0.1:3203 --expect-production
```

The deployment script takes a staging backup and reuses the isolated database volume. Expect **8 migrations, no pending migrations**. There is no reason to run a destructive restore or purchase a domain for this milestone. Trusted HTTPS remains a future external-hosting acceptance gate.

## Verification and limitations

The patch was prepared from the reconstructed v0.4.2 source corresponding to the previous accepted Windows release. Source syntax checks, pure query-logic checks and existing 27 ops tests ran locally. Full Prisma-backed TypeScript integration, production build and browser tests **must be executed on Windows**; do not infer success from syntax checking.

Current editorial search uses bounded case-insensitive PostgreSQL substring matching, not relevance-ranked full-text search. Writer options in the filter are capped to 200 published contributors, and author-directory pagination uses stable handle ordering. Scaling search and directory retrieval for very large catalogues remains future work. Reading time is approximate (220 words/minute). Public article recommendations only include already published stories by the same author or about the same film.
