param(
    [string]$Service = "tracking",
    [string]$HealthUrl = "http://127.0.0.1:18010/health",
    [int]$TimeoutSeconds = 90
)

$ErrorActionPreference = "Stop"
Set-Location (Resolve-Path (Join-Path $PSScriptRoot "../..")).Path

$evidenceDir = Join-Path (Get-Location) "evidence/assessment-15"
New-Item -ItemType Directory -Force -Path $evidenceDir | Out-Null

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$report = Join-Path $evidenceDir "tracking-outage-$stamp.txt"

function Write-Report {
    param([string]$Message)
    $line = "$(Get-Date -Format o) $Message"
    Write-Host $line
    Add-Content -Path $report -Value $line
}

function Test-ServiceHealth {
    param([string]$Url)

    try {
        $response = Invoke-WebRequest -Uri $Url -TimeoutSec 5
        return ($response.StatusCode -ge 200 -and $response.StatusCode -lt 300)
    }
    catch {
        return $false
    }
}

function Wait-ServiceHealthy {
    param(
        [string]$Url,
        [int]$Seconds
    )

    $deadline = (Get-Date).AddSeconds($Seconds)

    while ((Get-Date) -lt $deadline) {
        if (Test-ServiceHealth -Url $Url) {
            return $true
        }
        Start-Sleep -Seconds 3
    }

    return $false
}

Write-Report "INCIDENT SIMULATION STARTED"
Write-Report "Scenario: temporary tracking service outage and recovery"
Write-Report "Service: $Service"
Write-Report "Health URL: $HealthUrl"
Write-Report "No database or persistent volume operations will be performed."

$wasHealthy = Test-ServiceHealth -Url $HealthUrl

if (-not $wasHealthy) {
    Write-Report "PRECONDITION FAILED: tracking service was not healthy before simulation."
    throw "Start the RouteSphere stack and verify tracking health before running this simulation."
}

Write-Report "PRECHECK PASSED: tracking service healthy."

$stopAttempted = $false

try {
    Write-Report "INJECTING INCIDENT: stopping Compose service '$Service'."

    docker compose stop $Service
    if ($LASTEXITCODE -ne 0) {
        throw "Docker Compose could not stop $Service."
    }

    $stopAttempted = $true
    Start-Sleep -Seconds 4

    $outageObserved = -not (Test-ServiceHealth -Url $HealthUrl)

    if ($outageObserved) {
        Write-Report "DETECTION PASSED: health endpoint became unavailable."
    }
    else {
        Write-Report "WARNING: health endpoint still responds; outage was not observed."
    }
}
finally {
    if ($stopAttempted) {
        Write-Report "RECOVERY: starting Compose service '$Service'."

        docker compose start $Service
        if ($LASTEXITCODE -ne 0) {
            Write-Report "RECOVERY COMMAND FAILED. Manual intervention required."
            throw "Could not start $Service."
        }
    }
}

Write-Report "WAITING for service health recovery."

$recovered = Wait-ServiceHealthy -Url $HealthUrl -Seconds $TimeoutSeconds

if (-not $recovered) {
    Write-Report "RECOVERY FAILED: health endpoint did not recover before timeout."
    throw "Tracking service did not recover. Inspect docker compose logs tracking."
}

Write-Report "RECOVERY PASSED: tracking health endpoint is responding."
Write-Report "INCIDENT SIMULATION COMPLETED."
Write-Report "Review service logs and the recorded timestamps for the incident timeline."

Write-Host ""
Write-Host "Incident evidence saved to:"
Write-Host $report
