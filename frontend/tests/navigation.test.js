import test from 'node:test';
import assert from 'node:assert/strict';
import { authSwitchPath, cardSaveReturnPath, savedConnectionPath } from '../src/navigation.js';

test('guest save return path restores the intended public card with a continue-save cue', () => {
  assert.equal(cardSaveReturnPath('maya-bennett'), '/c/maya-bennett?continueSave=1');
});

test('login and signup switching preserves returnTo and template context', () => {
  const returnTo = cardSaveReturnPath('maya-bennett');
  const toSignup = authSwitchPath({ register: false, templateId: 'studio', returnTo });
  const toLogin = authSwitchPath({ register: true, templateId: 'studio', returnTo });

  for (const href of [toSignup, toLogin]) {
    const url = new URL(href, 'https://ecard.example');
    assert.equal(url.searchParams.get('returnTo'), returnTo);
    assert.equal(url.searchParams.get('template'), 'studio');
  }
});

test('saved connection link targets its individual saved row', () => {
  assert.equal(savedConnectionPath('saved-123'), '/connections#saved-saved-123');
});
