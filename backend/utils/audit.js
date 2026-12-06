const crypto=require('crypto')
const GENESIS='0'.repeat(64)
const mac=(s)=>
    crypto
.createHmac('sha256',process.env.AUDIT_SECRET)
.update(s)
.digest('hex')

const rowHash=(r)=>
    mac(
        JSON.stringify([
            r.seq,
            r.company_id,
            r.actor_id??null,
            r.action,
            r.entity_type,
            r.entity_id??null,
            r.payload,
            r.ts,
            r.prev_hash
        ])
    )

    const headMac=(companyId,seq,hash)=>
        mac(`HEAD|${companyId}|${seq}|${hash}`)
    function safeEqual(a,b){
        if(typeof a!=='string'|| typeof b!=='string' ) return false
        const bufA=Buffer.from(a,'utf8')
        const bufB=Buffer.from(b,'utf8')
        if (bufA.length!==bufB.length) return false
        return crypto.timingSafeEqual(bufA,bufB)
    }
    module.exports={GENESIS,rowHash,headMac,safeEqual}