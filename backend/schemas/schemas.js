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

const rejectBillSchema=z.object({
    billId:z.number().int().positive(),
    reason:z.string().trim().min(5,'Reason must be atleast 5 characters').max(300)
}).strict()

const resubmitBillSchema = z.object({
  billId: z.number().int().positive(),
  vendor: z.string().trim().min(2, 'Vendor must be at least 2 characters').max(100),
  billNo: z.string().trim().min(1, 'Bill number is required').max(50),
  amount: z.number().positive().max(10000000),
  note: z.string().trim().min(5, 'Note must be at least 5 characters').max(300)
}).strict();

const billHistorySchema = z.object({
  billId: z.number().int().positive()
}).strict();



module.exports = {
    loginSchema,
    approveSchema,
    createBillSchema,
    topupSchema,
    rejectBillSchema,
    resubmitBillSchema,
    billHistorySchema
}