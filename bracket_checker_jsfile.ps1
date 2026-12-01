
$file = ".\static\js\merchandise.js"

$source = Get-Content -LiteralPath $file -Raw

$stack = [System.Collections.Generic.List[object]]::new()
$matches = [System.Collections.Generic.List[object]]::new()
$errors = [System.Collections.Generic.List[object]]::new()

$line = 1
$column = 0

$inSingle = $false
$inDouble = $false
$inTemplate = $false
$inLineComment = $false
$inBlockComment = $false
$escaped = $false

$pairs = @{
    ')' = '('
    '}' = '{'
    ']' = '['
}

$opening = @('(', '{', '[')
$closing = @(')', '}', ']')

for ($i = 0; $i -lt $source.Length; $i++) {

    $ch = [string]$source[$i]
    $next = if ($i + 1 -lt $source.Length) {
        [string]$source[$i + 1]
    } else { "" }

    if ($ch -eq "`n") {
        $line++
        $column = 0
        $inLineComment = $false
        $escaped = $false
        continue
    }

    $column++

    if ($inLineComment) { continue }

    if ($inBlockComment) {
        if ($ch -eq "*" -and $next -eq "/") {
            $inBlockComment = $false
            $i++
            $column++
        }
        continue
    }

    if ($escaped) {
        $escaped = $false
        continue
    }

    if ($ch -eq "\" -and ($inSingle -or $inDouble -or $inTemplate)) {
        $escaped = $true
        continue
    }

    if (-not $inSingle -and -not $inDouble -and -not $inTemplate) {

        if ($ch -eq "/" -and $next -eq "/") {
            $inLineComment = $true
            $i++
            $column++
            continue
        }

        if ($ch -eq "/" -and $next -eq "*") {
            $inBlockComment = $true
            $i++
            $column++
            continue
        }
    }

    if ($inSingle) {
        if ($ch -eq "'") { $inSingle = $false }
        continue
    }

    if ($inDouble) {
        if ($ch -eq '"') { $inDouble = $false }
        continue
    }

    if ($inTemplate) {
        if ($ch -eq '`') { $inTemplate = $false }
        continue
    }

    if ($ch -eq "'") {
        $inSingle = $true
        continue
    }

    if ($ch -eq '"') {
        $inDouble = $true
        continue
    }

    if ($ch -eq '`') {
        $inTemplate = $true
        continue
    }

    if ($opening -contains $ch) {

        $stack.Add([PSCustomObject]@{
            Bracket = $ch
            Line = $line
            Column = $column
            Index = $i
        })

        continue
    }

    if ($closing -contains $ch) {

        if ($stack.Count -eq 0) {

            $errors.Add([PSCustomObject]@{
                Error = "Unexpected closing bracket"
                Bracket = $ch
                Line = $line
                Column = $column
            })

            continue
        }

        $last = $stack[$stack.Count - 1]

        if ($last.Bracket -ne $pairs[$ch]) {

            $errors.Add([PSCustomObject]@{
                Error = "Mismatched bracket"
                Opening = $last.Bracket
                OpeningLine = $last.Line
                Closing = $ch
                ClosingLine = $line
                ClosingColumn = $column
            })

            continue
        }

        $matches.Add([PSCustomObject]@{
            Opening = $last.Bracket
            OpeningLine = $last.Line
            OpeningColumn = $last.Column
            Closing = $ch
            ClosingLine = $line
            ClosingColumn = $column
        })

        $stack.RemoveAt($stack.Count - 1)
    }
}

Write-Host "`n========== BRACKET MATCH RESULTS ==========" -ForegroundColor Cyan

$matches |
    Sort-Object OpeningLine |
    Format-Table -AutoSize

Write-Host "`n========== BRACKET ERRORS ==========" -ForegroundColor Red

if ($errors.Count -gt 0) {
    $errors | Format-Table -AutoSize
} else {
    Write-Host "No unexpected closing brackets detected." -ForegroundColor Green
}

Write-Host "`n========== UNMATCHED OPENING BRACKETS ==========" -ForegroundColor Yellow

if ($stack.Count -gt 0) {
    $stack | Format-Table -AutoSize
} else {
    Write-Host "No unmatched opening brackets detected." -ForegroundColor Green
}

Write-Host "`n========== TOTALS ==========" -ForegroundColor Cyan

Write-Host "Matched pairs: $($matches.Count)"
Write-Host "Bracket errors: $($errors.Count)"
Write-Host "Unmatched openings: $($stack.Count)"
