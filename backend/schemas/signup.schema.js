const { z } = require('zod');

const codeSchema = z.object({
  code: z
    .string()
    .transform((s) => s.toUpperCase().replace(/[^A-Z0-9]/g, ''))
    .pipe(z.string().regex(/^[A-HJ-NP-Z2-9]{10}$/, 'Invalid ID format'))
}).strict();

const startSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().toLowerCase().email('Invalid email address').max(150),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password cannot exceed 72 characters')
    .regex(/[a-z]/, 'Add a lowercase letter')
    .regex(/[A-Z]/, 'Add an uppercase letter')
    .regex(/[0-9]/, 'Add a number')
    .regex(/[^A-Za-z0-9]/, 'Add a special character')
}).strict();

const otpSchema = z.object({
  otp: z.string().regex(/^\d{6}$/, 'OTP must be 6 digits')
}).strict();

const createInviteSchema = z.object({
  role: z.enum(['MAKER', 'CHECKER']),
  name: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().toLowerCase().email().max(150).optional(),
  expiresInHours: z.number().int().min(1).max(168).default(48)
}).strict();

const revokeInviteSchema = z.object({
  inviteId: z.number().int().positive()
}).strict();

module.exports = {
  codeSchema,
  startSchema,
  otpSchema,
  createInviteSchema,
  revokeInviteSchema
};