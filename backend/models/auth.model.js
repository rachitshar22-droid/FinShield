const pool = require('../config/db')

async function findUserByEmail(email) {
    const [[user]] = await pool.execute(
        'SELECT id, company_id, role, password_hash FROM users WHERE email = ?',
        [email]
    )
    return user
}

async function findUserById(id) {
    const [[user]] = await pool.execute(
        'SELECT id, company_id, role,email FROM users WHERE id = ?',
        [id]
    )
    return user
}

async function insertRefreshToken(userId, tokenHash, familyId) {
    await pool.execute(
        'INSERT INTO refresh_tokens (user_id, token_hash, family_id, expires_at) VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL 7 DAY))',
        [userId, tokenHash, familyId]
    )
}

async function findRefreshTokenByHash(tokenHash) {
    const [[token]] = await pool.execute(
        'SELECT id, user_id, family_id, used, (expires_at < NOW()) AS expired FROM refresh_tokens WHERE token_hash = ?',
        [tokenHash]
    )
    return token
}

async function markTokenUsed(tokenId) {
    const [result] = await pool.execute(
        'UPDATE refresh_tokens SET used = 1 WHERE id = ? AND used = 0',
        [tokenId]
    )
    return result.affectedRows
}

async function deleteTokenFamily(familyId) {
    await pool.execute(
        'DELETE FROM refresh_tokens WHERE family_id = ?',
        [familyId]
    )
}

module.exports = {
    findUserByEmail,
    findUserById,
    insertRefreshToken,
    findRefreshTokenByHash,
    markTokenUsed,
    deleteTokenFamily
}