> **Current version: v0.5.0 (M5.0 — Books, reviews and reading shelves).** Milestone install and audit notes live in [`docs/milestones/`](./docs/milestones/); the latest is [M50_INSTALL.md](./docs/milestones/M50_INSTALL.md). A launch-readiness assessment (2026-11-11) is kept in the framewise Claude project. The body of this README below is the historical M1 (v0.1.3) guide and is due for a rewrite.

# FRAMEWISE v0.1.3 — M1 member workflow verification

**Windows project root:** `C:\projects\framewise\` (no nested `framewise-m1` directory)

**Normal app:** http://localhost:3003 · **Normal PostgreSQL:** 127.0.0.1:55432/framewise

This release is an **overlay patch** for the running v0.1.2 source, not a new application or a database reset.
The archive includes only source/configuration changes. It does **not** include or overwrite
`.env`, `package-lock.json`, Prisma migrations, existing users, or Docker storage.

## Features implemented

- Persistent movie ratings (1–10), updated in place per member/movie.
- Persistent reviews, including spoiler flags and editing existing reviews.
- Member's hidden review remains hidden after author edits; the author sees its moderation status.
- Community score excludes ratings belonging to authors with moderator-hidden reviews.
- Explicit, idempotent watchlist add/remove (safe against duplicate submissions).
- `/me` activity page listing recent ratings, recent reviews, and watchlist count.
- Success/error notices on movie detail forms and a watchlist removal notice.
- New score unit tests and two full browser scenarios, including moderation behavior.
- Separate build output (`.next-e2e`) for the automated browser-test server.

## Apply the patch

1. Stop the regular development server with `Ctrl+C`.
2. Back up any modified source files you care about; this overlay replaces specific files.
3. Download `framewise-v0.1.3-patch.zip` into Downloads, then run:

```powershell
cd C:\projects\framewise
Expand-Archive "$HOME\Downloads\framewise-v0.1.3-patch.zip" -DestinationPath . -Force
npm install
.\node_modules\.bin\prisma.cmd generate
npm run typecheck
npm test
npm run lint
npm run dev
```

There are **no schema changes**, so no migration or database reset is required for this patch.
The normal `.env` must already include a `SESSION_SECRET` with 32+ random characters.
Do not send this secret to anyone or commit `.env` to version control.

## Manual functional acceptance check on port 3003

1. Sign up with a **new** account or sign in using your existing one.
2. Visit Movies; find a movie and open its details.
3. Save a rating, write a review, toggle the spoiler checkbox, and edit the review.
4. Add the movie to the watchlist; confirm it appears on `/watchlist`.
5. Sign out and sign back in; open `/me` and the same movie. Verify saved rating/review/watchlist.
6. Remove the movie from `/watchlist` and confirm it disappears.

## Automated E2E tests — isolated database, port 3103

**Never run E2E tests against the normal `framewise` database.** The setup script validates
the normal DB location, rebuilds the disposable `framewise_test` database from the migration
history (`prisma migrate deploy`), adds its URL to your gitignored `.env`, and seeds only that
test database. It never touches your live local DB and never uses `db push`.

Open another PowerShell terminal (the usual server may stay on port 3003):

```powershell
cd C:\projects\framewise
.\scripts\prepare-e2e.ps1
npx playwright install chromium
npm run test:e2e
```

If Windows script execution policies block the reviewed setup script, you may invoke it
for that process with `powershell -ExecutionPolicy Bypass -File .\scripts\prepare-e2e.ps1`.

Playwright runs Next.js separately on **port 3103** and uses **only** `framewise_test`.
It refuses to start if test DB URL is missing, points to a nonlocal host, or does not use
`/framewise_test` on port 55432. It refuses to reuse any server already occupying 3103.
The ordinary site continues on 3003 with its own `.next` build output.

E2E tests create unique movies/accounts only in the test DB and cover:

- Signup → search → rating → review → spoiler control → edit → watchlist → logout → login
  → persisted state → remove from watchlist.
- Authenticated moderator hides a review → author sees hidden state and edits review
  → hidden status is preserved and rating omitted from the public score.

## Known limits before production deployment

The existing project still requires dependency audit remediation, production authentication
hardening (login throttling, verification, session revocation and password reset), monitoring,
backup/restore drills, legal/editorial policy review, licensed poster assets and broader
security testing. An end-to-end test pass validates the named journeys; it does not certify
production readiness.
