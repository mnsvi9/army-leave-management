const { execute } = require('../database/db');
const { nowIso } = require('../utils/dateUtils');

async function logAudit({
  actorUserId = null,
  actorUsername = 'system',
  actorRole = 'system',
  action,
  targetType,
  targetId = null,
  details = null,
  ipAddress = null,
}) {
  const serializedDetails =
    details === null || details === undefined
      ? null
      : typeof details === 'string'
      ? details
      : JSON.stringify(details);

  try {
    await execute(
      `INSERT INTO audit_logs (
        actor_user_id, actor_username, actor_role, action, target_type, target_id, details, ip_address, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        actorUserId,
        actorUsername,
        actorRole,
        action,
        targetType,
        targetId !== null && targetId !== undefined ? String(targetId) : null,
        serializedDetails,
        ipAddress,
        nowIso(),
      ]
    );
  } catch (err) {
    console.error('Audit log write failed:', err.message);
  }
}

function getRequestIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

module.exports = {
  logAudit,
  getRequestIp,
};
