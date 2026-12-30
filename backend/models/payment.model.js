const pool = require('../config/db')
const { logAudit } = require('../models/audit.model')
async function getDailyTopupTotal(companyId) {
        const [[row]]=await pool.execute(
            `SELECT COALESCE(SUM(amount_money),0) AS total 
            FROM topups
            WHERE company_id=? AND status='PAID' AND created_at > NOW() - INTERVAL 1 DAY`,
            [companyId]
        )
        return Number(row.total)
}
async function createTopupRecord({companyId,userId,orderId,paise}) {
    await pool.execute(
        'INSERT INTO topups(company_id,created_by,order_id,amount_money) VALUES (?,?,?,?)',
        [companyId,userId,orderId,paise]
    )
}
async function getTopupByOrderId(orderId) {
    const [[row]]=await pool.execute(
        'SELECT company_id FROM topups WHERE order_id=?',
        [orderId]
    )
    return row||null
}
//Verify hook aur Webhook dono issi idempotent transaction ko call karte hain
async function createOrderTransaction({orderId,paymentId,paidPaise}) {
    const conn=await pool.getConnection()
    try{
        await conn.beginTransaction()
        const [[t]]=await conn.execute(
            'SELECT id,company_id,created_by,amount_money,status FROM topups WHERE order_id=? FOR UPDATE',
            [orderId]
        )
        if(!t){
            await conn.rollback()
            return{ok:false,reason:'unknown order'}
        }
        if(t.status==='PAID'){
            await conn.rollback()
            return{ok:true,already:true}
        }
        const amt=Number(t.amount_money)
        if(amt!==Number(paidPaise)){
            await conn.rollback()
            console.error(`TOPUP AMOUNT MISMATCH order=${orderId} db=${amt} gateway=${paidPaise}`)
            return{ok:false,reason:'amount mismatch'}
        }
        await conn.execute(
            "UPDATE topups SET status='PAID',payment_id=?,paid_at=NOW() WHERE id=?",
            [paymentId,t.id]
        )
        await conn.execute(
            'UPDATE wallets SET balance_money=balance_money+ ? WHERE company_id=?',
            [amt,t.company_id]
        )
        await logAudit(conn,{
            companyId:t.company_id,
            actorId:t.created_by,
            action:'WALLET_TOPUP',
            entityType:'wallet',
            data:{
                amount_paise:amt,
                orderId:orderId,
                payment_id:paymentId,
                mode:'razorpay_test'
            }
        })
        await conn.commit()
        return{ok:true,already:false}
    }catch(e){
        await conn.rollback()
        throw e
    }finally{
        conn.release()
    }
}
module.exports={getDailyTopupTotal,createTopupRecord,getTopupByOrderId,createOrderTransaction}