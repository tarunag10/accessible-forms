import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { JSDOM } from 'jsdom';

const html = fs.readFileSync('index.html', 'utf8');
const dom = new JSDOM(html, { url: 'https://accessible-forms-two.vercel.app/', pretendToBeVisual: true });

globalThis.window = dom.window;
globalThis.document = dom.window.document;
Object.defineProperty(globalThis, 'navigator', {
  value: dom.window.navigator,
  configurable: true
});
globalThis.HTMLElement = dom.window.HTMLElement;

const created = [];
const revoked = [];
globalThis.URL.createObjectURL = (blob) => {
  created.push(blob);
  return 'blob:test-url';
};
globalThis.URL.revokeObjectURL = (url) => revoked.push(url);

let clipboardAvailable = false;
let clipboardPayload = null;
Object.defineProperty(dom.window.navigator, 'clipboard', {
  get() {
    return clipboardAvailable
      ? {
          writeText: async (value) => {
            clipboardPayload = value;
          }
        }
      : undefined;
  },
  configurable: true
});

const clicks = [];
dom.window.HTMLAnchorElement.prototype.click = function click() {
  clicks.push({ href: this.href, download: this.download, connected: this.isConnected });
};

document.execCommand = (command) => {
  clicks.push({ execCommand: command });
  return true;
};

const app = await import('../src/app.js');

test('page renders every example, guidance card and linter row on first load', () => {
  assert.equal(document.querySelectorAll('.form-card').length, 5);
  assert.equal(document.querySelectorAll('#forms-status').length, 1);
  assert.equal(document.getElementById('forms-status').textContent, '5 of 5 forms shown.');
  assert.equal(document.querySelectorAll('#current-guidance .card').length, 3);
  assert.equal(document.querySelectorAll('#linter li').length, 5);
  assert.equal(document.querySelectorAll('fieldset.field-group').length, 5);
  assert.ok(document.getElementById('forms').textContent.includes('Council housing repair request'));
  assert.match(document.querySelector('#linter').textContent, /Accessibility linter/);
  // No empty placeholders or leaked sentinel text anywhere in the rendered page.
  assert.doesNotMatch(document.body.textContent, /undefined|null|NaN|Dear ,|\[object Object\]/);
});

test('filters re-render forms, linter and status together', () => {
  const topic = document.getElementById('topic-filter');
  topic.value = 'housing';
  topic.dispatchEvent(new dom.window.Event('change', { bubbles: true }));

  assert.equal(document.querySelectorAll('.form-card').length, 1);
  assert.equal(document.getElementById('forms-status').textContent, '1 of 5 forms shown.');
  assert.equal(document.querySelectorAll('#linter li').length, 1);
  assert.ok(document.querySelector('.form-card h2').textContent.includes('Council housing repair request'));

  topic.value = 'all';
  topic.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  assert.equal(document.querySelectorAll('.form-card').length, 5);
});

test('required-field errors render hidden until submit, then wire summary, aria and focus', () => {
  const formEl = document.querySelector('form[data-form-title="Council housing repair request"]');
  const summary = formEl.querySelector('.error-summary');
  const error = formEl.querySelector('#repair-summary-error');

  assert.equal(error.hidden, true, 'error text is hidden before validation');
  assert.equal(summary.hidden, true);

  formEl.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));

  assert.equal(summary.hidden, false);
  const links = [...summary.querySelectorAll('li a')];
  assert.equal(links.length, 2);
  assert.deepEqual(
    links.map((link) => link.getAttribute('href')),
    ['#repair-summary', '#hazard-risk-0']
  );
  assert.equal(error.hidden, false);
  const control = formEl.querySelector('#repair-summary');
  assert.equal(control.getAttribute('aria-invalid'), 'true');
  assert.equal(control.getAttribute('aria-describedby'), 'repair-summary-hint repair-summary-error');
  const group = formEl.querySelector('[data-field-group="hazard-risk"]');
  assert.equal(group.getAttribute('aria-describedby'), 'hazard-risk-error');
  for (const input of formEl.querySelectorAll('input[name="hazard-risk"]')) {
    assert.equal(input.getAttribute('aria-invalid'), 'true');
  }
  assert.equal(document.activeElement, summary, 'focus moves to the error summary');
  assert.match(formEl.querySelector('.form-status').textContent, /There are 2 problems/);

  // Filling the fields and resubmitting clears both the summary and field state.
  formEl.querySelector('#repair-summary').value = 'Damp in the kitchen.';
  formEl.querySelector('input[name="hazard-risk"]').checked = true;
  formEl.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));

  assert.equal(summary.hidden, true);
  assert.equal(error.hidden, true);
  assert.equal(control.hasAttribute('aria-invalid'), false);
  assert.equal(control.getAttribute('aria-describedby'), 'repair-summary-hint');
  assert.equal(group.hasAttribute('aria-describedby'), false);
  assert.equal(formEl.querySelector('.form-status').textContent, 'Preview checked locally. Nothing has been sent.');
});

test('error summary entries move focus to the affected control and clear aria-invalid', () => {
  const formEl = document.querySelector('form[data-form-title="Benefits evidence upload"]');
  formEl.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
  const link = formEl.querySelector('.error-summary a');

  link.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }));
  assert.equal(document.activeElement.id, 'claim-reference');
  assert.equal(document.activeElement.getAttribute('aria-invalid'), 'true');

  formEl.querySelector('#claim-reference').value = 'REF-123';
  formEl.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
  assert.equal(formEl.querySelector('#claim-reference').hasAttribute('aria-invalid'), false);
});

test('skip link and navigation hash links move keyboard focus to the target section', () => {
  const skip = document.querySelector('.skip-link');
  skip.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }));
  assert.equal(document.activeElement.id, 'tool');
  assert.equal(document.getElementById('tool').getAttribute('tabindex'), '-1');

  assert.equal(app.focusHashTarget('#guidance'), true);
  assert.equal(document.activeElement.id, 'guidance');
  assert.equal(app.focusHashTarget('#missing-section'), false);
  assert.equal(app.focusHashTarget('#'), false);
  assert.equal(app.focusHashTarget(''), false);
  assert.equal(app.focusHashTarget(undefined), false);
});

test('copy actions fall back to execCommand and never claim success when copying fails', async () => {
  clipboardAvailable = false;
  const button = document.querySelector('.copy-spec');
  button.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(button.textContent, 'Copied');
  assert.ok(clicks.some((entry) => entry.execCommand === 'copy'));

  document.execCommand = () => false;
  button.textContent = 'Copy spec';
  button.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(button.textContent, 'Copy failed');
  assert.match(document.getElementById('action-status').textContent, /Could not copy/);

  clipboardAvailable = true;
  document.execCommand = () => false;
  button.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(button.textContent, 'Copied');
  assert.equal(JSON.parse(clipboardPayload).title, 'Council housing repair request');
  clipboardAvailable = false;
});

test('downloads attach the anchor, click it in the document, and revoke the blob URL later', async () => {
  clicks.length = 0;
  revoked.length = 0;
  const button = document.querySelector('.download-spec');

  button.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }));

  assert.equal(button.textContent, 'Download started');
  assert.equal(clicks.length, 1);
  assert.equal(clicks[0].href, 'blob:test-url');
  assert.equal(clicks[0].download, 'council-housing-repair-request.json');
  assert.equal(clicks[0].connected, true, 'anchor must be in the document when clicked');
  assert.equal(revoked.length, 0, 'blob URL is not revoked synchronously');

  await new Promise((resolve) => setTimeout(resolve, 1100));
  assert.deepEqual(revoked, ['blob:test-url']);
});

test('downloads report unavailable instead of throwing when blob URLs are unsupported', () => {
  const original = globalThis.URL.createObjectURL;
  globalThis.URL.createObjectURL = undefined;
  try {
    assert.equal(app.downloadJson('x.json', '{}'), false);
  } finally {
    globalThis.URL.createObjectURL = original;
  }
});

test('saved review notes persist locally and survive a blocked-storage write', () => {
  const note = document.querySelector('[data-note-title="Council housing repair request"]');
  note.value = 'Confirm out-of-hours phone route before reuse.';
  note.dispatchEvent(new dom.window.Event('input', { bubbles: true }));

  assert.equal(
    JSON.parse(window.localStorage.getItem('open-access-uk.form-review-notes'))['Council housing repair request'],
    'Confirm out-of-hours phone route before reuse.'
  );

  Object.defineProperty(dom.window, 'localStorage', {
    get() {
      throw new Error('storage blocked');
    },
    configurable: true
  });
  assert.doesNotThrow(() => {
    note.value = 'Updated note with storage blocked.';
    note.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
  const actionButton = document.querySelector('.copy-spec');
  assert.doesNotThrow(() => {
    actionButton.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }));
  });
  delete dom.window.localStorage;
});

test('mobile menu toggles with aria-expanded, closes on link click and on Escape', () => {
  const toggle = document.querySelector('.nav-toggle');
  const nav = document.getElementById('primary-nav');

  toggle.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  assert.equal(nav.classList.contains('is-open'), true);
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');

  document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(nav.classList.contains('is-open'), false);
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(document.activeElement, toggle);

  toggle.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  nav.querySelector('a').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }));
  assert.equal(nav.classList.contains('is-open'), false);
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
});

test('components escape hostile form content instead of injecting markup', () => {
  const form = {
    title: 'Hostile <img src=x onerror=alert(1)>',
    description: 'Desc <script>alert(1)</script>',
    topic: 'toy',
    complexity: 'standard',
    fields: [
      {
        id: 'x" onfocus="alert(1)',
        label: 'Label <b>bold</b>',
        type: 'text',
        hint: '<svg onload=alert(1)>',
        error: 'Err & <i>',
        required: true
      }
    ]
  };
  const markup = app.renderForm(form);
  const holder = document.createElement('div');
  holder.innerHTML = markup;
  assert.equal(holder.querySelector('img'), null);
  assert.equal(holder.querySelector('svg'), null);
  assert.equal(holder.querySelector('script'), null);
  assert.equal(holder.querySelector('b'), null);
  assert.equal(holder.querySelector('[onerror]'), null);
  assert.equal(holder.querySelector('[onfocus]'), null);
  assert.equal(holder.querySelector('[onload]'), null);
  assert.ok(holder.querySelector('h2').textContent.startsWith('Hostile <img'));
  assert.ok(holder.textContent.includes('Label <b>bold</b>'));
  assert.ok(holder.textContent.includes('<svg onload=alert(1)>'));
});
