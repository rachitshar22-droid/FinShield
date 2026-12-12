const router = require('express').Router();
const validate = require('../middlewares/validate');
const { signupLimiter, signupCodeLimiter } = require('../middlewares/rateLimiter');
const { codeSchema, startSchema, otpSchema } = require('../schemas/signup.schema');
const signupController = require('../controllers/signup.controller');

router.use(signupLimiter);

router.post('/check-code', signupCodeLimiter, validate(codeSchema), signupController.checkCode);
router.post('/start', validate(startSchema), signupController.start);
router.post('/resend', signupController.resend);
router.post('/verify', validate(otpSchema), signupController.verify);

module.exports = router;