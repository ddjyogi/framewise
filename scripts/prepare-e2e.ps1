# Creates and seeds a separate, LOCAL test database. Never resets FRAMEWISE's ordinary DB.
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
if (-not (Test-Path '.env')) { throw '.env missing. Set up the normal FRAMEWISE environment first.' }
if (-not (Test-Path '.\node_modules\.bin\prisma.cmd')) { throw 'Run npm install first.' }

$line = Get-Content '.env' | Where-Object { $_ -match '^\s*DATABASE_URL\s*=' } | Select-Object -Last 1
if (-not $line) { throw 'DATABASE_URL not found in .env' }
$primary = ($line -replace '^\s*DATABASE_URL\s*=\s*', '').Trim().Trim('"').Trim("'")
$uri = [uri]$primary
if ($uri.Host -notin @('127.0.0.1', 'localhost') -or $uri.Port -ne 55432 -or $uri.AbsolutePath -ne '/framewise') {
    throw 'Safety guard: ordinary DB must be local framewise on 127.0.0.1:55432 (or localhost)'
}
$testUrl = $primary -replace '/framewise(?=\?|$)', '/framewise_test'
if ($testUrl -eq $primary) { throw 'Could not derive the test database URL.' }

$existing = Get-Content '.env' | Where-Object { $_ -match '^\s*TEST_DATABASE_URL\s*=' } | Select-Object -Last 1
if ($existing) {
    $existingValue = ($existing -replace '^\s*TEST_DATABASE_URL\s*=\s*', '').Trim().Trim('"').Trim("'")
    if ($existingValue -ne $testUrl) { throw 'TEST_DATABASE_URL already exists but differs; inspect .env manually.' }
} else {
    Add-Content -LiteralPath '.env' -Value "`r`nTEST_DATABASE_URL=`"$testUrl`""
}

& docker compose up -d
if ($LASTEXITCODE -ne 0) { throw 'Docker Compose failed.' }
# framewise_test is disposable: rebuild it from the real migration history every time, so the
# test database has exactly what staging/production get (including the rating/review triggers,
# which `prisma db push` would not create). Only the literal name framewise_test is ever dropped.
& docker compose exec -T db psql -U framewise -d postgres -v ON_ERROR_STOP=1 -c 'DROP DATABASE IF EXISTS framewise_test WITH (FORCE);'
if ($LASTEXITCODE -ne 0) { throw 'Could not drop the old framewise_test database.' }
& docker compose exec -T db psql -U framewise -d postgres -v ON_ERROR_STOP=1 -c 'CREATE DATABASE framewise_test;'
if ($LASTEXITCODE -ne 0) { throw 'Could not create framewise_test database.' }

$oldDatabaseUrl = $env:DATABASE_URL
try {
    $env:DATABASE_URL = $testUrl
    & .\node_modules\.bin\prisma.cmd generate
    if ($LASTEXITCODE -ne 0) { throw 'Prisma Client generation failed.' }
    & .\node_modules\.bin\prisma.cmd migrate deploy
    if ($LASTEXITCODE -ne 0) { throw 'Applying migrations to the TEST database failed.' }
    & .\node_modules\.bin\tsx.cmd .\scripts\reset-e2e-security.ts
    if ($LASTEXITCODE -ne 0) { throw 'Test-only security reset failed.' }
    & npm run db:seed
    if ($LASTEXITCODE -ne 0) { throw 'Test database seed failed.' }
} finally {
    if ($null -eq $oldDatabaseUrl) { Remove-Item Env:\DATABASE_URL -ErrorAction SilentlyContinue }
    else { $env:DATABASE_URL = $oldDatabaseUrl }
}
Write-Host 'Isolated framewise_test database is ready. Run npm run test:e2e.'
