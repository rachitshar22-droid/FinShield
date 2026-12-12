const crypto=require('crypto')
//O,0,1,I excluded taaki padhne mein confusion na ho(32^10 ~ 50-bit entropy)
const ALPHABET='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
function generate(){
 return Array.from({length:10},()=>ALPHABET[crypto.randomInt(ALPHABET.length)]).join('')
}
function hash(code){
    return crypto
    .createHmac('sha256',process.env.OTP_SECRET)
    .update(`INVITE|${code}`)
    .digest('hex')
}
function signupOtpHash(inviteId,otp){
    return crypto
    .createHmac('sha256',process.env.OTP_SECRET)
    .update(`SIGNUP|${inviteId}|${otp}`)
    .digest('hex')
}
function safeEqualHex(a,b){
    if(typeof a!=='string'|| typeof b!=='string') return false
    const bufA=Buffer.from(a,'utf8')
    const bufB=Buffer.from(b,'utf8')
    if(bufA.length!==bufB.length) return false
    return crypto.timingSafeEqual(bufA,bufB)
}
module.exports={generate,hash,signupOtpHash,safeEqualHex}