const pool=require('../config/db')
 
async function countRecentOtps(userId,billId) {
    const [[c]]=await pool.execute(
        'SELECT COUNT(*) AS n FROM otps WHERE user_id=? AND bill_id=?  AND created_at > NOW() -  INTERVAL 1 HOUR',
        [userId,billId]
    )
    return Number(c.n)
}

async function invalidateUnusedOtps(userId,billId){
    await pool.execute(
        'UPDATE otps SET used=1 WHERE user_id=? AND bill_id=? AND used=0',
        [userId,billId]
    )
}

async function createOtp(userId,billId,otpHash) {
    await pool.execute(
        'INSERT INTO otps(user_id,bill_id,otp_hash,expires_at) VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL 5 MINUTE))',
        [userId,billId,otpHash]
    )
}

async function findLatestActiveOtp(userId,billId) {
    const [[row]]=await pool.execute(
        `SELECT id, otp_hash, attempts FROM otps
        WHERE user_id=? AND bill_id=? AND used=0 AND expires_at>NOW()
        ORDER BY id DESC LIMIT 1`,
        [userId,billId]
    )
    return row
}

async function incrementOtpAttempts(otpId) {
    await pool.execute(
        'UPDATE otps SET attempts=attempts + 1 WHERE id=?',
        [otpId]
    )
}

async function markOtpUsed(otpId) {
    const [result]=await pool.execute(
        'UPDATE otps SET used=1 WHERE id=? AND used=0',
        [otpId]
    )
    return result.affectedRows
}

module.exports={
    countRecentOtps,invalidateUnusedOtps,createOtp,findLatestActiveOtp,incrementOtpAttempts,markOtpUsed
}