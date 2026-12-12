// Use: node make-invite.js MAKER "Ravi Kumar" ravi@gmail.com
// Ya bina name/email ke: node make-invite.js CHECKER
require('dotenv').config();
const pool = require('./config/db'); // apna exact db path check kar lena
const invite = require('./utils/inviteCode');

(async () => {
  const [role, name, email] = process.argv.slice(2);
  if (!['MAKER', 'CHECKER', 'ADMIN'].includes(role)) {
    console.log('Usage: node make-invite.js <MAKER|CHECKER|ADMIN> [Full Name] [email]');
    process.exit(1);
  }
  const code = invite.generate();
  await pool.execute(
    `INSERT INTO invites (company_id, code_hash, role, full_name, email, expires_at)
     VALUES (1, ?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 48 HOUR))`,
    [invite.hash(code), role, name || null, email ? email.toLowerCase() : null]
  );
  console.log('Generated Invite ID:', code);
  process.exit(0);
})();