const express = require('express')
const router = express.Router()
const billController = require('../controllers/bill.controller')
const auth = require('../middlewares/auth')
const validate = require('../middlewares/validate')
const { createBillSchema, approveSchema,rejectBillSchema,resubmitBillSchema,billHistorySchema} = require('../schemas/schemas')

router.post('/create', auth(['MAKER', 'CHECKER']), validate(createBillSchema), billController.createBill)
router.post('/approve', auth(['CHECKER', 'ADMIN']), validate(approveSchema), billController.approveBill)
router.post('/list', auth(['MAKER', 'CHECKER', 'ADMIN']), billController.listBills)
router.post('/reject',auth(['CHECKER','ADMIN']),validate(rejectBillSchema),billController.reject)
router.post('/resubmit',auth(['MAKER','CHECKER','ADMIN']),validate(resubmitBillSchema),billController.resubmit)
router.post('/history',auth(['CHECKER','ADMIN']),validate(billHistorySchema),billController.history)

module.exports = router