import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

export const accountingRouter = Router();

accountingRouter.use(
  authenticate,
  requireRole('COMMITTEE_ADMIN', 'SUPER_ADMIN'),
);

const CreateVendorSchema = z.object({
  name: z.string().trim().min(2).max(100),
  category: z.string().trim().min(2).max(60),
  phone: z.string().trim().optional(),
  gstNumber: z.string().trim().optional(),
});

const CreateExpenseSchema = z.object({
  vendorId: z.string().optional(),
  category: z.string().trim().min(2).max(60),
  title: z.string().trim().min(2).max(120),
  amountPaise: z.number().int().positive(),
  refNumber: z.string().trim().optional(),
  expenseDate: z.string().optional(),
});

accountingRouter.get('/societies/:societyId/summary', async (req, res) => {
  const societyId = String(req.params.societyId);

  const [transactions, expenses, unpaidInvoices] = await Promise.all([
    prisma.paymentTransaction.findMany({
      where: { societyId, status: 'SUCCESS' },
    }),
    prisma.societyExpense.findMany({
      where: { societyId },
      include: { vendor: { select: { name: true } } },
      orderBy: { expenseDate: 'desc' },
    }),
    prisma.maintenanceInvoice.findMany({
      where: { societyId, status: { in: ['DUE', 'PARTIAL', 'OVERDUE'] } },
      include: { flat: { select: { id: true, flatNumber: true } } },
    }),
  ]);

  const totalCollectedPaise = transactions.reduce(
    (sum, t) => sum + t.amountPaise,
    0,
  );
  const totalExpensesPaise = expenses.reduce(
    (sum, e) => sum + e.amountPaise,
    0,
  );

  const defaulterMap = new Map<
    string,
    { flatId: string; flatNumber: string; duePaise: number; invoiceCount: number }
  >();

  for (const inv of unpaidInvoices) {
    const remaining = Math.max(0, inv.totalPaise - inv.paidPaise);
    if (remaining <= 0) continue;
    const prev = defaulterMap.get(inv.flatId) ?? {
      flatId: inv.flatId,
      flatNumber: inv.flat.flatNumber,
      duePaise: 0,
      invoiceCount: 0,
    };
    prev.duePaise += remaining;
    prev.invoiceCount += 1;
    defaulterMap.set(inv.flatId, prev);
  }

  const defaulters = Array.from(defaulterMap.values()).sort(
    (a, b) => b.duePaise - a.duePaise,
  );
  const totalPendingDuesPaise = defaulters.reduce(
    (sum, d) => sum + d.duePaise,
    0,
  );

  res.json({
    totalCollectedPaise,
    totalExpensesPaise,
    totalPendingDuesPaise,
    netBalancePaise: totalCollectedPaise - totalExpensesPaise,
    defaulters,
    recentExpenses: expenses.slice(0, 20),
  });
});

accountingRouter.get('/societies/:societyId/vendors', async (req, res) => {
  const societyId = String(req.params.societyId);
  const vendors = await prisma.vendor.findMany({
    where: { societyId },
    orderBy: { name: 'asc' },
  });
  res.json({ vendors });
});

accountingRouter.post(
  '/societies/:societyId/vendors',
  validateBody(CreateVendorSchema),
  async (req, res) => {
    const societyId = String(req.params.societyId);
    const body = req.body as z.infer<typeof CreateVendorSchema>;
    const vendor = await prisma.vendor.create({
      data: { societyId, ...body },
    });
    res.status(201).json({ vendor });
  },
);

accountingRouter.get('/societies/:societyId/expenses', async (req, res) => {
  const societyId = String(req.params.societyId);
  const expenses = await prisma.societyExpense.findMany({
    where: { societyId },
    include: { vendor: { select: { name: true } } },
    orderBy: { expenseDate: 'desc' },
  });
  res.json({ expenses });
});

accountingRouter.post(
  '/societies/:societyId/expenses',
  validateBody(CreateExpenseSchema),
  async (req, res) => {
    const societyId = String(req.params.societyId);
    const body = req.body as z.infer<typeof CreateExpenseSchema>;
    const expense = await prisma.societyExpense.create({
      data: {
        societyId,
        vendorId: body.vendorId || null,
        category: body.category,
        title: body.title,
        amountPaise: body.amountPaise,
        refNumber: body.refNumber,
        expenseDate: body.expenseDate ? new Date(body.expenseDate) : new Date(),
      },
      include: { vendor: { select: { name: true } } },
    });
    res.status(201).json({ expense });
  },
);

accountingRouter.patch(
  '/vendors/:vendorId',
  validateBody(CreateVendorSchema.partial()),
  async (req, res) => {
    const vendorId = String(req.params.vendorId);
    const body = req.body as Partial<z.infer<typeof CreateVendorSchema>>;
    const vendor = await prisma.vendor.update({
      where: { id: vendorId },
      data: body,
    });
    res.json({ vendor });
  },
);

accountingRouter.delete('/vendors/:vendorId', async (req, res) => {
  const vendorId = String(req.params.vendorId);
  await prisma.vendor.delete({ where: { id: vendorId } });
  res.json({ deleted: true });
});

accountingRouter.patch(
  '/expenses/:expenseId',
  validateBody(CreateExpenseSchema.partial()),
  async (req, res) => {
    const expenseId = String(req.params.expenseId);
    const body = req.body as Partial<z.infer<typeof CreateExpenseSchema>>;
    const expense = await prisma.societyExpense.update({
      where: { id: expenseId },
      data: {
        ...(body.vendorId !== undefined ? { vendorId: body.vendorId || null } : {}),
        ...(body.category ? { category: body.category } : {}),
        ...(body.title ? { title: body.title } : {}),
        ...(body.amountPaise !== undefined ? { amountPaise: body.amountPaise } : {}),
        ...(body.refNumber !== undefined ? { refNumber: body.refNumber } : {}),
      },
      include: { vendor: { select: { name: true } } },
    });
    res.json({ expense });
  },
);

accountingRouter.delete('/expenses/:expenseId', async (req, res) => {
  const expenseId = String(req.params.expenseId);
  await prisma.societyExpense.delete({ where: { id: expenseId } });
  res.json({ deleted: true });
});

accountingRouter.get('/societies/:societyId/export/csv', async (req, res) => {
  const societyId = String(req.params.societyId);
  const [transactions, expenses] = await Promise.all([
    prisma.paymentTransaction.findMany({
      where: { societyId, status: 'SUCCESS' },
      include: { flat: { select: { flatNumber: true } } },
      orderBy: { paidAt: 'desc' },
    }),
    prisma.societyExpense.findMany({
      where: { societyId },
      include: { vendor: { select: { name: true } } },
      orderBy: { expenseDate: 'desc' },
    }),
  ]);

  const rows: string[] = [
    'Type,Date,Party/Flat,Category/Method,Reference,Amount(INR)',
  ];

  for (const t of transactions) {
    rows.push(
      `INCOME,${t.paidAt.toISOString().slice(0, 10)},Flat ${t.flat.flatNumber},${t.paymentMethod},${t.receiptNumber},${(t.amountPaise / 100).toFixed(2)}`,
    );
  }
  for (const e of expenses) {
    const party = e.vendor?.name || 'Society Direct';
    rows.push(
      `EXPENSE,${e.expenseDate.toISOString().slice(0, 10)},"${party}",${e.category},${e.refNumber || ''},-${(e.amountPaise / 100).toFixed(2)}`,
    );
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="navjivan-erp-audit.csv"',
  );
  res.send(rows.join('\n'));
});
