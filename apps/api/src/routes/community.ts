import { Router } from 'express';
import { z } from 'zod';
import {
  CreateForumPostSchema,
  CreateHelpdeskTicketSchema,
} from '@navjivan/shared';
import { prisma } from '../lib/prisma';
import {
  authenticate,
  requireFlatAccess,
  requireRole,
  type AuthenticatedRequest,
} from '../middleware/auth';
import { validateBody } from '../middleware/validate';

export const communityRouter = Router();

communityRouter.use(authenticate);

const CreateCommentSchema = z.object({
  content: z.string().trim().min(1).max(1000),
});

const UpdateTicketSchema = z.object({
  status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']),
  resolutionNote: z.string().trim().max(500).optional(),
});

const CreateAmenitySchema = z.object({
  societyId: z.string().min(1),
  name: z.string().trim().min(2).max(80),
  description: z.string().max(300).optional(),
  feePaise: z.number().int().min(0).default(0),
  maxCapacity: z.number().int().min(1).default(20),
});

const BookAmenitySchema = z.object({
  flatId: z.string().min(1),
  bookingDate: z.string().min(4),
  timeSlot: z.string().trim().min(2).max(50),
});

const CreateDocumentSchema = z.object({
  societyId: z.string().min(1),
  title: z.string().trim().min(2).max(120),
  category: z.enum(['BYE_LAWS', 'AGM_MINUTES', 'AUDIT_REPORT', 'CIRCULAR']),
  fileUrl: z.string().trim().min(1),
});

// --- FORUM & NOTICES ---

communityRouter.get('/posts', async (req: AuthenticatedRequest, res) => {
  const societyId = String(req.query.societyId || '');
  if (!societyId) {
    res.status(400).json({ error: 'societyId is required' });
    return;
  }
  const category = req.query.category ? String(req.query.category) : undefined;

  const posts = await prisma.forumPost.findMany({
    where: {
      societyId,
      ...(category && category !== 'ALL' ? { category } : {}),
    },
    include: {
      author: { select: { id: true, name: true } },
      flat: { select: { flatNumber: true } },
      pollOptions: {
        include: {
          votes: { select: { userId: true } },
        },
      },
      comments: {
        include: { user: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'asc' },
      },
      likes: { select: { userId: true } },
    },
    orderBy: [{ isPinned: 'desc' }, { createdAt: 'desc' }],
    take: 50,
  });

  const userId = req.auth!.userId;
  const formatted = posts.map((p) => ({
    ...p,
    likesCount: p.likes.length,
    likedByMe: p.likes.some((l) => l.userId === userId),
    pollOptions: p.pollOptions.map((opt) => ({
      id: opt.id,
      label: opt.label,
      votesCount: opt.votes.length,
      votedByMe: opt.votes.some((v) => v.userId === userId),
    })),
  }));

  res.json({ posts: formatted });
});

communityRouter.post(
  '/posts',
  validateBody(CreateForumPostSchema),
  async (req: AuthenticatedRequest, res) => {
    const body = req.body as z.infer<typeof CreateForumPostSchema>;
    const isAdmin =
      req.auth!.role === 'COMMITTEE_ADMIN' || req.auth!.role === 'SUPER_ADMIN';

    const post = await prisma.forumPost.create({
      data: {
        societyId: body.societyId,
        authorId: req.auth!.userId,
        flatId: body.flatId,
        category: body.category,
        content: body.content,
        mediaUrlsJson: JSON.stringify(body.mediaUrls),
        isPinned: isAdmin && body.category === 'NOTICE',
        ...(body.pollOptions && body.pollOptions.length > 0
          ? {
              pollOptions: {
                create: body.pollOptions.map((label) => ({ label })),
              },
            }
          : {}),
      },
      include: {
        author: { select: { id: true, name: true } },
        flat: { select: { flatNumber: true } },
        pollOptions: true,
      },
    });

    res.status(201).json({ post });
  },
);

communityRouter.post(
  '/posts/:postId/like',
  async (req: AuthenticatedRequest, res) => {
    const postId = String(req.params.postId);
    const userId = req.auth!.userId;

    const existing = await prisma.postLike.findUnique({
      where: { postId_userId: { postId, userId } },
    });

    if (existing) {
      await prisma.postLike.delete({ where: { id: existing.id } });
      res.json({ liked: false });
      return;
    }

    await prisma.postLike.create({ data: { postId, userId } });
    res.json({ liked: true });
  },
);

communityRouter.post(
  '/posts/:postId/comments',
  validateBody(CreateCommentSchema),
  async (req: AuthenticatedRequest, res) => {
    const postId = String(req.params.postId);
    const { content } = req.body as z.infer<typeof CreateCommentSchema>;
    const comment = await prisma.postComment.create({
      data: {
        postId,
        userId: req.auth!.userId,
        content,
      },
      include: { user: { select: { id: true, name: true } } },
    });
    res.status(201).json({ comment });
  },
);

communityRouter.post(
  '/polls/:optionId/vote',
  async (req: AuthenticatedRequest, res) => {
    const optionId = String(req.params.optionId);
    const userId = req.auth!.userId;

    const option = await prisma.pollOption.findUnique({
      where: { id: optionId },
    });
    if (!option) {
      res.status(404).json({ error: 'Poll option not found' });
      return;
    }

    const siblingOptions = await prisma.pollOption.findMany({
      where: { postId: option.postId },
      select: { id: true },
    });

    await prisma.$transaction([
      prisma.pollVote.deleteMany({
        where: {
          userId,
          optionId: { in: siblingOptions.map((o) => o.id) },
        },
      }),
      prisma.pollVote.create({
        data: { optionId, userId },
      }),
    ]);

    res.json({ voted: true, optionId });
  },
);

// --- HELPDESK TICKETS ---

communityRouter.get('/tickets', async (req: AuthenticatedRequest, res) => {
  const societyId = req.query.societyId
    ? String(req.query.societyId)
    : undefined;
  const flatId = req.query.flatId ? String(req.query.flatId) : undefined;
  const isAdmin =
    req.auth!.role === 'COMMITTEE_ADMIN' || req.auth!.role === 'SUPER_ADMIN';

  const tickets = await prisma.helpdeskTicket.findMany({
    where: {
      ...(isAdmin && societyId ? { societyId } : {}),
      ...(!isAdmin && flatId ? { flatId } : {}),
      ...(flatId && isAdmin ? { flatId } : {}),
    },
    include: {
      flat: { select: { flatNumber: true } },
      createdBy: { select: { name: true, phone: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  res.json({ tickets });
});

communityRouter.post(
  '/tickets',
  validateBody(CreateHelpdeskTicketSchema),
  requireFlatAccess,
  async (req: AuthenticatedRequest, res) => {
    const body = req.body as z.infer<typeof CreateHelpdeskTicketSchema>;
    const flat = await prisma.flat.findUnique({ where: { id: body.flatId } });
    if (!flat) {
      res.status(404).json({ error: 'Flat not found' });
      return;
    }

    const ticket = await prisma.helpdeskTicket.create({
      data: {
        societyId: flat.societyId,
        flatId: flat.id,
        createdById: req.auth!.userId,
        category: body.category,
        title: body.title,
        description: body.description,
        priority: body.priority,
        photoUrl: body.photoUrl,
        status: 'OPEN',
      },
      include: { flat: { select: { flatNumber: true } } },
    });

    res.status(201).json({ ticket });
  },
);

communityRouter.patch(
  '/tickets/:ticketId',
  requireRole('COMMITTEE_ADMIN', 'SUPER_ADMIN'),
  validateBody(UpdateTicketSchema),
  async (req, res) => {
    const ticketId = String(req.params.ticketId);
    const body = req.body as z.infer<typeof UpdateTicketSchema>;
    const ticket = await prisma.helpdeskTicket.update({
      where: { id: ticketId },
      data: {
        status: body.status,
        resolutionNote: body.resolutionNote,
        ...(body.status === 'RESOLVED' ? { resolvedAt: new Date() } : {}),
      },
    });
    res.json({ ticket });
  },
);

// --- AMENITIES ---

communityRouter.get('/amenities', async (req, res) => {
  const societyId = String(req.query.societyId || '');
  if (!societyId) {
    res.status(400).json({ error: 'societyId is required' });
    return;
  }

  const amenities = await prisma.amenity.findMany({
    where: { societyId },
    include: {
      bookings: {
        where: { status: 'CONFIRMED' },
        include: { flat: { select: { flatNumber: true } } },
        orderBy: { bookingDate: 'asc' },
      },
    },
    orderBy: { name: 'asc' },
  });

  res.json({ amenities });
});

communityRouter.post(
  '/amenities',
  requireRole('COMMITTEE_ADMIN', 'SUPER_ADMIN'),
  validateBody(CreateAmenitySchema),
  async (req, res) => {
    const body = req.body as z.infer<typeof CreateAmenitySchema>;
    const amenity = await prisma.amenity.create({
      data: {
        ...body,
        requiresPaid: body.feePaise > 0,
      },
    });
    res.status(201).json({ amenity });
  },
);

communityRouter.post(
  '/amenities/:amenityId/book',
  validateBody(BookAmenitySchema),
  requireFlatAccess,
  async (req: AuthenticatedRequest, res) => {
    const amenityId = String(req.params.amenityId);
    const body = req.body as z.infer<typeof BookAmenitySchema>;

    const booking = await prisma.amenityBooking.create({
      data: {
        amenityId,
        flatId: body.flatId,
        userId: req.auth!.userId,
        bookingDate: new Date(body.bookingDate),
        timeSlot: body.timeSlot,
        status: 'CONFIRMED',
      },
    });

    res.status(201).json({ booking });
  },
);

// --- DOCUMENTS ---

communityRouter.get('/documents', async (req, res) => {
  const societyId = String(req.query.societyId || '');
  if (!societyId) {
    res.status(400).json({ error: 'societyId is required' });
    return;
  }

  const documents = await prisma.societyDocument.findMany({
    where: { societyId },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ documents });
});

communityRouter.post(
  '/documents',
  requireRole('COMMITTEE_ADMIN', 'SUPER_ADMIN'),
  validateBody(CreateDocumentSchema),
  async (req: AuthenticatedRequest, res) => {
    const body = req.body as z.infer<typeof CreateDocumentSchema>;
    const document = await prisma.societyDocument.create({
      data: {
        ...body,
        uploadedById: req.auth!.userId,
      },
    });
    res.status(201).json({ document });
  },
);
