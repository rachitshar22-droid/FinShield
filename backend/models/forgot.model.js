const bcrypt = require('bcrypt');
const pool = require('../config/db'); 
const { logAudit } = require('./audit.model');

const COOLDOWN_SEC = 30;
const MAX_SENDS_PER_HOUR = 5;

async function findUserByEmail(email) {
  const [[u]] = await pool.execute(
    'SELECT id, company_id, email, role FROM users WHERE email = ?',
    [email]
  );
  return u || null;
}

async function canSendReset(userId) {
  const [[s]] = await pool.execute(
    `SELECT COALESCE(SUM(sends), 0) AS total,
            COALESCE(MIN(TIMESTAMPDIFF(SECOND, last_sent_at, NOW())), 999999) AS since
     FROM password_resets
     WHERE user_id = ? AND created_at > NOW() - INTERVAL 1 HOUR`,
    [userId]
  );
  return Number(s.total) < MAX_SENDS_PER_HOUR && Number(s.since) >= COOLDOWN_SEC;
}

async function recordAdminResetAttempt(rid, userId) {
  await pool.execute(
    `INSERT INTO password_resets (request_id, user_id, otp_hash, status, otp_expires_at)
     VALUES (?, ?, ?, 'CANCELLED', NOW())`,
    [rid, userId, '0'.repeat(64)]
  );
}

async function createPendingReset({ rid, userId, otpHash }) {
  await pool.execute(
    "UPDATE password_resets SET status = 'CANCELLED' WHERE user_id = ? AND status IN ('PENDING','VERIFIED')",
    [userId]
  );
  await pool.execute(
    `INSERT INTO password_resets (request_id, user_id, otp_hash, otp_expires_at)
     VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL 5 MINUTE))`,
    [rid, userId, otpHash]
  );
}

async function findPendingResetForResend(rid) {
  const [[row]] = await pool.execute(
    `SELECT pr.id, pr.user_id, u.email
     FROM password_resets pr
     JOIN users u ON u.id = pr.user_id
     WHERE pr.request_id = ? AND pr.status = 'PENDING'`,
    [rid]
  );
  return row || null;
}

async function updateResentOtp({ resetId, otpHash }) {
  await pool.execute(
    `UPDATE password_resets
     SET otp_hash = ?, attempts = 0, sends = sends + 1, last_sent_at = NOW(),
         otp_expires_at = DATE_ADD(NOW(), INTERVAL 5 MINUTE)
     WHERE id = ?`,
    [otpHash, resetId]
  );
}

async function findActivePendingReset(rid) {
  const [[row]] = await pool.execute(
    `SELECT id, otp_hash, attempts
     FROM password_resets
     WHERE request_id = ? AND status = 'PENDING' AND otp_expires_at > NOW()`,
    [rid]
  );
  return row || null;
}

async function recordFailedOtpAttempt(resetId, currentAttempts) {
  await pool.execute('UPDATE password_resets SET attempts = attempts + 1 WHERE id = ?', [resetId]);
  if (currentAttempts + 1 >= 3) {
    await pool.execute("UPDATE password_resets SET status = 'CANCELLED' WHERE id = ?", [resetId]);
  }
}

async function markResetVerified(resetId) {
  const [r] = await pool.execute(
    `UPDATE password_resets
     SET status = 'VERIFIED', grant_expires_at = DATE_ADD(NOW(), INTERVAL 10 MINUTE)
     WHERE id = ? AND status = 'PENDING'`,
    [resetId]
  );
  return r.affectedRows > 0;
}

async function resetPasswordTransaction({ rid, newPassword }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [[row]] = await conn.execute(
      `SELECT pr.id, pr.user_id, u.company_id, u.email, u.password_hash, u.role
       FROM password_resets pr
       JOIN users u ON u.id = pr.user_id
       WHERE pr.request_id = ? AND pr.status = 'VERIFIED' AND pr.grant_expires_at > NOW()
       FOR UPDATE`,
      [rid]
    );

    if (!row || row.role === 'ADMIN') {
      await conn.rollback();
      return { ok: false, status: 401, error: 'Session expired, start again' };
    }

    if (await bcrypt.compare(newPassword, row.password_hash)) {
      await conn.rollback();
      return { ok: false, status: 400, error: 'New password must be different from the old one' };
    }

    const local = row.email.split('@')[0].toLowerCase();
    if (local.length >= 4 && newPassword.toLowerCase().includes(local)) {
      await conn.rollback();
      return { ok: false, status: 400, error: 'Password must not contain your email name' };
    }

    const hash = await bcrypt.hash(newPassword, 12);
    await conn.execute('UPDATE users SET password_hash = ? WHERE id = ?', [hash, row.user_id]);
    await conn.execute("UPDATE password_resets SET status = 'USED' WHERE id = ?", [row.id]);
    await conn.execute(
      "UPDATE password_resets SET status = 'CANCELLED' WHERE user_id = ? AND status IN ('PENDING','VERIFIED')",
      [row.user_id]
    );
    await conn.execute('DELETE FROM refresh_tokens WHERE user_id = ?', [row.user_id]);

    await logAudit(conn, {
      companyId: row.company_id,
      actorId: row.user_id,
      action: 'PASSWORD_RESET_DONE',
      entityType: 'user',
      entityId: row.user_id
    });

    await conn.commit();
    return { ok: true, email: row.email };
  } catch (e) {
    await conn.rollback();
    if (String(e.message).startsWith('AUDIT_TAMPERED')) {
      return { ok: false, status: 503, error: 'System locked: audit tamper detected' };
    }
    throw e;
  } finally {
    conn.release();
  }
}

module.exports = {
  COOLDOWN_SEC,
  findUserByEmail,
  canSendReset,
  recordAdminResetAttempt,
  createPendingReset,
  findPendingResetForResend,
  updateResentOtp,
  findActivePendingReset,
  recordFailedOtpAttempt,
  markResetVerified,
  resetPasswordTransaction
};