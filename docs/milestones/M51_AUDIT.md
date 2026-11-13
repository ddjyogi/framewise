# FRAMEWISE M5.1 — Acceptance audit and known limitations

## Release boundaries
- Baseline M5.0b: all 91 unit tests, 41 E2E, 34 executed ops cases and guarded staging had passed.
- M5.1 extends metadata fields only; no changes to users, movies, review visibility, rating moderation, session handling, existing edition identifiers, or previous migrations.
- New migration adds **nullable** `Book.coverId`, `BookEdition.publicationDate`, `BookEdition.pageCount` and `BookEdition.metadataSource`; no existing values are replaced.
- A lookup never writes to the database. Admin must submit the reviewed catalogue form through existing authenticated/rate-limited `createBook` server action.
- Work uniqueness still uses normalized title + authors and edition ISBN uniqueness remains a database constraint. No automatic merge of differently spelled work identities; curator-assisted merges remain later scope.

## Tests to verify on Windows
- 6 new unit tests: ISBN-10 normalization, persisted edition attributes/provenance conditions, exact-match source lookup, malformed source rejection, verified edition merge, and cross-edition rejection.
- 1 new Playwright test: existing ISBN is shown locally without requesting external metadata; invalid ISBN never reaches provider; manual ISBN-10 becomes ISBN-13 and can be searched publicly; publisher/date/language/page count round-trip; duplicate ISBN cannot create another work. Uses the isolated test database and cleans up books created by the test.
- Existing 41 Playwright tests must remain green (new target 42/42).
- Full `tsc`, ESLint, Prisma Client generation, unit tests, production build, operations tests, audit and guarded staging smoke must pass.

## Metadata fidelity and attribution
- Open Library search results identify candidate works; **exact normalized ISBN** is required in search results, not a title similarity match.
- Edition data is used only if `isbn_13` or `isbn_10` matches the ISBN under review. Date/language/page count/covers are accepted only from that edition or are left absent; if edition request fails, work-level cover and author/title suggestions remain available.
- The provider's subjects are **not** silently treated as genres. No third-party synopsis is imported; the admin supplies a rights-cleared summary.
- Metadata originally retrieved from Open Library is attributed on the edition. Cover URLs originate from a validated numeric ID on Open Library's cover host, not from arbitrary user-controlled URLs.
- If a book already exists, attaching an ISBN **does not overwrite** its title, author names, description, genres or cover.

## Explicit future work
- Cover rights and source license review; wider metadata providers and low-volume operational monitoring; edition-by-edition curator controls, publisher/author entity normalization, public book discovery enhancement, profile and editorial parity.
- Automated accessibility coverage is inherited from M4.7/M4.8 for film/member/editorial screens; the new book-admin lookup flow requires separate manual accessibility checking and can receive a dedicated axe audit in M5.2.
