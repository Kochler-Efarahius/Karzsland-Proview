# Unified probe entry (T13/A4): runs the standard probe set against the live app
# and prints one summary table. ASCII-only on purpose (PS 5.1 + no-BOM).
#
# Usage:
#   powershell -ExecutionPolicy Bypass -File design\run-probes.ps1 [-Port 8787]
#
# Probes hit the REAL user library; each probe cleans up what it creates
# (snapshot diff), but keep daily backups enabled as usual.
#
# Side effects that cleaning does NOT undo (2026-12-08) -- snapshot /api/settings,
# /api/decks, /api/decks/trash, /api/boards and /api/backups before and after a run:
#   - soft-deleted test decks stay in the trash (purge them by exact id afterwards)
#   - probe-settings creates one manual backup per run; with 7 manual backups kept,
#     the oldest one is rotated out and is gone for good
#   - send-to-board tests write to the first existing board (in the 2026-12-08 runs its
#     content was byte-identical to a backup afterwards; only updatedAt moved)
#   - the old front-end pages push the browser-local scheme back to the server;
#     probe-redesign restores the server scheme to its pre-run value
#
# T34 follow-up (2026-12-08): probe-acceptance / cards / decks / decks-zip / settings /
# analysis open app.html (the old front-end pages). The entry page "/" is now the
# mockup-code front-end and is covered by probe-redesign.
#
# T22-c: pins the working directory to the workbench root (several probes
# write design/app-shots or data/cache relative to the CWD, so invoking the
# runner from any other directory used to fail everything). A probe that
# crashes (its expected marker line never appears, e.g. Edge devtools never
# came up) is retried once; real check failures (FAIL lines, or a summary
# with FAIL count > 0) are recorded as-is and never retried.
param(
  [int]$Port = 8787
)
$ErrorActionPreference = "Continue"
$design = $PSScriptRoot
$root = Split-Path $PSScriptRoot -Parent   # workbench root (backend/, data/)
$base = "http://127.0.0.1:$Port"

Push-Location $root
try {

function Test-Health([string]$url) {
  try {
    $resp = Invoke-WebRequest -Uri "$url/api/health" -UseBasicParsing -TimeoutSec 2
    return ($resp.StatusCode -eq 200)
  } catch { return $false }
}

$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = "D:\node\node.exe" }
if (-not (Test-Path $node)) { Write-Host "node not found (PATH or D:\node\node.exe)"; exit 2 }

# Reuse a running server, or start a temporary one (stopped at the end).
$py = "C:\Users\Ktu67\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe"
if (-not (Test-Path $py)) { $py = "python" }
$started = $false
$runtime = Join-Path $root "data\runtime.json"
if (-not (Test-Health $base)) {
  if (Test-Path $runtime) { Remove-Item $runtime -Force -ErrorAction SilentlyContinue }
  $proc = Start-Process -FilePath $py -ArgumentList ('"' + (Join-Path $root "backend\server.py") + '" --port ' + $Port) -PassThru -WindowStyle Hidden
  $ok = $false
  for ($i = 0; $i -lt 100; $i++) { Start-Sleep -Milliseconds 200; if (Test-Health $base) { $ok = $true; break } }
  if (-not $ok) {
    Write-Host "server failed to start"
    if (-not $proc.HasExited) { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue }
    exit 2
  }
  $started = $true
  Write-Host "temp server started (pid $($proc.Id)); it will be stopped at the end."
} else {
  Write-Host "reusing running server on port $Port."
}

# Node prints UTF-8. PS 5.1 decodes native output with the console code page (936 = GBK
# here): the last byte of a line-ending CJK character pairs up with the newline and both
# get swallowed, so "summary: ..." sticks to the previous line and the probe is reported
# as "no summary line" although it passed. Decode as UTF-8 instead. (2026-12-08)
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { Write-Host ("warning: could not switch output decoding to UTF-8: " + $_.Exception.Message) }

# Expectation per probe:
#   summary         = needs "summary: n/n passed" fully passing
#   summary+console = additionally needs "no console errors"
#   console         = needs exit 0 + "no console errors" (probe has no summary)
#   audit           = needs "problems: none"
$expect = @{
  "acceptance" = "summary";
  "cards"      = "summary";
  "boards2"    = "summary+console";
  "analysis"   = "summary+console";
  "settings"   = "summary+console";
  "diy"        = "summary+console";
  "decks"      = "summary";
  "decks-zip"  = "summary+console";
  "audit"      = "audit";
  "redesign"   = "summary";
}
$order = @("acceptance","cards","decks","decks-zip","boards2","analysis","settings","audit","diy","redesign")

# Crash = the probe died before producing its verdict marker at all
# (e.g. "no devtools" while starting headless Edge). True environment
# brittleness -> worth one retry. Anything that printed FAIL lines or
# produced its marker but failed checks is a real failure: no retry.
function Test-Crash([string]$kind, $text, [bool]$sumOk, [bool]$consoleOk) {
  switch ($kind) {
    "summary"         { return (-not $sumOk) }
    "summary+console" { return (-not $sumOk) }
    "console" {
      $hasProblems = ($text | Where-Object { $_ -like "*PROBLEMS*" }).Count -gt 0
      return ((-not $consoleOk) -and (-not $hasProblems))
    }
    "audit" {
      return (($text | Where-Object { $_ -like "problems: *" }).Count -eq 0)
    }
  }
  return $false
}

$results = @()
$failures = 0
foreach ($p in $order) {
  $script = Join-Path $design ("probe-" + $p + ".mjs")
  if (-not (Test-Path $script)) {
    $results += ("{0,-10} MISSING" -f $p); $failures++; continue
  }
  Write-Host ("--- probe-" + $p + " ...")
  $retried = $false
  while ($true) {
    $out = & $node $script 2>&1
    $code = $LASTEXITCODE
    $text = @($out | ForEach-Object { $_.ToString() })
    $sum = $text | Where-Object { $_ -like "summary: *" } | Select-Object -Last 1
    $consoleOk = ($text | Where-Object { $_ -like "*no console errors*" }).Count -gt 0
    $failCount = ($text | Where-Object { $_ -like "FAIL *" }).Count
    $verdict = "OK"; $detail = ""
    switch ($expect[$p]) {
      "summary" {
        if (-not $sum) { $verdict = "FAIL"; $detail = "no summary line" }
        else {
          $detail = $sum
          $n = $sum -replace "^summary: ", ""
          $a = [int]($n -split "/")[0]
          $b = [int](($n -split "/")[1] -replace " .*", "")
          if ($a -lt $b) { $verdict = "FAIL" }
        }
      }
      "summary+console" {
        if (-not $sum) { $verdict = "FAIL"; $detail = "no summary line" }
        else {
          $detail = $sum
          $n = $sum -replace "^summary: ", ""
          $a = [int]($n -split "/")[0]
          $b = [int](($n -split "/")[1] -replace " .*", "")
          if ($a -lt $b -or -not $consoleOk) { $verdict = "FAIL" }
        }
      }
      "console" {
        if ($code -ne 0 -or -not $consoleOk) { $verdict = "FAIL"; $detail = "exit=$code consoleOk=$consoleOk" }
      }
      "audit" {
        if (($text | Where-Object { $_ -like "*problems: none*" }).Count -eq 0) { $verdict = "FAIL"; $detail = "problems present" }
      }
    }
    if ($failCount -gt 0 -and $verdict -eq "OK") { $verdict = "FAIL"; $detail = "$failCount FAIL line(s)" }
    # 已经打出 FAIL 行的失败是真失败，即使 summary 没跑出来也不重试
    if ($verdict -eq "FAIL" -and $failCount -eq 0 -and (Test-Crash $expect[$p] $text ([bool]$sum) $consoleOk)) {
      if (-not $retried) {
        $retried = $true
        Write-Host "    | probe crashed (no verdict marker), retrying once ..."
        continue
      }
    }
    break
  }
  if ($verdict -ne "OK") {
    $failures++
    $text | Where-Object { $_ -like "FAIL *" } | Select-Object -First 5 | ForEach-Object { Write-Host ("    | " + $_) }
    $text | Select-Object -Last 4 | ForEach-Object { Write-Host ("    | " + $_) }
  }
  $suffix = ""
  if ($retried) { $suffix = " (retried)" }
  $results += ("{0,-10} {1,-5} {2}{3}" -f $p, $verdict, $detail, $suffix)
}

Write-Host ""
Write-Host "================ probe summary ================"
$results | ForEach-Object { Write-Host $_ }

if ($started) {
  try {
    $info = Get-Content $runtime -Raw | ConvertFrom-Json
    Stop-Process -Id $info.pid -Force -ErrorAction SilentlyContinue
    Write-Host "temp server stopped."
  } catch { }
}

if ($failures -gt 0) { Write-Host "RESULT: $failures probe(s) failed"; exit 1 }
Write-Host "RESULT: all probes OK"
exit 0

} finally {
  Pop-Location
}
