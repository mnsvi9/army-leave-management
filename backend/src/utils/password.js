const bcrypt = require('bcrypt');

const ROUNDS = Number(process.env.BCRYPT_ROUNDS) || 10;

async function hashPassword(plainText) {
  return bcrypt.hash(plainText, ROUNDS);
}

async function verifyPassword(plainText, hash) {
  return bcrypt.compare(plainText, hash);
}

function hashPasswordSync(plainText) {
  return bcrypt.hashSync(plainText, ROUNDS);
}

module.exports = {
  hashPassword,
  verifyPassword,
  hashPasswordSync,
};
