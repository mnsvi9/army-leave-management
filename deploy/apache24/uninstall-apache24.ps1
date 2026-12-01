<#
.SYNOPSIS
    Removes the Army Leave Management System Apache 2.4 integration and background task.
    Does NOT delete your project source code or SQLite database.
#>
param(
    [string]$ApachePath = "",
    [string]$ServiceName = "Apache2.4"
)

$ErrorActionPreference = "Stop"

$TaskName = "ArmyLeaveManagementBackend"
if (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue) {
    Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
    Write-Host "Removed scheduled task: $TaskName" -ForegroundColor Green
}

if (-not $ApachePath) {
    foreach ($cand in @("C:\Apache24", "D:\Apache24", "C:\Program Files\Apache Software Foundation\Apache24", "C:\Program Files\Apache24", "C:\xampp\apache")) {
        if (Test-Path (Join-Path $cand "bin\httpd.exe")) {
            $ApachePath = $cand
            break
        }
    }
}

if ($ApachePath) {
    $HttpdConf = Join-Path $ApachePath "conf\httpd.conf"
    if (Test-Path $HttpdConf) {
        $raw = Get-Content -Path $HttpdConf -Raw
        $raw = $raw -replace "(?m)^# Army Leave Management System VirtualHost\r?\n?", ""
        $raw = $raw -replace "(?m)^Include conf/extra/army-leave-management\.conf\r?\n?", ""
        $utf8NoBom = New-Object System.Text.UTF8Encoding $false
        [System.IO.File]::WriteAllText($HttpdConf, $raw, $utf8NoBom)
    }

    $ExtraConf = Join-Path $ApachePath "conf\extra\army-leave-management.conf"
    if (Test-Path $ExtraConf) { Remove-Item $ExtraConf -Force }

    $TargetDoc = Join-Path $ApachePath "htdocs\army-leave"
    if (Test-Path $TargetDoc) { Remove-Item $TargetDoc -Recurse -Force }

    if (Get-Service -Name $ServiceName -ErrorAction SilentlyContinue) {
        Restart-Service -Name $ServiceName -Force
    }
    Write-Host "Removed Apache 2.4 site files and reloaded $ServiceName." -ForegroundColor Green
}
