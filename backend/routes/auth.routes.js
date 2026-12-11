const express = require('express')
const router = express.Router()
const authController = require('../controllers/auth.controller')
const validate = require('../middlewares/validate')
const auth=require('../middlewares/auth')
const { loginLimiter } = require('../middlewares/rateLimiter')
const { loginSchema } = require('../schemas/schemas')

router.post('/login', loginLimiter, validate(loginSchema), authController.login)
router.post('/refresh', authController.refresh)
router.post('/logout', authController.logout)
router.post('/me',auth(['MAKER','CHECKER','ADMIN']),authController.me)

module.exports = router