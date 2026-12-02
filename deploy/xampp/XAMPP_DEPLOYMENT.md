# Deploying with XAMPP (Apache + MySQL + phpMyAdmin) on Windows

This project uses **XAMPP** for both **Apache HTTP Server (Port 80)** and **MySQL / MariaDB (Port 3306)**, giving the **Administrator** direct access to the central database via **phpMyAdmin** (`http://localhost/phpmyadmin/`).

---

## Architecture

```text
LAN Browser (http://<HOST-IP>/)
       │  Port 80 (HTTP)
       ▼
XAMPP Apache
  ├─ /*             ──► C:\xampp\htdocs\army-leave\ (React static build + SPA fallback)
  ├─ /phpmyadmin/*  ──► phpMyAdmin (Administrator MySQL access)
  └─ /api/*         ──► Reverse Proxy (mod_proxy_http) ──► http://127.0.0.1:5050/api/*
                                                                │
                                                                ▼
                                                  Node.js Express Backend
                                                  (Scheduled Task: ArmyLeaveManagementBackend)
                                                                │
                                                                ▼
                                                  XAMPP MySQL Server (127.0.0.1:3306)
                                                  Database: army_leave_management
```

---

## Prerequisites

1. **Node.js 22 LTS or newer** installed (`node -v`).
2. **XAMPP for Windows** installed (default: `C:\xampp`).
3. Start **MySQL** in the **XAMPP Control Panel** (or install it as a service).

---

## Step 1: Run the Automated XAMPP Deployment Script

Open **PowerShell as Administrator** and run:

```powershell
cd "C:\Users\manas\OneDrive\Desktop\Leave Management System\army-leave-management\deploy\xampp"
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\deploy-xampp.ps1
```

*(If XAMPP is installed on another drive such as `D:\xampp`, run `.\deploy-xampp.ps1 -XamppPath "D:\xampp"`.)*

### What `deploy-xampp.ps1` does automatically:
1. Installs npm dependencies (`mysql2`, etc.) and configures `backend/.env` for MySQL (`DB_HOST=127.0.0.1`, `DB_PORT=3306`, `DB_USER=root`, `DB_PASSWORD=`, `DB_NAME=army_leave_management`).
2. Creates the `army_leave_management` MySQL database, applies `database/schema.sql`, and seeds initial records.
3. Builds the React frontend (`frontend/dist`) and copies it to `C:\xampp\htdocs\army-leave`.
4. Enables `proxy_module`, `proxy_http_module`, `rewrite_module`, `headers_module`, and `deflate_module` in `C:\xampp\apache\conf\httpd.conf` and includes `conf/extra/army-leave-xampp.conf`.
5. Starts XAMPP Apache on Port 80, registers & starts the Node.js backend (`ArmyLeaveManagementBackend`) at startup, and opens Port 80 in Windows Firewall.

---

## Step 2: Accessing the App & Database

- **Application (Host PC)**: `http://localhost/`
- **Application (Officers & Soldiers on LAN)**: `http://<HOST-IP>/`
- **Database Access for Administrator (phpMyAdmin)**: `http://localhost/phpmyadmin/`
  - Select the **`army_leave_management`** database in phpMyAdmin to browse, query, export, or manage all tables (`users`, `personnel`, `leave_categories`, `leave_balances`, `approval_workflows`, `workflow_stages`, `leave_applications`, `application_officer_assignments`, `officer_decisions`, `application_remarks`, `audit_logs`).

---

## Updating After Code Changes

Run PowerShell as Administrator:

```powershell
cd "C:\Users\manas\OneDrive\Desktop\Leave Management System\army-leave-management\deploy\xampp"
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\redeploy-xampp.ps1
```
