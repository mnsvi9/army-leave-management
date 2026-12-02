const { queryAll } = require('../database/db');

const RANKS = ['OFFR', 'JCO', 'OR'];
const countByRank = (rows) =>
  Object.fromEntries(RANKS.map((r) => [r, rows.filter((x) => x.rank_category === r).length]));

// Unauthenticated: shown on the login page to anyone on the LAN.
async function getLoginStats(req, res) {
  try {
    // Server's local calendar date; leave dates are stored as YYYY-MM-DD.
    const today = new Date().toLocaleDateString('en-CA');

    const members = await queryAll(
      `SELECT p.rank_category
       FROM personnel p JOIN users u ON u.id = p.user_id
       WHERE u.is_active = 1 AND u.role <> 'administrator'`
    );

    const onLeave = await queryAll(
      `SELECT p.full_name, p.designation, p.rank_category, a.end_date
       FROM leave_applications a JOIN personnel p ON p.id = a.personnel_id
       WHERE a.status = 'Approved' AND a.start_date <= ? AND a.end_date >= ?
       ORDER BY FIELD(p.rank_category, 'OFFR', 'JCO', 'OR'), p.full_name`,
      [today, today]
    );

    const pending = await queryAll(
      `SELECT p.full_name, p.designation,
              CAST(COALESCE(SUM(aoa.decision_status = 'Pending Review'), 0) AS UNSIGNED) AS pending
       FROM users u
       JOIN personnel p ON p.user_id = u.id
       LEFT JOIN application_officer_assignments aoa ON aoa.officer_user_id = u.id
       WHERE u.role = 'approving_officer' AND u.is_active = 1
       GROUP BY u.id, p.full_name, p.designation
       ORDER BY pending DESC, p.full_name`
    );

    return res.json({
      strength: { total: members.length, ...countByRank(members) },
      on_leave: { total: onLeave.length, ...countByRank(onLeave), people: onLeave },
      pending_by_officer: pending.map((o) => ({ ...o, pending: Number(o.pending) })),
    });
  } catch (err) {
    console.error('Login stats failed:', err);
    return res.status(500).json({ error: 'Unable to load unit summary.' });
  }
}

module.exports = { getLoginStats };
