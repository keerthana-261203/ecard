import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCardShareData } from '../src/share.js';

test('all share methods use the same public card URL', () => {
  const share = buildCardShareData('https://ecard.example', 'maya-bennett', 'Maya Bennett');
  const expectedUrl = 'https://ecard.example/c/maya-bennett';

  assert.equal(share.url, expectedUrl);
  assert.equal(share.native.url, expectedUrl);
  assert.equal(new URL(share.whatsapp).searchParams.get('text'), "Maya Bennett's ECard: " + expectedUrl);
  assert.equal(new URL(share.email).searchParams.get('body'), "Maya Bennett's ECard: " + expectedUrl);
  assert.equal(new URL(share.sms).searchParams.get('body'), "Maya Bennett's ECard: " + expectedUrl);
});

test('share URLs encode the card slug consistently', () => {
  const share = buildCardShareData('https://ecard.example', 'name-with spaces', 'A Name');
  const expectedUrl = 'https://ecard.example/c/name-with%20spaces';

  assert.equal(share.url, expectedUrl);
  assert.equal(share.native.url, expectedUrl);
  assert.ok(new URL(share.whatsapp).searchParams.get('text').endsWith(expectedUrl));
  assert.ok(new URL(share.email).searchParams.get('body').endsWith(expectedUrl));
  assert.ok(new URL(share.sms).searchParams.get('body').endsWith(expectedUrl));
});
