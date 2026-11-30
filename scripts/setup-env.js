// Creates backend/.env and frontend/.env from the examples if they don't exist,
// and replaces the placeholder JWT secret with a random one.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.resolve(__dirname, '..');

for (const dir of ['backend', 'frontend']) {
  const example = path.join(root, dir, '.env.example');
  const target = path.join(root, dir, '.env');
  if (fs.existsSync(target)) {
    console.log(`${dir}/.env already exists, leaving it as is.`);
    continue;
  }
  let content = fs.readFileSync(example, 'utf8');
  if (dir === 'backend') {
    content = content.replace(
      /^JWT_SECRET=.*$/m,
      `JWT_SECRET=${crypto.randomBytes(48).toString('hex')}`
    );
  }
  fs.writeFileSync(target, content);
  console.log(`Created ${dir}/.env`);
}
