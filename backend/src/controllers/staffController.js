const { getDb } = require('../database/db');
const { nowIso } = require('../utils/dateUtils');
const { logAudit, getRequestIp } = require('../services/auditService');
const {
  getFullApplicationDetails,
  initializeAndForwardStageOne,
} = require('../services/workflowService');

function getStaffDashboard(req, res) {
  const db = getDb();
  const totalPersonnel = db
    .prepare(`SELECT COUNT(*) AS count FROM personnel p JOIN users u ON u.id = p.user_id WHERE u.is_active = 1`)
    .get().count;

  const counts = db
    .prepare(
      `SELECT
        SUM(CASE WHEN status = 'Submitted' THEN 1 ELSE 0 END) AS new_applications,
        SUM(CASE WHEN status IN ('Submitted', 'Under Verification') THEN 1 ELSE 0 END) AS awaiting_verification,
        SUM(CASE WHEN status = 'Forwarded for Approval' THEN 1 ELSE 0 END) AS awaiting_approval,
        SUM(CASE WHEN status = 'Approved' THEN 1 ELSE 0 END) AS approved_applications,
        SUM(CASE WHEN status = 'Rejected' THEN 1 ELSE 0 END) AS rejected_applications
      FROM leave_applications`
    )
    .get();

  const queue = db
    .prepare(
      `SELECT la.*, p.personnel_id AS applicant_personnel_id, p.full_name AS applicant_name,
              p.designation AS applicant_designation, p.unit AS applicant_unit,
              lc.code AS category_code, lc.name AS category_name
       FROM leave_applications la
       JOIN personnel p ON p.id = la.personnel_id
       JOIN leave_categories lc ON lc.id = la.category_id
       WHERE la.status IN ('Submitted', 'Under Verification', 'Forwarded for Approval')
       ORDER BY CASE la.status WHEN 'Submitted' THEN 1 WHEN 'Under Verification' THEN 2 ELSE 3 END, la.updated_at DESC
       LIMIT 10`
    )
    .all();

  const recentActivity = db
    .prepare(
      `SELECT ar.*, la.application_id AS application_code
       FROM application_remarks ar
       JOIN leave_applications la ON la.id = ar.application_id
       ORDER BY ar.created_at DESC, ar.id DESC
       LIMIT 10`
    )
    .all();

  return res.json({
    stats: {
      total_personnel: totalPersonnel,
      ...counts,
    },
    queue,
    recentActivity,
  });
}

function searchApplications(req, res) {
  const db = getDb();
  const { search = '', status = '', category_id = '', start_date = '', end_date = '' } = req.query;

  const conditions = [`la.status != 'Draft'`];
  const params = [];

  if (search.trim()) {
    const q = `%${search.trim()}%`;
    conditions.push(
      `(la.application_id LIKE ? OR p.personnel_id LIKE ? OR p.full_name LIKE ? OR p.unit LIKE ?)`
    );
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

  const applications = db
    .prepare(
      `SELECT la.*, p.personnel_id AS applicant_personnel_id, p.full_name AS applicant_name,
              p.designation AS applicant_designation, p.unit AS applicant_unit,
              lc.code AS category_code, lc.name AS category_name
       FROM leave_applications la
       JOIN personnel p ON p.id = la.personnel_id
       JOIN leave_categories lc ON lc.id = la.category_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY la.updated_at DESC, la.id DESC`
    )
    .all(...params);

  const assignStmt = db.prepare(
    `SELECT id, stage_order, officer_name, officer_designation, forwarded_status, decision_status
     FROM application_officer_assignments
     WHERE application_id = ?
     ORDER BY stage_order ASC`
  );

  const enriched = applications.map((app) => ({
    ...app,
    assignments: assignStmt.all(app.id),
  }));

  return res.json({ applications: enriched });
}

function getStaffOptions(req, res) {
  const db = getDb();
  const workflows = db
    .prepare(
      `SELECT aw.*, lc.name AS category_name
       FROM approval_workflows aw
       LEFT JOIN leave_categories lc ON lc.id = aw.category_id
       WHERE aw.is_active = 1
       ORDER BY aw.is_default DESC, aw.name ASC`
    )
    .all();

  const stagesStmt = db.prepare(
    `SELECT ws.*, p.full_name AS officer_name, p.designation AS officer_designation
     FROM workflow_stages ws
     JOIN users u ON u.id = ws.officer_user_id
     LEFT JOIN personnel p ON p.user_id = u.id
     WHERE ws.workflow_id = ?
     ORDER BY ws.stage_order ASC`
  );

  const officers = db
    .prepare(
      `SELECT u.id, u.username, p.personnel_id, p.full_name, p.designation, p.unit
       FROM users u
       JOIN personnel p ON p.user_id = u.id
       WHERE u.role = 'approving_officer' AND u.is_active = 1
       ORDER BY p.full_name ASC`
    )
    .all();

  const categories = db
    .prepare(`SELECT id, code, name FROM leave_categories WHERE is_active = 1 ORDER BY name ASC`)
    .all();

  return res.json({
    workflows: workflows.map((wf) => ({ ...wf, stages: stagesStmt.all(wf.id) })),
    officers,
    categories,
  });
}

function startVerification(req, res) {
  const db = getDb();
  const app = db.prepare(`SELECT * FROM leave_applications WHERE id = ?`).get(Number(req.params.id));
  if (!app) {
    return res.status(404).json({ error: 'Leave application not found.' });
  }
  if (!['Submitted', 'Under Verification'].includes(app.status)) {
    return res.status(400).json({ error: `Cannot mark application in "${app.status}" status as Under Verification.` });
  }

  const remarks = req.body?.remarks ? String(req.body.remarks).trim() : null;
  const now = nowIso();

  db.transaction(() => {
    db.prepare(
      `UPDATE leave_applications
       SET status = 'Under Verification',
           verified_by = ?,
           verification_remarks = COALESCE(?, verification_remarks),
           updated_at = ?
       WHERE id = ?`
    ).run(req.user.id, remarks, now, app.id);

    if (remarks) {
      db.prepare(
        `INSERT INTO application_remarks (application_id, author_user_id, author_name, author_role, remark_type, content, created_at)
         VALUES (?, ?, ?, ?, 'verification', ?, ?)`
      ).run(app.id, req.user.id, req.user.full_name || req.user.username, req.user.role, remarks, now);
    }
  })();

  logAudit({
    actorUserId: req.user.id,
    actorUsername: req.user.username,
    actorRole: req.user.role,
    action: 'APPLICATION_VERIFICATION_STARTED',
    targetType: 'leave_application',
    targetId: app.application_id,
    details: { remarks },
    ipAddress: getRequestIp(req),
  });

  return res.json({ application: getFullApplicationDetails(db, app.id) });
}

function verifyAndForwardApplication(req, res) {
  try {
    const db = getDb();
    const app = db.prepare(`SELECT * FROM leave_applications WHERE id = ?`).get(Number(req.params.id));
    if (!app) {
      return res.status(404).json({ error: 'Leave application not found.' });
    }
    if (!['Submitted', 'Under Verification'].includes(app.status)) {
      return res.status(400).json({
        error: `Only Submitted or Under Verification applications can be forwarded (current status: "${app.status}").`,
      });
    }

    const { workflow_id, custom_stages, verification_remarks } = req.body || {};

    const firstStage = db.transaction(() =>
      initializeAndForwardStageOne(db, {
        applicationRow: app,
        workflowId: workflow_id ? Number(workflow_id) : null,
        customStages: custom_stages,
        staffUser: req.user,
        verificationRemarks: verification_remarks,
      })
    )();

    logAudit({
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

    return res.json({ application: getFullApplicationDetails(db, app.id) });
  } catch (err) {
    const status = err.statusCode || 500;
    return res.status(status).json({ error: err.message || 'Failed to forward application.' });
  }
}

function getPersonnelLeaveHistory(req, res) {
  const db = getDb();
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
  const personnel = db
    .prepare(
      `SELECT p.*, u.username, u.role, u.is_active
       FROM personnel p
       JOIN users u ON u.id = p.user_id
       ${whereClause}
       ORDER BY p.full_name ASC`
    )
    .all(...params);

  const year = new Date().getUTCFullYear();
  const balStmt = db.prepare(
    `SELECT lb.*, lc.code AS category_code, lc.name AS category_name, (lb.entitled_days - lb.used_days) AS remaining_days
     FROM leave_balances lb
     JOIN leave_categories lc ON lc.id = lb.category_id
     WHERE lb.personnel_id = ? AND lb.year = ?`
  );
  const appsStmt = db.prepare(
    `SELECT la.*, lc.code AS category_code, lc.name AS category_name
     FROM leave_applications la
     JOIN leave_categories lc ON lc.id = la.category_id
     WHERE la.personnel_id = ?
     ORDER BY la.created_at DESC`
  );

  const records = personnel.map((p) => ({
    ...p,
    balances: balStmt.all(p.id, year),
    applications: appsStmt.all(p.id),
  }));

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
