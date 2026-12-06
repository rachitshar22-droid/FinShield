const billModel = require('../models/bill.model')
const otpModel=require('../models/otp.model')
const authModel=require('../models/auth.model')
const {generateOtp,hmac,verifyOtpHash,sendOtpMail}=require('../utils/otp')

async function createBill(req, res) {
    const { vendor, billNo, amount } = req.body
    const amountPaise = Math.round(amount * 100)

    try {
        const billId = await billModel.createBill({
            companyId: req.user.companyId,
            submittedBy: req.user.id,
            vendor,
            billNo,
            amountPaise
        })
        return res.status(201).json({ ok: true, billId })
    } catch (e) {
        if (e.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ error: 'Duplicate bill' })
        }
        console.error(e)
        return res.status(500).json({ error: 'Server error' })
    }
}

async function approveBill(req, res) {
    try {
        const {billId,otp}=req.body
        //Step A: pre-check(bina lock)
        const pre=await billModel.findBillById(billId)
        if(!pre||pre.company_id!==req.user.companyId){
            return res.status(404).json({error:'Bill not found'})
        }
        if(pre.submittedBy===req.user.id){
            return res.status(403).json({error:'Maker cannot approve their own bill'})
        }
        if(pre.status!=='PENDING'){
            return res.status(409).json({error:'Bill not payable'})
        }
        //Step B:risk check+ OTp gate
        const flags = await billModel.getRiskFlags(pre)
        if (flags.length > 0) {
            if (!otp) {
                const recentCount = await otpModel.countRecentOtps(req.user.id, billId)
                if (recentCount >= 3) {
                    return res.status(429).json({ error: 'Too many OTP requests' })
                }

                const code = generateOtp()
                await otpModel.invalidateUnusedOtps(req.user.id, billId)
                await otpModel.createOtp(req.user.id, billId, hmac(req.user.id, billId, code))

                const me = await authModel.findUserById(req.user.id)
                if (!me || !me.email) {
                    return res.status(401).json({ error: 'User email not found' })
                }

                try {
                    await sendOtpMail(me.email, code, billId)
                } catch (mailErr) {
                    console.error('OTP MAIL ERROR:', mailErr)
                    return res.status(502).json({ error: 'Could not send OTP' })
                }

                return res.status(202).json({ otpRequired: true, reasons: flags })
            }

            const row = await otpModel.findLatestActiveOtp(req.user.id, billId)
            if (!row) {
                return res.status(401).json({ error: 'OTP expired or not requested' })
            }
            if (row.attempts >= 3) {
                return res.status(429).json({ error: 'Too many wrong attempts, request new OTP' })
            }

            const good = verifyOtpHash(req.user.id, billId, otp, row.otp_hash)
            if (!good) {
                await otpModel.incrementOtpAttempts(row.id)
                return res.status(401).json({ error: 'Wrong OTP' })
            }

            const affectedRows = await otpModel.markOtpUsed(row.id)
            if (affectedRows === 0) {
                return res.status(401).json({ error: 'OTP already used' })
            }
        }
        //Step C: transaction(lock+ hourly limit + pay)
        const result = await billModel.approveAndPayBill({
            billId: req.body.billId,
            userId: req.user.id,
            companyId: req.user.companyId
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

module.exports = { createBill, approveBill }