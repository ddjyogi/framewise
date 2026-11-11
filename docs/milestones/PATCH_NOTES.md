# FRAMEWISE v0.4.8 patch notes

**Scope**: authenticated accessibility testing and contextual action names. Apply only after v0.4.7b passes acceptance.

- Version bump in `package.json` to 0.4.8; synchronize lockfile using `npm install --package-lock-only`.
- Accessibility markup updates to watchlist, Studio, moderator and admin curation actions.
- One existing E2E assertion changed because it expected the prior ambiguous exact `Remove` button name.
- Adds `e2e/authenticated-accessibility.spec.ts` — two tests, 15 populated signed-in page/viewport audits with JSON evidence, strong route assertions, test-owned fixture cleanup.

**No schema, migrations, API contracts, dependency versions, or entitlement modifications.**

Tests executed in the authoring environment: 27/27 available operations tests and syntactic parsing of all updated TS/TSX source files. The 28th operations test requires a missing original migration directory in the reconstructed authoring source; it is present in the actual user repo and passed in the latest Windows log. Full build, E2E suite and staging rollout are unverified until Windows acceptance.
