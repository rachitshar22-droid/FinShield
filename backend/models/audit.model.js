const poll=require('../config/db')
const {GENESIS,rowHash,headMac,safeEqual}=require('../utils/audit')

let frozen=new Map()

function markFrozen(companyId,info){
    frozen.set(companyId, {...info, at: new Date().toISOString()})
}

const isFrozen=(companyId)=>frozen.has(companyId)
//Hamesha kisi ACID transaction ke andar chlo(conn=transaction conn)
async function logAudit(
    conn,{
        companyId,actorId=null,action,entityType,entityId=null,data={}
    }
) {
   await conn.execute(
    'INSERT IGNORE INTO audit_heads(company_id,last_seq,last_hash,head_mac) VALUES (?, 0, ?, ?)',
    [companyId,GENESIS,headMac(companyId,0,GENESIS)]
   ) 
   //Head lock: ek company ki chain mein ek time par ek hi entry judegi
   const [[head]]=await conn.execute(
    'SELECT last_seq,last_hash,head_mac FROM audit_heads WHERE company_id=? FOR UPDATE',
    [companyId]
   )
   if(!safeEqual(head.head_mac,headMac(companyId,head.last_seq,head.last_hash))){
    markFrozen(companyId,{valid:false,brokenAtSeq: head.last_seq, reason:'Head forged'})
    throw new Error('AUDIT_TAMPERED:head forged')
   }
   if(head.last_seq>0){
    const[[last]]=await conn.execute(
        'SELECT hash FROM audit_log WHERE company_id=? AND seq=?',
        [companyId,head.last_seq]
    )
    if(!last||!safeEqual(last.hash,head.last_hash)){
        markFrozen(companyId,{valid:false,brokenAtSeq:head.last_seq,reason:'Tail missing'})
        throw new Error('AUDIT_TAMPERED:tail missing')
    }
   }
const row={
    seq:head.last_seq+1,
    company_id:companyId,
    actor_id:actorId??null,
    action,
    entity_type:entityType,
    entity_id:entityId??null,
    payload:JSON.stringify(data),
    ts:new Date().toISOString(),
    prev_hash: head.last_hash
}
row.hash= rowHash(row)
await conn.execute(
        `INSERT INTO audit_log
         (company_id, seq, actor_id, action, entity_type, entity_id, payload, ts, prev_hash, hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            row.company_id,
            row.seq,
            row.actor_id,
            row.action,
            row.entity_type,
            row.entity_id,
            row.payload,
            row.ts,
            row.prev_hash,
            row.hash
        ]
    )

    await conn.execute(
        'UPDATE audit_heads SET last_seq = ?, last_hash = ?, head_mac = ? WHERE company_id = ?',
        [row.seq, row.hash, headMac(companyId, row.seq, row.hash), companyId]
    )
}

// Jo events payment transaction ke bahar hain (BILL_CREATED, OTP_SENT, REFRESH_REUSE, etc.)
async function logAuditStandalone(entry) {
    const conn = await poll.getConnection()
    try {
        await conn.beginTransaction()
        await logAudit(conn, entry)
        await conn.commit()
    } catch (e) {
        await conn.rollback()
        throw e
    } finally {
        conn.release()
    }
}

async function verifyChain(companyId) {
    const [rows] = await poll.execute(
        `SELECT seq, company_id, actor_id, action, entity_type, entity_id, payload, ts, prev_hash, hash
         FROM audit_log WHERE company_id = ? ORDER BY seq`,
        [companyId]
    )

    let prev = GENESIS
    let expected = 1

    for (const r of rows) {
        if (r.seq !== expected) {
            return { valid: false, brokenAtSeq: expected, reason: 'Row missing or reordered' }
        }
        if (!safeEqual(r.prev_hash, prev)) {
            return { valid: false, brokenAtSeq: r.seq, reason: 'Chain link broken' }
        }
        if (!safeEqual(rowHash(r), r.hash)) {
            return { valid: false, brokenAtSeq: r.seq, reason: 'Row content modified' }
        }
        prev = r.hash
        expected++
    }

    const last = expected - 1
    const [[head]] = await poll.execute(
        'SELECT last_seq, last_hash, head_mac FROM audit_heads WHERE company_id = ?',
        [companyId]
    )

    if (!head) {
        return last === 0
            ? { valid: true, entries: 0 }
            : { valid: false, brokenAtSeq: last, reason: 'Head missing' }
    }

    const expectedHash = last ? prev : GENESIS
    if (
        head.last_seq !== last ||
        !safeEqual(head.last_hash, expectedHash) ||
        !safeEqual(head.head_mac, headMac(companyId, head.last_seq, head.last_hash))
    ) {
        return { valid: false, brokenAtSeq: last, reason: 'Tail truncated or head forged' }
    }

    return { valid: true, entries: last }
}

async function watchdog() {
    const next = new Map()
    const [companies] = await poll.execute('SELECT id FROM companies')

    for (const c of companies) {
        const r = await verifyChain(c.id)
        if (!r.valid) {
            next.set(c.id, { ...r, at: new Date().toISOString() })
            console.error(`AUDIT TAMPER DETECTED company=${c.id}`, r)
        }
    }
    frozen = next
}

function startWatchdog() {
    watchdog().catch(console.error)
    setInterval(() => watchdog().catch(console.error), 10 * 60 * 1000)
}

module.exports = {
    logAudit,
    logAuditStandalone,
    verifyChain,
    isFrozen,
    startWatchdog
}

