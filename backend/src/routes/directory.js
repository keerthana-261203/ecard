import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { connectDatabase } from '../config/database.js';
import { requireAuth } from '../middleware/auth.js';
import { buildVCard, vCardContentDisposition } from '../services/vcard.js';
import { sendInquiryNotificationEmail } from '../services/email.js';

const router = Router();
const inquiryRateLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: 'draft-7', legacyHeaders: false, handler: (_req, res) => res.status(429).json({ error: 'Too many inquiries were sent. Please try again later.' }) });
const escapeLike = value => value.replace(/[\\%_]/g, character => '\\' + character);
const cardInclude = { links: { orderBy: { sortOrder: 'asc' } } };

export function publicCard(card, mode = 'full') {
  const profile = {
    name: card.profileName, title: card.profileTitle, company: card.profileCompany,
    bio: card.profileBio, email: card.profileEmail, phone: card.profilePhone,
    website: card.profileWebsite, location: card.profileLocation,
    links: (card.links || []).map(link => ({ _id: link.id, label: link.label, url: link.url })),
  };
  if (mode === 'directory') {
    const result = { _id: card.id, slug: card.slug, template: card.template, profile: {
      name: profile.name, title: profile.title, company: profile.company, location: profile.location,
    } };
    if (card.imageUrl) result.image = { url: card.imageUrl };
    return result;
  }
  const result = { _id: card.id, slug: card.slug, template: card.template, profile, status: card.status, bookingUrl: card.bookingUrl || null, inquiriesEnabled: Boolean(card.inquiriesEnabled) };
  if (mode === 'full') {
    result.owner = card.ownerId;
    result.design = { accent: card.designAccent.trim(), background: card.designBackground.trim() };
    result.isPublic = card.isPublic;
    result.createdAt = card.createdAt;
    result.updatedAt = card.updatedAt;
  }
  if (card.imageUrl || card.imagePublicId) result.image = mode === 'full'
    ? { url: card.imageUrl, publicId: card.imagePublicId }
    : { url: card.imageUrl };
  if (card.companyLogoUrl || card.companyLogoPublicId) result.companyLogo = { url: card.companyLogoUrl };
  if (mode === 'public-card') result.design = { accent: card.designAccent.trim(), background: card.designBackground.trim() };
  return result;
}

router.get('/', async (req, res, next) => {
  try {
    const query = z.object({ q: z.string().max(80).optional(), location: z.string().max(100).optional(), company: z.string().max(100).optional() }).parse(req.query);
    const filters = [{ status: 'published' }, { isPublic: true }];
    const term = query.q ? { contains: escapeLike(query.q), mode: 'insensitive' } : null;
    if (term) filters.push({ OR: [
      { profileName: term }, { profileTitle: term }, { profileCompany: term },
    ] });
    if (query.location) filters.push({ profileLocation: { contains: escapeLike(query.location), mode: 'insensitive' } });
    if (query.company) filters.push({ profileCompany: { contains: escapeLike(query.company), mode: 'insensitive' } });
    const db = await connectDatabase();
    const cards = await db.card.findMany({ where: { AND: filters }, select: {
      id: true, slug: true, template: true, profileName: true, profileTitle: true, profileCompany: true,
      profileLocation: true, imageUrl: true,
    }, take: 50, orderBy: { updatedAt: 'desc' } });
    res.json({ cards: cards.map(card => publicCard(card, 'directory')) });
  } catch (error) { next(error); }
});

function serializeSavedConnection(entry) {
  const metadata = {
    savedConnectionId: entry.id,
    note: entry.note,
    isFavorite: entry.isFavorite,
    categoryId: entry.categoryId,
    category: entry.category ? { id: entry.category.id, name: entry.category.name } : null,
    personalCategory: entry.category?.name || null,
    savedAt: entry.createdAt,
    savedUpdatedAt: entry.updatedAt,
  };
  if (!entry.card) return {
    _id: entry.id, ...metadata, unavailable: true, unavailableReason: 'deleted',
  };
  if (entry.card.status !== 'published' || !entry.card.isPublic) return {
    _id: entry.cardId, ...metadata, unavailable: true, unavailableReason: 'private',
  };
  return { ...publicCard(entry.card, 'saved'), ...metadata, unavailable: false };
}

router.get('/saved', requireAuth, async (req, res, next) => {
  try {
    const query = z.object({
      q: z.string().trim().max(100).optional(),
      category: z.string().trim().max(60).optional(),
      categoryId: z.string().uuid().optional(),
      favorites: z.enum(['true', 'false']).optional(),
    }).parse(req.query);
    const db = await connectDatabase();
    const saved = await db.savedConnection.findMany({
      where: {
        userId: req.user.id,
        ...(query.categoryId ? { categoryId: query.categoryId } : {}),
        ...(query.category && !query.categoryId ? { category: { is: { name: query.category } } } : {}),
        ...(query.favorites ? { isFavorite: query.favorites === 'true' } : {}),
      },
      include: { card: { include: cardInclude }, category: true },
      orderBy: { updatedAt: 'desc' },
    });
    const search = query.q?.toLocaleLowerCase();
    const matches = search ? saved.filter(entry => {
      const card = entry.card;
      const fields = [entry.note, entry.category?.name, card?.profileName, card?.profileTitle,
        card?.profileCompany, card?.profileEmail, card?.profilePhone, card?.profileWebsite,
        card?.profileLocation, ...(card?.links || []).flatMap(link => [link.label, link.url])];
      return fields.some(value => value?.toLocaleLowerCase().includes(search));
    }) : saved;
    res.json({ cards: matches.map(serializeSavedConnection) });
  } catch (error) { next(error); }
});


const categoryNameSchema = z.string().trim().min(1).max(60);
const normalizeCategoryName = name => name.trim().toLowerCase();
const categoryConflict = error => error.code === 'P2002';

router.get('/saved/categories', requireAuth, async (req, res, next) => {
  try {
    const db = await connectDatabase();
    const categories = await db.savedCategory.findMany({
      where: { userId: req.user.id }, orderBy: { name: 'asc' },
      include: { _count: { select: { savedCards: true } } },
    });
    res.json({ categories: categories.map(({ id, name, createdAt, updatedAt, _count }) => ({ id, name, savedCount: _count.savedCards, createdAt, updatedAt })) });
  } catch (error) { next(error); }
});

router.post('/saved/categories', requireAuth, async (req, res, next) => {
  try {
    const name = categoryNameSchema.parse(req.body?.name);
    const db = await connectDatabase();
    const category = await db.savedCategory.create({ data: { userId: req.user.id, name, normalizedName: normalizeCategoryName(name) } });
    res.status(201).json({ category });
  } catch (error) {
    if (categoryConflict(error)) return res.status(409).json({ error: 'A category with that name already exists.' });
    next(error);
  }
});

router.patch('/saved/categories/:id', requireAuth, async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const name = categoryNameSchema.parse(req.body?.name);
    const db = await connectDatabase();
    const existing = await db.savedCategory.findFirst({ where: { id, userId: req.user.id }, select: { id: true } });
    if (!existing) return res.status(404).json({ error: 'Category not found.' });
    const category = await db.savedCategory.update({ where: { id }, data: { name, normalizedName: normalizeCategoryName(name) } });
    res.json({ category });
  } catch (error) {
    if (categoryConflict(error)) return res.status(409).json({ error: 'A category with that name already exists.' });
    next(error);
  }
});

router.delete('/saved/categories/:id', requireAuth, async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const db = await connectDatabase();
    const deleted = await db.savedCategory.deleteMany({ where: { id, userId: req.user.id } });
    if (!deleted.count) return res.status(404).json({ error: 'Category not found.' });
    res.json({ ok: true });
  } catch (error) { next(error); }
});

router.post('/saved/:id', requireAuth, async (req, res, next) => {
  try {
    const cardId = z.string().uuid().parse(req.params.id);
    const db = await connectDatabase();
    const card = await db.card.findFirst({ where: { id: cardId, status: 'published', isPublic: true }, select: { id: true } });
    if (!card) return res.status(404).json({ error: 'Public card not found.' });
    const existing = await db.savedConnection.findUnique({ where: { userId_cardId: { userId: req.user.id, cardId } }, select: { id: true } });
    if (existing) return res.json({ ok: true, alreadySaved: true, savedConnectionId: existing.id });
    try {
      const savedConnection = await db.savedConnection.create({ data: { userId: req.user.id, cardId }, select: { id: true } });
      return res.status(201).json({ ok: true, alreadySaved: false, savedConnectionId: savedConnection.id });
    } catch (error) {
      if (!categoryConflict(error)) throw error;
      const savedConnection = await db.savedConnection.findUnique({ where: { userId_cardId: { userId: req.user.id, cardId } }, select: { id: true } });
      if (!savedConnection) throw error;
      return res.json({ ok: true, alreadySaved: true, savedConnectionId: savedConnection.id });
    }
  } catch (error) { next(error); }
});

router.patch('/saved/:id', requireAuth, async (req, res, next) => {
  try {
    const savedId = z.string().uuid().parse(req.params.id);
    const input = z.object({
      note: z.string().max(2000).nullable().optional(),
      isFavorite: z.boolean().optional(),
      categoryId: z.string().uuid().nullable().optional(),
    }).strict().refine(data => Object.keys(data).length > 0, 'Provide at least one saved-card field to update.').parse(req.body);
    const db = await connectDatabase();
    const existing = await db.savedConnection.findFirst({ where: { id: savedId, userId: req.user.id } });
    if (!existing) return res.status(404).json({ error: 'Saved card not found.' });
    if (input.categoryId) {
      const category = await db.savedCategory.findFirst({ where: { id: input.categoryId, userId: req.user.id }, select: { id: true } });
      if (!category) return res.status(404).json({ error: 'Category not found.' });
    }
    const updated = await db.savedConnection.update({ where: { id: savedId }, data: input });
    const category = updated.categoryId ? await db.savedCategory.findUnique({ where: { id: updated.categoryId }, select: { id: true, name: true } }) : null;
    res.json({ savedConnection: {
      id: updated.id, note: updated.note, isFavorite: updated.isFavorite, categoryId: updated.categoryId, category,
      personalCategory: category?.name || null, updatedAt: updated.updatedAt,
    } });
  } catch (error) { next(error); }
});

router.delete('/saved/:id', requireAuth, async (req, res, next) => {
  try {
    const targetId = z.string().uuid().parse(req.params.id);
    const db = await connectDatabase();
    const entry = await db.savedConnection.findFirst({
      where: { userId: req.user.id, OR: [{ id: targetId }, { cardId: targetId }] },
      select: { id: true },
    });
    if (entry) await db.savedConnection.delete({ where: { id: entry.id } });
    res.json({ ok: true });
  } catch (error) { next(error); }
});

const inquiryInput = z.object({
  name: z.string().trim().min(1).max(100),
  phone: z.string().trim().min(7).max(50).refine(value => (value.match(/[0-9]/g) || []).length >= 7, 'Enter a valid phone number.'),
  email: z.string().trim().email().max(200),
  message: z.string().trim().min(1).max(2000),
}).strict();

router.post('/card/:slug/inquiries', inquiryRateLimit, async (req, res, next) => {
  try {
    const slug = z.string().max(60).parse(req.params.slug);
    const input = inquiryInput.parse(req.body);
    const db = await connectDatabase();
    const card = await db.card.findFirst({
      where: { slug, status: 'published', isPublic: true, inquiriesEnabled: true },
      select: { id: true, cardName: true, owner: { select: { name: true, email: true } } },
    });
    if (!card) return res.status(404).json({ error: 'Inquiries are unavailable for this card.' });
    await db.cardInquiry.create({ data: { cardId: card.id, ...input } });
    let notificationSent = false;
    if (card.owner.email && process.env.RESEND_API_KEY && process.env.EMAIL_FROM) {
      try {
        await sendInquiryNotificationEmail({ to: card.owner.email, ownerName: card.owner.name, cardName: card.cardName, ...input });
        notificationSent = true;
      } catch (emailError) {
        console.error('Inquiry notification delivery failed:', emailError.message);
      }
    }
    res.status(201).json({ ok: true, message: 'Your inquiry was received.', notificationSent });
  } catch (error) { next(error); }
});

router.get('/card/:slug/vcard', async (req, res, next) => {
  try {
    const slug = z.string().max(60).parse(req.params.slug);
    const db = await connectDatabase();
    const card = await db.card.findFirst({
      where: { slug, status: 'published', isPublic: true },
      select: { profileName: true, profileTitle: true, profileCompany: true, profileEmail: true,
        profilePhone: true, profileWebsite: true, profileLocation: true },
    });
    if (!card) return res.status(404).json({ error: 'This card is unavailable.' });
    const profile = {
      name: card.profileName, title: card.profileTitle, company: card.profileCompany,
      email: card.profileEmail, phone: card.profilePhone, website: card.profileWebsite, location: card.profileLocation,
    };
    res.set('Content-Type', 'text/vcard; charset=utf-8');
    res.set('Content-Disposition', vCardContentDisposition(profile.name));
    res.send(buildVCard(profile));
  } catch (error) { next(error); }
});

router.post('/card/:slug/events', async (req, res, next) => {
  try {
    const slug = z.string().max(60).parse(req.params.slug);
    const { type } = z.object({ type: z.enum(['QR_SCAN', 'PHONE_CLICK', 'WHATSAPP_CLICK', 'EMAIL_CLICK']) }).strict().parse(req.body);
    const db = await connectDatabase();
    const card = await db.card.findFirst({
      where: { slug, status: 'published', isPublic: true },
      select: { id: true },
    });
    if (!card) return res.status(404).json({ error: 'This card is unavailable.' });
    await db.cardEvent.create({ data: { cardId: card.id, type } });
    res.status(201).json({ ok: true });
  } catch (error) { next(error); }
});

router.get('/card/:slug', async (req, res, next) => {
  try {
    const slug = z.string().max(60).parse(req.params.slug);
    const db = await connectDatabase();
    const card = await db.card.findFirst({ where: { slug, status: 'published', isPublic: true }, include: cardInclude });
    if (!card) return res.status(404).json({ error: 'This card is unavailable.' });
    res.json({ card: publicCard(card, 'public-card') });
  } catch (error) { next(error); }
});

export default router;
