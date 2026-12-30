const crypto=require('crypto')
const paymentModel=require('../models/payment.model')
const{KEY_ID,KEY_SECRET,WEBHOOK_SECRET,hmacHex,safeEqual,rzpRequest}=require('../utils/razorpay.util')
const { error } = require('console')
const DAILY_MAX_PAISE=Number(process.env.TOPUP_DAILY_MAX_RUPEES||300000)*100
async function createOrder(req,res) {
    try{
        const paise=Math.round(req.body.amount*100)
        const dailyTotal=await paymentModel.getDailyTopupTotal(req.user.companyId)
        if(dailyTotal+paise > DAILY_MAX_PAISE){
            return res.status(429).json({error:'Daily top-up limit reached'})
        }
        let order;
        try{
            order=await rzpRequest('/orders','POST',{
                amount:paise,
                currency:'INR',
                receipt:`fs_${crypto.randomBytes(8).toString('hex')}`,
                notes:{company_id:String(req.user.companyId)}
            })
        }catch(e){
            console.error(e.message)
            return res.status(502).json({error:'Payment gateway error,try again'})
        }
        await paymentModel.createTopupRecord({
            companyId:req.user.companyId,
            userId:req.user.id,
            orderId:order.id,
            paise
        })
        return res.status(201).json({keyId:KEY_ID,orderId:order.id,amount:paise,currency:'INR'})
    }catch(e){
        console.error(e)
        return res.status(500).json({error:'Server error'})
    }
}
async function verify(req, res) {
  try {
    const {
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: sig
    } = req.body;

    // 1. Signature verify
    if (!safeEqual(sig, hmacHex(KEY_SECRET, `${orderId}|${paymentId}`))) {
      return res.status(400).json({ error: 'Signature mismatch' });
    }

    // 2. Tenant ownership verify
    const topup = await paymentModel.getTopupByOrderId(orderId);
    if (!topup || topup.company_id !== req.user.companyId) {
      return res.status(404).json({ error: 'Order not found' });
    }

    // 3. Server-to-server Razorpay status check (+ capture if authorized)
    let p;
    try {
      p = await rzpRequest(`/payments/${paymentId}`, 'GET');
      if (p.order_id !== orderId || p.currency !== 'INR') {
        return res.status(400).json({ error: 'Payment does not match order' });
      }
      if (p.status === 'authorized') {
        p = await rzpRequest(`/payments/${paymentId}/capture`, 'POST', {
          amount: p.amount,
          currency: 'INR'
        });
      }
    } catch (e) {
      console.error(e.message);
      return res.status(502).json({ error: 'Could not confirm payment, try again' });
    }

    if (p.status !== 'captured') {
      return res.status(409).json({ error: `Payment not completed (${p.status})` });
    }

    // 4. Idempotent wallet credit
    const result = await paymentModel.createOrderTransaction({
      orderId,
      paymentId,
      paidPaise: p.amount
    });

    if (!result.ok) {
      return res.status(409).json({ error: 'Could not credit wallet, contact support' });
    }

    return res.json({ ok: true, already: Boolean(result.already) });
  } catch (e) {
    if (String(e.message).startsWith('AUDIT_TAMPERED')) {
      return res.status(503).json({ error: 'System locked: audit tamper detected' });
    }
    console.error(e);
    return res.status(500).json({ error: 'Server error' });
  }
}

// Raw Buffer body chahiye (express.json() se pehle mount hoga)
async function webhook(req, res) {
  if (!WEBHOOK_SECRET) {
    return res.status(503).json({ error: 'Webhook not configured' });
  }

  const sig = req.get('x-razorpay-signature') || '';
  if (!Buffer.isBuffer(req.body) || !safeEqual(sig, hmacHex(WEBHOOK_SECRET, req.body))) {
    return res.status(400).json({ error: 'Bad signature' });
  }

  try {
    const event = JSON.parse(req.body.toString('utf8'));
    if (event.event === 'order.paid') {
      const pay = event.payload?.payment?.entity;
      const ord = event.payload?.order?.entity;
      if (pay?.id && ord?.id) {
        await paymentModel.createOrderTransaction({
          orderId: ord.id,
          paymentId: pay.id,
          paidPaise: pay.amount
        });
      }
    }
    return res.json({ ok: true });
  } catch (e) {
    console.error('webhook error:', e.message);
    return res.status(500).json({ error: 'Retry later' });
  }
}

module.exports = { createOrder, verify, webhook };