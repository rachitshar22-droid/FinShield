const express = require('express')
const router = express.Router()
const walletController = require('../controllers/wallet.controller')
const auth = require('../middlewares/auth')
const validate = require('../middlewares/validate')
const { topupSchema } = require('../schemas/schemas')

router.post('/topup', auth(['ADMIN']), validate(topupSchema), walletController.topup)
router.post('/balance', auth(['MAKER','CHECKER','ADMIN']),walletController.balance)

module.exports = router