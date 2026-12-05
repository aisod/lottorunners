# Points the dev server at LOCAL Supabase (Docker) by writing .env.development.local.
#
# - Reads the local stack's own URL and keys from `supabase status`. They are local
#   Docker keys, not production keys, and this script never prints them.
# - Refuses to run unless local Supabase is up and its API URL is on this machine.
# - Never touches .env. The output file matches *.local, which .gitignore ignores.
# - Will not overwrite an existing file unless you pass -Force.
#
# Usage (from the repo root):
#   supabase start -x logflare,vector
#   powershell -ExecutionPolicy Bypass -File scripts/setup-local-env.ps1
#   bun run dev -- --port 8082

param(
  [string]$OutFile = ".env.development.local",
  [switch]$Force
)

$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)

if ((Test-Path $OutFile) -and -not $Force) {
  throw "$OutFile already exists. Re-run with -Force to replace it."
}

# The CLI prints notes such as "Stopped services: ..." on stderr; Windows PowerShell 5.1
# would treat those as fatal under ErrorActionPreference=Stop, so relax it for this call.
$ErrorActionPreference = "Continue"
$status = & supabase status -o env 2>$null | Where-Object { $_ -is [string] }
$supabaseExit = $LASTEXITCODE
$ErrorActionPreference = "Stop"
if ($supabaseExit -ne 0 -or -not $status) {
  throw "Local Supabase is not running. Start it with: supabase start -x logflare,vector"
}

function Get-StatusValue([string]$name) {
  $line = $status | Where-Object { $_ -match "^$name=" } | Select-Object -First 1
  if (-not $line) { return $null }
  return ($line -replace "^$name=", "").Trim('"')
}

$apiUrl = Get-StatusValue "API_URL"
$anonKey = Get-StatusValue "ANON_KEY"
$serviceRoleKey = Get-StatusValue "SERVICE_ROLE_KEY"

if (-not $apiUrl -or -not $anonKey -or -not $serviceRoleKey) {
  throw "Could not read API_URL / ANON_KEY / SERVICE_ROLE_KEY from 'supabase status'."
}
if ($apiUrl -notmatch '^http://(127\.0\.0\.1|localhost)(:\d+)?/?$') {
  throw "Refusing: Supabase API_URL is not on this machine. Only local Supabase is allowed here."
}

# The app swaps a localhost URL for the page's host when opened from another device
# (src/lib/supabase/config.ts), so keep it as localhost.
$apiUrl = ($apiUrl -replace '127\.0\.0\.1', 'localhost').TrimEnd('/')

$content = @"
# Local Supabase test mode (git-ignored via *.local). Overrides .env for ``bun run dev`` only.
# Written by scripts/setup-local-env.ps1 from ``supabase status``: local Docker keys, not production.
# Test accounts: supabase/seed.sql. To return to the normal setup, delete this file and restart the dev server.

VITE_SUPABASE_URL=$apiUrl
VITE_SUPABASE_PUBLISHABLE_KEY=$anonKey
VITE_SUPABASE_ANON_KEY=$anonKey
VITE_ALLOW_LOCAL_DEV=false
VITE_ADMIN_EMAILS=admin@lr.test

SUPABASE_URL=$apiUrl
SUPABASE_PUBLISHABLE_KEY=$anonKey
SUPABASE_SERVICE_ROLE_KEY=$serviceRoleKey
"@

Set-Content -Path $OutFile -Value $content -Encoding ascii
Write-Host "Wrote $OutFile for local Supabase at $apiUrl (keys not shown). Restart the dev server to use it."
