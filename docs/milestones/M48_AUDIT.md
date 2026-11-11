# M4.8 — Authenticated accessibility audit scope

## Why this milestone

M4.7 added a passing automated WCAG A/AA gate for public pages. It does not cover private pages after sign-in or role-specific editorial/administrative workspaces. Empty-state browser scans also miss controls visible only when actual data exists.

## UI source changes

- **Watchlist**: "Mark as watched", "Move to Want to watch", "Save note" and "Remove" action buttons include the film title in their accessible name. Visible button text is included verbatim to satisfy label-in-name rules.
- **Editorial Studio**: repeated "Open" links include the article headline.
- **Admin curation**: repeated "Feature film" and "Remove pick" buttons include the movie title.
- **Moderation**: repeated review action and report resolution/dismissal buttons include the movie title and author's handle. Visible text remains in each accessible name.
- **Existing test compatibility**: the single-film watchlist deletion E2E locator was updated to assert its new full, meaningful accessible name rather than expect the ambiguous exact name "Remove".

## New automated checks

Two tests in `e2e/authenticated-accessibility.spec.ts`:

1. Member signed-in routes with **two saved movies, two ratings, two reviews**: `/me`, `/me/profile`, `/me/ratings`, `/me/reviews`, `/watchlist` at 1280 px; `/me`, `/watchlist` at 360 px. Explicit checks confirm film-specific action names.
2. Administrator/editor signed-in routes with a **review, open community report and draft article**: `/admin/curation`, `/admin/moderation`, `/admin/catalog`, `/studio`, `/studio/new`, `/studio/profile`, `/studio/articles/[id]` at 1280 px and `/admin/moderation` at 360 px. Explicit checks verify descriptive moderation and article-opening action names.

Total: **15 authenticated route × viewport combinations** in addition to M4.7's 17 public checks.

Every route is required to load with HTTP 200 and a visible main landmark. Axe scans retain every flagged WCAG A/AA rule, affected nodes, incomplete count and passed rule count in `axe-authenticated-audit.json`. Any violation fails the test; nothing is silently suppressed.

## Explicitly not yet done

The authoring environment cannot execute the Windows-hosted Playwright/Prisma browser tests, so these tests may reveal additional genuine issues. If they fail, fix source markup/UI behavior and rerun rather than treating them as an accepted regression. Also conduct a manual accessibility audit and verify deployed HTTPS and TMDB permissions separately before public launch.
