const crypto = require('crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const signupModel = require('../models/signup.model');
const invite = require('../utils/inviteCode');
const { sendMail } = require('../utils/mail');

const COOLDOWN_SEC = 30;
const getSignupSecret = () => `${process.env.JWT_SECRET}|signup`;

const cookieOpts = () => ({
  httpOnly: true,
  sameSite: 'strict',
  path: '/auth/signup',
  secure: process.env.NODE_ENV === 'production',
  maxAge: 15 * 60 * 1000
});

async function getInviteFromCookie(req) {
  try {
    const p = jwt.verify(req.cookies.signup, getSignupSecret(), { algorithms: ['HS256'] });
    if (p.purpose !== 'signup') return null;
    return await signupModel.findValidInviteById(p.inviteId);
  } catch {
    return null;
  }
}

async function issueOtp(inv, { name, email, passwordHash }) {
  const recentCount = await signupModel.countRecentOtps(inv.id);
  if (recentCount >= 5) {
    return { ok: false, status: 429, error: 'Too many codes requested, try after an hour' };
  }

  const code = String(crypto.randomInt(100000, 1000000));
  await signupModel.saveNewOtp({
    inviteId: inv.id,
    name,
    email,
    passwordHash,
    otpHash: invite.signupOtpHash(inv.id, code)
  });

  if (process.env.NODE_ENV !== 'production') console.log('DEV SIGNUP OTP:', code);

  try {
    await sendMail({
      to: email,
      subject: 'FinShield signup code',
      html: `<p>Your signup code: <b>${code}</b>. Valid for 5 minutes. Do not share it.</p>`
    });
  } catch (e) {
    if (process.env.NODE_ENV === 'production') {
      return { ok: false, status: 502, error: 'Could not send code' };
    }
    console.warn('Mail failed in dev, use DEV SIGNUP OTP above');
  }

  return { ok: true };
}

// Screen 1: Company ID check
async function checkCode(req, res) {
  try {
    const cleanCode = req.body.code.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const inv = await signupModel.findValidInviteByHash(invite.hash(cleanCode));

    if (!inv) return res.status(404).json({ error: 'Invalid or expired ID' });

    const token = jwt.sign({ inviteId: inv.id, purpose: 'signup' }, getSignupSecret(), {
      expiresIn: '15m'
    });
    res.cookie('signup', token, cookieOpts());

    return res.json({
      companyName: inv.company_name,
      role: inv.role,
      name: inv.full_name,
      email: inv.email
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Server error' });
  }
}

// Screen 2: Details + Send OTP
async function start(req, res) {
  try {
    const inv = await getInviteFromCookie(req);
    if (!inv) return res.status(401).json({ error: 'Session expired, enter your ID again' });

    const name = inv.full_name || req.body.name.trim();
    const email = req.body.email.trim().toLowerCase();

    if (inv.email && inv.email.toLowerCase() !== email) {
      return res.status(400).json({ error: 'Use the email registered by your company' });
    }

    if (await signupModel.isEmailTaken(email)) {
      return res.status(409).json({ error: 'This email is already registered' });
    }

    const passwordHash = await bcrypt.hash(req.body.password, 12);
    const r = await issueOtp(inv, { name, email, passwordHash });
    if (!r.ok) return res.status(r.status).json({ error: r.error });

    return res.status(202).json({ ok: true, email, resendAfter: COOLDOWN_SEC });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Server error' });
  }
}

// Screen 3: Resend OTP
async function resend(req, res) {
  try {
    const inv = await getInviteFromCookie(req);
    if (!inv) return res.status(401).json({ error: 'Session expired, enter your ID again' });

    const last = await signupModel.getLastOtp(inv.id);
    if (!last || Number(last.age) > 1800) {
      return res.status(401).json({ error: 'Session expired, fill your details again' });
    }

    const age = Number(last.age);
    if (age < COOLDOWN_SEC) {
      return res.status(429).json({ error: 'Please wait', retryAfter: COOLDOWN_SEC - age });
    }

    const r = await issueOtp(inv, {
      name: last.name,
      email: last.email,
      passwordHash: last.password_hash
    });
    if (!r.ok) return res.status(r.status).json({ error: r.error });

    return res.json({ ok: true, resendAfter: COOLDOWN_SEC });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Server error' });
  }
}

// Screen 4: Verify OTP & Create Account
async function verify(req, res) {
  try {
    const inv = await getInviteFromCookie(req);
    if (!inv) return res.status(401).json({ error: 'Session expired, enter your ID again' });

    const row = await signupModel.getActiveOtp(inv.id);
    if (!row) return res.status(401).json({ error: 'Code expired, request a new one' });
    if (row.attempts >= 3) {
      return res.status(429).json({ error: 'Too many wrong attempts, request a new code' });
    }

    const expectedHash = invite.signupOtpHash(inv.id, req.body.otp);
    if (!invite.safeEqualHex(expectedHash, row.otp_hash)) {
      await signupModel.incrementOtpAttempts(row.id);
      return res.status(401).json({ error: 'Wrong code', attemptsLeft: 2 - row.attempts });
    }

    const result = await signupModel.completeSignupTransaction({
      inviteId: inv.id,
      otpId: row.id,
      name: row.name,
      email: row.email,
      passwordHash: row.password_hash
    });

    if (!result.ok) return res.status(result.status).json({ error: result.error });

    res.clearCookie('signup', { path: '/auth/signup' });
    return res.status(201).json({ ok: true });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Server error' });
  }
}

module.exports = { checkCode, start, resend, verify };