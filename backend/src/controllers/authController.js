const { queryOne, execute } = require('../database/db');
const { verifyPassword, hashPassword } = require('../utils/password');
const { signAuthToken } = require('../middleware/auth');
const { logAudit, getRequestIp } = require('../services/auditService');
const { nowIso } = require('../utils/dateUtils');

async function login(req, res) {
  try {
    const { username, password } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required.' });
    }

    const cleanUsername = String(username).trim();
    const user = await queryOne(
      `SELECT
        u.id,
        u.username,
        u.password_hash,
        u.role,
        u.is_active,
        p.id AS personnel_record_id,
        p.personnel_id,
        p.full_name,
        p.designation,
        p.unit,
        p.contact_number,
        p.permanent_address,
        p.father_name, p.addr_village, p.addr_po, p.addr_tehsil, p.addr_district, p.addr_state, p.addr_pin
      FROM users u
      LEFT JOIN personnel p ON p.user_id = u.id
      WHERE LOWER(u.username) = LOWER(?)`,
      [cleanUsername]
    );

    if (!user) {
      await logAudit({
        actorUsername: cleanUsername,
        actorRole: 'anonymous',
        action: 'LOGIN_FAILED',
        targetType: 'auth',
        details: { reason: 'Unknown username' },
        ipAddress: getRequestIp(req),
      });
      return res.status(401).json({ error: 'Invalid username or password.' });
    }

    if (user.is_active !== 1) {
      await logAudit({
        actorUserId: user.id,
        actorUsername: user.username,
        actorRole: user.role,
        action: 'LOGIN_BLOCKED_INACTIVE',
        targetType: 'user',
        targetId: user.id,
        ipAddress: getRequestIp(req),
      });
      return res.status(403).json({
        error: 'This account is currently inactive. Please contact the Administrator.',
      });
    }

    const valid = await verifyPassword(String(password), user.password_hash);
    if (!valid) {
      await logAudit({
        actorUserId: user.id,
        actorUsername: user.username,
        actorRole: user.role,
        action: 'LOGIN_FAILED',
        targetType: 'auth',
        details: { reason: 'Invalid password' },
        ipAddress: getRequestIp(req),
      });
      return res.status(401).json({ error: 'Invalid username or password.' });
    }

    const now = nowIso();
    await execute(`UPDATE users SET last_login_at = ? WHERE id = ?`, [now, user.id]);

    const token = signAuthToken(user);
    await logAudit({
      actorUserId: user.id,
      actorUsername: user.username,
      actorRole: user.role,
      action: 'LOGIN_SUCCESS',
      targetType: 'user',
      targetId: user.id,
      ipAddress: getRequestIp(req),
    });

    const { password_hash, ...safeUser } = user;
    return res.json({
      token,
      user: safeUser,
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Authentication service error.' });
  }
}

async function logout(req, res) {
  await logAudit({
    actorUserId: req.user.id,
    actorUsername: req.user.username,
    actorRole: req.user.role,
    action: 'LOGOUT',
    targetType: 'user',
    targetId: req.user.id,
    ipAddress: getRequestIp(req),
  });
  return res.json({ message: 'Logged out successfully.' });
}

function me(req, res) {
  return res.json({ user: req.user });
}

async function changePassword(req, res) {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body || {};
    if (!currentPassword || !newPassword || !confirmPassword) {
      return res.status(400).json({ error: 'All password fields are required.' });
    }
    if (newPassword !== confirmPassword) {
      return res.status(400).json({ error: 'New password and confirmation do not match.' });
    }
    if (String(newPassword).length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }

    const userRow = await queryOne(`SELECT id, password_hash FROM users WHERE id = ?`, [req.user.id]);
    const valid = await verifyPassword(String(currentPassword), userRow.password_hash);
    if (!valid) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }

    const newHash = await hashPassword(String(newPassword));
    await execute(`UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?`, [
      newHash,
      nowIso(),
      req.user.id,
    ]);

    await logAudit({
      actorUserId: req.user.id,
      actorUsername: req.user.username,
      actorRole: req.user.role,
      action: 'PASSWORD_CHANGED_SELF',
      targetType: 'user',
      targetId: req.user.id,
      ipAddress: getRequestIp(req),
    });

    return res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to update password.' });
  }
}

module.exports = {
  login,
  logout,
  me,
  changePassword,
};
