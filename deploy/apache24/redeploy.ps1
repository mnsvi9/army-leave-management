<#
.SYNOPSIS
    Rebuilds the frontend and restarts backend + Apache 2.4 after code updates.
#>
param(
    [string]$ApachePath = "",
    [string]$ServiceName = "Apache2.4"
)

$ErrorActionPreference = "Stop"

$ScriptDir   = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = (Resolve-Path (Join-Path $ScriptDir "..\..")).Path
$FrontendDir = Join-Path $ProjectRoot "frontend"

if (-not $ApachePath) {
    foreach ($cand in @("C:\Apache24", "D:\Apache24", "C:\Program Files\Apache Software Foundation\Apache24", "C:\Program Files\Apache24", "C:\xampp\apache")) {
        if (Test-Path (Join-Path $cand "bin\httpd.exe")) {
            $ApachePath = $cand
            break
        }
    }
}
if (-not $ApachePath -or -not (Test-Path (Join-Path $ApachePath "bin\httpd.exe"))) {
    Write-Host "ERROR: Could not find Apache 2.4. Pass -ApachePath 'C:\path\to\Apache24'." -ForegroundColor Red
    exit 1
}

Write-Host "==> Rebuilding frontend..." -ForegroundColor Cyan
Push-Location $ProjectRoot
try {
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw "Frontend build failed." }
} finally {
    Pop-Location
}

$TargetDoc = Join-Path $ApachePath "htdocs\army-leave"
Write-Host "==> Updating static files in $TargetDoc..." -ForegroundColor Cyan
if (Test-Path $TargetDoc) {
    Remove-Item -Path $TargetDoc -Recurse -Force
}
New-Item -ItemType Directory -Path $TargetDoc -Force | Out-Null
Copy-Item -Path (Join-Path $FrontendDir "dist\*") -Destination $TargetDoc -Recurse -Force

Write-Host "==> Restarting Node.js backend scheduled task..." -ForegroundColor Cyan
$TaskName = "ArmyLeaveManagementBackend"
if (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue) {
    Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 1
    Start-ScheduledTask -TaskName $TaskName
}

Write-Host "==> Restarting Apache service ($ServiceName)..." -ForegroundColor Cyan
Restart-Service -Name $ServiceName -Force

Write-Host "`nRedeploy complete! Refresh your browser." -ForegroundColor Green
