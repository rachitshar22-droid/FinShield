const forgotModel = require('../models/forgot.model');
const { logAuditStandalone } = require('../models/audit.model');
const {
  forgotCookieOpts,
  newRid,
  newOtpCode,
  resetOtpHash,
  safeEqualHex,
  signRid,
  readRid,
  sendResetCodeMail,
  sendAdminResetNoticeMail,
  sendPasswordChangedMail
} = require('../utils/forgot');

const GENERIC = { ok: true, resendAfter: forgotModel.COOLDOWN_SEC };

// Background worker (await nahi hota taaki response time se email leak na ho)
async function handleResetRequestInBackground(u, rid) {
  if (!(await forgotModel.canSendReset(u.id))) return;

  if (u.role === 'ADMIN') {
    await forgotModel.recordAdminResetAttempt(rid, u.id);
    await sendAdminResetNoticeMail(u.email);
    return;
  }

  const code = newOtpCode();
  await forgotModel.createPendingReset({
    rid,
    userId: u.id,
    otpHash: resetOtpHash(rid, code)
  });

  if (process.env.NODE_ENV !== 'production') console.log('DEV RESET OTP:', code);

  await sendResetCodeMail(u.email, code);
  logAuditStandalone({
    companyId: u.company_id,
    actorId: u.id,
    action: 'PASSWORD_RESET_REQUESTED',
    entityType: 'user',
    entityId: u.id
  }).catch(console.error);
}

// Screen 1: Email submit
async function start(req, res) {
  try {
    const email = req.body.email.trim().toLowerCase();
    const rid = newRid(); // user exist na kare tab bhi cookie set hoti hai
    const u = await forgotModel.findUserByEmail(email);

    if (u) {
      handleResetRequestInBackground(u, rid).catch(console.error);
    }

    res.cookie('forgot', signRid(rid), forgotCookieOpts());
    return res.json(GENERIC);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Server error' });
  }
}

// Screen 2: Resend code
async function resend(req, res) {
  try {
    const rid = readRid(req);
    if (rid) {
      const row = await forgotModel.findPendingResetForResend(rid);
      if (row && (await forgotModel.canSendReset(row.user_id))) {
        const code = newOtpCode();
        await forgotModel.updateResentOtp({
          resetId: row.id,
          otpHash: resetOtpHash(rid, code)
        });
        if (process.env.NODE_ENV !== 'production') console.log('DEV RESET OTP:', code);
        sendResetCodeMail(row.email, code).catch(console.error);
      }
    }
    return res.json(GENERIC); // hamesha same response
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Server error' });
  }
}

// Screen 2: Verify 6-digit code
async function verify(req, res) {
  const fail = () => res.status(401).json({ error: 'Invalid or expired code' });
  try {
    const rid = readRid(req);
    if (!rid) return fail();

    const row = await forgotModel.findActivePendingReset(rid);

    // Row na ho tab bhi constant-time compare chalta hai
    const expected = row ? row.otp_hash : '0'.repeat(64);
    const good = safeEqualHex(resetOtpHash(rid, req.body.otp), expected);

    if (!row || row.attempts >= 3) return fail();

    if (!good) {
      await forgotModel.recordFailedOtpAttempt(row.id, row.attempts);
      return fail();
    }

    const verified = await forgotModel.markResetVerified(row.id);
    if (!verified) return fail();

    return res.json({ ok: true });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Server error' });
  }
}

// Screen 3: Set new password
async function reset(req, res) {
  try {
    const rid = readRid(req);
    if (!rid) return res.status(401).json({ error: 'Session expired, start again' });

    const result = await forgotModel.resetPasswordTransaction({
      rid,
      newPassword: req.body.password
    });

    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }

    res.clearCookie('forgot', { path: '/auth/forgot' });
    sendPasswordChangedMail(result.email).catch(console.error);
    return res.json({ ok: true });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Server error' });
  }
}

module.exports = { start, resend, verify, reset };