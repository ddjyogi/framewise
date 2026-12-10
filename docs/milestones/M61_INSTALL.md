# FRAMEWISE M6.1 — Shared title foundation (v0.6.1)

**Starting baseline:** v0.5.6 + M5.7a + M6.0 header, 12 migrations.
**Result:** 13 migrations. Roadmap Phase 1, Step 1.

## What changed, in plain words

Every title FRAMEWISE covers is now one record in a shared `Work` table, with a small
details table per kind of media. Films are the first kind (`FilmDetails`); books, shows,
podcasts, games and music plug into the same foundation later, instead of copying tables
and pages. Nothing changes for visitors: film URLs, pages and labels stay the same.

| Before | After |
|---|---|
| `Movie` | `Work` (mediaType `FILM`) + `FilmDetails` (director, running time, tagline, cast, TMDB id) |
| `movieId` on ratings, reviews, critic articles | `workId` |
| `WatchlistEntry` (Want to watch / Watched) | `LibraryEntry` (`WANT` / `IN_PROGRESS` / `DONE`); films show `WANT` as "Want to watch" and `DONE` as "Watched" |
| Scores worked out by loading every rating | `ratingCount`, `ratingSum`, `reviewCount` stored on each `Work` and kept correct by database triggers |
| Search across five text columns | One lower-cased `searchText` per title with a trigram index (`pg_trgm`) |

**The migration keeps all data.** Films keep their ids and slugs; ratings, reviews, helpful
votes, reports, moderation history, critic articles and revisions are kept; watchlist
entries become library entries with their category, watched date and private note. Book
tables are not touched.

**Books are switched off** until Phase 2 moves them onto the foundation: book pages answer
404, book links are hidden, header search covers films. To work on the existing book
features locally, add `FRAMEWISE_BOOKS_ENABLED=1` to `.env`. The browser tests turn books
on automatically so the book code stays covered.

**Database triggers** (created by the migration; Prisma does not manage them and they
cause no schema drift):

- `Rating_work_aggregates`, `Review_work_aggregates` keep each title's rating count, rating
  sum and visible review count correct for every write: member actions, moderation, test
  fixtures and account deletion. Ratings from members whose review a moderator hid are left
  out, the same rule as before.
- `Work_search_text`, `FilmDetails_search_text` keep the search text in step with the title,
  synopsis, director, tagline and cast.

Because `prisma db push` cannot create triggers, the browser-test database is now rebuilt
from the real migrations each time you run `scripts/prepare-e2e.ps1`.

## 1. Back up your local database first

Stop `npm run dev`, then in PowerShell:

```powershell
cd C:\projects\framewise
New-Item -ItemType Directory -Force "$HOME\framewise-backups" | Out-Null
docker compose exec -T db pg_dump -U framewise -Fc -f /tmp/framewise-before-m61.dump framewise
docker compose cp db:/tmp/framewise-before-m61.dump "$HOME\framewise-backups\framewise-before-m61.dump"
```

The dump is written inside the database container and copied out, so PowerShell never
re-encodes it.

## 2. Update the Prisma client and apply the migration

No new packages. Do **not** run `migrate dev`, `migrate reset` or `db push` on this database.

```powershell
npx prisma generate
npx prisma migrate status
```

Check the target is database `framewise` at `127.0.0.1:55432` with **one pending
migration**: `20261119200000_m61_work_foundation`. Then:

```powershell
npx prisma migrate deploy
npx prisma migrate status
```

Expected: **13 migrations, database schema is up to date.**

## 3. Rebuild the test database and run every check

```powershell
.\scripts\prepare-e2e.ps1
npm test
npm run ops:test
npm run test:e2e
npm run build
```

Expected: unit tests **147 passed**; ops tests **36 passed**; browser tests all passed;
build succeeds. `prepare-e2e.ps1` now drops and recreates only `framewise_test`.

## 4. Look at it

`npm run dev`, then open a film page, your watchlist and `/admin`. Scores, reviews and
watchlist categories should match what you had before. Book links are gone until Phase 2.

## Staging

`scripts/ops/deploy-staging.ps1` backs up staging and runs `prisma migrate deploy`, as for
earlier migrations. Leave `FRAMEWISE_BOOKS_ENABLED` unset there.

## If you need to go back

```powershell
git checkout <previous commit>   # the commit before M6.1
docker compose cp "$HOME\framewise-backups\framewise-before-m61.dump" db:/tmp/framewise-before-m61.dump
docker compose exec -T db psql -U framewise -d postgres -c "DROP DATABASE framewise WITH (FORCE);" -c "CREATE DATABASE framewise;"
docker compose exec -T db pg_restore -U framewise -d framewise /tmp/framewise-before-m61.dump
npx prisma generate
```

## How it was verified

- Migration run on a copy of real-shaped data: every film, rating, review, vote, report,
  moderation action, critic article, revision and watchlist entry carried over; stored
  totals checked against a full recount (hidden-review rule included).
- The migrated database's tables, columns, indexes and constraints compared with what Prisma
  itself generates from the new schema: identical, apart from the original editorial
  review check constraint, which is kept on purpose.
- All 13 migrations applied to an empty database.
- Triggers stress-tested with 60 simultaneous writers (ratings, reviews, hides, score
  changes, account deletions): no errors, totals exact.
- Production build, then 54 page-by-page checks against the migrated data with books off,
  and the same pages plus every book page with books on.

## Pause overlay patches

Milestone ZIPs built before M6.1 still expect `Movie` and `movieId`. Do not unzip them over
this version; have them rebuilt on the new foundation.
