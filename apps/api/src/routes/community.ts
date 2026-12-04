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
  status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']).optional(),
  resolutionNote: z.string().trim().max(500).optional(),
  title: z.string().trim().min(3).max(120).optional(),
  description: z.string().trim().min(5).max(2000).optional(),
  category: z.string().trim().min(2).max(50).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
});

const UpdatePostSchema = z.object({
  content: z.string().trim().min(1).max(3000),
  category: z.enum(['FORUM', 'NOTICE', 'MARKETPLACE', 'PROPERTIES', 'POLL']).optional(),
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

communityRouter.patch(
  '/posts/:postId',
  validateBody(UpdatePostSchema),
  async (req: AuthenticatedRequest, res) => {
    const postId = String(req.params.postId);
    const body = req.body as z.infer<typeof UpdatePostSchema>;
    const existing = await prisma.forumPost.findUnique({ where: { id: postId } });
    if (!existing) {
      res.status(404).json({ error: 'Post not found' });
      return;
    }
    const isAdmin =
      req.auth!.role === 'COMMITTEE_ADMIN' || req.auth!.role === 'SUPER_ADMIN';
    if (existing.authorId !== req.auth!.userId && !isAdmin) {
      res.status(403).json({ error: 'Not allowed to edit this post' });
      return;
    }
    const post = await prisma.forumPost.update({
      where: { id: postId },
      data: {
        content: body.content,
        ...(body.category ? { category: body.category } : {}),
      },
    });
    res.json({ post });
  },
);

communityRouter.delete(
  '/posts/:postId',
  async (req: AuthenticatedRequest, res) => {
    const postId = String(req.params.postId);
    const existing = await prisma.forumPost.findUnique({ where: { id: postId } });
    if (!existing) {
      res.status(404).json({ error: 'Post not found' });
      return;
    }
    const isAdmin =
      req.auth!.role === 'COMMITTEE_ADMIN' || req.auth!.role === 'SUPER_ADMIN';
    if (existing.authorId !== req.auth!.userId && !isAdmin) {
      res.status(403).json({ error: 'Not allowed to delete this post' });
      return;
    }
    await prisma.forumPost.delete({ where: { id: postId } });
    res.json({ deleted: true });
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
  validateBody(UpdateTicketSchema),
  async (req: AuthenticatedRequest, res) => {
    const ticketId = String(req.params.ticketId);
    const body = req.body as z.infer<typeof UpdateTicketSchema>;
    const existing = await prisma.helpdeskTicket.findUnique({
      where: { id: ticketId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Ticket not found' });
      return;
    }
    const isAdmin =
      req.auth!.role === 'COMMITTEE_ADMIN' || req.auth!.role === 'SUPER_ADMIN';
    if (existing.createdById !== req.auth!.userId && !isAdmin) {
      res.status(403).json({ error: 'Not allowed to update this ticket' });
      return;
    }
    const ticket = await prisma.helpdeskTicket.update({
      where: { id: ticketId },
      data: {
        ...(body.title ? { title: body.title } : {}),
        ...(body.description ? { description: body.description } : {}),
        ...(body.category ? { category: body.category } : {}),
        ...(body.priority ? { priority: body.priority } : {}),
        ...(isAdmin && body.status ? { status: body.status } : {}),
        ...(isAdmin && body.resolutionNote !== undefined
          ? { resolutionNote: body.resolutionNote }
          : {}),
        ...(isAdmin && body.status === 'RESOLVED'
          ? { resolvedAt: new Date() }
          : {}),
      },
    });
    res.json({ ticket });
  },
);

communityRouter.delete(
  '/tickets/:ticketId',
  async (req: AuthenticatedRequest, res) => {
    const ticketId = String(req.params.ticketId);
    const existing = await prisma.helpdeskTicket.findUnique({
      where: { id: ticketId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Ticket not found' });
      return;
    }
    const isAdmin =
      req.auth!.role === 'COMMITTEE_ADMIN' || req.auth!.role === 'SUPER_ADMIN';
    if (existing.createdById !== req.auth!.userId && !isAdmin) {
      res.status(403).json({ error: 'Not allowed to delete this ticket' });
      return;
    }
    await prisma.helpdeskTicket.delete({ where: { id: ticketId } });
    res.json({ deleted: true });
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

communityRouter.patch(
  '/amenities/:amenityId',
  requireRole('COMMITTEE_ADMIN', 'SUPER_ADMIN'),
  validateBody(CreateAmenitySchema.partial()),
  async (req, res) => {
    const amenityId = String(req.params.amenityId);
    const body = req.body as Partial<z.infer<typeof CreateAmenitySchema>>;
    const amenity = await prisma.amenity.update({
      where: { id: amenityId },
      data: {
        ...(body.name ? { name: body.name } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.feePaise !== undefined
          ? { feePaise: body.feePaise, requiresPaid: body.feePaise > 0 }
          : {}),
        ...(body.maxCapacity !== undefined
          ? { maxCapacity: body.maxCapacity }
          : {}),
      },
    });
    res.json({ amenity });
  },
);

communityRouter.delete(
  '/amenities/:amenityId',
  requireRole('COMMITTEE_ADMIN', 'SUPER_ADMIN'),
  async (req, res) => {
    const amenityId = String(req.params.amenityId);
    await prisma.amenity.delete({ where: { id: amenityId } });
    res.json({ deleted: true });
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

communityRouter.patch(
  '/documents/:docId',
  requireRole('COMMITTEE_ADMIN', 'SUPER_ADMIN'),
  validateBody(CreateDocumentSchema.partial()),
  async (req, res) => {
    const docId = String(req.params.docId);
    const body = req.body as Partial<z.infer<typeof CreateDocumentSchema>>;
    const document = await prisma.societyDocument.update({
      where: { id: docId },
      data: {
        ...(body.title ? { title: body.title } : {}),
        ...(body.category ? { category: body.category } : {}),
        ...(body.fileUrl ? { fileUrl: body.fileUrl } : {}),
      },
    });
    res.json({ document });
  },
);

communityRouter.delete(
  '/documents/:docId',
  requireRole('COMMITTEE_ADMIN', 'SUPER_ADMIN'),
  async (req, res) => {
    const docId = String(req.params.docId);
    await prisma.societyDocument.delete({ where: { id: docId } });
    res.json({ deleted: true });
  },
);
