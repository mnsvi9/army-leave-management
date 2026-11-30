-- Army Leave Management System (Internal Prototype)
-- Central SQLite Relational Schema

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('personnel', 'admin_staff', 'approving_officer', 'administrator')),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS personnel (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE,
  personnel_id TEXT NOT NULL UNIQUE COLLATE NOCASE,
  full_name TEXT NOT NULL,
  designation TEXT NOT NULL,
  unit TEXT NOT NULL,
  contact_number TEXT,
  permanent_address TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS leave_categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  default_annual_limit INTEGER NOT NULL DEFAULT 0 CHECK (default_annual_limit >= 0),
  max_consecutive_days INTEGER NOT NULL DEFAULT 0 CHECK (max_consecutive_days >= 0),
  requires_document_note INTEGER NOT NULL DEFAULT 0 CHECK (requires_document_note IN (0, 1)),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS leave_balances (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  personnel_id INTEGER NOT NULL,
  category_id INTEGER NOT NULL,
  year INTEGER NOT NULL,
  entitled_days REAL NOT NULL DEFAULT 0 CHECK (entitled_days >= 0),
  used_days REAL NOT NULL DEFAULT 0 CHECK (used_days >= 0),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE (personnel_id, category_id, year),
  FOREIGN KEY (personnel_id) REFERENCES personnel(id) ON DELETE CASCADE,
  FOREIGN KEY (category_id) REFERENCES leave_categories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS approval_workflows (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  category_id INTEGER,
  completion_rule TEXT NOT NULL DEFAULT 'sequential_required' CHECK (completion_rule IN ('sequential_required', 'all_stages')),
  terminate_on_rejection INTEGER NOT NULL DEFAULT 1 CHECK (terminate_on_rejection IN (0, 1)),
  is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  FOREIGN KEY (category_id) REFERENCES leave_categories(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS workflow_stages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workflow_id INTEGER NOT NULL,
  stage_order INTEGER NOT NULL CHECK (stage_order >= 1),
  stage_label TEXT NOT NULL,
  officer_user_id INTEGER NOT NULL,
  is_required INTEGER NOT NULL DEFAULT 1 CHECK (is_required IN (0, 1)),
  is_optional INTEGER NOT NULL DEFAULT 0 CHECK (is_optional IN (0, 1)),
  UNIQUE (workflow_id, stage_order),
  FOREIGN KEY (workflow_id) REFERENCES approval_workflows(id) ON DELETE CASCADE,
  FOREIGN KEY (officer_user_id) REFERENCES users(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS leave_applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id TEXT NOT NULL UNIQUE,
  personnel_id INTEGER NOT NULL,
  category_id INTEGER NOT NULL,
  workflow_id INTEGER,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  total_days INTEGER NOT NULL CHECK (total_days >= 1),
  reason TEXT NOT NULL,
  contact_during_leave TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN (
    'Draft',
    'Submitted',
    'Under Verification',
    'Forwarded for Approval',
    'Approved',
    'Rejected',
    'Correction Required',
    'Cancelled'
  )),
  verified_by INTEGER,
  verified_at TEXT,
  verification_remarks TEXT,
  submitted_at TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  FOREIGN KEY (personnel_id) REFERENCES personnel(id) ON DELETE CASCADE,
  FOREIGN KEY (category_id) REFERENCES leave_categories(id) ON DELETE RESTRICT,
  FOREIGN KEY (workflow_id) REFERENCES approval_workflows(id) ON DELETE SET NULL,
  FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS application_officer_assignments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER NOT NULL,
  stage_order INTEGER NOT NULL CHECK (stage_order >= 1),
  stage_label TEXT NOT NULL,
  officer_user_id INTEGER NOT NULL,
  officer_name TEXT NOT NULL,
  officer_designation TEXT NOT NULL,
  is_required INTEGER NOT NULL DEFAULT 1 CHECK (is_required IN (0, 1)),
  forwarded_status TEXT NOT NULL DEFAULT 'Not Forwarded' CHECK (forwarded_status IN ('Not Forwarded', 'Forwarded')),
  forwarded_at TEXT,
  forwarded_by INTEGER,
  decision_status TEXT NOT NULL DEFAULT 'Not Forwarded' CHECK (decision_status IN (
    'Not Forwarded',
    'Pending Review',
    'Approved',
    'Rejected',
    'Correction Required'
  )),
  decision_at TEXT,
  rejection_reason TEXT,
  officer_remarks TEXT,
  UNIQUE (application_id, stage_order),
  FOREIGN KEY (application_id) REFERENCES leave_applications(id) ON DELETE CASCADE,
  FOREIGN KEY (officer_user_id) REFERENCES users(id) ON DELETE RESTRICT,
  FOREIGN KEY (forwarded_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS officer_decisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  assignment_id INTEGER NOT NULL,
  application_id INTEGER NOT NULL,
  officer_user_id INTEGER NOT NULL,
  officer_name TEXT NOT NULL,
  officer_designation TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('Approved', 'Rejected', 'Correction Required')),
  rejection_reason TEXT,
  remarks TEXT,
  decided_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  FOREIGN KEY (assignment_id) REFERENCES application_officer_assignments(id) ON DELETE CASCADE,
  FOREIGN KEY (application_id) REFERENCES leave_applications(id) ON DELETE CASCADE,
  FOREIGN KEY (officer_user_id) REFERENCES users(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS application_remarks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER NOT NULL,
  author_user_id INTEGER NOT NULL,
  author_name TEXT NOT NULL,
  author_role TEXT NOT NULL,
  remark_type TEXT NOT NULL CHECK (remark_type IN ('submission', 'verification', 'forwarding', 'approval', 'rejection', 'correction_request', 'resubmission', 'cancellation')),
  content TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  FOREIGN KEY (application_id) REFERENCES leave_applications(id) ON DELETE CASCADE,
  FOREIGN KEY (author_user_id) REFERENCES users(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_user_id INTEGER,
  actor_username TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  details TEXT,
  ip_address TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_users_role_active ON users(role, is_active);
CREATE INDEX IF NOT EXISTS idx_personnel_unit ON personnel(unit);
CREATE INDEX IF NOT EXISTS idx_leave_apps_status ON leave_applications(status);
CREATE INDEX IF NOT EXISTS idx_leave_apps_personnel ON leave_applications(personnel_id);
CREATE INDEX IF NOT EXISTS idx_assignments_app ON application_officer_assignments(application_id, stage_order);
CREATE INDEX IF NOT EXISTS idx_assignments_officer ON application_officer_assignments(officer_user_id, decision_status);
CREATE INDEX IF NOT EXISTS idx_officer_decisions_officer ON officer_decisions(officer_user_id, decided_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);
