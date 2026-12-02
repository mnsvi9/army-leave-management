require('dotenv').config();
const { seedIfEmpty } = require('./seed');
const { getPool } = require('./db');

(async () => {
  try {
    const force = process.argv.includes('--force');
    const result = await seedIfEmpty(force);
    console.log('Seed result:', result);
  } catch (err) {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  } finally {
    try {
      await getPool().end();
    } catch (_) {}
  }
})();
