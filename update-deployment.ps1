# Army Leave Management System - update deployment
# Run this script from an Administrator PowerShell window.
$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$FrontendDist = Join-Path $ProjectRoot "frontend\dist"
$ApacheTarget = "C:\xampp\apache\htdocs\army-leave"
$TaskName = "ArmyLeaveManagementBackend"
$HealthUrl = "http://127.0.0.1/api/health"

Write-Host "`n==> Building the React frontend..." -ForegroundColor Cyan
Push-Location $ProjectRoot
try {
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) {
        throw "Frontend build failed. Fix the build errors before updating deployment."
    }
}
finally {
    Pop-Location
}

if (-not (Test-Path (Join-Path $FrontendDist "index.html"))) {
    throw "Build output was not found at $FrontendDist"
}

Write-Host "`n==> Copying the latest frontend files to Apache..." -ForegroundColor Cyan
New-Item -ItemType Directory -Path $ApacheTarget -Force | Out-Null
& robocopy.exe $FrontendDist $ApacheTarget /MIR /R:2 /W:2
$copyExitCode = $LASTEXITCODE
if ($copyExitCode -ge 8) {
    throw "Frontend copy failed. Robocopy exit code: $copyExitCode"
}
Write-Host "Frontend files updated." -ForegroundColor Green

Write-Host "`n==> Restarting the backend scheduled task..." -ForegroundColor Cyan
$task = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
if (-not $task) {
    throw "Scheduled task '$TaskName' was not found. Run the original deployment script first."
}
if ($task.State -eq "Running") {
    Stop-ScheduledTask -TaskName $TaskName
    Start-Sleep -Seconds 2
}
Start-ScheduledTask -TaskName $TaskName
Write-Host "Backend restart requested." -ForegroundColor Green

Write-Host "`n==> Checking backend health..." -ForegroundColor Cyan
$healthy = $false
for ($i = 1; $i -le 10; $i++) {
    Start-Sleep -Seconds 2
    try {
        $health = Invoke-RestMethod -Uri $HealthUrl -TimeoutSec 5
        if ($health.status -eq "ok") {
            $healthy = $true
            Write-Host "Backend health check PASSED: $($health | ConvertTo-Json -Compress)" -ForegroundColor Green
            break
        }
    }
    catch {
        Write-Host "Waiting for backend... ($i/10)" -ForegroundColor Yellow
    }
}
if (-not $healthy) {
    throw "Backend did not pass its health check. Check the scheduled task and backend logs."
}

Write-Host "`n==> Update complete!" -ForegroundColor Green
Write-Host "Open http://localhost/ and press Ctrl+F5 to load the latest frontend." -ForegroundColor Green
Write-Host "Backend health: $HealthUrl"
