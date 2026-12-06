const walletModel = require('../models/wallet.model')

async function topup(req, res) {
    try {
        const amountPaise = Math.round(req.body.amount * 100)
        const affectedRows = await walletModel.topupWallet(req.user.companyId, amountPaise)

        if (affectedRows === 0) {
            return res.status(404).json({ error: 'Wallet not found' })
        }
        return res.json({ ok: true })
    } catch (e) {
        console.error(e)
        return res.status(500).json({ error: 'Server error' })
    }
}

module.exports = { topup }