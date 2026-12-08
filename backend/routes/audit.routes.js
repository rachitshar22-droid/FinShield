const router = require('express').Router()
const auth = require('../middlewares/auth')
const auditController = require('../controllers/audit.controller')

router.post('/verify', auth(['ADMIN']), auditController.verifyAudit)

module.exports = router