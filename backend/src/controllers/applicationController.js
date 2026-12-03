const { queryOne, queryAll, execute, withTransaction } = require('../database/db');
const { calculateInclusiveDays, nowIso } = require('../utils/dateUtils');
const { logAudit, getRequestIp } = require('../services/auditService');
const { validateHomeDetails, saveHomeDetails } = require('../utils/homeDetails');
const {
  generateApplicationCode,
  getFullApplicationDetails,
  selectWorkflowForCategory,
  getApplicantGroup,
  initializeAndForwardStageOne,
} = require('../services/workflowService');

const PHONE_RE = /^\d{10}$/;
const PHONE_ERROR = 'Phone number during leave must be exactly 10 digits.';

async function getMyProfile(req, res) {
  const year = new Date().getUTCFullYear();
  const balances = req.user.personnel_record_id
    ? await queryAll(
        `SELECT lb.*, lc.code AS category_code, lc.name AS category_name,
                (lb.entitled_days - lb.used_days) AS remaining_days
         FROM leave_balances lb
         JOIN leave_categories lc ON lc.id = lb.category_id
         WHERE lb.personnel_id = ? AND lb.year = ? AND lc.is_active = 1
         ORDER BY lc.name ASC`,
        [req.user.personnel_record_id, year]
      )
    : [];

  const leaves = req.user.personnel_record_id
    ? await queryAll(
        `SELECT la.id, la.application_id, la.start_date, la.end_date, la.total_days,
                la.status, la.reason, la.contact_during_leave, la.created_at, la.submitted_at,
                lc.code AS category_code, lc.name AS category_name
         FROM leave_applications la
         JOIN leave_categories lc ON lc.id = la.category_id
         WHERE la.personnel_id = ?
         ORDER BY la.created_at DESC, la.id DESC`,
        [req.user.personnel_record_id]
      )
    : [];

  return res.json({
    profile: req.user,
    balances,
    leaves,
  });
}

async function getMyBalances(req, res) {
  const year = Number(req.query.year) || new Date().getUTCFullYear();
  if (!req.user.personnel_record_id) {
    return res.json({ year, balances: [] });
  }

  const balances = await queryAll(
    `SELECT lb.*, lc.code AS category_code, lc.name AS category_name, lc.max_consecutive_days, lc.requires_document_note,
            (lb.entitled_days - lb.used_days) AS remaining_days
     FROM leave_balances lb
     JOIN leave_categories lc ON lc.id = lb.category_id
     WHERE lb.personnel_id = ? AND lb.year = ? AND lc.is_active = 1
     ORDER BY lc.name ASC`,
    [req.user.personnel_record_id, year]
  );

  return res.json({ year, balances });
}

async function getActiveLeaveCategories(req, res) {
  const categories = await queryAll(
    `SELECT * FROM leave_categories WHERE is_active = 1 ORDER BY name ASC`
  );
  return res.json({ categories });
}

async function getMyDashboard(req, res) {
  const personnelId = req.user.personnel_record_id;
  if (!personnelId) {
    return res.status(400).json({ error: 'Personnel profile not found for this account.' });
  }

  const stats = await queryOne(
    `SELECT
      COUNT(*) AS total_applications,
      CAST(COALESCE(SUM(CASE WHEN status IN ('Submitted', 'Under Verification', 'Forwarded for Approval') THEN 1 ELSE 0 END), 0) AS UNSIGNED) AS pending_applications,
      CAST(COALESCE(SUM(CASE WHEN status = 'Approved' THEN 1 ELSE 0 END), 0) AS UNSIGNED) AS approved_applications,
      CAST(COALESCE(SUM(CASE WHEN status = 'Rejected' THEN 1 ELSE 0 END), 0) AS UNSIGNED) AS rejected_applications,
      CAST(COALESCE(SUM(CASE WHEN status = 'Draft' THEN 1 ELSE 0 END), 0) AS UNSIGNED) AS draft_applications
    FROM leave_applications
    WHERE personnel_id = ?`,
    [personnelId]
  );

  const recentApplications = await queryAll(
    `SELECT la.*, lc.code AS category_code, lc.name AS category_name
     FROM leave_applications la
     JOIN leave_categories lc ON lc.id = la.category_id
     WHERE la.personnel_id = ?
     ORDER BY la.updated_at DESC, la.id DESC
     LIMIT 6`,
    [personnelId]
  );

  const enrichedRecent = [];
  for (const app of recentApplications) {
    const assignments = await queryAll(
      `SELECT id, stage_order, officer_name, officer_designation, forwarded_status, decision_status, decision_at
       FROM application_officer_assignments
       WHERE application_id = ?
       ORDER BY stage_order ASC`,
      [app.id]
    );
    enrichedRecent.push({ ...app, assignments });
  }

  const currentYear = new Date().getUTCFullYear();
  const balances = await queryAll(
    `SELECT lb.*, lc.code AS category_code, lc.name AS category_name,
            (lb.entitled_days - lb.used_days) AS remaining_days
     FROM leave_balances lb
     JOIN leave_categories lc ON lc.id = lb.category_id
     WHERE lb.personnel_id = ? AND lb.year = ? AND lc.is_active = 1
     ORDER BY lc.name ASC`,
    [personnelId, currentYear]
  );

  const recentUpdates = await queryAll(
    `SELECT ar.*, la.application_id AS application_code
     FROM application_remarks ar
     JOIN leave_applications la ON la.id = ar.application_id
     WHERE la.personnel_id = ?
     ORDER BY ar.created_at DESC, ar.id DESC
     LIMIT 8`,
    [personnelId]
  );

  return res.json({
    stats,
    balances,
    recentApplications: enrichedRecent,
    recentUpdates,
  });
}

async function listMyApplications(req, res) {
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

  const apps = await queryAll(
    `SELECT la.*, lc.code AS category_code, lc.name AS category_name, aw.name AS workflow_name
     FROM leave_applications la
     JOIN leave_categories lc ON lc.id = la.category_id
     LEFT JOIN approval_workflows aw ON aw.id = la.workflow_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY la.created_at DESC, la.id DESC`,
    params
  );

  const applications = [];
  for (const app of apps) {
    const assignments = await queryAll(
      `SELECT id, stage_order, officer_name, officer_designation, forwarded_status, decision_status
       FROM application_officer_assignments
       WHERE application_id = ?
       ORDER BY stage_order ASC`,
      [app.id]
    );
    applications.push({ ...app, assignments });
  }

  return res.json({ applications });
}

async function getApplicationDetails(req, res) {
  const details = await getFullApplicationDetails(req.params.id);
  if (!details) {
    return res.status(404).json({ error: 'Leave application not found.' });
  }

  if (req.user.role === 'personnel' && details.personnel_id !== req.user.personnel_record_id) {
    return res.status(403).json({ error: 'You may only view your own leave applications.' });
  }

  if (req.user.role === 'approving_officer' && details.applicant_user_id !== req.user.id) {
    const isAssigned = details.assignments.some((a) => a.officer_user_id === req.user.id);
    const hasPastDecision = details.decisions.some((d) => d.officer_user_id === req.user.id);
    if (!isAssigned && !hasPastDecision) {
      return res.status(403).json({ error: 'You are not assigned to this leave application.' });
    }
  }

  return res.json({ application: details });
}

async function createApplication(req, res) {
  const {
    category_id,
    start_date,
    end_date,
    reason,
    contact_during_leave,
    contact_phone,
    leave_address,
    nrs,
    save_as_draft = false,
  } = req.body || {};

  const resolvedContact =
    contact_phone && leave_address
      ? `${String(contact_phone).trim()} | ${String(leave_address).trim()}`
      : contact_during_leave;

  if (!category_id || !start_date || !end_date || !reason || !contact_phone || !resolvedContact) {
    return res.status(400).json({
      error: 'Leave type, start date, end date, reason, phone number, and address during leave are required.',
    });
  }
  if (!PHONE_RE.test(String(contact_phone).trim())) {
    return res.status(400).json({ error: PHONE_ERROR });
  }
  const cleanNrs = nrs ? String(nrs).trim() : '';
  if (!cleanNrs || cleanNrs.length > 150) {
    return res.status(400).json({ error: 'NRS (nearest railway station) is required.' });
  }

  const totalDays = calculateInclusiveDays(start_date, end_date);
  if (totalDays === null) {
    return res.status(400).json({ error: 'End date must be on or after start date in YYYY-MM-DD format.' });
  }

  const personnelId = req.user.personnel_record_id;
  if (!personnelId) {
    return res.status(400).json({ error: 'No personnel record is linked to your account.' });
  }

  const category = await queryOne(
    `SELECT * FROM leave_categories WHERE id = ? AND is_active = 1`,
    [Number(category_id)]
  );
  if (!category) {
    return res.status(400).json({ error: 'Selected leave category is invalid or inactive.' });
  }

  if (category.max_consecutive_days > 0 && totalDays > category.max_consecutive_days) {
    return res.status(400).json({
      error: `${category.name} allows a maximum of ${category.max_consecutive_days} consecutive days per application (requested ${totalDays}).`,
    });
  }

  const appYear = Number(start_date.slice(0, 4));
  const balance = await queryOne(
    `SELECT * FROM leave_balances WHERE personnel_id = ? AND category_id = ? AND year = ?`,
    [personnelId, category.id, appYear]
  );
  if (balance && totalDays > balance.entitled_days - balance.used_days) {
    return res.status(400).json({
      error: `Insufficient ${category.name} balance for ${appYear}. Available: ${balance.entitled_days - balance.used_days} days, requested: ${totalDays} days.`,
    });
  }

  const defaultWf = await selectWorkflowForCategory(category.id, null, await getApplicantGroup(personnelId));
  const now = nowIso();
  const initialStatus = save_as_draft ? 'Draft' : 'Submitted';

  const created = await withTransaction(async (conn) => {
    const applicationCode = await generateApplicationCode(conn);
    const resInsert = await execute(
      `INSERT INTO leave_applications (
        application_id, personnel_id, category_id, workflow_id, start_date, end_date, total_days,
        reason, contact_during_leave, nrs, status, submitted_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        applicationCode,
        personnelId,
        category.id,
        defaultWf ? defaultWf.id : null,
        start_date,
        end_date,
        totalDays,
        String(reason).trim(),
        String(resolvedContact).trim(),
        cleanNrs,
        initialStatus,
        save_as_draft ? null : now,
        now,
        now,
      ],
      conn
    );

    if (!save_as_draft) {
      await execute(
        `INSERT INTO application_remarks (application_id, author_user_id, author_name, author_role, remark_type, content, created_at)
         VALUES (?, ?, ?, ?, 'submission', ?, ?)`,
        [
          resInsert.insertId,
          req.user.id,
          req.user.full_name || req.user.username,
          req.user.role,
          `Application submitted for ${totalDays} day(s) (${category.name}).`,
          now,
        ],
        conn
      );

      if (defaultWf) {
        const createdAppRow = await queryOne(
          `SELECT * FROM leave_applications WHERE id = ?`,
          [resInsert.insertId],
          conn
        );
        await initializeAndForwardStageOne(conn, {
          applicationRow: createdAppRow,
          workflowId: defaultWf.id,
          staffUser: req.user,
          verificationRemarks: 'Forwarded directly to approval chain upon submission.',
        });
      }
    }

    return { id: resInsert.insertId, application_id: applicationCode };
  });

  await logAudit({
    actorUserId: req.user.id,
    actorUsername: req.user.username,
    actorRole: req.user.role,
    action: save_as_draft ? 'APPLICATION_DRAFT_SAVED' : 'APPLICATION_SUBMITTED',
    targetType: 'leave_application',
    targetId: created.application_id,
    details: { category: category.name, total_days: totalDays, start_date, end_date },
    ipAddress: getRequestIp(req),
  });

  const details = await getFullApplicationDetails(created.id);
  return res.status(201).json({ application: details });
}

async function submitDraftApplication(req, res) {
  const app = await queryOne(`SELECT * FROM leave_applications WHERE id = ?`, [Number(req.params.id)]);
  if (!app) {
    return res.status(404).json({ error: 'Application not found.' });
  }
  if (app.personnel_id !== req.user.personnel_record_id) {
    return res.status(403).json({ error: 'Access denied.' });
  }
  if (app.status !== 'Draft') {
    return res.status(400).json({ error: 'Only Draft applications can be submitted.' });
  }
  if (!app.nrs) {
    return res.status(400).json({ error: 'Edit the draft and add the NRS (nearest railway station) before submitting.' });
  }

  const now = nowIso();
  const defaultWf = await selectWorkflowForCategory(app.category_id, null, await getApplicantGroup(app.personnel_id));

  await withTransaction(async (conn) => {
    await execute(
      `UPDATE leave_applications SET status = 'Submitted', submitted_at = ?, updated_at = ? WHERE id = ?`,
      [now, now, app.id],
      conn
    );

    await execute(
      `INSERT INTO application_remarks (application_id, author_user_id, author_name, author_role, remark_type, content, created_at)
       VALUES (?, ?, ?, ?, 'submission', 'Draft application submitted for approval.', ?)`,
      [app.id, req.user.id, req.user.full_name || req.user.username, req.user.role, now],
      conn
    );

    if (defaultWf) {
      const updatedAppRow = await queryOne(`SELECT * FROM leave_applications WHERE id = ?`, [app.id], conn);
      await initializeAndForwardStageOne(conn, {
        applicationRow: updatedAppRow,
        workflowId: defaultWf.id,
        staffUser: req.user,
        verificationRemarks: 'Forwarded directly to approval chain upon submission.',
      });
    }
  });

  await logAudit({
    actorUserId: req.user.id,
    actorUsername: req.user.username,
    actorRole: req.user.role,
    action: 'APPLICATION_SUBMITTED',
    targetType: 'leave_application',
    targetId: app.application_id,
    ipAddress: getRequestIp(req),
  });

  return res.json({ application: await getFullApplicationDetails(app.id) });
}

async function updateAndResubmitApplication(req, res) {
  const app = await queryOne(`SELECT * FROM leave_applications WHERE id = ?`, [Number(req.params.id)]);
  if (!app) {
    return res.status(404).json({ error: 'Application not found.' });
  }
  if (app.personnel_id !== req.user.personnel_record_id) {
    return res.status(403).json({ error: 'Access denied.' });
  }
  if (app.status !== 'Draft') {
    return res.status(400).json({
      error: 'Only applications in Draft status can be edited.',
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
    nrs = app.nrs,
    resubmit = true,
  } = req.body || {};

  const resolvedContact =
    contact_phone && leave_address
      ? `${String(contact_phone).trim()} | ${String(leave_address).trim()}`
      : contact_during_leave;

  if (contact_phone !== undefined && !PHONE_RE.test(String(contact_phone).trim())) {
    return res.status(400).json({ error: PHONE_ERROR });
  }
  const cleanNrs = nrs ? String(nrs).trim() : '';
  if (resubmit && !cleanNrs) {
    return res.status(400).json({ error: 'NRS (nearest railway station) is required.' });
  }

  const totalDays = calculateInclusiveDays(start_date, end_date);
  if (totalDays === null) {
    return res.status(400).json({ error: 'Invalid start or end date.' });
  }

  const category = await queryOne(
    `SELECT * FROM leave_categories WHERE id = ? AND is_active = 1`,
    [Number(category_id)]
  );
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

  await withTransaction(async (conn) => {
    await execute(
      `UPDATE leave_applications
       SET category_id = ?, start_date = ?, end_date = ?, total_days = ?,
           reason = ?, contact_during_leave = ?, nrs = ?, status = ?,
           submitted_at = COALESCE(submitted_at, ?), updated_at = ?
       WHERE id = ?`,
      [
        category.id,
        start_date,
        end_date,
        totalDays,
        String(reason).trim(),
        String(resolvedContact).trim(),
        cleanNrs || null,
        nextStatus,
        resubmit ? now : null,
        now,
        app.id,
      ],
      conn
    );

    if (resubmit) {
      const wf = app.workflow_id ? { id: app.workflow_id } : await selectWorkflowForCategory(category.id, conn, await getApplicantGroup(app.personnel_id, conn));
      if (wf && wf.id) {
        const updatedAppRow = await queryOne(`SELECT * FROM leave_applications WHERE id = ?`, [app.id], conn);
        await initializeAndForwardStageOne(conn, {
          applicationRow: updatedAppRow,
          workflowId: wf.id,
          staffUser: req.user,
          verificationRemarks: 'Forwarded directly to approval chain upon submission.',
        });
      }
    }
  });

  await logAudit({
    actorUserId: req.user.id,
    actorUsername: req.user.username,
    actorRole: req.user.role,
    action: 'APPLICATION_UPDATED',
    targetType: 'leave_application',
    targetId: app.application_id,
    details: { status: nextStatus, start_date, end_date, total_days: totalDays },
    ipAddress: getRequestIp(req),
  });

  return res.json({ application: await getFullApplicationDetails(app.id) });
}

async function cancelApplication(req, res) {
  const app = await queryOne(`SELECT * FROM leave_applications WHERE id = ?`, [Number(req.params.id)]);
  if (!app) {
    return res.status(404).json({ error: 'Application not found.' });
  }
  if (app.personnel_id !== req.user.personnel_record_id) {
    return res.status(403).json({ error: 'You may only cancel your own applications.' });
  }

  const cancellableStatuses = ['Draft', 'Submitted', 'Under Verification', 'Forwarded for Approval'];
  if (!cancellableStatuses.includes(app.status)) {
    return res.status(400).json({
      error: `Applications with status "${app.status}" cannot be cancelled.`,
    });
  }

  const now = nowIso();
  const reason = req.body?.reason ? String(req.body.reason).trim() : 'Cancelled by applicant.';

  await withTransaction(async (conn) => {
    await execute(
      `UPDATE leave_applications SET status = 'Cancelled', completed_at = ?, updated_at = ? WHERE id = ?`,
      [now, now, app.id],
      conn
    );

    await execute(
      `INSERT INTO application_remarks (application_id, author_user_id, author_name, author_role, remark_type, content, created_at)
       VALUES (?, ?, ?, ?, 'cancellation', ?, ?)`,
      [app.id, req.user.id, req.user.full_name || req.user.username, req.user.role, reason, now],
      conn
    );
  });

  await logAudit({
    actorUserId: req.user.id,
    actorUsername: req.user.username,
    actorRole: req.user.role,
    action: 'APPLICATION_CANCELLED',
    targetType: 'leave_application',
    targetId: app.application_id,
    details: { reason },
    ipAddress: getRequestIp(req),
  });

  return res.json({ application: await getFullApplicationDetails(app.id) });
}

// Lets anyone with a personnel record keep their own S/O and home address current.
async function updateMyHomeDetails(req, res) {
  if (!req.user.personnel_record_id) {
    return res.status(400).json({ error: 'No personnel record is linked to your account.' });
  }
  const homeError = validateHomeDetails(req.body);
  if (homeError) {
    return res.status(400).json({ error: homeError });
  }
  await saveHomeDetails(null, req.user.id, req.body || {});
  await logAudit({
    actorUserId: req.user.id,
    actorUsername: req.user.username,
    actorRole: req.user.role,
    action: 'PROFILE_HOME_DETAILS_UPDATED',
    targetType: 'user',
    targetId: req.user.id,
    ipAddress: getRequestIp(req),
  });
  const profile = await queryOne(
    `SELECT u.id, u.username, u.role, p.personnel_id, p.full_name, p.designation, p.unit, p.contact_number, p.permanent_address,
            p.father_name, p.addr_village, p.addr_po, p.addr_tehsil, p.addr_district, p.addr_state, p.addr_pin
     FROM users u JOIN personnel p ON p.user_id = u.id WHERE u.id = ?`,
    [req.user.id]
  );
  return res.json({ profile });
}

module.exports = {
  updateMyHomeDetails,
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
