<#
.SYNOPSIS
    Rebuilds the React frontend and restarts Node.js backend + XAMPP Apache after code changes.
#>
param(
    [string]$XamppPath = ""
)

$ErrorActionPreference = "Stop"

$ScriptDir   = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = (Resolve-Path (Join-Path $ScriptDir "..\..")).Path
$FrontendDir = Join-Path $ProjectRoot "frontend"

if (-not $XamppPath) {
    foreach ($cand in @("C:\xampp", "D:\xampp", "E:\xampp")) {
        if (Test-Path (Join-Path $cand "apache\bin\httpd.exe")) {
            $XamppPath = $cand
            break
        }
    }
}
if (-not $XamppPath) {
    Write-Host "ERROR: Could not find XAMPP. Pass -XamppPath 'D:\xampp'." -ForegroundColor Red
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

$TargetDoc = Join-Path $XamppPath "htdocs\army-leave"
Write-Host "==> Updating static files in $TargetDoc..." -ForegroundColor Cyan
if (Test-Path $TargetDoc) {
    Remove-Item -Path $TargetDoc -Recurse -Force
}
New-Item -ItemType Directory -Path $TargetDoc -Force | Out-Null
Copy-Item -Path (Join-Path $FrontendDir "dist\*") -Destination $TargetDoc -Recurse -Force

Write-Host "==> Restarting Node.js backend..." -ForegroundColor Cyan
$TaskName = "ArmyLeaveManagementBackend"
if (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue) {
    Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 1
    Start-ScheduledTask -TaskName $TaskName
}

if (Get-Service -Name "Apache2.4" -ErrorAction SilentlyContinue) {
    Write-Host "==> Restarting Apache service..." -ForegroundColor Cyan
    Restart-Service -Name "Apache2.4" -Force
}

Write-Host "`nRedeploy complete! Refresh your browser." -ForegroundColor Green
