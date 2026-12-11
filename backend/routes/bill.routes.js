const express = require('express')
const router = express.Router()
const billController = require('../controllers/bill.controller')
const auth = require('../middlewares/auth')
const validate = require('../middlewares/validate')
const { createBillSchema, approveSchema } = require('../schemas/schemas')

router.post('/create', auth(['MAKER', 'ADMIN']), validate(createBillSchema), billController.createBill)
router.post('/approve', auth(['CHECKER', 'ADMIN']), validate(approveSchema), billController.approveBill)
router.post('/list', auth(['MAKER', 'CHECKER', 'ADMIN']), billController.listBills)

module.exports = router