# FRAMEWISE M3.3a — Security E2E registration fixture fix

This patch fixes two browser tests that used invalid user handles. `randomUUID().slice(0, 10)` includes a UUID hyphen in position 9. FRAMEWISE correctly rejects handles containing a hyphen (`[A-Za-z0-9_]{3,24}`). Both test cases therefore stopped at `/signup` before exercising session revocation.

In `e2e/security-baseline.spec.ts`, the two registration IDs now use `randomUUID().replaceAll("-", "").slice(0, 10)`.

## Scope
- One E2E test file changed.
- No app code, schema, migration, .env, or dependencies changed.
- No database reset or npm install needed.

## Install
From PowerShell, in `C:\projects\framewise`:

```powershell
Expand-Archive `
  "$HOME\Downloads\framewise-m33-v0.3.3a-test-fix.zip" `
  -DestinationPath "C:\projects\framewise" -Force
```

## Targeted validation

```powershell
npx playwright test e2e/security-baseline.spec.ts
npm run test:e2e
```

Expected: security-baseline 4/4, full Playwright 15/15 if there are no additional defects.

**Note:** Actual runtime validation is required on Windows. If either test fails again, inspect the reported redirect URL, the form validation message, or the Playwright trace before modifying authentication behavior.
