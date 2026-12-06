const poll=require('../config/db')
const {GENESIS,rowHash,headMac,safeEqual}=require('../utils/audit')

let frozen=new Map()

function markFrozen(companyId,info){
    frozen.set(companyId, {...info, at: new Date().toISOString()})
}