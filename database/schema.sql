-- Army Leave Management System
-- Central MySQL / MariaDB Relational Schema (MariaDB 10+ / MySQL 8 compatible)

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(64) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('personnel', 'admin_staff', 'approving_officer', 'administrator') NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at VARCHAR(32) NOT NULL DEFAULT '',
  updated_at VARCHAR(32) NOT NULL DEFAULT '',
  last_login_at VARCHAR(32) NULL,
  INDEX idx_users_role_active (role, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS personnel (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL UNIQUE,
  personnel_id VARCHAR(64) NOT NULL UNIQUE,
  full_name VARCHAR(150) NOT NULL,
  designation VARCHAR(150) NOT NULL,
  rank_category ENUM('OFFR', 'JCO', 'OR') NOT NULL DEFAULT 'OR',
  unit VARCHAR(150) NOT NULL,
  contact_number VARCHAR(64) NULL,
  permanent_address TEXT NULL,
  father_name VARCHAR(150) NULL,
  addr_village VARCHAR(150) NULL,
  addr_po VARCHAR(150) NULL,
  addr_tehsil VARCHAR(150) NULL,
  addr_district VARCHAR(150) NULL,
  addr_state VARCHAR(150) NULL,
  addr_pin VARCHAR(6) NULL,
  created_at VARCHAR(32) NOT NULL DEFAULT '',
  updated_at VARCHAR(32) NOT NULL DEFAULT '',
  INDEX idx_personnel_unit (unit),
  CONSTRAINT fk_personnel_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS leave_categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL UNIQUE,
  description TEXT NULL,
  default_annual_limit INT NOT NULL DEFAULT 0,
  max_consecutive_days INT NOT NULL DEFAULT 0,
  requires_document_note TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at VARCHAR(32) NOT NULL DEFAULT '',
  updated_at VARCHAR(32) NOT NULL DEFAULT ''
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS leave_balances (
  id INT AUTO_INCREMENT PRIMARY KEY,
  personnel_id INT NOT NULL,
  category_id INT NOT NULL,
  year INT NOT NULL,
  entitled_days DOUBLE NOT NULL DEFAULT 0,
  used_days DOUBLE NOT NULL DEFAULT 0,
  updated_at VARCHAR(32) NOT NULL DEFAULT '',
  UNIQUE KEY uq_leave_balance (personnel_id, category_id, year),
  CONSTRAINT fk_balance_personnel FOREIGN KEY (personnel_id) REFERENCES personnel(id) ON DELETE CASCADE,
  CONSTRAINT fk_balance_category FOREIGN KEY (category_id) REFERENCES leave_categories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS approval_workflows (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL UNIQUE,
  description TEXT NULL,
  category_id INT NULL,
  applies_to ENUM('soldiers', 'officers') NOT NULL DEFAULT 'soldiers',
  completion_rule ENUM('sequential_required', 'all_stages') NOT NULL DEFAULT 'sequential_required',
  terminate_on_rejection TINYINT(1) NOT NULL DEFAULT 1,
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at VARCHAR(32) NOT NULL DEFAULT '',
  updated_at VARCHAR(32) NOT NULL DEFAULT '',
  CONSTRAINT fk_wf_category FOREIGN KEY (category_id) REFERENCES leave_categories(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS workflow_stages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  workflow_id INT NOT NULL,
  stage_order INT NOT NULL,
  stage_label VARCHAR(150) NOT NULL,
  officer_user_id INT NOT NULL,
  is_required TINYINT(1) NOT NULL DEFAULT 1,
  is_optional TINYINT(1) NOT NULL DEFAULT 0,
  UNIQUE KEY uq_wf_stage (workflow_id, stage_order),
  CONSTRAINT fk_stage_wf FOREIGN KEY (workflow_id) REFERENCES approval_workflows(id) ON DELETE CASCADE,
  CONSTRAINT fk_stage_officer FOREIGN KEY (officer_user_id) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS leave_applications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  application_id VARCHAR(64) NOT NULL UNIQUE,
  personnel_id INT NOT NULL,
  category_id INT NOT NULL,
  workflow_id INT NULL,
  start_date VARCHAR(16) NOT NULL,
  end_date VARCHAR(16) NOT NULL,
  total_days INT NOT NULL,
  reason TEXT NOT NULL,
  contact_during_leave TEXT NOT NULL,
  nrs VARCHAR(150) NULL,
  status ENUM(
    'Draft',
    'Submitted',
    'Under Verification',
    'Forwarded for Approval',
    'Approved',
    'Rejected',
    'Correction Required',
    'Cancelled'
  ) NOT NULL,
  verified_by INT NULL,
  verified_at VARCHAR(32) NULL,
  verification_remarks TEXT NULL,
  submitted_at VARCHAR(32) NULL,
  completed_at VARCHAR(32) NULL,
  created_at VARCHAR(32) NOT NULL DEFAULT '',
  updated_at VARCHAR(32) NOT NULL DEFAULT '',
  INDEX idx_leave_apps_status (status),
  INDEX idx_leave_apps_personnel (personnel_id),
  CONSTRAINT fk_app_personnel FOREIGN KEY (personnel_id) REFERENCES personnel(id) ON DELETE CASCADE,
  CONSTRAINT fk_app_category FOREIGN KEY (category_id) REFERENCES leave_categories(id) ON DELETE RESTRICT,
  CONSTRAINT fk_app_workflow FOREIGN KEY (workflow_id) REFERENCES approval_workflows(id) ON DELETE SET NULL,
  CONSTRAINT fk_app_verified_by FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS application_officer_assignments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  application_id INT NOT NULL,
  stage_order INT NOT NULL,
  stage_label VARCHAR(150) NOT NULL,
  officer_user_id INT NOT NULL,
  officer_name VARCHAR(150) NOT NULL,
  officer_designation VARCHAR(150) NOT NULL,
  is_required TINYINT(1) NOT NULL DEFAULT 1,
  forwarded_status ENUM('Not Forwarded', 'Forwarded') NOT NULL DEFAULT 'Not Forwarded',
  forwarded_at VARCHAR(32) NULL,
  forwarded_by INT NULL,
  decision_status ENUM(
    'Not Forwarded',
    'Pending Review',
    'Approved',
    'Rejected',
    'Correction Required'
  ) NOT NULL DEFAULT 'Not Forwarded',
  decision_at VARCHAR(32) NULL,
  rejection_reason TEXT NULL,
  officer_remarks TEXT NULL,
  UNIQUE KEY uq_assign_app_stage (application_id, stage_order),
  INDEX idx_assignments_app (application_id, stage_order),
  INDEX idx_assignments_officer (officer_user_id, decision_status),
  CONSTRAINT fk_assign_app FOREIGN KEY (application_id) REFERENCES leave_applications(id) ON DELETE CASCADE,
  CONSTRAINT fk_assign_officer FOREIGN KEY (officer_user_id) REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT fk_assign_forwarded_by FOREIGN KEY (forwarded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS officer_decisions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  assignment_id INT NOT NULL,
  application_id INT NOT NULL,
  officer_user_id INT NOT NULL,
  officer_name VARCHAR(150) NOT NULL,
  officer_designation VARCHAR(150) NOT NULL,
  decision ENUM('Approved', 'Rejected', 'Correction Required') NOT NULL,
  rejection_reason TEXT NULL,
  remarks TEXT NULL,
  decided_at VARCHAR(32) NOT NULL DEFAULT '',
  INDEX idx_officer_decisions_officer (officer_user_id, decided_at),
  CONSTRAINT fk_dec_assign FOREIGN KEY (assignment_id) REFERENCES application_officer_assignments(id) ON DELETE CASCADE,
  CONSTRAINT fk_dec_app FOREIGN KEY (application_id) REFERENCES leave_applications(id) ON DELETE CASCADE,
  CONSTRAINT fk_dec_officer FOREIGN KEY (officer_user_id) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS application_remarks (
  id INT AUTO_INCREMENT PRIMARY KEY,
  application_id INT NOT NULL,
  author_user_id INT NOT NULL,
  author_name VARCHAR(150) NOT NULL,
  author_role VARCHAR(64) NOT NULL,
  remark_type ENUM('submission', 'verification', 'forwarding', 'approval', 'rejection', 'correction_request', 'resubmission', 'cancellation') NOT NULL,
  content TEXT NOT NULL,
  created_at VARCHAR(32) NOT NULL DEFAULT '',
  CONSTRAINT fk_rem_app FOREIGN KEY (application_id) REFERENCES leave_applications(id) ON DELETE CASCADE,
  CONSTRAINT fk_rem_author FOREIGN KEY (author_user_id) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  actor_user_id INT NULL,
  actor_username VARCHAR(64) NOT NULL,
  actor_role VARCHAR(64) NOT NULL,
  action VARCHAR(100) NOT NULL,
  target_type VARCHAR(64) NOT NULL,
  target_id VARCHAR(64) NULL,
  details TEXT NULL,
  ip_address VARCHAR(64) NULL,
  created_at VARCHAR(32) NOT NULL DEFAULT '',
  INDEX idx_audit_logs_created (created_at),
  CONSTRAINT fk_audit_actor FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
