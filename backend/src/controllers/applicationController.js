const { getDb } = require('../database/db');
const { calculateInclusiveDays, nowIso } = require('../utils/dateUtils');
const { logAudit, getRequestIp } = require('../services/auditService');
const {
  generateApplicationCode,
  getFullApplicationDetails,
  selectWorkflowForCategory,
  initializeAndForwardStageOne,
} = require('../services/workflowService');

function getMyProfile(req, res) {
  const db = getDb();
  const year = new Date().getUTCFullYear();
  const balances = req.user.personnel_record_id
    ? db
        .prepare(
          `SELECT lb.*, lc.code AS category_code, lc.name AS category_name,
                  (lb.entitled_days - lb.used_days) AS remaining_days
           FROM leave_balances lb
           JOIN leave_categories lc ON lc.id = lb.category_id
           WHERE lb.personnel_id = ? AND lb.year = ? AND lc.is_active = 1
           ORDER BY lc.name ASC`
        )
        .all(req.user.personnel_record_id, year)
    : [];

  const leaves = req.user.personnel_record_id
    ? db
        .prepare(
          `SELECT la.id, la.application_id, la.start_date, la.end_date, la.total_days,
                  la.status, la.reason, la.contact_during_leave, la.created_at, la.submitted_at,
                  lc.code AS category_code, lc.name AS category_name
           FROM leave_applications la
           JOIN leave_categories lc ON lc.id = la.category_id
           WHERE la.personnel_id = ?
           ORDER BY la.created_at DESC, la.id DESC`
        )
        .all(req.user.personnel_record_id)
    : [];

  return res.json({
    profile: req.user,
    balances,
    leaves,
  });
}

function getMyBalances(req, res) {
  const db = getDb();
  const year = Number(req.query.year) || new Date().getUTCFullYear();
  if (!req.user.personnel_record_id) {
    return res.json({ year, balances: [] });
  }

  const balances = db
    .prepare(
      `SELECT lb.*, lc.code AS category_code, lc.name AS category_name, lc.max_consecutive_days, lc.requires_document_note,
              (lb.entitled_days - lb.used_days) AS remaining_days
       FROM leave_balances lb
       JOIN leave_categories lc ON lc.id = lb.category_id
       WHERE lb.personnel_id = ? AND lb.year = ? AND lc.is_active = 1
       ORDER BY lc.name ASC`
    )
    .all(req.user.personnel_record_id, year);

  return res.json({ year, balances });
}

function getActiveLeaveCategories(req, res) {
  const db = getDb();
  const categories = db
    .prepare(`SELECT * FROM leave_categories WHERE is_active = 1 ORDER BY name ASC`)
    .all();
  return res.json({ categories });
}

function getMyDashboard(req, res) {
  const db = getDb();
  const personnelId = req.user.personnel_record_id;
  if (!personnelId) {
    return res.status(400).json({ error: 'Personnel profile not found for this account.' });
  }

  const stats = db
    .prepare(
      `SELECT
        COUNT(*) AS total_applications,
        SUM(CASE WHEN status IN ('Submitted', 'Under Verification', 'Forwarded for Approval', 'Correction Required') THEN 1 ELSE 0 END) AS pending_applications,
        SUM(CASE WHEN status = 'Approved' THEN 1 ELSE 0 END) AS approved_applications,
        SUM(CASE WHEN status = 'Rejected' THEN 1 ELSE 0 END) AS rejected_applications,
        SUM(CASE WHEN status = 'Draft' THEN 1 ELSE 0 END) AS draft_applications,
        SUM(CASE WHEN status = 'Correction Required' THEN 1 ELSE 0 END) AS correction_applications
      FROM leave_applications
      WHERE personnel_id = ?`
    )
    .get(personnelId);

  const recentApplications = db
    .prepare(
      `SELECT la.*, lc.code AS category_code, lc.name AS category_name
       FROM leave_applications la
       JOIN leave_categories lc ON lc.id = la.category_id
       WHERE la.personnel_id = ?
       ORDER BY la.updated_at DESC, la.id DESC
       LIMIT 6`
    )
    .all(personnelId);

  const assignStmt = db.prepare(
    `SELECT id, stage_order, officer_name, officer_designation, forwarded_status, decision_status, decision_at
     FROM application_officer_assignments
     WHERE application_id = ?
     ORDER BY stage_order ASC`
  );

  const enrichedRecent = recentApplications.map((app) => ({
    ...app,
    assignments: assignStmt.all(app.id),
  }));

  const currentYear = new Date().getUTCFullYear();
  const balances = db
    .prepare(
      `SELECT lb.*, lc.code AS category_code, lc.name AS category_name,
              (lb.entitled_days - lb.used_days) AS remaining_days
       FROM leave_balances lb
       JOIN leave_categories lc ON lc.id = lb.category_id
       WHERE lb.personnel_id = ? AND lb.year = ? AND lc.is_active = 1
       ORDER BY lc.name ASC`
    )
    .all(personnelId, currentYear);

  const recentUpdates = db
    .prepare(
      `SELECT ar.*, la.application_id AS application_code
       FROM application_remarks ar
       JOIN leave_applications la ON la.id = ar.application_id
       WHERE la.personnel_id = ?
       ORDER BY ar.created_at DESC, ar.id DESC
       LIMIT 8`
    )
    .all(personnelId);

  return res.json({
    stats,
    balances,
    recentApplications: enrichedRecent,
    recentUpdates,
  });
}

function listMyApplications(req, res) {
  const db = getDb();
  const personnelId = req.user.personnel_record_id;
  const { status = '', search = '' } = req.query;

  const conditions = [`la.personnel_id = ?`];
  const params = [personnelId];

  if (status) {
    conditions.push(`la.status = ?`);
    params.push(status);
  }
  if (search.trim()) {
    const q = `%${search.trim()}%`;
    conditions.push(`(la.application_id LIKE ? OR la.reason LIKE ? OR lc.name LIKE ?)`);
    params.push(q, q, q);
  }

  const apps = db
    .prepare(
      `SELECT la.*, lc.code AS category_code, lc.name AS category_name
       FROM leave_applications la
       JOIN leave_categories lc ON lc.id = la.category_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY la.created_at DESC, la.id DESC`
    )
    .all(...params);

  const assignStmt = db.prepare(
    `SELECT id, stage_order, officer_name, officer_designation, forwarded_status, decision_status
     FROM application_officer_assignments
     WHERE application_id = ?
     ORDER BY stage_order ASC`
  );

  const applications = apps.map((app) => ({
    ...app,
    assignments: assignStmt.all(app.id),
  }));

  return res.json({ applications });
}

function getApplicationDetails(req, res) {
  const db = getDb();
  const details = getFullApplicationDetails(db, req.params.id);
  if (!details) {
    return res.status(404).json({ error: 'Leave application not found.' });
  }

  // Enforce ownership for personnel; staff/admin/assigned officer can view appropriately
  if (req.user.role === 'personnel' && details.personnel_id !== req.user.personnel_record_id) {
    return res.status(403).json({ error: 'You may only view your own leave applications.' });
  }

  if (req.user.role === 'approving_officer') {
    const isAssigned = details.assignments.some((a) => a.officer_user_id === req.user.id);
    const hasPastDecision = details.decisions.some((d) => d.officer_user_id === req.user.id);
    if (!isAssigned && !hasPastDecision) {
      return res.status(403).json({ error: 'You are not assigned to this leave application.' });
    }
  }

  return res.json({ application: details });
}

function createApplication(req, res) {
  const {
    category_id,
    start_date,
    end_date,
    reason,
    contact_during_leave,
    contact_phone,
    leave_address,
    save_as_draft = false,
  } = req.body || {};

  const resolvedContact =
    contact_phone && leave_address
      ? `${String(contact_phone).trim()} | ${String(leave_address).trim()}`
      : contact_during_leave;

  if (!category_id || !start_date || !end_date || !reason || !resolvedContact) {
    return res.status(400).json({
      error: 'Leave type, start date, end date, reason, phone number, and address during leave are required.',
    });
  }

  const totalDays = calculateInclusiveDays(start_date, end_date);
  if (totalDays === null) {
    return res.status(400).json({ error: 'End date must be on or after start date in YYYY-MM-DD format.' });
  }

  const db = getDb();
  const personnelId = req.user.personnel_record_id;
  if (!personnelId) {
    return res.status(400).json({ error: 'No personnel record is linked to your account.' });
  }

  const category = db
    .prepare(`SELECT * FROM leave_categories WHERE id = ? AND is_active = 1`)
    .get(Number(category_id));
  if (!category) {
    return res.status(400).json({ error: 'Selected leave category is invalid or inactive.' });
  }

  if (category.max_consecutive_days > 0 && totalDays > category.max_consecutive_days) {
    return res.status(400).json({
      error: `${category.name} allows a maximum of ${category.max_consecutive_days} consecutive days per application (requested ${totalDays}).`,
    });
  }

  const appYear = Number(start_date.slice(0, 4));
  const balance = db
    .prepare(`SELECT * FROM leave_balances WHERE personnel_id = ? AND category_id = ? AND year = ?`)
    .get(personnelId, category.id, appYear);
  if (balance && totalDays > balance.entitled_days - balance.used_days) {
    return res.status(400).json({
      error: `Insufficient ${category.name} balance for ${appYear}. Available: ${balance.entitled_days - balance.used_days} days, requested: ${totalDays} days.`,
    });
  }

  const defaultWf = selectWorkflowForCategory(db, category.id);
  const now = nowIso();
  const initialStatus = save_as_draft ? 'Draft' : 'Submitted';

  const created = db.transaction(() => {
    const applicationCode = generateApplicationCode(db);
    const resInsert = db
      .prepare(
        `INSERT INTO leave_applications (
          application_id, personnel_id, category_id, workflow_id, start_date, end_date, total_days,
          reason, contact_during_leave, status, submitted_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        applicationCode,
        personnelId,
        category.id,
        defaultWf ? defaultWf.id : null,
        start_date,
        end_date,
        totalDays,
        String(reason).trim(),
        String(resolvedContact).trim(),
        initialStatus,
        save_as_draft ? null : now,
        now,
        now
      );

    if (!save_as_draft) {
      db.prepare(
        `INSERT INTO application_remarks (application_id, author_user_id, author_name, author_role, remark_type, content, created_at)
         VALUES (?, ?, ?, ?, 'submission', ?, ?)`
      ).run(
        resInsert.lastInsertRowid,
        req.user.id,
        req.user.full_name || req.user.username,
        req.user.role,
        `Application submitted for ${totalDays} day(s) (${category.name}).`,
        now
      );

      // Automatically forward Stage 1 to the first approving officer
      if (defaultWf) {
        const createdAppRow = db
          .prepare(`SELECT * FROM leave_applications WHERE id = ?`)
          .get(resInsert.lastInsertRowid);
        initializeAndForwardStageOne(db, {
          applicationRow: createdAppRow,
          workflowId: defaultWf.id,
          staffUser: req.user,
          verificationRemarks: 'Forwarded directly to approval chain upon submission.',
        });
      }
    }

    return { id: resInsert.lastInsertRowid, application_id: applicationCode };
  })();

  logAudit({
    actorUserId: req.user.id,
    actorUsername: req.user.username,
    actorRole: req.user.role,
    action: save_as_draft ? 'APPLICATION_DRAFT_SAVED' : 'APPLICATION_SUBMITTED',
    targetType: 'leave_application',
    targetId: created.application_id,
    details: { category: category.name, total_days: totalDays, start_date, end_date },
    ipAddress: getRequestIp(req),
  });

  const details = getFullApplicationDetails(db, created.id);
  return res.status(201).json({ application: details });
}

function submitDraftApplication(req, res) {
  const db = getDb();
  const app = db.prepare(`SELECT * FROM leave_applications WHERE id = ?`).get(Number(req.params.id));
  if (!app) {
    return res.status(404).json({ error: 'Application not found.' });
  }
  if (app.personnel_id !== req.user.personnel_record_id) {
    return res.status(403).json({ error: 'Access denied.' });
  }
  if (app.status !== 'Draft') {
    return res.status(400).json({ error: 'Only Draft applications can be submitted.' });
  }

  const now = nowIso();
  const defaultWf = selectWorkflowForCategory(db, app.category_id);
  db.transaction(() => {
    db.prepare(
      `UPDATE leave_applications SET status = 'Submitted', submitted_at = ?, updated_at = ? WHERE id = ?`
    ).run(now, now, app.id);

    db.prepare(
      `INSERT INTO application_remarks (application_id, author_user_id, author_name, author_role, remark_type, content, created_at)
       VALUES (?, ?, ?, ?, 'submission', 'Draft application submitted for approval.', ?)`
    ).run(app.id, req.user.id, req.user.full_name || req.user.username, req.user.role, now);

    if (defaultWf) {
      const updatedAppRow = db.prepare(`SELECT * FROM leave_applications WHERE id = ?`).get(app.id);
      initializeAndForwardStageOne(db, {
        applicationRow: updatedAppRow,
        workflowId: defaultWf.id,
        staffUser: req.user,
        verificationRemarks: 'Forwarded directly to approval chain upon submission.',
      });
    }
  })();

  logAudit({
    actorUserId: req.user.id,
    actorUsername: req.user.username,
    actorRole: req.user.role,
    action: 'APPLICATION_SUBMITTED',
    targetType: 'leave_application',
    targetId: app.application_id,
    ipAddress: getRequestIp(req),
  });

  return res.json({ application: getFullApplicationDetails(db, app.id) });
}

function updateAndResubmitApplication(req, res) {
  const db = getDb();
  const app = db.prepare(`SELECT * FROM leave_applications WHERE id = ?`).get(Number(req.params.id));
  if (!app) {
    return res.status(404).json({ error: 'Application not found.' });
  }
  if (app.personnel_id !== req.user.personnel_record_id) {
    return res.status(403).json({ error: 'Access denied.' });
  }
  if (!['Draft', 'Correction Required'].includes(app.status)) {
    return res.status(400).json({
      error: 'Only applications in Draft or Correction Required status can be edited.',
    });
  }

  const {
    category_id = app.category_id,
    start_date = app.start_date,
    end_date = app.end_date,
    reason = app.reason,
    contact_during_leave = app.contact_during_leave,
    contact_phone,
    leave_address,
    resubmit = true,
  } = req.body || {};

  const resolvedContact =
    contact_phone && leave_address
      ? `${String(contact_phone).trim()} | ${String(leave_address).trim()}`
      : contact_during_leave;

  const totalDays = calculateInclusiveDays(start_date, end_date);
  if (totalDays === null) {
    return res.status(400).json({ error: 'Invalid start or end date.' });
  }

  const category = db
    .prepare(`SELECT * FROM leave_categories WHERE id = ? AND is_active = 1`)
    .get(Number(category_id));
  if (!category) {
    return res.status(400).json({ error: 'Invalid or inactive leave category.' });
  }
  if (category.max_consecutive_days > 0 && totalDays > category.max_consecutive_days) {
    return res.status(400).json({
      error: `${category.name} allows a maximum of ${category.max_consecutive_days} consecutive days.`,
    });
  }

  const now = nowIso();
  const nextStatus = resubmit ? 'Submitted' : 'Draft';

  db.transaction(() => {
    db.prepare(
      `UPDATE leave_applications
       SET category_id = ?, start_date = ?, end_date = ?, total_days = ?,
           reason = ?, contact_during_leave = ?, status = ?,
           submitted_at = COALESCE(submitted_at, ?), updated_at = ?
       WHERE id = ?`
    ).run(
      category.id,
      start_date,
      end_date,
      totalDays,
      String(reason).trim(),
      String(resolvedContact).trim(),
      nextStatus,
      resubmit ? now : null,
      now,
      app.id
    );

    if (resubmit && app.status === 'Correction Required') {
      db.prepare(`DELETE FROM application_officer_assignments WHERE application_id = ?`).run(app.id);
      db.prepare(
        `INSERT INTO application_remarks (application_id, author_user_id, author_name, author_role, remark_type, content, created_at)
         VALUES (?, ?, ?, ?, 'resubmission', 'Application updated and resubmitted by applicant following correction request.', ?)`
      ).run(app.id, req.user.id, req.user.full_name || req.user.username, req.user.role, now);
    }

    if (resubmit) {
      const wfId = app.workflow_id || selectWorkflowForCategory(db, category.id)?.id;
      if (wfId) {
        const updatedAppRow = db.prepare(`SELECT * FROM leave_applications WHERE id = ?`).get(app.id);
        initializeAndForwardStageOne(db, {
          applicationRow: updatedAppRow,
          workflowId: wfId,
          staffUser: req.user,
          verificationRemarks: 'Forwarded directly to approval chain upon resubmission.',
        });
      }
    }
  })();

  logAudit({
    actorUserId: req.user.id,
    actorUsername: req.user.username,
    actorRole: req.user.role,
    action: app.status === 'Correction Required' ? 'APPLICATION_RESUBMITTED' : 'APPLICATION_UPDATED',
    targetType: 'leave_application',
    targetId: app.application_id,
    details: { status: nextStatus, start_date, end_date, total_days: totalDays },
    ipAddress: getRequestIp(req),
  });

  return res.json({ application: getFullApplicationDetails(db, app.id) });
}

function cancelApplication(req, res) {
  const db = getDb();
  const app = db.prepare(`SELECT * FROM leave_applications WHERE id = ?`).get(Number(req.params.id));
  if (!app) {
    return res.status(404).json({ error: 'Application not found.' });
  }
  if (app.personnel_id !== req.user.personnel_record_id) {
    return res.status(403).json({ error: 'You may only cancel your own applications.' });
  }

  const cancellableStatuses = ['Draft', 'Submitted', 'Under Verification', 'Forwarded for Approval', 'Correction Required'];
  if (!cancellableStatuses.includes(app.status)) {
    return res.status(400).json({
      error: `Applications with status "${app.status}" cannot be cancelled.`,
    });
  }

  const now = nowIso();
  const reason = req.body?.reason ? String(req.body.reason).trim() : 'Cancelled by applicant.';

  db.transaction(() => {
    db.prepare(
      `UPDATE leave_applications SET status = 'Cancelled', completed_at = ?, updated_at = ? WHERE id = ?`
    ).run(now, now, app.id);

    db.prepare(
      `INSERT INTO application_remarks (application_id, author_user_id, author_name, author_role, remark_type, content, created_at)
       VALUES (?, ?, ?, ?, 'cancellation', ?, ?)`
    ).run(app.id, req.user.id, req.user.full_name || req.user.username, req.user.role, reason, now);
  })();

  logAudit({
    actorUserId: req.user.id,
    actorUsername: req.user.username,
    actorRole: req.user.role,
    action: 'APPLICATION_CANCELLED',
    targetType: 'leave_application',
    targetId: app.application_id,
    details: { reason },
    ipAddress: getRequestIp(req),
  });

  return res.json({ application: getFullApplicationDetails(db, app.id) });
}

module.exports = {
  getMyProfile,
  getMyBalances,
  getActiveLeaveCategories,
  getMyDashboard,
  listMyApplications,
  getApplicationDetails,
  createApplication,
  submitDraftApplication,
  updateAndResubmitApplication,
  cancelApplication,
};
