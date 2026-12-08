const auditModel = require('../models/audit.model')

async function verifyAudit(req, res) {
    try {
        const result = await auditModel.verifyChain(req.user.companyId)
        return res.json(result)
    } catch (e) {
        console.error(e)
        return res.status(500).json({ error: 'Server error' })
    }
}

module.exports = { verifyAudit }