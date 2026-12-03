const { queryOne, queryAll, execute } = require('../database/db');
const { nowIso } = require('../utils/dateUtils');

async function generateApplicationCode(conn = null) {
  const year = new Date().getUTCFullYear();
  const prefix = `LVE-${year}-`;
  const row = await queryOne(
    `SELECT application_id FROM leave_applications
     WHERE application_id LIKE ?
     ORDER BY id DESC LIMIT 1`,
    [`${prefix}%`],
    conn
  );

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

async function getFullApplicationDetails(appIdOrCode, conn = null) {
  const isNumericId = /^\d+$/.test(String(appIdOrCode));
  const app = await queryOne(
    `SELECT
      la.*,
      p.personnel_id AS applicant_personnel_id,
      p.full_name AS applicant_name,
      p.designation AS applicant_designation,
      p.unit AS applicant_unit,
      p.contact_number AS applicant_contact,
      p.permanent_address AS applicant_permanent_address,
      p.father_name AS applicant_father_name,
      p.addr_village AS applicant_addr_village,
      p.addr_po AS applicant_addr_po,
      p.addr_tehsil AS applicant_addr_tehsil,
      p.addr_district AS applicant_addr_district,
      p.addr_state AS applicant_addr_state,
      p.addr_pin AS applicant_addr_pin,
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
    WHERE ${isNumericId ? 'la.id = ?' : 'la.application_id = ?'}`,
    [isNumericId ? Number(appIdOrCode) : appIdOrCode],
    conn
  );

  if (!app) {
    return null;
  }

  const assignments = await queryAll(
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
    ORDER BY aoa.stage_order ASC`,
    [app.id],
    conn
  );

  const decisions = await queryAll(
    `SELECT od.*, u.username AS officer_username
     FROM officer_decisions od
     JOIN users u ON u.id = od.officer_user_id
     WHERE od.application_id = ?
     ORDER BY od.decided_at DESC, od.id DESC`,
    [app.id],
    conn
  );

  const remarks = await queryAll(
    `SELECT * FROM application_remarks
     WHERE application_id = ?
     ORDER BY created_at ASC, id ASC`,
    [app.id],
    conn
  );

  const appYear = Number(app.start_date.slice(0, 4)) || new Date().getUTCFullYear();
  const balance = await queryOne(
    `SELECT entitled_days, used_days, (entitled_days - used_days) AS remaining_days
     FROM leave_balances
     WHERE personnel_id = ? AND category_id = ? AND year = ?`,
    [app.personnel_id, app.category_id, appYear],
    conn
  );

  return {
    ...app,
    balance: balance || null,
    assignments,
    decisions,
    remarks,
  };
}

// 'officers' for approving officers and OFFR-rank personnel, else 'soldiers' (JCOs / ORs).
async function getApplicantGroup(personnelId, conn = null) {
  const row = await queryOne(
    `SELECT u.role, p.rank_category FROM personnel p JOIN users u ON u.id = p.user_id WHERE p.id = ?`,
    [personnelId],
    conn
  );
  return row && (row.role === 'approving_officer' || row.rank_category === 'OFFR') ? 'officers' : 'soldiers';
}

async function selectWorkflowForCategory(categoryId, conn = null, group = 'soldiers') {
  const pick = (appliesTo) =>
    queryOne(
      `SELECT * FROM approval_workflows
       WHERE is_active = 1 AND applies_to = ? AND (category_id = ? OR category_id IS NULL)
       ORDER BY category_id IS NULL, is_default DESC, id ASC LIMIT 1`,
      [appliesTo, categoryId],
      conn
    );
  // Officers fall back to the soldiers' chain when no officers' workflow is set up.
  return (await pick(group)) || (group === 'officers' ? pick('soldiers') : null);
}

// When an approving officer applies, only officers above them in the chain review it.
// The chain's stage order is the seniority order (stage 1 = most junior).
async function limitStagesForOfficerApplicant(conn, applicationRow, stages) {
  const applicant = await queryOne(
    `SELECT u.id, u.role FROM personnel p JOIN users u ON u.id = p.user_id WHERE p.id = ?`,
    [applicationRow.personnel_id],
    conn
  );
  if (!applicant || applicant.role !== 'approving_officer') {
    return stages;
  }

  const ownIndex = stages.map((s) => s.officer_user_id).lastIndexOf(applicant.id);
  const seniors = stages.slice(ownIndex + 1).filter((s) => s.officer_user_id !== applicant.id);
  if (seniors.length === 0) {
    const err = new Error(
      'There is no senior officer above you in the approval chain. Ask the Administrator to add one to the workflow.'
    );
    err.statusCode = 400;
    throw err;
  }
  return seniors.map((s, idx) => ({ ...s, stage_order: idx + 1 }));
}

async function initializeAndForwardStageOne(
  conn,
  { applicationRow, workflowId, customStages, staffUser, verificationRemarks }
) {
  const now = nowIso();
  let resolvedWorkflowId = workflowId || applicationRow.workflow_id;
  let stages = [];

  if (Array.isArray(customStages) && customStages.length > 0) {
    stages = [];
    for (let idx = 0; idx < customStages.length; idx += 1) {
      const s = customStages[idx];
      const officer = await queryOne(
        `SELECT u.id, u.role, u.is_active, p.full_name, p.designation
         FROM users u
         JOIN personnel p ON p.user_id = u.id
         WHERE u.id = ?`,
        [Number(s.officer_user_id)],
        conn
      );

      if (!officer || officer.role !== 'approving_officer' || officer.is_active !== 1) {
        const err = new Error(`Invalid or inactive approving officer selected for stage ${idx + 1}.`);
        err.statusCode = 400;
        throw err;
      }

      stages.push({
        stage_order: idx + 1,
        stage_label: s.stage_label || `Stage ${idx + 1}: ${officer.designation}`,
        officer_user_id: officer.id,
        officer_name: officer.full_name,
        officer_designation: officer.designation,
        is_required: s.is_required === false || s.is_required === 0 ? 0 : 1,
      });
    }
  } else {
    if (!resolvedWorkflowId) {
      const defaultWf = await selectWorkflowForCategory(
        applicationRow.category_id,
        conn,
        await getApplicantGroup(applicationRow.personnel_id, conn)
      );
      if (!defaultWf) {
        const err = new Error('No active approval workflow configured. Contact Administrator.');
        err.statusCode = 400;
        throw err;
      }
      resolvedWorkflowId = defaultWf.id;
    }

    const wfStages = await queryAll(
      `SELECT ws.*, p.full_name AS officer_name, p.designation AS officer_designation, u.is_active, u.role
       FROM workflow_stages ws
       JOIN users u ON u.id = ws.officer_user_id
       JOIN personnel p ON p.user_id = u.id
       WHERE ws.workflow_id = ?
       ORDER BY ws.stage_order ASC`,
      [resolvedWorkflowId],
      conn
    );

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

  stages = await limitStagesForOfficerApplicant(conn, applicationRow, stages);

  await execute(`DELETE FROM application_officer_assignments WHERE application_id = ?`, [applicationRow.id], conn);

  for (const st of stages) {
    const isFirst = st.stage_order === 1;
    await execute(
      `INSERT INTO application_officer_assignments (
        application_id, stage_order, stage_label, officer_user_id, officer_name, officer_designation,
        is_required, forwarded_status, forwarded_at, forwarded_by, decision_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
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
        isFirst ? 'Pending Review' : 'Not Forwarded',
      ],
      conn
    );
  }

  await execute(
    `UPDATE leave_applications
     SET workflow_id = ?,
         status = 'Forwarded for Approval',
         verified_by = ?,
         verified_at = COALESCE(verified_at, ?),
         verification_remarks = COALESCE(?, verification_remarks),
         updated_at = ?
     WHERE id = ?`,
    [
      resolvedWorkflowId || null,
      staffUser.id,
      now,
      verificationRemarks ? String(verificationRemarks).trim() : null,
      now,
      applicationRow.id,
    ],
    conn
  );

  return stages[0];
}

async function processOfficerDecision(conn, { applicationId, officerUser, decision, rejectionReason, remarks }) {
  const now = nowIso();
  const app = await queryOne(
    `SELECT la.*, aw.completion_rule, aw.terminate_on_rejection
     FROM leave_applications la
     LEFT JOIN approval_workflows aw ON aw.id = la.workflow_id
     WHERE la.id = ?`,
    [applicationId],
    conn
  );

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

  const assignment = await queryOne(
    `SELECT * FROM application_officer_assignments
     WHERE application_id = ? AND officer_user_id = ? AND forwarded_status = 'Forwarded' AND decision_status = 'Pending Review'
     ORDER BY stage_order ASC LIMIT 1`,
    [app.id, officerUser.id],
    conn
  );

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

    await execute(
      `UPDATE application_officer_assignments
       SET decision_status = 'Rejected',
           decision_at = ?,
           rejection_reason = ?,
           officer_remarks = ?
       WHERE id = ?`,
      [now, cleanReason, cleanRemarks, assignment.id],
      conn
    );

    await execute(
      `INSERT INTO officer_decisions (
        assignment_id, application_id, officer_user_id, officer_name, officer_designation,
        decision, rejection_reason, remarks, decided_at
      ) VALUES (?, ?, ?, ?, ?, 'Rejected', ?, ?, ?)`,
      [
        assignment.id,
        app.id,
        officerUser.id,
        assignment.officer_name,
        assignment.officer_designation,
        cleanReason,
        cleanRemarks,
        now,
      ],
      conn
    );

    await execute(
      `INSERT INTO application_remarks (application_id, author_user_id, author_name, author_role, remark_type, content, created_at)
       VALUES (?, ?, ?, ?, 'rejection', ?, ?)`,
      [app.id, officerUser.id, assignment.officer_name, officerUser.role, cleanReason, now],
      conn
    );

    const terminateOnRejection =
      app.terminate_on_rejection === null || app.terminate_on_rejection === undefined
        ? 1
        : app.terminate_on_rejection;

    const nextStage = await queryOne(
      `SELECT * FROM application_officer_assignments
       WHERE application_id = ? AND stage_order > ? AND forwarded_status = 'Not Forwarded'
       ORDER BY stage_order ASC LIMIT 1`,
      [app.id, assignment.stage_order],
      conn
    );

    if (terminateOnRejection === 1 || !nextStage) {
      await execute(
        `UPDATE leave_applications
         SET status = 'Rejected', completed_at = ?, updated_at = ?
         WHERE id = ?`,
        [now, now, app.id],
        conn
      );
    } else {
      await execute(
        `UPDATE application_officer_assignments
         SET forwarded_status = 'Forwarded', forwarded_at = ?, forwarded_by = ?, decision_status = 'Pending Review'
         WHERE id = ?`,
        [now, officerUser.id, nextStage.id],
        conn
      );
      await execute(`UPDATE leave_applications SET updated_at = ? WHERE id = ?`, [now, app.id], conn);
    }

    return { outcome: 'Rejected', assignmentId: assignment.id };
  }

  if (decision === 'approve') {
    const cleanRemarks = remarks ? remarks.trim() : null;

    await execute(
      `UPDATE application_officer_assignments
       SET decision_status = 'Approved',
           decision_at = ?,
           officer_remarks = ?
       WHERE id = ?`,
      [now, cleanRemarks, assignment.id],
      conn
    );

    await execute(
      `INSERT INTO officer_decisions (
        assignment_id, application_id, officer_user_id, officer_name, officer_designation,
        decision, rejection_reason, remarks, decided_at
      ) VALUES (?, ?, ?, ?, ?, 'Approved', NULL, ?, ?)`,
      [
        assignment.id,
        app.id,
        officerUser.id,
        assignment.officer_name,
        assignment.officer_designation,
        cleanRemarks,
        now,
      ],
      conn
    );

    await execute(
      `INSERT INTO application_remarks (application_id, author_user_id, author_name, author_role, remark_type, content, created_at)
       VALUES (?, ?, ?, ?, 'approval', ?, ?)`,
      [
        app.id,
        officerUser.id,
        assignment.officer_name,
        officerUser.role,
        cleanRemarks || `Approved at ${assignment.stage_label}.`,
        now,
      ],
      conn
    );

    const nextStage = await queryOne(
      `SELECT * FROM application_officer_assignments
       WHERE application_id = ? AND stage_order > ? AND forwarded_status = 'Not Forwarded'
       ORDER BY stage_order ASC LIMIT 1`,
      [app.id, assignment.stage_order],
      conn
    );

    const completionRule = app.completion_rule || 'sequential_required';
    const remainingRequired = await queryOne(
      `SELECT COUNT(*) AS count FROM application_officer_assignments
       WHERE application_id = ? AND is_required = 1 AND decision_status != 'Approved'`,
      [app.id],
      conn
    );

    const shouldAdvanceToNext =
      nextStage &&
      (completionRule === 'all_stages' || nextStage.is_required === 1 || Number(remainingRequired.count) > 0);

    if (shouldAdvanceToNext) {
      await execute(
        `UPDATE application_officer_assignments
         SET forwarded_status = 'Forwarded',
             forwarded_at = ?,
             forwarded_by = ?,
             decision_status = 'Pending Review'
         WHERE id = ?`,
        [now, officerUser.id, nextStage.id],
        conn
      );

      await execute(`UPDATE leave_applications SET updated_at = ? WHERE id = ?`, [now, app.id], conn);

      return {
        outcome: 'Approved',
        finalStatus: 'Forwarded for Approval',
        forwardedTo: nextStage.officer_name,
        assignmentId: assignment.id,
      };
    }

    // Final approval satisfied: update application status & deduct leave balance
    await execute(
      `UPDATE leave_applications
       SET status = 'Approved', completed_at = ?, updated_at = ?
       WHERE id = ?`,
      [now, now, app.id],
      conn
    );

    const appYear = Number(app.start_date.slice(0, 4)) || new Date().getUTCFullYear();
    const balRow = await queryOne(
      `SELECT * FROM leave_balances WHERE personnel_id = ? AND category_id = ? AND year = ?`,
      [app.personnel_id, app.category_id, appYear],
      conn
    );

    if (balRow) {
      await execute(
        `UPDATE leave_balances SET used_days = used_days + ?, updated_at = ? WHERE id = ?`,
        [app.total_days, now, balRow.id],
        conn
      );
    }

    return {
      outcome: 'Approved',
      finalStatus: 'Approved',
      assignmentId: assignment.id,
    };
  }

  const err = new Error('Invalid officer decision action. Expected approve or reject.');
  err.statusCode = 400;
  throw err;
}

module.exports = {
  generateApplicationCode,
  getFullApplicationDetails,
  selectWorkflowForCategory,
  getApplicantGroup,
  initializeAndForwardStageOne,
  processOfficerDecision,
};
