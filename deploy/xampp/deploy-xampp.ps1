<#
.SYNOPSIS
    Deploys the Army Leave Management System on Windows using XAMPP (Apache + MySQL) + Node.js.
.DESCRIPTION
    1. Removes any old standalone Apache24 integration if present.
    2. Installs backend/frontend npm dependencies (mysql2, etc.) and ensures backend/.env has MySQL config.
    3. Verifies XAMPP MySQL is reachable on 127.0.0.1:3306 and initializes/seeds the MySQL database.
    4. Builds the React frontend and copies it to <XamppPath>\htdocs\army-leave.
    5. Enables mod_proxy, mod_proxy_http, mod_rewrite, mod_headers, mod_deflate in XAMPP httpd.conf.
    6. Installs conf/extra/army-leave-xampp.conf (preserving /phpmyadmin access for Administrator).
    7. Registers/restarts XAMPP Apache & MySQL services and the Node.js backend Scheduled Task.
    8. Opens Windows Firewall TCP Port 80 for LAN access.
.EXAMPLE
    .\deploy-xampp.ps1
    .\deploy-xampp.ps1 -XamppPath "D:\xampp"
#>
param(
    [string]$XamppPath = "",
    [int]$BackendPort = 5050
)

$ErrorActionPreference = "Stop"

function Write-Step([string]$Msg) {
    Write-Host "`n==> $Msg" -ForegroundColor Cyan
}

$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Write-Host "ERROR: Please run PowerShell as Administrator." -ForegroundColor Red
    exit 1
}

$ScriptDir   = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = (Resolve-Path (Join-Path $ScriptDir "..\..")).Path
$BackendDir  = Join-Path $ProjectRoot "backend"
$FrontendDir = Join-Path $ProjectRoot "frontend"
$ConfSource  = Join-Path $ScriptDir "army-leave-xampp.conf"

# 1. Remove old standalone Apache24 folder/service integration if present
$oldApacheDeploy = Join-Path $ProjectRoot "deploy\apache24"
if (Test-Path (Join-Path $oldApacheDeploy "uninstall-apache24.ps1")) {
    Write-Step "Cleaning up old standalone Apache24 configuration..."
    try {
        & (Join-Path $oldApacheDeploy "uninstall-apache24.ps1")
    } catch {
        Write-Host "Note: Old Apache24 cleanup skipped ($($_.Exception.Message))" -ForegroundColor Yellow
    }
}

# 2. Locate XAMPP
Write-Step "Locating XAMPP installation..."
if (-not $XamppPath) {
    foreach ($cand in @("C:\xampp", "D:\xampp", "E:\xampp")) {
        if (Test-Path (Join-Path $cand "apache\bin\httpd.exe")) {
            $XamppPath = $cand
            break
        }
    }
}
$HttpdExe = if ($XamppPath) { Join-Path $XamppPath "apache\bin\httpd.exe" } else { "" }
if (-not $XamppPath -or -not (Test-Path $HttpdExe)) {
    Write-Host "ERROR: Could not find XAMPP (apache\bin\httpd.exe)." -ForegroundColor Red
    Write-Host "Install XAMPP to C:\xampp or pass -XamppPath 'D:\xampp'." -ForegroundColor Yellow
    exit 1
}
Write-Host "Found XAMPP at: $XamppPath" -ForegroundColor Green

# 3. Check Node.js & npm
Write-Step "Checking Node.js and npm..."
$NodeCmd = Get-Command "node.exe" -ErrorAction SilentlyContinue
$NpmCmd  = Get-Command "npm.cmd"  -ErrorAction SilentlyContinue
if (-not $NodeCmd -or -not $NpmCmd) {
    Write-Host "ERROR: Node.js (node.exe / npm.cmd) was not found in PATH." -ForegroundColor Red
    exit 1
}
$NodeExe = $NodeCmd.Source
Write-Host "Node.js: $(& $NodeExe -v)" -ForegroundColor Green

# 4. Ensure XAMPP MySQL is running on port 3306
Write-Step "Checking XAMPP MySQL server (port 3306)..."
$mysqlListening = Get-NetTCPConnection -LocalPort 3306 -State Listen -ErrorAction SilentlyContinue
if (-not $mysqlListening) {
    $mysqlSvc = Get-Service -Name "mysql" -ErrorAction SilentlyContinue
    if ($mysqlSvc) {
        Start-Service -Name "mysql"
    } else {
        $mysqldExe = Join-Path $XamppPath "mysql\bin\mysqld.exe"
        $mysqlIni  = Join-Path $XamppPath "mysql\bin\my.ini"
        if (Test-Path $mysqldExe) {
            Start-Process -FilePath $mysqldExe -ArgumentList "--defaults-file=`"$mysqlIni`"" -WindowStyle Hidden
            Start-Sleep -Seconds 3
        }
    }
}
$mysqlListening = Get-NetTCPConnection -LocalPort 3306 -State Listen -ErrorAction SilentlyContinue
if (-not $mysqlListening) {
    Write-Host "ERROR: MySQL is not listening on port 3306. Start MySQL from XAMPP Control Panel and re-run this script." -ForegroundColor Red
    exit 1
}
Write-Host "XAMPP MySQL is running on port 3306." -ForegroundColor Green

# 5. Install npm dependencies, configure backend/.env for MySQL, seed DB & build frontend
Write-Step "Installing dependencies & configuring MySQL environment..."
Push-Location $ProjectRoot
try {
    & npm.cmd run setup
    if ($LASTEXITCODE -ne 0) { throw "npm run setup failed." }

    # Ensure backend/.env has MySQL settings even if an old SQLite .env existed
    $BackendEnvFile = Join-Path $BackendDir ".env"
    if (Test-Path $BackendEnvFile) {
        $envText = Get-Content -Path $BackendEnvFile -Raw
        if ($envText -notmatch "DB_HOST=") {
            $envText = $envText.TrimEnd() + "`r`nDB_HOST=127.0.0.1`r`nDB_PORT=3306`r`nDB_USER=root`r`nDB_PASSWORD=`r`nDB_NAME=army_leave_management`r`n"
            $utf8NoBom = New-Object System.Text.UTF8Encoding $false
            [System.IO.File]::WriteAllText($BackendEnvFile, $envText, $utf8NoBom)
            Write-Host "Added MySQL connection variables to backend/.env" -ForegroundColor Green
        }
        if (-not $PSBoundParameters.ContainsKey("BackendPort")) {
            $envLine = Get-Content $BackendEnvFile | Where-Object { $_ -match "^\s*PORT\s*=\s*(\d+)" } | Select-Object -First 1
            if ($envLine -match "^\s*PORT\s*=\s*(\d+)") {
                $BackendPort = [int]$Matches[1]
            }
        }
    }

    Write-Step "Initializing & seeding MySQL database..."
    & npm.cmd run seed
    if ($LASTEXITCODE -ne 0) { throw "MySQL database seed failed." }

    Write-Step "Building React frontend (frontend/dist)..."
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw "Frontend build failed." }
} finally {
    Pop-Location
}

# 6. Copy built frontend to XAMPP htdocs
$DistDir   = Join-Path $FrontendDir "dist"
$TargetDoc = Join-Path $XamppPath "htdocs\army-leave"
Write-Step "Deploying frontend static files to $TargetDoc..."
if (Test-Path $TargetDoc) {
    Remove-Item -Path $TargetDoc -Recurse -Force
}
New-Item -ItemType Directory -Path $TargetDoc -Force | Out-Null
Copy-Item -Path (Join-Path $DistDir "*") -Destination $TargetDoc -Recurse -Force
Write-Host "Copied built frontend files." -ForegroundColor Green

# 7. Configure XAMPP Apache httpd.conf & VirtualHost
$HttpdConf     = Join-Path $XamppPath "apache\conf\httpd.conf"
$ExtraConfDir  = Join-Path $XamppPath "apache\conf\extra"
$ExtraConfDest = Join-Path $ExtraConfDir "army-leave-xampp.conf"

Write-Step "Configuring XAMPP Apache ($HttpdConf)..."
if (-not (Test-Path "$HttpdConf.bak")) {
    Copy-Item -Path $HttpdConf -Destination "$HttpdConf.bak" -Force
    Write-Host "Created backup: $HttpdConf.bak"
}

$confRaw = Get-Content -Path $HttpdConf -Raw
foreach ($mod in @("proxy_module", "proxy_http_module", "rewrite_module", "headers_module", "deflate_module")) {
    $pattern = "(?m)^\s*#\s*(LoadModule\s+$mod\s+modules/[^\r\n]+)"
    if ($confRaw -match $pattern) {
        $confRaw = [regex]::Replace($confRaw, $pattern, '$1')
        Write-Host "Enabled module: $mod" -ForegroundColor Green
    }
}

$includeLine = "Include conf/extra/army-leave-xampp.conf"
if ($confRaw -notmatch [regex]::Escape($includeLine)) {
    $confRaw = $confRaw.TrimEnd() + "`r`n`r`n# Army Leave Management System VirtualHost`r`n$includeLine`r`n"
    Write-Host "Added '$includeLine' to httpd.conf" -ForegroundColor Green
}

$utf8NoBom = New-Object System.Text.UTF8Encoding $false
[System.IO.File]::WriteAllText($HttpdConf, $confRaw, $utf8NoBom)

$xamppDocForward = $TargetDoc -replace '\\', '/'
$vhostContent = Get-Content -Path $ConfSource -Raw
$vhostContent = $vhostContent -replace 'Define LMS_DOCROOT ".*"', "Define LMS_DOCROOT `"$xamppDocForward`""
$vhostContent = $vhostContent -replace 'Define LMS_BACKEND_URL ".*"', "Define LMS_BACKEND_URL `"http://127.0.0.1:$BackendPort`""
[System.IO.File]::WriteAllText($ExtraConfDest, $vhostContent, $utf8NoBom)

Write-Step "Testing XAMPP Apache syntax (httpd.exe -t)..."
$testOutput = & $HttpdExe -t 2>&1
if ($LASTEXITCODE -ne 0) {
    Write-Host "Apache configuration test failed:" -ForegroundColor Red
    Write-Host $testOutput -ForegroundColor Red
    exit 1
}
Write-Host ($testOutput -join "`n") -ForegroundColor Green

# 8. Install/Restart XAMPP Apache Service
Write-Step "Starting XAMPP Apache service..."
$apacheSvc = Get-Service -Name "Apache2.4" -ErrorAction SilentlyContinue
if (-not $apacheSvc) {
    & $HttpdExe -k install -n "Apache2.4"
}
$apacheSvc = Get-Service -Name "Apache2.4" -ErrorAction SilentlyContinue
if ($apacheSvc) {
    Set-Service -Name "Apache2.4" -StartupType Automatic
    if ($apacheSvc.Status -eq "Running") {
        Restart-Service -Name "Apache2.4" -Force
    } else {
        Start-Service -Name "Apache2.4"
    }
} else {
    Start-Process -FilePath $HttpdExe -WindowStyle Hidden
}

# 9. Register & Start Windows Scheduled Task for Node.js Backend
$TaskName = "ArmyLeaveManagementBackend"
Write-Step "Configuring auto-start background task for Node.js backend ($TaskName)..."
$existingTask = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
if ($existingTask) {
    try { Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue } catch {}
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
}

$portListener = Get-NetTCPConnection -LocalPort $BackendPort -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($portListener -and $portListener.OwningProcess) {
    $proc = Get-Process -Id $portListener.OwningProcess -ErrorAction SilentlyContinue
    if ($proc -and $proc.ProcessName -eq "node") {
        Stop-Process -Id $proc.Id -Force
        Start-Sleep -Seconds 1
    }
}

$ServerJs = Join-Path $BackendDir "src\server.js"
$Action   = New-ScheduledTaskAction -Execute $NodeExe -Argument "`"$ServerJs`"" -WorkingDirectory $BackendDir
$Trigger  = New-ScheduledTaskTrigger -AtStartup
$Settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit (New-TimeSpan -Days 3650)
$TaskPrincipal = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest

Register-ScheduledTask -TaskName $TaskName -Action $Action -Trigger $Trigger -Settings $Settings -Principal $TaskPrincipal -Description "Runs the Army Leave Management System Node.js API backend on port $BackendPort." | Out-Null
Start-ScheduledTask -TaskName $TaskName

# 10. Open Port 80 in Windows Firewall
Write-Step "Configuring Windows Firewall for TCP Port 80..."
$RuleName = "Army Leave Management - XAMPP HTTP (80)"
if (-not (Get-NetFirewallRule -DisplayName $RuleName -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -DisplayName $RuleName -Direction Inbound -Protocol TCP -LocalPort 80 -Action Allow -Profile Any | Out-Null
}

# 11. Verify Health Check
Write-Step "Verifying deployment via http://127.0.0.1/api/health ..."
Start-Sleep -Seconds 3
try {
    $health = Invoke-RestMethod -Uri "http://127.0.0.1/api/health" -TimeoutSec 10
    Write-Host "Health Check PASSED: $($health | ConvertTo-Json -Compress)" -ForegroundColor Green
} catch {
    Write-Host "WARNING: Health check at http://127.0.0.1/api/health did not respond yet. Check XAMPP Apache logs or Node backend." -ForegroundColor Yellow
}

Write-Step "XAMPP Deployment Complete!"
Write-Host "App URL (this PC):        http://localhost/" -ForegroundColor Green
Write-Host "phpMyAdmin (Admin DB):    http://localhost/phpmyadmin/" -ForegroundColor Cyan
$lanIps = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -notlike "127.*" -and $_.IPAddress -notlike "169.254.*" -and $_.PrefixOrigin -ne "WellKnown" } |
    Select-Object -ExpandProperty IPAddress -Unique
if ($lanIps) {
    Write-Host "LAN URL (officers/soldiers):" -ForegroundColor Green
    foreach ($ip in $lanIps) {
        Write-Host "  -> http://$ip/" -ForegroundColor Yellow
    }
}
