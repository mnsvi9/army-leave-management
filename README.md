# Army Leave Management System (LAN-Based Internal Prototype)

> **Disclaimer:** This is an internal administrative prototype built exclusively with fictional development data (`(Dev)` accounts and fictional unit names). It is **not** an officially approved Indian Army system and contains no classified, operational, or real deployment data.

---

## 1. Architecture Overview

One computer on the LAN is the **host**. It runs a single Node.js server that does everything:

```
 Any device on the LAN (browser)
        │  http://<HOST-IP>:5050
        ▼
 Host computer ── Node.js server (0.0.0.0:5050)
                   ├─ /        → built React frontend (frontend/dist)
                   ├─ /api/*   → Express REST API (JWT + RBAC + audit log)
                   └─ database/leave_management.sqlite  (central database)
```

- **Frontend (`frontend/`)**: React 18 + Vite + Tailwind CSS. Calls the API at `/api` on the same address it was opened from, so it works from any LAN IP with no configuration.
- **Backend (`backend/`)**: Node.js + Express on `0.0.0.0:5050`. Serves the built frontend and the API from one port, with `bcrypt` password hashing, JWT auth, server-side RBAC and audit logging.
- **Central database (`database/leave_management.sqlite`)**: one SQLite file on the host (WAL mode, foreign keys on). It is created and seeded automatically the first time the server starts. Every LAN client reads and writes it through the API; nothing needs to be installed on client devices.

> Port **5050** is used instead of 5000 because macOS reserves 5000 for AirPlay Receiver. Change `PORT` in `backend/.env` if 5050 is taken.

---

## 2. Fictional Test Accounts (Initial Seed Data)

When the backend starts for the first time, it initializes `database/leave_management.sqlite` from `database/schema.sql` and seeds fictional development accounts:

| Role | Username | Password | Personnel ID | Notes |
| --- | --- | --- | --- | --- |
| **Administrator** | `admin` | `Admin@1234` | `ADM-DEV-001` | User registration, workflows, categories, balances, audit logs |
| **Unit Admin Staff** | `staff1` | `Staff@1234` | `CLK-DEV-101` | Verify applications, assign workflows, forward Stage 1, records |
| **Unit Admin Staff** | `staff2` | `Staff@1234` | `CLK-DEV-102` | Second staff account |
| **Approving Officer (Stage 1)** | `officer1` | `Officer@1234` | `OFF-DEV-201` | Platoon Commander |
| **Approving Officer (Stage 2)** | `officer2` | `Officer@1234` | `OFF-DEV-202` | Company Commander |
| **Approving Officer (Stage 3)** | `officer3` | `Officer@1234` | `OFF-DEV-203` | Unit Adjutant |
| **Approving Officer (Stage 4)** | `officer4` | `Officer@1234` | `OFF-DEV-204` | Commanding Officer |
| **Personnel / Soldier** | `soldier1` | `Soldier@1234` | `SOL-DEV-301` | Has sample `Approved` (with Leave Certificate & PDF download), `Forwarded`, `Rejected`, `Correction Required` |
| **Personnel / Soldier** | `soldier2` | `Soldier@1234` | `SOL-DEV-302` | Has sample `Approved` & `Under Verification` applications |
| **Personnel / Soldier** | `soldier3` | `Soldier@1234` | `SOL-DEV-303` | Has sample `Submitted` application |
| **Personnel (Inactive)** | `soldier4` | `Soldier@1234` | `SOL-DEV-304` | Inactive account (login blocked until Admin reactivates) |

---

## 3. Setup on the Host Computer (Windows, macOS or Linux)

### Prerequisites

- **Node.js 22 LTS or newer** with `npm` (needed by `better-sqlite3` v13)

### One-time install

From the `army-leave-management` folder:

```bash
npm run setup
```

This installs backend and frontend dependencies and creates `backend/.env` and `frontend/.env` (with a random `JWT_SECRET`).

### Start the LAN server

```bash
npm start
```

This builds the frontend and starts the single server. The console prints the addresses to open, e.g.:

```
Army Leave Management server listening on http://0.0.0.0:5050
  - This computer: http://localhost:5050
Open from any device on the same LAN:
  - [en0] http://192.168.1.10:5050
```

Shortcuts: double-click **`start-lan.bat`** on Windows, or run **`./start-lan.sh`** on macOS/Linux (they run setup automatically the first time).

### Deploy with Apache 2.4 (Windows Service, Port 80)

To serve the app automatically on `http://<HOST-IP>/` via **Apache 2.4** (with `/api` reverse-proxied to Node.js and both running automatically at Windows startup without clicking `start-lan.bat`), see [deploy/apache24/APACHE24_DEPLOYMENT.md](deploy/apache24/APACHE24_DEPLOYMENT.md) and run `deploy/apache24/deploy-apache24.ps1` in an elevated PowerShell prompt.

### Development mode (live reload)

```bash
npm run dev
```

Runs the backend (auto-restart) and the Vite dev server together. Open `http://localhost:5173` (or `http://<HOST-IP>:5173` from another device). Vite forwards `/api` to the backend on port 5050.

### Database commands

```bash
npm run seed:reset
```

Wipes the database and reloads the fictional seed data. To back up the live data, stop the server and copy `database/leave_management.sqlite` somewhere safe.

---

## 4. LAN Access from Other Devices

### Step 1: Find the host's IP address

- **Windows**: `ipconfig` → IPv4 Address of the active Wi-Fi/Ethernet adapter
- **macOS**: `ipconfig getifaddr en0`
- Or just read the addresses printed when the server starts.

### Step 2: Allow the port through the firewall

**Windows** (PowerShell as Administrator):

```powershell
New-NetFirewallRule -DisplayName "Army Leave Mgmt (5050)" -Direction Inbound -Protocol TCP -LocalPort 5050 -Action Allow -Profile Private
```

Add a second rule for `5173` only if you want LAN access to dev mode. If Windows marks your network as Public, switch it to Private (or use `-Profile Any` on a trusted network).

**macOS**: if the firewall is on (System Settings → Network → Firewall), allow incoming connections for `node` when prompted.

### Step 3: Open it from any device on the same network

`http://<HOST-IP>:5050` (e.g. `http://192.168.1.10:5050`) in any browser on a PC, tablet or phone. Health check: `http://<HOST-IP>:5050/api/health`.

Only the host runs the server. Do not start a second backend or copy the `.sqlite` file to other machines.

> Tip: give the host a fixed IP (a DHCP reservation in the router) so the address doesn't change.

---

## 5. Key Functional Flows to Verify

1. **Admin User Registration**: Log in as `admin`, open **User Management**, register a new Personnel or Approving Officer account, test duplicate username / Personnel ID rejection, deactivate/reactivate an account, and reset a password.
2. **Visual Approval Chain Tracker**: Log in as `soldier1` (`Soldier@1234`) and inspect:
   - `LVE-2026-0001`: Stage 1 `Approved`, Stage 2 `Pending Review`, Stages 3 & 4 `Not Forwarded`.
   - `LVE-2026-0002`: Stage 1 `Approved`, Stage 2 `Declined` — click the declined card or **View Rejection Reason** to open the custom Rejection Reason Modal.
   - `LVE-2026-0003`: Stage 1 `Correction Required` — click **View Correction Details** to inspect remarks, then click **Edit & Resubmit**.
3. **End-to-End Sequential Workflow**:
   - `soldier1` submits a new leave application.
   - `staff1` verifies and forwards it (`Stage 1` becomes `Pending Review`; Stages 2..N remain `Not Forwarded`).
   - `officer1` approves -> Stage 2 (`officer2`) automatically transitions from `Not Forwarded` to `Pending Review`.
   - When the final required officer approves, the application becomes `Approved` and leave balance `used_days` updates.
4. **Reports & CSV Export**: Log in as `admin`, `staff1`, or `officer1`, open **Reports & Exports**, filter by date/type/status, export CSV, or print/save PDF.

---

## 6. Troubleshooting Guide

- **Other devices can't load the page (timeout)**:
  - Make sure they are on the same Wi-Fi/LAN as the host (guest Wi-Fi networks often block device-to-device traffic).
  - Allow TCP `5050` in the host's firewall (see section 4).
  - Check the IP you typed matches one the server printed at startup.
- **"Port 5050 is already in use"**: set another `PORT` in `backend/.env` (and `VITE_BACKEND_URL` in `frontend/.env` for dev mode), then restart.
- **Login shows "Network Error"**: open `http://<HOST-IP>:5050/api/health` from that device. Leave `VITE_API_BASE_URL` commented out in `frontend/.env` so the frontend uses the same address it was opened from.
- **Page loads but shows an old version**: run `npm start` again (it rebuilds the frontend) or use `npm run dev`.
- **Native module build errors during install (`better-sqlite3` or `bcrypt`)**: use Node.js 22 or 24 LTS, delete `backend/node_modules`, and run `npm run setup` again.
- **Database locked errors**: make sure only one server process is running against `database/leave_management.sqlite`.
