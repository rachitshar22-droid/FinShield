const billModel = require('../models/bill.model')
const otpModel = require('../models/otp.model')
const authModel = require('../models/auth.model')
const { logAuditStandalone } = require('../models/audit.model')
const { generateOtp, hmac, verifyOtpHash, sendOtpMail } = require('../utils/otp')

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

        await logAuditStandalone({
            companyId: req.user.companyId,
            actorId: req.user.id,
            action: 'BILL_CREATED',
            entityType: 'bill',
            entityId: billId,
            data: { vendor, bill_no: billNo, amount_paise: amountPaise }
        })

        return res.status(201).json({ ok: true, billId })
    } catch (e) {
        if (e.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ error: 'Duplicate bill' })
        }
        if (e.message && e.message.startsWith('AUDIT_TAMPERED')) {
            return res.status(503).json({ error: 'System locked: audit tamper detected' })
        }
        console.error(e)
        return res.status(500).json({ error: 'Server error' })
    }
}

async function approveBill(req, res) {
    try {
        const { billId, otp } = req.body

        // Step A: pre-check (bina lock)
        const pre = await billModel.findBillById(billId)
        if (!pre || pre.company_id !== req.user.companyId) {
            return res.status(404).json({ error: 'Bill not found' })
        }
        if (pre.submitted_by === req.user.id) {
            return res.status(403).json({ error: 'Maker cannot approve own bill' })
        }
        if (pre.status !== 'PENDING') {
            return res.status(409).json({ error: 'Bill not payable' })
        }

        // Step B: risk check + OTP gate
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

                await logAuditStandalone({
                    companyId: req.user.companyId,
                    actorId: req.user.id,
                    action: 'OTP_SENT',
                    entityType: 'bill',
                    entityId: billId,
                    data: { reasons: flags }
                })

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
                await logAuditStandalone({
                    companyId: req.user.companyId,
                    actorId: req.user.id,
                    action: 'OTP_WRONG',
                    entityType: 'bill',
                    entityId: billId,
                    data: { attempts: row.attempts + 1 }
                })
                return res.status(401).json({ error: 'Wrong OTP' })
            }

            const affectedRows = await otpModel.markOtpUsed(row.id)
            if (affectedRows === 0) {
                return res.status(401).json({ error: 'OTP already used' })
            }
        }

        // Step C: transaction (lock + hourly limit + pay + audit)
        const result = await billModel.approveAndPayBill({
            billId,
            userId: req.user.id,
            companyId: req.user.companyId
        })

        if (!result.ok) {
            if (result.status === 429) {
                await logAuditStandalone({
                    companyId: req.user.companyId,
                    actorId: req.user.id,
                    action: 'PAYMENT_BLOCKED_HOURLY_LIMIT',
                    entityType: 'bill',
                    entityId: billId,
                    data: { amount_paise: Number(pre.amount_money) }
                })
            }
            return res.status(result.status).json({ error: result.error })
        }

        return res.json({ ok: true })
    } catch (e) {
        if (e.message && e.message.startsWith('AUDIT_TAMPERED')) {
            return res.status(503).json({ error: 'System locked: audit tamper detected' })
        }
        console.error(e)
        return res.status(500).json({ error: 'Server error' })
    }
}

async function listBills(req, res) {
    try {
        const rows = await billModel.listBills({
            companyId: req.user.companyId,
            role: req.user.role,
            userId: req.user.id
        })
        return res.json(rows)
    } catch (e) {
        console.error(e)
        return res.status(500).json({ error: 'Server error' })
    }
}

async function reject(req, res) {
  try {
    const result = await billModel.rejectBillTransaction({
      billId: req.body.billId,
      reason: req.body.reason,
      companyId: req.user.companyId,
      actorId: req.user.id
    });

    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }

    return res.json({ ok: true });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Server error' });
  }
}

async function resubmit(req, res) {
  try {
    const result = await billModel.resubmitBillTransaction({
      billId: req.body.billId,
      vendor: req.body.vendor,
      billNo: req.body.billNo,
      amount: req.body.amount,
      note: req.body.note,
      companyId: req.user.companyId,
      actorId: req.user.id
    });

    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }

    return res.json({ ok: true, attempt: result.attempt });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Server error' });
  }
}

async function history(req, res) {
  try {
    const rows = await billModel.getBillHistory({
      billId: req.body.billId,
      companyId: req.user.companyId,
      role: req.user.role,
      userId: req.user.id
    });

    if (rows === null) {
      return res.status(404).json({ error: 'Bill not found' });
    }

    return res.json(rows);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Server error' });
  }
}



module.exports = { createBill, approveBill,listBills,reject,resubmit,history}