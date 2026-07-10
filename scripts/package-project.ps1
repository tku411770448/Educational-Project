param(
  [string]$Destination = "release/homework-grader-main-2.zip"
)

$ErrorActionPreference = "Stop"
$repoRoot = (git rev-parse --show-toplevel).Trim()
if (-not $repoRoot) { throw "Not inside a Git repository" }

$status = git status --porcelain
if ($status) { throw "Working tree must be clean before packaging" }

$destinationPath = [System.IO.Path]::GetFullPath((Join-Path $repoRoot $Destination))
$destinationDir = Split-Path -Parent $destinationPath
New-Item -ItemType Directory -Force -Path $destinationDir | Out-Null

git archive --format=zip --output=$destinationPath HEAD
if ($LASTEXITCODE -ne 0) { throw "git archive failed" }

Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [System.IO.Compression.ZipFile]::OpenRead($destinationPath)
try {
  $entries = @($archive.Entries | ForEach-Object { $_.FullName })
  $blocked = @($entries | Where-Object {
    $_ -match '(^|/)\.git(/|$)' -or
    $_ -match '(^|/)node_modules(/|$)' -or
    $_ -match '(^|/)dist(/|$)' -or
    $_ -match '(^|/)coverage(/|$)' -or
    $_ -match '(^|/)logs(/|$)' -or
    $_ -match '(^|/)output(/|$)' -or
    $_ -match '(^|/)release(/|$)' -or
    $_ -match '(^|/)tmp(/|$)' -or
    ($_ -match '(^|/)\.env(?:\..+)?$' -and $_ -notmatch '(^|/)\.env\.example$') -or
    $_ -match '\.(log|jsonl|tmp|zip)$' -or
    $_ -match 'credentials\.json$' -or
    $_ -match 'service-account.*\.json$'
  })
  if ($blocked.Count -gt 0) {
    throw "Blocked ZIP entries: $($blocked -join ', ')"
  }
  Write-Output "ZIP: $destinationPath"
  Write-Output "Entries: $($entries.Count)"
  Write-Output "Bytes: $((Get-Item $destinationPath).Length)"
} finally {
  $archive.Dispose()
}
