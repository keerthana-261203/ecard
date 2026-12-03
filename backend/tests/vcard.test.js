import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildVCard, escapeVCardText, safeVCardFilename } from '../src/services/vcard.js';

test('vCard 3.0 includes only public values and preserves escaped Unicode text', () => {
  const output = buildVCard({ name: 'Asha Ñair', phone: '+91, 98765', email: 'asha@example.test', company: 'A;B', title: 'Designer', website: 'https://example.test', location: 'Pune, India' });
  assert.match(output, /VERSION:3\.0\r\n/);
  assert.match(output, /FN:Asha Ñair/);
  assert.match(output, /TEL;TYPE=CELL,VOICE:\+91\\, 98765/);
  assert.match(output, /ORG:A\\;B/);
  assert.match(output, /ADR;TYPE=WORK:;;Pune\\, India/);
  assert.match(output, /END:VCARD\r\n$/);
});

test('vCard omits blank and unsafe fields and escapes delimiters/newlines', () => {
  const output = buildVCard({ name: 'Name', phone: ' ', email: '', website: 'javascript:alert(1)', location: '' });
  assert.equal(output.includes('TEL;'), false);
  assert.equal(output.includes('EMAIL;'), false);
  assert.equal(output.includes('URL:'), false);
  assert.equal(output.includes('ADR;'), false);
  assert.equal(escapeVCardText('a,b;c\\d\ne'), 'a\\,b\\;c\\\\d\\ne');
  assert.equal(safeVCardFilename('../Asha?.vcf'), 'Asha.vcf');
});

test('vCard lines fold at the UTF-8 75-byte limit', () => {
  const output = buildVCard({ name: '界'.repeat(45) });
  const lines = output.split('\r\n').filter(Boolean);
  assert.ok(lines.every(line => Buffer.byteLength(line, 'utf8') <= 75));
  assert.ok(lines.some(line => line.startsWith(' ')));
});
