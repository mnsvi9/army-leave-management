require('dotenv').config();
const { seedIfEmpty } = require('./seed');

const force = process.argv.includes('--force');
const result = seedIfEmpty(force);
console.log('Seed result:', result);
