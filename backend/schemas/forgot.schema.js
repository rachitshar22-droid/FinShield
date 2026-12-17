const { z } = require('zod');

const forgotEmailSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(150)
}).strict();

const forgotOtpSchema = z.object({
  otp: z.string().regex(/^\d{6}$/, 'OTP must be 6 digits')
}).strict();

const forgotResetSchema = z.object({
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password cannot exceed 72 characters')
    .regex(/[a-z]/, 'Add a lowercase letter')
    .regex(/[A-Z]/, 'Add an uppercase letter')
    .regex(/[0-9]/, 'Add a number')
    .regex(/[^A-Za-z0-9]/, 'Add a special character')
}).strict();

module.exports = {
  forgotEmailSchema,
  forgotOtpSchema,
  forgotResetSchema
};