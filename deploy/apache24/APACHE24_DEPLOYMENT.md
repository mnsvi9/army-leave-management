# Deploying with Apache 2.4 on Windows (LAN)

This deployment setup serves the **Army Leave Management System** through **Apache HTTP Server 2.4** on **Port 80** (`http://<HOST-IP>/`), while reverse-proxying `/api/*` requests to the **Node.js + Express + SQLite** backend on `127.0.0.1:5050`.

With this setup:
- Officers and personnel simply open their browser to **`http://<HOST-IP>/`** (no port number needed).
- Both **Apache 2.4** (`Apache2.4` Windows Service) and the **Node.js backend** (`ArmyLeaveManagementBackend` Scheduled Task) start automatically when Windows boots — **no need to click `start-lan.bat`**.

---

## Architecture

```text
LAN Browser (http://192.168.0.102/)
       │  Port 80 (HTTP)
       ▼
Apache 2.4 (Windows Service: Apache2.4)
  ├─ /*      ──► C:\Apache24\htdocs\army-leave\ (React static build + SPA fallback)
  └─ /api/*  ──► Reverse Proxy (mod_proxy_http) ──► http://127.0.0.1:5050/api/*
                                                          │
                                                          ▼
                                            Node.js Express Backend
                                            (Scheduled Task: ArmyLeaveManagementBackend)
                                                          │
                                                          ▼
                                            database/leave_management.sqlite
```

---

## Prerequisites

1. **Node.js 22 LTS or newer** installed (`node -v`).
2. **Apache 2.4 for Windows** installed (for example in `C:\Apache24`, from Apache Lounge / XAMPP).
   - Make sure nothing else (such as IIS `W3SVC`) is occupying TCP Port `80`.

---

## Option A: Automated One-Command Deployment (Recommended)

Open **PowerShell as Administrator** and run:

```powershell
cd "C:\Users\manas\OneDrive\Desktop\Leave Management System\army-leave-management\deploy\apache24"
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\deploy-apache24.ps1
```

If Apache 2.4 is installed in a custom folder (for example `D:\Apache24`), pass `-ApachePath`:

```powershell
.\deploy-apache24.ps1 -ApachePath "D:\Apache24"
```

### What `deploy-apache24.ps1` does automatically

1. Runs `npm run setup` (if needed) and `npm run build` (`frontend/dist`).
2. Copies the built React files to `<ApachePath>\htdocs\army-leave`.
3. Creates a backup `httpd.conf.bak` and enables `proxy_module`, `proxy_http_module`, `rewrite_module`, `headers_module`, and `deflate_module` in `httpd.conf`.
4. Installs `conf/extra/army-leave-management.conf`, adds `Include conf/extra/army-leave-management.conf` to `httpd.conf`, and verifies syntax using `httpd.exe -t`.
5. Installs and starts the `Apache2.4` Windows Service (set to **Automatic** startup).
6. Registers and starts a Windows Scheduled Task named `ArmyLeaveManagementBackend` running `node.exe backend/src/server.js` at system startup as `SYSTEM`.
7. Adds a Windows Firewall inbound rule for **TCP Port 80**.
8. Tests `http://127.0.0.1/api/health` and prints your LAN URLs (e.g., `http://192.168.0.102/`).

---

## Option B: Manual Apache 2.4 Setup

If you prefer configuring Apache 2.4 manually:

1. **Build the frontend** from `army-leave-management`:
   ```powershell
   npm run setup
   npm run build
   ```
2. **Copy static files** from `frontend\dist\*` into `C:\Apache24\htdocs\army-leave\`.
3. **Edit `C:\Apache24\conf\httpd.conf`** and uncomment these lines:
   ```apache
   LoadModule proxy_module modules/mod_proxy.so
   LoadModule proxy_http_module modules/mod_proxy_http.so
   LoadModule rewrite_module modules/mod_rewrite.so
   LoadModule headers_module modules/mod_headers.so
   LoadModule deflate_module modules/mod_deflate.so
   ```
   Then add at the bottom of `httpd.conf`:
   ```apache
   Include conf/extra/army-leave-management.conf
   ```
4. **Copy VirtualHost config**:
   Copy `deploy\apache24\army-leave-management.conf` to `C:\Apache24\conf\extra\army-leave-management.conf` and verify `LMS_DOCROOT` points to `C:/Apache24/htdocs/army-leave`.
5. **Validate & start Apache**:
   ```powershell
   C:\Apache24\bin\httpd.exe -t
   C:\Apache24\bin\httpd.exe -k install -n Apache2.4
   Start-Service Apache2.4
   ```
6. **Keep Node.js backend running**:
   Start `node src/server.js` inside `backend\` (or register it in Task Scheduler so it starts automatically on boot).

---

## Updating After Code Changes

Whenever you edit frontend or backend code, run PowerShell as Administrator:

```powershell
cd "C:\Users\manas\OneDrive\Desktop\Leave Management System\army-leave-management\deploy\apache24"
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\redeploy.ps1
```

## Removing Apache 2.4 Integration

To remove the Apache site config and background task (without touching your source code or SQLite database):

```powershell
.\uninstall-apache24.ps1
```

---

## Troubleshooting

- **`503 Service Unavailable` when opening `/api/...`**:
  - The Node.js backend (`ArmyLeaveManagementBackend`) is not running on port `5050`.
  - Run `Get-ScheduledTask -TaskName ArmyLeaveManagementBackend` and `Start-ScheduledTask -TaskName ArmyLeaveManagementBackend`, or test `http://127.0.0.1:5050/api/health`.
- **Port 80 conflict (`httpd.exe` fails to start)**:
  - Check if IIS (`W3SVC`) or another service is listening on port 80:
    ```powershell
    Get-NetTCPConnection -LocalPort 80 -State Listen
    ```
  - Stop/disable IIS (`Stop-Service W3SVC; Set-Service W3SVC -StartupType Disabled`) if installed, then `Start-Service Apache2.4`.
- **Page works on host (`http://localhost/`), but not from other LAN PCs (`http://192.168.x.x/`)**:
  - Verify Windows Firewall allows inbound **TCP Port 80** (`New-NetFirewallRule -DisplayName "Apache HTTP 80" -Direction Inbound -Protocol TCP -LocalPort 80 -Action Allow -Profile Any`).
  - Confirm both devices are on the same LAN/Wi-Fi (not Guest Wi-Fi with client isolation).
