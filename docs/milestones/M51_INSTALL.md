# FRAMEWISE M5.1 — Book metadata enrichment / installation & acceptance

Applies on the **fully accepted v0.5.0b source and v0.5.0 staging baseline**, preserving all movie and book data. No dependencies added. **One additive Prisma migration**; do not rerun or alter prior migration SQL.

## Scope

- `/admin/books`: optional human-initiated ISBN-10/13 lookup from Open Library, editable metadata preview, citation back to the source, graceful fallback to manual entry.
- `Book` work-level cover ID; optional `BookEdition` publication date, page count, and source attribution. Existing edition publisher, year, language code preserved and populated for new entries.
- Work/edition identity remains separate. Existing work metadata and all member reviews/ratings are **not overwritten** when another ISBN is attached.
- ISBN-10 checksums validated and normalized to ISBN-13; existing ISBN uniqueness enforced at the database boundary; `/books` search now accepts ISBN-10 and ISBN-13 in addition to title/author/summary.
- Book covers displayed in listing, detail and private bookshelf when sourced; otherwise no broken placeholder cover.
- Open Library API is an **administrator-only lookup**, not a dependency for public page rendering. Responses are cached up to 24h. Two small requests maximum per user lookup, with courtesy pacing and a timeout. Optional `OPEN_LIBRARY_CONTACT_EMAIL` identifies your app to the provider. Do not add this to any `NEXT_PUBLIC_` variable.
- Publication dates and language come from the requested edition only when the provider returns an ISBN match. Search result publishers are suggestions that admins must verify. Open Library subjects are not silently converted into genres. There is **no automatic copying of book descriptions**; the administrator supplies a summary they may publish.

## Install

1. Confirm `C:\projects\framewise` is running accepted v0.5.0b. Keep `.env`, `.env.staging`, DB files, and backups unchanged. Review `prisma/migrations/20261112010000_m51_book_metadata/migration.sql`; it adds four nullable columns only.
2. Extract the overlay (no database commands are run by extraction):

```powershell
cd C:\projects\framewise
Expand-Archive "$HOME\Downloads\framewise-m51-v0.5.1-book-metadata-enrichment.zip" -DestinationPath "C:\projects\framewise" -Force
npm install --package-lock-only
npm run db:generate
npm run typecheck
npm run lint
npm test
npm run ops:test
```

3. **Confirm target database before migration:**

```powershell
npx prisma migrate status
```

Verify `PostgreSQL database "framewise"` on `127.0.0.1:55432`. This must **not** be `framewise_stage`, `framewise_test`, or a public database. Expect 10 migrations in the folder and 1 pending.

```powershell
npx prisma migrate deploy
npx prisma migrate status
```

Expect **10 migrations with none pending**. Never use `prisma migrate reset` or `db push --accept-data-loss`. Existing user records, movies, book reviews, and previously entered books are preserved.

4. Prepare isolated browser tests (`framewise_test`) and run focused and full suites:

```powershell
.\scripts\prepare-e2e.ps1
npx playwright test e2e/book-metadata.spec.ts
npx playwright test e2e/book-reviews.spec.ts --repeat-each=2
npm run test:e2e
npm run build
npm audit
```

Expected: **97 unit tests; 35 operations cases (Windows symlink test may skip); 1 new metadata E2E; 42 full browser tests; 0 npm audit vulnerabilities; typecheck/lint/build clean**. If Playwright reports a real failure, **do not deploy**; share the failing test and its trace. For changes to admin metadata fields, typecheck must be rerun after Prisma Client generation.

5. Staging deployment runs the existing backup SHA-256 verifier before applying the tenth migration:

```powershell
node scripts/ops/verify-migrations.mjs
.\scripts\ops\deploy-staging.ps1
docker compose -f compose.staging.yml --env-file .env.staging ps
node scripts/ops/smoke.mjs http://127.0.0.1:3203 --expect-production
npm run ops:performance -- http://127.0.0.1:3203
```

Expected: a verified staging backup, migration `20261112010000_m51_book_metadata` applied once, app/db healthy, production-mode smoke successful.

## Manual acceptance (important for external lookup)

1. From an admin session, open `http://localhost:3003/admin/books`. Type a *valid ISBN* (e.g. `9780140328721`) and choose **Look up book metadata**. If Open Library is reachable, a suggested work, authors, cover and source link appear; edition fields appear only when that particular ISBN has corresponding data. Metadata can be edited. An original 20–5,000 character summary must still be entered.
2. Try the same ISBN again after saving. Confirm it links to the existing catalogue book rather than creating a duplicate. Try invalid ISBN input; see a clear error and still be able to enter a book manually.
3. Try the corresponding ISBN-10 `0140328726`: it should normalize to the same ISBN-13, not create an extra edition. Searching `/books?q=0140328726` should find the imported work.
4. If the service is unavailable or does not have the ISBN, manual entry continues to work. Covers may not exist for every work; review image suitability and rights separately.
5. Confirm film pages, editorial Studio, all user ratings/reviews, and existing book-shelf activity still function.

## Provider usage / safety

Open Library requests are on-demand, human-facing, and admin-only; do not turn them into automatic or high-volume harvesting. Open Library recommends an identifying User-Agent and contact email and describes request-rate limits (https://openlibrary.org/developers/api). To enable identification, put a real operational contact email in the **server-side** environment as `OPEN_LIBRARY_CONTACT_EMAIL`; low-volume lookups also work without it. Open Library covers should be loaded from covers.openlibrary.org and credited with a source link (https://openlibrary.org/dev/docs/api/covers). Cover rights differ by edition; public distribution requires a separate asset rights review.

## Validation limitations

This overlay was assembled from the accepted M5.0 source patches, but the Windows repository and its initial M1 migration, installed dependencies, and live database were not available to this build process. All changed TS/TSX files were checked for syntax, JSON parsed, the migration was structurally inspected, and ZIP integrity checked. **Full Prisma validation, TypeScript semantic checks, Vitest, E2E, and the Next.js production build must be verified on your Windows machine.** Do not treat this package as accepted until those gates and staging pass.
