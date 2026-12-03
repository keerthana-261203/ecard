import test from 'node:test';
import assert from 'node:assert/strict';
import english from '../src/i18n/en.js';
import tamil from '../src/i18n/ta.js';
import fs from 'node:fs';

test('English and Tamil resources have matching keys and translated interface samples', () => {
  assert.deepEqual(Object.keys(tamil).sort(), Object.keys(english).sort());
  assert.ok(Object.keys(tamil).length >= 400);
  for (const key of ['Home', 'Saved connections', 'Send an inquiry', 'Phone number']) {
    assert.equal(english[key], key);
    assert.ok(tamil[key]);
    assert.notEqual(tamil[key], key);
  }
});

test('user-entered business and inquiry values are excluded from automatic translation', () => {
  const app = fs.readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  const homepage = fs.readFileSync(new URL('../src/Homepage.jsx', import.meta.url), 'utf8');
  const observer = fs.readFileSync(new URL('../src/i18n/index.jsx', import.meta.url), 'utf8');
  assert.match(app, /<h3 data-user-content="true">\{name\}<\/h3>/);
  assert.match(app, /<h1 data-user-content="true">\{profile\.name\}<\/h1>/);
  assert.match(app, /<p data-user-content="true">\{item\.message\}<\/p>/);
  assert.match(app, /data-user-content=\"true\"[^>]*>\{item\.name\}/);
  assert.match(homepage, /<b data-user-content="true">\{name\}<\/b>/);
  assert.match(observer, /closest\?\.\('\[data-user-content\],script,style'\)/);
  assert.match(observer, /parent\.closest\('textarea,input'\)/);
});

test('language preference is restored from and persisted to local storage', () => {
  const i18n = fs.readFileSync(new URL('../src/i18n/index.jsx', import.meta.url), 'utf8');
  assert.match(i18n, /localStorage\.getItem\('ecard-language'\)/);
  assert.match(i18n, /localStorage\.setItem\('ecard-language', language\)/);
});
