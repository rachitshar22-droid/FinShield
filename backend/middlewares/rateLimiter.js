const rateLimit = require('express-rate-limit')

const globalLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 100
})

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    message: { error: 'Too many attempts, try later' }
})
const signupLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: { error: 'Too many attempts, try later' }
});

const signupCodeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { error: 'Too many attempts, try later' }
});

const forgotStartLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: { error: 'Too many attempts, try later' }
});

const forgotStepLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: 'Too many attempts, try later' }
});

const paymentCreateLimiter=rateLimit({
  windowMs:60*60*1000,
  max:10,
  keyGenerator:(req)=>`u${req.user.id}`,
  message:{error:'Too many top-up attempts,try later'}
})

module.exports = { globalLimiter, loginLimiter,signupLimiter,signupCodeLimiter,forgotStartLimiter,forgotStepLimiter,paymentCreateLimiter}