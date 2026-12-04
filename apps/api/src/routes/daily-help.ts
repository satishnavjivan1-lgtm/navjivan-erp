import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import {
  authenticate,
  requireRole,
  type AuthenticatedRequest,
} from '../middleware/auth';
import { validateBody } from '../middleware/validate';

export const dailyHelpRouter = Router();

dailyHelpRouter.use(authenticate);

const CreateDailyHelpSchema = z.object({
  societyId: z.string().min(1),
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().optional(),
  category: z.enum([
    'COOK',
    'MAID',
    'NANNY',
    'STAFF',
    'MILKMAN',
    'DRIVER',
    'CAR_CLEANER',
  ]),
  experienceYears: z.number().int().min(0).max(50).default(1),
});

const UpdateDailyHelpSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().nullable().optional(),
  category: z
    .enum([
      'COOK',
      'MAID',
      'NANNY',
      'STAFF',
      'MILKMAN',
      'DRIVER',
      'CAR_CLEANER',
    ])
    .optional(),
  experienceYears: z.number().int().min(0).max(50).optional(),
  isVerified: z.boolean().optional(),
});

const AssignFlatSchema = z.object({
  flatId: z.string().min(1),
  timeSlot: z.string().trim().max(40).optional(),
});

dailyHelpRouter.get('/', async (req, res) => {
  const societyId = String(req.query.societyId || '');
  if (!societyId) {
    res.status(400).json({ error: 'societyId is required' });
    return;
  }
  const category = req.query.category ? String(req.query.category) : undefined;
  const search = req.query.search ? String(req.query.search).trim() : '';

  const items = await prisma.dailyHelp.findMany({
    where: {
      societyId,
      ...(category && category !== 'ALL' ? { category } : {}),
      ...(search ? { name: { contains: search } } : {}),
    },
    include: {
      _count: { select: { assignments: true } },
    },
    orderBy: [{ category: 'asc' }, { name: 'asc' }],
  });

  res.json({ dailyHelp: items });
});

dailyHelpRouter.post(
  '/',
  validateBody(CreateDailyHelpSchema),
  async (req, res) => {
    const body = req.body as z.infer<typeof CreateDailyHelpSchema>;
    const dailyHelp = await prisma.dailyHelp.create({
      data: {
        societyId: body.societyId,
        name: body.name,
        phone: body.phone,
        category: body.category,
        experienceYears: body.experienceYears,
        isVerified: true,
      },
      include: { _count: { select: { assignments: true } } },
    });
    res.status(201).json({ dailyHelp });
  },
);

dailyHelpRouter.patch(
  '/:id',
  validateBody(UpdateDailyHelpSchema),
  async (req, res) => {
    const id = String(req.params.id);
    const body = req.body as z.infer<typeof UpdateDailyHelpSchema>;
    const dailyHelp = await prisma.dailyHelp.update({
      where: { id },
      data: body,
      include: { _count: { select: { assignments: true } } },
    });
    res.json({ dailyHelp });
  },
);

dailyHelpRouter.delete('/:id', async (req, res) => {
  const id = String(req.params.id);
  await prisma.dailyHelp.delete({ where: { id } });
  res.json({ deleted: true });
});

dailyHelpRouter.post(
  '/:id/assign',
  validateBody(AssignFlatSchema),
  async (req, res) => {
    const dailyHelpId = String(req.params.id);
    const body = req.body as z.infer<typeof AssignFlatSchema>;
    const assignment = await prisma.dailyHelpFlatAssignment.upsert({
      where: {
        dailyHelpId_flatId: { dailyHelpId, flatId: body.flatId },
      },
      update: { timeSlot: body.timeSlot },
      create: {
        dailyHelpId,
        flatId: body.flatId,
        timeSlot: body.timeSlot,
      },
    });
    res.status(201).json({ assignment });
  },
);

dailyHelpRouter.post(
  '/:id/toggle-attendance',
  requireRole('SECURITY_GUARD', 'COMMITTEE_ADMIN', 'SUPER_ADMIN'),
  async (req: AuthenticatedRequest, res) => {
    const dailyHelpId = String(req.params.id);
    const staff = await prisma.dailyHelp.findUnique({
      where: { id: dailyHelpId },
    });
    if (!staff) {
      res.status(404).json({ error: 'Daily help profile not found' });
      return;
    }

    if (!staff.isInside) {
      const [updated, attendance] = await prisma.$transaction([
        prisma.dailyHelp.update({
          where: { id: dailyHelpId },
          data: { isInside: true },
        }),
        prisma.dailyHelpAttendance.create({
          data: { dailyHelpId },
        }),
      ]);
      res.json({ dailyHelp: updated, attendance });
      return;
    }

    const openLog = await prisma.dailyHelpAttendance.findFirst({
      where: { dailyHelpId, checkOutAt: null },
      orderBy: { checkInAt: 'desc' },
    });

    const [updated] = await prisma.$transaction([
      prisma.dailyHelp.update({
        where: { id: dailyHelpId },
        data: { isInside: false },
      }),
      ...(openLog
        ? [
            prisma.dailyHelpAttendance.update({
              where: { id: openLog.id },
              data: { checkOutAt: new Date() },
            }),
          ]
        : []),
    ]);

    res.json({ dailyHelp: updated });
  },
);
