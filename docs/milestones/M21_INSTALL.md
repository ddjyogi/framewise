# FRAMEWISE M2.1 — Advanced Discovery (v0.2.1)

An **additive patch** for the working FRAMEWISE v0.2.0 application. Not a standalone project.

## Location, ports, and data protection

- FRAMEWISE directory: **`C:\projects\framewise`** (NOT `framewise-m1`).
- Development server: **http://localhost:3003**.
- PostgreSQL: **127.0.0.1:55432**, database `framewise`.
- Isolated E2E database: `framewise_test`, test server **3103**.
- The patch deliberately **does not contain `.env`, Docker volumes, database dumps, or secrets**.
- Migration is additive: it adds searchable cast, JSON cast credits, production countries, release date, and Editor's Picks flag to `Movie`. It does **not** rename or delete movies, movie IDs, ratings, reviews, or watchlists.
- Please do **not** run `prisma migrate reset`, `docker compose down -v`, or `npm audit fix --force`.

## 1. Back up code and PostgreSQL first

Stop the dev server with Ctrl+C. In PowerShell, use a **binary-safe** backup with Docker:

```powershell
cd C:\projects\framewise
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$containerId = docker compose ps -q db
if (-not $containerId) { throw 'PostgreSQL container unavailable' }
docker exec $containerId sh -c 'pg_dump -U framewise -d framewise -Fc -f /tmp/framewise-before-m21.dump'
if ($LASTEXITCODE -ne 0) { throw 'Database backup failed' }
docker cp "${containerId}:/tmp/framewise-before-m21.dump" "$HOME\Downloads\framewise-before-m21-$stamp.dump"
if ($LASTEXITCODE -ne 0) { throw 'Database backup copy failed' }
docker exec $containerId rm /tmp/framewise-before-m21.dump
```

For the code backup, use Git before applying the patch, or copy only your **source files** to a separate backup directory; keep `.env` and database dumps private.

## 2. Install the flat patch at the project root

Download `framewise-m21-v0.2.1-patch.zip` into Downloads and run:

```powershell
cd C:\projects\framewise
Expand-Archive "$HOME\Downloads\framewise-m21-v0.2.1-patch.zip" -DestinationPath "C:\projects\framewise" -Force
npm install
.\node_modules\.bin\prisma.cmd validate
.\node_modules\.bin\prisma.cmd generate
.\node_modules\.bin\prisma.cmd migrate dev
```

The migration file already exists in `prisma/migrations/20261106210000_m21_discovery`. **Do not create a duplicate** with `--name`.

If Prisma proposes a database reset or destructive change, **decline it and stop**. Inspect your migration history and preserve the backup.

## 3. Validate application and tests

```powershell
npm run typecheck
npm run lint
npm test
.\scripts\prepare-e2e.ps1
npm run test:e2e
npm run dev
```

The `prepare-e2e.ps1` script only synchronizes and seeds the **separate local test DB**. It does not reset your production-like local `framewise` data.

## 4. Browse the new pages

- **Homepage:** http://localhost:3003
- **Local advanced search:** http://localhost:3003/movies
- **FRAMEWISE discovery:** http://localhost:3003/discover
- **TMDB world cinema:** http://localhost:3003/discover/world
- **Editor curation (ADMIN only):** http://localhost:3003/admin/curation
- **Movie import and metadata refresh (ADMIN only):** http://localhost:3003/admin/catalog
- **Cast profile:** `/people/<TMDB person ID>` (opened by clicking a cast card)

### Existing films and actor search

Imported films from v0.2.0 already have valid movie IDs and TMDB links. Their **new** cast and country fields are initially empty. In `/admin/catalog`, search for an already imported movie and click **Refresh metadata** to populate those fields. This preserves FRAMEWISE IDs, reviews, ratings, and watchlist entries.

### Administrator access

If `/admin/curation` or `/admin/catalog` returns 404, the current account may not have the ADMIN role. For a local development account only, run `.\node_modules\.bin\prisma.cmd studio`, find **User**, assign **ADMIN** to your own test account, save, and reload. Never expose account promotion as a public feature.

### TMDB API

Keep the existing `TMDB_READ_TOKEN` in `.env`, **never** `NEXT_PUBLIC_TMDB_READ_TOKEN`. External shelves require an available TMDB token and network access. The site still works for local movie browsing when TMDB is down. Films not yet imported into FRAMEWISE appear as **TMDB · External** and open TMDB, not an invented FRAMEWISE review page.

## 5. Manual acceptance test

1. Import/link or refresh a movie from `/admin/catalog`.
2. Confirm title/director/poster remain correct and that existing ratings/reviews/watchlists persist.
3. Search for an actor's name via `/movies`, then filter by language or production country.
4. Open a TMDB-linked movie: check cast cards, person pages, a trailer button if TMDB provides a valid YouTube trailer, and similar movies from FRAMEWISE.
5. Mark one movie in `/admin/curation`. Confirm it appears in **Editor's Picks** on the home and Discover pages; remove it again.
6. Open `/discover/world` with Hindi or Korean, filter by country and genre; verify external films open TMDB and imported films open FRAMEWISE.
7. Rate a film, publish/edit a spoiler review, add/remove it from watchlist, and confirm sign-out/sign-in persistence.
8. Confirm that a hidden review never becomes public when the author edits it.

## Known limitations / release blockers

- M2.1 introduces **no full editorial CMS**, no member follows/social feed, and no ML/AI recommendation engine. The "Because of your taste" rail is a deterministic genre match.
- TMDB's movie release lists and popularity differ from local theatre schedules and FRAMEWISE's community ratings. They are labeled separately.
- The simple recent-catalogue top-rated calculation is bounded for the MVP. A precomputed aggregate/indexed ranking is recommended before a large public release.
- No live TMDB calls can be tested in an environment without your token. Validate the actual integration on your Windows machine.
- The reported **14 npm audit issues (including 2 critical)** remain an outstanding production security gate. Address them through controlled upgrades and regression testing; do not force-upgrade blindly.
- TMDB attribution (including the approved TMDB logo) and commercial licensing must be resolved before public monetization or launch.
