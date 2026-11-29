require('dotenv').config();
const os = require('os');
const app = require('./app');
const { resolveDbPath } = require('./database/db');
const { seedIfEmpty } = require('./database/seed');

const PORT = Number(process.env.PORT) || 5000;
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

const seedOutcome = seedIfEmpty(false);
console.log(`Central SQLite database: ${resolveDbPath()}`);
console.log(
  seedOutcome.seeded
    ? 'Initialized database with fictional development seed data.'
    : `Database ready (${seedOutcome.reason}).`
);

app.listen(PORT, HOST, () => {
  console.log(`\nArmy Leave Management Backend listening on http://${HOST}:${PORT}`);
  const lanAddrs = getLanIpv4Addresses();
  if (lanAddrs.length > 0) {
    console.log('LAN API endpoints:');
    for (const item of lanAddrs) {
      console.log(`  - [${item.name}] http://${item.address}:${PORT}/api/health`);
    }
  }
});
