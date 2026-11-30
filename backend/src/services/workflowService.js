const { getDb } = require('../database/db');
const { nowIso } = require('../utils/dateUtils');

function generateApplicationCode(db) {
  const year = new Date().getUTCFullYear();
  const prefix = `LVE-${year}-`;
  const row = db
    .prepare(
      `SELECT application_id FROM leave_applications
       WHERE application_id LIKE ?
       ORDER BY id DESC LIMIT 1`
    )
    .get(`${prefix}%`);

  let nextNum = 1;
  if (row && row.application_id) {
    const parts = row.application_id.split('-');
    const parsed = Number(parts[2]);
    if (!Number.isNaN(parsed) && parsed >= 1) {
      nextNum = parsed + 1;
    }
  }
  return `${prefix}${String(nextNum).padStart(4, '0')}`;
}

function getFullApplicationDetails(db, appIdOrCode) {
  const isNumericId = /^\d+$/.test(String(appIdOrCode));
  const app = db
    .prepare(
      `SELECT
        la.*,
        p.personnel_id AS applicant_personnel_id,
        p.full_name AS applicant_name,
        p.designation AS applicant_designation,
        p.unit AS applicant_unit,
        p.contact_number AS applicant_contact,
        p.permanent_address AS applicant_permanent_address,
        p.user_id AS applicant_user_id,
        lc.code AS category_code,
        lc.name AS category_name,
        lc.requires_document_note,
        aw.name AS workflow_name,
        aw.completion_rule,
        aw.terminate_on_rejection,
        vp.full_name AS verified_by_name
      FROM leave_applications la
      JOIN personnel p ON p.id = la.personnel_id
      JOIN leave_categories lc ON lc.id = la.category_id
      LEFT JOIN approval_workflows aw ON aw.id = la.workflow_id
      LEFT JOIN personnel vp ON vp.user_id = la.verified_by
      WHERE ${isNumericId ? 'la.id = ?' : 'la.application_id = ?'}`
    )
    .get(isNumericId ? Number(appIdOrCode) : appIdOrCode);

  if (!app) {
    return null;
  }

  const assignments = db
    .prepare(
      `SELECT
        aoa.*,
        u.username AS officer_username,
        p.unit AS officer_unit,
        fb.full_name AS forwarded_by_name
      FROM application_officer_assignments aoa
      JOIN users u ON u.id = aoa.officer_user_id
      LEFT JOIN personnel p ON p.user_id = aoa.officer_user_id
      LEFT JOIN personnel fb ON fb.user_id = aoa.forwarded_by
      WHERE aoa.application_id = ?
      ORDER BY aoa.stage_order ASC`
    )
    .all(app.id);

  const decisions = db
    .prepare(
      `SELECT od.*, u.username AS officer_username
       FROM officer_decisions od
       JOIN users u ON u.id = od.officer_user_id
       WHERE od.application_id = ?
       ORDER BY od.decided_at DESC, od.id DESC`
    )
    .all(app.id);

  const remarks = db
    .prepare(
      `SELECT * FROM application_remarks
       WHERE application_id = ?
       ORDER BY created_at ASC, id ASC`
    )
    .all(app.id);

  const appYear = Number(app.start_date.slice(0, 4)) || new Date().getUTCFullYear();
  const balance = db
    .prepare(
      `SELECT entitled_days, used_days, (entitled_days - used_days) AS remaining_days
       FROM leave_balances
       WHERE personnel_id = ? AND category_id = ? AND year = ?`
    )
    .get(app.personnel_id, app.category_id, appYear);

  return {
    ...app,
    balance: balance || null,
    assignments,
    decisions,
    remarks,
  };
}

function selectWorkflowForCategory(db, categoryId) {
  const categorySpecific = db
    .prepare(
      `SELECT * FROM approval_workflows
       WHERE category_id = ? AND is_active = 1
       ORDER BY is_default DESC, id ASC LIMIT 1`
    )
    .get(categoryId);
  if (categorySpecific) {
    return categorySpecific;
  }

  return db
    .prepare(
      `SELECT * FROM approval_workflows
       WHERE is_active = 1
       ORDER BY is_default DESC, id ASC LIMIT 1`
    )
    .get();
}

function initializeAndForwardStageOne(db, { applicationRow, workflowId, customStages, staffUser, verificationRemarks }) {
  const now = nowIso();
  let resolvedWorkflowId = workflowId || applicationRow.workflow_id;
  let stages = [];

  if (Array.isArray(customStages) && customStages.length > 0) {
    // Validate each custom stage officer
    stages = customStages.map((s, idx) => {
      const officer = db
        .prepare(
          `SELECT u.id, u.role, u.is_active, p.full_name, p.designation
           FROM users u
           JOIN personnel p ON p.user_id = u.id
           WHERE u.id = ?`
        )
        .get(Number(s.officer_user_id));

      if (!officer || officer.role !== 'approving_officer' || officer.is_active !== 1) {
        const err = new Error(`Invalid or inactive approving officer selected for stage ${idx + 1}.`);
        err.statusCode = 400;
        throw err;
      }

      return {
        stage_order: idx + 1,
        stage_label: s.stage_label || `Stage ${idx + 1}: ${officer.designation}`,
        officer_user_id: officer.id,
        officer_name: officer.full_name,
        officer_designation: officer.designation,
        is_required: s.is_required === false || s.is_required === 0 ? 0 : 1,
      };
    });
  } else {
    if (!resolvedWorkflowId) {
      const defaultWf = selectWorkflowForCategory(db, applicationRow.category_id);
      if (!defaultWf) {
        const err = new Error('No active approval workflow configured. Contact Administrator.');
        err.statusCode = 400;
        throw err;
      }
      resolvedWorkflowId = defaultWf.id;
    }

    const wfStages = db
      .prepare(
        `SELECT ws.*, p.full_name AS officer_name, p.designation AS officer_designation, u.is_active, u.role
         FROM workflow_stages ws
         JOIN users u ON u.id = ws.officer_user_id
         JOIN personnel p ON p.user_id = u.id
         WHERE ws.workflow_id = ?
         ORDER BY ws.stage_order ASC`
      )
      .all(resolvedWorkflowId);

    if (wfStages.length === 0) {
      const err = new Error('Selected approval workflow has no configured officer stages.');
      err.statusCode = 400;
      throw err;
    }

    for (const st of wfStages) {
      if (st.role !== 'approving_officer' || st.is_active !== 1) {
        const err = new Error(`Workflow officer "${st.officer_name}" is inactive or no longer an approving officer.`);
        err.statusCode = 400;
        throw err;
      }
    }

    stages = wfStages.map((st, idx) => ({
      stage_order: idx + 1,
      stage_label: st.stage_label,
      officer_user_id: st.officer_user_id,
      officer_name: st.officer_name,
      officer_designation: st.officer_designation,
      is_required: st.is_required,
    }));
  }

  // Clear previous assignments if re-forwarding after correction
  db.prepare(`DELETE FROM application_officer_assignments WHERE application_id = ?`).run(applicationRow.id);

  const insertAssignment = db.prepare(
    `INSERT INTO application_officer_assignments (
      application_id, stage_order, stage_label, officer_user_id, officer_name, officer_designation,
      is_required, forwarded_status, forwarded_at, forwarded_by, decision_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  // Only Stage 1 is Forwarded / Pending Review; Stage 2..N remain Not Forwarded
  for (const st of stages) {
    const isFirst = st.stage_order === 1;
    insertAssignment.run(
      applicationRow.id,
      st.stage_order,
      st.stage_label,
      st.officer_user_id,
      st.officer_name,
      st.officer_designation,
      st.is_required,
      isFirst ? 'Forwarded' : 'Not Forwarded',
      isFirst ? now : null,
      isFirst ? staffUser.id : null,
      isFirst ? 'Pending Review' : 'Not Forwarded'
    );
  }

  db.prepare(
    `UPDATE leave_applications
     SET workflow_id = ?,
         status = 'Forwarded for Approval',
         verified_by = ?,
         verified_at = COALESCE(verified_at, ?),
         verification_remarks = COALESCE(?, verification_remarks),
         updated_at = ?
     WHERE id = ?`
  ).run(
    resolvedWorkflowId || null,
    staffUser.id,
    now,
    verificationRemarks || null,
    now,
    applicationRow.id
  );

  if (verificationRemarks && verificationRemarks.trim()) {
    db.prepare(
      `INSERT INTO application_remarks (application_id, author_user_id, author_name, author_role, remark_type, content, created_at)
       VALUES (?, ?, ?, ?, 'verification', ?, ?)`
    ).run(applicationRow.id, staffUser.id, staffUser.full_name || staffUser.username, staffUser.role, verificationRemarks.trim(), now);
  }

  db.prepare(
    `INSERT INTO application_remarks (application_id, author_user_id, author_name, author_role, remark_type, content, created_at)
     VALUES (?, ?, ?, ?, 'forwarding', ?, ?)`
  ).run(
    applicationRow.id,
    staffUser.id,
    staffUser.full_name || staffUser.username,
    staffUser.role,
    `Forwarded to ${stages[0].officer_name} (${stages[0].officer_designation}) for Stage 1 review.`,
    now
  );

  return stages[0];
}

function processOfficerDecision(db, { applicationId, officerUser, decision, rejectionReason, remarks }) {
  const now = nowIso();
  const app = db
    .prepare(
      `SELECT la.*, aw.completion_rule, aw.terminate_on_rejection
       FROM leave_applications la
       LEFT JOIN approval_workflows aw ON aw.id = la.workflow_id
       WHERE la.id = ?`
    )
    .get(applicationId);

  if (!app) {
    const err = new Error('Leave application not found.');
    err.statusCode = 404;
    throw err;
  }

  if (app.status !== 'Forwarded for Approval') {
    const err = new Error(`Application is currently "${app.status}" and cannot be acted upon.`);
    err.statusCode = 400;
    throw err;
  }

  const assignment = db
    .prepare(
      `SELECT * FROM application_officer_assignments
       WHERE application_id = ? AND officer_user_id = ? AND forwarded_status = 'Forwarded' AND decision_status = 'Pending Review'
       ORDER BY stage_order ASC LIMIT 1`
    )
    .get(app.id, officerUser.id);

  if (!assignment) {
    const err = new Error('You do not have a pending review assignment for this application.');
    err.statusCode = 403;
    throw err;
  }

  if (decision === 'reject') {
    if (!rejectionReason || !rejectionReason.trim()) {
      const err = new Error('A rejection reason is mandatory when declining a leave application.');
      err.statusCode = 400;
      throw err;
    }

    const cleanReason = rejectionReason.trim();
    const cleanRemarks = remarks ? remarks.trim() : null;

    db.prepare(
      `UPDATE application_officer_assignments
       SET decision_status = 'Rejected',
           decision_at = ?,
           rejection_reason = ?,
           officer_remarks = ?
       WHERE id = ?`
    ).run(now, cleanReason, cleanRemarks, assignment.id);

    db.prepare(
      `INSERT INTO officer_decisions (
        assignment_id, application_id, officer_user_id, officer_name, officer_designation,
        decision, rejection_reason, remarks, decided_at
      ) VALUES (?, ?, ?, ?, ?, 'Rejected', ?, ?, ?)`
    ).run(
      assignment.id,
      app.id,
      officerUser.id,
      assignment.officer_name,
      assignment.officer_designation,
      cleanReason,
      cleanRemarks,
      now
    );

    db.prepare(
      `INSERT INTO application_remarks (application_id, author_user_id, author_name, author_role, remark_type, content, created_at)
       VALUES (?, ?, ?, ?, 'rejection', ?, ?)`
    ).run(app.id, officerUser.id, assignment.officer_name, officerUser.role, cleanReason, now);

    const terminateOnRejection = app.terminate_on_rejection === null || app.terminate_on_rejection === undefined
      ? 1
      : app.terminate_on_rejection;

    const nextStage = db
      .prepare(
        `SELECT * FROM application_officer_assignments
         WHERE application_id = ? AND stage_order > ? AND forwarded_status = 'Not Forwarded'
         ORDER BY stage_order ASC LIMIT 1`
      )
      .get(app.id, assignment.stage_order);

    if (terminateOnRejection === 1 || !nextStage) {
      db.prepare(
        `UPDATE leave_applications
         SET status = 'Rejected', completed_at = ?, updated_at = ?
         WHERE id = ?`
      ).run(now, now, app.id);
    } else {
      // Optional non-terminating rejection rule: advance to next stage
      db.prepare(
        `UPDATE application_officer_assignments
         SET forwarded_status = 'Forwarded', forwarded_at = ?, forwarded_by = ?, decision_status = 'Pending Review'
         WHERE id = ?`
      ).run(now, officerUser.id, nextStage.id);
      db.prepare(`UPDATE leave_applications SET updated_at = ? WHERE id = ?`).run(now, app.id);
    }

    return { outcome: 'Rejected', assignmentId: assignment.id };
  }

  if (decision === 'request_correction') {
    if (!remarks || !remarks.trim()) {
      const err = new Error('Remarks are required when requesting corrections.');
      err.statusCode = 400;
      throw err;
    }

    const cleanRemarks = remarks.trim();

    db.prepare(
      `UPDATE application_officer_assignments
       SET decision_status = 'Correction Required',
           decision_at = ?,
           officer_remarks = ?
       WHERE id = ?`
    ).run(now, cleanRemarks, assignment.id);

    db.prepare(
      `INSERT INTO officer_decisions (
        assignment_id, application_id, officer_user_id, officer_name, officer_designation,
        decision, rejection_reason, remarks, decided_at
      ) VALUES (?, ?, ?, ?, ?, 'Correction Required', NULL, ?, ?)`
    ).run(
      assignment.id,
      app.id,
      officerUser.id,
      assignment.officer_name,
      assignment.officer_designation,
      cleanRemarks,
      now
    );

    db.prepare(
      `INSERT INTO application_remarks (application_id, author_user_id, author_name, author_role, remark_type, content, created_at)
       VALUES (?, ?, ?, ?, 'correction_request', ?, ?)`
    ).run(app.id, officerUser.id, assignment.officer_name, officerUser.role, cleanRemarks, now);

    db.prepare(
      `UPDATE leave_applications
       SET status = 'Correction Required', updated_at = ?
       WHERE id = ?`
    ).run(now, app.id);

    return { outcome: 'Correction Required', assignmentId: assignment.id };
  }

  if (decision === 'approve') {
    const cleanRemarks = remarks ? remarks.trim() : null;

    db.prepare(
      `UPDATE application_officer_assignments
       SET decision_status = 'Approved',
           decision_at = ?,
           officer_remarks = ?
       WHERE id = ?`
    ).run(now, cleanRemarks, assignment.id);

    db.prepare(
      `INSERT INTO officer_decisions (
        assignment_id, application_id, officer_user_id, officer_name, officer_designation,
        decision, rejection_reason, remarks, decided_at
      ) VALUES (?, ?, ?, ?, ?, 'Approved', NULL, ?, ?)`
    ).run(
      assignment.id,
      app.id,
      officerUser.id,
      assignment.officer_name,
      assignment.officer_designation,
      cleanRemarks,
      now
    );

    if (cleanRemarks) {
      db.prepare(
        `INSERT INTO application_remarks (application_id, author_user_id, author_name, author_role, remark_type, content, created_at)
         VALUES (?, ?, ?, ?, 'approval', ?, ?)`
      ).run(app.id, officerUser.id, assignment.officer_name, officerUser.role, cleanRemarks, now);
    }

    // Check remaining stages
    const nextStage = db
      .prepare(
        `SELECT * FROM application_officer_assignments
         WHERE application_id = ? AND stage_order > ? AND forwarded_status = 'Not Forwarded'
         ORDER BY stage_order ASC LIMIT 1`
      )
      .get(app.id, assignment.stage_order);

    const completionRule = app.completion_rule || 'sequential_required';
    const remainingRequired = db
      .prepare(
        `SELECT COUNT(*) AS count FROM application_officer_assignments
         WHERE application_id = ? AND is_required = 1 AND decision_status != 'Approved'`
      )
      .get(app.id);

    const shouldAdvanceToNext =
      nextStage &&
      (completionRule === 'all_stages' || nextStage.is_required === 1 || remainingRequired.count > 0);

    if (shouldAdvanceToNext) {
      db.prepare(
        `UPDATE application_officer_assignments
         SET forwarded_status = 'Forwarded',
             forwarded_at = ?,
             forwarded_by = ?,
             decision_status = 'Pending Review'
         WHERE id = ?`
      ).run(now, officerUser.id, nextStage.id);

      db.prepare(`UPDATE leave_applications SET updated_at = ? WHERE id = ?`).run(now, app.id);

      return {
        outcome: 'Approved',
        finalStatus: 'Forwarded for Approval',
        forwardedTo: nextStage.officer_name,
        assignmentId: assignment.id,
      };
    }

    // Final approval satisfied: update application status & deduct leave balance
    db.prepare(
      `UPDATE leave_applications
       SET status = 'Approved', completed_at = ?, updated_at = ?
       WHERE id = ?`
    ).run(now, now, app.id);

    const appYear = Number(app.start_date.slice(0, 4)) || new Date().getUTCFullYear();
    const balRow = db
      .prepare(
        `SELECT * FROM leave_balances WHERE personnel_id = ? AND category_id = ? AND year = ?`
      )
      .get(app.personnel_id, app.category_id, appYear);

    if (balRow) {
      db.prepare(
        `UPDATE leave_balances SET used_days = used_days + ?, updated_at = ? WHERE id = ?`
      ).run(app.total_days, now, balRow.id);
    }

    return {
      outcome: 'Approved',
      finalStatus: 'Approved',
      assignmentId: assignment.id,
    };
  }

  const err = new Error('Invalid officer decision action. Expected approve, reject, or request_correction.');
  err.statusCode = 400;
  throw err;
}

module.exports = {
  generateApplicationCode,
  getFullApplicationDetails,
  selectWorkflowForCategory,
  initializeAndForwardStageOne,
  processOfficerDecision,
};
