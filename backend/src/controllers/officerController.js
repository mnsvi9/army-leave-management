const { getDb } = require('../database/db');
const { logAudit, getRequestIp } = require('../services/auditService');
const {
  getFullApplicationDetails,
  processOfficerDecision,
} = require('../services/workflowService');

function getOfficerDashboard(req, res) {
  const db = getDb();
  const officerId = req.user.id;

  const awaitingReview = db
    .prepare(
      `SELECT COUNT(*) AS count
       FROM application_officer_assignments aoa
       JOIN leave_applications la ON la.id = aoa.application_id
       WHERE aoa.officer_user_id = ?
         AND aoa.forwarded_status = 'Forwarded'
         AND aoa.decision_status = 'Pending Review'
         AND la.status = 'Forwarded for Approval'`
    )
    .get(officerId).count;

  const decisionCounts = db
    .prepare(
      `SELECT
        SUM(CASE WHEN decision = 'Approved' THEN 1 ELSE 0 END) AS approved_count,
        SUM(CASE WHEN decision = 'Rejected' THEN 1 ELSE 0 END) AS rejected_count,
        SUM(CASE WHEN decision = 'Correction Required' THEN 1 ELSE 0 END) AS correction_count,
        COUNT(*) AS total_decisions
      FROM officer_decisions
      WHERE officer_user_id = ?`
    )
    .get(officerId);

  const pendingQueue = db
    .prepare(
      `SELECT la.*, p.personnel_id AS applicant_personnel_id, p.full_name AS applicant_name,
              p.designation AS applicant_designation, p.unit AS applicant_unit,
              lc.code AS category_code, lc.name AS category_name,
              aoa.stage_order, aoa.stage_label, aoa.forwarded_at, aoa.decision_status
       FROM application_officer_assignments aoa
       JOIN leave_applications la ON la.id = aoa.application_id
       JOIN personnel p ON p.id = la.personnel_id
       JOIN leave_categories lc ON lc.id = la.category_id
       WHERE aoa.officer_user_id = ?
         AND aoa.forwarded_status = 'Forwarded'
         AND aoa.decision_status = 'Pending Review'
         AND la.status = 'Forwarded for Approval'
       ORDER BY aoa.forwarded_at ASC`
    )
    .all(officerId);

  const recentDecisions = db
    .prepare(
      `SELECT od.*, la.application_id AS application_code, p.full_name AS applicant_name,
              p.personnel_id AS applicant_personnel_id, lc.name AS category_name
       FROM officer_decisions od
       JOIN leave_applications la ON la.id = od.application_id
       JOIN personnel p ON p.id = la.personnel_id
       JOIN leave_categories lc ON lc.id = la.category_id
       WHERE od.officer_user_id = ?
       ORDER BY od.decided_at DESC, od.id DESC
       LIMIT 8`
    )
    .all(officerId);

  return res.json({
    stats: {
      awaiting_review: awaitingReview,
      pending_decisions: awaitingReview,
      approved_applications: decisionCounts.approved_count || 0,
      rejected_applications: decisionCounts.rejected_count || 0,
      correction_requests: decisionCounts.correction_count || 0,
      total_decisions: decisionCounts.total_decisions || 0,
    },
    pendingQueue,
    recentDecisions,
  });
}

function listAssignedApplications(req, res) {
  const db = getDb();
  const officerId = req.user.id;
  const { filter = 'pending', search = '' } = req.query;

  const conditions = [`aoa.officer_user_id = ?`];
  const params = [officerId];

  if (filter === 'pending') {
    conditions.push(
      `aoa.forwarded_status = 'Forwarded' AND aoa.decision_status = 'Pending Review' AND la.status = 'Forwarded for Approval'`
    );
  } else if (filter === 'decided') {
    conditions.push(`aoa.decision_status IN ('Approved', 'Rejected', 'Correction Required')`);
  } else {
    // Only show applications actually forwarded to this officer (or already acted on)
    conditions.push(`aoa.forwarded_status = 'Forwarded'`);
  }

  if (search.trim()) {
    const q = `%${search.trim()}%`;
    conditions.push(`(la.application_id LIKE ? OR p.personnel_id LIKE ? OR p.full_name LIKE ?)`);
    params.push(q, q, q);
  }

  const applications = db
    .prepare(
      `SELECT la.*, p.personnel_id AS applicant_personnel_id, p.full_name AS applicant_name,
              p.designation AS applicant_designation, p.unit AS applicant_unit,
              lc.code AS category_code, lc.name AS category_name,
              aoa.stage_order, aoa.stage_label, aoa.forwarded_status, aoa.forwarded_at,
              aoa.decision_status AS my_decision_status, aoa.decision_at AS my_decision_at,
              aoa.rejection_reason AS my_rejection_reason, aoa.officer_remarks AS my_remarks
       FROM application_officer_assignments aoa
       JOIN leave_applications la ON la.id = aoa.application_id
       JOIN personnel p ON p.id = la.personnel_id
       JOIN leave_categories lc ON lc.id = la.category_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY CASE WHEN aoa.decision_status = 'Pending Review' THEN 0 ELSE 1 END, aoa.forwarded_at DESC`
    )
    .all(...params);

  return res.json({ applications });
}

function decideApplication(req, res) {
  try {
    const db = getDb();
    const appId = Number(req.params.id);
    const { decision, rejection_reason, remarks } = req.body || {};

    if (!decision) {
      return res.status(400).json({ error: 'Decision action is required.' });
    }

    const result = db.transaction(() =>
      processOfficerDecision(db, {
        applicationId: appId,
        officerUser: req.user,
        decision,
        rejectionReason: rejection_reason,
        remarks,
      })
    )();

    const updatedApp = getFullApplicationDetails(db, appId);

    const actionMap = {
      approve: 'OFFICER_APPROVED',
      reject: 'OFFICER_REJECTED',
      request_correction: 'OFFICER_REQUESTED_CORRECTION',
    };

    logAudit({
      actorUserId: req.user.id,
      actorUsername: req.user.username,
      actorRole: req.user.role,
      action: actionMap[decision] || 'OFFICER_DECISION',
      targetType: 'leave_application',
      targetId: updatedApp.application_id,
      details: {
        outcome: result.outcome,
        finalStatus: updatedApp.status,
        forwardedTo: result.forwardedTo || null,
      },
      ipAddress: getRequestIp(req),
    });

    return res.json({ application: updatedApp, result });
  } catch (err) {
    const status = err.statusCode || 500;
    return res.status(status).json({ error: err.message || 'Failed to record decision.' });
  }
}

function getMyDecisionHistory(req, res) {
  const db = getDb();
  const decisions = db
    .prepare(
      `SELECT od.*, la.application_id AS application_code, la.start_date, la.end_date, la.total_days,
              la.status AS current_application_status,
              p.personnel_id AS applicant_personnel_id, p.full_name AS applicant_name,
              p.designation AS applicant_designation, p.unit AS applicant_unit,
              lc.code AS category_code, lc.name AS category_name
       FROM officer_decisions od
       JOIN leave_applications la ON la.id = od.application_id
       JOIN personnel p ON p.id = la.personnel_id
       JOIN leave_categories lc ON lc.id = la.category_id
       WHERE od.officer_user_id = ?
       ORDER BY od.decided_at DESC, od.id DESC`
    )
    .all(req.user.id);

  return res.json({ decisions });
}

function getApplicantProfile(req, res) {
  const db = getDb();
  const personnelId = Number(req.params.personnelId);

  const personnel = db
    .prepare(
      `SELECT p.*, u.username, u.role, u.is_active, u.created_at AS account_created_at
       FROM personnel p
       JOIN users u ON u.id = p.user_id
       WHERE p.id = ?`
    )
    .get(personnelId);

  if (!personnel) {
    return res.status(404).json({ error: 'Personnel profile not found.' });
  }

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

  const leaveHistory = db
    .prepare(
      `SELECT la.id, la.application_id, la.start_date, la.end_date, la.total_days,
              la.status, la.reason, la.contact_during_leave, la.created_at, la.submitted_at,
              lc.code AS category_code, lc.name AS category_name
       FROM leave_applications la
       JOIN leave_categories lc ON lc.id = la.category_id
       WHERE la.personnel_id = ?
       ORDER BY la.created_at DESC, la.id DESC`
    )
    .all(personnelId);

  return res.json({
    personnel,
    balances,
    leaveHistory,
  });
}

module.exports = {
  getOfficerDashboard,
  listAssignedApplications,
  decideApplication,
  getMyDecisionHistory,
  getApplicantProfile,
};
