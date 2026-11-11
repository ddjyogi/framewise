# FRAMEWISE v0.5.0 — Books, reviews and reading shelves

This is an **additive overlay** for the fully accepted FRAMEWISE v0.4.9 source in `C:\projects\framewise`. It does not replace existing movie, account, editorial or staging data.

## First delivery scope

- Public `/books` searchable/paginated catalogue with title, author, genre, summary and first publication year.
- Public `/books/[slug]` work page, edition ISBN display and community score.
- Member book ratings (1–10, one per member/work) and editable reviews (20–5,000 characters, spoiler flag).
- Moderation with audited hide/restore; hidden reviews do not appear publicly and exclude their author's rating from the community score; editing cannot restore.
- Private `/bookshelf` with Want to read / Reading / Read; idempotent category changes.
- Admin `/admin/books` for manual book entry, edition ISBN-13 validation, work deduplication by normalized title+authors, and book review moderation.
- Existing public navigation, homepage, metadata, robots and sitemap updated for books.
- One additive Prisma migration. No new npm dependency. No external book metadata or cover provider in this slice.

### Architecture note

`Book` represents the *work* that people review. `BookEdition` represents an edition and its optional ISBN-13. A stable normalized title+authors work key attaches subsequent ISBNs to the same review history. The author/title key is a first-release deduplication strategy, not a universal bibliographic authority system; later work should support curator-assisted identity resolution and multiple editions.

## Installation

1. Ensure your **v0.4.9 Windows source** is fully accepted and keep your `.env` and existing DB backups. Review the additive migration before applying it.
2. In PowerShell:

```powershell
cd C:\projects\framewise
Expand-Archive "$HOME\Downloads\framewise-m50-v0.5.0-books-first-slice.zip" -DestinationPath "C:\projects\framewise" -Force
npm install --package-lock-only
npm run db:generate
npm run typecheck
npm run lint
npm test
npm run ops:test
```

3. Apply the **new additive migration to the development database only**, after confirming Prisma reports the intended local database `framewise` on port `55432` (never `framewise_stage` or a production database):

```powershell
npx prisma migrate status
npx prisma migrate deploy
npx prisma migrate status
```

**Never use `prisma migrate reset` or `prisma db push --accept-data-loss` on an existing development or staging database.** Existing migrations remain immutable. After application, there should be nine total migrations, none pending.

4. Prepare the **separate test database**, then run the new tests and full suite:

```powershell
.\scripts\prepare-e2e.ps1
npx playwright test e2e/book-reviews.spec.ts
npm run test:e2e
npm run build
npm audit
```

Acceptance targets: **91/91 unit tests; 35 operations tests (Windows symlink test may skip); 2/2 book tests; 41/41 browser tests; build passes; npm audit 0 vulnerabilities**. The `prepare-e2e.ps1` script must continue to target only `framewise_test`.

5. When complete, deploy staging using the protected existing backup/checksum gate:

```powershell
node scripts/ops/verify-migrations.mjs
.\scripts\ops\deploy-staging.ps1
docker compose -f compose.staging.yml --env-file .env.staging ps
node scripts/ops/smoke.mjs http://127.0.0.1:3203 --expect-production
npm run ops:performance -- http://127.0.0.1:3203
```

Staging should back up and verify its archive **before** applying the ninth migration; the app/db containers must be healthy, and smoke checks must pass.

## Manual acceptance

- As an administrator, navigate to `http://localhost:3003/admin/books`. Create a book, then enter the same title+authors with a different valid ISBN-13: it should reuse the work.
- Navigate to `/books` as a normal member; search by title and author; open the book detail.
- Rate, publish a book review, mark spoilers, edit the review, choose Reading; check `/bookshelf` and sign in again to confirm persistence.
- As moderator, hide the review. Public review and rating must disappear; member edits must not restore publication. Restore through a separate audited action.
- Verify existing `/movies`, `/watchlist`, `/me`, `/reviews`, `/discover`, and `/studio` features continue to work.

## Explicit non-goals (later scope)

Automatic Open Library/Google Books ingestion; cover artwork and licensing review; advanced edition matching; book helpful-votes/reports; books in public member profile and editorial Studio; personalized recommendations; audiobook/format tracking; full accessibility and public-domain/rights review.

## Local source verification limits

This package was generated from the v0.4.9 reconstructed source snapshot. That snapshot does **not** contain the original M1 migration or the user Windows package-lock and node_modules, so a full local Prisma validation, TypeScript semantic check, application build or Playwright run cannot be claimed. The ZIP includes only this **new** migration. The complete migration chain is present in the user's accepted Windows repo and must be validated there before use.
