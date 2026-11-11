# FRAMEWISE M4.1 — Review Helpfulness & Private Reporting

Baseline: **FRAMEWISE v0.4.0 + v0.4.0a** (18/18 browser, 52/52 unit, 27/27 operations; M4.0 staging validated). Apply only under `C:\projects\framewise`.

## Scope

- Visible community reviews show an aggregate helpfulness count. Signed-in **non-authors** can mark/unmark a review helpful. The operation is explicit and idempotent; one user/review vote is enforced by PostgreSQL's composite primary key. Votes do not affect movie ratings or editorial scores.
- Signed-in non-authors can privately report a visible review for spam, harassment, unmarked spoilers, or another issue (other requires 10+ characters of detail). Reports are unique per user/review to prevent duplicate spam, and limited by the existing member-write throttle.
- Review authors cannot mark/report their own reviews; hidden reviews have no public feedback controls/count. Server actions independently verify current visibility and identity.
- `/admin/moderation` now has a private report queue showing at most the oldest 50 open reports, where moderators can resolve or dismiss with a recorded moderator ID and timestamp. Hiding/restoring a review is still the existing separately audited action. Reporter information is never rendered in the public movie/member pages.
- The public member profile reuses the same review controls as the movie page. No new npm dependencies, authentication changes, or external services.

## Safety and backups

1. Stop the local Next.js dev server before installation. Preserve `.env`, `.env.staging`, and `package-lock.json` (the patch does not contain them).
2. **Back up the existing development database** before migration. Use the same binary-safe procedure from `M40_INSTALL.md`: `docker exec ... pg_dump -Fc -f /tmp/...` then `docker cp ...` to an external backup. Do not use PowerShell `>` with binary PostgreSQL dumps.
3. M4.1 is additive. The new migration creates `ReviewHelpfulVote`, `ReviewReport`, and two enums; it does **not** rewrite or delete existing reviews, ratings, movies, accounts, watchlists, or editorial content. Never accept a Prisma reset prompt.

## Apply

```powershell
cd C:\projects\framewise
Expand-Archive "$HOME\Downloads\framewise-m41-v0.4.1-patch.zip" -DestinationPath "C:\projects\framewise" -Force
npm install --package-lock-only
npm run db:generate
.\node_modules\.bin\prisma.cmd validate
.\node_modules\.bin\prisma.cmd migrate dev
```

The new migration is `20261108190000_m41_review_engagement`. The normal database is `framewise` at `127.0.0.1:55432`; the separate E2E database is `framewise_test`. Avoid `prisma db push` and destructive resets of the normal database.

## Acceptance

```powershell
npm run typecheck
npm run lint
npm test
npm run ops:test
.\scripts\prepare-e2e.ps1
npx playwright test e2e/review-engagement.spec.ts
npm run test:e2e
npm run build
npm audit
```

**Targets:** 60 unit tests (52 existing + 8 policy tests), 20 E2E tests (18 existing + 2 member/moderator workflows), 27 operations tests, successful typecheck/lint/build, and a clean audit. A nonblocking Vite CommonJS/ESM warning is known from the previous release.

Check manually on the local application at `http://localhost:3003`:
- Sign in as two distinct members: one posts a review and the other marks it helpful; the author cannot self-vote.
- Unmark the vote and confirm the count returns to zero on the film and member pages.
- Submit a report as the second member and view the report privately with a moderator. The public page must **not** identify the reporter.
- Hide the review as a moderator; the public review and its helpful count must disappear without deleting the original review or its historical vote rows.

## Staging deployment after local acceptance

```powershell
node scripts/ops/verify-migrations.mjs
.\scripts\ops\deploy-staging.ps1
docker compose -f compose.staging.yml --env-file .env.staging ps
node scripts/ops/smoke.mjs http://127.0.0.1:3203 --expect-production
```

Expected: **8 migrations** recorded, staging application and DB healthy, and passing smoke. The existing staged data and volume must be preserved; the deployment script takes a pre-migration backup. The local staging endpoint uses HTTP and does not replace trusted HTTPS acceptance testing.

## Rollback considerations

The migration is additive. Do not blindly drop its tables after members submit votes/reports: doing so would delete new engagement records. A prior application version may run against the expanded schema for an emergency code rollback, provided the rollout is controlled and the previous app does not depend on M4.1 records. Production domain/hosting remains deferred.

## Verification performed during package preparation

80 existing/reconstructed TypeScript/TSX sources parsed without syntax errors, plus **27/27 operations tests** passed on the reconstructed source. The full Prisma-backed TypeScript, Vitest, Playwright and Next.js build were **not** run in the packaging environment; local Windows acceptance is required before promotion. Do not interpret packaging checks as live database or security-penetration validation.
