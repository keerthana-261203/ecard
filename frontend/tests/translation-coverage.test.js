import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import english from '../src/i18n/en.js';
import tamil from '../src/i18n/ta.js';

const require = createRequire(import.meta.url);
const { parse } = require('@babel/parser');
const sourceFiles = ['../src/App.jsx', '../src/Homepage.jsx', '../src/notifications.jsx'];
const translatableAttributes = new Set(['placeholder', 'title', 'aria-label', 'alt']);
const untranslatedExamples = new Set([
  'ECard', 'STUDIO', 'EC', 'Alex Morgan', 'you@example.com', 'hello@ecard.co',
  'hello@studionorth.co', 'studionorth.co', 'ecard.co / you', 'ecard.co/maya-bennett',
  'hello@yourstudio.com',
  'ecard.co/c/', 'your-name', 'yourwebsite.com', 'https://', 'https://calendly.com/your-name',
  '+1 (555) 000-0000', '9:41', '•••', 'J', 'A', 'M', 'WhatsApp', 'vCard', 'PNG',
]);

function collectInterfaceStrings(node, output) {
  if (!node || typeof node !== 'object') return;
  if (node.type === 'JSXText') {
    const value = node.value.trim();
    if (value) output.add(value);
  }
  if (node.type === 'JSXAttribute'
    && translatableAttributes.has(node.name?.name)
    && node.value?.type === 'StringLiteral'
    && node.value.value.trim()) output.add(node.value.value.trim());

  for (const [key, value] of Object.entries(node)) {
    if (['loc', 'start', 'end'].includes(key)) continue;
    if (Array.isArray(value)) value.forEach(child => collectInterfaceStrings(child, output));
    else if (value && typeof value === 'object') collectInterfaceStrings(value, output);
  }
}

test('static application interface text and accessibility labels have English and Tamil entries', () => {
  const strings = new Set();
  for (const file of sourceFiles) {
    const source = fs.readFileSync(new URL(file, import.meta.url), 'utf8');
    collectInterfaceStrings(parse(source, { sourceType: 'module', plugins: ['jsx'] }), strings);
  }

  const missing = [...strings].filter(value => !untranslatedExamples.has(value)
    && !/^[\p{P}\p{S}\p{N}\s/]+$/u.test(value)
    && (!(value in english) || !(value in tamil)));
  assert.deepEqual(missing, [], 'Add missing interface strings to both locale dictionaries.');

  for (const value of strings) {
    if (untranslatedExamples.has(value) || /^[\p{P}\p{S}\p{N}\s/]+$/u.test(value)) continue;
    assert.equal(english[value], value, `English locale key should remain the source string: ${value}`);
    assert.ok(tamil[value], `Tamil translation should be non-empty: ${value}`);
    assert.notEqual(tamil[value], value, `Tamil translation should differ from English: ${value}`);
  }
});
