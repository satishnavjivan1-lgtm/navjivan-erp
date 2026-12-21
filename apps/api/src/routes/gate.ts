import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import {
  CreateVisitorPreApproveSchema,
  generateGatePin,
} from '@navjivan/shared';
import { prisma } from '../lib/prisma';
import { cleanupExpiredVisitorPhotos } from '../lib/photo-cleanup';
import { sendVisitorRingPush } from '../lib/push';
import { emitToFlat, emitToSociety } from '../lib/socket';
import {
  authenticate,
  requireFlatAccess,
  requireRole,
  type AuthenticatedRequest,
} from '../middleware/auth';
import { validateBody } from '../middleware/validate';

export const gateRouter = Router();

gateRouter.use(authenticate);

const VerifyPassSchema = z.object({
  societyId: z.string().min(1),
  pinOrToken: z.string().trim().min(4),
  vehicleNumber: z.string().trim().optional(),
});

const WalkInVisitorSchema = z.object({
  societyId: z.string().min(1),
  flatId: z.string().min(1),
  visitorName: z.string().trim().min(2).max(80),
  visitorPhone: z.string().trim().optional(),
  visitorType: z.enum(['GUEST', 'DELIVERY', 'CAB', 'SERVICE']),
  vehicleNumber: z.string().trim().optional(),
  photoUrl: z.string().optional(),
  notes: z.string().max(300).optional(),
});

const DecisionSchema = z.object({
  decision: z.enum(['APPROVED', 'DENIED', 'LEAVE_AT_GATE']),
});

const TriggerSosSchema = z.object({
  societyId: z.string().min(1),
  flatId: z.string().optional(),
  alertType: z.enum(['MEDICAL', 'FIRE', 'SECURITY', 'LIFT_STUCK']),
  message: z.string().max(300).optional(),
});

gateRouter.get(
  '/passes',
  requireFlatAccess,
  async (req: AuthenticatedRequest, res) => {
    const flatId = String(req.query.flatId);
    const passes = await prisma.gatePass.findMany({
      where: { flatId },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    res.json({ passes });
  },
);

gateRouter.post(
  '/passes',
  validateBody(CreateVisitorPreApproveSchema),
  requireFlatAccess,
  async (req: AuthenticatedRequest, res) => {
    const body = req.body as z.infer<typeof CreateVisitorPreApproveSchema>;
    const flat = await prisma.flat.findUnique({ where: { id: body.flatId } });
    if (!flat) {
      res.status(404).json({ error: 'Flat not found' });
      return;
    }

    const validFrom = new Date();
    const validUntil = new Date(
      validFrom.getTime() + body.validHours * 60 * 60 * 1000,
    );

    const pass = await prisma.gatePass.create({
      data: {
        societyId: flat.societyId,
        flatId: flat.id,
        createdById: req.auth!.userId,
        visitorName: body.visitorName,
        visitorPhone: body.visitorPhone,
        visitorType: body.visitorType,
        pinCode: generateGatePin(),
        qrToken: `NVJ-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
        frequency: body.frequency,
        leaveAtGate: body.leaveAtGate,
        status: 'ACTIVE',
        validFrom,
        validUntil,
      },
    });

    res.status(201).json({ pass });
  },
);

gateRouter.delete('/passes/:passId', async (req: AuthenticatedRequest, res) => {
  const passId = String(req.params.passId);
  const existing = await prisma.gatePass.findUnique({ where: { id: passId } });
  if (!existing) {
    res.status(404).json({ error: 'Gate pass not found' });
    return;
  }

  const pass = await prisma.gatePass.update({
    where: { id: passId },
    data: { status: 'CANCELLED' },
  });
  res.json({ pass });
});

gateRouter.get('/my-pending-rings', async (req: AuthenticatedRequest, res) => {
  const userId = req.auth!.userId;
  const mappings = await prisma.residentFlatMapping.findMany({
    where: { userId, approvalStatus: 'APPROVED' },
    select: { flatId: true },
  });

  const flatIds = mappings.map((m) => m.flatId);
  if (flatIds.length === 0) {
    res.json({ rings: [] });
    return;
  }

  const twelveHoursAgo = new Date(Date.now() - 12 * 60 * 60 * 1000);
  const rings = await prisma.visitorLog.findMany({
    where: {
      flatId: { in: flatIds },
      status: 'PENDING_APPROVAL',
      checkInAt: { gte: twelveHoursAgo },
    },
    include: {
      flat: { select: { id: true, flatNumber: true } },
      guard: { select: { name: true, phone: true } },
    },
    orderBy: { checkInAt: 'desc' },
    take: 10,
  });

  res.json({ rings });
});

gateRouter.get('/visitors', async (req: AuthenticatedRequest, res) => {
  const flatId = req.query.flatId ? String(req.query.flatId) : undefined;
  const societyId = req.query.societyId
    ? String(req.query.societyId)
    : undefined;

  if (!flatId && !societyId) {
    res.status(400).json({ error: 'flatId or societyId is required' });
    return;
  }

  if (societyId) {
    await cleanupExpiredVisitorPhotos(societyId);
  } else if (flatId) {
    const flat = await prisma.flat.findUnique({
      where: { id: flatId },
      select: { societyId: true },
    });
    if (flat) {
      await cleanupExpiredVisitorPhotos(flat.societyId);
    }
  }

  const logs = await prisma.visitorLog.findMany({
    where: {
      ...(flatId ? { flatId } : {}),
      ...(societyId ? { societyId } : {}),
    },
    include: {
      flat: { select: { flatNumber: true } },
    },
    orderBy: { checkInAt: 'desc' },
    take: 50,
  });

  res.json({ visitors: logs });
});

gateRouter.post(
  '/guard/verify-pass',
  requireRole('SECURITY_GUARD', 'COMMITTEE_ADMIN', 'SUPER_ADMIN'),
  validateBody(VerifyPassSchema),
  async (req: AuthenticatedRequest, res) => {
    const body = req.body as z.infer<typeof VerifyPassSchema>;
    const now = new Date();

    const pass = await prisma.gatePass.findFirst({
      where: {
        societyId: body.societyId,
        status: 'ACTIVE',
        validUntil: { gt: now },
        OR: [{ pinCode: body.pinOrToken }, { qrToken: body.pinOrToken }],
      },
      include: { flat: { select: { flatNumber: true } } },
    });

    if (!pass) {
      res.status(404).json({ error: 'Invalid or expired gate pass' });
      return;
    }

    const [updatedPass, log] = await prisma.$transaction([
      prisma.gatePass.update({
        where: { id: pass.id },
        data: { status: pass.frequency === 'ONCE' ? 'USED' : 'ACTIVE' },
      }),
      prisma.visitorLog.create({
        data: {
          societyId: pass.societyId,
          flatId: pass.flatId,
          gatePassId: pass.id,
          guardId: req.auth!.userId,
          visitorName: pass.visitorName,
          visitorPhone: pass.visitorPhone,
          visitorType: pass.visitorType,
          vehicleNumber: body.vehicleNumber,
          status: pass.leaveAtGate ? 'LEAVE_AT_GATE' : 'CHECKED_IN',
        },
        include: { flat: { select: { flatNumber: true } } },
      }),
    ]);

    emitToFlat(pass.flatId, 'visitor:checked_in', log);
    res.status(201).json({ pass: updatedPass, visitorLog: log });
  },
);

gateRouter.post(
  '/guard/walk-in',
  requireRole('SECURITY_GUARD', 'COMMITTEE_ADMIN', 'SUPER_ADMIN'),
  validateBody(WalkInVisitorSchema),
  async (req: AuthenticatedRequest, res) => {
    const body = req.body as z.infer<typeof WalkInVisitorSchema>;
    const fifteenSecAgo = new Date(Date.now() - 15 * 1000);
    const existingRecent = await prisma.visitorLog.findFirst({
      where: {
        societyId: body.societyId,
        flatId: body.flatId,
        visitorName: body.visitorName,
        visitorType: body.visitorType,
        status: 'PENDING_APPROVAL',
        checkInAt: { gte: fifteenSecAgo },
      },
      include: { flat: { select: { flatNumber: true } } },
      orderBy: { checkInAt: 'desc' },
    });

    if (existingRecent) {
      res.status(200).json({ visitorLog: existingRecent, deduplicated: true });
      return;
    }

    const log = await prisma.visitorLog.create({
      data: {
        societyId: body.societyId,
        flatId: body.flatId,
        guardId: req.auth!.userId,
        visitorName: body.visitorName,
        visitorPhone: body.visitorPhone,
        visitorType: body.visitorType,
        vehicleNumber: body.vehicleNumber,
        photoUrl: body.photoUrl,
        notes: body.notes,
        status: 'PENDING_APPROVAL',
      },
      include: { flat: { select: { flatNumber: true } } },
    });

    emitToFlat(body.flatId, 'visitor:ring', log);
    void cleanupExpiredVisitorPhotos(body.societyId);
    const push = await sendVisitorRingPush({
      flatId: body.flatId,
      flatNumber: log.flat.flatNumber,
      ringId: log.id,
      visitorName: log.visitorName,
      visitorType: log.visitorType,
    });
    res.status(201).json({ visitorLog: log, push });
  },
);

gateRouter.patch(
  '/visitors/:logId/decision',
  validateBody(DecisionSchema),
  async (req: AuthenticatedRequest, res) => {
    const logId = String(req.params.logId);
    const { decision } = req.body as z.infer<typeof DecisionSchema>;

    const log = await prisma.visitorLog.update({
      where: { id: logId },
      data: {
        status: decision === 'APPROVED' ? 'CHECKED_IN' : decision,
      },
      include: { flat: { select: { flatNumber: true } } },
    });

    emitToSociety(log.societyId, 'visitor:decision', log);
    res.json({ visitorLog: log });
  },
);

gateRouter.patch(
  '/visitors/:logId/checkout',
  requireRole('SECURITY_GUARD', 'COMMITTEE_ADMIN', 'SUPER_ADMIN'),
  async (req, res) => {
    const logId = String(req.params.logId);
    const log = await prisma.visitorLog.update({
      where: { id: logId },
      data: {
        status: 'CHECKED_OUT',
        checkOutAt: new Date(),
      },
      include: { flat: { select: { flatNumber: true } } },
    });

    emitToSociety(log.societyId, 'visitor:checked_out', log);
    res.json({ visitorLog: log });
  },
);

gateRouter.get('/sos', async (req, res) => {
  const societyId = String(req.query.societyId || '');
  if (!societyId) {
    res.status(400).json({ error: 'societyId is required' });
    return;
  }

  const alerts = await prisma.sosAlert.findMany({
    where: { societyId },
    include: {
      flat: { select: { flatNumber: true } },
      triggeredBy: { select: { name: true, phone: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 20,
  });

  res.json({ alerts });
});

gateRouter.post(
  '/sos',
  validateBody(TriggerSosSchema),
  async (req: AuthenticatedRequest, res) => {
    const body = req.body as z.infer<typeof TriggerSosSchema>;
    const alert = await prisma.sosAlert.create({
      data: {
        societyId: body.societyId,
        flatId: body.flatId,
        triggeredById: req.auth!.userId,
        alertType: body.alertType,
        message: body.message,
        status: 'ACTIVE',
      },
      include: {
        flat: { select: { flatNumber: true } },
        triggeredBy: { select: { name: true, phone: true } },
      },
    });

    emitToSociety(body.societyId, 'sos:alert', alert);
    res.status(201).json({ alert });
  },
);

gateRouter.patch(
  '/sos/:alertId/resolve',
  requireRole('SECURITY_GUARD', 'COMMITTEE_ADMIN', 'SUPER_ADMIN'),
  async (req: AuthenticatedRequest, res) => {
    const alertId = String(req.params.alertId);
    const alert = await prisma.sosAlert.update({
      where: { id: alertId },
      data: {
        status: 'RESOLVED',
        resolvedById: req.auth!.userId,
        resolvedAt: new Date(),
      },
    });
    emitToSociety(alert.societyId, 'sos:resolved', alert);
    res.json({ alert });
  },
);
