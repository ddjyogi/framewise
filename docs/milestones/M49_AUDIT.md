# FRAMEWISE M4.9 — Release assurance audit note

**Accepted baseline:** M4.8 with 87 unit tests, 28 operations tests, 39 browser tests, passing staging smoke and seven successful loopback HTTP performance samples. No public HTTPS or production verification was demonstrated.

## Finding: checksum produced but not re-verified

`scripts/ops/backup-staging.ps1` created a staging `.dump` archive, calculated its SHA-256 digest and recorded it in an adjacent `.sha256` file. The stage deploy pipeline called this backup operation before running Prisma migrations. However, the backup script did not independently stream the saved archive back through the digest and compare against the sidecar. A silently corrupted or truncated artifact could escape the deployment backup gate.

## M4.9 change

The new read-only verifier validates the archive filename and fixed stage directory, refuses symlinks and malformed sidecars, enforces a minimum archive size, streams the file through SHA-256 and uses a constant-time comparison. The backup command fails before migration when the verifier fails. Seven operations tests cover success, tampering, malformed/missing checksums, paths outside staging, truncated backups, symlinks and wiring of the fail-closed deployment gate.

## Evidence scope

Operations tests pass in the assistant's Node 22 environment. Full Next.js TypeScript, ESLint, Vitest, Playwright and Windows PowerShell/Docker staging acceptance is pending the user's own run. SHA-256 validation is not a database restore test, off-host backup verification or proof of protection against an attacker who can replace both files.
