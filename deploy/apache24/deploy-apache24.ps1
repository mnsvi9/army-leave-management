<#
.SYNOPSIS
    Deploys the Army Leave Management System on Windows using Apache 2.4 + Node.js.
.DESCRIPTION
    1. Installs dependencies & builds the React frontend (frontend/dist).
    2. Copies the built frontend to <ApachePath>\htdocs\army-leave.
    3. Enables required Apache 2.4 modules (mod_proxy, mod_proxy_http, mod_rewrite, mod_headers, mod_deflate).
    4. Installs conf/extra/army-leave-management.conf and validates httpd.exe -t.
    5. Installs/restarts the Apache2.4 Windows Service on Port 80.
    6. Registers & starts a Windows Scheduled Task ("ArmyLeaveManagementBackend") so the Node.js API runs automatically at boot.
    7. Opens Windows Firewall TCP Port 80 for LAN access.
.EXAMPLE
    .\deploy-apache24.ps1
    .\deploy-apache24.ps1 -ApachePath "D:\Apache24"
#>
param(
    [string]$ApachePath = "",
    [int]$BackendPort = 5050,
    [string]$ServiceName = "Apache2.4"
)

$ErrorActionPreference = "Stop"

function Write-Step([string]$Msg) {
    Write-Host "`n==> $Msg" -ForegroundColor Cyan
}

# 1. Verify Administrator privileges
$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Write-Host "ERROR: Please run PowerShell as Administrator to install services, scheduled tasks, and firewall rules." -ForegroundColor Red
    exit 1
}

# Resolve project paths
$ScriptDir   = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = (Resolve-Path (Join-Path $ScriptDir "..\..")).Path
$BackendDir  = Join-Path $ProjectRoot "backend"
$FrontendDir = Join-Path $ProjectRoot "frontend"
$ConfSource  = Join-Path $ScriptDir "army-leave-management.conf"

# 2. Locate Apache 2.4
Write-Step "Locating Apache 2.4 installation..."
if (-not $ApachePath) {
    $candidates = @(
        "C:\xampp\apache",
        "C:\Apache24",
        "D:\Apache24",
        "C:\Program Files\Apache Software Foundation\Apache24",
        "C:\Program Files\Apache24"
    )
    foreach ($cand in $candidates) {
        # Skip missing locations first. This avoids Join-Path errors for
        # drives that do not exist (for example, D: on this computer).
        if (Test-Path -LiteralPath $cand -PathType Container) {
            $httpdCandidate = Join-Path $cand "bin\httpd.exe"
            if (Test-Path -LiteralPath $httpdCandidate -PathType Leaf) {
                $ApachePath = $cand
                break
            }
        }
    }
    if (-not $ApachePath) {
        $httpdCmd = Get-Command "httpd.exe" -ErrorAction SilentlyContinue
        if ($httpdCmd) {
            $ApachePath = Split-Path -Parent (Split-Path -Parent $httpdCmd.Source)
        }
    }
}

$HttpdExe = if ($ApachePath) { Join-Path $ApachePath "bin\httpd.exe" } else { "" }
if (-not $ApachePath -or -not (Test-Path $HttpdExe)) {
    Write-Host "ERROR: Could not find Apache 2.4 (bin\httpd.exe)." -ForegroundColor Red
    Write-Host "Install Apache 2.4 (e.g., from https://www.apachelounge.com/download/) to C:\Apache24" -ForegroundColor Yellow
    Write-Host "or pass -ApachePath 'C:\path\to\Apache24'." -ForegroundColor Yellow
    exit 1
}
Write-Host "Found Apache 2.4 at: $ApachePath" -ForegroundColor Green

# 3. Locate Node.js & npm
Write-Step "Checking Node.js and npm..."
$NodeCmd = Get-Command "node.exe" -ErrorAction SilentlyContinue
$NpmCmd  = Get-Command "npm.cmd"  -ErrorAction SilentlyContinue
if (-not $NodeCmd -or -not $NpmCmd) {
    Write-Host "ERROR: Node.js (node.exe / npm.cmd) was not found in PATH." -ForegroundColor Red
    exit 1
}
$NodeExe = $NodeCmd.Source
Write-Host "Node.js: $(& $NodeExe -v) ($NodeExe)" -ForegroundColor Green

# 4. Install dependencies & ensure .env files exist
Write-Step "Checking dependencies and .env files..."
Push-Location $ProjectRoot
try {
    if (-not (Test-Path (Join-Path $BackendDir "node_modules")) -or -not (Test-Path (Join-Path $FrontendDir "node_modules"))) {
        Write-Host "Running npm run setup..."
        & npm.cmd run setup
        if ($LASTEXITCODE -ne 0) { throw "npm run setup failed." }
    } elseif (-not (Test-Path (Join-Path $BackendDir ".env")) -or -not (Test-Path (Join-Path $FrontendDir ".env"))) {
        & $NodeExe (Join-Path $ProjectRoot "scripts\setup-env.js")
        if ($LASTEXITCODE -ne 0) { throw "setup-env.js failed." }
    }

    # Match BackendPort from backend/.env unless explicitly overridden on the CLI
    $BackendEnvFile = Join-Path $BackendDir ".env"
    if (-not $PSBoundParameters.ContainsKey("BackendPort") -and (Test-Path $BackendEnvFile)) {
        $envLine = Get-Content $BackendEnvFile | Where-Object { $_ -match "^\s*PORT\s*=\s*(\d+)" } | Select-Object -First 1
        if ($envLine -match "^\s*PORT\s*=\s*(\d+)") {
            $BackendPort = [int]$Matches[1]
            Write-Host "Using PORT=$BackendPort from backend/.env"
        }
    }

    # Build React frontend
    Write-Step "Building React frontend (frontend/dist)..."
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw "Frontend build failed." }
} finally {
    Pop-Location
}

# 5. Copy frontend/dist to Apache htdocs
$DistDir   = Join-Path $FrontendDir "dist"
$TargetDoc = Join-Path $ApachePath "htdocs\army-leave"
Write-Step "Deploying frontend static files to $TargetDoc..."
if (Test-Path $TargetDoc) {
    Remove-Item -Path $TargetDoc -Recurse -Force
}
New-Item -ItemType Directory -Path $TargetDoc -Force | Out-Null
Copy-Item -Path (Join-Path $DistDir "*") -Destination $TargetDoc -Recurse -Force
Write-Host "Copied built frontend files." -ForegroundColor Green

# 6. Configure Apache 2.4 httpd.conf & VirtualHost conf
$HttpdConf     = Join-Path $ApachePath "conf\httpd.conf"
$ExtraConfDir  = Join-Path $ApachePath "conf\extra"
$ExtraConfDest = Join-Path $ExtraConfDir "army-leave-management.conf"

Write-Step "Configuring Apache 2.4 ($HttpdConf)..."
if (-not (Test-Path "$HttpdConf.bak")) {
    Copy-Item -Path $HttpdConf -Destination "$HttpdConf.bak" -Force
    Write-Host "Created backup: $HttpdConf.bak"
}

$confRaw = Get-Content -Path $HttpdConf -Raw

# Enable required modules in httpd.conf
$requiredModules = @(
    "proxy_module",
    "proxy_http_module",
    "rewrite_module",
    "headers_module",
    "deflate_module"
)

foreach ($mod in $requiredModules) {
    $pattern = "(?m)^\s*#\s*(LoadModule\s+$mod\s+modules/[^\r\n]+)"
    if ($confRaw -match $pattern) {
        $confRaw = [regex]::Replace($confRaw, $pattern, '$1')
        Write-Host "Enabled module: $mod" -ForegroundColor Green
    } elseif ($confRaw -match "(?m)^\s*LoadModule\s+$mod\s+") {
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

$previousErrorActionPreference = $ErrorActionPreference
$ErrorActionPreference = "Continue"

$testOutput = & $HttpdExe -t 2>&1
$testExitCode = $LASTEXITCODE

$ErrorActionPreference = $previousErrorActionPreference

if ($testExitCode -ne 0) {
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
