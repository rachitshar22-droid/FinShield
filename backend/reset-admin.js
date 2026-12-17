// Use: node reset-admin.js admin@example.com
require('dotenv').config();
const readline = require('readline');
const bcrypt = require('bcrypt');
const pool = require('./config/db'); 
const { logAuditStandalone } = require('./models/audit.model');

const adminEmail = process.argv[2]?.trim().toLowerCase();
if (!adminEmail) {
  console.log('Usage: node reset-admin.js <admin-email>');
  process.exit(1);
}

const strong = (p) =>
  p.length >= 8 &&
  p.length <= 72 &&
  /[a-z]/.test(p) &&
  /[A-Z]/.test(p) &&
  /[0-9]/.test(p) &&
  /[^A-Za-z0-9]/.test(p);

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
rl.question('New admin password: ', async (pw) => {
  rl.close();
  if (!strong(pw)) {
    console.log('Weak password (need 8-72 chars, upper, lower, number, symbol)');
    process.exit(1);
  }

  const [[u]] = await pool.execute(
    "SELECT id, company_id FROM users WHERE email = ? AND role = 'ADMIN'",
    [adminEmail]
  );
  if (!u) {
    console.log('Admin not found');
    process.exit(1);
  }

  await pool.execute('UPDATE users SET password_hash = ? WHERE id = ?', [
    await bcrypt.hash(pw, 12),
    u.id
  ]);
  await pool.execute('DELETE FROM refresh_tokens WHERE user_id = ?', [u.id]);
  await logAuditStandalone({
    companyId: u.company_id,
    actorId: u.id,
    action: 'ADMIN_PASSWORD_RESET_MANUAL',
    entityType: 'user',
    entityId: u.id
  });

  console.log('Done. Admin logged out everywhere.');
  process.exit(0);
});