const crypto=require('crypto')
const KEY_ID=process.env.RAZORPAY_KEY_ID||''
const KEY_SECRET=process.env.RAZORPAY_KEY_SECRET||''
const WEBHOOK_SECRET=process.env.RAZORPAY_WEBHOOK_SECRET||''
//Demo lock:Sirf test ke liye
if(!KEY_ID.startsWith('rzp_test_')||!KEY_SECRET){
    console.error('Demo mode: only Razorpay TEST keys (rzp_test_...) are allowed')
    process.exit(1)
}
const hmacHex=(secret,data)=>
    crypto.createHmac('sha256',secret).update(data).digest('hex')

const safeEqual=(a,b)=>{
    const x=Buffer.from(String(a))
    const y=Buffer.from(String(b))
    return x.length==y.length && crypto.timingSafeEqual(x,y)
}

async function rzpRequest(path,method,body) {
    const basic=Buffer.from(`${KEY_ID}:${KEY_SECRET}`).toString('base64')
    const r=await fetch(`https://api.razorpay.com/v1${path}`,{
        method,
        headers:{
            Authorization:`Basic ${basic}`,
            'Content-type':'application/json'
        },
        body:body?JSON.stringify(body):undefined,
        signal:AbortSignal.timeout(10000)
    })

    const j=await r.json().catch(()=>({}))
    if(!r.ok){
        throw new Error(`razorpay ${r.status}:${j?.error?.description || 'error'}`)
    }
    return j
}
module.exports={KEY_ID,KEY_SECRET,WEBHOOK_SECRET,hmacHex,safeEqual,rzpRequest}
    