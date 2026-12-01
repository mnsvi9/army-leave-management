        Write-Host "Module already enabled: $mod"
    } else {
        Write-Host "WARNING: Module line for $mod not found in httpd.conf" -ForegroundColor Yellow
    }
}

# Add Include for army-leave-management.conf if missing
$includeLine = "Include conf/extra/army-leave-management.conf"
if ($confRaw -notmatch [regex]::Escape($includeLine)) {
    $confRaw = $confRaw.TrimEnd() + "`r`n`r`n# Army Leave Management System VirtualHost`r`n$includeLine`r`n"
    Write-Host "Added '$includeLine' to httpd.conf" -ForegroundColor Green
}

$utf8NoBom = New-Object System.Text.UTF8Encoding $false
[System.IO.File]::WriteAllText($HttpdConf, $confRaw, $utf8NoBom)

# Write VirtualHost conf with resolved paths
if (-not (Test-Path $ExtraConfDir)) {
    New-Item -ItemType Directory -Path $ExtraConfDir -Force | Out-Null
}
$apacheDocRootForward = $TargetDoc -replace '\\', '/'
$vhostContent = Get-Content -Path $ConfSource -Raw
$vhostContent = $vhostContent -replace 'Define LMS_DOCROOT ".*"', "Define LMS_DOCROOT `"$apacheDocRootForward`""
$vhostContent = $vhostContent -replace 'Define LMS_BACKEND_URL ".*"', "Define LMS_BACKEND_URL `"http://127.0.0.1:$BackendPort`""
[System.IO.File]::WriteAllText($ExtraConfDest, $vhostContent, $utf8NoBom)
Write-Host "Wrote VirtualHost configuration: $ExtraConfDest" -ForegroundColor Green

# Validate Apache configuration syntax
Write-Step "Testing Apache 2.4 configuration syntax (httpd.exe -t)..."
$testOutput = & $HttpdExe -t 2>&1
if ($LASTEXITCODE -ne 0) {
    Write-Host "Apache configuration test failed:" -ForegroundColor Red
    Write-Host $testOutput -ForegroundColor Red
    exit 1
}
Write-Host ($testOutput -join "`n") -ForegroundColor Green

# 7. Install & Start/Restart Apache 2.4 Windows Service
Write-Step "Installing / Starting Apache Windows Service ($ServiceName)..."
$apacheSvc = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
if (-not $apacheSvc) {
    & $HttpdExe -k install -n $ServiceName
    if ($LASTEXITCODE -ne 0) {
        Write-Host "WARNING: httpd.exe -k install returned non-zero; checking service..." -ForegroundColor Yellow
    }
}
Set-Service -Name $ServiceName -StartupType Automatic
$apacheSvc = Get-Service -Name $ServiceName
if ($apacheSvc.Status -eq "Running") {
    Restart-Service -Name $ServiceName -Force
} else {
    Start-Service -Name $ServiceName
}
Write-Host "Apache service '$ServiceName' is running (Automatic startup)." -ForegroundColor Green

# 8. Register & Start Windows Scheduled Task for Node.js Backend
$TaskName = "ArmyLeaveManagementBackend"
Write-Step "Configuring auto-start background task for Node.js backend ($TaskName)..."
$existingTask = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
if ($existingTask) {
    try { Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue } catch {}
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
}

# Stop any manually started Node backend currently holding BackendPort
$portListener = Get-NetTCPConnection -LocalPort $BackendPort -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($portListener -and $portListener.OwningProcess) {
    $proc = Get-Process -Id $portListener.OwningProcess -ErrorAction SilentlyContinue
    if ($proc -and $proc.ProcessName -eq "node") {
        Write-Host "Stopping existing Node.js process (PID $($proc.Id)) on port $BackendPort..."
        Stop-Process -Id $proc.Id -Force
        Start-Sleep -Seconds 1
    }
}

# Ensure SQLite DB & seed exist before background start
$ServerJs = Join-Path $BackendDir "src\server.js"
$Action   = New-ScheduledTaskAction -Execute $NodeExe -Argument "`"$ServerJs`"" -WorkingDirectory $BackendDir
$Trigger  = New-ScheduledTaskTrigger -AtStartup
$Settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit (New-TimeSpan -Days 3650)
$TaskPrincipal = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest

Register-ScheduledTask -TaskName $TaskName -Action $Action -Trigger $Trigger -Settings $Settings -Principal $TaskPrincipal -Description "Runs the Army Leave Management System Node.js API backend on port $BackendPort." | Out-Null
Start-ScheduledTask -TaskName $TaskName
Write-Host "Scheduled Task '$TaskName' registered (AtStartup as SYSTEM) and started." -ForegroundColor Green

# 9. Configure Windows Firewall for Port 80
Write-Step "Configuring Windows Firewall rule for TCP Port 80..."
$RuleName = "Army Leave Management - Apache HTTP (80)"
$existingRule = Get-NetFirewallRule -DisplayName $RuleName -ErrorAction SilentlyContinue
if (-not $existingRule) {
    New-NetFirewallRule -DisplayName $RuleName -Direction Inbound -Protocol TCP -LocalPort 80 -Action Allow -Profile Any | Out-Null
    Write-Host "Firewall rule created: $RuleName" -ForegroundColor Green
} else {
    Write-Host "Firewall rule already exists: $RuleName"
}

# 10. Health check verification
Write-Step "Verifying deployment via http://127.0.0.1/api/health ..."
Start-Sleep -Seconds 3
try {
    $health = Invoke-RestMethod -Uri "http://127.0.0.1/api/health" -TimeoutSec 10
    Write-Host "Health Check PASSED: $($health | ConvertTo-Json -Compress)" -ForegroundColor Green
} catch {
    Write-Host "WARNING: Health check at http://127.0.0.1/api/health did not respond yet. Check Apache logs in $ApachePath\logs\army-leave-error.log or verify Node backend on port $BackendPort." -ForegroundColor Yellow
}

# Print LAN URLs
Write-Step "Deployment Complete!"
Write-Host "Access from this computer: http://localhost/" -ForegroundColor Green
$lanIps = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -notlike "127.*" -and $_.IPAddress -notlike "169.254.*" -and $_.PrefixOrigin -ne "WellKnown" } |
    Select-Object -ExpandProperty IPAddress -Unique

if ($lanIps) {
    Write-Host "Access from any officer/soldier computer on the LAN:" -ForegroundColor Green
    foreach ($ip in $lanIps) {
        Write-Host "  -> http://$ip/" -ForegroundColor Yellow
    }
}
Write-Host "`nBoth Apache2.4 and the Node.js backend will now start automatically on Windows boot."

