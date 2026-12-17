const router = require('express').Router();
const validate = require('../middlewares/validate');
const { forgotStartLimiter, forgotStepLimiter } = require('../middlewares/rateLimiter');
const {
  forgotEmailSchema,
  forgotOtpSchema,
  forgotResetSchema
} = require('../schemas/forgot.schema');
const forgotController = require('../controllers/forgot.controller');

router.post('/start', forgotStartLimiter, validate(forgotEmailSchema), forgotController.start);
router.post('/resend', forgotStepLimiter, forgotController.resend);
router.post('/verify', forgotStepLimiter, validate(forgotOtpSchema), forgotController.verify);
router.post('/reset', forgotStepLimiter, validate(forgotResetSchema), forgotController.reset);

module.exports = router;