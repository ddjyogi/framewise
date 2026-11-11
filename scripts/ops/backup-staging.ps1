# Binary-safe logical PostgreSQL backup inside the isolated staging service.
param([string]$OutputDirectory = "backups/staging")
$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
Set-Location $root
if (-not (Test-Path ".env.staging")) { throw "Missing .env.staging" }
& node scripts/ops/check-deployment-env.mjs .env.staging staging
if ($LASTEXITCODE -ne 0) { throw "Staging environment rejected" }
# The Compose backup service mounts ./backups/staging. Disallow another mount
# location to avoid accidentally redirecting sensitive dumps into source control.
if ($OutputDirectory -ne "backups/staging") { throw "Only backups/staging is supported" }
$folder = Join-Path $root "backups/staging"
New-Item -ItemType Directory -Path $folder -Force | Out-Null
$filename = "framewise-stage-" + (Get-Date -Format "yyyyMMdd-HHmmss") + ".dump"
& docker compose -f compose.staging.yml --env-file .env.staging run --rm --no-deps --entrypoint sh backup /ops/backup-db.sh $filename
if ($LASTEXITCODE -ne 0) { throw "Staging database backup failed" }
$path = Join-Path $folder $filename
if (-not (Test-Path -LiteralPath $path) -or (Get-Item -LiteralPath $path).Length -lt 100) { throw "Backup file missing or too small" }
$hash = (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant()
Set-Content -LiteralPath "$path.sha256" -Encoding ascii -Value $hash
& node scripts/ops/verify-staging-backup.mjs $path
if ($LASTEXITCODE -ne 0) { throw "Backup SHA-256 verification failed; deployment must not continue to migrations" }
Write-Host "STAGING backup created: $path"
Write-Host "SHA256 verification file: $path.sha256"
Write-Host "Protect and copy this backup to encrypted off-host storage."
