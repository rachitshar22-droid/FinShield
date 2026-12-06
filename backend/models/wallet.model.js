const pool = require('../config/db')

async function topupWallet(companyId, amountPaise) {
    const [result] = await pool.execute(
        'UPDATE wallets SET balance_money = balance_money + ? WHERE company_id = ?',
        [amountPaise, companyId]
    )
    return result.affectedRows
}

module.exports = { topupWallet }