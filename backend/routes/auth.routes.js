const express = require('express')
const router = express.Router()
const authController = require('../controllers/auth.controller')
const validate = require('../middlewares/validate')
const { loginLimiter } = require('../middlewares/rateLimiter')
const { loginSchema } = require('../schemas/schemas')

router.post('/login', loginLimiter, validate(loginSchema), authController.login)
router.post('/refresh', authController.refresh)
router.post('/logout', authController.logout)

module.exports = router