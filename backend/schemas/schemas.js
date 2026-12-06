const { z } = require('zod')

const loginSchema = z.object({
    email: z.string().email().max(150),
    password: z.string().min(8).max(100)
}).strict()

const approveSchema = z.object({
    billId: z.number().int().positive(),
    otp:z.string().regex(/^\d{6}$/).optional()
}).strict()

const createBillSchema = z.object({
    vendor: z.string().trim().min(2).max(100),
    billNo: z.string().trim().min(1).max(50),
    amount: z.number().positive().max(1000000)
}).strict()

const topupSchema = z.object({
    amount: z.number().positive().max(1000000)
}).strict()

module.exports = {
    loginSchema,
    approveSchema,
    createBillSchema,
    topupSchema
}