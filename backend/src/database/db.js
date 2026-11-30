const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const BACKEND_ROOT = path.resolve(__dirname, '..', '..');
const DEFAULT_DB_PATH = path.resolve(BACKEND_ROOT, '..', 'database', 'leave_management.sqlite');
const SCHEMA_PATH = path.resolve(BACKEND_ROOT, '..', 'database', 'schema.sql');

let dbInstance = null;

function resolveDbPath() {
  const configured = process.env.DB_PATH;
  if (!configured) {
    return DEFAULT_DB_PATH;
  }
  return path.isAbsolute(configured)
    ? configured
    : path.resolve(BACKEND_ROOT, configured);
}

function getDb() {
  if (dbInstance) {
    return dbInstance;
  }

  const dbPath = resolveDbPath();
  const dbDir = path.dirname(dbPath);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  dbInstance = new Database(dbPath);
  dbInstance.pragma('journal_mode = WAL');
  dbInstance.pragma('foreign_keys = ON');
  dbInstance.pragma('busy_timeout = 5000');

  return dbInstance;
}

function initializeDatabase() {
  const db = getDb();
  const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
  db.exec(schemaSql);

  // Migration: add permanent_address column if it does not yet exist (SQLite does not
  // support IF NOT EXISTS on ALTER TABLE, so we swallow the duplicate-column error).
  try {
    db.exec(`ALTER TABLE personnel ADD COLUMN permanent_address TEXT`);
  } catch (_) {
    // Column already exists – nothing to do.
  }

  // Migration: ensure Annual Leave category and balances default to 30 days
  try {
    const al = db
      .prepare(`SELECT id FROM leave_categories WHERE code = 'AL' AND (default_annual_limit != 30 OR max_consecutive_days != 30)`)
      .get();
    if (al) {
      db.prepare(`UPDATE leave_categories SET default_annual_limit = 30, max_consecutive_days = 30 WHERE id = ?`).run(al.id);
      db.prepare(`UPDATE leave_balances SET entitled_days = 30 WHERE category_id = ? AND entitled_days > 30`).run(al.id);
    }
  } catch (_) {}

  return db;
}

module.exports = {
  getDb,
  initializeDatabase,
  resolveDbPath,
};
