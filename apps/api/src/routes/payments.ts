import { Router } from 'express';
import { z } from 'zod';
import { UploadPaymentProofSchema } from '@navjivan/shared';
import { prisma } from '../lib/prisma';
import {
  authenticate,
  requireFlatAccess,
  type AuthenticatedRequest,
} from '../middleware/auth';
import { validateBody } from '../middleware/validate';

export const paymentsRouter = Router();

paymentsRouter.use(authenticate);

const CheckoutSchema = z.object({
  flatId: z.string().min(1),
  invoiceIds: z.array(z.string().min(1)).min(1),
  paymentMethod: z.enum(['UPI', 'CARD', 'NETBANKING', 'WALLET']),
  upiApp: z.string().optional(),
});

async function getLatestLedgerBalance(flatId: string): Promise<number> {
  const latest = await prisma.ledgerEntry.findFirst({
    where: { flatId },
    orderBy: [{ entryDate: 'desc' }, { createdAt: 'desc' }],
  });
  return latest?.balanceAfterPaise ?? 0;
}

paymentsRouter.get(
  '/dues',
  requireFlatAccess,
  async (req: AuthenticatedRequest, res) => {
    const flatId = String(req.query.flatId);
    const invoices = await prisma.maintenanceInvoice.findMany({
      where: {
        flatId,
        status: { in: ['DUE', 'PARTIAL', 'OVERDUE'] },
      },
      include: { lineItems: true },
      orderBy: { dueDate: 'asc' },
    });

    const formatted = invoices.map((inv) => ({
      ...inv,
      remainingPaise: Math.max(0, inv.totalPaise - inv.paidPaise),
    }));

    const totalDuePaise = formatted.reduce(
      (sum, inv) => sum + inv.remainingPaise,
      0,
    );

    res.json({ totalDuePaise, invoices: formatted });
  },
);

paymentsRouter.get(
  '/ledger',
  requireFlatAccess,
  async (req: AuthenticatedRequest, res) => {
    const flatId = String(req.query.flatId);
    const fromStr = req.query.from ? String(req.query.from) : undefined;
    const toStr = req.query.to ? String(req.query.to) : undefined;

    const fromDate = fromStr ? new Date(fromStr) : undefined;
    const toDate = toStr ? new Date(toStr) : undefined;

    const priorEntry = fromDate
      ? await prisma.ledgerEntry.findFirst({
          where: { flatId, entryDate: { lt: fromDate } },
          orderBy: [{ entryDate: 'desc' }, { createdAt: 'desc' }],
        })
      : null;

    const entries = await prisma.ledgerEntry.findMany({
      where: {
        flatId,
        ...(fromDate || toDate
          ? {
              entryDate: {
                ...(fromDate ? { gte: fromDate } : {}),
                ...(toDate ? { lte: toDate } : {}),
              },
            }
          : {}),
      },
      orderBy: [{ entryDate: 'asc' }, { createdAt: 'asc' }],
    });

    const openingBalancePaise = priorEntry?.balanceAfterPaise ?? 0;
    const closingBalancePaise =
      entries.length > 0
        ? entries[entries.length - 1].balanceAfterPaise
        : openingBalancePaise;

    res.json({
      openingBalancePaise,
      closingBalancePaise,
      entries,
    });
  },
);

paymentsRouter.get(
  '/advance',
  requireFlatAccess,
  async (req: AuthenticatedRequest, res) => {
    const flatId = String(req.query.flatId);
    const flat = await prisma.flat.findUnique({
      where: { id: flatId },
      select: { id: true, flatNumber: true, advancePaise: true },
    });
    res.json({ flat });
  },
);

paymentsRouter.get(
  '/history',
  requireFlatAccess,
  async (req: AuthenticatedRequest, res) => {
    const flatId = String(req.query.flatId);
    const [transactions, proofs] = await Promise.all([
      prisma.paymentTransaction.findMany({
        where: { flatId },
        orderBy: { paidAt: 'desc' },
      }),
      prisma.offlinePaymentProof.findMany({
        where: { flatId },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    res.json({ transactions, proofs });
  },
);

paymentsRouter.post(
  '/proof',
  validateBody(UploadPaymentProofSchema),
  requireFlatAccess,
  async (req: AuthenticatedRequest, res) => {
    const body = req.body as z.infer<typeof UploadPaymentProofSchema>;
    const flat = await prisma.flat.findUnique({ where: { id: body.flatId } });
    if (!flat) {
      res.status(404).json({ error: 'Flat not found' });
      return;
    }

    const proof = await prisma.offlinePaymentProof.create({
      data: {
        societyId: flat.societyId,
        flatId: flat.id,
        submittedById: req.auth!.userId,
        invoiceIdsJson: JSON.stringify(body.invoiceIds),
        amountPaise: body.amountPaise,
        paymentMode: body.paymentMode,
        referenceNumber: body.referenceNumber,
        proofUrl: body.proofUrl,
        notes: body.notes,
        status: 'PENDING',
      },
    });

    res.status(201).json({ proof });
  },
);

paymentsRouter.post(
  '/checkout',
  validateBody(CheckoutSchema),
  requireFlatAccess,
  async (req: AuthenticatedRequest, res) => {
    const body = req.body as z.infer<typeof CheckoutSchema>;
    const flat = await prisma.flat.findUnique({ where: { id: body.flatId } });
    if (!flat) {
      res.status(404).json({ error: 'Flat not found' });
      return;
    }

    const result = await prisma.$transaction(async (tx) => {
      const invoices = await tx.maintenanceInvoice.findMany({
        where: {
          id: { in: body.invoiceIds },
          flatId: body.flatId,
          status: { in: ['DUE', 'PARTIAL', 'OVERDUE'] },
        },
      });

      if (invoices.length === 0) {
        throw new Error('No payable invoices selected');
      }

      const amountPaise = invoices.reduce(
        (sum, inv) => sum + Math.max(0, inv.totalPaise - inv.paidPaise),
        0,
      );

      const receiptNumber = `RCP/${Date.now().toString().slice(-8)}`;
      const transaction = await tx.paymentTransaction.create({
        data: {
          societyId: flat.societyId,
          flatId: flat.id,
          userId: req.auth!.userId,
          amountPaise,
          paymentMethod: body.paymentMethod,
          gatewayOrderId: `ORD_${Date.now()}`,
          gatewayPaymentId: `PAY_${Date.now()}`,
          receiptNumber,
          status: 'SUCCESS',
        },
      });

      const latestEntry = await tx.ledgerEntry.findFirst({
        where: { flatId: flat.id },
        orderBy: [{ entryDate: 'desc' }, { createdAt: 'desc' }],
      });
      let runningBalance = latestEntry?.balanceAfterPaise ?? 0;

      for (const inv of invoices) {
        const remaining = Math.max(0, inv.totalPaise - inv.paidPaise);
        await tx.maintenanceInvoice.update({
          where: { id: inv.id },
          data: { paidPaise: inv.totalPaise, status: 'PAID' },
        });
        runningBalance -= remaining;
        await tx.ledgerEntry.create({
          data: {
            societyId: flat.societyId,
            flatId: flat.id,
            invoiceId: inv.id,
            title: 'Payment Successful.',
            description: `${body.paymentMethod}${body.upiApp ? ` (${body.upiApp})` : ''} payment for ${inv.title}`,
            refNumber: inv.invoiceNumber,
            direction: 'CREDIT',
            entryType: 'PAYMENT',
            amountPaise: remaining,
            balanceAfterPaise: runningBalance,
          },
        });
      }

      return { transaction, paidInvoicesCount: invoices.length };
    });

    res.status(201).json(result);
  },
);
