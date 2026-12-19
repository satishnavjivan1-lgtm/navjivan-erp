import { z } from 'zod';

export const RequestOtpSchema = z.object({
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9]{10,13}$/, 'Valid 10-digit mobile number is required'),
});

export const VerifyOtpSchema = z.object({
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9]{10,13}$/, 'Valid 10-digit mobile number is required'),
  otp: z.string().trim().length(6, 'OTP must be 6 digits'),
  name: z.string().trim().min(2).max(80).optional(),
});

export const SwitchFlatSchema = z.object({
  flatId: z.string().min(1, 'flatId is required'),
});

export const PasswordLoginSchema = z.object({
  username: z.string().trim().min(2, 'Username or phone is required').max(80),
  password: z.string().min(4, 'Password is required').max(128),
});

export const RegisterPushTokenSchema = z.object({
  pushToken: z.string().trim().min(10, 'Valid push token is required').max(512),
});

export const CreateVisitorPreApproveSchema = z.object({
  flatId: z.string().min(1),
  visitorName: z.string().trim().min(2).max(80),
  visitorPhone: z.string().trim().optional(),
  visitorType: z.enum(['GUEST', 'DELIVERY', 'CAB', 'SERVICE']),
  frequency: z.enum(['ONCE', 'FREQUENT']).default('ONCE'),
  leaveAtGate: z.boolean().default(false),
  validHours: z.number().int().min(1).max(720).default(24),
});

export const UploadPaymentProofSchema = z.object({
  flatId: z.string().min(1),
  invoiceIds: z.array(z.string().min(1)).min(1),
  amountPaise: z.number().int().positive(),
  referenceNumber: z.string().trim().min(4).max(64),
  paymentMode: z.enum(['UPI', 'NEFT', 'IMPS', 'CHEQUE', 'CASH']).default('UPI'),
  proofUrl: z.string().trim().min(1),
  notes: z.string().trim().max(300).optional(),
});

export const CreateHelpdeskTicketSchema = z.object({
  flatId: z.string().min(1),
  category: z.string().trim().min(2).max(50),
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().min(5).max(2000),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'),
  photoUrl: z.string().optional(),
});

export const CreateForumPostSchema = z.object({
  societyId: z.string().min(1),
  flatId: z.string().optional(),
  category: z.enum(['FORUM', 'NOTICE', 'MARKETPLACE', 'PROPERTIES', 'POLL']),
  content: z.string().trim().min(1).max(3000),
  mediaUrls: z.array(z.string()).default([]),
  pollOptions: z.array(z.string().trim().min(1).max(120)).optional(),
});
