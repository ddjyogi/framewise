# M6.4 — Closed-test basics: invites, privacy notice, test terms

**Starting baseline:** `b551b0f` (M6.3 parts 3 and 4a). **One migration:** `20261211200000_m64_invites`
(data-preserving: two new tables and one empty column). **No new packages.**

## What changed, in plain words

| Piece | What it does | Where |
|---|---|---|
| Invite-only sign-up | When it's on, joining needs an invite code. Codes look like `FW-7KQ2M-X9TRB`, without look-alike characters, and are accepted however they're typed or pasted. A wrong, used-up, expired or revoked code gets one plain message, and no account is made. If another field is wrong (say, a taken email), the code stays filled in and its use is given back. | `src/app/actions.ts`, `src/app/signup/page.tsx`, `src/lib/invites.ts`, `src/lib/invite-data.ts` |
| Admin → Invites | **Who can join:** invite code needed, or anyone. Not chosen yet means invite-only on the live site and open while developing. **New invite:** who it's for, how many people can use it (1–500), valid for 7, 30 or 90 days or no end date. **List:** state, uses, expiry, a link to copy (`/signup?invite=…`), who joined with it, and Revoke. Administrators only. Also linked from the Workspace menu and Admin home. | `src/app/admin/invites/`, `src/components/copy-field.tsx`, `src/lib/site-nav.ts`, `src/app/admin/page.tsx` |
| Fair use of an invite | Uses are counted inside the sign-up transaction with one conditional update, so two people can't both take the last use. Checked by racing 12 sign-ups for a 3-use code: exactly 3 joined. The database also refuses more uses than allowed. | `src/lib/invite-data.ts`, migration |
| Privacy notice and test terms | `/privacy` and `/terms`, written from what the code actually stores. Linked from the footer and from sign-up ("By creating an account you agree…"). Each page says **Draft** until you approve it. | `src/app/privacy/`, `src/app/terms/`, `src/lib/legal.ts`, `src/components/legal-page.tsx` |
| Contact address | `FRAMEWISE_CONTACT_EMAIL` is where privacy and account requests go, and both pages show it. The production deployment check now refuses a live deploy without it. | `.env.example`, `scripts/ops/check-deployment-env.mjs` |
| Migration check | The deployment migration check now requires the M6.4 migration. | `scripts/ops/verify-migrations.mjs` |

## 1. Back up your local database first

Stop `npm run dev`, then in PowerShell:

```powershell
cd C:\projects\framewise
New-Item -ItemType Directory -Force "$HOME\framewise-backups" | Out-Null
docker compose exec -T db pg_dump -U framewise -Fc -f /tmp/framewise-before-m64.dump framewise
docker compose cp db:/tmp/framewise-before-m64.dump "$HOME\framewise-backups\framewise-before-m64.dump"
```

## 2. Update the Prisma client and apply the migration

Do **not** run `migrate dev`, `migrate reset` or `db push` on this database.

```powershell
npx prisma generate
npx prisma migrate status
```

Check that the target is database `framewise` at `127.0.0.1:55432`, with **one pending migration**:
`20261211200000_m64_invites`. Then:

```powershell
npx prisma migrate deploy
npx prisma migrate status
```

Expected: **15 migrations, database schema is up to date.**

## 3. Run the checks

```powershell
npm run typecheck
npm test
npm run ops:test
.\scripts\prepare-e2e.ps1
npm run test:e2e
npm run build
```

Expected:
- Unit tests: **299 passed**.
- Ops tests: 36 passed and 1 skipped, as before plus the new contact-address check.
- Browser tests: **90 passed**. The new ones are `e2e/invites.spec.ts` (6) and `e2e/legal-pages.spec.ts` (1), and the theme scans now include `/privacy` and `/terms`.
- The build succeeds.

## 4. Things for you to decide or do

- **Read `/privacy` and `/terms`.** Tell me what to change. When you're happy, I'll set `approved: true` in `src/lib/legal.ts` so the Draft note goes.
  - The terms say testers must be **18 or older**. Change it if you'd rather invite younger testers.
  - The pages say "FRAMEWISE" rather than a company or person's name. Before a public launch, a lawyer should look at both pages and the operator should be named.
- **Choose a contact address** for `FRAMEWISE_CONTACT_EMAIL`. Until it's set, the pages say requests go to the email address the invite came from. It doesn't need to be your personal address.
- **TMDB logo:** save one of TMDB's approved logos as `public\brand\tmdb-logo.svg` (from https://www.themoviedb.org/about/logos-attribution). I'll then point the About & credits page at it.
- **Try it:** `npm run dev`, sign in as an admin, then Workspace → Invites. Locally anyone can join until you pick "Invite code needed".

### Test timing fix (after Yogi's run on 2026-12-11)

Yogi's first run passed 89 of 90. The legal pages test clicked the footer's Privacy link and looked for
the page within 5 seconds, but the development test server was still building `/privacy` for its
first visit (the same cause as the M6.3 timing fixes). It now waits up to 30 seconds for `/privacy`
and `/terms` to open. No page code changed.

## If you need to go back

```powershell
git checkout b551b0f
docker compose cp "$HOME\framewise-backups\framewise-before-m64.dump" db:/tmp/framewise-before-m64.dump
docker compose exec -T db psql -U framewise -d postgres -c "DROP DATABASE framewise WITH (FORCE);" -c "CREATE DATABASE framewise;"
docker compose exec -T db pg_restore -U framewise -d framewise /tmp/framewise-before-m64.dump
npx prisma generate
```

## How it was verified

- **Migration matches the schema.** The migration SQL is Prisma's own output for the schema change, plus one database rule (uses between 0 and the limit, which is 1–500). It was applied to the container's test database, and the rule refused a row with more uses than allowed.
- **Fair use under pressure.** 12 simultaneous sign-ups for a 3-use invite: 3 succeeded and 9 were refused. A failed account save gave its use back.
- **Container checks:** typecheck and lint clean; 299 unit tests; 37 ops tests; build. Browser tests: all 7 new tests, plus the theme, accessibility and Studio suites, in both themes on desktop and phone.
