$ErrorActionPreference = "Stop"

$root = Join-Path $PSScriptRoot ".."
$root = [System.IO.Path]::GetFullPath($root)

$demo = Join-Path $root "evidence/assessment-10/git-conflict-demo"

if (Test-Path $demo) {
    Remove-Item $demo -Recurse -Force
}

New-Item -ItemType Directory -Force $demo | Out-Null
Set-Location $demo

git init
if ($LASTEXITCODE -ne 0) { throw "Git init failed." }

git config user.name "RouteSphere Assessment"
git config user.email "assessment@example.invalid"

git branch -M main

"shipment_status=created" |
    Set-Content shipment.txt -Encoding utf8

git add shipment.txt
git commit -m "chore: initialize conflict demonstration"

if ($LASTEXITCODE -ne 0) { throw "Initial commit failed." }

git switch -c feature/shipment-status
if ($LASTEXITCODE -ne 0) { throw "Feature branch creation failed." }

"shipment_status=in_transit" |
    Set-Content shipment.txt -Encoding utf8

git add shipment.txt
git commit -m "feat: update shipment status"

if ($LASTEXITCODE -ne 0) { throw "Feature commit failed." }

git switch main
if ($LASTEXITCODE -ne 0) { throw "Main branch switch failed." }

"shipment_status=delivered" |
    Set-Content shipment.txt -Encoding utf8

git add shipment.txt
git commit -m "feat: update delivered shipment status"

if ($LASTEXITCODE -ne 0) { throw "Main commit failed." }

git merge feature/shipment-status

if ($LASTEXITCODE -eq 0) {
    throw "Expected a merge conflict, but none occurred."
}

if (-not (Test-Path "shipment.txt")) {
    throw "Conflict file missing."
}

$conflictContent = Get-Content shipment.txt -Raw

if ($conflictContent -notmatch "<<<<<<<") {
    throw "Expected conflict markers were not found."
}

$resolved = "shipment_status=delivered"

Set-Content shipment.txt $resolved -Encoding utf8

git add shipment.txt
git commit -m "fix: resolve shipment status merge conflict"

if ($LASTEXITCODE -ne 0) { throw "Conflict resolution commit failed." }

$final = (Get-Content shipment.txt -Raw).Trim()

if ($final -ne "shipment_status=delivered") {
    throw "Unexpected resolved file content."
}

git status --short

if ((git status --porcelain | Out-String).Trim()) {
    throw "Conflict demonstration repository is not clean."
}

git log --oneline --all |
    Set-Content "git-history.txt" -Encoding utf8

$report = @"
RouteSphere Git Conflict Resolution Demonstration

Scenario:
Two branches changed the same shipment status line.

Main branch:
shipment_status=delivered

Feature branch:
shipment_status=in_transit

Expected outcome:
Git detected a content conflict.

Resolution:
The final file was manually resolved to:
shipment_status=delivered

Verification:
The merge resolution was committed successfully.
The conflict resolution commit was created successfully.

This is an isolated demonstration repository.
It does not modify the actual RouteSphere application database.
"@

Set-Content "conflict-resolution-report.txt" $report -Encoding utf8

Write-Host "Git conflict demonstration completed." -ForegroundColor Green

Set-Location $root