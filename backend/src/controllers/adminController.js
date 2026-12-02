const { queryOne, queryAll, execute, withTransaction, getPool } = require('../database/db');
const { hashPassword } = require('../utils/password');
const { logAudit, getRequestIp } = require('../services/auditService');
const { nowIso } = require('../utils/dateUtils');

const VALID_ROLES = ['personnel', 'approving_officer', 'administrator'];

/**
 * Ensures an active approving officer is appended to the default active workflow if not already in it.
 */
async function ensureOfficerInDefaultWorkflow(conn, officerUserId, designation) {
  const defaultWf = await queryOne(
    `SELECT id FROM approval_workflows
     WHERE is_active = 1
     ORDER BY is_default DESC, id ASC
     LIMIT 1`,
    [],
    conn
  );
  if (!defaultWf) return null;

  const already = await queryOne(
    `SELECT id FROM workflow_stages WHERE workflow_id = ? AND officer_user_id = ?`,
    [defaultWf.id, officerUserId],
    conn
  );
  if (already) return defaultWf.id;

  const maxRow = await queryOne(
    `SELECT COALESCE(MAX(stage_order), 0) AS max_order FROM workflow_stages WHERE workflow_id = ?`,
    [defaultWf.id],
    conn
  );
  const nextOrder = (Number(maxRow?.max_order) || 0) + 1;
  const stageLabel = `Stage ${nextOrder}: ${designation}`;

  await execute(
    `INSERT INTO workflow_stages (workflow_id, stage_order, stage_label, officer_user_id, is_required, is_optional)
     VALUES (?, ?, ?, ?, 1, 0)`,
    [defaultWf.id, nextOrder, stageLabel, officerUserId],
    conn
  );

  return defaultWf.id;
}

async function getAdminDashboardStats(req, res) {
  const userCounts = await queryOne(
    `SELECT
      COUNT(*) AS total_users,
      CAST(COALESCE(SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END), 0) AS UNSIGNED) AS active_users,
      CAST(COALESCE(SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END), 0) AS UNSIGNED) AS inactive_users,
      CAST(COALESCE(SUM(CASE WHEN role = 'personnel' THEN 1 ELSE 0 END), 0) AS UNSIGNED) AS personnel_count,
      CAST(COALESCE(SUM(CASE WHEN role = 'approving_officer' THEN 1 ELSE 0 END), 0) AS UNSIGNED) AS officer_count,
      CAST(COALESCE(SUM(CASE WHEN role = 'administrator' THEN 1 ELSE 0 END), 0) AS UNSIGNED) AS admin_count
    FROM users`
  );

  const leaveStats = await queryOne(
    `SELECT
      COUNT(*) AS total_applications,
      CAST(COALESCE(SUM(CASE WHEN status = 'Submitted' THEN 1 ELSE 0 END), 0) AS UNSIGNED) AS submitted_count,
      CAST(COALESCE(SUM(CASE WHEN status = 'Under Verification' THEN 1 ELSE 0 END), 0) AS UNSIGNED) AS verification_count,
      CAST(COALESCE(SUM(CASE WHEN status = 'Forwarded for Approval' THEN 1 ELSE 0 END), 0) AS UNSIGNED) AS forwarded_count,
      CAST(COALESCE(SUM(CASE WHEN status = 'Approved' THEN 1 ELSE 0 END), 0) AS UNSIGNED) AS approved_count,
      CAST(COALESCE(SUM(CASE WHEN status = 'Rejected' THEN 1 ELSE 0 END), 0) AS UNSIGNED) AS rejected_count,
      CAST(COALESCE(SUM(CASE WHEN status = 'Cancelled' THEN 1 ELSE 0 END), 0) AS UNSIGNED) AS cancelled_count
    FROM leave_applications`
  );

  const recentAuditLogs = await queryAll(
    `SELECT * FROM audit_logs ORDER BY created_at DESC, id DESC LIMIT 10`
  );

  const activeWorkflowsRow = await queryOne(
    `SELECT COUNT(*) AS count FROM approval_workflows WHERE is_active = 1`
  );
  const activeCategoriesRow = await queryOne(
    `SELECT COUNT(*) AS count FROM leave_categories WHERE is_active = 1`
  );

  return res.json({
    users: userCounts,
    leaves: leaveStats,
    activeWorkflowsCount: Number(activeWorkflowsRow?.count || 0),
    activeCategoriesCount: Number(activeCategoriesRow?.count || 0),
    recentAuditLogs,
  });
}

async function listUsers(req, res) {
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

  const users = await queryAll(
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
    ORDER BY u.created_at DESC, u.id DESC`,
    params
  );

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

    if (role === 'administrator') {
      const existingAdmin = await queryOne(`SELECT id FROM users WHERE role = 'administrator'`);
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

    const existingUsername = await queryOne(
      `SELECT id FROM users WHERE LOWER(username) = LOWER(?)`,
      [cleanUsername]
    );
    if (existingUsername) {
      return res.status(409).json({ error: `Username "${cleanUsername}" is already registered.` });
    }

    const existingPersonnelId = await queryOne(
      `SELECT id FROM personnel WHERE LOWER(personnel_id) = LOWER(?)`,
      [cleanPersonnelId]
    );
    if (existingPersonnelId) {
      return res.status(409).json({ error: `Personnel ID "${cleanPersonnelId}" is already assigned.` });
    }

    const passwordHash = await hashPassword(String(password));
    const now = nowIso();
    const currentYear = new Date().getUTCFullYear();

    const createdUserId = await withTransaction(async (conn) => {
      const userResult = await execute(
        `INSERT INTO users (username, password_hash, role, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [cleanUsername, passwordHash, role, activeFlag, now, now],
        conn
      );

      const newUserId = userResult.insertId;

      const persResult = await execute(
        `INSERT INTO personnel (user_id, personnel_id, full_name, designation, unit, contact_number, permanent_address, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [newUserId, cleanPersonnelId, cleanFullName, cleanDesignation, cleanUnit, cleanContact, cleanPermAddr, now, now],
        conn
      );

      const categories = await queryAll(
        `SELECT id, default_annual_limit FROM leave_categories WHERE is_active = 1`,
        [],
        conn
      );
      for (const cat of categories) {
        await execute(
          `INSERT IGNORE INTO leave_balances (personnel_id, category_id, year, entitled_days, used_days, updated_at)
           VALUES (?, ?, ?, ?, 0, ?)`,
          [persResult.insertId, cat.id, currentYear, cat.default_annual_limit, now],
          conn
        );
      }

      if (role === 'approving_officer' && activeFlag === 1) {
        await ensureOfficerInDefaultWorkflow(conn, newUserId, cleanDesignation);
      }

      return newUserId;
    });

    await logAudit({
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

    const created = await queryOne(
      `SELECT u.id, u.username, u.role, u.is_active, u.created_at, u.updated_at,
              p.id AS personnel_record_id, p.personnel_id, p.full_name, p.designation, p.unit, p.contact_number, p.permanent_address
       FROM users u LEFT JOIN personnel p ON p.user_id = u.id
       WHERE u.id = ?`,
      [createdUserId]
    );

    return res.status(201).json({ user: created });
  } catch (err) {
    console.error('createUser error:', err);
    return res.status(500).json({ error: 'Failed to register user.' });
  }
}

async function updateUser(req, res) {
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
      return res.status(400).json({ error: 'Invalid role selected.' });
    }

    if (role === 'administrator') {
      const otherAdmin = await queryOne(
        `SELECT id FROM users WHERE role = 'administrator' AND id != ?`,
        [targetId]
      );
      if (otherAdmin) {
        return res.status(400).json({ error: 'Only one Administrator account is permitted in the system.' });
      }
    }

    const existing = await queryOne(
      `SELECT u.*, p.id AS personnel_record_id
       FROM users u LEFT JOIN personnel p ON p.user_id = u.id
       WHERE u.id = ?`,
      [targetId]
    );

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

    const dupUser = await queryOne(
      `SELECT id FROM users WHERE LOWER(username) = LOWER(?) AND id != ?`,
      [cleanUsername, targetId]
    );
    if (dupUser) {
      return res.status(409).json({ error: `Username "${cleanUsername}" is already used by another account.` });
    }

    const dupPersonnel = await queryOne(
      `SELECT id FROM personnel WHERE LOWER(personnel_id) = LOWER(?) AND user_id != ?`,
      [cleanPersonnelId, targetId]
    );
    if (dupPersonnel) {
      return res.status(409).json({ error: `Personnel ID "${cleanPersonnelId}" is already used by another account.` });
    }

    const now = nowIso();
    await withTransaction(async (conn) => {
      await execute(
        `UPDATE users SET username = ?, role = ?, is_active = ?, updated_at = ? WHERE id = ?`,
        [cleanUsername, role, activeFlag, now, targetId],
        conn
      );

      if (existing.personnel_record_id) {
        await execute(
          `UPDATE personnel
           SET personnel_id = ?, full_name = ?, designation = ?, unit = ?, contact_number = ?, permanent_address = ?, updated_at = ?
           WHERE user_id = ?`,
          [
            cleanPersonnelId,
            String(full_name).trim(),
            String(designation).trim(),
            String(unit).trim(),
            contact_number ? String(contact_number).trim() : null,
            permanent_address ? String(permanent_address).trim() : null,
            now,
            targetId,
          ],
          conn
        );
      } else {
        await execute(
          `INSERT INTO personnel (user_id, personnel_id, full_name, designation, unit, contact_number, permanent_address, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            targetId,
            cleanPersonnelId,
            String(full_name).trim(),
            String(designation).trim(),
            String(unit).trim(),
            contact_number ? String(contact_number).trim() : null,
            permanent_address ? String(permanent_address).trim() : null,
            now,
            now,
          ],
          conn
        );
      }

      if (role === 'approving_officer') {
        const cleanDesig = String(designation).trim();
        const cleanName = String(full_name).trim();
        if (activeFlag === 1) {
          await ensureOfficerInDefaultWorkflow(conn, targetId, cleanDesig);
        }
        const existingStages = await queryAll(
          `SELECT id, stage_order FROM workflow_stages WHERE officer_user_id = ?`,
          [targetId],
          conn
        );
        for (const st of existingStages) {
          await execute(
            `UPDATE workflow_stages SET stage_label = ? WHERE id = ?`,
            [`Stage ${st.stage_order}: ${cleanDesig}`, st.id],
            conn
          );
        }
        await execute(
          `UPDATE application_officer_assignments
           SET officer_name = ?, officer_designation = ?
           WHERE officer_user_id = ? AND decision_status IN ('Not Forwarded', 'Pending Review')`,
          [cleanName, cleanDesig, targetId],
          conn
        );
      }
    });

    await logAudit({
      actorUserId: req.user.id,
      actorUsername: req.user.username,
      actorRole: req.user.role,
      action: 'USER_UPDATED',
      targetType: 'user',
      targetId,
      details: { username: cleanUsername, personnel_id: cleanPersonnelId, role, is_active: activeFlag },
      ipAddress: getRequestIp(req),
    });

    const updated = await queryOne(
      `SELECT u.id, u.username, u.role, u.is_active, u.created_at, u.updated_at, u.last_login_at,
              p.id AS personnel_record_id, p.personnel_id, p.full_name, p.designation, p.unit, p.contact_number, p.permanent_address
       FROM users u LEFT JOIN personnel p ON p.user_id = u.id
       WHERE u.id = ?`,
      [targetId]
    );

    return res.json({ user: updated });
  } catch (err) {
    console.error('updateUser error:', err);
    return res.status(500).json({ error: 'Failed to update user.' });
  }
}

async function toggleUserStatus(req, res) {
  const targetId = Number(req.params.id);
  const { is_active } = req.body || {};

  if (targetId === req.user.id && (is_active === 0 || is_active === false)) {
    return res.status(400).json({ error: 'You cannot deactivate your own active administrator account.' });
  }

  const existing = await queryOne(`SELECT id, username, is_active FROM users WHERE id = ?`, [targetId]);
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

  await execute(`UPDATE users SET is_active = ?, updated_at = ? WHERE id = ?`, [
    nextStatus,
    nowIso(),
    targetId,
  ]);

  await logAudit({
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

    const existing = await queryOne(`SELECT id, username FROM users WHERE id = ?`, [targetId]);
    if (!existing) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const passwordHash = await hashPassword(String(new_password));
    await execute(`UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?`, [
      passwordHash,
      nowIso(),
      targetId,
    ]);

    await logAudit({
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

async function getApprovingOfficers(req, res) {
  const officers = await queryAll(
    `SELECT u.id, u.username, u.is_active, p.personnel_id, p.full_name, p.designation, p.unit
     FROM users u
     JOIN personnel p ON p.user_id = u.id
     WHERE u.role = 'approving_officer' AND u.is_active = 1
     ORDER BY p.full_name ASC`
  );

  return res.json({ officers });
}

// Leave Categories
async function listCategories(req, res) {
  const categories = await queryAll(`SELECT * FROM leave_categories ORDER BY name ASC`);
  return res.json({ categories });
}

async function createCategory(req, res) {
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

  const cleanCode = String(code).trim().toUpperCase();
  const cleanName = String(name).trim();

  const dup = await queryOne(
    `SELECT id FROM leave_categories WHERE LOWER(code) = LOWER(?) OR LOWER(name) = LOWER(?)`,
    [cleanCode, cleanName]
  );
  if (dup) {
    return res.status(409).json({ error: 'A leave category with that code or name already exists.' });
  }

  const now = nowIso();
  const resInsert = await execute(
    `INSERT INTO leave_categories (code, name, description, default_annual_limit, max_consecutive_days, requires_document_note, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      cleanCode,
      cleanName,
      String(description).trim(),
      Number(default_annual_limit) || 0,
      Number(max_consecutive_days) || 0,
      requires_document_note ? 1 : 0,
      is_active === 0 || is_active === false ? 0 : 1,
      now,
      now,
    ]
  );

  await logAudit({
    actorUserId: req.user.id,
    actorUsername: req.user.username,
    actorRole: req.user.role,
    action: 'LEAVE_CATEGORY_CREATED',
    targetType: 'leave_category',
    targetId: resInsert.insertId,
    details: { code: cleanCode, name: cleanName, default_annual_limit },
    ipAddress: getRequestIp(req),
  });

  const category = await queryOne(`SELECT * FROM leave_categories WHERE id = ?`, [resInsert.insertId]);
  return res.status(201).json({ category });
}

async function updateCategory(req, res) {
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

  const existing = await queryOne(`SELECT * FROM leave_categories WHERE id = ?`, [id]);
  if (!existing) {
    return res.status(404).json({ error: 'Leave category not found.' });
  }

  const cleanCode = String(code).trim().toUpperCase();
  const cleanName = String(name).trim();
  const dup = await queryOne(
    `SELECT id FROM leave_categories WHERE (LOWER(code) = LOWER(?) OR LOWER(name) = LOWER(?)) AND id != ?`,
    [cleanCode, cleanName, id]
  );
  if (dup) {
    return res.status(409).json({ error: 'Another category already uses that code or name.' });
  }

  const newLimit = Number(default_annual_limit) || 0;
  const now = nowIso();
  const currentYear = new Date().getUTCFullYear();

  await withTransaction(async (conn) => {
    await execute(
      `UPDATE leave_categories
       SET code = ?, name = ?, description = ?, default_annual_limit = ?, max_consecutive_days = ?, requires_document_note = ?, is_active = ?, updated_at = ?
       WHERE id = ?`,
      [
        cleanCode,
        cleanName,
        String(description).trim(),
        newLimit,
        Number(max_consecutive_days) || 0,
        requires_document_note ? 1 : 0,
        is_active === 0 || is_active === false ? 0 : 1,
        now,
        id,
      ],
      conn
    );

    await execute(
      `UPDATE leave_balances
       SET entitled_days = ?, updated_at = ?
       WHERE category_id = ? AND year = ?`,
      [newLimit, now, id, currentYear],
      conn
    );
  });

  await logAudit({
    actorUserId: req.user.id,
    actorUsername: req.user.username,
    actorRole: req.user.role,
    action: 'LEAVE_CATEGORY_UPDATED',
    targetType: 'leave_category',
    targetId: id,
    details: { code: cleanCode, name: cleanName, default_annual_limit, is_active },
    ipAddress: getRequestIp(req),
  });

  const category = await queryOne(`SELECT * FROM leave_categories WHERE id = ?`, [id]);
  return res.json({ category });
}

// Leave Balances
async function listBalances(req, res) {
  const year = Number(req.query.year) || new Date().getUTCFullYear();
  const personnelIdFilter = req.query.personnel_id ? Number(req.query.personnel_id) : null;

  const params = [year];
  let whereExtra = '';
  if (personnelIdFilter) {
    whereExtra = 'AND p.id = ?';
    params.push(personnelIdFilter);
  }

  const balances = await queryAll(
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
    ORDER BY p.full_name ASC, lc.name ASC`,
    params
  );

  return res.json({ year, balances });
}

function upsertBalance(req, res) {
  return res.status(403).json({
    error: 'Individual user balance adjustments are disabled. Edit the leave category total acceptable leaves instead.',
  });
}

async function bulkAllocateYear(req, res) {
  const year = Number(req.body?.year) || new Date().getUTCFullYear();
  const now = nowIso();

  const personnelList = await queryAll(`SELECT id FROM personnel`);
  const categories = await queryAll(`SELECT id, default_annual_limit FROM leave_categories WHERE is_active = 1`);

  let createdCount = 0;
  await withTransaction(async (conn) => {
    for (const p of personnelList) {
      for (const c of categories) {
        const resIns = await execute(
          `INSERT IGNORE INTO leave_balances (personnel_id, category_id, year, entitled_days, used_days, updated_at)
           VALUES (?, ?, ?, ?, 0, ?)`,
          [p.id, c.id, year, c.default_annual_limit, now],
          conn
        );
        createdCount += resIns.affectedRows || 0;
      }
    }
  });

  await logAudit({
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
async function listWorkflows(req, res) {
  const workflows = await queryAll(
    `SELECT aw.*, lc.name AS category_name, lc.code AS category_code
     FROM approval_workflows aw
     LEFT JOIN leave_categories lc ON lc.id = aw.category_id
     ORDER BY aw.is_default DESC, aw.name ASC`
  );

  const enriched = [];
  for (const wf of workflows) {
    const stages = await queryAll(
      `SELECT ws.*, p.full_name AS officer_name, p.designation AS officer_designation, p.unit AS officer_unit, u.username AS officer_username
       FROM workflow_stages ws
       JOIN users u ON u.id = ws.officer_user_id
       LEFT JOIN personnel p ON p.user_id = u.id
       WHERE ws.workflow_id = ?
       ORDER BY ws.stage_order ASC`,
      [wf.id]
    );
    enriched.push({ ...wf, stages });
  }

  return res.json({ workflows: enriched });
}

async function createWorkflow(req, res) {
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

  const dup = await queryOne(
    `SELECT id FROM approval_workflows WHERE LOWER(name) = LOWER(?)`,
    [String(name).trim()]
  );
  if (dup) {
    return res.status(409).json({ error: 'A workflow with that name already exists.' });
  }

  for (let i = 0; i < stages.length; i += 1) {
    const off = await queryOne(`SELECT id, role, is_active FROM users WHERE id = ?`, [
      Number(stages[i].officer_user_id),
    ]);
    if (!off || off.role !== 'approving_officer' || off.is_active !== 1) {
      return res.status(400).json({ error: `Stage ${i + 1} must reference an active approving officer.` });
    }
  }

  const now = nowIso();
  const workflowId = await withTransaction(async (conn) => {
    if (is_default) {
      await execute(`UPDATE approval_workflows SET is_default = 0`, [], conn);
    }

    const wfRes = await execute(
      `INSERT INTO approval_workflows (name, description, category_id, completion_rule, terminate_on_rejection, is_default, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        String(name).trim(),
        String(description).trim(),
        category_id ? Number(category_id) : null,
        completion_rule === 'all_stages' ? 'all_stages' : 'sequential_required',
        terminate_on_rejection ? 1 : 0,
        is_default ? 1 : 0,
        is_active === 0 || is_active === false ? 0 : 1,
        now,
        now,
      ],
      conn
    );

    for (let idx = 0; idx < stages.length; idx += 1) {
      const st = stages[idx];
      const reqFlag = st.is_optional ? 0 : st.is_required === 0 || st.is_required === false ? 0 : 1;
      await execute(
        `INSERT INTO workflow_stages (workflow_id, stage_order, stage_label, officer_user_id, is_required, is_optional)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          wfRes.insertId,
          idx + 1,
          st.stage_label ? String(st.stage_label).trim() : `Stage ${idx + 1}`,
          Number(st.officer_user_id),
          reqFlag,
          reqFlag === 0 ? 1 : 0,
        ],
        conn
      );
    }

    return wfRes.insertId;
  });

  await logAudit({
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

async function updateWorkflow(req, res) {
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

  const existing = await queryOne(`SELECT id FROM approval_workflows WHERE id = ?`, [id]);
  if (!existing) {
    return res.status(404).json({ error: 'Workflow not found.' });
  }

  const dup = await queryOne(
    `SELECT id FROM approval_workflows WHERE LOWER(name) = LOWER(?) AND id != ?`,
    [String(name).trim(), id]
  );
  if (dup) {
    return res.status(409).json({ error: 'Another workflow already uses that name.' });
  }

  for (let i = 0; i < stages.length; i += 1) {
    const off = await queryOne(`SELECT id, role, is_active FROM users WHERE id = ?`, [
      Number(stages[i].officer_user_id),
    ]);
    if (!off || off.role !== 'approving_officer' || off.is_active !== 1) {
      return res.status(400).json({ error: `Stage ${i + 1} must reference an active approving officer.` });
    }
  }

  await withTransaction(async (conn) => {
    if (is_default) {
      await execute(`UPDATE approval_workflows SET is_default = 0 WHERE id != ?`, [id], conn);
    }

    await execute(
      `UPDATE approval_workflows
       SET name = ?, description = ?, category_id = ?, completion_rule = ?, terminate_on_rejection = ?, is_default = ?, is_active = ?, updated_at = ?
       WHERE id = ?`,
      [
        String(name).trim(),
        String(description).trim(),
        category_id ? Number(category_id) : null,
        completion_rule === 'all_stages' ? 'all_stages' : 'sequential_required',
        terminate_on_rejection ? 1 : 0,
        is_default ? 1 : 0,
        is_active === 0 || is_active === false ? 0 : 1,
        nowIso(),
        id,
      ],
      conn
    );

    await execute(`DELETE FROM workflow_stages WHERE workflow_id = ?`, [id], conn);
    for (let idx = 0; idx < stages.length; idx += 1) {
      const st = stages[idx];
      const reqFlag = st.is_optional ? 0 : st.is_required === 0 || st.is_required === false ? 0 : 1;
      await execute(
        `INSERT INTO workflow_stages (workflow_id, stage_order, stage_label, officer_user_id, is_required, is_optional)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          id,
          idx + 1,
          st.stage_label ? String(st.stage_label).trim() : `Stage ${idx + 1}`,
          Number(st.officer_user_id),
          reqFlag,
          reqFlag === 0 ? 1 : 0,
        ],
        conn
      );
    }
  });

  await logAudit({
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

async function listPersonnel(req, res) {
  const { search = '' } = req.query;
  const params = [];
  let whereClause = '';
  if (search.trim()) {
    const q = `%${search.trim()}%`;
    whereClause = `WHERE p.full_name LIKE ? OR p.personnel_id LIKE ? OR p.unit LIKE ? OR p.designation LIKE ?`;
    params.push(q, q, q, q);
  }

  const personnel = await queryAll(
    `SELECT p.*, u.username, u.role, u.is_active
     FROM personnel p
     JOIN users u ON u.id = p.user_id
     ${whereClause}
     ORDER BY p.full_name ASC`,
    params
  );

  return res.json({ personnel });
}

async function listAuditLogs(req, res) {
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

  const logs = await queryAll(
    `SELECT * FROM audit_logs ${whereClause} ORDER BY created_at DESC, id DESC LIMIT ?`,
    [...params, safeLimit]
  );

  return res.json({ logs });
}

// ---------------------------------------------------------------------------
// SQL Editor (administrator only)
// ---------------------------------------------------------------------------
const SQL_MAX_ROWS = 500;
const SQL_TIMEOUT_MS = 10000;
// The app connects as a powerful MySQL user: block statements that touch files on the host,
// manage accounts or server settings, or switch/drop databases.
const SQL_BLOCKED_ANYWHERE = /\b(into\s+(outfile|dumpfile)|load\s+data|load_file)\b/i;
const SQL_BLOCKED_START =
  /^\s*(set|use|grant|revoke|shutdown|kill|flush|install|uninstall|lock|unlock|handler|call|prepare|execute|deallocate|load|(create|drop|alter|rename)\s+(user|role|database|schema))\b/i;
const SQL_READ = /^\s*(select|show|describe|desc|explain|with)\b/i;

async function listSqlTables(req, res) {
  const columns = await queryAll(
    `SELECT TABLE_NAME AS table_name, COLUMN_NAME AS name, COLUMN_TYPE AS type, COLUMN_KEY AS col_key
     FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE()
     ORDER BY TABLE_NAME, ORDINAL_POSITION`
  );
  const byTable = new Map();
  for (const c of columns) {
    if (!byTable.has(c.table_name)) byTable.set(c.table_name, []);
    byTable.get(c.table_name).push({ name: c.name, type: c.type, pk: c.col_key === 'PRI' });
  }
  const tables = [];
  for (const [name, cols] of byTable) {
    const row = await queryOne(`SELECT COUNT(*) AS n FROM \`${name.replace(/`/g, '')}\``);
    tables.push({ name, columns: cols, row_count: Number(row.n) });
  }
  res.json({ tables });
}

async function runSql(req, res) {
  const sql = String(req.body?.sql || '').trim().replace(/;\s*$/, '');
  if (!sql) return res.status(400).json({ error: 'Enter a SQL statement.' });
  if (SQL_BLOCKED_ANYWHERE.test(sql) || SQL_BLOCKED_START.test(sql)) {
    return res.status(400).json({
      error: 'File access, user/permission changes, SET, USE, LOCK, procedures and database-level statements are not allowed here.',
    });
  }

  const isRead = SQL_READ.test(sql);
  if (!isRead) {
    // Keeps the audit trail tamper-proof from this editor.
    if (/\baudit_logs\b/i.test(sql)) {
      return res.status(400).json({ error: 'The audit_logs table is read-only in the SQL editor.' });
    }
    if (req.body?.confirm_write !== true) {
      return res.status(409).json({ needs_confirm: true, error: 'This statement changes data. Confirm to run it.' });
    }
  }

  const conn = await getPool().getConnection();
  try {
    if (isRead) {
      // Second guard: a read-only transaction makes the server refuse any data change.
      await conn.query('START TRANSACTION READ ONLY');
      const [rows, fields] = await conn.query({ sql, timeout: SQL_TIMEOUT_MS });
      await conn.query('ROLLBACK');
      const list = Array.isArray(rows) ? rows : [];
      return res.json({
        type: 'rows',
        columns: (fields || []).map((f) => f.name),
        // shortcut: the full result is fetched before trimming; add LIMIT in SQL for huge tables.
        rows: list.slice(0, SQL_MAX_ROWS),
        truncated: list.length > SQL_MAX_ROWS,
      });
    }

    const [result] = await conn.query({ sql, timeout: SQL_TIMEOUT_MS });
    const changes = Number(result?.affectedRows ?? 0);
    await logAudit({
      actorUserId: req.user.id,
      actorUsername: req.user.username,
      actorRole: req.user.role,
      action: 'SQL_EXECUTED',
      targetType: 'database',
      details: { sql: sql.slice(0, 2000), changes },
      ipAddress: getRequestIp(req),
    });
    return res.json({ type: 'write', changes, last_insert_id: Number(result?.insertId ?? 0) });
  } catch (err) {
    await conn.query('ROLLBACK').catch(() => {});
    return res.status(400).json({ error: err.sqlMessage || err.message });
  } finally {
    conn.release();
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
