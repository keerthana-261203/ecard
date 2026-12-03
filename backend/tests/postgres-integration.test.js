import '../src/config/env.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import app from '../src/server.js';
import { connectDatabase } from '../src/config/database.js';

const enabled = Boolean(process.env.DATABASE_URL);

test('PostgreSQL-backed signup, private card CRUD, publishing, directory and saved connections', { skip: !enabled }, async t => {
  const resendKey = process.env.RESEND_API_KEY, emailFrom = process.env.EMAIL_FROM;
  delete process.env.RESEND_API_KEY;
  delete process.env.EMAIL_FROM;
  t.after(() => {
    if (resendKey === undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = resendKey;
    if (emailFrom === undefined) delete process.env.EMAIL_FROM; else process.env.EMAIL_FROM = emailFrom;
  });
  const db = await connectDatabase();
  const server = createServer(app);
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', error => error ? reject(error) : resolve()));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const email = `pg-test-${randomUUID()}@example.test`;
  let userId, secondUserId;
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    if (userId) await db.user.deleteMany({ where: { id: userId } });
    if (secondUserId) await db.user.deleteMany({ where: { id: secondUserId } });
  });

  const register = await fetch(origin + '/api/auth/register', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Postgres Test', email, password: 'a-long-test-password' }),
  });
  assert.equal(register.status, 201);
  const registration = await register.json();
  userId = registration.user.id;
  const sessionCookie = register.headers.get('set-cookie');
  assert.match(sessionCookie || '', /Max-Age=604800/i, 'session cookie should survive browser close for its seven-day lifetime');
  assert.match(sessionCookie || '', /HttpOnly/i);
  const cookie = sessionCookie?.split(';')[0];
  assert.ok(cookie);
  const request = (path, options = {}) => fetch(origin + path, {
    ...options,
    headers: { cookie, ...(options.body ? { 'content-type': 'application/json' } : {}), ...options.headers },
  });

  const restoredSession = await request('/api/auth/me');
  assert.equal(restoredSession.status, 200);
  assert.equal((await restoredSession.json()).user.id, userId);

  const incompleteCardResponse = await request('/api/cards', { method: 'POST', body: JSON.stringify({
    template: 'studio', cardName: 'Private Draft', profile: { name: '', title: '' },
  }) });
  assert.equal(incompleteCardResponse.status, 201);
  const incompleteCard = (await incompleteCardResponse.json()).card;
  const rejectedPublish = await request('/api/cards/' + incompleteCard._id + '/publish', { method: 'POST' });
  assert.equal(rejectedPublish.status, 400);
  const unchangedDraft = await request('/api/cards/' + incompleteCard._id);
  assert.equal(unchangedDraft.status, 200);
  assert.equal((await unchangedDraft.json()).card.status, 'draft');
  const publicDirectoryAfterRejectedPublish = await fetch(origin + '/api/directory');
  assert.equal((await publicDirectoryAfterRejectedPublish.json()).cards.some(item => item._id === incompleteCard._id), false);

  const create = await request('/api/cards', { method: 'POST', body: JSON.stringify({
    template: 'studio', cardName: 'Client Work', bookingUrl: 'https://calendly.com/postgres-test', profile: { name: 'Postgres Test', title: 'Engineer', email, links: [{ label: 'Site', url: 'https://example.test' }] },
  }) });
  assert.equal(create.status, 201);
  const { card } = await create.json();
  assert.equal(card.profile.links[0].label, 'Site');
  assert.equal(card.cardName, 'Client Work');
  assert.equal(card.status, 'draft');
  const savedCardResponse = await request('/api/cards/' + card._id + '/save', { method: 'POST' });
  assert.equal((await savedCardResponse.json()).card.status, 'saved');
  const draftAgain = await request('/api/cards/' + card._id + '/save-draft', { method: 'POST' });
  assert.equal((await draftAgain.json()).card.status, 'draft');
  const cardList = await request('/api/cards');
  assert.equal((await cardList.json()).cards.filter(item => item._id === card._id).length, 1);

  const privateRead = await request('/api/cards/' + card._id);
  assert.equal(privateRead.status, 200);
  assert.equal((await privateRead.json()).card.bookingUrl, 'https://calendly.com/postgres-test');
  const unsafeBooking = await request('/api/cards/' + card._id, { method: 'PATCH', body: JSON.stringify({ bookingUrl: 'javascript:alert(1)' }) });
  assert.equal(unsafeBooking.status, 400);
  const clearBooking = await request('/api/cards/' + card._id, { method: 'PATCH', body: JSON.stringify({ bookingUrl: null }) });
  assert.equal((await clearBooking.json()).card.bookingUrl, null);
  const setBooking = await request('/api/cards/' + card._id, { method: 'PATCH', body: JSON.stringify({ bookingUrl: 'https://calendly.com/postgres-test' }) });
  assert.equal((await setBooking.json()).card.bookingUrl, 'https://calendly.com/postgres-test');
  const privateDirectory = await fetch(origin + '/api/directory/card/' + card.slug);
  assert.equal(privateDirectory.status, 404);

  const patch = await request('/api/cards/' + card._id, { method: 'PATCH', body: JSON.stringify({ profile: { company: 'Postgres Works' } }) });
  assert.equal(patch.status, 200);
  assert.equal((await patch.json()).card.profile.name, 'Postgres Test');

  const publish = await request('/api/cards/' + card._id + '/publish', { method: 'POST' });
  assert.equal(publish.status, 200);
  const published = (await publish.json()).card;
  assert.equal(published.status, 'published');
  assert.ok(published.slug);
  const publicRead = await fetch(origin + '/api/directory/card/' + published.slug);
  assert.equal(publicRead.status, 200);
  const inquiryDisabled = await fetch(origin + '/api/directory/card/' + published.slug + '/inquiries', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Visitor', phone: '9876543210', email: 'visitor@example.test', message: 'Hello' }) });
  assert.equal(inquiryDisabled.status, 404);
  const publicCard = (await publicRead.json()).card;
  assert.equal(publicCard.owner, undefined);
  assert.equal(publicCard.bookingUrl, 'https://calendly.com/postgres-test');

  const directory = await fetch(origin + '/api/directory?q=Postgres');
  assert.equal(directory.status, 200);
  assert.ok((await directory.json()).cards.some(entry => entry._id === card._id));

  const save = await request('/api/directory/saved/' + card._id, { method: 'POST' });
  assert.equal(save.status, 201);
  const saved = await request('/api/directory/saved');
  const savedCards = (await saved.json()).cards;
  const savedEntry = savedCards.find(entry => entry._id === card._id);
  assert.ok(savedEntry);
  const savedId = savedEntry.savedConnectionId;
  const duplicateSave = await request('/api/directory/saved/' + card._id, { method: 'POST' });
  assert.equal(duplicateSave.status, 200);
  const duplicateResult = await duplicateSave.json();
  assert.equal(duplicateResult.alreadySaved, true);
  assert.equal(duplicateResult.savedConnectionId, savedId);
  const categoryCreate = await request('/api/directory/saved/categories', { method: 'POST', body: JSON.stringify({ name: 'Service Providers' }) });
  assert.equal(categoryCreate.status, 201);
  const categoryId = (await categoryCreate.json()).category.id;
  const caseDuplicate = await request('/api/directory/saved/categories', { method: 'POST', body: JSON.stringify({ name: 'service providers' }) });
  assert.equal(caseDuplicate.status, 409);
  const categoryRename = await request('/api/directory/saved/categories/' + categoryId, { method: 'PATCH', body: JSON.stringify({ name: 'Professional Contacts' }) });
  assert.equal(categoryRename.status, 200);
  const metadata = await request('/api/directory/saved/' + savedId, { method: 'PATCH', body: JSON.stringify({ note: 'Call about the kitchen project', isFavorite: true, categoryId }) });
  assert.equal(metadata.status, 200);
  const publicAgain = await fetch(origin + '/api/directory/card/' + published.slug);
  const publicPayload = await publicAgain.json();
  assert.equal(publicPayload.card.note, undefined);
  assert.equal(publicPayload.card.isFavorite, undefined);
  assert.equal(publicPayload.card.personalCategory, undefined);

  const secondRegister = await fetch(origin + '/api/auth/register', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Second Person', email: `pg-test-${randomUUID()}@example.test`, password: 'another-long-test-password' }),
  });
  assert.equal(secondRegister.status, 201);
  const secondCookie = secondRegister.headers.get('set-cookie')?.split(';')[0];
  secondUserId = (await secondRegister.json()).user.id;
  const secondCategories = await fetch(origin + '/api/directory/saved/categories', { headers: { cookie: secondCookie } });
  assert.deepEqual((await secondCategories.json()).categories, []);
  const foreignCategory = await fetch(origin + '/api/directory/saved/' + savedId, { method: 'PATCH', headers: { cookie: secondCookie, 'content-type': 'application/json' }, body: JSON.stringify({ categoryId }) });
  assert.equal(foreignCategory.status, 404);
  const unauthorized = await fetch(origin + '/api/directory/saved/' + savedId, { method: 'PATCH', headers: { cookie: secondCookie, 'content-type': 'application/json' }, body: JSON.stringify({ note: 'not yours' }) });
  assert.equal(unauthorized.status, 404);

  for (const type of ['QR_SCAN', 'PHONE_CLICK', 'WHATSAPP_CLICK', 'EMAIL_CLICK']) {
    const event = await fetch(origin + '/api/directory/card/' + published.slug + '/events', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type }) });
    assert.equal(event.status, 201);
  }
  const filteredSaved = await request('/api/directory/saved?favorites=true&categoryId=' + categoryId + '&q=kitchen');
  assert.equal((await filteredSaved.json()).cards.length, 1);
  const analytics = await request('/api/cards/analytics/summary');
  assert.deepEqual((await analytics.json()).analytics, { publicCards: 1, qrVisits: 1, phoneClicks: 1, whatsappClicks: 1, emailClicks: 1 });
  const vcard = await fetch(origin + '/api/directory/card/' + published.slug + '/vcard');
  assert.equal(vcard.status, 200);
  assert.match(vcard.headers.get('content-type'), /text\/vcard/);
  assert.match(await vcard.text(), /FN:Postgres Test/);

  const unpublish = await request('/api/cards/' + card._id + '/unpublish', { method: 'POST' });
  assert.equal(unpublish.status, 200);
  assert.equal((await unpublish.json()).card.status, 'saved');
  const hiddenInquiry = await fetch(origin + '/api/directory/card/' + published.slug + '/inquiries', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Visitor', phone: '9876543210', email: 'visitor@example.test', message: 'Hello' }) });
  assert.equal(hiddenInquiry.status, 404);
  assert.equal((await fetch(origin + '/api/directory/card/' + published.slug)).status, 404);
  const unavailableResponse = await request('/api/directory/saved');
  const unavailable = (await unavailableResponse.json()).cards.find(entry => entry.savedConnectionId === savedId);
  assert.equal(unavailable.unavailable, true);
  assert.equal(unavailable.note, 'Call about the kitchen project');
  assert.equal(unavailable.profile, undefined);
  assert.equal((await fetch(origin + '/api/directory/card/' + published.slug + '/vcard')).status, 404);

  const updateWhileHidden = await request('/api/cards/' + card._id, { method: 'PATCH', body: JSON.stringify({ profile: { phone: '+1 555 111 2222' } }) });
  assert.equal(updateWhileHidden.status, 200);
  const republish = await request('/api/cards/' + card._id + '/publish', { method: 'POST' });
  const restored = (await republish.json()).card;
  assert.equal(restored._id, card._id);
  assert.equal(restored.slug, published.slug);
  const inquiryOptIn = await request('/api/cards/' + card._id, { method: 'PATCH', body: JSON.stringify({ inquiriesEnabled: true }) });
  assert.equal((await inquiryOptIn.json()).card.inquiriesEnabled, true);
  const publicWithInquiry = (await (await fetch(origin + '/api/directory/card/' + published.slug)).json()).card;
  assert.equal(publicWithInquiry.inquiriesEnabled, true);
  const inquiryPayload = { name: 'Riya Visitor', phone: '+91 98765 43210', email: 'riya@example.test', message: 'Please call about the project.' };
  const inquiryLimitIp = '203.0.113.7';
  const inquirySubmit = await fetch(origin + '/api/directory/card/' + published.slug + '/inquiries', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': inquiryLimitIp }, body: JSON.stringify(inquiryPayload) });
  assert.equal(inquirySubmit.status, 201);
  const inquiryResult = await inquirySubmit.json();
  assert.equal(inquiryResult.ok, true);
  assert.equal(inquiryResult.notificationSent, false, 'email delivery is reported as unavailable when Resend is not configured');
  const invalidInquiry = await fetch(origin + '/api/directory/card/' + published.slug + '/inquiries', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.8' }, body: JSON.stringify({ ...inquiryPayload, email: 'not-an-email' }) });
  assert.equal(invalidInquiry.status, 400);
  for (let index = 0; index < 5; index++) {
    const extraInquiry = await fetch(origin + '/api/directory/card/' + published.slug + '/inquiries', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': inquiryLimitIp }, body: JSON.stringify({ ...inquiryPayload, name: `Visitor ${index}` }) });
    if (index < 4) assert.equal(extraInquiry.status, 201);
    else assert.equal(extraInquiry.status, 429);
  }
  const ownerInquiries = await request('/api/cards/inquiries');
  const ownerInquiryBody = await ownerInquiries.json();
  assert.equal(ownerInquiries.status, 200, JSON.stringify(ownerInquiryBody));
  const ownerInquiryList = ownerInquiryBody.inquiries;
  assert.equal(ownerInquiryList.length, 5);
  assert.equal(ownerInquiryList[0].message, inquiryPayload.message);
  assert.equal(ownerInquiryList[0].card.slug, published.slug);
  const persistedInquiries = await db.cardInquiry.findMany({ where: { cardId: card._id } });
  assert.equal(persistedInquiries.length, 5, 'submissions should be stored in PostgreSQL before success is returned');
  const foreignInquiries = await fetch(origin + '/api/cards/inquiries', { headers: { cookie: secondCookie } });
  assert.deepEqual((await foreignInquiries.json()).inquiries, []);
  const liveAfterRepublish = (await (await fetch(origin + '/api/directory/card/' + published.slug)).json()).card;
  assert.equal(liveAfterRepublish.profile.phone, '+1 555 111 2222');
  const syncedSaved = (await (await request('/api/directory/saved')).json()).cards.find(entry => entry.savedConnectionId === savedId);
  assert.equal(syncedSaved.profile.phone, '+1 555 111 2222');
  assert.equal(syncedSaved.note, 'Call about the kitchen project');
  assert.equal(syncedSaved.isFavorite, true);
  assert.equal(syncedSaved.personalCategory, 'Professional Contacts');
  assert.equal(syncedSaved.categoryId, categoryId);
  const categoryDelete = await request('/api/directory/saved/categories/' + categoryId, { method: 'DELETE' });
  assert.equal(categoryDelete.status, 200);
  const uncategorized = (await (await request('/api/directory/saved')).json()).cards.find(entry => entry.savedConnectionId === savedId);
  assert.equal(uncategorized.categoryId, null);
  assert.equal(uncategorized.personalCategory, null);
  assert.equal(uncategorized.note, 'Call about the kitchen project');
  assert.equal(uncategorized.isFavorite, true);

  const deleteCard = await request('/api/cards/' + card._id, { method: 'DELETE' });
  assert.equal(deleteCard.status, 200);
  const deletedSaved = (await (await request('/api/directory/saved')).json()).cards.find(entry => entry.savedConnectionId === savedId);
  assert.equal(deletedSaved.unavailableReason, 'deleted');
  assert.equal(deletedSaved.profile, undefined);
  assert.equal(deletedSaved.note, 'Call about the kitchen project');
  const remove = await request('/api/directory/saved/' + savedId, { method: 'DELETE' });
  assert.equal(remove.status, 200);
});
