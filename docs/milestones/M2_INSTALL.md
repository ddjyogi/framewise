# FRAMEWISE M2.0 — Movie catalogue & discovery starter

This is a **delta patch** for the existing FRAMEWISE v0.1.3 / E2E v0.1.4 project, not a standalone application.

## Safety first
- Keep the project at `C:\projects\framewise` and web server port 3003.
- No reset, volume deletion, or sample reseed is required.
- The SQL migration **adds only nullable fields** and a unique external ID. Existing movie IDs, reviews, ratings, and watchlists are preserved.
- Back up the database before migrating (see below). Apply migration to local main DB using Prisma 6.19.3. Never use Prisma 8 RC.
- TMDB token goes only in `.env` as `TMDB_READ_TOKEN`; never share the token and never use `NEXT_PUBLIC_`.
- TMDB developer access is subject to its noncommercial license and attribution terms. Obtain an appropriate commercial license prior to monetizing or commercial use. Before public deployment, place an **approved TMDB logo** in the About/Credits section in addition to the disclaimer.

## 1) Download and extract

Stop Next.js with Ctrl+C. Back up your code and DB. Download `framewise-m2-v0.2.0-patch.zip` into Downloads:

```powershell
cd C:\projects\framewise
Expand-Archive "$HOME\Downloads\framewise-m2-v0.2.0-patch.zip" -DestinationPath "C:\projects\framewise" -Force
```

There is no nested folder inside this archive. The patch does not overwrite `.env` and does not alter `node_modules`.

## 2) Backup the database before migration

```powershell
cd C:\projects\framewise
docker compose exec -T db pg_dump -U framewise -d framewise -Fc > "$HOME\Downloads\framewise-before-m2.dump"
```

Keep this backup private. Do not use `docker compose down -v` or `prisma migrate reset`.

## 3) Add the TMDB API read access token

Go to https://www.themoviedb.org/settings/api to apply for an API token. In `.env`, append:

```dotenv
TMDB_READ_TOKEN="YOUR_API_READ_ACCESS_TOKEN"
```

The site also works without a token for existing local movies. The admin import page will show a configuration notice. Restart Next.js after editing `.env`.

## 4) Install, migrate, run tests

```powershell
cd C:\projects\framewise
npm install
.\node_modules\.bin\prisma.cmd validate
.\node_modules\.bin\prisma.cmd generate
.\node_modules\.bin\prisma.cmd migrate dev
npm run typecheck
npm run lint
npm test
.\scripts\prepare-e2e.ps1
npm run test:e2e
npm run dev
```

Do **not** create a second migration using `--name m2_movie_metadata`; the patch already includes `prisma/migrations/20261106194000_m2_movie_metadata/migration.sql`.

If the migration reports a drift or asks to reset the database, **stop** and inspect migration history instead of accepting a reset.

The separate `framewise_test` database is already configured from M1.1. The browser-test preparation script uses `prisma db push` on that database; execute `./scripts/prepare-e2e.ps1` if it needs to synchronize with the new columns.

## 5) Set up local admin access

The TMDB import page is restricted to existing users whose role is `ADMIN`. There is no public self-promotion feature. For local development only:

1. Register a FRAMEWISE user account normally on http://localhost:3003/signup.
2. In a separate terminal, run `cd C:\projects\framewise` then `.\node_modules\.bin\prisma.cmd studio`.
3. Open the **User** table and change only your intended development user `role` from `MEMBER` to `ADMIN`. Save the change.
4. Reload http://localhost:3003/admin/catalog. Keep production admin provisioning as a separate privileged, audited operational process.

## 6) Test the M2 slice

1. At `/admin/catalog`, search TMDB for **Interstellar** (requires TMDB token).
2. Select the matching result and choose **Link to existing FRAMEWISE movie** if the result matches the seeded entry exactly. Otherwise choose **Import as new** only after checking for duplicates.
3. Open the movie in the public catalogue. Confirm poster, synopsis, director, metadata, and cast information.
4. Use `/movies` filters to search by title/director, genre, release year, and order.
5. Verify any prior review, rating, and watchlist entry is still present on a linked movie.
6. Run all automated tests. The TMDB network integration cannot be automatically verified without a valid token.

## Files included
- Prisma schema and additive migration
- Typed TMDB server API adapter, defensive parser/mapping and unit tests
- Admin-only importer actions and UI
- Movie poster component, catalogue filters/pagination, detail cast and backdrop
- Updated homepage, watchlist, layout/nav, About/Credits, styles, Next image configuration, E2E tests
- README + `.env.example`

## Launch blockers
- Resolve npm audit vulnerabilities with controlled dependency upgrades; avoid blindly running `npm audit fix --force`.
- Confirm TMDB attribution, approved logo, and commercial licensing if applicable.
- Perform security review, backup/restore verification, rate limiting on import, and end-to-end tests with a real token before launch.
