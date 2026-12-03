import test from 'node:test';
import assert from 'node:assert/strict';
import { partitionCards } from '../src/cardCollection.js';

test('older cards with optional legacy fields absent stay visible in their existing lifecycle sections', () => {
  const oldSaved = { _id: 'old-saved', status: 'published', template: 'studio', profile: null, image: null };
  const oldDraft = { _id: 'old-draft', status: 'draft', template: null, profile: undefined };
  const { saved, drafts } = partitionCards([oldSaved, oldDraft]);
  assert.deepEqual(saved, [oldSaved]);
  assert.deepEqual(drafts, [oldDraft]);
  assert.equal(oldSaved.cardName, undefined);
  assert.equal(oldDraft.profile, undefined);
});

test('a newly created account with no cards gets genuine empty collections', () => {
  assert.deepEqual(partitionCards([]), { saved: [], drafts: [] });
});

test('unexpected card API data becomes a useful render error instead of an empty state', () => {
  assert.throws(() => partitionCards(undefined), /could not be displayed/i);
  assert.throws(() => partitionCards([{ _id: 'legacy', status: null }]), /unsupported status/i);
});
