# Destructive STAGING-ONLY restore with two deliberate guards. Never production.
param(
  [Parameter(Mandatory=$true)][string]$BackupFile,
  [Parameter(Mandatory=$true)][string]$ConfirmPhrase
)
$ErrorActionPreference = "Stop"
if ($ConfirmPhrase -cne "RESTORE FRAMEWISE STAGING") { throw 'Provide -ConfirmPhrase "RESTORE FRAMEWISE STAGING"' }
$root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
Set-Location $root
& node scripts/ops/check-deployment-env.mjs .env.staging staging
if ($LASTEXITCODE -ne 0) { throw "Unsafe staging environment configuration" }
$stageDir = [IO.Path]::GetFullPath((Join-Path $root "backups/staging"))
$path = [IO.Path]::GetFullPath((Join-Path $root $BackupFile))
if ([IO.Path]::GetDirectoryName($path) -ne $stageDir) { throw "Backup must be an existing file directly inside backups/staging" }
if (-not (Test-Path -LiteralPath $path) -or -not (Test-Path -LiteralPath "$path.sha256")) { throw "Backup or SHA256 file missing" }
if ([IO.Path]::GetExtension($path) -ne ".dump") { throw "Expected .dump archive" }
$expected = ((Get-Content -LiteralPath "$path.sha256" -Raw).Trim()).ToLowerInvariant()
$actual = (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant()
if ($expected -cne $actual) { throw "Backup SHA256 mismatch — refusing restore" }
$filename = [IO.Path]::GetFileName($path)
if ($filename -notmatch '^framewise-stage-[0-9]{8}-[0-9]{6}\.dump$') { throw "Unexpected archive filename" }
Write-Host "STOPPING staging app. STAGING DB will be replaced (never dev/production)."
& docker compose -f compose.staging.yml --env-file .env.staging stop app
if ($LASTEXITCODE -ne 0) { throw "Could not stop staging app" }
& docker compose -f compose.staging.yml --env-file .env.staging run --rm --no-deps --entrypoint sh backup /ops/restore-staging-db.sh $filename
if ($LASTEXITCODE -ne 0) { throw "Staging restore failed. App is intentionally left stopped; investigate before restart." }
Write-Host "Staging database restored. Applying repository migrations (Prisma migrate deploy)."
& docker compose -f compose.staging.yml --env-file .env.staging run --rm migrate
if ($LASTEXITCODE -ne 0) { throw "Migrations failed after restore; staging app remains stopped" }
& docker compose -f compose.staging.yml --env-file .env.staging up -d --wait app
if ($LASTEXITCODE -ne 0) { throw "Staging app did not become healthy" }
$portLine = Get-Content ".env.staging" | Where-Object { $_ -match '^\s*STAGING_HOST_PORT\s*=' } | Select-Object -Last 1
$port = if ($portLine) { ($portLine -replace '^\s*STAGING_HOST_PORT\s*=\s*', '').Trim().Trim('"').Trim("'") } else { "3203" }
if ($port -notmatch '^[0-9]{2,5}$' -or [int]$port -gt 65535 -or [int]$port -lt 1024) { throw "Invalid localhost deployment port" }
& node scripts/ops/smoke.mjs "http://127.0.0.1:$port" --expect-production
if ($LASTEXITCODE -ne 0) { throw "Post-restore staging smoke failed" }
Write-Host "STAGING restore and readiness checks passed. This is not a production restore."
