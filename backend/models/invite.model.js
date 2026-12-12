const pool = require('../config/db'); 
const { logAudit } = require('./audit.model');

async function countRecentInvites(userId) {
  const [[c]] = await pool.execute(
    'SELECT COUNT(*) AS n FROM invites WHERE created_by = ? AND created_at > NOW() - INTERVAL 1 HOUR',
    [userId]
  );
  return Number(c.n);
}

async function createInviteTransaction({ companyId, codeHash, role, name, email, createdBy, expiresInHours }) {
  const hours = Number(expiresInHours);
  if (!Number.isInteger(hours) || hours < 1 || hours > 168) {
    throw new Error('Invalid expiry hours');
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [r] = await conn.execute(
      `INSERT INTO invites (company_id, code_hash, role, full_name, email, created_by, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL ${hours} HOUR))`,
      [companyId, codeHash, role, name ?? null, email ?? null, createdBy]
    );

    await logAudit(conn, {
      companyId,
      actorId: createdBy,
      action: 'INVITE_CREATED',
      entityType: 'invite',
      entityId: r.insertId,
      data: { role, email_bound: !!email }
    });

    await conn.commit();
    return { ok: true, id: r.insertId };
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

async function listInvites(companyId) {
  const [rows] = await pool.execute(
    `SELECT i.id, i.role, i.full_name, i.email, i.status, i.expires_at, i.created_at, u.name AS used_by_name
     FROM invites i LEFT JOIN users u ON u.id = i.used_by
     WHERE i.company_id = ? ORDER BY i.id DESC LIMIT 100`,
    [companyId]
  );
  return rows;
}

async function revokeInvite({ inviteId, companyId }) {
  const [r] = await pool.execute(
    "UPDATE invites SET status = 'REVOKED' WHERE id = ? AND company_id = ? AND status = 'UNUSED'",
    [inviteId, companyId]
  );
  return r.affectedRows > 0;
}

module.exports = {
  countRecentInvites,
  createInviteTransaction,
  listInvites,
  revokeInvite
};