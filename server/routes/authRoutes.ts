import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { hashPassword, issueToken, requireAuth, verifyPassword } from '../auth.ts';
import type { AuthenticatedRequest } from '../auth.ts';
import {
  createUser,
  findStoredUserByEmail,
  stripPassword,
  updateUserPreferences,
} from '../store.ts';

export const authRouter = Router();

const RegisterSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(80),
  email: z.string().trim().email('Please provide a valid email address.').max(140),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
});

const LoginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(140),
  password: z.string().min(1, 'Password is required.').max(128),
});

const PreferencesSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  theme: z.enum(['dark', 'light']).optional(),
  editorFontSize: z.number().int().min(11).max(22).optional(),
  autosaveEnabled: z.boolean().optional(),
  wordWrap: z.boolean().optional(),
});

authRouter.post('/register', (req, res) => {
  const parsed = RegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid registration data.' });
    return;
  }
  const existing = findStoredUserByEmail(parsed.data.email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }
  const user = createUser({
    name: parsed.data.name,
    email: parsed.data.email,
    passwordHash: hashPassword(parsed.data.password),
    isGuest: false,
  });
  const token = issueToken(user.id);
  res.status(201).json({ token, user });
});

authRouter.post('/login', (req, res) => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid credentials payload.' });
    return;
  }
  const stored = findStoredUserByEmail(parsed.data.email);
  if (!stored || !verifyPassword(parsed.data.password, stored.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  const token = issueToken(stored.id);
  res.json({ token, user: stripPassword(stored) });
});

/**
 * Creates a fresh, isolated private guest workspace so learners can explore
 * LogicLab immediately without sharing data across users.
 */
authRouter.post('/guest', (_req, res) => {
  const tag = crypto.randomBytes(4).toString('hex');
  const user = createUser({
    name: 'Learner Workspace',
    email: `guest-${tag}@workspace.local`,
    passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
    isGuest: true,
  });
  const token = issueToken(user.id);
  res.status(201).json({ token, user });
});

authRouter.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});

authRouter.patch('/preferences', requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = PreferencesSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid preferences.' });
    return;
  }
  const updated = updateUserPreferences(req.user!.id, parsed.data);
  if (!updated) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  res.json({ user: updated });
});
