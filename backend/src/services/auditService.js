const { getDb } = require('../database/db');
const { nowIso } = require('../utils/dateUtils');

function logAudit({
  actorUserId = null,
  actorUsername = 'system',
  actorRole = 'system',
  action,
  targetType,
  targetId = null,
  details = null,
  ipAddress = null,
}) {
  const db = getDb();
  const serializedDetails =
    details === null || details === undefined
      ? null
      : typeof details === 'string'
      ? details
      : JSON.stringify(details);

  db.prepare(
    `INSERT INTO audit_logs (
      actor_user_id, actor_username, actor_role, action, target_type, target_id, details, ip_address, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    actorUserId,
    actorUsername,
    actorRole,
    action,
    targetType,
    targetId !== null && targetId !== undefined ? String(targetId) : null,
    serializedDetails,
    ipAddress,
    nowIso()
  );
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
