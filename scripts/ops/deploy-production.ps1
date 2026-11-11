# Production must be intentionally approved. No automatic data rollback.
param([switch]$Apply, [switch]$BackupVerified)
$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
Set-Location $root
& node scripts/ops/check-deployment-env.mjs .env.production production
if ($LASTEXITCODE -ne 0) { throw "Production preflight rejected the environment" }
& node scripts/ops/verify-migrations.mjs
if ($LASTEXITCODE -ne 0) { throw "Incomplete Prisma migration history" }
& docker compose -f compose.production.yml --env-file .env.production config --quiet
if ($LASTEXITCODE -ne 0) { throw "Invalid production Compose configuration" }
if (-not $Apply) {
  Write-Host "PRODUCTION DRY RUN ONLY. No database or service changes were made."
  Write-Host "Confirm external TLS reverse proxy, managed PostgreSQL snapshots/PITR and staging acceptance."
  Write-Host "To release intentionally: .\scripts\ops\deploy-production.ps1 -Apply -BackupVerified"
  exit 0
}
if (-not $BackupVerified) { throw "Production migration requires -BackupVerified after independently verifying a restorable managed database snapshot" }
& docker compose -f compose.production.yml --env-file .env.production build app migrate
if ($LASTEXITCODE -ne 0) { throw "Production image build failed" }
# Explicit one-shot migration. Never run prisma migrate dev/db push against production.
& docker compose -f compose.production.yml --env-file .env.production run --rm migrate
if ($LASTEXITCODE -ne 0) { throw "Production migration failed; do NOT start a new application release" }
& docker compose -f compose.production.yml --env-file .env.production up -d --wait app
if ($LASTEXITCODE -ne 0) { throw "New production container failed readiness check" }
$portLine = Get-Content ".env.production" | Where-Object { $_ -match '^\s*PRODUCTION_HOST_PORT\s*=' } | Select-Object -Last 1
$port = if ($portLine) { ($portLine -replace '^\s*PRODUCTION_HOST_PORT\s*=\s*', '').Trim().Trim('"').Trim("'") } else { "3204" }
if ($port -notmatch '^[0-9]{2,5}$' -or [int]$port -gt 65535 -or [int]$port -lt 1024) { throw "Invalid localhost deployment port" }
& node scripts/ops/smoke.mjs "http://127.0.0.1:$port" --expect-production
if ($LASTEXITCODE -ne 0) { throw "Local production smoke failed" }
Write-Host "Loopback verification passed. Also run HTTPS smoke against the real domain and inspect logs/metrics before declaring release complete."
