# Staging-only DATA-INTEGRITY recovery drill. This intentionally restores staging
# from a backup, destroying changes made after that backup. Never dev/production.
param([Parameter(Mandatory=$true)][string]$ConfirmPhrase)
$ErrorActionPreference = "Stop"
if ($ConfirmPhrase -cne "VERIFY FRAMEWISE STAGING RESTORE") {
  throw 'Provide -ConfirmPhrase "VERIFY FRAMEWISE STAGING RESTORE"'
}
$root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
Set-Location $root
if (-not (Test-Path ".env.staging")) { throw "Missing .env.staging" }
& node scripts/ops/check-deployment-env.mjs .env.staging staging
if ($LASTEXITCODE -ne 0) { throw "Refusing unsafe staging configuration" }
& docker compose -f compose.staging.yml --env-file .env.staging ps --status running db
if ($LASTEXITCODE -ne 0) { throw "Staging Docker database unavailable" }

function Invoke-StagingSql([string]$query) {
  # The only DB endpoint comes from the hard-coded staging Compose backup
  # service. psql uses PGHOST=db, PGUSER=framewise_stage in that service.
  $output = @(& docker compose -f compose.staging.yml --env-file .env.staging run --rm --no-deps --entrypoint psql backup -X -A -t -v ON_ERROR_STOP=1 -d framewise_stage -c $query)
  if ($LASTEXITCODE -ne 0) { throw "Isolated staging SQL operation failed" }
  return $output
}

# Refuse to replace an existing marker: probe must never overwrite business data.
$existing = Invoke-StagingSql "SELECT CASE WHEN to_regclass('public._framewise_restore_integrity_probe') IS NULL THEN 'FW_RESTORE_PROBE=ABSENT' ELSE 'FW_RESTORE_PROBE=EXISTS' END"
if (-not ($existing -contains "FW_RESTORE_PROBE=ABSENT")) {
  throw "Existing recovery probe table detected. Inspect it manually; no data changed."
}

# Keep one untouched pre-drill backup. The test backup is separate, after adding
# one synthetic marker row. This avoids losing the original staging snapshot.
Write-Host "Creating untouched pre-drill staging safety backup..."
& (Join-Path $PSScriptRoot "backup-staging.ps1")
if ($LASTEXITCODE -ne 0) { throw "Pre-drill safety backup failed" }

$token = [guid]::NewGuid().ToString("N")
$before = "before_$token"
$after = "after_$token"
$sql = "CREATE TABLE public._framewise_restore_integrity_probe (id text PRIMARY KEY, marker text NOT NULL); INSERT INTO public._framewise_restore_integrity_probe (id, marker) VALUES ('$token', '$before')"
Invoke-StagingSql $sql | Out-Null
$check = Invoke-StagingSql "SELECT 'FW_RESTORE_PROBE=' || marker FROM public._framewise_restore_integrity_probe WHERE id = '$token'"
if (-not ($check -contains "FW_RESTORE_PROBE=$before")) { throw "Probe was not written; restoration not attempted" }

$folder = Join-Path $root "backups/staging"
$previous = @((Get-ChildItem $folder -Filter "framewise-stage-*.dump" -File).Name)
# Avoid timestamp collision with the pre-drill safety backup.
Start-Sleep -Seconds 1
Write-Host "Capturing synthetic data in dedicated staging recovery archive..."
& (Join-Path $PSScriptRoot "backup-staging.ps1")
if ($LASTEXITCODE -ne 0) { throw "Recovery marker backup failed" }
$recoveryBackup = Get-ChildItem $folder -Filter "framewise-stage-*.dump" -File |
  Where-Object { $previous -notcontains $_.Name } |
  Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not $recoveryBackup) { throw "Could not identify the dedicated recovery archive" }

Invoke-StagingSql "UPDATE public._framewise_restore_integrity_probe SET marker = '$after' WHERE id = '$token'" | Out-Null
$changed = Invoke-StagingSql "SELECT 'FW_RESTORE_PROBE=' || marker FROM public._framewise_restore_integrity_probe WHERE id = '$token'"
if (-not ($changed -contains "FW_RESTORE_PROBE=$after")) { throw "Mutation was not confirmed; restoration not attempted" }
Write-Host "Confirmed data changed after backup. Restoring ONLY isolated staging..."
& (Join-Path $PSScriptRoot "restore-staging.ps1") -BackupFile ("backups/staging/" + $recoveryBackup.Name) -ConfirmPhrase "RESTORE FRAMEWISE STAGING"
if ($LASTEXITCODE -ne 0) { throw "Staging restore command failed" }

$restored = Invoke-StagingSql "SELECT 'FW_RESTORE_PROBE=' || marker FROM public._framewise_restore_integrity_probe WHERE id = '$token'"
if (-not ($restored -contains "FW_RESTORE_PROBE=$before")) {
  throw "DATA RECOVERY INTEGRITY FAILED: original marker missing or changed. Probe retained for investigation."
}
# Clean up only the unique synthetic table created by this drill.
Invoke-StagingSql "DROP TABLE public._framewise_restore_integrity_probe" | Out-Null
Write-Host "PASS: staging backup restored original marker, discarded post-backup mutation, and passed app smoke. Synthetic probe removed."
Write-Host "Note: this does not prove encrypted off-host backups or production point-in-time recovery."
