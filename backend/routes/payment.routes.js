const router = require('express').Router();
const auth = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { paymentCreateLimiter } = require('../middlewares/rateLimiter');
const { createOrderSchema, verifyPaymentSchema } = require('../schemas/payment.schema');
const paymentController = require('../controllers/payment.controller');

router.post(
  '/create-order',
  auth(['ADMIN']),
  paymentCreateLimiter,
  validate(createOrderSchema),
  paymentController.createOrder
);

router.post(
  '/verify',
  auth(['ADMIN']),
  validate(verifyPaymentSchema),
  paymentController.verify
);

module.exports = router;