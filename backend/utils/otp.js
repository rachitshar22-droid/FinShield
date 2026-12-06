const { error } = require('console')
const crypto=require('crypto')
const generateOtp=()=>String(crypto.randomInt(10000,1000000))
const hmac=(uid,bid,otp)=>
    crypto.createHmac('sha256',process.env.OTP_SECRET).update(`${uid}:${bid}:${otp}`).digest('hex')

function verifyOtpHash(uid,bid,otp,storedHash){
    const expected=Buffer.from(hmac(uid,bid,otp),'utf8')
    const actual=Buffer.from(storedHash,'utf8')
    if(expected.length!==actual.length) return false
    return crypto.timingSafeEqual(expected,actual)
}

async function sendOtpMail(to,otp,billId) {
    if(process.env.NODE_ENV!=='production') console.log('DEV OTP:',otp)

        const r=await fetch('https://api.brevo.com/v3/smtp/email',{
            method:'POST',
            headers:{
                'api-key':process.env.BREVO_API_KEY,
                'content-type':'application/json',
                accept:'application/json'
            },
            body:JSON.stringify({
                sender:{name:'FinShield',email:process.env.BREVO_SENDER},
                to: [{email:to}],
                subject: 'FinShield approval OTP',
                htmlContent:`<p>OTP for approving bill #${billId}: <b>${otp}</b>.<br>Valid for 5 minutes.Do not share it.</p>`
            })
        })
    if(!r.ok) throw new Error('mail failed')
}
module.exports={generateOtp,hmac,verifyOtpHash,sendOtpMail}