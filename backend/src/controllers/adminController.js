const { getDb } = require('../database/db');
const { hashPassword } = require('../utils/password');
const { logAudit, getRequestIp } = require('../services/auditService');
const { nowIso } = require('../utils/dateUtils');

const VALID_ROLES = ['personnel', 'approving_officer', 'administrator'];

/**
 * Ensures an active approving officer is appended to the default active workflow if not already in it.
 */
function ensureOfficerInDefaultWorkflow(db, officerUserId, designation) {
  const defaultWf = db
    .prepare(
      `SELECT id FROM approval_workflows
       WHERE is_active = 1
       ORDER BY is_default DESC, id ASC
       LIMIT 1`
    )
    .get();
  if (!defaultWf) return null;

  const already = db
    .prepare(`SELECT id FROM workflow_stages WHERE workflow_id = ? AND officer_user_id = ?`)
    .get(defaultWf.id, officerUserId);
  if (already) return defaultWf.id;

  const maxRow = db
    .prepare(`SELECT COALESCE(MAX(stage_order), 0) AS max_order FROM workflow_stages WHERE workflow_id = ?`)
    .get(defaultWf.id);
  const nextOrder = (maxRow?.max_order || 0) + 1;
  const stageLabel = `Stage ${nextOrder}: ${designation}`;

  db.prepare(
    `INSERT INTO workflow_stages (workflow_id, stage_order, stage_label, officer_user_id, is_required, is_optional)
     VALUES (?, ?, ?, ?, 1, 0)`
  ).run(defaultWf.id, nextOrder, stageLabel, officerUserId);

  return defaultWf.id;
}

function getAdminDashboardStats(req, res) {
  const db = getDb();
  const userCounts = db
    .prepare(
      `SELECT
        COUNT(*) AS total_users,
        SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active_users,
        SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END) AS inactive_users,
        SUM(CASE WHEN role = 'personnel' THEN 1 ELSE 0 END) AS personnel_count,
        SUM(CASE WHEN role = 'admin_staff' THEN 1 ELSE 0 END) AS staff_count,
        SUM(CASE WHEN role = 'approving_officer' THEN 1 ELSE 0 END) AS officer_count,
        SUM(CASE WHEN role = 'administrator' THEN 1 ELSE 0 END) AS admin_count
      FROM users`
    )
    .get();

  const leaveStats = db
    .prepare(
      `SELECT
        COUNT(*) AS total_applications,
        SUM(CASE WHEN status = 'Submitted' THEN 1 ELSE 0 END) AS submitted_count,
        SUM(CASE WHEN status = 'Under Verification' THEN 1 ELSE 0 END) AS verification_count,
        SUM(CASE WHEN status = 'Forwarded for Approval' THEN 1 ELSE 0 END) AS forwarded_count,
        SUM(CASE WHEN status = 'Approved' THEN 1 ELSE 0 END) AS approved_count,
        SUM(CASE WHEN status = 'Rejected' THEN 1 ELSE 0 END) AS rejected_count,
        SUM(CASE WHEN status = 'Correction Required' THEN 1 ELSE 0 END) AS correction_count,
        SUM(CASE WHEN status = 'Cancelled' THEN 1 ELSE 0 END) AS cancelled_count
      FROM leave_applications`
    )
    .get();

  const recentAuditLogs = db
    .prepare(
      `SELECT * FROM audit_logs ORDER BY created_at DESC, id DESC LIMIT 10`
    )
    .all();

  const activeWorkflowsCount = db
    .prepare(`SELECT COUNT(*) AS count FROM approval_workflows WHERE is_active = 1`)
    .get().count;

  const activeCategoriesCount = db
    .prepare(`SELECT COUNT(*) AS count FROM leave_categories WHERE is_active = 1`)
    .get().count;

  return res.json({
    users: userCounts,
    leaves: leaveStats,
    activeWorkflowsCount,
    activeCategoriesCount,
    recentAuditLogs,
  });
}

function listUsers(req, res) {
  const db = getDb();
  const { search = '', role = '', status = '' } = req.query;

  const conditions = [];
  const params = [];

  if (search.trim()) {
    const q = `%${search.trim()}%`;
    conditions.push(
      `(u.username LIKE ? OR p.full_name LIKE ? OR p.personnel_id LIKE ? OR p.designation LIKE ? OR p.unit LIKE ?)`
    );
    params.push(q, q, q, q, q);
  }

  if (role && VALID_ROLES.includes(role)) {
    conditions.push(`u.role = ?`);
    params.push(role);
  }

  if (status === 'active') {
    conditions.push(`u.is_active = 1`);
  } else if (status === 'inactive') {
    conditions.push(`u.is_active = 0`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const users = db
    .prepare(
      `SELECT
        u.id,
        u.username,
        u.role,
        u.is_active,
        u.created_at,
        u.updated_at,
        u.last_login_at,
        p.id AS personnel_record_id,
        p.personnel_id,
        p.full_name,
        p.designation,
        p.unit,
        p.contact_number,
        p.permanent_address
      FROM users u
      LEFT JOIN personnel p ON p.user_id = u.id
      ${whereClause}
      ORDER BY u.created_at DESC, u.id DESC`
    )
    .all(...params);

  return res.json({ users });
}

async function createUser(req, res) {
  try {
    const {
      full_name,
      personnel_id,
      username,
      password,
      confirm_password,
      role,
      designation,
      unit,
      contact_number = '',
      permanent_address = '',
      is_active = 1,
    } = req.body || {};

    if (!full_name || !personnel_id || !username || !password || !confirm_password || !role || !designation || !unit) {
      return res.status(400).json({
        error: 'Full Name, Personnel ID, Username, Password, Confirm Password, Role, Designation, and Unit are required.',
      });
    }

    if (!VALID_ROLES.includes(role)) {
      return res.status(400).json({ error: 'Invalid role selected. Only Soldiers and Approving Officers can be added.' });
    }

    const db = getDb();
    if (role === 'administrator') {
      const existingAdmin = db.prepare(`SELECT id FROM users WHERE role = 'administrator'`).get();
      if (existingAdmin) {
        return res.status(400).json({ error: 'Only one Administrator account is permitted in the system.' });
      }
    }

    if (password !== confirm_password) {
      return res.status(400).json({ error: 'Password and Confirm Password do not match.' });
    }

    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const cleanUsername = String(username).trim();
    const cleanPersonnelId = String(personnel_id).trim();
    const cleanFullName = String(full_name).trim();
    const cleanDesignation = String(designation).trim();
    const cleanUnit = String(unit).trim();
    const cleanContact = contact_number ? String(contact_number).trim() : null;
    const cleanPermAddr = permanent_address ? String(permanent_address).trim() : null;
    const activeFlag = is_active === 0 || is_active === false || is_active === 'inactive' ? 0 : 1;

    if (!/^[a-zA-Z0-9._-]{3,32}$/.test(cleanUsername)) {
      return res.status(400).json({
        error: 'Username must be 3-32 characters and contain only letters, numbers, dots, underscores, or hyphens.',
      });
    }

    const existingUsername = db
      .prepare(`SELECT id FROM users WHERE LOWER(username) = LOWER(?)`)
      .get(cleanUsername);
    if (existingUsername) {
      return res.status(409).json({ error: `Username "${cleanUsername}" is already registered.` });
    }

    const existingPersonnelId = db
      .prepare(`SELECT id FROM personnel WHERE LOWER(personnel_id) = LOWER(?)`)
      .get(cleanPersonnelId);
    if (existingPersonnelId) {
      return res.status(409).json({ error: `Personnel ID "${cleanPersonnelId}" is already assigned.` });
    }

    const passwordHash = await hashPassword(String(password));
    const now = nowIso();
    const currentYear = new Date().getUTCFullYear();

    const createdUserId = db.transaction(() => {
      const userResult = db
        .prepare(
          `INSERT INTO users (username, password_hash, role, is_active, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(cleanUsername, passwordHash, role, activeFlag, now, now);

      const newUserId = userResult.lastInsertRowid;

      const persResult = db
        .prepare(
          `INSERT INTO personnel (user_id, personnel_id, full_name, designation, unit, contact_number, permanent_address, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(newUserId, cleanPersonnelId, cleanFullName, cleanDesignation, cleanUnit, cleanContact, cleanPermAddr, now, now);

      // Initialize default leave balances for active categories
      const categories = db.prepare(`SELECT id, default_annual_limit FROM leave_categories WHERE is_active = 1`).all();
      const insertBal = db.prepare(
        `INSERT OR IGNORE INTO leave_balances (personnel_id, category_id, year, entitled_days, used_days, updated_at)
         VALUES (?, ?, ?, ?, 0, ?)`
      );
      for (const cat of categories) {
        insertBal.run(persResult.lastInsertRowid, cat.id, currentYear, cat.default_annual_limit, now);
      }

      // Automatically add newly created active approving officer to the default approval workflow
      if (role === 'approving_officer' && activeFlag === 1) {
        ensureOfficerInDefaultWorkflow(db, newUserId, cleanDesignation);
      }

      return newUserId;
    })();

    logAudit({
      actorUserId: req.user.id,
      actorUsername: req.user.username,
      actorRole: req.user.role,
      action: 'USER_CREATED',
      targetType: 'user',
      targetId: createdUserId,
      details: {
        username: cleanUsername,
        personnel_id: cleanPersonnelId,
        role,
        unit: cleanUnit,
        is_active: activeFlag,
      },
      ipAddress: getRequestIp(req),
    });

    const created = db
      .prepare(
        `SELECT u.id, u.username, u.role, u.is_active, u.created_at, u.updated_at,
                p.id AS personnel_record_id, p.personnel_id, p.full_name, p.designation, p.unit, p.contact_number, p.permanent_address
         FROM users u LEFT JOIN personnel p ON p.user_id = u.id
         WHERE u.id = ?`
      )
      .get(createdUserId);

    return res.status(201).json({ user: created });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to register user.' });
  }
}

function updateUser(req, res) {
  try {
    const targetId = Number(req.params.id);
    const {
      full_name,
      personnel_id,
      username,
      role,
      designation,
      unit,
      contact_number,
      permanent_address,
      is_active,
    } = req.body || {};

    if (!full_name || !personnel_id || !username || !role || !designation || !unit) {
      return res.status(400).json({ error: 'All required user and personnel fields must be provided.' });
    }

    if (!VALID_ROLES.includes(role)) {
      return res.status(400).json({ error: 'Invalid role selected. Only Soldiers and Approving Officers can be added.' });
    }

    const db = getDb();
    if (role === 'administrator') {
      const otherAdmin = db
        .prepare(`SELECT id FROM users WHERE role = 'administrator' AND id != ?`)
        .get(targetId);
      if (otherAdmin) {
        return res.status(400).json({ error: 'Only one Administrator account is permitted in the system.' });
      }
    }

    const existing = db
      .prepare(
        `SELECT u.*, p.id AS personnel_record_id
         FROM users u LEFT JOIN personnel p ON p.user_id = u.id
         WHERE u.id = ?`
      )
      .get(targetId);

    if (!existing) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const cleanUsername = String(username).trim();
    const cleanPersonnelId = String(personnel_id).trim();
    const activeFlag = is_active === 0 || is_active === false || is_active === 'inactive' ? 0 : 1;

    if (targetId === req.user.id && activeFlag === 0) {
      return res.status(400).json({ error: 'You cannot deactivate your own active administrator session.' });
    }
    if (targetId === req.user.id && role !== 'administrator') {
      return res.status(400).json({ error: 'You cannot remove your own administrator role.' });
    }

    const dupUser = db
      .prepare(`SELECT id FROM users WHERE LOWER(username) = LOWER(?) AND id != ?`)
      .get(cleanUsername, targetId);
    if (dupUser) {
      return res.status(409).json({ error: `Username "${cleanUsername}" is already used by another account.` });
    }

    const dupPersonnel = db
      .prepare(`SELECT id FROM personnel WHERE LOWER(personnel_id) = LOWER(?) AND user_id != ?`)
      .get(cleanPersonnelId, targetId);
    if (dupPersonnel) {
      return res.status(409).json({ error: `Personnel ID "${cleanPersonnelId}" is already used by another account.` });
    }

    const now = nowIso();
    db.transaction(() => {
      db.prepare(
        `UPDATE users SET username = ?, role = ?, is_active = ?, updated_at = ? WHERE id = ?`
      ).run(cleanUsername, role, activeFlag, now, targetId);

      if (existing.personnel_record_id) {
        db.prepare(
          `UPDATE personnel
           SET personnel_id = ?, full_name = ?, designation = ?, unit = ?, contact_number = ?, permanent_address = ?, updated_at = ?
           WHERE user_id = ?`
        ).run(
          cleanPersonnelId,
          String(full_name).trim(),
          String(designation).trim(),
          String(unit).trim(),
          contact_number ? String(contact_number).trim() : null,
          permanent_address ? String(permanent_address).trim() : null,
          now,
          targetId
        );
      } else {
        db.prepare(
          `INSERT INTO personnel (user_id, personnel_id, full_name, designation, unit, contact_number, permanent_address, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          targetId,
          cleanPersonnelId,
          String(full_name).trim(),
          String(designation).trim(),
          String(unit).trim(),
          contact_number ? String(contact_number).trim() : null,
          permanent_address ? String(permanent_address).trim() : null,
          now,
          now
        );
      }

      if (role === 'approving_officer') {
        const cleanDesig = String(designation).trim();
        const cleanName = String(full_name).trim();
        if (activeFlag === 1) {
          ensureOfficerInDefaultWorkflow(db, targetId, cleanDesig);
        }
        // Keep stage labels & pending/not-forwarded assignments in sync with edited officer details
        const existingStages = db
          .prepare(`SELECT id, stage_order FROM workflow_stages WHERE officer_user_id = ?`)
          .all(targetId);
        const updStage = db.prepare(`UPDATE workflow_stages SET stage_label = ? WHERE id = ?`);
        for (const st of existingStages) {
          updStage.run(`Stage ${st.stage_order}: ${cleanDesig}`, st.id);
        }
        db.prepare(
          `UPDATE application_officer_assignments
           SET officer_name = ?, officer_designation = ?
           WHERE officer_user_id = ? AND decision_status IN ('Not Forwarded', 'Pending Review')`
        ).run(cleanName, cleanDesig, targetId);
      }
    })();

    logAudit({
      actorUserId: req.user.id,
      actorUsername: req.user.username,
      actorRole: req.user.role,
      action: 'USER_UPDATED',
      targetType: 'user',
      targetId,
      details: { username: cleanUsername, personnel_id: cleanPersonnelId, role, is_active: activeFlag },
      ipAddress: getRequestIp(req),
    });

    const updated = db
      .prepare(
        `SELECT u.id, u.username, u.role, u.is_active, u.created_at, u.updated_at, u.last_login_at,
                p.id AS personnel_record_id, p.personnel_id, p.full_name, p.designation, p.unit, p.contact_number, p.permanent_address
         FROM users u LEFT JOIN personnel p ON p.user_id = u.id
         WHERE u.id = ?`
      )
      .get(targetId);

    return res.json({ user: updated });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to update user.' });
  }
}

function toggleUserStatus(req, res) {
  const targetId = Number(req.params.id);
  const { is_active } = req.body || {};

  if (targetId === req.user.id && (is_active === 0 || is_active === false)) {
    return res.status(400).json({ error: 'You cannot deactivate your own active administrator account.' });
  }

  const db = getDb();
  const existing = db.prepare(`SELECT id, username, is_active FROM users WHERE id = ?`).get(targetId);
  if (!existing) {
    return res.status(404).json({ error: 'User not found.' });
  }

  const nextStatus =
    is_active === undefined
      ? existing.is_active === 1
        ? 0
        : 1
      : is_active === 1 || is_active === true
      ? 1
      : 0;

  db.prepare(`UPDATE users SET is_active = ?, updated_at = ? WHERE id = ?`).run(
    nextStatus,
    nowIso(),
    targetId
  );

  logAudit({
    actorUserId: req.user.id,
    actorUsername: req.user.username,
    actorRole: req.user.role,
    action: nextStatus === 1 ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
    targetType: 'user',
    targetId,
    details: { username: existing.username, is_active: nextStatus },
    ipAddress: getRequestIp(req),
  });

  return res.json({ id: targetId, is_active: nextStatus });
}

async function resetUserPassword(req, res) {
  try {
    const targetId = Number(req.params.id);
    const { new_password, confirm_password } = req.body || {};

    if (!new_password || !confirm_password) {
      return res.status(400).json({ error: 'New password and confirmation are required.' });
    }
    if (new_password !== confirm_password) {
      return res.status(400).json({ error: 'Passwords do not match.' });
    }
    if (String(new_password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const db = getDb();
    const existing = db.prepare(`SELECT id, username FROM users WHERE id = ?`).get(targetId);
    if (!existing) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const passwordHash = await hashPassword(String(new_password));
    db.prepare(`UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?`).run(
      passwordHash,
      nowIso(),
      targetId
    );

    logAudit({
      actorUserId: req.user.id,
      actorUsername: req.user.username,
      actorRole: req.user.role,
      action: 'USER_PASSWORD_RESET',
      targetType: 'user',
      targetId,
      details: { username: existing.username },
      ipAddress: getRequestIp(req),
    });

    return res.json({ message: `Password reset successfully for ${existing.username}.` });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to reset password.' });
  }
}

function getApprovingOfficers(req, res) {
  const db = getDb();
  const officers = db
    .prepare(
      `SELECT u.id, u.username, u.is_active, p.personnel_id, p.full_name, p.designation, p.unit
       FROM users u
       JOIN personnel p ON p.user_id = u.id
       WHERE u.role = 'approving_officer' AND u.is_active = 1
       ORDER BY p.full_name ASC`
    )
    .all();

  return res.json({ officers });
}

// Leave Categories
function listCategories(req, res) {
  const db = getDb();
  const categories = db
    .prepare(`SELECT * FROM leave_categories ORDER BY name ASC`)
    .all();
  return res.json({ categories });
}

function createCategory(req, res) {
  const {
    code,
    name,
    description = '',
    default_annual_limit = 0,
    max_consecutive_days = 0,
    requires_document_note = 0,
    is_active = 1,
  } = req.body || {};

  if (!code || !name) {
    return res.status(400).json({ error: 'Category code and name are required.' });
  }

  const db = getDb();
  const cleanCode = String(code).trim().toUpperCase();
  const cleanName = String(name).trim();

  const dup = db
    .prepare(`SELECT id FROM leave_categories WHERE LOWER(code) = LOWER(?) OR LOWER(name) = LOWER(?)`)
    .get(cleanCode, cleanName);
  if (dup) {
    return res.status(409).json({ error: 'A leave category with that code or name already exists.' });
  }

  const now = nowIso();
  const resInsert = db
    .prepare(
      `INSERT INTO leave_categories (code, name, description, default_annual_limit, max_consecutive_days, requires_document_note, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      cleanCode,
      cleanName,
      String(description).trim(),
      Number(default_annual_limit) || 0,
      Number(max_consecutive_days) || 0,
      requires_document_note ? 1 : 0,
      is_active === 0 || is_active === false ? 0 : 1,
      now,
      now
    );

  logAudit({
    actorUserId: req.user.id,
    actorUsername: req.user.username,
    actorRole: req.user.role,
    action: 'LEAVE_CATEGORY_CREATED',
    targetType: 'leave_category',
    targetId: resInsert.lastInsertRowid,
    details: { code: cleanCode, name: cleanName, default_annual_limit },
    ipAddress: getRequestIp(req),
  });

  const category = db.prepare(`SELECT * FROM leave_categories WHERE id = ?`).get(resInsert.lastInsertRowid);
  return res.status(201).json({ category });
}

function updateCategory(req, res) {
  const id = Number(req.params.id);
  const {
    code,
    name,
    description = '',
    default_annual_limit = 0,
    max_consecutive_days = 0,
    requires_document_note = 0,
    is_active = 1,
  } = req.body || {};

  if (!code || !name) {
    return res.status(400).json({ error: 'Category code and name are required.' });
  }

  const db = getDb();
  const existing = db.prepare(`SELECT * FROM leave_categories WHERE id = ?`).get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Leave category not found.' });
  }

  const cleanCode = String(code).trim().toUpperCase();
  const cleanName = String(name).trim();
  const dup = db
    .prepare(`SELECT id FROM leave_categories WHERE (LOWER(code) = LOWER(?) OR LOWER(name) = LOWER(?)) AND id != ?`)
    .get(cleanCode, cleanName, id);
  if (dup) {
    return res.status(409).json({ error: 'Another category already uses that code or name.' });
  }

  const newLimit = Number(default_annual_limit) || 0;
  const now = nowIso();
  const currentYear = new Date().getUTCFullYear();

  db.transaction(() => {
    db.prepare(
      `UPDATE leave_categories
       SET code = ?, name = ?, description = ?, default_annual_limit = ?, max_consecutive_days = ?, requires_document_note = ?, is_active = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      cleanCode,
      cleanName,
      String(description).trim(),
      newLimit,
      Number(max_consecutive_days) || 0,
      requires_document_note ? 1 : 0,
      is_active === 0 || is_active === false ? 0 : 1,
      now,
      id
    );

    // Sync total acceptable leaves for this category across all personnel for the current year
    db.prepare(
      `UPDATE leave_balances
       SET entitled_days = ?, updated_at = ?
       WHERE category_id = ? AND year = ?`
    ).run(newLimit, now, id, currentYear);
  })();

  logAudit({
    actorUserId: req.user.id,
    actorUsername: req.user.username,
    actorRole: req.user.role,
    action: 'LEAVE_CATEGORY_UPDATED',
    targetType: 'leave_category',
    targetId: id,
    details: { code: cleanCode, name: cleanName, default_annual_limit, is_active },
    ipAddress: getRequestIp(req),
  });

  const category = db.prepare(`SELECT * FROM leave_categories WHERE id = ?`).get(id);
  return res.json({ category });
}

// Leave Balances
function listBalances(req, res) {
  const db = getDb();
  const year = Number(req.query.year) || new Date().getUTCFullYear();
  const personnelIdFilter = req.query.personnel_id ? Number(req.query.personnel_id) : null;

  const params = [year];
  let whereExtra = '';
  if (personnelIdFilter) {
    whereExtra = 'AND p.id = ?';
    params.push(personnelIdFilter);
  }

  const balances = db
    .prepare(
      `SELECT
        lb.id,
        lb.personnel_id,
        lb.category_id,
        lb.year,
        lb.entitled_days,
        lb.used_days,
        (lb.entitled_days - lb.used_days) AS remaining_days,
        lb.updated_at,
        p.personnel_id AS personnel_code,
        p.full_name,
        p.designation,
        p.unit,
        lc.code AS category_code,
        lc.name AS category_name
      FROM leave_balances lb
      JOIN personnel p ON p.id = lb.personnel_id
      JOIN leave_categories lc ON lc.id = lb.category_id
      WHERE lb.year = ? ${whereExtra}
      ORDER BY p.full_name ASC, lc.name ASC`
    )
    .all(...params);

  return res.json({ year, balances });
}

function upsertBalance(req, res) {
  return res.status(403).json({
    error: 'Individual user balance adjustments are disabled. Edit the leave category total acceptable leaves instead.',
  });
}

function bulkAllocateYear(req, res) {
  const year = Number(req.body?.year) || new Date().getUTCFullYear();
  const db = getDb();
  const now = nowIso();

  const personnelList = db.prepare(`SELECT id FROM personnel`).all();
  const categories = db.prepare(`SELECT id, default_annual_limit FROM leave_categories WHERE is_active = 1`).all();

  let createdCount = 0;
  db.transaction(() => {
    const stmt = db.prepare(
      `INSERT OR IGNORE INTO leave_balances (personnel_id, category_id, year, entitled_days, used_days, updated_at)
       VALUES (?, ?, ?, ?, 0, ?)`
    );
    for (const p of personnelList) {
      for (const c of categories) {
        const info = stmt.run(p.id, c.id, year, c.default_annual_limit, now);
        createdCount += info.changes;
      }
    }
  })();

  logAudit({
    actorUserId: req.user.id,
    actorUsername: req.user.username,
    actorRole: req.user.role,
    action: 'LEAVE_BALANCES_BULK_ALLOCATED',
    targetType: 'leave_balance',
    targetId: String(year),
    details: { year, createdCount },
    ipAddress: getRequestIp(req),
  });

  return res.json({ message: `Initialized ${createdCount} missing balance record(s) for ${year}.`, createdCount });
}

// Approval Workflows
function listWorkflows(req, res) {
  const db = getDb();
  const workflows = db
    .prepare(
      `SELECT aw.*, lc.name AS category_name, lc.code AS category_code
       FROM approval_workflows aw
       LEFT JOIN leave_categories lc ON lc.id = aw.category_id
       ORDER BY aw.is_default DESC, aw.name ASC`
    )
    .all();

  const stagesStmt = db.prepare(
    `SELECT ws.*, p.full_name AS officer_name, p.designation AS officer_designation, p.unit AS officer_unit, u.username AS officer_username
     FROM workflow_stages ws
     JOIN users u ON u.id = ws.officer_user_id
     LEFT JOIN personnel p ON p.user_id = u.id
     WHERE ws.workflow_id = ?
     ORDER BY ws.stage_order ASC`
  );

  const enriched = workflows.map((wf) => ({
    ...wf,
    stages: stagesStmt.all(wf.id),
  }));

  return res.json({ workflows: enriched });
}

function createWorkflow(req, res) {
  const {
    name,
    description = '',
    category_id = null,
    completion_rule = 'sequential_required',
    terminate_on_rejection = 1,
    is_default = 0,
    is_active = 1,
    stages = [],
  } = req.body || {};

  if (!name || !Array.isArray(stages) || stages.length === 0) {
    return res.status(400).json({ error: 'Workflow name and at least one officer stage are required.' });
  }

  const db = getDb();
  const dup = db.prepare(`SELECT id FROM approval_workflows WHERE LOWER(name) = LOWER(?)`).get(String(name).trim());
  if (dup) {
    return res.status(409).json({ error: 'A workflow with that name already exists.' });
  }

  for (let i = 0; i < stages.length; i += 1) {
    const off = db
      .prepare(`SELECT id, role, is_active FROM users WHERE id = ?`)
      .get(Number(stages[i].officer_user_id));
    if (!off || off.role !== 'approving_officer' || off.is_active !== 1) {
      return res.status(400).json({ error: `Stage ${i + 1} must reference an active approving officer.` });
    }
  }

  const now = nowIso();
  const workflowId = db.transaction(() => {
    if (is_default) {
      db.prepare(`UPDATE approval_workflows SET is_default = 0`).run();
    }

    const wfRes = db
      .prepare(
        `INSERT INTO approval_workflows (name, description, category_id, completion_rule, terminate_on_rejection, is_default, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        String(name).trim(),
        String(description).trim(),
        category_id ? Number(category_id) : null,
        completion_rule === 'all_stages' ? 'all_stages' : 'sequential_required',
        terminate_on_rejection ? 1 : 0,
        is_default ? 1 : 0,
        is_active === 0 || is_active === false ? 0 : 1,
        now,
        now
      );

    const insertStage = db.prepare(
      `INSERT INTO workflow_stages (workflow_id, stage_order, stage_label, officer_user_id, is_required, is_optional)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    stages.forEach((st, idx) => {
      const reqFlag = st.is_optional ? 0 : st.is_required === 0 || st.is_required === false ? 0 : 1;
      insertStage.run(
        wfRes.lastInsertRowid,
        idx + 1,
        st.stage_label ? String(st.stage_label).trim() : `Stage ${idx + 1}`,
        Number(st.officer_user_id),
        reqFlag,
        reqFlag === 0 ? 1 : 0
      );
    });

    return wfRes.lastInsertRowid;
  })();

  logAudit({
    actorUserId: req.user.id,
    actorUsername: req.user.username,
    actorRole: req.user.role,
    action: 'WORKFLOW_CREATED',
    targetType: 'approval_workflow',
    targetId: workflowId,
    details: { name, stagesCount: stages.length },
    ipAddress: getRequestIp(req),
  });

  return res.status(201).json({ id: workflowId, message: 'Approval workflow created.' });
}

function updateWorkflow(req, res) {
  const id = Number(req.params.id);
  const {
    name,
    description = '',
    category_id = null,
    completion_rule = 'sequential_required',
    terminate_on_rejection = 1,
    is_default = 0,
    is_active = 1,
    stages = [],
  } = req.body || {};

  if (!name || !Array.isArray(stages) || stages.length === 0) {
    return res.status(400).json({ error: 'Workflow name and at least one officer stage are required.' });
  }

  const db = getDb();
  const existing = db.prepare(`SELECT id FROM approval_workflows WHERE id = ?`).get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Workflow not found.' });
  }

  const dup = db
    .prepare(`SELECT id FROM approval_workflows WHERE LOWER(name) = LOWER(?) AND id != ?`)
    .get(String(name).trim(), id);
  if (dup) {
    return res.status(409).json({ error: 'Another workflow already uses that name.' });
  }

  for (let i = 0; i < stages.length; i += 1) {
    const off = db
      .prepare(`SELECT id, role, is_active FROM users WHERE id = ?`)
      .get(Number(stages[i].officer_user_id));
    if (!off || off.role !== 'approving_officer' || off.is_active !== 1) {
      return res.status(400).json({ error: `Stage ${i + 1} must reference an active approving officer.` });
    }
  }

  db.transaction(() => {
    if (is_default) {
      db.prepare(`UPDATE approval_workflows SET is_default = 0 WHERE id != ?`).run(id);
    }

    db.prepare(
      `UPDATE approval_workflows
       SET name = ?, description = ?, category_id = ?, completion_rule = ?, terminate_on_rejection = ?, is_default = ?, is_active = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      String(name).trim(),
      String(description).trim(),
      category_id ? Number(category_id) : null,
      completion_rule === 'all_stages' ? 'all_stages' : 'sequential_required',
      terminate_on_rejection ? 1 : 0,
      is_default ? 1 : 0,
      is_active === 0 || is_active === false ? 0 : 1,
      nowIso(),
      id
    );

    db.prepare(`DELETE FROM workflow_stages WHERE workflow_id = ?`).run(id);
    const insertStage = db.prepare(
      `INSERT INTO workflow_stages (workflow_id, stage_order, stage_label, officer_user_id, is_required, is_optional)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    stages.forEach((st, idx) => {
      const reqFlag = st.is_optional ? 0 : st.is_required === 0 || st.is_required === false ? 0 : 1;
      insertStage.run(
        id,
        idx + 1,
        st.stage_label ? String(st.stage_label).trim() : `Stage ${idx + 1}`,
        Number(st.officer_user_id),
        reqFlag,
        reqFlag === 0 ? 1 : 0
      );
    });
  })();

  logAudit({
    actorUserId: req.user.id,
    actorUsername: req.user.username,
    actorRole: req.user.role,
    action: 'WORKFLOW_UPDATED',
    targetType: 'approval_workflow',
    targetId: id,
    details: { name, stagesCount: stages.length },
    ipAddress: getRequestIp(req),
  });

  return res.json({ message: 'Approval workflow updated.' });
}

function listPersonnel(req, res) {
  const db = getDb();
  const { search = '' } = req.query;
  const params = [];
  let whereClause = '';
  if (search.trim()) {
    const q = `%${search.trim()}%`;
    whereClause = `WHERE p.full_name LIKE ? OR p.personnel_id LIKE ? OR p.unit LIKE ? OR p.designation LIKE ?`;
    params.push(q, q, q, q);
  }

  const personnel = db
    .prepare(
      `SELECT p.*, u.username, u.role, u.is_active
       FROM personnel p
       JOIN users u ON u.id = p.user_id
       ${whereClause}
       ORDER BY p.full_name ASC`
    )
    .all(...params);

  return res.json({ personnel });
}

function listAuditLogs(req, res) {
  const db = getDb();
  const { search = '', action = '', limit = 200 } = req.query;
  const conditions = [];
  const params = [];

  if (search.trim()) {
    const q = `%${search.trim()}%`;
    conditions.push(`(actor_username LIKE ? OR action LIKE ? OR target_type LIKE ? OR target_id LIKE ? OR details LIKE ?)`);
    params.push(q, q, q, q, q);
  }
  if (action.trim()) {
    conditions.push(`action = ?`);
    params.push(action.trim());
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 10), 500);

  const logs = db
    .prepare(
      `SELECT * FROM audit_logs ${whereClause} ORDER BY created_at DESC, id DESC LIMIT ?`
    )
    .all(...params, safeLimit);

  return res.json({ logs });
}

// ---------------------------------------------------------------------------
// SQL Editor (administrator only)
// ---------------------------------------------------------------------------
const SQL_MAX_ROWS = 500;

function listSqlTables(req, res) {
  const db = getDb();
  const tables = db
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`)
    .all()
    .map(({ name }) => ({
      name,
      columns: db.prepare(`PRAGMA table_info("${name}")`).all().map((c) => ({ name: c.name, type: c.type, pk: !!c.pk })),
      row_count: db.prepare(`SELECT COUNT(*) AS n FROM "${name}"`).get().n,
    }));
  res.json({ tables });
}

function runSql(req, res) {
  const sql = String(req.body?.sql || '').trim();
  if (!sql) return res.status(400).json({ error: 'Enter a SQL statement.' });
  // ATTACH/VACUUM INTO can create files on the host, load_extension can run native code, and
  // PRAGMA can change settings (e.g. foreign_keys) on the server's shared connection.
  if (/\b(attach|detach|load_extension|pragma|vacuum)\b/i.test(sql)) {
    return res.status(400).json({ error: 'ATTACH, DETACH, VACUUM, PRAGMA and load_extension are not allowed here.' });
  }

  const db = getDb();
  let stmt;
  try {
    stmt = db.prepare(sql); // rejects multiple statements
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }

  try {
    if (stmt.readonly) {
      if (!stmt.reader) {
        return res.status(400).json({ error: 'Only SELECT queries and data changes (INSERT, UPDATE, DELETE, CREATE, ALTER, DROP) are supported.' });
      }
      const rows = [];
      for (const row of stmt.iterate()) {
        if (rows.length === SQL_MAX_ROWS) break;
        rows.push(row);
      }
      return res.json({ type: 'rows', columns: stmt.columns().map((c) => c.name), rows, truncated: rows.length === SQL_MAX_ROWS });
    }

    // Keeps the audit trail tamper-proof from this editor.
    if (/\baudit_logs\b/i.test(sql)) {
      return res.status(400).json({ error: 'The audit_logs table is read-only in the SQL editor.' });
    }
    if (req.body?.confirm_write !== true) {
      return res.status(409).json({ needs_confirm: true, error: 'This statement changes data. Confirm to run it.' });
    }
    // Writes with RETURNING are readers too: collect the rows, then count them as changes.
    const returned = stmt.reader ? stmt.all() : null;
    const info = returned ? { changes: returned.length, lastInsertRowid: 0 } : stmt.run();
    logAudit({
      actorUserId: req.user.id,
      actorUsername: req.user.username,
      actorRole: req.user.role,
      action: 'SQL_EXECUTED',
      targetType: 'database',
      details: { sql: sql.slice(0, 2000), changes: info.changes },
      ipAddress: getRequestIp(req),
    });
    if (returned) {
      return res.json({ type: 'rows', columns: stmt.columns().map((c) => c.name), rows: returned, truncated: false, changes: info.changes });
    }
    return res.json({ type: 'write', changes: info.changes, last_insert_rowid: Number(info.lastInsertRowid) });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
}

module.exports = {
  listSqlTables,
  runSql,
  getAdminDashboardStats,
  listUsers,
  createUser,
  updateUser,
  toggleUserStatus,
  resetUserPassword,
  getApprovingOfficers,
  listCategories,
  createCategory,
  updateCategory,
  listBalances,
  upsertBalance,
  bulkAllocateYear,
  listWorkflows,
  createWorkflow,
  updateWorkflow,
  listPersonnel,
  listAuditLogs,
};
