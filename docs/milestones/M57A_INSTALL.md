# FRAMEWISE M5.7a — Read-Only Catalogue & Content Readiness Audit

**Starting baseline:** v0.5.6 accepted on local staging, 12 migrations.

**Scope of this ZIP:** an isolated read-only catalogue-quality audit (first slice of M5.7). It does **not** upgrade the FRAMEWISE application version, create an admin page, change the Prisma schema, migrate data, modify any records or prove licensing. It can be applied as a small overlay to the existing FRAMEWISE repository.

## What the audit examines

| Area | Automated checks | Manual review still required |
|---|---|---|
| Film catalogue | Missing titles, slugs, directors, synopses, posters, genres; questionable release years; probable duplicate title/year and duplicate provider IDs if present | TMDB/provider terms, poster rights, metadata correctness, incomplete credits |
| Book catalogue | Missing titles, slugs, authors, summaries, covers, genres; probable same title/author duplicates | Edition/work identity, cover rights, provider attribution |
| Book editions | ISBN-10 and ISBN-13 checksum/format, canonical ISBN duplicates, inconsistent 978 ISBN pairs | Publisher rights and edition verification |
| Editorial articles | Metadata of published or scheduled articles, publication-date conflicts, SEO summary/title fields | Full article content, spoiler/scheduling boundaries, approvals |
| Editorial media | Missing asset URLs, alt text, absent credits, media count needing rights review | Copyright ownership, licence and attribution terms, whether blank alt is decorative |

The script queries only an explicit allowlist of scalar fields on the five catalogue/editorial models. It deliberately does not query user accounts, private activity, editorial draft bodies or other relations. Missing models/critical fields and row caps are reported as **INCOMPLETE_SCAN**, not as a false pass.

## 1. Install

Download `framewise-m57a-v0.5.7a-catalog-readiness-audit.zip`, then:

```powershell
cd C:\projects\framewise
Expand-Archive `
  "$HOME\Downloads\framewise-m57a-v0.5.7a-catalog-readiness-audit.zip" `
  -DestinationPath "C:\projects\framewise" -Force
```

No `npm install` or migration is needed. Existing `package.json`, `.env`, `package-lock.json` and application files remain untouched. Do not run `db:push`, `migrate dev` or `migrate reset` for this milestone.

## 2. Run the local unit tests

```powershell
node --test scripts/ops/catalog-readiness-core.test.mjs scripts/ops/catalog-readiness-data.test.mjs scripts/ops/catalog-readiness.test.mjs
```

Expected: **15 tests passed**. These tests use fixtures and mocked clients and do not connect to your databases.

## 3. Verify the local database, then run read-only audit

```powershell
npx prisma migrate status
```

Check that the datasource is `framewise` on `127.0.0.1:55432`, with **12 migrations and no pending migrations**. If the Prisma CLI target is different, stop and inspect `.env` before proceeding.

```powershell
node --env-file=.env scripts/ops/catalog-readiness.mjs
```

The command writes two reports to a new **private operating-system temporary folder** and prints their actual paths:

- `catalog-readiness.json`: machine-readable grouped issues and selected record IDs.
- `catalog-readiness.md`: human-readable totals, samples, editorial/rights checklist.

No record updates, deletes or database migrations occur. Only explicit Prisma `findMany` reads are made. The local database guard rejects external hostnames unless `--allow-nonlocal` is explicitly supplied (not needed for this step).

If you want to save reports to a private local folder outside the web root, choose:

```powershell
node --env-file=.env scripts/ops/catalog-readiness.mjs --output "$HOME\Documents\FRAMEWISE\catalog-audit"
```

Do **not** place audit reports under `public/`, `.next/` or a publicly shared folder: they include internal record IDs. Do not paste `DATABASE_URL` into chat.

If the catalogue grows beyond the default **10,000 rows per model**, the report identifies truncation. You can increase the cap for an authorized local audit:

```powershell
node --env-file=.env scripts/ops/catalog-readiness.mjs --max-per-model 20000 --batch-size 250
```

For CI-style enforcement, add `--enforce`. It returns a nonzero exit code on blocking issues or an incomplete scan. Normal report mode exits successfully when a report is generated, even if it finds issues that require fixing.

## 4. Continue existing application regressions (no application code change)

```powershell
npm run typecheck
npm run lint
npm test
npm run ops:test
npm audit
```

The M5.6 baseline targets remain **126 unit tests**, **35 operations passes plus one possible Windows skip**, and **57 Playwright tests**, but those targets require verification in your working tree. This audit overlay adds **15 independent Node tests**, not Vitest/Playwright cases.

## 5. Review the report and decide fixes

1. Start with **AUTOMATED_BLOCKERS** (missing primary identity fields, invalid ISBN, conflicting publication timing).
2. Review duplicate candidates individually; title/year or title/author matches are **not** proof that records must be merged.
3. Triage cover/poster gaps as quality warnings; do not replace missing artwork with unlicensed assets.
4. Validate licensing, required attribution and actual live-page visibility using the separate sign-off checklist.
5. Record responsible editor, reviewer, source contract/link, decision and review date outside the public catalogue.

If the report says `INCOMPLETE_SCAN`, do not infer that the unchecked models are ready. The script intentionally refuses to call an incomplete scan complete.

## What's next in M5.7

The **second slice (M5.7b)** will apply findings to the actual FRAMEWISE application: admin-facing catalogue quality queue, controlled metadata corrections, evidence-based source attribution, editorial pre-publication gates and a retested local/staging build. Implement that slice against the **current repository source**; the source files are not included in this session. The archive here is only the first read-only deliverable and **must not be described as full M5.7 acceptance**.
