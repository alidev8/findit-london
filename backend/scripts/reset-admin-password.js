// scripts/reset-admin-password.js
// Resets a login's password (default: admin@findit.com -> Admin@123).
// Usage (from backend/):  node scripts/reset-admin-password.js [email] [newPassword]
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const bcrypt = require('bcryptjs');
const { getPool, sql } = require('../db');

(async () => {
  const email    = process.argv[2] || 'admin@findit.com';
  const password = process.argv[3] || 'Admin@123';
  const pool = await getPool();
  const hash = await bcrypt.hash(password, 10);
  const r = await pool.request()
    .input('email', sql.VarChar, email)
    .input('hash',  sql.VarChar, hash)
    .query('UPDATE Logins SET password = @hash WHERE email = @email');
  if (r.rowsAffected[0] === 0) {
    console.log(`No login found for ${email}.`);
    process.exit(1);
  }
  console.log(`Password for ${email} has been reset.`);
  process.exit(0);
})().catch((e) => { console.error('Failed:', e.message); process.exit(1); });
