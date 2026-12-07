import { Router } from 'express';
import {
  RequestOtpSchema,
  SwitchFlatSchema,
  VerifyOtpSchema,
  type UserRole,
} from '@navjivan/shared';
import { prisma } from '../lib/prisma';
import { signAuthToken } from '../lib/jwt';
import { authenticate, type AuthenticatedRequest } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

export const authRouter = Router();

function generateOtpCode(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

async function loadUserProfile(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    include: {
      flatMappings: {
        where: { approvalStatus: 'APPROVED' },
        include: {
          flat: {
            include: {
              wing: true,
              society: true,
            },
          },
        },
        orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
      },
    },
  });
}

authRouter.post(
  '/request-otp',
  validateBody(RequestOtpSchema),
  async (req, res) => {
    const { phone } = req.body as { phone: string };
    const smsEnabled = process.env.SMS_ENABLED === 'true';
    const code = smsEnabled
      ? generateOtpCode()
      : process.env.DEMO_OTP || '123456';
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await prisma.otpCode.create({
      data: { phone, code, expiresAt },
    });

    res.json({
      message: 'OTP sent successfully',
      phone,
      ...(!smsEnabled ? { devOtp: code } : {}),
    });
  },
);

authRouter.post(
  '/verify-otp',
  validateBody(VerifyOtpSchema),
  async (req, res) => {
    const { phone, otp, name } = req.body as {
      phone: string;
      otp: string;
      name?: string;
    };

    const latestOtp = await prisma.otpCode.findFirst({
      where: {
        phone,
        code: otp,
        verified: false,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!latestOtp) {
      res.status(401).json({ error: 'Invalid or expired OTP' });
      return;
    }

    await prisma.otpCode.update({
      where: { id: latestOtp.id },
      data: { verified: true },
    });

    let user = await prisma.user.findUnique({ where: { phone } });
    if (!user) {
      user = await prisma.user.create({
        data: {
          phone,
          name: name || `Resident ${phone.slice(-4)}`,
          role: 'RESIDENT',
        },
      });
    }

    const profile = await loadUserProfile(user.id);
    const activeFlatId = profile?.flatMappings[0]?.flatId;
    const defaultSociety =
      profile?.flatMappings[0]?.flat.society ??
      (await prisma.society.findFirst({ orderBy: { createdAt: 'asc' } }));

    const token = signAuthToken({
      userId: user.id,
      role: user.role as UserRole,
      activeFlatId,
    });

    res.json({
      token,
      activeFlatId: activeFlatId ?? null,
      defaultSociety: defaultSociety ?? null,
      user: profile,
    });
  },
);

authRouter.get('/me', authenticate, async (req: AuthenticatedRequest, res) => {
  const profile = await loadUserProfile(req.auth!.userId);
  if (!profile) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const defaultSociety =
    profile.flatMappings[0]?.flat.society ??
    (await prisma.society.findFirst({ orderBy: { createdAt: 'asc' } }));

  res.json({
    activeFlatId:
      req.auth!.activeFlatId ?? profile.flatMappings[0]?.flatId ?? null,
    defaultSociety: defaultSociety ?? null,
    user: profile,
  });
});

authRouter.post(
  '/switch-flat',
  authenticate,
  validateBody(SwitchFlatSchema),
  async (req: AuthenticatedRequest, res) => {
    const { flatId } = req.body as { flatId: string };
    const userId = req.auth!.userId;

    const mapping = await prisma.residentFlatMapping.findUnique({
      where: { userId_flatId: { userId, flatId } },
      include: { flat: { include: { society: true, wing: true } } },
    });

    if (!mapping || mapping.approvalStatus !== 'APPROVED') {
      res.status(403).json({ error: 'You do not have access to this flat' });
      return;
    }

    const token = signAuthToken({
      userId,
      role: req.auth!.role,
      activeFlatId: flatId,
    });

    res.json({
      token,
      activeFlatId: flatId,
      flat: mapping.flat,
    });
  },
);
