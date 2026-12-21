import { prisma } from './prisma';

const lastCleanupAt = new Map<string, number>();
const CLEANUP_INTERVAL_MS = 10 * 60 * 1000;

/**
 * Automatically clears `VisitorLog.photoUrl` for entries older than the society's
 * configured `visitorPhotoRetentionDays` (default 10 days).
 */
export async function cleanupExpiredVisitorPhotos(
  societyId: string,
  force = false,
): Promise<number> {
  if (!societyId) return 0;
  const now = Date.now();
  const prev = lastCleanupAt.get(societyId) ?? 0;
  if (!force && now - prev < CLEANUP_INTERVAL_MS) {
    return 0;
  }
  lastCleanupAt.set(societyId, now);

  try {
    const society = await prisma.society.findUnique({
      where: { id: societyId },
      select: { visitorPhotoRetentionDays: true },
    });
    const days = Math.min(
      365,
      Math.max(1, society?.visitorPhotoRetentionDays ?? 10),
    );
    const cutoff = new Date(now - days * 24 * 60 * 60 * 1000);

    const result = await prisma.visitorLog.updateMany({
      where: {
        societyId,
        photoUrl: { not: null },
        checkInAt: { lt: cutoff },
      },
      data: { photoUrl: null },
    });
    return result.count;
  } catch (err) {
    console.warn('cleanupExpiredVisitorPhotos error:', err);
    return 0;
  }
}
