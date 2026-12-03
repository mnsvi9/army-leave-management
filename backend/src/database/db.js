const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const BACKEND_ROOT = path.resolve(__dirname, '..', '..');
const SCHEMA_PATH = path.resolve(BACKEND_ROOT, '..', 'database', 'schema.sql');

let poolInstance = null;

function getDbConfig() {
  return {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD !== undefined ? process.env.DB_PASSWORD : '',
    database: process.env.DB_NAME || 'army_leave_management',
  };
}

function getPool() {
  if (poolInstance) {
    return poolInstance;
  }

  const cfg = getDbConfig();
  poolInstance = mysql.createPool({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    database: cfg.database,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    multipleStatements: false,
    charset: 'utf8mb4',
  });

  return poolInstance;
}

async function queryAll(sql, params = [], conn = null) {
  const runner = conn || getPool();
  const [rows] = await runner.query(sql, params);
  return rows;
}

async function queryOne(sql, params = [], conn = null) {
  const rows = await queryAll(sql, params, conn);
  return rows[0] || null;
}

async function execute(sql, params = [], conn = null) {
  const runner = conn || getPool();
  const [result] = await runner.query(sql, params);
  return result;
}

async function withTransaction(fn) {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const res = await fn(conn);
    await conn.commit();
    return res;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function initializeDatabase() {
  const cfg = getDbConfig();

  // Ensure target database exists before opening the pool
  const setupConn = await mysql.createConnection({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    multipleStatements: true,
    charset: 'utf8mb4',
  });

  try {
    await setupConn.query(
      `CREATE DATABASE IF NOT EXISTS \`${cfg.database.replace(/`/g, '')}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await setupConn.changeUser({ database: cfg.database });

    const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
    await setupConn.query(schemaSql);

    // Safe migration: add permanent_address if missing on older tables
    const colCheck = await setupConn.query(
      `SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'personnel' AND COLUMN_NAME = 'permanent_address'`,
      [cfg.database]
    );
    if (colCheck[0][0].cnt === 0) {
      await setupConn.query(`ALTER TABLE personnel ADD COLUMN permanent_address TEXT NULL AFTER contact_number`);
    }

    // Safe migration: add rank_category (OFFR / JCO / OR); officers start as OFFR, admins can correct it
    const rankCheck = await setupConn.query(
      `SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'personnel' AND COLUMN_NAME = 'rank_category'`,
      [cfg.database]
    );
    if (rankCheck[0][0].cnt === 0) {
      await setupConn.query(
        `ALTER TABLE personnel ADD COLUMN rank_category ENUM('OFFR', 'JCO', 'OR') NOT NULL DEFAULT 'OR' AFTER designation`
      );
      await setupConn.query(
        `UPDATE personnel p JOIN users u ON u.id = p.user_id SET p.rank_category = 'OFFR' WHERE u.role = 'approving_officer'`
      );
    }

    // Safe migration: workflows are either for soldiers (JCOs/ORs) or for officers' own leave
    const appliesCheck = await setupConn.query(
      `SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'approval_workflows' AND COLUMN_NAME = 'applies_to'`,
      [cfg.database]
    );
    if (appliesCheck[0][0].cnt === 0) {
      await setupConn.query(
        `ALTER TABLE approval_workflows ADD COLUMN applies_to ENUM('soldiers', 'officers') NOT NULL DEFAULT 'soldiers' AFTER category_id`
      );
    }

    // Safe migration: father's name, home address parts and NRS for the leave certificate
    const addColumn = async (table, column, definition) => {
      const [rows] = await setupConn.query(
        `SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
        [cfg.database, table, column]
      );
      if (rows[0].cnt === 0) await setupConn.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    };
    await addColumn('personnel', 'father_name', 'VARCHAR(150) NULL AFTER permanent_address');
    await addColumn('personnel', 'addr_village', 'VARCHAR(150) NULL AFTER father_name');
    await addColumn('personnel', 'addr_po', 'VARCHAR(150) NULL AFTER addr_village');
    await addColumn('personnel', 'addr_tehsil', 'VARCHAR(150) NULL AFTER addr_po');
    await addColumn('personnel', 'addr_district', 'VARCHAR(150) NULL AFTER addr_tehsil');
    await addColumn('personnel', 'addr_state', 'VARCHAR(150) NULL AFTER addr_district');
    await addColumn('personnel', 'addr_pin', 'VARCHAR(6) NULL AFTER addr_state');
    await addColumn('leave_applications', 'nrs', 'VARCHAR(150) NULL AFTER contact_during_leave');
  } finally {
    await setupConn.end();
  }

  return getPool();
}

module.exports = {
  getDbConfig,
  getPool,
  queryAll,
  queryOne,
  execute,
  withTransaction,
  initializeDatabase,
};
