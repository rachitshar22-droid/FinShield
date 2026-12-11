const walletModel = require('../models/wallet.model')

async function topup(req, res) {
    try {
        const amountPaise = Math.round(req.body.amount * 100)
        const result = await walletModel.topupWallet({
            companyId: req.user.companyId,
            actorId: req.user.id,
            amountPaise
        })

        if (!result.ok) {
            return res.status(result.status).json({ error: result.error })
        }
        return res.json({ ok: true })
    } catch (e) {
        console.error(e)
        return res.status(500).json({ error: 'Server error' })
    }
}

async function balance(req,res) {
    try{
        const balancePaise=await walletModel.getBalance(req.user.companyId)
        return res.json({balancePaise})
    }catch(e){
        console.error(e)
        returnres.status(500).json({error:'Server error'})
    }
}

module.exports = { topup , balance}