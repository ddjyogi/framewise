# Run only if the existing project is currently nested at C:\projects\framewise\framewise-m1.
# Stop Next.js (Ctrl+C) before moving. This moves source and .env without altering database volumes.
$ErrorActionPreference = 'Stop'
$root = 'C:\projects\framewise'
$old = Join-Path $root 'framewise-m1'
if (-not (Test-Path -LiteralPath (Join-Path $old 'package.json'))) { throw 'Expected nested project not found; do not move.' }
if (Test-Path -LiteralPath (Join-Path $root 'package.json')) { throw 'Root already has package.json; inspect before merging.' }
Get-ChildItem -LiteralPath $old -Force | Move-Item -Destination $root -Force
Remove-Item -LiteralPath $old
Set-Location $root
Write-Host "Project moved to $root. Apply the flat 0.1.2 source files next."
