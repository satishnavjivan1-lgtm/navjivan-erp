import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, type AuthenticatedRequest } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

export const marketplaceRouter = Router();

marketplaceRouter.use(authenticate);

const CreatePropertySchema = z.object({
  societyId: z.string().optional(),
  flatId: z.string().optional(),
  propertyCategory: z.enum(['RESIDENTIAL', 'COMMERCIAL']),
  intent: z.enum(['SALE', 'RENT', 'FLATMATES']),
  bhk: z.string().optional(),
  buildingType: z.string().optional(),
  commercialType: z.string().optional(),
  city: z.string().trim().min(2).default('Ahmedabad'),
  availableFrom: z.string().optional(),
  pricePaise: z.number().int().min(0).default(0),
  description: z.string().trim().min(5).max(1000),
  contactPhone: z.string().trim().min(8).max(15),
});

const BookServiceSchema = z.object({
  categoryId: z.string().min(1),
  flatNumber: z.string().trim().min(1),
  scheduledDate: z.string().min(4),
  timeSlot: z.string().trim().min(2),
  couponCode: z.string().trim().optional(),
});

const DEFAULT_SERVICES = [
  {
    name: 'Home Cleaning',
    slug: 'home-cleaning',
    basePricePaise: 149900,
    rating: 4.8,
    description: 'Deep bathroom, kitchen, sofa & full-house cleaning',
  },
  {
    name: 'Home Painting',
    slug: 'home-painting',
    basePricePaise: 499900,
    rating: 4.9,
    description: 'Interior & exterior waterproof painting services',
  },
  {
    name: 'AC, Geyser & Appliances',
    slug: 'ac-appliance-repair',
    basePricePaise: 49900,
    rating: 4.8,
    description: 'AC service, geyser repair & appliance diagnostics',
  },
  {
    name: 'Plumbing, Electrician & Carpentry',
    slug: 'plumbing-electrician-carpentry',
    basePricePaise: 19900,
    rating: 4.7,
    description: 'Tap repair, switchboard fix, cupboard hinge & carpentry',
  },
  {
    name: 'Packers & Movers',
    slug: 'packers-movers',
    basePricePaise: 399900,
    rating: 4.8,
    description: 'Within city & intercity safe home shifting',
  },
  {
    name: 'Rent Agreement & Legal',
    slug: 'rent-agreement-legal',
    basePricePaise: 79900,
    rating: 4.8,
    description: 'Online stamped rent agreement & tenant verification',
  },
];

async function ensureDefaultServices() {
  const count = await prisma.homeServiceCategory.count();
  if (count === 0) {
    await prisma.homeServiceCategory.createMany({ data: DEFAULT_SERVICES });
  }
}

// --- HOMES / PROPERTIES ---

marketplaceRouter.get('/properties', async (req, res) => {
  const intent = req.query.intent ? String(req.query.intent) : undefined;
  const propertyCategory = req.query.category
    ? String(req.query.category)
    : undefined;
  const city = req.query.city ? String(req.query.city) : undefined;

  const listings = await prisma.propertyListing.findMany({
    where: {
      status: 'ACTIVE',
      ...(intent && intent !== 'ALL' ? { intent } : {}),
      ...(propertyCategory && propertyCategory !== 'ALL'
        ? { propertyCategory }
        : {}),
      ...(city && city !== 'ALL' ? { city } : {}),
    },
    include: {
      postedBy: { select: { name: true } },
      society: { select: { name: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  res.json({ listings });
});

marketplaceRouter.post(
  '/properties',
  validateBody(CreatePropertySchema),
  async (req: AuthenticatedRequest, res) => {
    const body = req.body as z.infer<typeof CreatePropertySchema>;
    const listing = await prisma.propertyListing.create({
      data: {
        societyId: body.societyId || null,
        flatId: body.flatId || null,
        postedById: req.auth!.userId,
        propertyCategory: body.propertyCategory,
        intent: body.intent,
        bhk: body.bhk,
        buildingType: body.buildingType,
        commercialType: body.commercialType,
        city: body.city,
        availableFrom: body.availableFrom ? new Date(body.availableFrom) : null,
        pricePaise: body.pricePaise,
        description: body.description,
        contactPhone: body.contactPhone,
      },
    });
    res.status(201).json({ listing });
  },
);

marketplaceRouter.patch(
  '/properties/:listingId',
  validateBody(CreatePropertySchema.partial()),
  async (req: AuthenticatedRequest, res) => {
    const listingId = String(req.params.listingId);
    const existing = await prisma.propertyListing.findUnique({
      where: { id: listingId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Property listing not found' });
      return;
    }
    const isAdmin =
      req.auth!.role === 'COMMITTEE_ADMIN' || req.auth!.role === 'SUPER_ADMIN';
    if (existing.postedById !== req.auth!.userId && !isAdmin) {
      res.status(403).json({ error: 'Not allowed to edit this listing' });
      return;
    }
    const body = req.body as Partial<z.infer<typeof CreatePropertySchema>>;
    const listing = await prisma.propertyListing.update({
      where: { id: listingId },
      data: {
        ...(body.propertyCategory
          ? { propertyCategory: body.propertyCategory }
          : {}),
        ...(body.intent ? { intent: body.intent } : {}),
        ...(body.bhk !== undefined ? { bhk: body.bhk } : {}),
        ...(body.buildingType !== undefined
          ? { buildingType: body.buildingType }
          : {}),
        ...(body.commercialType !== undefined
          ? { commercialType: body.commercialType }
          : {}),
        ...(body.city ? { city: body.city } : {}),
        ...(body.pricePaise !== undefined ? { pricePaise: body.pricePaise } : {}),
        ...(body.description ? { description: body.description } : {}),
        ...(body.contactPhone ? { contactPhone: body.contactPhone } : {}),
      },
    });
    res.json({ listing });
  },
);

marketplaceRouter.delete(
  '/properties/:listingId',
  async (req: AuthenticatedRequest, res) => {
    const listingId = String(req.params.listingId);
    const existing = await prisma.propertyListing.findUnique({
      where: { id: listingId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Property listing not found' });
      return;
    }
    const isAdmin =
      req.auth!.role === 'COMMITTEE_ADMIN' || req.auth!.role === 'SUPER_ADMIN';
    if (existing.postedById !== req.auth!.userId && !isAdmin) {
      res.status(403).json({ error: 'Not allowed to delete this listing' });
      return;
    }
    await prisma.propertyListing.delete({ where: { id: listingId } });
    res.json({ deleted: true });
  },
);

marketplaceRouter.get('/rent-estimate', (req, res) => {
  const bhk = String(req.query.bhk || '2 BHK');
  const areaSqFt = Number(req.query.areaSqFt || 1100);
  const city = String(req.query.city || 'Ahmedabad');

  const baseRatePerSqFt = city === 'Mumbai' ? 55 : city === 'Bangalore' ? 38 : 22;
  const bhkFactor = bhk.includes('3') ? 1.15 : bhk.includes('1') ? 0.9 : 1;
  const midRentRupees = Math.round(areaSqFt * baseRatePerSqFt * bhkFactor);

  res.json({
    city,
    bhk,
    areaSqFt,
    minRentPaise: Math.round(midRentRupees * 0.9) * 100,
    maxRentPaise: Math.round(midRentRupees * 1.12) * 100,
  });
});

// --- HOME SERVICES ---

marketplaceRouter.get('/services', async (_req, res) => {
  await ensureDefaultServices();
  const services = await prisma.homeServiceCategory.findMany({
    orderBy: { name: 'asc' },
  });
  res.json({ services });
});

marketplaceRouter.get(
  '/bookings',
  async (req: AuthenticatedRequest, res) => {
    const bookings = await prisma.serviceBooking.findMany({
      where: { userId: req.auth!.userId },
      include: { category: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ bookings });
  },
);

marketplaceRouter.post(
  '/bookings',
  validateBody(BookServiceSchema),
  async (req: AuthenticatedRequest, res) => {
    const body = req.body as z.infer<typeof BookServiceSchema>;
    const category = await prisma.homeServiceCategory.findUnique({
      where: { id: body.categoryId },
    });
    if (!category) {
      res.status(404).json({ error: 'Service category not found' });
      return;
    }

    let discountPct = 0;
    const normalizedCoupon = body.couponCode?.trim().toUpperCase();
    if (normalizedCoupon === 'NEWCLEAN10') discountPct = 10;
    if (normalizedCoupon === 'NEWCLEAN20') discountPct = 20;

    const finalPaise = Math.round(
      category.basePricePaise * (1 - discountPct / 100),
    );

    const booking = await prisma.serviceBooking.create({
      data: {
        categoryId: category.id,
        userId: req.auth!.userId,
        flatNumber: body.flatNumber,
        scheduledDate: new Date(body.scheduledDate),
        timeSlot: body.timeSlot,
        couponCode: normalizedCoupon || null,
        finalPaise,
      },
      include: { category: true },
    });

    res.status(201).json({ booking });
  },
);

marketplaceRouter.delete(
  '/bookings/:bookingId',
  async (req: AuthenticatedRequest, res) => {
    const bookingId = String(req.params.bookingId);
    const existing = await prisma.serviceBooking.findUnique({
      where: { id: bookingId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    if (
      existing.userId !== req.auth!.userId &&
      req.auth!.role !== 'COMMITTEE_ADMIN' &&
      req.auth!.role !== 'SUPER_ADMIN'
    ) {
      res.status(403).json({ error: 'Not allowed to cancel booking' });
      return;
    }
    await prisma.serviceBooking.delete({ where: { id: bookingId } });
    res.json({ deleted: true });
  },
);
