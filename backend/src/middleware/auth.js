const jwt = require('jsonwebtoken');
const { getDb } = require('../database/db');

function getJwtSecret() {
  return process.env.JWT_SECRET || 'dev-prototype-internal-lan-secret-change-in-env';
}

function signAuthToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      username: user.username,
      role: user.role,
    },
    getJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || '12h' }
  );
}

function authenticate(req, res, next) {
  const authHeader = req.headers.authorization || '';
  let token = null;

  if (authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (typeof req.query.token === 'string' && req.query.token.length > 0) {
    // Supported for direct browser CSV download links when needed
    token = req.query.token.trim();
  }

  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }

  try {
    const payload = jwt.verify(token, getJwtSecret());
    const db = getDb();
    const user = db
      .prepare(
        `SELECT
          u.id,
          u.username,
          u.role,
          u.is_active,
          p.id AS personnel_record_id,
          p.personnel_id,
          p.full_name,
          p.designation,
          p.unit,
          p.contact_number
        FROM users u
        LEFT JOIN personnel p ON p.user_id = u.id
        WHERE u.id = ?`
      )
      .get(payload.sub);

    if (!user) {
      return res.status(401).json({ error: 'Account no longer exists.' });
    }

    if (user.is_active !== 1) {
      return res.status(403).json({ error: 'Account is deactivated. Contact your Administrator.' });
    }

    req.user = user;
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired session token.' });
  }
}

module.exports = {
  authenticate,
  signAuthToken,
  getJwtSecret,
};
