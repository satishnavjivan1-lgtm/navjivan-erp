import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate, type AuthenticatedRequest } from '../middleware/auth';

export const societyRouter = Router();

societyRouter.use(authenticate);

societyRouter.get(
  '/:societyId/overview',
  async (req: AuthenticatedRequest, res) => {
    const societyId = String(req.params.societyId);
    const flatId = req.query.flatId ? String(req.query.flatId) : undefined;

    const society = await prisma.society.findUnique({
      where: { id: societyId },
      include: {
        _count: {
          select: { flats: true, wings: true, dailyHelps: true },
        },
      },
    });

    if (!society) {
      res.status(404).json({ error: 'Society not found' });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: req.auth!.userId },
      select: { id: true, name: true, phone: true, profileCompletion: true },
    });

    let totalDuePaise = 0;
    let dueCount = 0;
    if (flatId) {
      const dues = await prisma.maintenanceInvoice.findMany({
        where: { flatId, status: { in: ['DUE', 'PARTIAL', 'OVERDUE'] } },
      });
      dueCount = dues.length;
      totalDuePaise = dues.reduce(
        (sum, inv) => sum + Math.max(0, inv.totalPaise - inv.paidPaise),
        0,
      );
    }

    const recentNotices = await prisma.forumPost.findMany({
      where: { societyId, category: 'NOTICE' },
      orderBy: [{ isPinned: 'desc' }, { createdAt: 'desc' }],
      take: 3,
      select: { id: true, content: true, createdAt: true },
    });

    res.json({
      society,
      user,
      dueSummary: { totalDuePaise, dueCount },
      recentNotices,
    });
  },
);

societyRouter.get('/:societyId/contacts', async (req, res) => {
  const societyId = String(req.params.societyId);
  const category = req.query.category ? String(req.query.category) : undefined;

  const contacts = await prisma.societyContact.findMany({
    where: {
      societyId,
      ...(category && category !== 'ALL' ? { category } : {}),
    },
    orderBy: [{ category: 'asc' }, { name: 'asc' }],
  });

  res.json({ contacts });
});

societyRouter.get('/:societyId/committee', async (req, res) => {
  const societyId = String(req.params.societyId);

  const mappings = await prisma.residentFlatMapping.findMany({
    where: {
      approvalStatus: 'APPROVED',
      committeeRole: { not: null },
      flat: { societyId },
    },
    include: {
      user: { select: { id: true, name: true, phone: true, avatarUrl: true } },
      flat: { select: { id: true, flatNumber: true } },
    },
  });

  const committee = mappings
    .map((m) => ({
      id: m.id,
      userId: m.user.id,
      name: m.user.name,
      phone: m.user.phone,
      avatarUrl: m.user.avatarUrl,
      flatNumber: m.flat.flatNumber,
      committeeRole: m.committeeRole!,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  res.json({ committee });
});

societyRouter.get('/:societyId/directory', async (req, res) => {
  const societyId = String(req.params.societyId);
  const search = req.query.search ? String(req.query.search).trim() : '';

  const flats = await prisma.flat.findMany({
    where: {
      societyId,
      ...(search
        ? {
            OR: [
              { flatNumber: { contains: search } },
              {
                residents: {
                  some: {
                    approvalStatus: 'APPROVED',
                    user: { name: { contains: search } },
                  },
                },
              },
            ],
          }
        : {}),
    },
    include: {
      wing: { select: { name: true } },
      residents: {
        where: { approvalStatus: 'APPROVED' },
        include: {
          user: {
            select: { id: true, name: true, phone: true, avatarUrl: true },
          },
        },
      },
    },
    orderBy: [{ floor: 'asc' }, { flatNumber: 'asc' }],
  });

  flats.sort((a, b) => {
    const wingCmp = a.wing.name.localeCompare(b.wing.name);
    if (wingCmp !== 0) return wingCmp;
    if (a.floor !== b.floor) return a.floor - b.floor;
    return a.flatNumber.localeCompare(b.flatNumber, undefined, {
      numeric: true,
    });
  });

  res.json({ flats });
});
