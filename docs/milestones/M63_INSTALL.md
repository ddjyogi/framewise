# FRAMEWISE M6.3 — Building the approved pages (Step 2.3)

Step 2.3 builds the designs approved on 2026-12-10, in four parts. Each part is checked on
Windows before the next is committed.

| Part | What | Status |
|---|---|---|
| 1 | Look and feel: Dark and Light themes, theme switch, Inter font, new header | done: Windows run passed 2026-12-10 (241 unit, 65 browser tests, build) |
| 2 | Film page | done: Windows run passed 2026-12-10 (276 unit, 72 browser tests, build) |
| 3 | Rating flow (desktop and phone) | done: Windows run passed 2026-12-11 (287 unit, 83 browser tests, build) |
| 4a | Studio critic answers | done: Windows run passed 2026-12-11 (with part 3) |
| 4 | Homepage and genre lens, profile badges, "How scores work", low-data states | |

## Security update: Next.js 15.5.29 (between parts 2 and 3) — done: Windows run passed 2026-12-10

**What and why.** Next.js 15.5.28 has three published security advisories that affect the live
site: an image-optimiser SVG bypass, HttpOnly cookie exposure on Edge routes, and response
injection when self-hosting. 15.5.29 is the patch release that fixes them, with no new features.
In the same update:

| Package | From | To | Why |
|---|---|---|---|
| `next`, `eslint-config-next` (and `@next/*`) | 15.5.28 | 15.5.29 | the three advisories above |
| `cross-spawn` (test and lint tools only) | 7.0.6 | 7.1.2 | command-injection advisories on Windows |
| `minimatch` under `@typescript-eslint/typescript-estree` (lint only) | 11.0.1 | 11.0.12 | the existing override in `package.json` pinned a version that now has advisories |

**Left on purpose:** `effect`, which the Prisma command-line tool pins exactly at 3.21.0. Its
advisory is a slow-regex problem in a part no visitor input reaches. Forcing a newer version
under Prisma could break migrations, and `npm audit fix --force` would *downgrade* Prisma. It
clears when Prisma ships a patch; `npm audit` will keep listing it until then.

### Steps

Stop `npm run dev` first. On Windows, the running server locks Next.js's files.

```powershell
cd C:\projects\framewise
npm install
npm update cross-spawn
npm audit
```

`package.json` already has the new versions; `npm install` brings `package-lock.json` in line.
`npm audit` should now list only `effect` (through `@prisma/config` and `prisma`).

Then the usual checks:

```powershell
npm run typecheck
npm test
npm run ops:test
.\scripts\prepare-e2e.ps1
npm run test:e2e
npm run build
```

Expected: unit tests **276 passed**; ops tests **35 passed, 1 skipped**; browser tests
**72 passed**; the build header shows **Next.js 15.5.29**.

## Part 1 — themes, font and header

**Starting baseline:** v0.6.2 (`8551441`), 14 migrations. **No migration in this part.**

### What changed, in plain words

| Piece | What it does | Where |
|---|---|---|
| Two themes | Dark is the default for everyone, whatever their device setting. Light is a choice. The server writes `data-theme` on the page, so it arrives in the right theme with no flash. The old "follow the device setting" rule is gone. | `src/app/theme.css`, `src/app/layout.tsx` |
| Colour tokens | Every colour comes from one set of tokens per theme. Fixed colours left over in the older styles were replaced, so every existing page reads well in both themes. A test reads the real tokens and checks contrast: text at least 4.5:1, field borders and focus rings at least 3:1. | `src/app/theme.css`, `src/app/globals.css`, `src/lib/theme-contrast.test.ts` |
| Theme switch | A sun or moon button in the header switches in one tap. The account menu has a Theme section showing Dark (Default) or Light. Both are plain forms, so they work before the page's scripts load. Members' choice is saved to their account and follows them to every device; every browser also keeps it in a cookie. | `src/components/theme-controls.tsx`, `src/app/theme-actions.ts` |
| Header | Always dark, as approved: the new FRAMEWISE mark, Films and Critic reviews (plus Books while books are switched on, and Library when signed in), search with the `/` shortcut, the theme switch, and the account menu. Phone tabs read Home, Films, Critics, and Library or Join. | `src/components/site-header.tsx`, `src/lib/site-nav.ts` |
| Inter font | Served from FRAMEWISE itself (the `@fontsource-variable/inter` package), not from Google, so it fits the security policy and sends nothing about visitors to a third party. | `package.json`, `src/app/layout.tsx` |
| Fewer queries | The signed-in user is loaded with their theme, so choosing the theme adds no database query per page. | `src/lib/auth.ts`, `src/lib/theme-server.ts` |

Not in part 1, on purpose: the header's **Rate a film** button arrives with the rating flow
(part 3), and there is no **Members** link yet because there is no members page to link to.

### 1. Install the new package

Stop `npm run dev`, then in PowerShell:

```powershell
cd C:\projects\framewise
npm install
```

The only new package is `@fontsource-variable/inter` 5.3.1 (SIL Open Font License); the
lock file already lists it. No database change, so no backup or migration is needed for this part.

### 2. Run the checks

```powershell
npm run typecheck
npm test
npm run ops:test
.\scripts\prepare-e2e.ps1
npm run test:e2e
npm run build
```

Expected: unit tests **241 passed** (was 180: the contrast checks and the new header labels);
ops tests **35 passed, 1 skipped** on Windows; browser tests **65 passed** (was 57: the new
`e2e/themes.spec.ts` adds 8, including WCAG scans of public and signed-in pages in both themes);
build succeeds.

### 3. Look at it

```powershell
npm run dev
```

Open http://localhost:3000. Check:

1. It opens in Dark, even if Windows is set to light mode.
2. The sun button switches to Light at once; reload and it stays Light.
3. Signed in, the account menu shows **Theme** with a tick on the current choice.
4. Sign in on a second browser: your account's choice follows you.
5. The header stays dark in both themes.

## Part 2 — the film page

**Starting baseline:** part 1 (`b5513ec`). **No migration and no new package in this part.**

### What changed, in plain words

| Piece | What it does | Where |
|---|---|---|
| Hero | The film's still across the full width (a dark frame when there is none), the genres, the title in light capitals, the director and the story. The **FRAMEWISE score ring** with where the number comes from ("Critic 8 · Members 7.4 from 1,240 ratings"), or what it still needs. Buttons: Rate it (jumps to your rating for now; the one-tap flow is part 3), Watchlist, and Trailer when TMDB has one. | `src/app/movies/[slug]/page.tsx`, `src/components/film/score-ring.tsx` |
| Side column | Poster, the critic's and the members' scores, and the film's facts: director, year, runtime ("3 h 34 min"), language and country by name, and the genre it is judged as. | same page |
| The critic's verdict | The newest critic review's headline and opening, the critic with the FRAMEWISE critic badge, and "Read the full critique". If there is none, one plain line says so. | same page |
| What people think | The summary sentence, the "met or beat expectations" line, and **Loved / Divided / Didn't land** columns: each topic with its numbers, a member's quote (never a spoiler note) and whether the critic agrees. Topics answered only by the critic are labelled as the critic's. "See the full breakdown" opens a bar for every topic. Films with several genres get "Judge it as" links. With too few answers it says "Too early to tell" instead of showing empty boxes. | `src/components/film/film-key-points.tsx` |
| Reviews | Members and Critic tabs (links, so they work without scripts and can be shared). Badge holders first, then the most helpful, then the newest; ten at a time with "Show more". Each review shows the member's avatar, badges, their score and up to three topics they loved or missed. Spoilers stay under a blur until tapped. Helpful and Report work as before. | `src/components/film/film-reviews.tsx`, `src/lib/film-page-data.ts` |
| More verdicts | The three newest critic reviews of other films, with their score and what members loved and missed. Shown only when there are some. | `src/components/film/more-verdicts.tsx` |
| Kept | Your rating and review forms (until part 3), cast, "More films like this" with Compare links, the TMDB credit. | same page |
| Shared pieces | Badge chips (icon plus name, never colour alone), member avatars (their picture, or their initial on a colour of their own), and the plain wording helpers, all unit-tested. Badge and chip colours are in both themes and in the contrast test. | `src/components/badge-chips.tsx`, `src/components/member-avatar.tsx`, `src/lib/film-page.ts` |

Two older browser tests were updated because the page now shows the scores as "Critic" and
"Members" instead of "FRAMEWISE editorial ·" and "FRAMEWISE community ·", and the reviews heading
became tabs: `e2e/member-journey.spec.ts` and `e2e/editorial-workflow.spec.ts`.

### Run the checks

Stop `npm run dev`, then:

```powershell
cd C:\projects\framewise
npm run typecheck
npm test
.\scripts\prepare-e2e.ps1
npm run test:e2e
npm run build
```

Expected: unit tests **276 passed** (was 241); browser tests **72 passed** (was 65: the new
`e2e/film-page.spec.ts` adds 7, including WCAG scans of a busy film page in both themes on
desktop and phone); build succeeds. `npm run ops:test` is unchanged (35 passed, 1 skipped).

### Look at it

`npm run dev`, then open a film that has ratings and reviews, in Dark and in Light, on a wide
window and a narrow one. Try "See the full breakdown", the Critic tab, a spoiler, and a film
nobody has rated yet.

## Part 3 — the rating flow

**Starting baseline:** `4ad95ab` (part 2, the Next.js update and the GitHub checks). **No migration
and no new package in this part.**

### What changed, in plain words

| Piece | What it does | Where |
|---|---|---|
| The flow | Its own address, `/movies/<film>/rate`, drawn as the approved card over the blurred film still (a bottom sheet on phones). Every step is a plain form, so it works before the page's scripts load; Back, reload and Close behave as expected. Visitors are sent to sign in. | `src/app/movies/[slug]/rate/page.tsx`, `src/app/rate-actions.ts` |
| 1. How was it? | Tap 1–10; the word for it appears ("8 · Very good") by style rules alone; **Save my rating** is a complete rating. | same |
| 2. Your 8 is in. | The offer: answer the quick questions, write a review, or "Not now". Films with several genres get "Judge it as" (saved as the rating's lens). | same |
| 3. One question at a time | The lens's questions with progress dots: Loved it / Mixed / Didn't work, an optional one-line note (140 characters) with a spoiler tick box, Skip or Next. "Next" with nothing chosen moves on like Skip. Earlier answers and notes are filled in when you come back. | same |
| Last question (**new, not in the approved design**) | "How did it compare with what you expected?" Better / About what I expected / Worse. The film page's "met or beat expectations" line needs it. | `src/lib/rate-flow.ts` |
| 4. Your answers are live. | Your answers as chips, and a ring showing the badge you are closest to with how many steps are left ("5 more reviews and you earn Reviewer · 5."). | same |
| Rate a film (header) | For signed-in members on wide screens: "Which film did you watch?" with search, your unrated watchlist and recently added films. | `src/app/rate/page.tsx`, `src/components/site-header.tsx` |
| Film page | "Rate it" opens the flow ("You rated it 8 · Change" once rated). The old score drop-down is gone: "Your rating and review" now shows your score, your answers and links to change them; the review form stays. | `src/app/movies/[slug]/page.tsx` |
| Header fit | The search box shrinks first when the header is full; below 1280 px the handle beside the avatar is hidden visually (still spoken as "Account menu for @handle", which also fixes the old screen-reader name below 1080 px); "Rate a film" hides below 1080 px. Checked for an admin with a long handle from 800 to 1600 px. | `src/app/theme.css` |

`e2e/member-journey.spec.ts` now rates through the flow instead of the old drop-down.

### Run the checks

Stop `npm run dev`, then:

```powershell
cd C:\projects\framewise
npm run typecheck
npm test
.\scripts\prepare-e2e.ps1
npm run test:e2e
npm run build
```

Expected: unit tests **287 passed** (was 276); browser tests **78 passed** (was 72: the new
`e2e/rate-flow.spec.ts` adds 6, including the whole flow with scripts off and WCAG scans of every
step in both themes on desktop and phone); build succeeds and lists `/movies/[slug]/rate` and `/rate`.

### Look at it

`npm run dev`, sign in, then rate a film from its page and another from **Rate a film** in the
header. Try a film with two genres, skip a question, come back to edit, and do it on a narrow window.

## Part 4a — critic answers in Studio

**Starting baseline:** part 3. **No migration and no new package**: the table, the save action and
its checks already existed from M6.2; this adds the screen.

### What changed, in plain words

| Piece | What it does | Where |
|---|---|---|
| Your answers for the film page | In the Studio editor, for a critic review of a film: the film's genre questions, each with Loved it / Mixed / Didn't work / Leave out, and an optional one-line note (140 characters, kept only with an answer). One **Save answers** button. A plain form, so it works before the page's scripts load. | `src/components/critic-answers.tsx`, `src/app/studio/articles/[id]/page.tsx` |
| Judge it as | Films with several genres get links to switch the questions. Topics two genres share (Story, Performances) keep their answer; before saving, a note names the answers the new genre doesn't ask about and that saving removes. | same |
| Who can change them | Only the author, and only while the review is a draft or has changes requested (the same rule as the text). Editors, and the author once it is submitted, see the answers read-only, in the genre's order. | same; rule in `src/app/studio/actions.ts` |
| On the film page | Nothing shows until the review is published. Then a topic with too few member answers is grouped by the critic's answer and labelled "Critic: loved", with the critic's note; other topics say whether the critic agrees. Every save is in the review's audit events. | `src/lib/key-points-data.ts` (unchanged) |

### Test timing fixes (after Yogi's run on 2026-12-11)

Three browser tests failed on Windows because the development test server answered slowly, not
because a page was wrong: the traces show the server's reply still pending when the 5-second wait
ran out (the first visit to `/rate`, and two sign-ups), and the editorial workflow test (about 25
page loads) passed its 60-second limit. Now: every sign-up and sign-in helper waits up to 20 seconds
for the redirect (as the newer tests already did), the Rate a film test waits up to 30 seconds for
`/rate` to compile on its first visit, and the editorial workflow test has 120 seconds. No page code changed.

### Run the checks

Same commands as part 3. Expected: unit tests **287 passed** (unchanged: the save rules were already
tested); browser tests **83 passed** (was 78: the new `e2e/critic-answers.spec.ts` adds 5: saving and
what the film page shows before and after publishing, switching genre, the editor's read-only view,
and WCAG scans in both themes on desktop and phone); build succeeds.

### Look at it

`npm run dev`, sign in as a contributor, open a draft review of a film with two genres in Studio,
answer a few questions, switch genre, save, then publish it through the usual workflow and open the
film page.
