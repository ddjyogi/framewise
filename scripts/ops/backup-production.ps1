# Optional logical production backup. Requires managed PostgreSQL connectivity.
# This is NOT a substitute for verified managed snapshots/PITR.
param([switch]$ConfirmProduction)
$ErrorActionPreference = "Stop"
if (-not $ConfirmProduction) { throw "Required: -ConfirmProduction (read deployment guide first)" }
$root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
Set-Location $root
& node scripts/ops/check-deployment-env.mjs .env.production production
if ($LASTEXITCODE -ne 0) { throw "Production environment check failed" }
New-Item -ItemType Directory -Path "backups/production" -Force | Out-Null
$name = "framewise-production-" + (Get-Date -Format "yyyyMMdd-HHmmss") + ".dump"
& docker compose -f compose.production.yml --env-file .env.production run --rm --no-deps --entrypoint sh backup /ops/backup-db.sh $name
if ($LASTEXITCODE -ne 0) { throw "Production logical backup failed" }
$path = Join-Path $root "backups/production/$name"
if (-not (Test-Path $path) -or (Get-Item $path).Length -lt 100) { throw "Production dump missing or too small" }
Set-Content -LiteralPath "$path.sha256" -Value ((Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant()) -Encoding ascii
Write-Host "Logical backup available at $path — protect it with encryption and off-host retention."
Write-Host "Managed snapshot / point-in-time recovery must also be verified before live migrations."
