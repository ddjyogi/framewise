# Build, backup, migrate and boot isolated staging (no changes to dev stack).
$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
Set-Location $root
if (-not (Test-Path ".env.staging")) { throw "Copy deploy/staging.env.example to .env.staging and set real independent secrets" }
& node scripts/ops/check-deployment-env.mjs .env.staging staging
if ($LASTEXITCODE -ne 0) { throw "Staging preflight failed" }
& node scripts/ops/verify-migrations.mjs
if ($LASTEXITCODE -ne 0) { throw "Incomplete Prisma migration history" }
& docker compose -f compose.staging.yml --env-file .env.staging config --quiet
if ($LASTEXITCODE -ne 0) { throw "Invalid Compose configuration" }
& docker compose -f compose.staging.yml --env-file .env.staging build app migrate
if ($LASTEXITCODE -ne 0) { throw "Build failed; database unchanged" }
& docker compose -f compose.staging.yml --env-file .env.staging up -d --wait db
if ($LASTEXITCODE -ne 0) { throw "Staging database unhealthy" }
& (Join-Path $PSScriptRoot 'backup-staging.ps1')
if ($LASTEXITCODE -ne 0) { throw "Backup failed; deployment aborted" }
& docker compose -f compose.staging.yml --env-file .env.staging run --rm migrate
if ($LASTEXITCODE -ne 0) { throw "Migration failed; inspect status and backup before retry" }
& docker compose -f compose.staging.yml --env-file .env.staging up -d --wait app
if ($LASTEXITCODE -ne 0) { throw "Staging app failed readiness checks" }
$portLine = Get-Content ".env.staging" | Where-Object { $_ -match '^\s*STAGING_HOST_PORT\s*=' } | Select-Object -Last 1
$port = if ($portLine) { ($portLine -replace '^\s*STAGING_HOST_PORT\s*=\s*', '').Trim().Trim('"').Trim("'") } else { "3203" }
if ($port -notmatch '^[0-9]{2,5}$' -or [int]$port -gt 65535 -or [int]$port -lt 1024) { throw "Invalid localhost deployment port" }
& node scripts/ops/smoke.mjs "http://127.0.0.1:$port" --expect-production
if ($LASTEXITCODE -ne 0) { throw "Staging smoke test failed" }
Write-Host "STAGING deployment passed loopback smoke checks; validate login and cookies through trusted HTTPS before promotion."
