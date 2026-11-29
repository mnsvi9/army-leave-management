# Army Leave Management System (LAN-Based Internal Prototype)

> **Disclaimer:** This is an internal administrative prototype built exclusively with fictional development data (`(Dev)` accounts and fictional unit names). It is **not** an officially approved Indian Army system and contains no classified, operational, or real deployment data.

---

## 1. Architecture Overview

- **Frontend (`frontend/`)**: React 18 + Vite + Tailwind CSS using a restrained administrative palette (`#2B310A`, `#4B5320`, `#6A7337`, `#929A68`, `#AEB3B8`). Automatically resolves the host computer's LAN IPv4 address for API calls (`http://<window.location.hostname>:5000/api`) unless overridden by `VITE_API_BASE_URL`.
- **Backend (`backend/`)**: Node.js + Express REST API listening on `0.0.0.0:5000`, using `bcrypt` password hashing, JWT authentication, strict server-side Role-Based Access Control (RBAC), and audit logging.
- **Central Database (`database/leave_management.sqlite`)**: Single central SQLite database managed exclusively by the host backend server (`WAL` mode + `PRAGMA foreign_keys = ON`). All LAN client computers read and write to this single database through the backend REST API.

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
| **Personnel / Soldier** | `soldier1` | `Soldier@1234` | `SOL-DEV-301` | Has sample applications (`Forwarded`, `Rejected`, `Correction Required`) |
| **Personnel / Soldier** | `soldier2` | `Soldier@1234` | `SOL-DEV-302` | Has sample `Approved` & `Under Verification` applications |
| **Personnel / Soldier** | `soldier3` | `Soldier@1234` | `SOL-DEV-303` | Has sample `Submitted` application |
| **Personnel (Inactive)** | `soldier4` | `Soldier@1234` | `SOL-DEV-304` | Inactive account (login blocked until Admin reactivates) |

---

## 3. Windows Setup & Installation

### Prerequisites

- **Node.js** (LTS v18, v20, or v22 recommended) with `npm`
- Windows 10 / Windows 11 on the host computer

### Step 1: Configure Environment Files

Open PowerShell in `C:\Users\manas\OneDrive\Desktop\Leave Management System\army-leave-management`:

```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

Edit `backend\.env` and replace `JWT_SECRET` with a strong random string before LAN use.

### Step 2: Install Dependencies

```powershell
cd backend
npm install
cd ..\frontend
npm install
cd ..
```

*(Optional)* To re-seed the database from scratch at any time:

```powershell
cd backend
npm run seed -- --force
cd ..
```

### Step 3: Start Backend & Frontend Servers

**Option A — Two PowerShell terminals:**

Terminal 1 (Backend on `0.0.0.0:5000`):
```powershell
cd backend
npm start
```

Terminal 2 (Frontend on `0.0.0.0:5173`):
```powershell
cd frontend
npm run dev
```

**Option B — Double-click `start-lan.bat`** in the `army-leave-management` folder after dependencies are installed.

---

## 4. LAN Deployment & Multi-Computer Access (Windows)

Once dependencies are installed, no internet connection is required for LAN operation.

### Step 1: Find the Host Computer's IPv4 Address

Run in PowerShell or Command Prompt on the **host computer**:

```powershell
ipconfig
```

Look for the active **Wi-Fi** or **Ethernet** adapter's **IPv4 Address**, for example:
`IPv4 Address. . . . . . . . . . . : 192.168.1.10`

The backend startup console also prints detected LAN IPv4 addresses automatically.

### Step 2: Allow Ports 5000 and 5173 in Windows Defender Firewall

Run PowerShell **as Administrator** on the host computer:

```powershell
New-NetFirewallRule -DisplayName "Army Leave Mgmt Backend (5000)" -Direction Inbound -Protocol TCP -LocalPort 5000 -Action Allow -Profile Private
New-NetFirewallRule -DisplayName "Army Leave Mgmt Frontend (5173)" -Direction Inbound -Protocol TCP -LocalPort 5173 -Action Allow -Profile Private
```

*(If your LAN network profile in Windows is set to Public instead of Private, either change the network profile to Private in Windows Settings or replace `-Profile Private` with `-Profile Any` on trusted internal networks.)*

### Step 3: Access from Other Computers on the Same LAN

On any other PC, tablet, or mobile browser connected to the same local network, open:

- **Frontend Portal**: `http://<HOST-IPV4>:5173` (e.g., `http://192.168.1.10:5173`)
- **Backend Health Check**: `http://<HOST-IPV4>:5000/api/health`

All client computers connect to the same central backend and SQLite database on the host machine—**do not** start separate backends or copy `.sqlite` files onto client PCs.

### Optional Production Static Build

To serve an optimized frontend bundle instead of Vite dev mode:

```powershell
cd frontend
npm run build
npx vite preview --host 0.0.0.0 --port 4173
```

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

- **Other LAN PCs cannot load the page (`ERR_CONNECTION_TIMED_OUT`)**:
  - Verify both computers are on the same subnet/Wi-Fi/LAN.
  - Ensure Windows Firewall allows inbound TCP `5000` and `5173`.
  - Confirm `ipconfig` IPv4 address matches the URL you typed, and that both `backend` (`0.0.0.0:5000`) and `frontend` (`0.0.0.0:5173`) terminals are running.
- **Login says Network Error from a LAN client**:
  - Check `http://<HOST-IPV4>:5000/api/health` from the client browser.
  - If you set `VITE_API_BASE_URL` in `frontend/.env`, ensure it uses the host's LAN IPv4 (not `localhost` or `127.0.0.1`). Better yet, leave `VITE_API_BASE_URL` commented out so `api.js` uses `window.location.hostname` automatically.
- **Native module build errors during `npm install` (`better-sqlite3` or `bcrypt`)**:
  - Use a standard Node.js LTS release (v18, v20, or v22) where prebuilt Windows x64 binaries are available.
  - If your machine lacks Visual Studio C++ Build Tools for a bleeding-edge Node version, install Node.js 20 LTS or 22 LTS, delete `backend/node_modules`, and re-run `npm install`.
- **Database locked errors**:
  - Ensure only one backend Node process is running against `database/leave_management.sqlite`.
