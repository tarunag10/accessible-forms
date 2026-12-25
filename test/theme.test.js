import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { JSDOM } from 'jsdom';

const html = fs.readFileSync('index.html', 'utf8');
const dom = new JSDOM(html, { url: 'https://accessible-forms-two.vercel.app/' });

globalThis.window = dom.window;
globalThis.document = dom.window.document;
Object.defineProperty(globalThis, 'navigator', {
  value: dom.window.navigator,
  configurable: true
});
globalThis.HTMLElement = dom.window.HTMLElement;

const app = await import('../src/app.js');

test('resolveInitialTheme handles stored overrides and prefersDark fallback', () => {
  assert.equal(app.resolveInitialTheme({ stored: 'dark', prefersDark: false }), 'dark');
  assert.equal(app.resolveInitialTheme({ stored: 'light', prefersDark: true }), 'light');
  assert.equal(app.resolveInitialTheme({ stored: null, prefersDark: true }), 'dark');
  assert.equal(app.resolveInitialTheme({ stored: null, prefersDark: false }), 'light');
  assert.equal(app.resolveInitialTheme({ stored: 'invalid', prefersDark: true }), 'dark');
  assert.equal(app.resolveInitialTheme({ stored: 'invalid', prefersDark: false }), 'light');
  assert.equal(app.resolveInitialTheme(), 'light');
});

test('nextTheme toggles between light and dark', () => {
  assert.equal(app.nextTheme('light'), 'dark');
  assert.equal(app.nextTheme('dark'), 'light');
});

test('initTheme applies the initial theme and persists toggles', () => {
  const toggle = document.querySelector('#theme-toggle');
  assert.equal(document.documentElement.getAttribute('data-theme'), 'light');
  assert.equal(toggle.getAttribute('aria-pressed'), 'false');
  assert.equal(toggle.textContent, 'Dark theme');

  toggle.click();
  assert.equal(document.documentElement.getAttribute('data-theme'), 'dark');
  assert.equal(toggle.getAttribute('aria-pressed'), 'true');
  assert.equal(toggle.textContent, 'Light theme');
  assert.equal(window.localStorage.getItem('open-access-uk:theme'), 'dark');

  toggle.click();
  assert.equal(document.documentElement.getAttribute('data-theme'), 'light');
  assert.equal(window.localStorage.getItem('open-access-uk:theme'), 'light');
});

test('safeFormFilename handles slashes, unicode, empty and long titles', () => {
  assert.equal(app.safeFormFilename('Benefits / evidence? upload'), 'benefits-evidence-upload.json');
  assert.equal(app.safeFormFilename('Café request — 2026'), 'caf-request-2026.json');
  assert.equal(app.safeFormFilename(''), 'form-spec.json');
  assert.equal(app.safeFormFilename(), 'form-spec.json');
  assert.equal(app.safeFormFilename('!!!'), 'form-spec.json');

  const long = app.safeFormFilename('a'.repeat(200));
  assert.equal(long, `${'a'.repeat(80)}.json`);
});

test('parseSavedNotes ignores malformed JSON, arrays, non-objects and blank notes', () => {
  assert.deepEqual(app.parseSavedNotes('{broken'), {});
  assert.deepEqual(app.parseSavedNotes('[]'), {});
  assert.deepEqual(app.parseSavedNotes('"text"'), {});
  assert.deepEqual(app.parseSavedNotes('null'), {});
  assert.deepEqual(app.parseSavedNotes('42'), {});
  assert.deepEqual(app.parseSavedNotes(''), {});
  assert.deepEqual(app.parseSavedNotes('{"a": "  ", "b": 7, "c": "keep"}'), { c: 'keep' });
});
