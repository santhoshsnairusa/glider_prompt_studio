import crypto from 'node:crypto';
import { Router } from 'express';
import { createSampleProject } from '@glider/shared';
import {
  clearSessionCookie,
  hashPassword,
  setSessionCookie,
  signSessionToken,
  verifyPassword,
} from '../services/authService.js';
import { attachUserIfPresent, type AuthenticatedRequest } from '../middleware/authMiddleware.js';
import { toPublicUser, userStore } from '../storage/userStore.js';
import { projectStore } from '../storage/projectStore.js';

export const authRouter = Router();

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Return current signed-in user (or null)
authRouter.get('/me', attachUserIfPresent, (req: AuthenticatedRequest, res) => {
  return res.json({ user: req.user || null });
});

// Register a new user account with isolated private workspace
authRouter.post('/register', async (req, res) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!name) {
      return res.status(400).json({ error: 'Please enter your name.' });
    }
    if (!email || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    const existing = await userStore.findByEmail(email);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
    }

    const userId = `usr-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
    const created = await userStore.create({
      userId,
      email,
      name,
      passwordHash: hashPassword(password),
      plan: 'free',
    });

    // Seed a personal starter project strictly owned by this new user
    const starter = createSampleProject(`sample-${userId.slice(-6)}-${Date.now().toString(36)}`);
    starter.workflow.projectSetup.owner = created.name;
    await projectStore.create({
      ...starter,
      ownerUserId: created.userId,
      ownerEmail: created.email,
      sharedWith: [],
    });

    const token = signSessionToken(created.userId, created.email);
    setSessionCookie(res, token);

    return res.status(201).json({
      user: toPublicUser(created),
      token,
    });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Registration failed' });
  }
});

// Sign in to existing account
authRouter.post('/login', async (req, res) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = await userStore.findByEmail(email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signSessionToken(user.userId, user.email);
    setSessionCookie(res, token);

    return res.json({
      user: toPublicUser(user),
      token,
    });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Sign in failed' });
  }
});

// Sign out
authRouter.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  return res.json({ ok: true });
});
