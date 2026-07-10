param(
  [Parameter(Mandatory = $true)]
  [string]$BlankFolder,
  [Parameter(Mandatory = $true)]
  [string]$AnswerKeyFolder
)

$ErrorActionPreference = "Stop"
$id = "KH_G1S2_MA_PL"
$outputRoot = "grades/grade-01/math/artifacts"

$batches = @(
  @{ Start = 1; Rounds = 10 },
  @{ Start = 11; Rounds = 10 },
  @{ Start = 21; Rounds = 10 },
  @{ Start = 31; Rounds = 12 }
)

foreach ($batch in $batches) {
  $end = $batch.Start + $batch.Rounds - 1
  Write-Host "===== Batch R$($batch.Start)~R$end ====="
  node scripts/run-blueprint-batch.mjs `
    --blank $BlankFolder `
    --ans $AnswerKeyFolder `
    --rounds $batch.Rounds `
    --start-round $batch.Start `
    --blueprint-id $id `
    --output-root $outputRoot
  if ($LASTEXITCODE -ne 0) { throw "Batch R$($batch.Start) failed" }
}

Write-Host "===== ALL DONE ====="
