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
  return db;
}

module.exports = {
  getDb,
  initializeDatabase,
  resolveDbPath,
};
