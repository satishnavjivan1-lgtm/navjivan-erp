import jwt, { type SignOptions } from 'jsonwebtoken';
import type { UserRole } from '@navjivan/shared';

export interface AuthTokenPayload {
  userId: string;
  role: UserRole;
  activeFlatId?: string;
}

function getJwtSecret(): string {
  return process.env.JWT_SECRET || 'navjivan-erp-local-dev-secret-key-2026';
}

export function signAuthToken(payload: AuthTokenPayload): string {
  const expiresIn = (process.env.JWT_EXPIRES_IN || '365d') as SignOptions['expiresIn'];
  return jwt.sign(payload, getJwtSecret(), { expiresIn });
}

export function verifyAuthToken(token: string): AuthTokenPayload {
  return jwt.verify(token, getJwtSecret()) as AuthTokenPayload;
}
