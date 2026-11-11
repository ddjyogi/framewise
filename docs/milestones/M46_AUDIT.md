# M4.6 compliance and accessibility checkpoint

Scope is limited to code-level hygiene and repeatable regression checks. This is **not** an assertion of public-launch readiness.

| Check | Finding | Treatment |
| --- | --- | --- |
| TMDB credit | Required notice existed, but About page explicitly lacked the logo. | Add original TMDB-source SVG via Wikimedia archive with credit and prescribed notice; verify current approved status before launch. |
| Auth error announcements | The two authentication forms showed errors visually without `role="alert"`. | Add live/announced error markup and explicit `aria-describedby` links. |
| Accessible regression | Existing Playwright coverage targeted skip nav, mobile and keyboard scroll; not form-name scans or attribution. | Add three focused browser tests for attribution and key semantics. |
| Logo delivery | Asset cannot be bundled because the official asset download is unavailable to this build environment. | Reference the unmodified 2020 logo SVG from Wikimedia with provenance; manual network/visual verification required. |
| Contrast, screen readers | Unmeasured. | Require full manual and automated WCAG audit in production-like browser environment. |
| API licensing | Unverified for FRAMEWISE's ultimate business model. | Recheck TMDB API usage and commercial conditions before public launch. |

**TMDB official guidance (checked 2026-11-08):** https://developer.themoviedb.org/docs/faq and https://www.themoviedb.org/about/logos-attribution. The official FAQ requires approved logo and disclaimer inside About/Credits, with no implication of endorsement.

**Provenance of archived logo:** https://commons.wikimedia.org/wiki/File:Tmdb.new.logo.svg links the source to TMDB's original `blue_square_2` asset (2020), credits Travis Bell and describes CC BY-SA 4.0 terms. The current official TMDB logos page could not be verified from the tooling environment; the manual current-logo check is a gate.
