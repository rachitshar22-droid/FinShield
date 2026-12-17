const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { sendMail } = require('./mail');

const getForgotSecret = () => `${process.env.JWT_SECRET}|forgot`;

const forgotCookieOpts = () => ({
  httpOnly: true,
  sameSite: 'strict',
  path: '/auth/forgot',
  secure: process.env.NODE_ENV === 'production',
  maxAge: 20 * 60 * 1000
});

function newRid() {
  return crypto.randomBytes(16).toString('hex');
}

function newOtpCode() {
  return String(crypto.randomInt(100000, 1000000));
}

function resetOtpHash(rid, otp) {
  return crypto
    .createHmac('sha256', process.env.OTP_SECRET)
    .update(`RESET|${rid}|${otp}`)
    .digest('hex');
}

function safeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signRid(rid) {
  return jwt.sign({ rid, purpose: 'forgot' }, getForgotSecret(), { expiresIn: '20m' });
}

function readRid(req) {
  try {
    const p = jwt.verify(req.cookies.forgot, getForgotSecret(), { algorithms: ['HS256'] });
    return p.purpose === 'forgot' && /^[0-9a-f]{32}$/.test(p.rid) ? p.rid : null;
  } catch {
    return null;
  }
}

const sendResetCodeMail = (to, code) =>
  sendMail({
    to,
    subject: 'FinShield password reset code',
    html:
      `<p>Your password reset code: <b>${code}</b>. Valid for 5 minutes.<br>` +
      `If you did not request this, ignore this email. Your password is safe.</p>`
  });

const sendAdminResetNoticeMail = (to) =>
  sendMail({
    to,
    subject: 'FinShield admin password reset request',
    html:
      '<p>A password reset was requested for your admin account. Admin passwords can only be ' +
      'reset manually on the server. If this was not you, ignore this email.</p>'
  });

const sendPasswordChangedMail = (to) =>
  sendMail({
    to,
    subject: 'Your FinShield password was changed',
    html:
      `<p>Your password was changed on ${new Date().toUTCString()}. You were logged out of all devices.<br>` +
      `If this was not you, contact your admin immediately.</p>`
  });

module.exports = {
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
};