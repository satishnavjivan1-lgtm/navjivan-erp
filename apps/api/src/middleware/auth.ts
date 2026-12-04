import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from '@navjivan/shared';
import { verifyAuthToken, type AuthTokenPayload } from '../lib/jwt';
import { prisma } from '../lib/prisma';

export interface AuthenticatedRequest extends Request {
  auth?: AuthTokenPayload;
}

/**
 * Verifies the Bearer JWT and attaches `req.auth`.
 */
export function authenticate(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication token required' });
    return;
  }

  const token = header.slice(7).trim();
  try {
    req.auth = verifyAuthToken(token);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

/**
 * Restricts route access to users matching one of the allowed roles.
 */
export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!allowedRoles.includes(req.auth.role)) {
      res.status(403).json({ error: 'Insufficient permissions for this action' });
      return;
    }
    next();
  };
}

/**
 * Ensures the caller is an approved resident of `:flatId` (or an admin).
 */
export async function requireFlatAccess(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  if (!req.auth) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  if (
    req.auth.role === 'SUPER_ADMIN' ||
    req.auth.role === 'COMMITTEE_ADMIN' ||
    req.auth.role === 'SECURITY_GUARD'
  ) {
    next();
    return;
  }

  const flatId = String(req.params.flatId || req.body?.flatId || req.query?.flatId || '');
  if (!flatId) {
    res.status(400).json({ error: 'flatId is required' });
    return;
  }

  const mapping = await prisma.residentFlatMapping.findUnique({
    where: { userId_flatId: { userId: req.auth.userId, flatId } },
  });

  if (!mapping || mapping.approvalStatus !== 'APPROVED') {
    res.status(403).json({ error: 'Access denied for this flat' });
    return;
  }

  next();
}
