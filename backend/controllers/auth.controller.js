const bcrypt = require('bcrypt')
const crypto = require('crypto')
const { logAuditStandalone } = require('../models/audit.model')
const authModel = require('../models/auth.model')
const { sha, issueTokens, clearAuthCookies } = require('../utils/token')

async function login(req, res) {
    try {
        const { email, password } = req.body
        const u = await authModel.findUserByEmail(email)
        const ok = u && (await bcrypt.compare(password, u.password_hash))

        if (!ok) return res.status(401).json({ error: 'Invalid credentials' })

        await issueTokens(res, u, crypto.randomUUID())
        return res.json({ ok: true })
    } catch (e) {
        console.error(e)
        return res.status(500).json({ error: 'Server error' })
    }
}

async function refresh(req, res) {
    try {
        const raw = req.cookies.refresh
        if (!raw) return res.status(401).json({ error: 'Login required' })

        const t = await authModel.findRefreshTokenByHash(sha(raw))
        if (!t) return res.status(401).json({ error: 'Login required' })

        if (t.used) {
            await authModel.deleteTokenFamily(t.family_id)
            clearAuthCookies(res)

            const user = await authModel.findUserById(t.user_id)
            if (user) {
                await logAuditStandalone({
                    companyId: user.company_id,
                    actorId: user.id,
                    action: 'REFRESH_REUSE_DETECTED',
                    entityType: 'session',
                    data: { family_id: t.family_id }
                }).catch(console.error)
            }

            return res.status(401).json({ error: 'Token reuse detected, login again' })
        }

        if (t.expired) return res.status(401).json({ error: 'Login required' })

        const affectedRows = await authModel.markTokenUsed(t.id)
        if (affectedRows === 0) return res.status(401).json({ error: 'Login required' })

        const u = await authModel.findUserById(t.user_id)
        if (!u) return res.status(401).json({ error: 'Login required' })

        await issueTokens(res, u, t.family_id)
        return res.json({ ok: true })
    } catch (e) {
        console.error(e)
        return res.status(500).json({ error: 'Server error' })
    }
}

async function logout(req, res) {
    try {
        const raw = req.cookies.refresh
        if (raw) {
            const t = await authModel.findRefreshTokenByHash(sha(raw))
            if (t) await authModel.deleteTokenFamily(t.family_id)
        }
        clearAuthCookies(res)
        return res.json({ ok: true })
    } catch (e) {
        console.error(e)
        return res.status(500).json({ error: 'Server error' })
    }
}

async function me(req,res) {
    try{
        const u=await authModel.findUserById(req.user.id)
        return res.json(u)
    }catch(e){
        return res.status(500).json({error:'Server error'})
    }
}

module.exports = { login, refresh, logout,me }