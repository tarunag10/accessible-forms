import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { JSDOM } from 'jsdom';

// localStorage must be blocked *before* the module loads, because the app reads
// saved notes at import time. Private browsing and strict storage policies throw
// on the property access itself, not only on write.
const html = fs.readFileSync('index.html', 'utf8');
const dom = new JSDOM(html, { url: 'https://accessible-forms-two.vercel.app/' });

Object.defineProperty(dom.window, 'localStorage', {
  get() {
    throw new Error('localStorage is blocked in this browser');
  },
  configurable: false
});

globalThis.window = dom.window;
globalThis.document = dom.window.document;
Object.defineProperty(globalThis, 'navigator', {
  value: dom.window.navigator,
  configurable: true
});
globalThis.HTMLElement = dom.window.HTMLElement;

const app = await import('../src/app.js');

test('the page still renders and takes review notes when localStorage throws on access', () => {
  assert.equal(document.querySelectorAll('.form-card').length, 5);
  assert.equal(document.querySelectorAll('#current-guidance .card').length, 3);
  assert.equal(document.querySelectorAll('#linter li').length, 5);

  const note = document.querySelector('[data-note-title="Benefits evidence upload"]');
  assert.doesNotThrow(() => {
    note.value = 'Still usable with storage blocked.';
    note.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });

  const formEl = document.querySelector('form[data-form-title="Benefits evidence upload"]');
  assert.doesNotThrow(() => {
    formEl.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
  });
  assert.equal(formEl.querySelector('.error-summary').hidden, false);

  assert.doesNotThrow(() => app.initTheme('#theme-toggle'));
  assert.equal(document.documentElement.getAttribute('data-theme'), 'light');
  document.getElementById('theme-toggle').click();
  assert.equal(document.documentElement.getAttribute('data-theme'), 'dark');
});
