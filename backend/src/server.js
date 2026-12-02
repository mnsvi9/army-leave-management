require('dotenv').config();
const os = require('os');
const app = require('./app');
const { getDbConfig } = require('./database/db');
const { seedIfEmpty } = require('./database/seed');

const PORT = Number(process.env.PORT) || 5050;
const HOST = process.env.HOST || '0.0.0.0';

function getLanIpv4Addresses() {
  const interfaces = os.networkInterfaces();
  const addresses = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        addresses.push({ name, address: iface.address });
      }
    }
  }
  return addresses;
}

async function startServer() {
  try {
    const seedOutcome = await seedIfEmpty(false);
    const dbCfg = getDbConfig();
    console.log(`Central MySQL database: ${dbCfg.user}@${dbCfg.host}:${dbCfg.port}/${dbCfg.database}`);
    console.log(
      seedOutcome.seeded
        ? 'Initialized MySQL database with seed data.'
        : `Database ready (${seedOutcome.reason}).`
    );

    const server = app.listen(PORT, HOST, () => {
      console.log(`\nArmy Leave Management server listening on http://${HOST}:${PORT}`);
      console.log(`  - This computer: http://localhost:${PORT}`);
      const lanAddrs = getLanIpv4Addresses();
      if (lanAddrs.length > 0) {
        console.log('Open from any device on the same LAN:');
        for (const item of lanAddrs) {
          console.log(`  - [${item.name}] http://${item.address}:${PORT}`);
        }
      }
    });

    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.error(
          `\nPort ${PORT} is already in use by another program.` +
            `\nSet a different PORT in backend/.env (e.g. PORT=5051) and restart.`
        );
        process.exit(1);
      }
      throw err;
    });
  } catch (err) {
    console.error('\nFailed to connect or initialize MySQL database.');
    console.error('Make sure the MySQL/MariaDB server is running and credentials in backend/.env are correct.');
    console.error(err);
    process.exit(1);
  }
}

startServer();
