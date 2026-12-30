const {z}=require('zod')
const MAX_RUPEES=Number(process.env.TOPUP_MAX_RUPEES||100000)
const createOrderSchema=z.object({amount:z.number().min(1).max(MAX_RUPEES)}).strict()
const verifyPaymentSchema=z.object({
    razorpay_order_id:z.string().regex(/^order_[A-Za-z0-9]+$/),
    razorpay_payment_id:z.string().regex(/^pay_[A-Za-z0-9]+$/),
    razorpay_signature:z.string().regex(/^[A-f0-9]{64}$/)
}).strict()
module.exports={createOrderSchema,verifyPaymentSchema}