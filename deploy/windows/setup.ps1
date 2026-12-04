<#
.SYNOPSIS
  Sets up the Unit Leave Management System on a Windows PC behind Apache.

.DESCRIPTION
  Run once from an Administrator PowerShell in the cloned repository:

      powershell -ExecutionPolicy Bypass -File .\deploy\windows\setup.ps1

  It checks the prerequisites, installs dependencies, creates the database and its
  account, writes backend\.env, builds the website, runs the server in the background
  (and at every boot), configures Apache as a reverse proxy and opens the firewall.
  Safe to run again: re-running after "git pull" updates the installation and keeps data.
  Every step stops with a clear message and a suggested fix if something is wrong.

.PARAMETER ApachePath
  Apache folder (the one containing bin\httpd.exe). Default: C:\Apache24.

.PARAMETER HttpPort
  Port Apache serves the site on. Default: 80.

.PARAMETER AppPort
  Internal port of the Node.js server (only reachable from this PC). Default: 5050.

.PARAMETER ImportSql
  Optional .sql backup to load into the database (for example a dump from the old host).

.PARAMETER SkipApache
  Do not configure Apache; serve the site directly from Node.js on AppPort instead.
#>
[CmdletBinding()]
param(
  [string]$ApachePath = 'C:\Apache24',
  [int]$HttpPort = 80,
  [int]$AppPort = 5050,
  [string]$ImportSql = '',
  [switch]$SkipApache
)

$ErrorActionPreference = 'Stop'
$DbName = 'army_leave_management'
$DbUser = 'alm'
$TaskName = 'UnitLeaveManagement'
$script:StepNo = 0
$script:StepName = ''
$script:TotalSteps = 12

# ---------------------------------------------------------------- helpers
function Step([string]$name) {
  $script:StepNo++
  $script:StepName = $name
  Write-Host ''
  Write-Host ("[{0}/{1}] {2}" -f $script:StepNo, $script:TotalSteps, $name) -ForegroundColor Cyan
}
function Ok([string]$msg) { Write-Host "      OK  $msg" -ForegroundColor Green }
function Info([string]$msg) { Write-Host "          $msg" -ForegroundColor Gray }
function Warn([string]$msg) { Write-Host "      !!  $msg" -ForegroundColor Yellow }

# Stops the script with the problem and how to fix it.
function Fail([string]$problem, [string]$fix) {
  $err = New-Object System.Exception($problem)
  $err.Data['fix'] = $fix
  throw $err
}

# Runs a program without letting its stderr abort the script; returns exit code and text.
function Run([string]$exe, [string[]]$arguments) {
  $old = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $out = & $exe @arguments 2>&1 | ForEach-Object { "$_" }
    $code = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $old
  }
  return [pscustomobject]@{ Code = $code; Output = (($out | Where-Object { $_ }) -join "`n") }
}

# Runs a program with its output shown live; returns the exit code.
function RunLive([string]$exe, [string[]]$arguments) {
  $old = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    # Out-Host: otherwise PowerShell captures the output into the return value and the window looks frozen
    & $exe @arguments 2>&1 | ForEach-Object { "$_" } | Out-Host
    return $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $old
  }
}

function Test-Port([string]$hostName, [int]$port) {
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $async = $client.BeginConnect($hostName, $port, $null, $null)
    if (-not $async.AsyncWaitHandle.WaitOne(2000)) { return $false }
    $client.EndConnect($async)
    return $true
  } catch {
    return $false
  } finally {
    $client.Close()
  }
}

function Get-Listener([int]$port) {
  Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
    Select-Object -First 1 |
    ForEach-Object { Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue }
}

function Read-EnvFile([string]$path) {
  $map = @{}
  if (Test-Path $path) {
    foreach ($line in Get-Content $path) {
      if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$') { $map[$Matches[1]] = $Matches[2].Trim() }
    }
  }
  return $map
}

function Set-EnvValues([string]$path, [hashtable]$values) {
  $lines = New-Object System.Collections.Generic.List[string]
  if (Test-Path $path) { foreach ($l in Get-Content $path) { $lines.Add($l) } }
  foreach ($key in $values.Keys) {
    $found = $false
    for ($i = 0; $i -lt $lines.Count; $i++) {
      if ($lines[$i] -match "^\s*$key\s*=") { $lines[$i] = "$key=$($values[$key])"; $found = $true }
    }
    if (-not $found) { $lines.Add("$key=$($values[$key])") }
  }
  [System.IO.File]::WriteAllLines($path, $lines, (New-Object System.Text.UTF8Encoding($false)))
}

function New-Password {
  $chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'.ToCharArray()
  $bytes = New-Object byte[] 24
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  return -join ($bytes | ForEach-Object { $chars[$_ % $chars.Length] })
}

function Invoke-Sql([string]$user, [string]$password, [string]$sql, [string]$database = '') {
  $argList = @('--protocol=TCP', '-h', '127.0.0.1', '-P', '3306', '-u', $user, '--default-character-set=utf8mb4', '-N', '-B', '-e', $sql)
  if ($database) { $argList += $database }
  $env:MYSQL_PWD = $password
  try { return Run $script:MysqlExe $argList } finally { Remove-Item Env:\MYSQL_PWD -ErrorAction SilentlyContinue }
}

# ---------------------------------------------------------------- main
try {
  Write-Host ''
  Write-Host '=== Unit Leave Management System - Windows setup ===' -ForegroundColor White
  if ($SkipApache) { $script:TotalSteps = 11 }

  # 1 ------------------------------------------------------------------
  Step 'Checking this PowerShell window'
  $principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
  if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Fail 'PowerShell is not running as Administrator.' 'Close this window, right-click Windows PowerShell > "Run as administrator", go to the project folder and run the command again.'
  }
  $Root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
  if (-not (Test-Path (Join-Path $Root 'package.json')) -or -not (Test-Path (Join-Path $Root 'backend\src\server.js'))) {
    Fail "Project files not found in $Root." 'Run the command from inside the cloned army-leave-management folder.'
  }
  $Backend = Join-Path $Root 'backend'
  Ok "Administrator, project folder $Root"

  # 2 ------------------------------------------------------------------
  Step 'Checking Node.js'
  $nodeCmd = Get-Command node.exe -ErrorAction SilentlyContinue
  if (-not $nodeCmd) {
    Fail 'Node.js is not installed (or not on PATH).' 'Install Node.js 22 LTS or newer from https://nodejs.org, then open a NEW Administrator PowerShell and run the command again.'
  }
  $NodeExe = $nodeCmd.Source
  $nodeVersion = (Run $NodeExe @('-v')).Output.Trim()
  $major = [int]($nodeVersion.TrimStart('v').Split('.')[0])
  if ($major -lt 22) {
    Fail "Node.js $nodeVersion is too old; version 22 or newer is required." 'Install the current LTS from https://nodejs.org (it replaces the old version), then run the command again.'
  }
  $NpmCmd = Join-Path (Split-Path $NodeExe) 'npm.cmd'
  if (-not (Test-Path $NpmCmd)) { $NpmCmd = 'npm.cmd' }
  Ok "Node.js $nodeVersion ($NodeExe)"

  # 3 ------------------------------------------------------------------
  Step 'Checking the MariaDB / MySQL server'
  $mysqlCmd = Get-Command mysql.exe -ErrorAction SilentlyContinue
  if ($mysqlCmd) { $script:MysqlExe = $mysqlCmd.Source }
  else {
    $candidates = @(
      Get-ChildItem 'C:\Program Files\MariaDB*\bin\mysql.exe' -ErrorAction SilentlyContinue
      Get-ChildItem 'C:\Program Files\MySQL\MySQL Server*\bin\mysql.exe' -ErrorAction SilentlyContinue
    ) | Sort-Object FullName -Descending
    if ($candidates) { $script:MysqlExe = $candidates[0].FullName }
  }
  if (-not $script:MysqlExe) {
    Fail 'MariaDB (or MySQL) is not installed.' 'Install MariaDB Server (MSI) from https://mariadb.org/download - set a root password and keep "Install as service" ticked - then run the command again.'
  }
  if (-not (Test-Port '127.0.0.1' 3306)) {
    $svc = Get-Service | Where-Object { $_.Name -match 'mariadb|mysql' } | Select-Object -First 1
    if ($svc -and $svc.Status -ne 'Running') {
      Info "Starting the $($svc.Name) service..."
      try { Start-Service $svc.Name; Start-Sleep -Seconds 3 } catch { }
    }
    if (-not (Test-Port '127.0.0.1' 3306)) {
      Fail 'The database server is not answering on port 3306.' 'Open services.msc, start the "MariaDB" (or "MySQL") service and set it to Automatic, then run the command again.'
    }
  }
  Ok "Database server running on port 3306 (client: $script:MysqlExe)"

  # 4 ------------------------------------------------------------------
  if (-not $SkipApache) {
    Step 'Checking Apache'
    $HttpdExe = Join-Path $ApachePath 'bin\httpd.exe'
    if (-not (Test-Path $HttpdExe)) {
      Fail "Apache not found at $ApachePath." "Download the Apache 2.4 Win64 zip from https://www.apachelounge.com/download/, extract the Apache24 folder to C:\ (so C:\Apache24\bin\httpd.exe exists) and install the Visual C++ Redistributable linked on that page. If Apache is elsewhere add: -ApachePath 'D:\path\to\Apache24'"
    }
    $v = Run $HttpdExe @('-v')
    if ($v.Code -ne 0) {
      Fail 'Apache is installed but cannot start (httpd.exe -v failed).' "Install the latest Microsoft Visual C++ Redistributable (x64) from https://aka.ms/vs/17/release/vc_redist.x64.exe, then run the command again. Details: $($v.Output)"
    }
    $other = Get-Listener $HttpPort
    if ($other -and $other.ProcessName -ne 'httpd') {
      Fail "Port $HttpPort is already used by '$($other.ProcessName)' (PID $($other.Id))." "Stop that program (for IIS: Stop-Service W3SVC; Set-Service W3SVC -StartupType Disabled), or run the command again with another port, e.g. -HttpPort 8080."
    }
    Ok (($v.Output -split "`n")[0])
  }

  # 5 ------------------------------------------------------------------
  Step 'Installing dependencies (npm run setup) - this can take a few minutes'
  Push-Location $Root
  try { $code = RunLive $NpmCmd @('run', 'setup') } finally { Pop-Location }
  if ($code -ne 0) {
    Fail "npm run setup failed (exit code $code). The error is shown above." 'Check the internet connection (npm downloads packages). If bcrypt fails to build, make sure Node.js is 22 or 24 LTS, delete backend\node_modules and run the command again.'
  }
  $EnvFile = Join-Path $Backend '.env'
  if (-not (Test-Path $EnvFile)) {
    Fail 'backend\.env was not created.' 'Copy backend\.env.example to backend\.env and run the command again.'
  }
  Ok 'Dependencies installed, backend\.env present'

  # 6 ------------------------------------------------------------------
  Step "Creating the database '$DbName' and its account '$DbUser'"
  $envMap = Read-EnvFile $EnvFile
  $AppDbPassword = ''
  if ($envMap['DB_USER'] -eq $DbUser -and $envMap['DB_PASSWORD']) {
    $check = Invoke-Sql $DbUser $envMap['DB_PASSWORD'] 'SELECT 1' $DbName
    if ($check.Code -eq 0) { $AppDbPassword = $envMap['DB_PASSWORD']; Ok 'Existing database account works - keeping it' }
  }
  if (-not $AppDbPassword) {
    $rootPassword = $null
    for ($try = 1; $try -le 3; $try++) {
      $secure = Read-Host "          Enter the MariaDB root password (set when MariaDB was installed)" -AsSecureString
      $plain = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
      $test = Invoke-Sql 'root' $plain 'SELECT 1'
      if ($test.Code -eq 0) { $rootPassword = $plain; break }
      Warn "Root login failed: $($test.Output)"
    }
    if ($null -eq $rootPassword) {
      Fail 'Could not log in to MariaDB as root after 3 attempts.' 'Use the root password chosen during the MariaDB install. If it is lost, reinstall MariaDB or reset the root password (see the MariaDB documentation), then run the command again.'
    }
    $AppDbPassword = New-Password
    $sql = @"
CREATE DATABASE IF NOT EXISTS $DbName CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS '$DbUser'@'localhost' IDENTIFIED BY '$AppDbPassword';
CREATE USER IF NOT EXISTS '$DbUser'@'127.0.0.1' IDENTIFIED BY '$AppDbPassword';
ALTER USER '$DbUser'@'localhost' IDENTIFIED BY '$AppDbPassword';
ALTER USER '$DbUser'@'127.0.0.1' IDENTIFIED BY '$AppDbPassword';
GRANT ALL PRIVILEGES ON $DbName.* TO '$DbUser'@'localhost';
GRANT ALL PRIVILEGES ON $DbName.* TO '$DbUser'@'127.0.0.1';
FLUSH PRIVILEGES;
"@
    $created = Invoke-Sql 'root' $rootPassword $sql
    $rootPassword = $null
    if ($created.Code -ne 0) {
      Fail 'Creating the database or its account failed.' "MariaDB said: $($created.Output)"
    }
    $check = Invoke-Sql $DbUser $AppDbPassword 'SELECT 1' $DbName
    if ($check.Code -ne 0) {
      Fail "The new account '$DbUser' cannot log in." "MariaDB said: $($check.Output)"
    }
    Ok "Database and account ready (password generated and saved only in backend\.env)"
  }

  # 7 ------------------------------------------------------------------
  Step 'Writing backend\.env'
  $listenHost = '127.0.0.1'
  if ($SkipApache) { $listenHost = '0.0.0.0' }
  Set-EnvValues $EnvFile @{
    PORT        = "$AppPort"
    HOST        = $listenHost
    NODE_ENV    = 'production'
    DB_HOST     = '127.0.0.1'
    DB_PORT     = '3306'
    DB_USER     = $DbUser
    DB_PASSWORD = $AppDbPassword
    DB_NAME     = $DbName
  }
  Ok "Server will listen on ${listenHost}:$AppPort"

  # 8 ------------------------------------------------------------------
  Step 'Loading data'
  if ($ImportSql) {
    if (-not (Test-Path $ImportSql)) { Fail "Backup file not found: $ImportSql" 'Check the path given to -ImportSql.' }
    $existing = Invoke-Sql $DbUser $AppDbPassword 'SELECT COUNT(*) FROM users' $DbName
    if ($existing.Code -eq 0 -and [int]$existing.Output -gt 0) {
      Warn "The database already has $($existing.Output) user account(s). Importing REPLACES all current data."
      $answer = Read-Host '          Type YES to replace it, anything else to skip the import'
      if ($answer -ne 'YES') { $ImportSql = '' ; Info 'Import skipped.' }
    }
    if ($ImportSql) {
      $full = (Resolve-Path $ImportSql).Path -replace '\\', '/'
      $imp = Invoke-Sql $DbUser $AppDbPassword "source $full" $DbName
      if ($imp.Code -ne 0) { Fail 'Importing the backup failed.' "MariaDB said: $($imp.Output)" }
      Ok "Imported $ImportSql"
    }
  } else {
    Info 'No -ImportSql given: an empty database gets the sample accounts on first start.'
  }

  # 9 ------------------------------------------------------------------
  Step 'Building the website (npm run build)'
  Push-Location $Root
  try { $code = RunLive $NpmCmd @('run', 'build') } finally { Pop-Location }
  if ($code -ne 0) {
    Fail "npm run build failed (exit code $code). The error is shown above." 'Run the command again; if it keeps failing, delete frontend\node_modules first so setup reinstalls it.'
  }
  Ok 'Website built (frontend\dist)'

  # 10 -----------------------------------------------------------------
  Step 'Starting the server in the background (and at every boot)'
  $Runner = Join-Path $PSScriptRoot 'run-server.cmd'
  $LogDir = Join-Path $Root 'logs'
  New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
  $LogFile = Join-Path $LogDir 'server.log'
  if (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue) {
    Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
  }
  $old = Get-Listener $AppPort
  if ($old) {
    if ($old.ProcessName -eq 'node') { Stop-Process -Id $old.Id -Force; Start-Sleep -Seconds 2 }
    else { Fail "Port $AppPort is used by '$($old.ProcessName)' (PID $($old.Id))." 'Stop that program, or run the command again with another port, e.g. -AppPort 5051.' }
  }
  $action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument "/c `"`"$Runner`" `"$NodeExe`"`"" -WorkingDirectory $Backend
  $trigger = New-ScheduledTaskTrigger -AtStartup
  $principalTask = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
  $settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
  Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Principal $principalTask -Settings $settings -Description 'Unit Leave Management System (Node.js server)' | Out-Null
  Start-ScheduledTask -TaskName $TaskName
  $healthy = $false
  for ($i = 0; $i -lt 45; $i++) {
    Start-Sleep -Seconds 2
    try {
      $r = Invoke-WebRequest -Uri "http://127.0.0.1:$AppPort/api/health" -UseBasicParsing -TimeoutSec 3
      if ($r.StatusCode -eq 200) { $healthy = $true; break }
    } catch { }
  }
  if (-not $healthy) {
    Write-Host '          Last lines of logs\server.log:' -ForegroundColor Yellow
    if (Test-Path $LogFile) { Get-Content $LogFile -Tail 25 | ForEach-Object { Write-Host "          $_" -ForegroundColor Yellow } }
    Fail 'The server did not start within 90 seconds.' "Read the log lines above (full log: $LogFile). Database errors mean the MariaDB service or the DB_ settings in backend\.env need attention."
  }
  Ok "Server running on 127.0.0.1:$AppPort (scheduled task '$TaskName', log: logs\server.log)"

  # 11 -----------------------------------------------------------------
  if (-not $SkipApache) {
    Step 'Configuring Apache (website in htdocs, /api forwarded to Node.js)'
    $conf = Join-Path $ApachePath 'conf\httpd.conf'
    $backup = "$conf.before-unit-leave"
    if (-not (Test-Path $backup)) { Copy-Item $conf $backup }
    $text = [System.IO.File]::ReadAllText($conf)
    $original = $text
    $srvRoot = $ApachePath -replace '\\', '/'
    $text = $text -replace '(?m)^Define SRVROOT .*$', "Define SRVROOT `"$srvRoot`""
    $text = $text -replace '(?m)^#\s*(LoadModule proxy_module modules/mod_proxy\.so)', '$1'
    $text = $text -replace '(?m)^#\s*(LoadModule proxy_http_module modules/mod_proxy_http\.so)', '$1'
    if ($HttpPort -ne 80) { $text = $text -replace '(?m)^Listen 80\s*$', "Listen $HttpPort" }
    if ($text -notmatch '(?m)^ServerName ') { $text = $text.TrimEnd() + "`r`nServerName localhost:$HttpPort`r`n" }
    if ($text -notmatch '(?m)^Include conf/extra/unit-leave\.conf') {
      $text = $text.TrimEnd() + "`r`n`r`n# Unit Leave Management System`r`nInclude conf/extra/unit-leave.conf`r`n"
    }
    # Website files go into htdocs; the original htdocs is kept once as htdocs.before-unit-leave.
    $htdocs = Join-Path $ApachePath 'htdocs'
    $htdocsBackup = Join-Path $ApachePath 'htdocs.before-unit-leave'
    if ((Test-Path $htdocs) -and -not (Test-Path $htdocsBackup)) { Copy-Item $htdocs $htdocsBackup -Recurse }
    New-Item -ItemType Directory -Force -Path $htdocs | Out-Null
    Get-ChildItem $htdocs -Force | Remove-Item -Recurse -Force
    Copy-Item (Join-Path $Root 'frontend\dist\*') $htdocs -Recurse -Force
    if (-not (Test-Path (Join-Path $htdocs 'index.html'))) { Fail "Copying the website into $htdocs failed." 'Check that frontend\dist exists (step 9) and that no program has files in htdocs open.' }
    Ok "Website copied to $htdocs (original kept in htdocs.before-unit-leave)"
    $site = @"
# Unit Leave Management System - written by deploy\windows\setup.ps1 (re-running it overwrites this file)
# Apache serves the website from htdocs and forwards /api to the Node.js server on this PC.
ProxyRequests Off
ProxyPreserveHost On
ProxyTimeout 120
ProxyPass        /api http://127.0.0.1:$AppPort/api
ProxyPassReverse /api http://127.0.0.1:$AppPort/api
<Directory "`${SRVROOT}/htdocs">
    # Page addresses like /login or /dashboard are handled by the React app
    FallbackResource /index.html
</Directory>
"@
    $enc = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText((Join-Path $ApachePath 'conf\extra\unit-leave.conf'), $site, $enc)
    [System.IO.File]::WriteAllText($conf, $text, $enc)
    $test = Run $HttpdExe @('-t')
    if ($test.Code -ne 0) {
      [System.IO.File]::WriteAllText($conf, $original, $enc)
      Fail 'Apache rejected the configuration, so the previous httpd.conf was put back.' "Apache said: $($test.Output)"
    }
    Ok 'Configuration valid (backup of the original: conf\httpd.conf.before-unit-leave)'
    $svc = Get-Service -Name 'Apache2.4' -ErrorAction SilentlyContinue
    if (-not $svc) {
      $inst = Run $HttpdExe @('-k', 'install')
      if ($inst.Code -ne 0) { Fail 'Installing the Apache service failed.' "Apache said: $($inst.Output)" }
      $svc = Get-Service -Name 'Apache2.4'
    }
    Set-Service -Name 'Apache2.4' -StartupType Automatic
    try { Restart-Service -Name 'Apache2.4' -Force } catch {
      Fail 'The Apache2.4 service would not start.' "Check $ApachePath\logs\error.log and Windows Event Viewer > Application. Error: $($_.Exception.Message)"
    }
    Start-Sleep -Seconds 2
    try { $r = Invoke-WebRequest -Uri "http://127.0.0.1:$HttpPort/api/health" -UseBasicParsing -TimeoutSec 10 } catch { $r = $null }
    if (-not $r -or $r.StatusCode -ne 200) {
      Fail "Apache is running but http://localhost:$HttpPort/api/health does not answer." "Check $ApachePath\logs\error.log. 'proxy: ... failed' means mod_proxy_http is not loaded or the Node.js server stopped."
    }
    try { $p = Invoke-WebRequest -Uri "http://127.0.0.1:$HttpPort/login" -UseBasicParsing -TimeoutSec 10 } catch { $p = $null }
    if (-not $p -or $p.Content -notmatch '<div id="root">') {
      Fail "Apache answers the API but not the website pages from htdocs." "Check that $htdocs contains index.html and that httpd.conf has DocumentRoot `"`${SRVROOT}/htdocs`". See $ApachePath\logs\error.log."
    }
    Ok "Apache service 'Apache2.4' running: website from htdocs, /api forwarded to Node.js"
  }

  # 12 -----------------------------------------------------------------
  Step 'Opening the firewall for other computers on the network'
  $publicPort = $HttpPort
  if ($SkipApache) { $publicPort = $AppPort }
  $ruleName = "Unit Leave Management (TCP $publicPort)"
  if (-not (Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -DisplayName $ruleName -Direction Inbound -Protocol TCP -LocalPort $publicPort -Action Allow -Profile Domain, Private | Out-Null
  }
  Ok "Inbound TCP $publicPort allowed on Domain and Private networks"
  $profileNames = (Get-NetConnectionProfile -ErrorAction SilentlyContinue | Where-Object { $_.NetworkCategory -eq 'Public' } | ForEach-Object { $_.Name })
  if ($profileNames) {
    Warn "Network '$($profileNames -join ', ')' is marked Public, so other PCs are blocked. Fix: Set-NetConnectionProfile -Name '<name>' -NetworkCategory Private"
  }

  # Done ---------------------------------------------------------------
  $suffix = ''
  if ($publicPort -ne 80) { $suffix = ":$publicPort" }
  Write-Host ''
  Write-Host '=== Setup complete ===' -ForegroundColor Green
  Write-Host "  This PC:            http://localhost$suffix"
  Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } |
    ForEach-Object { Write-Host "  Other PCs on LAN:   http://$($_.IPAddress)$suffix" }
  Write-Host ''
  Write-Host "  Server log:         $LogFile"
  Write-Host "  Restart the app:    run this same command again (or reboot the PC)"
  Write-Host '  Update later:       git pull, then run this same command again'
  if (-not $ImportSql) { Write-Host '  First login (new database only): admin / Admin@1234 - change it straight away.' }
  Write-Host ''
  exit 0
}
catch {
  Write-Host ''
  Write-Host '=== SETUP FAILED ===' -ForegroundColor Red
  if ($script:StepNo -gt 0) { Write-Host ("  Step {0}: {1}" -f $script:StepNo, $script:StepName) -ForegroundColor Red }
  Write-Host "  Problem: $($_.Exception.Message)" -ForegroundColor Red
  $fix = $_.Exception.Data['fix']
  if ($fix) { Write-Host "  Fix:     $fix" -ForegroundColor Yellow }
  else { Write-Host "  Where:   line $($_.InvocationInfo.ScriptLineNumber): $($_.InvocationInfo.Line.Trim())" -ForegroundColor DarkGray }
  Write-Host '  Nothing else was changed after this point. Fix the problem and run the same command again.' -ForegroundColor Gray
  Write-Host ''
  exit 1
}
