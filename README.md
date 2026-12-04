# Unit Leave Management System

A web-based leave management system for a military unit, built for the **Simulator Development Division**. Personnel apply for leave online, the application moves through a configurable chain of approving officers, and an approved application produces a printable leave certificate. The system runs on a single host computer and is used from any browser on the unit's local network (LAN).

> **Disclaimer:** This is an internal administrative prototype. All bundled sample data (accounts marked `(Dev)`, units and addresses) is fictional. It is not an officially approved system and contains no classified or operational data.

---

## Contents

1. [Features](#features)
2. [Approval workflows](#approval-workflows)
3. [Technology stack](#technology-stack)
4. [Architecture](#architecture)
5. [Requirements](#requirements)
6. [Installation](#installation)
7. [Deploying on Windows with Apache](#deploying-on-windows-with-apache)
8. [Configuration](#configuration)
9. [Running the application](#running-the-application)
10. [Sample accounts](#sample-accounts)
11. [Database](#database)
12. [Network access](#network-access)
13. [Project structure](#project-structure)
14. [Troubleshooting](#troubleshooting)
15. [Security notes](#security-notes)

---

## Features

### Public start page
- Unit strength by rank category (**OFFRs / JCOs / ORs**)
- Number of personnel currently on leave, by rank category
- Leave requests pending with each officer, shown as **OFFICER 1, OFFICER 2…** (no names are published)
- **Login** button leading to the sign-in page

### Personnel (JCOs and ORs)
- Apply for leave (Annual, Casual, Sick, Emergency) with leave dates, reason, a 10-digit contact number, address during leave and **NRS** (nearest railway station)
- Save drafts, edit, submit and cancel applications
- Track each application through its approval stages, with officer remarks shown as a colour-coded flowchart (green = approved, red = rejected)
- View leave balances per category
- Maintain their own **S/O (father's name)** and **home address** (Village, PO, Tehsil, District, State, PIN)
- View, print or download the **leave certificate** as a PDF once leave is approved

### Approving officers
- Review applications assigned to them; approve or reject with remarks (a reason is mandatory for rejection)
- See remarks from junior stages of the chain
- Apply for their own leave, which is reviewed **only by officers senior to them** (see [Approval workflows](#approval-workflows))
- Decision history and scoped reports

### Administrator
- Create, edit, activate/deactivate users and reset passwords; record rank category, S/O and home address
- Configure leave categories, annual entitlements and balances
- Build approval workflows separately for soldiers and for officers
- Reports with CSV export, and a full audit log of actions

### All users
- Dashboards with tiles that can be rearranged and resized; the layout is saved per user
- Role-based access enforced on the server for every request

---

## Approval workflows

An approval workflow is an ordered list of approving officers (**stages**). An application is forwarded to stage 1 on submission; each approval forwards it to the next stage, and approval by the last required stage marks it **Approved** and deducts the days from the leave balance. A rejection stops the process.

Every workflow applies to one of two groups:

| Group | Used for | How stages are read |
| --- | --- | --- |
| **Soldiers (JCOs & ORs)** | Leave of personnel | Every stage reviews the application in order |
| **Officers' own leave** | Leave of approving officers and OFFR-rank personnel | Stages are listed **junior to senior**; an officer's leave goes only to the stages after their own |

Example with the officers' chain *Platoon Cdr → Coy Cdr → Adjutant → CO*:

| Applicant | Reviewed by |
| --- | --- |
| Platoon Commander | Coy Cdr → Adjutant → CO |
| Company Commander | Adjutant → CO |
| Unit Adjutant | CO |
| Commanding Officer | No senior officer: the system asks the administrator to add one |

Selection rules:
- A workflow scoped to the leave category is preferred over a general one.
- If no officers' workflow exists, officers fall back to the soldiers' workflow.
- An officer can never approve their own leave, and junior officers cannot open a senior officer's application.

Workflows are managed under **Approval Workflows** in the administrator menu.

---

## Technology stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, React Router 6, Vite 7, Tailwind CSS 3, lucide-react icons, Public Sans font |
| Backend | Node.js 22+, Express 4, mysql2, JSON Web Tokens, bcrypt, helmet, morgan |
| Database | MariaDB 10+ or MySQL 8 |
| Documents | Leave certificate rendered in the browser and generated as PDF without external services |

---

## Architecture

```
 Browser on any LAN device
        │  http://<HOST-IP>:5050
        ▼
 Host computer ── Node.js server (0.0.0.0:5050)
                   ├─ /          → React application (frontend/dist)
                   ├─ /api/*     → REST API (JWT authentication, role checks, audit log)
                   └─ MariaDB / MySQL (port 3306) → army_leave_management database
```

- One process serves both the built frontend and the API on a single port, so client devices need nothing installed.
- The frontend calls the API on the same address it was opened from, so it works with any host IP without configuration.
- The database schema is created on first start, and new columns are added automatically on later starts (safe, non-destructive migrations).

---

## Requirements

**Host computer** (Windows, macOS or Linux):

| Software | Version | Notes |
| --- | --- | --- |
| Node.js | 22 LTS or newer | Includes `npm` |
| MariaDB or MySQL | MariaDB 10+ / MySQL 8 | Running as a service on port 3306 |
| Git | Any recent version | To clone and update the code |

**Client devices:** any modern browser on the same network.

---

## Installation

### 1. Install and start the database server

- **Windows:** install MariaDB Server (MSI) from mariadb.org, set a root password and keep *Install as service* selected.
- **macOS (Homebrew):** `brew install mariadb` then `brew services start mariadb`.
- **Linux:** install the `mariadb-server` package and enable the service.

### 2. Create the database and an application account

Open the MariaDB/MySQL console as an administrator and run, choosing your own password:

```sql
CREATE DATABASE army_leave_management CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'alm'@'localhost' IDENTIFIED BY 'choose-a-strong-password';
GRANT ALL PRIVILEGES ON army_leave_management.* TO 'alm'@'localhost';
FLUSH PRIVILEGES;
```

### 3. Get the code and install dependencies

```bash
git clone https://github.com/mnsvi9/army-leave-management.git
```

```bash
cd army-leave-management
```

```bash
npm run setup
```

`npm run setup` installs the backend and frontend dependencies and creates `backend/.env` and `frontend/.env` from the examples, with a randomly generated `JWT_SECRET`.

### 4. Point the backend at the database

Edit `backend/.env` and set the database credentials from step 2:

```
DB_USER=alm
DB_PASSWORD=choose-a-strong-password
```

### 5. Start the server

```bash
npm start
```

On the first start the schema is created and the [sample accounts](#sample-accounts) are loaded. The console lists the addresses to open:

```
Army Leave Management server listening on http://0.0.0.0:5050
  - This computer: http://localhost:5050
Open from any device on the same LAN:
  - [en0] http://192.168.1.10:5050
```

## Deploying on Windows with Apache

One PowerShell command sets up a Windows 10/11 PC as the server, with Apache in front of the app.

### 1. Install the prerequisites (once)

| Software | Where | Notes |
|---|---|---|
| Git | https://git-scm.com/download/win | Default options |
| Node.js 22 LTS or newer | https://nodejs.org | Default options |
| MariaDB Server (MSI) | https://mariadb.org/download | Set a **root password** and keep **Install as service** ticked |
| Apache 2.4 Win64 | https://www.apachelounge.com/download/ | Extract the `Apache24` folder to `C:\` so `C:\Apache24\bin\httpd.exe` exists |
| Visual C++ Redistributable x64 | https://aka.ms/vs/17/release/vc_redist.x64.exe | Needed by Apache |

### 2. Clone the repository

```powershell
cd C:\
git clone https://github.com/mnsvi9/army-leave-management.git
cd army-leave-management
```

### 3. Run the setup command

Open **Windows PowerShell as Administrator** (right-click, *Run as administrator*), go to the project folder and run:

```powershell
powershell -ExecutionPolicy Bypass -File .\deploy\windows\setup.ps1
```

It asks for the MariaDB root password once, then:

1. Checks Node.js, MariaDB and Apache (and that port 80 is free).
2. Installs dependencies and creates `backend\.env` with a random JWT secret.
3. Creates the `army_leave_management` database and an `alm` account with a generated password (stored only in `backend\.env`).
4. Builds the website.
5. Runs the server in the background as the scheduled task `UnitLeaveManagement`, which starts at every boot and restarts the server if it stops.
6. Copies the built website into `C:\Apache24\htdocs` and configures Apache to serve it, forwarding only `/api` requests to the Node.js server. It also installs Apache as the `Apache2.4` service. The originals are kept as `htdocs.before-unit-leave` and `httpd.conf.before-unit-leave`.
7. Opens the firewall port for Domain and Private networks.

Each step prints `OK` or stops with **SETUP FAILED**, the problem and the fix. Fix it and run the same command again; it is safe to repeat.

When it finishes, it prints the addresses: `http://localhost` on the server, and `http://<server-ip>` for the other PCs on the LAN.

### Options

| Option | Example | Purpose |
|---|---|---|
| `-ImportSql` | `-ImportSql D:\backup.sql` | Load a backup from the old server, including its users and leave records |
| `-HttpPort` | `-HttpPort 8080` | Serve on another port, for example when IIS uses 80 |
| `-ApachePath` | `-ApachePath D:\Apache24` | Apache is not in `C:\Apache24` |
| `-SkipApache` | `-SkipApache` | No Apache; serve directly from Node.js on port 5050 |

Example: `powershell -ExecutionPolicy Bypass -File .\deploy\windows\setup.ps1 -ImportSql D:\backup.sql`

To make the backup on the old server: `mysqldump -u root -p army_leave_management > backup.sql`

### Updating and maintenance

- **Update:** `git pull`, then run the setup command again. It rebuilds the website, copies it into `htdocs` again and keeps the data.
- **Server log:** `logs\server.log` in the project folder.
- **Apache log:** `C:\Apache24\logs\error.log`.
- **Restart the app:** run the setup command again, or reboot the PC.
- **Network marked Public:** other PCs are blocked; run `Set-NetConnectionProfile -Name "<network name>" -NetworkCategory Private`.

---

## Configuration

All backend settings live in `backend/.env` (see `backend/.env.example`).

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `5050` | HTTP port (5000 is avoided because macOS reserves it) |
| `HOST` | `0.0.0.0` | Listen on all network interfaces |
| `JWT_SECRET` | generated | Secret used to sign login tokens; keep it private |
| `JWT_EXPIRES_IN` | `12h` | Login session lifetime |
| `DB_HOST` / `DB_PORT` | `127.0.0.1` / `3306` | Database server address |
| `DB_USER` / `DB_PASSWORD` | `root` / empty | Database account |
| `DB_NAME` | `army_leave_management` | Database name |
| `CORS_ORIGIN` | `*` | Allowed browser origins |
| `BCRYPT_ROUNDS` | `10` | Password hashing cost |

`frontend/.env` is only needed for development mode (`VITE_BACKEND_URL`, the backend address the Vite dev server forwards `/api` to).

---

## Running the application

| Command | Description |
| --- | --- |
| `npm run setup` | Install dependencies and create `.env` files (first time only) |
| `npm start` | Build the frontend and start the server |
| `npm run serve` | Start the server without rebuilding the frontend |
| `npm run dev` | Development mode: backend with auto-restart plus the Vite dev server on port 5173 |
| `npm run build` | Build the frontend only |
| `npm run seed` | Load sample data into an empty database |
| `npm run seed:reset` | **Erase all data** and reload the sample data |

Launchers: `start-lan.bat` (Windows) and `./start-lan.sh` (macOS/Linux) run setup if needed and then start the server.

To keep the server running on macOS while the screen is locked, start it with `caffeinate -i npm start`. On Windows it can be installed as a service with a tool such as NSSM (run `npm run build` first, then run `node src/server.js` from the `backend` folder as the service).

**Updating:** `git pull`, then `npm run setup` if dependencies changed, then restart with `npm start`. Database changes are applied automatically on start.

---

## Sample accounts

Loaded automatically into an empty database. **Change or deactivate these before real use.**

| Role | Username | Password | Personnel ID | Notes |
| --- | --- | --- | --- | --- |
| Administrator | `admin` | `Admin@1234` | `ADM-DEV-001` | Users, workflows, categories, reports, audit log |
| Approving Officer | `officer1` | `Officer@1234` | `OFF-DEV-201` | Platoon Commander (stage 1) |
| Approving Officer | `officer2` | `Officer@1234` | `OFF-DEV-202` | Company Commander (stage 2) |
| Approving Officer | `officer3` | `Officer@1234` | `OFF-DEV-203` | Unit Adjutant (stage 3) |
| Approving Officer | `officer4` | `Officer@1234` | `OFF-DEV-204` | Commanding Officer (stage 4) |
| OR | `soldier1` | `Soldier@1234` | `SOL-DEV-301` | Approved (with certificate), forwarded and rejected applications |
| OR | `soldier2` | `Soldier@1234` | `SOL-DEV-302` | Approved Casual Leave |
| OR | `soldier3` | `Soldier@1234` | `SOL-DEV-303` | Application pending at stage 1 |
| OR (inactive) | `soldier4` | `Soldier@1234` | `SOL-DEV-304` | Login blocked until reactivated |
| JCO | `jco1` | `Jco@1234` | `JCO-DEV-501` | Subedar |
| JCO | `jco2` | `Jco@1234` | `JCO-DEV-502` | Naib Subedar |

Sample workflows: *Standard 4-Stage Command Approval Chain* (soldiers, default), *Short Casual Leave Chain* (soldiers, Casual Leave) and *Officers' Leave Chain* (officers).

---

## Database

- **Schema:** `database/schema.sql`. Main tables: `users`, `personnel`, `leave_categories`, `leave_balances`, `approval_workflows`, `workflow_stages`, `leave_applications`, `application_officer_assignments`, `officer_decisions`, `application_remarks`, `audit_logs`.
- **Migrations:** run automatically at start-up and only ever add missing columns; existing data is never removed.
- **Backup:**

  ```bash
  mariadb-dump -u alm -p --single-transaction army_leave_management > alm-backup.sql
  ```

- **Restore** into an empty database:

  ```bash
  mariadb -u alm -p army_leave_management < alm-backup.sql
  ```

- **Direct access for administrators:** tools such as HeidiSQL or DBeaver can connect to the database server. Create a separate database account for each person and grant only the access they need, for example:

  ```sql
  CREATE USER 'manager'@'192.168.1.%' IDENTIFIED BY 'choose-a-strong-password';
  GRANT ALL PRIVILEGES ON army_leave_management.* TO 'manager'@'192.168.1.%';
  ```

  For remote connections set `bind-address = 0.0.0.0` in the server configuration and allow port 3306 through the firewall. Renaming or removing columns used by the application will break it; take a backup before schema changes.

---

## Network access

1. **Find the host's IP address:** it is printed when the server starts (or use `ipconfig` on Windows, `ipconfig getifaddr en0` on macOS).
2. **Allow the port through the firewall:**
   - Windows (PowerShell as Administrator):

     ```powershell
     New-NetFirewallRule -DisplayName "Unit Leave Management (5050)" -Direction Inbound -Protocol TCP -LocalPort 5050 -Action Allow -Profile Private
     ```

   - macOS: allow incoming connections for `node` when prompted.
3. **Open** `http://<HOST-IP>:5050` from any device on the same network. Health check: `http://<HOST-IP>:5050/api/health`.

Give the host a fixed IP address (a DHCP reservation) so the address does not change. Run only one server against a database at a time.

---

## Project structure

```
army-leave-management/
├── backend/
│   └── src/
│       ├── app.js, server.js       Express app and HTTP server
│       ├── controllers/            Request handlers (auth, applications, officer, admin, staff, reports, public)
│       ├── routes/                 API routes and role checks
│       ├── services/               Approval workflow engine, audit logging
│       ├── middleware/             Authentication and role-based access
│       ├── database/               Connection, migrations, sample data
│       └── utils/                  Dates, passwords, CSV export, home-address helpers
├── frontend/
│   ├── public/                     Logo and favicon
│   └── src/
│       ├── pages/                  One page per screen
│       ├── components/             Shared UI (certificate, dashboard grid, modals…)
│       ├── layouts/                Authenticated page layout and navigation
│       ├── context/                Login state
│       ├── services/               API client
│       └── utils/                  Formatters and PDF certificate generator
├── database/schema.sql             Database schema
├── scripts/                        Setup and development helpers
├── start-lan.bat / start-lan.sh    One-click launchers
└── package.json                    Top-level commands
```

---

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `ECONNREFUSED 127.0.0.1:3306` on start | The database server is not running. Start the MariaDB/MySQL service. |
| `Access denied for user` | Check `DB_USER` and `DB_PASSWORD` in `backend/.env`. |
| `Port 5050 is already in use` | Another server is running. Stop it, or set a different `PORT` in `backend/.env`. |
| Build fails: cannot resolve `@fontsource-variable/public-sans` | Dependencies are missing. Run `npm run setup`. |
| Other devices time out | Check they are on the same network (guest Wi-Fi often isolates devices), allow port 5050 in the firewall, and use an address printed at start-up. |
| Page shows an old version | Restart with `npm start` (it rebuilds the frontend) and refresh the browser. |
| Officer's leave fails with "no senior officer" | The officer is the last stage of the officers' workflow. Add a senior officer to it. |
| Certificate shows blank lines | The applicant's S/O or home address, or the application's NRS, has not been filled in. |

---

## Security notes

- Passwords are stored as bcrypt hashes; sessions use signed JSON Web Tokens.
- Every API request is checked against the user's role on the server, and important actions are written to the audit log.
- The public start page shows only counts; no names or personal details are published.
- `backend/.env` holds the database password and token secret and is excluded from version control. Never commit it.
- Change the sample account passwords, use a strong database password and keep `JWT_SECRET` private before using the system with real data.
