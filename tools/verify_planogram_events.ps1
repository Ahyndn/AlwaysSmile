
$ErrorActionPreference = "Stop"

$File = "static/js/merchandise.js"

Write-Host "`nPLANOGRAM VERIFICATION" -ForegroundColor Cyan

if (-not (Test-Path $File)) {
    Write-Host "ERROR: File not found." -ForegroundColor Red
    exit 1
}

$Content = Get-Content $File -Raw

# 1. Check Chunk 7B marker without special characters.

if ($Content -notmatch "CHUNK 7B") {
    Write-Host "FAIL: Chunk 7B marker missing." -ForegroundColor Red
    exit 1
}

Write-Host "[PASS] Chunk 7B marker exists." -ForegroundColor Green

# 2. Check function declaration count.

$FunctionPattern = 'function\s+initializePlanogramEvents\s*\('

$FunctionMatches = [regex]::Matches(
    $Content,
    $FunctionPattern
)

if ($FunctionMatches.Count -ne 1) {
    Write-Host "FAIL: Expected exactly one function declaration." -ForegroundColor Red
    Write-Host "Found: $($FunctionMatches.Count)"
    exit 1
}

Write-Host "[PASS] Exactly one function declaration." -ForegroundColor Green

# 3. Check function placement.

$MarkerPosition = $Content.IndexOf("CHUNK 7B")
$FunctionPosition = $FunctionMatches[0].Index

if ($FunctionPosition -le $MarkerPosition) {
    Write-Host "FAIL: Function is not after Chunk 7B." -ForegroundColor Red
    exit 1
}

Write-Host "[PASS] Function is after Chunk 7B." -ForegroundColor Green

# 4. Check required functionality.

$Required = @(
    "persistProductOrder",
    "updateShelfAssignment",
    "removeFixtureProduct",
    "reorderFixtureProducts",
    "dragstart",
    "dragover",
    "dragend",
    "finally",
    "state.dragging = null"
)

foreach ($Item in $Required) {

    if (-not $Content.Contains($Item)) {
        Write-Host "FAIL: Missing $Item" -ForegroundColor Red
        exit 1
    }

    Write-Host "[PASS] $Item" -ForegroundColor Green
}

# 5. Check JavaScript syntax.

Write-Host "`nChecking JavaScript syntax..." -ForegroundColor Cyan

node --check $File

if ($LASTEXITCODE -ne 0) {
    Write-Host "FAIL: JavaScript syntax check failed." -ForegroundColor Red
    exit 1
}

Write-Host "[PASS] JavaScript syntax is valid." -ForegroundColor Green

# 6. Final result.

Write-Host "`n===================================="
Write-Host " ALL STRUCTURAL CHECKS PASSED"
Write-Host "====================================" -ForegroundColor Green
