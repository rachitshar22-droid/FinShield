const pool = require('../config/db')
const { logAudit, isFrozen } = require('./audit.model')

const OTP_LIMIT = Number(process.env.OTP_THRESHOLD_PAISE || 5000000)
const HOURLY_LIMIT = Number(process.env.HOURLY_LIMIT_PAISE || 10000000)

async function createBill({ companyId, submittedBy, vendor, billNo, amountPaise }) {
    const [result] = await pool.execute(
        'INSERT INTO bills (company_id, submitted_by, vendor, bill_no, amount_money) VALUES (?, ?, ?, ?, ?)',
        [companyId, submittedBy, vendor, billNo, amountPaise]
    )
    return result.insertId
}

async function findBillById(billId) {
    const [[bill]] = await pool.execute(
        'SELECT id,company_id,submitted_by,vendor,amount_money,status FROM bills WHERE id=?',
        [billId]
    )
    return bill
}

async function getRiskFlags(bill) {
    const amt = Number(bill.amount_money)
    const flags = []
    if (amt > OTP_LIMIT) flags.push('Large amount')

    const [[v]] = await pool.execute(
        `SELECT COALESCE(SUM(created_at >= NOW() - INTERVAL 30 DAY), 0) AS recent,
                COALESCE(SUM(created_at <  NOW() - INTERVAL 30 DAY), 0) AS prev
         FROM bills
         WHERE company_id = ? AND vendor = ? AND status <> 'REJECTED'
           AND created_at >= NOW() - INTERVAL 60 DAY`,
        [bill.company_id, bill.vendor]
    )
    const recent = Number(v.recent)
    const prev = Number(v.prev)
    if (recent >= 3 && recent >= 3 * Math.max(prev, 1)) {
        flags.push(`Bill spike: ${recent} this month vs ${prev} last month`)
    }

    const [[a]] = await pool.execute(
        `SELECT COUNT(*) AS n, AVG(amount_money) AS avg_amt FROM bills
         WHERE company_id = ? AND vendor = ? AND status = 'PAID'
           AND created_at >= NOW() - INTERVAL 90 DAY`,
        [bill.company_id, bill.vendor]
    )
    if (Number(a.n) >= 3 && amt > 3 * Number(a.avg_amt)) {
        flags.push('Amount 3x above vendor average')
    }

    const [[d]] = await pool.execute(
        `SELECT COUNT(*) AS n FROM bills
         WHERE company_id = ? AND vendor = ? AND amount_money = ? AND id <> ?
           AND status <> 'REJECTED' AND created_at >= NOW() - INTERVAL 7 DAY`,
        [bill.company_id, bill.vendor, amt, bill.id]
    )
    if (Number(d.n) > 0) flags.push('Same vendor and amount in last 7 days')

    return flags

}



async function approveAndPayBill({ billId, userId, companyId }) {
    if (isFrozen(companyId)) {
        return { ok: false, status: 503, error: 'System locked: audit tamper detected' }
    }

    const conn = await pool.getConnection()
    try {
        await conn.beginTransaction()

        const [[bill]] = await conn.execute(
            'SELECT company_id, submitted_by, amount_money, status FROM bills WHERE id = ? FOR UPDATE',
            [billId]
        )

        if (!bill || bill.company_id !== companyId) {
            await conn.rollback()
            return { ok: false, status: 404, error: 'Bill not found' }
        }
        if (bill.status !== 'PENDING') {
            await conn.rollback()
            return { ok: false, status: 409, error: 'Bill not payable' }
        }
        if (bill.submitted_by === userId) {
            await conn.rollback()
            return { ok: false, status: 403, error: 'Maker cannot approve own bill' }
        }

        const amt = Number(bill.amount_money)

        const [[wallet]] = await conn.execute(
            'SELECT id, balance_money FROM wallets WHERE company_id = ? FOR UPDATE',
            [bill.company_id]
        )
        if (!wallet) {
            await conn.rollback()
            return { ok: false, status: 404, error: 'Wallet not found' }
        }
        if (Number(wallet.balance_money) < amt) {
            await conn.rollback()
            return { ok: false, status: 402, error: 'Insufficient balance' }
        }

        const [[h]] = await conn.execute(
            'SELECT COALESCE(SUM(amount_money), 0) AS paid FROM transactions WHERE wallet_id = ? AND created_at > NOW() - INTERVAL 1 HOUR',
            [wallet.id]
        )
        if (Number(h.paid) + amt > HOURLY_LIMIT) {
            await conn.rollback()
            return { ok: false, status: 429, error: 'Hourly payout limit reached' }
        }

        await conn.execute(
            'UPDATE wallets SET balance_money = balance_money - ? WHERE id = ?',
            [amt, wallet.id]
        )
        await conn.execute(
            'INSERT INTO transactions (wallet_id, bill_id, amount_money) VALUES (?, ?, ?)',
            [wallet.id, billId, amt]
        )
        await conn.execute(
            "UPDATE bills SET status = 'PAID' WHERE id = ?",
            [billId]
        )

        await logAudit(conn, {
            companyId: bill.company_id,
            actorId: userId,
            action: 'BILL_PAID',
            entityType: 'bill',
            entityId: billId,
            data: { amount_paise: amt, wallet_id: wallet.id }
        })

        await conn.commit()
        return { ok: true }
    } catch (e) {
        await conn.rollback()
        if (e.message && e.message.startsWith('AUDIT_TAMPERED')) {
            return { ok: false, status: 503, error: 'System locked: audit tamper detected' }
        }
        throw e
    } finally {
        conn.release()
    }
}

const MAX_RESUBMITS = 3;


async function listBills({ companyId, role, userId }) {
  const [rows] = await pool.execute(
    `SELECT b.id, b.vendor, b.bill_no, b.amount_money, b.status, b.created_at,
            b.submitted_by, u.name AS submitted_by_name,
            b.resubmit_count, b.maker_note,
            b.rejection_reason, b.rejected_at, r.name AS rejected_by_name
     FROM bills b
     JOIN users u ON u.id = b.submitted_by
     LEFT JOIN users r ON r.id = b.rejected_by
     WHERE b.company_id = ? AND (? <> 'MAKER' OR b.submitted_by = ?)
     ORDER BY b.id DESC LIMIT 100`,
    [companyId, role, userId]
  );
  return rows.map((r) => ({ ...r, amount_money: Number(r.amount_money) }));
}

async function resubmitBillTransaction({ billId, vendor, billNo, amount, note, companyId, actorId }) {
  const paise = Math.round(amount * 100);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [[b]] = await conn.execute(
      `SELECT company_id, submitted_by, vendor, bill_no, amount_money, status, resubmit_count
       FROM bills WHERE id = ? FOR UPDATE`,
      [billId]
    );

    if (!b || b.company_id !== companyId || b.submitted_by !== actorId) {
      await conn.rollback();
      return { ok: false, status: 404, error: 'Bill not found' };
    }
    if (b.status !== 'REJECTED') {
      await conn.rollback();
      return { ok: false, status: 409, error: 'Only rejected bills can be resubmitted' };
    }
    if (b.resubmit_count >= MAX_RESUBMITS) {
      await conn.rollback();
      return { ok: false, status: 409, error: 'Resubmit limit reached, create a new bill' };
    }

    const attempt = b.resubmit_count + 1;

    await conn.execute(
      `INSERT INTO bill_rejections
         (bill_id, attempt_no, vendor, bill_no, amount_money, rejection_reason, rejected_by, rejected_at, maker_note)
       SELECT id, ?, vendor, bill_no, amount_money, rejection_reason, rejected_by, rejected_at, ?
       FROM bills WHERE id = ?`,
      [attempt, note, billId]
    );

    await conn.execute(
      `UPDATE bills
       SET vendor = ?, bill_no = ?, amount_money = ?, status = 'PENDING',
           resubmit_count = ?, maker_note = ?,
           rejection_reason = NULL, rejected_by = NULL, rejected_at = NULL
       WHERE id = ?`,
      [vendor, billNo, paise, attempt, note, billId]
    );

    await logAudit(conn, {
      companyId,
      actorId,
      action: 'BILL_RESUBMITTED',
      entityType: 'bill',
      entityId: billId,
      data: {
        attempt,
        note,
        old: { vendor: b.vendor, bill_no: b.bill_no, amount_paise: Number(b.amount_money) },
        new: { vendor, bill_no: billNo, amount_paise: paise }
      }
    });

    await conn.commit();
    return { ok: true, attempt };
  } catch (e) {
    await conn.rollback();
    if (e.code === 'ER_DUP_ENTRY') {
      return { ok: false, status: 409, error: 'Duplicate bill' };
    }
    if (String(e.message).startsWith('AUDIT_TAMPERED')) {
      return { ok: false, status: 503, error: 'System locked: audit tamper detected' };
    }
    throw e;
  } finally {
    conn.release();
  }
}

async function getBillHistory({ billId, companyId, role, userId }) {
  const [[b]] = await pool.execute(
    'SELECT company_id, submitted_by FROM bills WHERE id = ?',
    [billId]
  );

  if (!b || b.company_id !== companyId || (role === 'MAKER' && b.submitted_by !== userId)) {
    return null;
  }

  const [rows] = await pool.execute(
    `SELECT h.attempt_no, h.vendor, h.bill_no, h.amount_money, h.rejection_reason,
            h.rejected_at, h.maker_note, h.resubmitted_at, u.name AS rejected_by_name
     FROM bill_rejections h
     JOIN users u ON u.id = h.rejected_by
     WHERE h.bill_id = ?
     ORDER BY h.attempt_no`,
    [billId]
  );

  return rows.map((r) => ({ ...r, amount_money: Number(r.amount_money) }));
}

// module.exports mein resubmitBillTransaction aur getBillHistory add kar de

async function rejectBillTransaction({ billId, reason, companyId, actorId }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [[bill]] = await conn.execute(
      'SELECT company_id, submitted_by, vendor, amount_money, status FROM bills WHERE id = ? FOR UPDATE',
      [billId]
    );

    if (!bill || bill.company_id !== companyId) {
      await conn.rollback();
      return { ok: false, status: 404, error: 'Bill not found' };
    }

    if (bill.submitted_by === actorId) {
      await conn.rollback();
      return { ok: false, status: 403, error: 'Maker cannot review own bill' };
    }

    if (bill.status !== 'PENDING') {
      await conn.rollback();
      return { ok: false, status: 409, error: 'Bill is not pending' };
    }

    await conn.execute(
      `UPDATE bills
       SET status = 'REJECTED', rejection_reason = ?, rejected_by = ?, rejected_at = NOW()
       WHERE id = ?`,
      [reason, actorId, billId]
    );

    // Pending OTP ko turant bekaar karo
    await conn.execute(
      'UPDATE otps SET used = 1 WHERE bill_id = ? AND used = 0',
      [billId]
    );

    await logAudit(conn, {
      companyId,
      actorId,
      action: 'BILL_REJECTED',
      entityType: 'bill',
      entityId: billId,
      data: {
        reason,
        vendor: bill.vendor,
        amount_paise: Number(bill.amount_money)
      }
    });

    await conn.commit();
    return { ok: true };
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

module.exports = { createBill, findBillById, getRiskFlags, approveAndPayBill,listBills ,rejectBillTransaction,resubmitBillTransaction,getBillHistory}