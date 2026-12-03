import test from 'node:test';
import assert from 'node:assert/strict';
import { serializeCard } from '../src/routes/cards.js';
import { publicCard } from '../src/routes/directory.js';

const row = {
  id: '9a7d4bc0-04c1-4bb6-bbae-8d013c6db4a8', ownerId: 'c5b665fd-0f34-4f1a-8949-fca8db804641',
  slug: 'sam-lee', status: 'published', template: 'studio', profileName: 'Sam Lee', profileTitle: 'Designer',
  profileCompany: 'North', profileBio: 'Bio', profileEmail: 'sam@example.com', profilePhone: '123',
  profileWebsite: 'https://example.com', profileLocation: 'Remote',
  links: [{ id: 'link-id', label: 'Portfolio', url: 'https://example.com/work', sortOrder: 0 }],
  imageUrl: 'https://cdn.example/avatar.png', imagePublicId: 'ecard/avatar',
  companyLogoUrl: 'https://cdn.example/logo.png', companyLogoPublicId: 'ecard/company-logo', designAccent: '#df6948',
  designBackground: '#fffefa', isPublic: true, createdAt: new Date('2026-01-01T00:00:00Z'), updatedAt: new Date('2026-01-02T00:00:00Z'),
};

test('owned card serialization preserves the existing nested API contract', () => {
  const card = serializeCard(row);
  assert.equal(card._id, row.id);
  assert.equal(card.owner, row.ownerId);
  assert.deepEqual(card.profile.links, [{ _id: 'link-id', label: 'Portfolio', url: 'https://example.com/work' }]);
  assert.deepEqual(card.image, { url: row.imageUrl, publicId: row.imagePublicId });
  assert.deepEqual(card.companyLogo, { url: row.companyLogoUrl, publicId: row.companyLogoPublicId });
  assert.deepEqual(card.design, { accent: '#df6948', background: '#fffefa' });
  assert.equal(card.isPublic, true);
});

test('directory card serialization exposes only fields selected by the directory API', () => {
  const card = publicCard(row, 'directory');
  assert.deepEqual(Object.keys(card).sort(), ['_id', 'image', 'profile', 'slug', 'template']);
  assert.deepEqual(Object.keys(card.profile).sort(), ['company', 'location', 'name', 'title']);
  assert.equal(card.owner, undefined);
  assert.equal(card.profile.email, undefined);
});

test('public shared card serialization does not expose the owner or visibility flags', () => {
  const card = publicCard(row, 'public-card');
  assert.equal(card.profile.email, 'sam@example.com');
  assert.equal(card.design.accent, '#df6948');
  assert.equal(card.owner, undefined);
  assert.equal(card.isPublic, undefined);
  assert.equal(card.createdAt, undefined);
  assert.deepEqual(card.image, { url: row.imageUrl });
  assert.deepEqual(card.companyLogo, { url: row.companyLogoUrl });
});
