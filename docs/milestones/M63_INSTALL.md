# FRAMEWISE M6.3 — Building the approved pages (Step 2.3)

Step 2.3 builds the designs approved on 2026-12-10, in four parts. Each part is checked on
Windows before the next is committed.

| Part | What | Status |
|---|---|---|
| 1 | Look and feel: Dark and Light themes, theme switch, Inter font, new header | done: Windows run passed 2026-12-10 (241 unit, 65 browser tests, build) |
| 2 | Film page | next |
| 3 | Rating flow (desktop and phone) | |
| 4 | Homepage and genre lens, profile badges, "How scores work", Studio critic answers, low-data states | |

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
