import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { connectDatabase } from '../config/database.js';
import { requireAuth } from '../middleware/auth.js';
import { sendPasswordResetEmail } from '../services/email.js';

const router = Router();
const authSchema = z.object({ email: z.string().email().max(200), password: z.string().min(8).max(128) });
const cookieName = () => process.env.COOKIE_NAME || 'ecard_token';
const emailConflict = error => error.code === 'P2002' && JSON.stringify(error.meta?.target || '').toLowerCase().includes('email');

function cookieOptions() {
  const selected = (process.env.COOKIE_SAME_SITE || 'lax').toLowerCase();
  const sameSite = ['lax', 'strict', 'none'].includes(selected) ? selected : 'lax';
  const secure = process.env.NODE_ENV === 'production' || sameSite === 'none';
  return { httpOnly: true, secure, sameSite, maxAge: 7 * 86400000, path: '/' };
}

function getPublicAppUrl() {
  try {
    const value = process.env.FRONTEND_URL || 'http://localhost:5173';
    const url = new URL(value.split(',')[0].trim());
    if (process.env.NODE_ENV === 'production' && url.protocol !== 'https:') return null;
    return url.origin;
  } catch { return null; }
}

function setSession(res, user) {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw Object.assign(new Error('JWT_SECRET must be configured with at least 32 characters.'), { status: 503 });
  }
  const token = jwt.sign({ sub: user.id, v: user.tokenVersion || 0 }, process.env.JWT_SECRET, { expiresIn: '7d' });
  res.cookie(cookieName(), token, cookieOptions());
}

router.post('/register', async (req, res, next) => {
  try {
    const data = authSchema.extend({ name: z.string().trim().min(1).max(100) }).parse(req.body);
    const db = await connectDatabase();
    const email = data.email.toLowerCase();
    const existing = await db.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) return res.status(409).json({ error: 'An account with this email already exists.' });
    const user = await db.user.create({
      data: { name: data.name, email, passwordHash: await bcrypt.hash(data.password, 12) },
    });
    setSession(res, user);
    res.status(201).json({ user: { id: user.id, name: user.name, email: user.email } });
  } catch (error) {
    if (emailConflict(error)) return res.status(409).json({ error: 'An account with this email already exists.' });
    next(error);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const data = authSchema.parse(req.body);
    const db = await connectDatabase();
    const user = await db.user.findUnique({ where: { email: data.email.toLowerCase() } });
    if (!user || !await bcrypt.compare(data.password, user.passwordHash)) {
      return res.status(401).json({ error: 'Email or password is incorrect.' });
    }
    setSession(res, user);
    res.json({ user: { id: user.id, name: user.name, email: user.email } });
  } catch (error) { next(error); }
});

router.post('/logout', (req, res) => {
  res.clearCookie(cookieName(), { ...cookieOptions(), maxAge: undefined });
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: { id: req.user.id, name: req.user.name, email: req.user.email } });
});

router.patch('/me', requireAuth, async (req, res, next) => {
  try {
    const data = z.object({
      name: z.string().trim().min(1).max(100).optional(),
      email: z.string().email().max(200).optional(),
      currentPassword: z.string().max(128).optional(),
      newPassword: z.string().min(8).max(128).optional(),
    }).strict().parse(req.body);
    const db = await connectDatabase();
    const account = await db.user.findUnique({ where: { id: req.user.id } });
    if (!account) return res.status(401).json({ error: 'Session is no longer valid.' });
    const changingCredential = Boolean(data.email || data.newPassword);
    if (changingCredential && (!data.currentPassword || !await bcrypt.compare(data.currentPassword, account.passwordHash))) {
      return res.status(400).json({ error: 'Current password is required and must be correct to change account credentials.' });
    }
    const update = {};
    if (data.name) update.name = data.name;
    if (data.email) update.email = data.email.toLowerCase();
    if (data.newPassword) {
      update.passwordHash = await bcrypt.hash(data.newPassword, 12);
      update.tokenVersion = { increment: 1 };
    }
    try {
      const updated = await db.user.update({ where: { id: account.id }, data: update });
      res.json({ user: { id: updated.id, name: updated.name, email: updated.email } });
    } catch (error) {
      if (emailConflict(error)) return res.status(409).json({ error: 'That email address is already in use.' });
      throw error;
    }
  } catch (error) { next(error); }
});

router.post('/forgot-password', async (req, res, next) => {
  try {
    const { email } = z.object({ email: z.string().email().max(200) }).parse(req.body);
    if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) {
      return res.status(503).json({ error: 'Password reset email is not configured. Ask the administrator to configure email delivery.' });
    }
    const appUrl = getPublicAppUrl();
    if (!appUrl) return res.status(503).json({ error: 'The public HTTPS application URL is not configured.' });
    const db = await connectDatabase();
    const user = await db.user.findUnique({ where: { email: email.toLowerCase() } });
    if (user) {
      const now = new Date();
      const token = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
      await db.$transaction(async tx => {
        await tx.passwordReset.deleteMany({ where: { OR: [{ userId: user.id }, { expiresAt: { lte: now } }] } });
        await tx.passwordReset.create({ data: { userId: user.id, tokenHash, expiresAt: new Date(now.getTime() + 30 * 60 * 1000) } });
      });
      try {
        await sendPasswordResetEmail({ to: user.email, resetUrl: appUrl + '/reset-password/' + token });
      } catch (error) {
        await db.passwordReset.deleteMany({ where: { userId: user.id, tokenHash } });
        console.error('Unable to send password reset email:', error.message);
      }
    }
    res.json({ message: 'If an account exists for that email, password reset instructions have been sent.' });
  } catch (error) { next(error); }
});

router.post('/reset-password', async (req, res, next) => {
  try {
    const data = z.object({ token: z.string().length(64), password: z.string().min(8).max(128) }).strict().parse(req.body);
    const db = await connectDatabase();
    const now = new Date();
    const tokenHash = crypto.createHash('sha256').update(data.token).digest('hex');
    const reset = await db.passwordReset.findFirst({ where: { tokenHash, expiresAt: { gt: now } } });
    if (!reset) {
      await db.passwordReset.deleteMany({ where: { expiresAt: { lte: now } } });
      return res.status(400).json({ error: 'This reset link is invalid or has expired.' });
    }
    const passwordHash = await bcrypt.hash(data.password, 12);
    const consumed = await db.$transaction(async tx => {
      const result = await tx.passwordReset.deleteMany({ where: { id: reset.id, expiresAt: { gt: now } } });
      if (result.count !== 1) return false;
      await tx.user.update({ where: { id: reset.userId }, data: { passwordHash, tokenVersion: { increment: 1 } } });
      await tx.passwordReset.deleteMany({ where: { userId: reset.userId } });
      return true;
    });
    if (!consumed) return res.status(400).json({ error: 'This reset link is invalid or has expired.' });
    res.json({ message: 'Password updated. You can now sign in.' });
  } catch (error) { next(error); }
});

export default router;
