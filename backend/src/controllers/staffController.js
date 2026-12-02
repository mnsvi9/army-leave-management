const { queryOne, queryAll, execute, withTransaction } = require('../database/db');
const { nowIso } = require('../utils/dateUtils');
const { logAudit, getRequestIp } = require('../services/auditService');
const {
  getFullApplicationDetails,
  initializeAndForwardStageOne,
} = require('../services/workflowService');

async function getStaffDashboard(req, res) {
  const totalRow = await queryOne(
    `SELECT COUNT(*) AS count FROM personnel p JOIN users u ON u.id = p.user_id WHERE u.is_active = 1`
  );

  const counts = await queryOne(
    `SELECT
      CAST(COALESCE(SUM(CASE WHEN status = 'Submitted' THEN 1 ELSE 0 END), 0) AS UNSIGNED) AS new_applications,
      CAST(COALESCE(SUM(CASE WHEN status IN ('Submitted', 'Under Verification') THEN 1 ELSE 0 END), 0) AS UNSIGNED) AS awaiting_verification,
      CAST(COALESCE(SUM(CASE WHEN status = 'Forwarded for Approval' THEN 1 ELSE 0 END), 0) AS UNSIGNED) AS awaiting_approval,
      CAST(COALESCE(SUM(CASE WHEN status = 'Approved' THEN 1 ELSE 0 END), 0) AS UNSIGNED) AS approved_applications,
      CAST(COALESCE(SUM(CASE WHEN status = 'Rejected' THEN 1 ELSE 0 END), 0) AS UNSIGNED) AS rejected_applications
    FROM leave_applications`
  );

  const queue = await queryAll(
    `SELECT la.*, p.personnel_id AS applicant_personnel_id, p.full_name AS applicant_name,
            p.designation AS applicant_designation, p.unit AS applicant_unit,
            lc.code AS category_code, lc.name AS category_name
     FROM leave_applications la
     JOIN personnel p ON p.id = la.personnel_id
     JOIN leave_categories lc ON lc.id = la.category_id
     WHERE la.status IN ('Submitted', 'Under Verification', 'Forwarded for Approval')
     ORDER BY CASE la.status WHEN 'Submitted' THEN 1 WHEN 'Under Verification' THEN 2 ELSE 3 END, la.updated_at DESC
     LIMIT 10`
  );

  const recentActivity = await queryAll(
    `SELECT ar.*, la.application_id AS application_code
     FROM application_remarks ar
     JOIN leave_applications la ON la.id = ar.application_id
     ORDER BY ar.created_at DESC, ar.id DESC
     LIMIT 10`
  );

  return res.json({
    stats: {
      total_personnel: Number(totalRow?.count || 0),
      ...(counts || {}),
    },
    queue,
    recentActivity,
  });
}

async function searchApplications(req, res) {
  const { search = '', status = '', category_id = '', start_date = '', end_date = '' } = req.query;

  const conditions = [`la.status != 'Draft'`];
  const params = [];

  if (search.trim()) {
    const q = `%${search.trim()}%`;
    conditions.push(`(la.application_id LIKE ? OR p.personnel_id LIKE ? OR p.full_name LIKE ? OR p.unit LIKE ?)`);
    params.push(q, q, q, q);
  }
  if (status) {
    conditions.push(`la.status = ?`);
    params.push(status);
  }
  if (category_id) {
    conditions.push(`la.category_id = ?`);
    params.push(Number(category_id));
  }
  if (start_date) {
    conditions.push(`la.start_date >= ?`);
    params.push(start_date);
  }
  if (end_date) {
    conditions.push(`la.end_date <= ?`);
    params.push(end_date);
  }

  const applications = await queryAll(
    `SELECT la.*, p.personnel_id AS applicant_personnel_id, p.full_name AS applicant_name,
            p.designation AS applicant_designation, p.unit AS applicant_unit,
            lc.code AS category_code, lc.name AS category_name
     FROM leave_applications la
     JOIN personnel p ON p.id = la.personnel_id
     JOIN leave_categories lc ON lc.id = la.category_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY la.updated_at DESC, la.id DESC`,
    params
  );

  const enriched = [];
  for (const app of applications) {
    const assignments = await queryAll(
      `SELECT id, stage_order, officer_name, officer_designation, forwarded_status, decision_status
       FROM application_officer_assignments
       WHERE application_id = ?
       ORDER BY stage_order ASC`,
      [app.id]
    );
    enriched.push({ ...app, assignments });
  }

  return res.json({ applications: enriched });
}

async function getStaffOptions(req, res) {
  const workflows = await queryAll(
    `SELECT aw.*, lc.name AS category_name
     FROM approval_workflows aw
     LEFT JOIN leave_categories lc ON lc.id = aw.category_id
     WHERE aw.is_active = 1
     ORDER BY aw.is_default DESC, aw.name ASC`
  );

  const enrichedWorkflows = [];
  for (const wf of workflows) {
    const stages = await queryAll(
      `SELECT ws.*, p.full_name AS officer_name, p.designation AS officer_designation
       FROM workflow_stages ws
       JOIN users u ON u.id = ws.officer_user_id
       LEFT JOIN personnel p ON p.user_id = u.id
       WHERE ws.workflow_id = ?
       ORDER BY ws.stage_order ASC`,
      [wf.id]
    );
    enrichedWorkflows.push({ ...wf, stages });
  }

  const officers = await queryAll(
    `SELECT u.id, u.username, p.personnel_id, p.full_name, p.designation, p.unit
     FROM users u
     JOIN personnel p ON p.user_id = u.id
     WHERE u.role = 'approving_officer' AND u.is_active = 1
     ORDER BY p.full_name ASC`
  );

  const categories = await queryAll(
    `SELECT id, code, name FROM leave_categories WHERE is_active = 1 ORDER BY name ASC`
  );

  return res.json({
    workflows: enrichedWorkflows,
    officers,
    categories,
  });
}

async function startVerification(req, res) {
  const app = await queryOne(`SELECT * FROM leave_applications WHERE id = ?`, [Number(req.params.id)]);
  if (!app) {
    return res.status(404).json({ error: 'Leave application not found.' });
  }
  if (!['Submitted', 'Under Verification'].includes(app.status)) {
    return res.status(400).json({ error: `Cannot mark application in "${app.status}" status as Under Verification.` });
  }

  const remarks = req.body?.remarks ? String(req.body.remarks).trim() : null;
  const now = nowIso();

  await withTransaction(async (conn) => {
    await execute(
      `UPDATE leave_applications
       SET status = 'Under Verification',
           verified_by = ?,
           verification_remarks = COALESCE(?, verification_remarks),
           updated_at = ?
       WHERE id = ?`,
      [req.user.id, remarks, now, app.id],
      conn
    );

    if (remarks) {
      await execute(
        `INSERT INTO application_remarks (application_id, author_user_id, author_name, author_role, remark_type, content, created_at)
         VALUES (?, ?, ?, ?, 'verification', ?, ?)`,
        [app.id, req.user.id, req.user.full_name || req.user.username, req.user.role, remarks, now],
        conn
      );
    }
  });

  await logAudit({
    actorUserId: req.user.id,
    actorUsername: req.user.username,
    actorRole: req.user.role,
    action: 'APPLICATION_VERIFICATION_STARTED',
    targetType: 'leave_application',
    targetId: app.application_id,
    details: { remarks },
    ipAddress: getRequestIp(req),
  });

  return res.json({ application: await getFullApplicationDetails(app.id) });
}

async function verifyAndForwardApplication(req, res) {
  try {
    const app = await queryOne(`SELECT * FROM leave_applications WHERE id = ?`, [Number(req.params.id)]);
    if (!app) {
      return res.status(404).json({ error: 'Leave application not found.' });
    }
    if (!['Submitted', 'Under Verification'].includes(app.status)) {
      return res.status(400).json({
        error: `Only Submitted or Under Verification applications can be forwarded (current status: "${app.status}").`,
      });
    }

    const { workflow_id, custom_stages, verification_remarks } = req.body || {};

    const firstStage = await withTransaction((conn) =>
      initializeAndForwardStageOne(conn, {
        applicationRow: app,
        workflowId: workflow_id ? Number(workflow_id) : null,
        customStages: custom_stages,
        staffUser: req.user,
        verificationRemarks: verification_remarks,
      })
    );

    await logAudit({
      actorUserId: req.user.id,
      actorUsername: req.user.username,
      actorRole: req.user.role,
      action: 'APPLICATION_VERIFIED_AND_FORWARDED',
      targetType: 'leave_application',
      targetId: app.application_id,
      details: {
        stage1_officer: firstStage.officer_name,
        workflow_id: workflow_id || app.workflow_id || 'custom',
      },
      ipAddress: getRequestIp(req),
    });

    return res.json({ application: await getFullApplicationDetails(app.id) });
  } catch (err) {
    const status = err.statusCode || 500;
    return res.status(status).json({ error: err.message || 'Failed to forward application.' });
  }
}

async function getPersonnelLeaveHistory(req, res) {
  const { search = '', personnel_id = '' } = req.query;

  const personnelConditions = [];
  const params = [];
  if (search.trim()) {
    const q = `%${search.trim()}%`;
    personnelConditions.push(`(p.personnel_id LIKE ? OR p.full_name LIKE ? OR p.unit LIKE ?)`);
    params.push(q, q, q);
  }
  if (personnel_id) {
    personnelConditions.push(`p.id = ?`);
    params.push(Number(personnel_id));
  }

  const whereClause = personnelConditions.length > 0 ? `WHERE ${personnelConditions.join(' AND ')}` : '';
  const personnel = await queryAll(
    `SELECT p.*, u.username, u.role, u.is_active
     FROM personnel p
     JOIN users u ON u.id = p.user_id
     ${whereClause}
     ORDER BY p.full_name ASC`,
    params
  );

  const year = new Date().getUTCFullYear();
  const records = [];
  for (const p of personnel) {
    const balances = await queryAll(
      `SELECT lb.*, lc.code AS category_code, lc.name AS category_name, (lb.entitled_days - lb.used_days) AS remaining_days
       FROM leave_balances lb
       JOIN leave_categories lc ON lc.id = lb.category_id
       WHERE lb.personnel_id = ? AND lb.year = ?`,
      [p.id, year]
    );
    const applications = await queryAll(
      `SELECT la.*, lc.code AS category_code, lc.name AS category_name
       FROM leave_applications la
       JOIN leave_categories lc ON lc.id = la.category_id
       WHERE la.personnel_id = ?
       ORDER BY la.created_at DESC`,
      [p.id]
    );
    records.push({ ...p, balances, applications });
  }

  return res.json({ records });
}

module.exports = {
  getStaffDashboard,
  searchApplications,
  getStaffOptions,
  startVerification,
  verifyAndForwardApplication,
  getPersonnelLeaveHistory,
};
