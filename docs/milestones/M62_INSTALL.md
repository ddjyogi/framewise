# FRAMEWISE M6.2 — Genre questions, scores and badges: the rules and data (Step 2.2)

**Starting baseline:** v0.6.1 (M6.1 + the contrast follow-up `7404da7`), 13 migrations.
**Result:** 14 migrations. Roadmap Phase 1, Step 2.2. No page changes yet: Step 2.3 builds
the approved designs on top of this.

## What changed, in plain words

| Piece | What it does | Where |
|---|---|---|
| Genre questions | Each film is judged under a genre ("lens"), by default its first TMDB genre; members can switch to another of its genres. A lens asks at most six one-tap questions: four for the genre plus Story and Performances (documentaries ask four of their own). Answers are Loved it / Mixed / Didn't work, each with an optional one-line note (140 characters, can be marked as a spoiler). | `src/lib/genre-questions.ts` |
| Answers and totals | New table `AspectAnswer` (one answer per member, film and question). New table `WorkAspectTotal` keeps loved / mixed / didn't-work counts per film and question, kept exact by database triggers. Members whose review of the film a moderator hid are left out, the same rule as ratings. | migration `20261210200000_m62_genre_reviews` |
| Critic answers | New table `EditorialAspectAnswer`: the critic answers the same questions on their review. They show only while the review is published. | same migration; `saveEditorialAspects` in `src/app/studio/actions.ts` |
| Expectations | Each rating can say whether the film beat, met or fell short of what the member expected. Totals are kept on each film (`expectBeat`, `expectMet`, `expectFellShort`) by the existing rating trigger. | same migration |
| FRAMEWISE score | Critic and member scores blended. Members' share is half of (ratings ÷ 50), so it grows with every rating and is equal from 50. No critic review: the members' score from 3 ratings. Otherwise no score. Critic 8 + members 7.4 from 1,240 ratings = 7.7. | `src/lib/framewise-score.ts` |
| Loved / Divided / Didn't land | 60% or more "loved it" → Loved; 50% or more "didn't work" → Didn't land; otherwise Divided. Under 3 answers it is too early to group (unless the critic has answered: then grouped by the critic and labelled as theirs). Percentages from 10 answers; plain counts below. Plus the summary sentence and the "met or beat expectations" line. | `src/lib/key-points.ts` |
| Badges | Worked out from activity, never stored or bought: FRAMEWISE critic, Verified (arrives with email verification in Step 3), Reviewer 5 / 25 / 100, Helpful (25 different members found reviews helpful), Genre specialist (10 helpful reviews in one genre), Spoiler-safe (5 reviews, none hidden, no upheld spoiler reports), Founding member (joined before `FRAMEWISE_FOUNDING_UNTIL`). Badges order reviews and quotes; they never change score maths. | `src/lib/badges.ts` |
| Theme choice | `User.theme` (null = the default, Dark). Signed-in members' choice is saved to their account; visitors' in the `fw_theme` cookie. | `src/lib/theme.ts`, `src/lib/theme-server.ts` |
| Data and actions | Film score, key points with quotes, badges for many members at once, a member's own answers; actions to save an answer, the lens and expectation, and the theme. | `src/lib/key-points-data.ts`, `src/app/genre-actions.ts` |

**The migration keeps all data.** It only adds types, columns, tables, functions and
triggers, and replaces the rating-totals function so it also counts expectations.

## 1. Back up your local database first

Stop `npm run dev`, then in PowerShell:

```powershell
cd C:\projects\framewise
New-Item -ItemType Directory -Force "$HOME\framewise-backups" | Out-Null
docker compose exec -T db pg_dump -U framewise -Fc -f /tmp/framewise-before-m62.dump framewise
docker compose cp db:/tmp/framewise-before-m62.dump "$HOME\framewise-backups\framewise-before-m62.dump"
```

## 2. Update the Prisma client and apply the migration

No new packages. Do **not** run `migrate dev`, `migrate reset` or `db push` on this database.

```powershell
npx prisma generate
npx prisma migrate status
```

Check the target is database `framewise` at `127.0.0.1:55432` with **one pending
migration**: `20261210200000_m62_genre_reviews`. Then:

```powershell
npx prisma migrate deploy
npx prisma migrate status
```

Expected: **14 migrations, database schema is up to date.**

## 3. Run the checks

```powershell
npm run typecheck
npm test
npm run ops:test
.\scripts\prepare-e2e.ps1
npm run test:e2e
npm run build
```

Expected: unit tests **180 passed**; ops tests **36 passed**; browser tests all passed
(this also re-runs the 4 specs fixed in `7404da7`); build succeeds. No page looks different yet.

## 4. Optional setting

Add `FRAMEWISE_FOUNDING_UNTIL` to `.env` once the launch date is known (launch day plus three
months, e.g. `2027-06-30`). Until then nobody gets the Founding member badge.

## Staging

`scripts/ops/deploy-staging.ps1` backs up staging and runs `prisma migrate deploy`, as for
earlier migrations. The deploy preflight now requires this migration too.

## If you need to go back

```powershell
git checkout 7404da7
docker compose cp "$HOME\framewise-backups\framewise-before-m62.dump" db:/tmp/framewise-before-m62.dump
docker compose exec -T db psql -U framewise -d postgres -c "DROP DATABASE framewise WITH (FORCE);" -c "CREATE DATABASE framewise;"
docker compose exec -T db pg_restore -U framewise -d framewise /tmp/framewise-before-m62.dump
npx prisma generate
```

## How it was verified

- The migration SQL was generated by Prisma from the old and new schemas, then the triggers
  were added by hand.
- All 14 migrations applied to an empty database; M6.2 also applied on top of migrated
  real-shaped data, with every stored total unchanged.
- Trigger checks: answer totals, verdict and expectation changes, hiding and un-hiding a
  review, deleting an answer, a member, a critic review and a whole film.
- Triggers stress-tested with 80 simultaneous members (ratings, answers, reviews, hides,
  changes, account deletions): no errors, no deadlocks, totals exact against a full recount.
- Data functions run against a seeded database: blended score, groups and their order,
  critic-only topic, quotes (spoiler notes never used), lens switching, badges (self-votes
  not counted), a member's own answers.
- Unit tests 180 passed, ops tests 36 passed, typecheck, lint and production build clean.
