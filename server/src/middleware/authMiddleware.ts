import type { NextFunction, Request, Response } from 'express';
import type { AuthUser } from '@glider/shared';
import { extractTokenFromRequest, verifySessionToken } from '../services/authService.js';
import { toPublicUser, userStore } from '../storage/userStore.js';

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

export async function attachUserIfPresent(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token = extractTokenFromRequest(req);
    if (token) {
      const payload = verifySessionToken(token);
      if (payload) {
        const stored = await userStore.findById(payload.sub);
        if (stored) {
          req.user = toPublicUser(stored);
        }
      }
    }
  } catch {
    // ignore invalid token
  }
  next();
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  if (!req.user) {
    const token = extractTokenFromRequest(req);
    if (token) {
      const payload = verifySessionToken(token);
      if (payload) {
        const stored = await userStore.findById(payload.sub);
        if (stored) {
          req.user = toPublicUser(stored);
        }
      }
    }
  }
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  next();
}
