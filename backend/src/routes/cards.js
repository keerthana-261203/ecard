import { Router } from 'express';
import { z } from 'zod';
import { randomBytes } from 'node:crypto';
import { connectDatabase } from '../config/database.js';
import { requireAuth } from '../middleware/auth.js';
import cloudinary from '../services/cloudinary.js';
import { profileImageUpload } from '../services/upload.js';

const router = Router();
const urlField = z.string().max(500).refine(value => value === '' || (() => {
  try { const url = new URL(value); return url.protocol === 'http:' || url.protocol === 'https:'; }
  catch { return false; }
})(), 'URL must use HTTP or HTTPS.');
const cardInput = z.object({
  cardName: z.string().trim().min(1).max(100).optional(),
  template: z.string().max(60).optional(),
  profile: z.object({
    name: z.string().max(100).optional(), title: z.string().max(120).optional(), company: z.string().max(120).optional(),
    bio: z.string().max(500).optional(), email: z.string().max(200).refine(value => !value || z.string().email().safeParse(value).success).optional(),
    phone: z.string().max(50).optional(), website: urlField.optional(), location: z.string().max(120).optional(),
    links: z.array(z.object({ label: z.string().max(40), url: urlField })).max(12).optional(),
  }).optional(),
  design: z.object({ accent: z.string().regex(/^#[\da-fA-F]{6}$/).optional(), background: z.string().regex(/^#[\da-fA-F]{6}$/).optional() }).optional(),
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(60).optional(),
  bookingUrl: z.union([urlField, z.null()]).optional(),
  inquiriesEnabled: z.boolean().optional(),
  isPublic: z.boolean().optional(),
}).strict();
const idSchema = z.string().uuid();
const prismaConflict = error => error.code === 'P2002';

export function serializeCard(card) {
  if (!card) return null;
  const result = {
    _id: card.id,
    owner: card.ownerId,
    slug: card.slug,
    status: card.status,
    cardName: card.cardName,
    template: card.template,
    profile: {
      name: card.profileName, title: card.profileTitle, company: card.profileCompany, bio: card.profileBio,
      email: card.profileEmail, phone: card.profilePhone, website: card.profileWebsite, location: card.profileLocation,
      links: (card.links || []).map(link => ({ _id: link.id, label: link.label, url: link.url })),
    },
    design: { accent: card.designAccent.trim(), background: card.designBackground.trim() },
    isPublic: card.isPublic,
    bookingUrl: card.bookingUrl,
    inquiriesEnabled: card.inquiriesEnabled,
    createdAt: card.createdAt,
    updatedAt: card.updatedAt,
  };
  if (card.imageUrl || card.imagePublicId) result.image = { url: card.imageUrl, publicId: card.imagePublicId };
  if (card.companyLogoUrl || card.companyLogoPublicId) result.companyLogo = { url: card.companyLogoUrl, publicId: card.companyLogoPublicId };
  return result;
}
const cardInclude = { links: { orderBy: { sortOrder: 'asc' } } };

function cardUpdateData(input) {
  const data = {};
  if (input.cardName !== undefined) data.cardName = input.cardName;
  if (input.template !== undefined) data.template = input.template;
  if (input.slug !== undefined) data.slug = input.slug;
  if (input.isPublic !== undefined) data.isPublic = input.isPublic;
  if (input.bookingUrl !== undefined) data.bookingUrl = input.bookingUrl === null ? null : (input.bookingUrl.trim() || null);
  if (input.inquiriesEnabled !== undefined) data.inquiriesEnabled = input.inquiriesEnabled;
  if (input.profile) {
    const columns = {
      name: 'profileName', title: 'profileTitle', company: 'profileCompany', bio: 'profileBio', email: 'profileEmail',
      phone: 'profilePhone', website: 'profileWebsite', location: 'profileLocation',
    };
    for (const [key, column] of Object.entries(columns)) if (input.profile[key] !== undefined) data[column] = input.profile[key];
  }
  if (input.design?.accent !== undefined) data.designAccent = input.design.accent;
  if (input.design?.background !== undefined) data.designBackground = input.design.background;
  return data;
}

async function replaceLinks(tx, cardId, links) {
  if (links === undefined) return;
  await tx.cardLink.deleteMany({ where: { cardId } });
  if (links.length) await tx.cardLink.createMany({ data: links.map((link, sortOrder) => ({ cardId, sortOrder, label: link.label, url: link.url })) });
}

router.use(requireAuth);

router.get('/inquiries', async (req, res, next) => {
  try {
    const db = await connectDatabase();
    const inquiries = await db.cardInquiry.findMany({
      where: { card: { ownerId: req.user.id } },
      orderBy: { createdAt: 'desc' }, take: 100,
      select: { id: true, name: true, phone: true, email: true, message: true, createdAt: true,
        card: { select: { id: true, slug: true, profileName: true } } },
    });
    res.json({ inquiries });
  } catch (error) { next(error); }
});

router.get('/', async (req, res, next) => {
  try {
    const db = await connectDatabase();
    const cards = await db.card.findMany({ where: { ownerId: req.user.id }, orderBy: { updatedAt: 'desc' }, include: cardInclude });
    res.json({ cards: cards.map(serializeCard) });
  } catch (error) { next(error); }
});

router.post('/', async (req, res, next) => {
  try {
    const input = cardInput.parse(req.body);
    const db = await connectDatabase();
    const card = await db.$transaction(async tx => {
      const created = await tx.card.create({ data: { ownerId: req.user.id, ...cardUpdateData(input) } });
      await replaceLinks(tx, created.id, input.profile?.links);
      return tx.card.findUnique({ where: { id: created.id }, include: cardInclude });
    });
    res.status(201).json({ card: serializeCard(card) });
  } catch (error) {
    if (prismaConflict(error)) return res.status(409).json({ error: 'That public URL is already in use.' });
    next(error);
  }
});

router.get('/analytics/summary', async (req, res, next) => {
  try {
    const db = await connectDatabase();
    const cards = await db.card.findMany({
      where: { ownerId: req.user.id, status: 'published', isPublic: true },
      select: { id: true },
    });
    const totals = { publicCards: cards.length, qrVisits: 0, phoneClicks: 0, whatsappClicks: 0, emailClicks: 0 };
    if (cards.length) {
      const groups = await db.cardEvent.groupBy({
        by: ['type'],
        where: { cardId: { in: cards.map(card => card.id) } },
        _count: { _all: true },
      });
      const counts = Object.fromEntries(groups.map(group => [group.type, group._count._all]));
      totals.qrVisits = counts.QR_SCAN || 0;
      totals.phoneClicks = counts.PHONE_CLICK || 0;
      totals.whatsappClicks = counts.WHATSAPP_CLICK || 0;
      totals.emailClicks = counts.EMAIL_CLICK || 0;
    }
    res.json({ analytics: totals });
  } catch (error) { next(error); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const id = idSchema.parse(req.params.id);
    const db = await connectDatabase();
    const card = await db.card.findFirst({ where: { id, ownerId: req.user.id }, include: cardInclude });
    if (!card) return res.status(404).json({ error: 'Card not found.' });
    res.json({ card: serializeCard(card) });
  } catch (error) { next(error); }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const id = idSchema.parse(req.params.id);
    const input = cardInput.parse(req.body);
    const db = await connectDatabase();
    const existing = await db.card.findFirst({ where: { id, ownerId: req.user.id }, select: { id: true } });
    if (!existing) return res.status(404).json({ error: 'Card not found.' });
    const card = await db.$transaction(async tx => {
      const updated = await tx.card.update({ where: { id }, data: cardUpdateData(input) });
      await replaceLinks(tx, id, input.profile?.links);
      return tx.card.findUnique({ where: { id: updated.id }, include: cardInclude });
    });
    res.json({ card: serializeCard(card) });
  } catch (error) {
    if (prismaConflict(error)) return res.status(409).json({ error: 'That public URL is already in use.' });
    next(error);
  }
});

router.post('/:id/publish', async (req, res, next) => {
  try {
    const id = idSchema.parse(req.params.id);
    const db = await connectDatabase();
    const card = await db.card.findFirst({ where: { id, ownerId: req.user.id }, include: cardInclude });
    if (!card) return res.status(404).json({ error: 'Card not found.' });
    if (!card.profileName || !card.profileTitle) return res.status(400).json({ error: 'Add your name and professional title before publishing.' });
    let slug = card.slug;
    if (!slug) {
      const base = card.profileName.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50).replace(/-+$/g, '') || 'card';
      slug = base + '-' + randomBytes(4).toString('hex');
    }
    const published = await db.card.update({ where: { id }, data: { slug, status: 'published' }, include: cardInclude });
    res.json({ card: serializeCard(published) });
  } catch (error) {
    if (prismaConflict(error)) return res.status(409).json({ error: 'That public URL is already in use. Edit your card URL and try again.' });
    next(error);
  }
});

router.post('/:id/save', async (req, res, next) => {
  try {
    const id = idSchema.parse(req.params.id);
    const db = await connectDatabase();
    const card = await db.card.findFirst({ where: { id, ownerId: req.user.id } });
    if (!card) return res.status(404).json({ error: 'Card not found.' });
    if (card.status === 'draft') {
      const saved = await db.card.update({ where: { id }, data: { status: 'saved' }, include: cardInclude });
      return res.json({ card: serializeCard(saved) });
    }
    res.json({ card: serializeCard(await db.card.findUnique({ where: { id }, include: cardInclude })) });
  } catch (error) { next(error); }
});

router.post('/:id/save-draft', async (req, res, next) => {
  try {
    const id = idSchema.parse(req.params.id);
    const db = await connectDatabase();
    const existing = await db.card.findFirst({ where: { id, ownerId: req.user.id } });
    if (!existing) return res.status(404).json({ error: 'Card not found.' });
    const card = await db.card.update({ where: { id }, data: { status: 'draft', slug: null }, include: cardInclude });
    res.json({ card: serializeCard(card) });
  } catch (error) { next(error); }
});

router.post('/:id/unpublish', async (req, res, next) => {
  try {
    const id = idSchema.parse(req.params.id);
    const db = await connectDatabase();
    const existing = await db.card.findFirst({ where: { id, ownerId: req.user.id } });
    if (!existing) return res.status(404).json({ error: 'Card not found.' });
    if (existing.status !== 'published') return res.status(409).json({ error: 'This card is already unpublished.' });
    const card = await db.card.update({ where: { id }, data: { status: 'saved' }, include: cardInclude });
    res.json({ card: serializeCard(card) });
  } catch (error) { next(error); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const id = idSchema.parse(req.params.id);
    const db = await connectDatabase();
    const card = await db.card.findFirst({ where: { id, ownerId: req.user.id } });
    if (!card) return res.status(404).json({ error: 'Card not found.' });
    await db.card.delete({ where: { id } });
    if (process.env.CLOUDINARY_API_SECRET) {
      await Promise.allSettled([card.imagePublicId, card.companyLogoPublicId].filter(Boolean).map(publicId => cloudinary.uploader.destroy(publicId)));
    }
    res.json({ ok: true });
  } catch (error) { next(error); }
});

router.post('/:id/image', profileImageUpload.single('image'), async (req, res, next) => {
  try {
    const id = idSchema.parse(req.params.id);
    if (!req.file) return res.status(400).json({ error: 'Choose a JPG, PNG, or WebP image under 5 MB.' });
    if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
      return res.status(503).json({ error: 'Image uploads are not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.' });
    }
    const db = await connectDatabase();
    const card = await db.card.findFirst({ where: { id, ownerId: req.user.id } });
    if (!card) return res.status(404).json({ error: 'Card not found.' });
    const uploaded = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream({ folder: 'ecard/profiles', resource_type: 'image' }, (error, result) => error ? reject(error) : resolve(result));
      stream.end(req.file.buffer);
    });
    await db.card.update({ where: { id }, data: { imageUrl: uploaded.secure_url, imagePublicId: uploaded.public_id } });
    if (card.imagePublicId) await cloudinary.uploader.destroy(card.imagePublicId).catch(console.error);
    res.json({ image: { url: uploaded.secure_url, publicId: uploaded.public_id } });
  } catch (error) { next(error); }
});

router.delete('/:id/image', async (req, res, next) => {
  try {
    const id = idSchema.parse(req.params.id);
    const db = await connectDatabase();
    const card = await db.card.findFirst({ where: { id, ownerId: req.user.id } });
    if (!card) return res.status(404).json({ error: 'Card not found.' });
    if (card.imagePublicId) await cloudinary.uploader.destroy(card.imagePublicId);
    await db.card.update({ where: { id }, data: { imageUrl: null, imagePublicId: null } });
    res.json({ ok: true });
  } catch (error) { next(error); }
});

router.post('/:id/company-logo', profileImageUpload.single('image'), async (req, res, next) => {
  try {
    const id = idSchema.parse(req.params.id);
    if (!req.file) return res.status(400).json({ error: 'Choose a JPG, PNG, or WebP logo under 5 MB.' });
    if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
      return res.status(503).json({ error: 'Image uploads are not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.' });
    }
    const db = await connectDatabase();
    const card = await db.card.findFirst({ where: { id, ownerId: req.user.id } });
    if (!card) return res.status(404).json({ error: 'Card not found.' });
    const uploaded = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream({ folder: 'ecard/company-logos', resource_type: 'image' }, (error, result) => error ? reject(error) : resolve(result));
      stream.end(req.file.buffer);
    });
    await db.card.update({ where: { id }, data: { companyLogoUrl: uploaded.secure_url, companyLogoPublicId: uploaded.public_id } });
    if (card.companyLogoPublicId) await cloudinary.uploader.destroy(card.companyLogoPublicId).catch(console.error);
    res.json({ companyLogo: { url: uploaded.secure_url, publicId: uploaded.public_id } });
  } catch (error) { next(error); }
});

router.delete('/:id/company-logo', async (req, res, next) => {
  try {
    const id = idSchema.parse(req.params.id);
    const db = await connectDatabase();
    const card = await db.card.findFirst({ where: { id, ownerId: req.user.id } });
    if (!card) return res.status(404).json({ error: 'Card not found.' });
    if (card.companyLogoPublicId) await cloudinary.uploader.destroy(card.companyLogoPublicId);
    await db.card.update({ where: { id }, data: { companyLogoUrl: null, companyLogoPublicId: null } });
    res.json({ ok: true });
  } catch (error) { next(error); }
});

export default router;
