# FRAMEWISE M3 — Editorial Publishing (v0.3.0)

**Applies to:** Your previously validated FRAMEWISE v0.2.1a installation.  
**Windows root:** `C:\projects\framewise` (not `C:\projects\framewise\framewise-m1`).  
**Normal site:** http://localhost:3003 · **PostgreSQL:** localhost:55432, database `framewise`.  
**Test site:** http://127.0.0.1:3103 · **Test database:** `framewise_test`.

## What this patch implements

- Two additive roles in the existing Prisma `Role` enum: `CONTRIBUTOR`, `EDITOR`. `ADMIN` is also an editor. `MODERATOR` is **not** an editorial approver. All existing user roles remain unchanged.
- New `EditorialArticle`, `EditorialRevision`, `EditorialEvent` tables, with an additive migration. Existing FRAMEWISE movie IDs, community ratings/reviews, watchlists, and imported TMDB metadata are not modified.
- `/studio`: contributor/editorial dashboard. `/studio/new`: draft creation. `/studio/articles/[id]`: authoring, review, approval, scheduling, revision and workflow audit history.
- Public `/reviews` and `/reviews/[slug]`: approved/published material only; future-dated articles are hidden until their UTC publish time. No background worker is required for **visibility**; public queries are explicitly dynamic and time-gated.
- Separate editorial scores and community scores on movie detail pages. Reviews and features remain distinct. Features do not carry an editorial score.
- Explicit workflow: `DRAFT → IN_REVIEW → CHANGES_REQUESTED → IN_REVIEW → APPROVED → PUBLISHED → ARCHIVED`. Changes Requested is optional; editors can approve directly. Archived is terminal in M3.
- Contributors can edit only their own DRAFT or CHANGES_REQUESTED articles. Editors can review others' submissions. Editors cannot self-approve; an ADMIN author can self-approve only with a documented, auditable override note (15+ characters).
- No rich-text HTML injection: article content is stored as plain text and rendered with preserved line breaks. This is the initial editorial publishing slice, not a full WYSIWYG CMS.

## 1. Protect your data

Stop the regular Next.js server with Ctrl+C. The M3 migration is additive, but take a DB backup first.

Run in PowerShell:

```powershell
cd C:\projects\framewise
docker compose up -d
$containerId = (docker compose ps -q db).Trim()
if (-not $containerId) { throw 'FRAMEWISE database container is not running.' }
docker compose exec -T db sh -c 'pg_dump -U framewise -d framewise -Fc -f /tmp/framewise-before-m3.dump'
if ($LASTEXITCODE -ne 0) { throw 'Database backup failed.' }
docker cp "${containerId}:/tmp/framewise-before-m3.dump" "$HOME\Downloads\framewise-before-m3.dump"
if ($LASTEXITCODE -ne 0) { throw 'Could not copy database backup.' }
```

This avoids Windows PowerShell binary stdout redirection pitfalls. Verify the downloaded dump exists before proceeding.

## 2. Install the M3 overlay

Download `framewise-m3-v0.3.0-patch.zip` to your Downloads folder. Overlay it directly into the project root:

```powershell
cd C:\projects\framewise
Expand-Archive "$HOME\Downloads\framewise-m3-v0.3.0-patch.zip" -DestinationPath "C:\projects\framewise" -Force
npm install
.\node_modules\.bin\prisma.cmd validate
.\node_modules\.bin\prisma.cmd generate
.\node_modules\.bin\prisma.cmd migrate dev
```

**If Prisma proposes resetting or dropping the database, decline.** Do not run `prisma migrate reset`, `docker compose down -v`, or `db push --accept-data-loss` against the normal database. A migration file named `20261106230000_m3_editorial_workflow` should apply. No new environment variables, external API integrations, or credentials are needed.

## 3. Run verification

```powershell
npm run typecheck
npm run lint
npm test
.\scripts\prepare-e2e.ps1
npm run test:e2e
npm run build
npm run dev
```

The E2E helper is the existing, guarded script. It uses only `framewise_test` and port 3103. It **does not** reset the regular `framewise` database. If any command fails, stop and inspect the output before running subsequent commands.

Expected additive tests: **6 new unit tests** in `src/lib/editorial.test.ts` and **2 new E2E scenarios** in `e2e/editorial-workflow.spec.ts`, plus all existing regression tests. Previous validated baseline: 23 unit + 7 E2E.

## 4. Enable contributor/editor roles

Your existing administrator stays `ADMIN` and can use the Studio immediately. To test actual separation of duties, create separate test accounts via `/signup` and assign roles using the local Prisma Studio:

```powershell
cd C:\projects\framewise
.\node_modules\.bin\prisma.cmd studio
```

In the `User` table, assign one local test account the `CONTRIBUTOR` role and another the `EDITOR` role, then save. Do **not** promote ordinary users, do not expose Prisma Studio publicly, and do not alter your main `ADMIN` account unless necessary. Refresh the FRAMEWISE page to see the Studio link.

Workflow: contributor opens `/studio/new`, creates a scored review, submits it; editor visits `/studio`, requests changes or approves, then publishes immediately or enters a future ISO UTC time such as `2027-01-10T14:00:00Z`. Published articles appear in `/reviews`, on the homepage, and (when associated with a movie) under Editorial Reviews and the separately labeled editorial score on that movie's page.

The admin bootstrap override is available for local solo testing but requires an explicit justification and is stored in `EditorialEvent`.

## 5. Scope and release gates

M3 has plain-text editorial content with revisions and workflow events, not a full media CMS, collaborative WYSIWYG, image asset library, account administration UI, email notifications, scheduled-job processing, or editorial localization. Publishing-time visibility is handled by database filtering and server rendering.

The existing dependency audit (last seen: 14 vulnerabilities, including 2 critical) remains unresolved. Before any public launch, prioritize dependency upgrades, authentication security (verification, throttling, session revocation), CSRF/server-action review, accessibility, monitoring, backup restore drill, legal/editorial policy, TMDB attribution and licensing, and integration test coverage.

**Verification limitation:** This patch has been checked for source syntax, relative imports, schema/migration consistency and archive integrity in the authoring environment. Full `npm install`, Prisma migration, TypeScript type checking, live Playwright tests and production build **must run on your Windows machine**. Do not call M3 validated until these pass.
