# FRAMEWISE — initial launch-quality source audit (2026-11-08)

**Baseline:** v0.4.4 with M4.4a navigation-test fix. Source reconstructed from its released patch archives. This is a source audit, **not** a visual browser audit, external penetration test, WCAG conformance assessment, or real-user performance measurement.

## Acceptance evidence provided by Windows

- 85/85 unit; 28/28 operations; 27/27 browser tests passed.
- Typecheck, ESLint, production build and `npm audit` (zero vulnerabilities) passed.
- Staging healthy; eight migrations recorded; staging backup and smoke checks passed.
- Local loopback timings for seven pages were all HTTP 200, 54–269ms total. These measurements are not LCP, INP or CLS, and no production SLO has been established.

## Confirmed source findings

| Priority | Finding | Evidence | Treatment |
|---|---|---|---|
| P1 | Spoiler-marked editorial excerpts could appear on homepage and detail hero, and in article metadata description. | `src/app/page.tsx` rendered `article.excerpt` unconditionally; `src/app/reviews/[slug]/page.tsx` used `article.excerpt` and `seoDescription` even for spoiler-marked articles. | M4.5 masks teaser, detail intro and metadata; regression coverage added. |
| P2 | Horizontal comparison table was not a keyboard-focusable region. | `src/app/compare/page.tsx` contained a plain overflow-scrolling `div.compareTableScroller` with no tabindex or accessible region label. | M4.5 labels the region, adds keyboard focus and scrolling instructions. |
| Launch blocker | TMDB-approved logo attribution is still explicitly called out as missing in the About page. | `src/app/about/page.tsx` says to obtain and place the approved logo and confirm licence before public launch. | Obtain official asset and verify applicable TMDB licence/attribution before public launch; do not fabricate or generate a replacement logo. |
| Launch gate | Browser authentication under trusted HTTPS not yet validated. | Existing staging only bound to loopback; HTTPS staging deferred until a real owned domain/host is available. | Keep staging private, complete secure-cookie tests once trusted HTTPS infrastructure is available. |
| Coverage gap | Real-browser performance and WCAG audit not performed here. | M4.4 diagnostic captures server response timing and HTML transfer sizes only, and Playwright coverage is limited. | Conduct reproducible Lighthouse/Core Web Vitals and assistive-tech audits on deployed, permitted test endpoints before public launch. |

## Recommended manual quality audit, still outstanding

- Test at 320, 375, 768, 1024, and 1440px widths across homepage, catalogue, film detail, comparison, review index/detail, writers, profile, watchlist, sign-in and Studio.
- Inspect visible focus, keyboard traversal, escape/return behavior, target sizes, form errors, screen-reader labels and text resizing to 200% (or more).
- Test on mobile Safari and Chrome, and with at least one screen reader.
- Audit real browser LCP, INP and CLS using Lighthouse plus browser and real-user data when available. Compare cold and warm runs, with representative data.
- Check empty states, offline/retry behavior, slow response, missing TMDB images, and broken external links.
- Confirm all copyright, imagery, attribution, privacy, community moderation and report-abuse processes for a public launch.

## Scope limitation

Source inspection can identify code-level risks, but cannot establish visual polish, full WCAG compliance, reliable Core Web Vitals, infrastructure readiness, or legal compliance. Do not treat M4.5 acceptance as public-production launch approval.
