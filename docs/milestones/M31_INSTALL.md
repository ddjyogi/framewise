# FRAMEWISE M3.1 (v0.3.1) — Rich editorial authoring

This is an **additive source patch** for a working FRAMEWISE v0.3.0 project in **`C:\projects\framewise`**. It retains all existing film, member, editorial and audit IDs, ratings, reviews, watchlists, article workflow states, and TMDB credentials.

## New capabilities

- Markdown writing toolbar and optional live preview; public articles and private previews render the **same safe Markdown subset**. Existing plain-text articles remain readable.
- Headings, paragraphs, bold, italics, lists, blockquotes, inline code, HTTPS links, and `[media:RECORD_ID]` references. **No raw HTML execution**.
- Draft-only **remote media reference library**: approved HTTPS images, YouTube videos, alternative text, captions and credits. References cannot be modified after creation. No binary file uploads or cloud storage are included in M3.1.
- Article cover, alt text, credit, optional SEO title and search description. Public pages expose article Open Graph/Twitter metadata; canonical URLs require the optional public origin.
- Private author/editor preview at `/studio/articles/[id]/preview` with noindex metadata.
- Contributor profiles at `/studio/profile` and public `/authors/[handle]` profiles showing published work only.
- More usable UTC schedule entry and audited rescheduling of future-scheduled articles. Already-live articles cannot be rescheduled through the new action.
- New unit tests and browser tests covering the new capabilities and regressions.

## 1. Back up before installing

Stop any running FRAMEWISE server (`Ctrl+C`). Run in PowerShell:

```powershell
cd C:\projects\framewise

# Optional: safeguard your edited source files.
Copy-Item -Path '.\src' -Destination "$HOME\Downloads\framewise-src-before-m31" -Recurse -Force

# Binary-safe PostgreSQL backup inside the container, then copy it out.
$dbContainer = (docker compose ps -q db).Trim()
if (-not $dbContainer) { throw 'The FRAMEWISE database container is not running.' }
docker compose exec -T db pg_dump -U framewise -d framewise -Fc -f /tmp/framewise-before-m31.dump
if ($LASTEXITCODE -ne 0) { throw 'Database backup failed.' }
docker cp "${dbContainer}:/tmp/framewise-before-m31.dump" "$HOME\Downloads\framewise-before-m31.dump"
if ($LASTEXITCODE -ne 0) { throw 'Could not copy database backup.' }
```

The SQL migration adds only nullable fields and a new `EditorialMedia` table and enum. It does not delete or replace existing articles or activity. Nevertheless, **stop immediately if Prisma asks to reset your main database**.

## 2. Apply the patch

Download `framewise-m31-v0.3.1-patch.zip` to your Downloads folder; then run:

```powershell
cd C:\projects\framewise
Expand-Archive `
  "$HOME\Downloads\framewise-m31-v0.3.1-patch.zip" `
  -DestinationPath "C:\projects\framewise" -Force

npm install
.\node_modules\.bin\prisma.cmd validate
.\node_modules\.bin\prisma.cmd generate
.\node_modules\.bin\prisma.cmd migrate dev
```

**Important:** this patch does not include `.env`, Docker configuration, previous migrations, or database files. It does **not** require re-seeding your main database. Use the pinned local Prisma command; do not install an unrelated Prisma release with `npx`.

## 3. Optional media and SEO environment configuration

Existing `.env` works; no new secret is required. You may optionally add:

```dotenv
# Set only when you have a deployed HTTPS site; otherwise omit.
FRAMEWISE_PUBLIC_SITE_URL="https://your-domain.example"

# Exact additional owned/authorized CDN hosts, comma-separated, optional.
# Built-in approved hosts: image.tmdb.org, images.unsplash.com, upload.wikimedia.org
FRAMEWISE_IMAGE_HOSTS="media.your-domain.example"
```

When adding a custom CDN, restart Next.js. FRAMEWISE limits image sources to approved HTTPS hosts and YouTube video sources to privacy-enhanced embeds. URLs alone do **not** grant image distribution rights: use images and videos you are authorized to publish. The existing TMDB attribution must remain visible.

## 4. Validate

```powershell
cd C:\projects\framewise
npm run typecheck
npm run lint
npm test
.\scripts\prepare-e2e.ps1
npm run test:e2e
npm run build
npm run dev
```

**Expected suite sizes:** 40 Vitest unit tests (previously 29, plus 11 added) and 11 Playwright tests (previously 9, plus 2 added). The browser tests use the dedicated `framewise_test` database on port 3103 and should never reset the main database.

The full build and end-to-end suite **could not be executed in the packaging environment**, because npm registry access was unavailable. All 67 TypeScript/TSX source files were syntax-checked; local TypeScript import paths were checked; and focused media parser checks were run. Your Windows results are the final acceptance gate.

## 5. Manual acceptance sequence

1. Open `http://localhost:3003/studio`. Under an ADMIN/CONTRIBUTOR account, choose **Edit author profile**; add a name and biography.
2. Create a draft. Use the formatting toolbar, then **Preview formatting**. Save as usual.
3. On the article workspace, attach an approved hosted image or a YouTube link with descriptive text. Click **Insert into article** to add the `[media:id]` token, then **Save draft changes**.
4. Open **Preview saved version**. Verify draft content stays private (`/reviews/[slug]` must return 404 until published).
5. As the author, submit the draft; as a separate EDITOR, approve and publish it. Verify public formatting, the separate editorial score, author link, cover, and SEO metadata.
6. Publish another approved story for a future UTC date; then use **Update schedule**. Verify the story stays private until the scheduled time and an audit event is recorded.
7. Recheck a previously published M3 article with plain-text body; it must still render correctly.

## Limitations and release safeguards

- This is a **Markdown-based authoring experience**, not a fully WYSIWYG block editor. The formatting toolbar inserts Markdown tokens.
- Media management is **external URL references only**; uploaded image files, image cropping, transcoding, licensing records, and storage lifecycle management require a future DAM/storage milestone.
- Content revisions retain Markdown and SEO/cover fields. Media references remain immutable and article-scoped; deleting media is intentionally omitted so old revisions are not broken.
- Only contributors, editors, and admins can author; only editors/admins can approve/publish under the existing M3 authorization policy.
- The outstanding npm audit vulnerabilities, earlier reported as **14 (including two critical)**, still need controlled remediation **before public deployment**. Do not run `npm audit fix --force` blindly.
