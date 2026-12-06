const crypto = require('crypto')
const jwt = require('jsonwebtoken')
const authModel = require('../models/auth.model')

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex')

const cookieBase = {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production'
}

async function issueTokens(res, u, familyId) {
    const access = jwt.sign(
        { id: u.id, companyId: u.company_id, role: u.role },
        process.env.JWT_SECRET,
        { expiresIn: '15m' }
    )

    const refresh = crypto.randomBytes(48).toString('hex')
    await authModel.insertRefreshToken(u.id, sha(refresh), familyId)

    res.cookie('token', access, {
        ...cookieBase,
        maxAge: 15 * 60 * 1000
    })
    res.cookie('refresh', refresh, {
        ...cookieBase,
        path: '/auth',
        maxAge: 7 * 24 * 60 * 60 * 1000
    })
}

function clearAuthCookies(res) {
    res.clearCookie('token', cookieBase)
    res.clearCookie('refresh', { ...cookieBase, path: '/auth' })
}

module.exports = { sha, issueTokens, clearAuthCookies }