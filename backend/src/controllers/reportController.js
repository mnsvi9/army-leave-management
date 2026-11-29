const { getDb } = require('../database/db');
const { toCsv } = require('../utils/csvExport');

function buildApplicationFilters(req) {
  const {
    start_date = '',
    end_date = '',
    category_id = '',
    status = '',
    personnel_id = '',
    search = '',
  } = req.query;

  const conditions = [`la.status != 'Draft'`];
  const params = [];

  if (start_date) {
    conditions.push(`la.start_date >= ?`);
    params.push(start_date);
  }
  if (end_date) {
    conditions.push(`la.end_date <= ?`);
    params.push(end_date);
  }
  if (category_id) {
    conditions.push(`la.category_id = ?`);
    params.push(Number(category_id));
  }
  if (status) {
    conditions.push(`la.status = ?`);
    params.push(status);
  }
  if (personnel_id) {
    conditions.push(`la.personnel_id = ?`);
    params.push(Number(personnel_id));
  }
  if (search.trim()) {
    const q = `%${search.trim()}%`;
    conditions.push(`(la.application_id LIKE ? OR p.personnel_id LIKE ? OR p.full_name LIKE ? OR p.unit LIKE ?)`);
    params.push(q, q, q, q);
  }

  // Scope Approving Officer reports strictly to applications assigned/decided by them
  if (req.user.role === 'approving_officer') {
    conditions.push(
      `EXISTS (SELECT 1 FROM application_officer_assignments aoa WHERE aoa.application_id = la.id AND aoa.officer_user_id = ? AND aoa.forwarded_status = 'Forwarded')`
    );
    params.push(req.user.id);
  }

  return { whereClause: `WHERE ${conditions.join(' AND ')}`, params };
}

function getReports(req, res) {
  const db = getDb();
  const reportType = req.query.report_type || 'applications';
  const { whereClause, params } = buildApplicationFilters(req);

  const applications = db
    .prepare(
      `SELECT la.id, la.application_id, la.start_date, la.end_date, la.total_days, la.status,
              la.reason, la.submitted_at, la.completed_at, la.created_at,
              p.id AS personnel_record_id, p.personnel_id AS applicant_personnel_id,
              p.full_name AS applicant_name, p.designation AS applicant_designation, p.unit AS applicant_unit,
              lc.id AS category_id, lc.code AS category_code, lc.name AS category_name
       FROM leave_applications la
       JOIN personnel p ON p.id = la.personnel_id
       JOIN leave_categories lc ON lc.id = la.category_id
       ${whereClause}
       ORDER BY la.created_at DESC, la.id DESC`
    )
    .all(...params);

  // Monthly summary derived directly from filtered DB rows
  const monthlyMap = new Map();
  for (const app of applications) {
    const monthKey = (app.submitted_at || app.start_date || app.created_at).slice(0, 7);
    if (!monthlyMap.has(monthKey)) {
      monthlyMap.set(monthKey, {
        month: monthKey,
        total: 0,
        approved: 0,
        rejected: 0,
        pending: 0,
        total_days: 0,
      });
    }
    const entry = monthlyMap.get(monthKey);
    entry.total += 1;
    entry.total_days += Number(app.total_days) || 0;
    if (app.status === 'Approved') entry.approved += 1;
    else if (app.status === 'Rejected') entry.rejected += 1;
    else if (['Submitted', 'Under Verification', 'Forwarded for Approval', 'Correction Required'].includes(app.status)) {
      entry.pending += 1;
    }
  }
  const monthlySummary = Array.from(monthlyMap.values()).sort((a, b) => b.month.localeCompare(a.month));

  // Officer-wise decision records
  const officerConditions = [];
  const officerParams = [];
  if (req.user.role === 'approving_officer') {
    officerConditions.push(`od.officer_user_id = ?`);
    officerParams.push(req.user.id);
  } else if (req.query.officer_user_id) {
    officerConditions.push(`od.officer_user_id = ?`);
    officerParams.push(Number(req.query.officer_user_id));
  }
  if (req.query.start_date) {
    officerConditions.push(`substr(od.decided_at, 1, 10) >= ?`);
    officerParams.push(req.query.start_date);
  }
  if (req.query.end_date) {
    officerConditions.push(`substr(od.decided_at, 1, 10) <= ?`);
    officerParams.push(req.query.end_date);
  }
  const officerWhere = officerConditions.length > 0 ? `WHERE ${officerConditions.join(' AND ')}` : '';

  const officerDecisions = db
    .prepare(
      `SELECT od.*, la.application_id AS application_code, la.start_date, la.end_date, la.total_days,
              p.personnel_id AS applicant_personnel_id, p.full_name AS applicant_name,
              lc.name AS category_name
       FROM officer_decisions od
       JOIN leave_applications la ON la.id = od.application_id
       JOIN personnel p ON p.id = la.personnel_id
       JOIN leave_categories lc ON lc.id = la.category_id
       ${officerWhere}
       ORDER BY od.decided_at DESC, od.id DESC`
    )
    .all(...officerParams);

  const categories = db.prepare(`SELECT id, code, name FROM leave_categories ORDER BY name ASC`).all();
  const personnelList = db.prepare(`SELECT id, personnel_id, full_name, unit FROM personnel ORDER BY full_name ASC`).all();
  const officers = db
    .prepare(
      `SELECT u.id, p.full_name, p.designation FROM users u JOIN personnel p ON p.user_id = u.id
       WHERE u.role = 'approving_officer' ORDER BY p.full_name ASC`
    )
    .all();

  if (req.query.format === 'csv') {
    let csv = '';
    let filename = `leave-report-${reportType}.csv`;
    if (reportType === 'monthly') {
      csv = toCsv(
        [
          { key: 'month', label: 'Month' },
          { key: 'total', label: 'Total Applications' },
          { key: 'approved', label: 'Approved' },
          { key: 'rejected', label: 'Rejected' },
          { key: 'pending', label: 'Pending' },
          { key: 'total_days', label: 'Total Leave Days' },
        ],
        monthlySummary
      );
    } else if (reportType === 'officer_decisions') {
      csv = toCsv(
        [
          { key: 'application_code', label: 'Application ID' },
          { key: 'officer_name', label: 'Approving Officer' },
          { key: 'officer_designation', label: 'Designation' },
          { key: 'applicant_personnel_id', label: 'Applicant ID' },
          { key: 'applicant_name', label: 'Applicant Name' },
          { key: 'category_name', label: 'Leave Type' },
          { key: 'decision', label: 'Decision' },
          { key: 'rejection_reason', label: 'Rejection Reason' },
          { key: 'remarks', label: 'Remarks' },
          { key: 'decided_at', label: 'Decision Timestamp' },
        ],
        officerDecisions
      );
    } else {
      csv = toCsv(
        [
          { key: 'application_id', label: 'Application ID' },
          { key: 'applicant_personnel_id', label: 'Personnel ID' },
          { key: 'applicant_name', label: 'Full Name' },
          { key: 'applicant_designation', label: 'Designation' },
          { key: 'applicant_unit', label: 'Unit' },
          { key: 'category_name', label: 'Leave Type' },
          { key: 'start_date', label: 'Start Date' },
          { key: 'end_date', label: 'End Date' },
          { key: 'total_days', label: 'Days' },
          { key: 'status', label: 'Status' },
          { key: 'submitted_at', label: 'Submitted At' },
          { key: 'completed_at', label: 'Completed At' },
        ],
        applications
      );
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(csv);
  }

  return res.json({
    reportType,
    applications,
    monthlySummary,
    officerDecisions,
    filters: { categories, personnelList, officers },
  });
}

module.exports = {
  getReports,
};
