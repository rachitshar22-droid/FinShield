const pool = require('../config/db')
const { logAudit, isFrozen } = require('./audit.model')

async function topupWallet({ companyId, actorId, amountPaise }) {
    if (isFrozen(companyId)) {
        return { ok: false, status: 503, error: 'System locked: audit tamper detected' }
    }

    const conn = await pool.getConnection()
    try {
        await conn.beginTransaction()

        const [result] = await conn.execute(
            'UPDATE wallets SET balance_money = balance_money + ? WHERE company_id = ?',
            [amountPaise, companyId]
        )
        if (result.affectedRows === 0) {
            await conn.rollback()
            return { ok: false, status: 404, error: 'Wallet not found' }
        }

        await logAudit(conn, {
            companyId,
            actorId,
            action: 'WALLET_TOPUP',
            entityType: 'wallet',
            data: { amount_paise: amountPaise }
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

async function getBalance(companyId) {
    const [[w]]=await pool.execute(
        'SELECT balance_money FROM wallets WHERE company_id=?',
        [companyId]
    )
    return w ? Number(w.balance_money):0
}

module.exports = { topupWallet,getBalance}