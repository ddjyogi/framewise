# M4.7 — Accessibility findings and verification plan

## Verified source-level findings addressed

1. **Catalogue search accessible name:** A wrapping label visibly reads “Movie, cast, or story,” but `aria-label="Search film catalogue"` replaced that text for assistive technology. The updated accessible name contains both phrases, making the displayed text discoverable and preserving the existing search intent.
2. **Film comparison checkbox accessible name:** A wrapping label displays “Add to comparison,” but the checkbox's `aria-label` omitted those visible words. The updated accessible name is “Compare <movie title> — Add to comparison.” This preserves unique per-film identity and includes the visible text.
3. **Moderator controls:** The per-review reason `<input>` and action `<select>` relied on placeholder or choice text without explicit labels. Both now have visible associated labels. Existing server action names and values are unchanged.

These are code-inspection observations, not claims that a browser-based WCAG sweep has already passed.

## Automated regression coverage

Playwright now imports `@axe-core/playwright@4.14.0` and checks WCAG 2.0/2.1/2.2 A/AA tagged rules. Coverage on desktop: homepage, movies, genres, discover, world discover, editorial list, authors, compare, about, login, signup, login error, signup error. Mobile 360px: homepage, movies, editorial list, compare. The test writes an attached JSON report with all violations, affected nodes, counts of incomplete rules and passed rules. Any identified A/AA violation fails the test; none are allowlisted or silenced.

## Known remaining work

- Audits need to run with a real browser and seeded, isolated `framewise_test`. The authoring environment cannot run npm-connected Chromium/Prisma flows.
- Automated results require human triage; axe reports can contain inconclusive/incomplete checks and do not cover all WCAG success criteria.
- Audit authenticated member/moderator/editor interfaces with authenticated browser states in a subsequent pass, together with screen-reader and high-zoom tests.
- Independently confirm TMDB's current approved logo, attribution and licensing for intended use before launch.
- Complete HTTPS-auth validation at a trusted domain before production release.
