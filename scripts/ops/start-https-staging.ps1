# Deliberately opt-in public endpoint. Requires actual DNS & firewall review.
param([Parameter(Mandatory=$true)][string]$ConfirmPhrase)
$ErrorActionPreference = "Stop"
if ($ConfirmPhrase -cne "EXPOSE FRAMEWISE STAGING HTTPS") { throw 'Provide -ConfirmPhrase "EXPOSE FRAMEWISE STAGING HTTPS"' }
$root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
Set-Location $root
if (-not (Test-Path ".env.staging")) { throw "Missing .env.staging" }
& node scripts/ops/check-https-config.mjs .env.staging
if ($LASTEXITCODE -ne 0) { throw "Unsafe HTTPS staging configuration" }
& docker compose -f compose.staging.yml -f compose.staging.https.yml --env-file .env.staging config --quiet
if ($LASTEXITCODE -ne 0) { throw "Invalid HTTPS staging Compose overlay" }
# Restart app with FRAMEWISE_TRUST_PROXY=true, then start proxy. No database
# migrations, resets or seed operations are involved.
& docker compose -f compose.staging.yml -f compose.staging.https.yml --env-file .env.staging up -d --wait app proxy
if ($LASTEXITCODE -ne 0) { throw "HTTPS reverse proxy failed to start; inspect proxy logs" }
Write-Host "Proxy started. Verify DNS, public TLS, headers and real signup/secure cookies before release."
Write-Host "Diagnostics: docker compose -f compose.staging.yml -f compose.staging.https.yml --env-file .env.staging logs --tail 100 proxy"
