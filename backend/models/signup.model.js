const pool = require('../config/db'); // apna exact db path check kar lena
const { logAudit } = require('./audit.model');

async function findValidInviteByHash(codeHash) {
  const [[inv]] = await pool.execute(
    `SELECT i.id, i.role, i.full_name, i.email, c.name AS company_name
     FROM invites i JOIN companies c ON c.id = i.company_id
     WHERE i.code_hash = ? AND i.status = 'UNUSED' AND i.expires_at > NOW()`,
    [codeHash]
  );
  return inv || null;
}

async function findValidInviteById(inviteId) {
  const [[inv]] = await pool.execute(
    `SELECT i.id, i.company_id, i.role, i.full_name, i.email, c.name AS company_name
     FROM invites i JOIN companies c ON c.id = i.company_id
     WHERE i.id = ? AND i.status = 'UNUSED' AND i.expires_at > NOW()`,
    [inviteId]
  );
  return inv || null;
}

async function isEmailTaken(email) {
  const [[row]] = await pool.execute('SELECT id FROM users WHERE email = ?', [email]);
  return !!row;
}

async function countRecentOtps(inviteId) {
  const [[c]] = await pool.execute(
    'SELECT COUNT(*) AS n FROM signup_otps WHERE invite_id = ? AND created_at > NOW() - INTERVAL 1 HOUR',
    [inviteId]
  );
  return Number(c.n);
}

async function saveNewOtp({ inviteId, name, email, passwordHash, otpHash }) {
  await pool.execute('UPDATE signup_otps SET used = 1 WHERE invite_id = ? AND used = 0', [inviteId]);
  await pool.execute(
    `INSERT INTO signup_otps (invite_id, name, email, password_hash, otp_hash, expires_at)
     VALUES (?, ?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 5 MINUTE))`,
    [inviteId, name, email, passwordHash, otpHash]
  );
}

async function getLastOtp(inviteId) {
  const [[last]] = await pool.execute(
    `SELECT name, email, password_hash, TIMESTAMPDIFF(SECOND, created_at, NOW()) AS age
     FROM signup_otps WHERE invite_id = ? ORDER BY id DESC LIMIT 1`,
    [inviteId]
  );
  return last || null;
}

async function getActiveOtp(inviteId) {
  const [[row]] = await pool.execute(
    `SELECT id, name, email, password_hash, otp_hash, attempts
     FROM signup_otps
     WHERE invite_id = ? AND used = 0 AND expires_at > NOW()
     ORDER BY id DESC LIMIT 1`,
    [inviteId]
  );
  return row || null;
}

async function incrementOtpAttempts(otpId) {
  await pool.execute('UPDATE signup_otps SET attempts = attempts + 1 WHERE id = ?', [otpId]);
}

async function completeSignupTransaction({ inviteId, otpId, name, email, passwordHash }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Role aur company hamesha locked invite row se aayenge
    const [[fresh]] = await conn.execute(
      `SELECT company_id, role FROM invites
       WHERE id = ? AND status = 'UNUSED' AND expires_at > NOW() FOR UPDATE`,
      [inviteId]
    );
    if (!fresh) {
      await conn.rollback();
      return { ok: false, status: 409, error: 'This ID is no longer valid' };
    }

    const [o] = await conn.execute(
      'UPDATE signup_otps SET used = 1 WHERE id = ? AND used = 0',
      [otpId]
    );
    if (o.affectedRows === 0) {
      await conn.rollback();
      return { ok: false, status: 401, error: 'Code already used' };
    }

    const [u] = await conn.execute(
      'INSERT INTO users (company_id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)',
      [fresh.company_id, name, email, passwordHash, fresh.role]
    );

    await conn.execute(
      "UPDATE invites SET status = 'USED', used_by = ? WHERE id = ?",
      [u.insertId, inviteId]
    );

    await logAudit(conn, {
      companyId: fresh.company_id,
      actorId: u.insertId,
      action: 'SIGNUP_COMPLETED',
      entityType: 'user',
      entityId: u.insertId,
      data: { role: fresh.role, invite_id: inviteId }
    });

    await conn.commit();
    return { ok: true, userId: u.insertId };
  } catch (e) {
    await conn.rollback();
    if (e.code === 'ER_DUP_ENTRY') {
      return { ok: false, status: 409, error: 'This email is already registered' };
    }
    if (String(e.message).startsWith('AUDIT_TAMPERED')) {
      return { ok: false, status: 503, error: 'System locked: audit tamper detected' };
    }
    throw e;
  } finally {
    conn.release();
  }
}

async function cleanupOldPendingSignups() {
  await pool.execute('DELETE FROM signup_otps WHERE created_at < NOW() - INTERVAL 1 DAY');
}

module.exports = {
  findValidInviteByHash,
  findValidInviteById,
  isEmailTaken,
  countRecentOtps,
  saveNewOtp,
  getLastOtp,
  getActiveOtp,
  incrementOtpAttempts,
  completeSignupTransaction,
  cleanupOldPendingSignups
};