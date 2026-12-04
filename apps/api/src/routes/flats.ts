import { Router } from 'express';
import { prisma } from '../lib/prisma';
import {
  authenticate,
  requireFlatAccess,
  type AuthenticatedRequest,
} from '../middleware/auth';

export const flatsRouter = Router();

flatsRouter.use(authenticate);

flatsRouter.get('/my', async (req: AuthenticatedRequest, res) => {
  const mappings = await prisma.residentFlatMapping.findMany({
    where: {
      userId: req.auth!.userId,
      approvalStatus: 'APPROVED',
    },
    include: {
      flat: {
        include: {
          wing: true,
          society: true,
        },
      },
    },
    orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
  });

  res.json({ flats: mappings });
});

flatsRouter.get(
  '/:flatId/summary',
  requireFlatAccess,
  async (req: AuthenticatedRequest, res) => {
    const flatId = String(req.params.flatId);

    const flat = await prisma.flat.findUnique({
      where: { id: flatId },
      include: {
        wing: true,
        society: true,
      },
    });

    if (!flat) {
      res.status(404).json({ error: 'Flat not found' });
      return;
    }

    const dueInvoices = await prisma.maintenanceInvoice.findMany({
      where: {
        flatId,
        status: { in: ['DUE', 'PARTIAL', 'OVERDUE'] },
      },
    });

    const totalDuePaise = dueInvoices.reduce(
      (sum, inv) => sum + Math.max(0, inv.totalPaise - inv.paidPaise),
      0,
    );

    const recentNoticesCount = await prisma.forumPost.count({
      where: {
        societyId: flat.societyId,
        category: 'NOTICE',
      },
    });

    res.json({
      flat,
      totalDuePaise,
      dueInvoiceCount: dueInvoices.length,
      recentNoticesCount,
    });
  },
);
