import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { cleanupExpiredVisitorPhotos } from '../lib/photo-cleanup';
import {
  authenticate,
  requireRole,
  type AuthenticatedRequest,
} from '../middleware/auth';
import { validateBody } from '../middleware/validate';

export const adminRouter = Router();

adminRouter.use(authenticate, requireRole('SUPER_ADMIN', 'COMMITTEE_ADMIN'));

const CreateWingSchema = z.object({
  name: z.string().trim().min(1).max(20),
});

const CreateFlatSchema = z.object({
  wingId: z.string().min(1),
  flatNumber: z.string().trim().min(1).max(20),
  floor: z.number().int().min(0).max(100).default(1),
  areaSqFt: z.number().int().min(100).max(20000).default(1000),
  unitType: z.string().trim().min(1).max(30).default('2 BHK'),
});

const OnboardResidentSchema = z.object({
  phone: z.string().trim().regex(/^\+?[0-9]{10,13}$/),
  name: z.string().trim().min(2).max(80),
  flatId: z.string().min(1),
  residentType: z.enum(['OWNER', 'TENANT', 'FAMILY_MEMBER']).default('OWNER'),
  committeeRole: z
    .enum(['CHAIRMAN', 'SECRETARY', 'TREASURER', 'MEMBER'])
    .nullable()
    .optional(),
});

const UpdateMappingSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().regex(/^\+?[0-9]{10,13}$/).optional(),
  flatId: z.string().min(1).optional(),
  approvalStatus: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional(),
  committeeRole: z
    .enum(['CHAIRMAN', 'SECRETARY', 'TREASURER', 'MEMBER'])
    .nullable()
    .optional(),
  residentType: z.enum(['OWNER', 'TENANT', 'FAMILY_MEMBER']).optional(),
});

const UpdateWingSchema = z.object({
  name: z.string().trim().min(1).max(20),
});

const UpdateFlatSchema = z.object({
  flatNumber: z.string().trim().min(1).max(20).optional(),
  floor: z.number().int().min(0).max(100).optional(),
  areaSqFt: z.number().int().min(100).max(20000).optional(),
  unitType: z.string().trim().min(1).max(30).optional(),
});

const UpdateContactSchema = z.object({
  category: z
    .enum([
      'EMERGENCY',
      'SECURITY',
      'HOUSEKEEPING',
      'CAR_CLEANING',
      'MAINTENANCE',
    ])
    .optional(),
  name: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().min(3).max(20).optional(),
  roleTitle: z.string().trim().max(80).nullable().optional(),
});

const CreateContactSchema = z.object({
  category: z.enum([
    'EMERGENCY',
    'SECURITY',
    'HOUSEKEEPING',
    'CAR_CLEANING',
    'MAINTENANCE',
  ]),
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(3).max(20),
  roleTitle: z.string().trim().max(80).optional(),
});

adminRouter.get('/societies/:societyId/wings', async (req, res) => {
  const societyId = String(req.params.societyId);
  const wings = await prisma.wing.findMany({
    where: { societyId },
    include: { _count: { select: { flats: true } } },
    orderBy: { name: 'asc' },
  });
  res.json({ wings });
});

adminRouter.post(
  '/societies/:societyId/wings',
  validateBody(CreateWingSchema),
  async (req, res) => {
    const societyId = String(req.params.societyId);
    const { name } = req.body as z.infer<typeof CreateWingSchema>;
    const wing = await prisma.wing.create({
      data: { societyId, name: name.toUpperCase() },
    });
    res.status(201).json({ wing });
  },
);

adminRouter.patch(
  '/wings/:wingId',
  validateBody(UpdateWingSchema),
  async (req, res) => {
    const wingId = String(req.params.wingId);
    const { name } = req.body as z.infer<typeof UpdateWingSchema>;
    const wing = await prisma.wing.update({
      where: { id: wingId },
      data: { name: name.toUpperCase() },
    });
    res.json({ wing });
  },
);

adminRouter.delete('/wings/:wingId', async (req, res) => {
  const wingId = String(req.params.wingId);
  const flatCount = await prisma.flat.count({ where: { wingId } });
  if (flatCount > 0) {
    res.status(400).json({
      error: `Wing has ${flatCount} flat(s). Delete flats first before removing the wing.`,
    });
    return;
  }
  await prisma.wing.delete({ where: { id: wingId } });
  res.json({ deleted: true });
});

adminRouter.get('/societies/:societyId/flats', async (req, res) => {
  const societyId = String(req.params.societyId);
  const flats = await prisma.flat.findMany({
    where: { societyId },
    include: {
      wing: true,
      residents: {
        include: {
          user: { select: { id: true, name: true, phone: true, role: true } },
        },
      },
    },
    orderBy: { flatNumber: 'asc' },
  });
  res.json({ flats });
});

adminRouter.post(
  '/societies/:societyId/flats',
  validateBody(CreateFlatSchema),
  async (req, res) => {
    const societyId = String(req.params.societyId);
    const body = req.body as z.infer<typeof CreateFlatSchema>;
    const flat = await prisma.flat.create({
      data: {
        societyId,
        wingId: body.wingId,
        flatNumber: body.flatNumber.toUpperCase(),
        floor: body.floor,
        areaSqFt: body.areaSqFt,
        unitType: body.unitType,
      },
      include: { wing: true },
    });
    res.status(201).json({ flat });
  },
);

adminRouter.patch(
  '/flats/:flatId',
  validateBody(UpdateFlatSchema),
  async (req, res) => {
    const flatId = String(req.params.flatId);
    const body = req.body as z.infer<typeof UpdateFlatSchema>;
    const flat = await prisma.flat.update({
      where: { id: flatId },
      data: {
        ...(body.flatNumber ? { flatNumber: body.flatNumber.toUpperCase() } : {}),
        ...(body.floor !== undefined ? { floor: body.floor } : {}),
        ...(body.areaSqFt !== undefined ? { areaSqFt: body.areaSqFt } : {}),
        ...(body.unitType ? { unitType: body.unitType } : {}),
      },
      include: { wing: true },
    });
    res.json({ flat });
  },
);

adminRouter.delete('/flats/:flatId', async (req, res) => {
  const flatId = String(req.params.flatId);
  await prisma.flat.delete({ where: { id: flatId } });
  res.json({ deleted: true });
});

adminRouter.get('/societies/:societyId/residents', async (req, res) => {
  const societyId = String(req.params.societyId);
  const mappings = await prisma.residentFlatMapping.findMany({
    where: { flat: { societyId } },
    include: {
      user: {
        select: { id: true, name: true, phone: true, role: true, email: true },
      },
      flat: { select: { id: true, flatNumber: true } },
    },
    orderBy: [{ approvalStatus: 'asc' }, { createdAt: 'desc' }],
  });
  res.json({ residents: mappings });
});

adminRouter.post(
  '/societies/:societyId/residents',
  validateBody(OnboardResidentSchema),
  async (req, res) => {
    const body = req.body as z.infer<typeof OnboardResidentSchema>;

    const user = await prisma.user.upsert({
      where: { phone: body.phone },
      update: {
        name: body.name,
        ...(body.committeeRole ? { role: 'COMMITTEE_ADMIN' } : {}),
      },
      create: {
        phone: body.phone,
        name: body.name,
        role: body.committeeRole ? 'COMMITTEE_ADMIN' : 'RESIDENT',
      },
    });

    const mapping = await prisma.residentFlatMapping.upsert({
      where: { userId_flatId: { userId: user.id, flatId: body.flatId } },
      update: {
        residentType: body.residentType,
        committeeRole: body.committeeRole ?? null,
        approvalStatus: 'APPROVED',
      },
      create: {
        userId: user.id,
        flatId: body.flatId,
        residentType: body.residentType,
        committeeRole: body.committeeRole ?? null,
        approvalStatus: 'APPROVED',
        isPrimary: true,
      },
      include: {
        user: { select: { id: true, name: true, phone: true, role: true } },
        flat: { select: { id: true, flatNumber: true } },
      },
    });

    res.status(201).json({ resident: mapping });
  },
);

adminRouter.patch(
  '/residents/:mappingId',
  validateBody(UpdateMappingSchema),
  async (req, res) => {
    const mappingId = String(req.params.mappingId);
    const body = req.body as z.infer<typeof UpdateMappingSchema>;

    const existing = await prisma.residentFlatMapping.findUnique({
      where: { id: mappingId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Resident mapping not found' });
      return;
    }

    if (body.name || body.phone || body.committeeRole !== undefined) {
      await prisma.user.update({
        where: { id: existing.userId },
        data: {
          ...(body.name ? { name: body.name } : {}),
          ...(body.phone ? { phone: body.phone } : {}),
          ...(body.committeeRole !== undefined
            ? { role: body.committeeRole ? 'COMMITTEE_ADMIN' : 'RESIDENT' }
            : {}),
        },
      });
    }

    const updated = await prisma.residentFlatMapping.update({
      where: { id: mappingId },
      data: {
        ...(body.flatId ? { flatId: body.flatId } : {}),
        ...(body.approvalStatus ? { approvalStatus: body.approvalStatus } : {}),
        ...(body.residentType ? { residentType: body.residentType } : {}),
        ...(body.committeeRole !== undefined
          ? { committeeRole: body.committeeRole }
          : {}),
      },
      include: {
        user: { select: { id: true, name: true, phone: true, role: true } },
        flat: { select: { id: true, flatNumber: true } },
      },
    });

    res.json({ resident: updated });
  },
);

adminRouter.delete('/residents/:mappingId', async (req, res) => {
  const mappingId = String(req.params.mappingId);
  await prisma.residentFlatMapping.delete({ where: { id: mappingId } });
  res.json({ deleted: true });
});

adminRouter.post(
  '/societies/:societyId/contacts',
  validateBody(CreateContactSchema),
  async (req, res) => {
    const societyId = String(req.params.societyId);
    const body = req.body as z.infer<typeof CreateContactSchema>;
    const contact = await prisma.societyContact.create({
      data: { societyId, ...body },
    });
    res.status(201).json({ contact });
  },
);

const BulkGenerateInvoicesSchema = z.object({
  title: z.string().trim().min(2).max(100),
  billingPeriod: z.string().trim().min(2).max(40),
  dueDate: z.string().min(4),
  baseAmountPaise: z.number().int().positive(),
  solarCreditPaise: z.number().int().min(0).default(0),
});

const ReviewProofSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  reviewNotes: z.string().max(300).optional(),
});

adminRouter.patch(
  '/contacts/:contactId',
  validateBody(UpdateContactSchema),
  async (req, res) => {
    const contactId = String(req.params.contactId);
    const body = req.body as z.infer<typeof UpdateContactSchema>;
    const contact = await prisma.societyContact.update({
      where: { id: contactId },
      data: body,
    });
    res.json({ contact });
  },
);

adminRouter.delete('/contacts/:contactId', async (req, res) => {
  const contactId = String(req.params.contactId);
  await prisma.societyContact.delete({ where: { id: contactId } });
  res.json({ deleted: true });
});

adminRouter.post(
  '/societies/:societyId/invoices/bulk-generate',
  validateBody(BulkGenerateInvoicesSchema),
  async (req, res) => {
    const societyId = String(req.params.societyId);
    const body = req.body as z.infer<typeof BulkGenerateInvoicesSchema>;
    const dueDate = new Date(body.dueDate);
    const netAmountPaise = Math.max(
      0,
      body.baseAmountPaise - body.solarCreditPaise,
    );

    const flats = await prisma.flat.findMany({ where: { societyId } });
    const createdInvoices = await prisma.$transaction(async (tx) => {
      const results = [];
      for (const flat of flats) {
        const invoiceNumber = `INV/${Date.now().toString().slice(-5)}/${flat.flatNumber}`;
        const inv = await tx.maintenanceInvoice.create({
          data: {
            societyId,
            flatId: flat.id,
            invoiceNumber,
            title: body.title,
            billingPeriod: body.billingPeriod,
            dueDate,
            totalPaise: netAmountPaise,
            paidPaise: 0,
            status: 'DUE',
            lineItems: {
              create: [
                { label: body.title, amountPaise: body.baseAmountPaise },
                ...(body.solarCreditPaise > 0
                  ? [
                      {
                        label: 'Solar Credit',
                        amountPaise: -body.solarCreditPaise,
                      },
                    ]
                  : []),
              ],
            },
          },
        });

        const latest = await tx.ledgerEntry.findFirst({
          where: { flatId: flat.id },
          orderBy: [{ entryDate: 'desc' }, { createdAt: 'desc' }],
        });
        let runningBalance = latest?.balanceAfterPaise ?? 0;

        if (body.solarCreditPaise > 0) {
          runningBalance -= body.solarCreditPaise;
          await tx.ledgerEntry.create({
            data: {
              societyId,
              flatId: flat.id,
              invoiceId: inv.id,
              title: 'Solar Credit',
              refNumber: invoiceNumber,
              direction: 'CREDIT',
              entryType: 'SOLAR_CREDIT',
              amountPaise: body.solarCreditPaise,
              balanceAfterPaise: runningBalance,
            },
          });
        }

        runningBalance += body.baseAmountPaise;
        await tx.ledgerEntry.create({
          data: {
            societyId,
            flatId: flat.id,
            invoiceId: inv.id,
            title: `${body.title} for ${body.billingPeriod}`,
            refNumber: invoiceNumber,
            direction: 'DEBIT',
            entryType: 'MAINTENANCE_BILL',
            amountPaise: body.baseAmountPaise,
            balanceAfterPaise: runningBalance,
          },
        });

        results.push(inv);
      }
      return results;
    });

    res.status(201).json({
      generatedCount: createdInvoices.length,
      invoices: createdInvoices,
    });
  },
);

adminRouter.get('/societies/:societyId/payment-proofs', async (req, res) => {
  const societyId = String(req.params.societyId);
  const proofs = await prisma.offlinePaymentProof.findMany({
    where: { societyId },
    include: {
      flat: { select: { flatNumber: true } },
      submittedBy: { select: { name: true, phone: true } },
    },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
  });
  res.json({ proofs });
});

adminRouter.patch(
  '/payment-proofs/:proofId/review',
  validateBody(ReviewProofSchema),
  async (req: AuthenticatedRequest, res) => {
    const proofId = String(req.params.proofId);
    const body = req.body as z.infer<typeof ReviewProofSchema>;

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.offlinePaymentProof.findUnique({
        where: { id: proofId },
      });
      if (!existing) {
        throw new Error('Payment proof not found');
      }
      if (existing.status !== 'PENDING') {
        throw new Error('Payment proof already reviewed');
      }

      const proof = await tx.offlinePaymentProof.update({
        where: { id: proofId },
        data: {
          status: body.decision,
          reviewedById: req.auth!.userId,
          reviewNotes: body.reviewNotes,
          reviewedAt: new Date(),
        },
      });

      if (body.decision === 'APPROVED') {
        const invoiceIds = JSON.parse(existing.invoiceIdsJson) as string[];
        const invoices = await tx.maintenanceInvoice.findMany({
          where: { id: { in: invoiceIds }, flatId: existing.flatId },
        });

        await tx.paymentTransaction.create({
          data: {
            societyId: existing.societyId,
            flatId: existing.flatId,
            userId: existing.submittedById,
            amountPaise: existing.amountPaise,
            paymentMethod: existing.paymentMode,
            gatewayPaymentId: existing.referenceNumber,
            receiptNumber: `RCP/OFF/${Date.now().toString().slice(-6)}`,
            status: 'SUCCESS',
          },
        });

        const latest = await tx.ledgerEntry.findFirst({
          where: { flatId: existing.flatId },
          orderBy: [{ entryDate: 'desc' }, { createdAt: 'desc' }],
        });
        let runningBalance = (latest?.balanceAfterPaise ?? 0) - existing.amountPaise;

        for (const inv of invoices) {
          await tx.maintenanceInvoice.update({
            where: { id: inv.id },
            data: { paidPaise: inv.totalPaise, status: 'PAID' },
          });
        }

        await tx.ledgerEntry.create({
          data: {
            societyId: existing.societyId,
            flatId: existing.flatId,
            invoiceId: invoices[0]?.id,
            title: 'Payment Successful.',
            description: `Verified ${existing.paymentMode} payment`,
            refNumber: existing.referenceNumber,
            direction: 'CREDIT',
            entryType: 'PAYMENT',
            amountPaise: existing.amountPaise,
            balanceAfterPaise: runningBalance,
          },
        });
      }

      return proof;
    });

    res.json({ proof: result });
  },
);

const PhotoRetentionSchema = z.object({
  visitorPhotoRetentionDays: z.number().int().min(1).max(365),
});

adminRouter.get('/societies/:societyId/photo-retention', async (req, res) => {
  const societyId = String(req.params.societyId);
  const society = await prisma.society.findUnique({
    where: { id: societyId },
    select: { id: true, visitorPhotoRetentionDays: true },
  });
  if (!society) {
    res.status(404).json({ error: 'Society not found' });
    return;
  }
  const activePhotoCount = await prisma.visitorLog.count({
    where: { societyId, photoUrl: { not: null } },
  });
  res.json({
    visitorPhotoRetentionDays: society.visitorPhotoRetentionDays,
    activePhotoCount,
  });
});

adminRouter.patch(
  '/societies/:societyId/photo-retention',
  validateBody(PhotoRetentionSchema),
  async (req, res) => {
    const societyId = String(req.params.societyId);
    const { visitorPhotoRetentionDays } = req.body as z.infer<
      typeof PhotoRetentionSchema
    >;

    const society = await prisma.society.update({
      where: { id: societyId },
      data: { visitorPhotoRetentionDays },
      select: { id: true, visitorPhotoRetentionDays: true },
    });

    const clearedCount = await cleanupExpiredVisitorPhotos(societyId, true);
    res.json({
      visitorPhotoRetentionDays: society.visitorPhotoRetentionDays,
      clearedCount,
    });
  },
);
