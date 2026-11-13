# FRAMEWISE v0.5.2 patch notes

**From:** v0.5.1 accepted staging. **To:** v0.5.2 Book Discovery & Community.

**Features:** Public book-review feed and search; book reviews on member profiles; helpful voting and private reporting; moderator book-report queue; mobile/desktop axe checks; books included in smoke/performance probes. Existing private bookshelves remain private and hidden reviews remain invisible publicly.

**Database:** One additive migration (`20261112050000_m52_book_community`) adding two tables and a query index. All prior migrations unchanged. No data reset, no new dependencies.

**Acceptance:** 100 unit, 35 operations (1 Windows symlink case may skip), 45 Playwright, successful build and staging migration/smoke. Run `M52_INSTALL.md` in order; do not deploy while a required test fails.
