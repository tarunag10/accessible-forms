// Accessible Public Forms — browser-only form review tool.
// Everything runs locally: no network calls, no analytics, and the only
// storage used is localStorage for review notes and the theme preference.

import { initTheme, nextTheme, resolveInitialTheme } from './theme.js';
import {
  currentGuidance,
  assessFormReadiness,
  createRemediationReport,
  filterForms,
  safeFormFilename,
  createFormExport,
  createFormImplementationPack,
  createLocalActionPack,
  serializeSavedNotes,
  parseSavedNotes,
  exampleForms
} from './forms.js';

const mount = document.querySelector('#forms');
const filtersMount = document.querySelector('#form-filters');
const currentGuidanceMount = document.querySelector('#current-guidance');
const linterMount = document.querySelector('#linter');
const statusMount = document.querySelector('#forms-status');
const actionStatusMount = document.querySelector('#action-status');
const notesStorageKey = 'open-access-uk.form-review-notes';
let savedNotes = loadSavedNotes();

export function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

function slug(value = '', fallback = 'form') {
  return String(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || fallback;
}

export function renderField(field) {
  const id = escapeHtml(field.id);
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const hint = field.hint ? `<p class="hint" id="${hintId}">${escapeHtml(field.hint)}</p>` : '';
  // Error text is rendered but hidden until validation fails, so it does not
  // duplicate the hint or read as a permanent error to assistive tech.
  const error = field.error ? `<p class="error" id="${errorId}" hidden>${escapeHtml(field.error)}</p>` : '';
  const requiredMark = field.required ? ' <span aria-hidden="true">*</span>' : '';
  const hintAttr = field.hint ? ` data-hint="${hintId}"` : '';
  const describedBy = field.hint ? ` aria-describedby="${hintId}"` : '';

  if (field.type === 'radio' || field.type === 'checkbox') {
    // A required checkbox group means "choose at least one"; the native
    // required attribute would force every box to be ticked, so it is applied
    // to radio groups only and checkbox groups are validated in JS.
    const groupRequired = field.type === 'radio' ? ' required aria-required="true"' : '';
    const options = (field.options || []).map((option, index) => {
      const optionId = `${id}-${index}`;
      const value = escapeHtml(option);
      return `<label class="choice" for="${optionId}"><input id="${optionId}" name="${id}" type="${escapeHtml(field.type)}" value="${value}"${groupRequired}>${value}</label>`;
    }).join('');

    return `<fieldset class="field-group" data-field-group="${id}"${hintAttr}${describedBy}${field.required ? ' data-required="true"' : ''}>
      <legend>${escapeHtml(field.legend || field.label)}${requiredMark}</legend>
      ${hint}${error}
      <div class="choices">
        ${options}
      </div>
    </fieldset>`;
  }

  const required = field.required ? ' required aria-required="true"' : '';

  if (field.type === 'textarea' || field.type === 'address') {
    return `<div class="field">
      <label for="${id}">${escapeHtml(field.label)}${requiredMark}</label>
      ${hint}${error}
      <textarea id="${id}" name="${id}"${required}${describedBy}${hintAttr}></textarea>
    </div>`;
  }

  return `<div class="field">
    <label for="${id}">${escapeHtml(field.label)}${requiredMark}</label>
    ${hint}${error}
    <input id="${id}" name="${id}" type="${escapeHtml(field.type)}"${required}${describedBy}${hintAttr}>
  </div>`;
}

export function renderForm(form) {
  const readiness = assessFormReadiness(form);
  const remediation = createRemediationReport(form);
  const slugged = slug(form.title);
  const noteId = `notes-${slugged}`;
  const summaryTitleId = `error-summary-title-${slugged}`;

  return `<article class="card form-card">
    <div class="card-header">
      <div>
        <h2>${escapeHtml(form.title)}</h2>
        <p>${escapeHtml(form.description)}</p>
      </div>
      <p class="tag">${readiness.score}% ${escapeHtml(readiness.status)}</p>
    </div>
    <dl class="meta-list">
      <div><dt>Topic</dt><dd>${escapeHtml(form.topic)}</dd></div>
      <div><dt>Complexity</dt><dd>${escapeHtml(form.complexity)}</dd></div>
    </dl>
    <form novalidate data-form-title="${escapeHtml(form.title)}">
      <div class="error-summary" role="alert" aria-labelledby="${summaryTitleId}" tabindex="-1" hidden>
        <h3 id="${summaryTitleId}">There is a problem</h3>
        <ul></ul>
      </div>
      ${(form.fields || []).map(renderField).join('')}
      <button type="submit">Preview local submission</button>
      <p class="toast form-status" role="status" aria-live="polite"></p>
    </form>
    <div class="export-actions" role="group" aria-label="Export ${escapeHtml(form.title)} spec">
      <button type="button" class="secondary copy-spec" data-form-title="${escapeHtml(form.title)}">Copy spec</button>
      <button type="button" class="secondary copy-report" data-form-title="${escapeHtml(form.title)}">Copy remediation report</button>
      <button type="button" class="secondary copy-implementation-pack" data-form-title="${escapeHtml(form.title)}">Copy implementation pack</button>
      <button type="button" class="secondary copy-local-action-pack" data-form-title="${escapeHtml(form.title)}">Copy local action pack</button>
      <button type="button" class="secondary download-spec" data-form-title="${escapeHtml(form.title)}">Download JSON</button>
    </div>
    <div class="review-notes">
      <label for="${noteId}">Review notes</label>
      <textarea id="${noteId}" data-note-title="${escapeHtml(form.title)}" placeholder="Add local notes before reusing this form.">${escapeHtml(savedNotes[form.title] || '')}</textarea>
    </div>
    <details>
      <summary>Readiness checklist and issues</summary>
      <ul>
        ${readiness.checklist.map((item) => `<li><strong>${item.passed ? 'Pass' : 'Review'}:</strong> ${escapeHtml(item.label)}</li>`).join('')}
      </ul>
      ${readiness.issues.length ? `<h3>Issues to fix</h3><ul>${readiness.issues.map((issue) => `<li>${escapeHtml(issue)}</li>`).join('')}</ul>` : '<p>Visible labels, hints, errors, and grouped-control semantics are present.</p>'}
    </details>
    <details>
      <summary>Remediation report preview</summary>
      ${remediation.groups.length ? remediation.groups.map((group) => `<section class="report-group" aria-label="${escapeHtml(group.severity)} remediation actions">
        <h3>${escapeHtml(group.severity.charAt(0).toUpperCase() + group.severity.slice(1))}</h3>
        <ul>
          ${group.items.map((item) => `<li><strong>${escapeHtml(item.category)}:</strong> ${escapeHtml(item.action)} <span class="hint">${escapeHtml(item.evidence)}</span></li>`).join('')}
        </ul>
      </section>`).join('') : '<p>No remediation actions found. Keep test evidence with the reused form.</p>'}
    </details>
  </article>`;
}

function loadSavedNotes() {
  try {
    return parseSavedNotes(window.localStorage.getItem(notesStorageKey));
  } catch {
    return {};
  }
}

function saveNotes() {
  try {
    window.localStorage.setItem(notesStorageKey, serializeSavedNotes(savedNotes));
  } catch {
    // Local notes are best-effort when private browsing or storage policy blocks writes.
  }
}

function findForm(title) {
  return exampleForms.find((form) => form.title === title);
}

export function downloadJson(filename, json) {
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return false;

  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.className = 'download-link';
  // Firefox ignores clicks on anchors that are not in the document, and
  // revoking the blob URL synchronously cancels the download before it starts.
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

export async function copyText(value) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    /* permission denied or insecure context: fall back to execCommand */
  }

  try {
    const field = document.createElement('textarea');
    field.value = value;
    field.setAttribute('readonly', '');
    field.setAttribute('aria-hidden', 'true');
    field.setAttribute('tabindex', '-1');
    field.className = 'clipboard-fallback';
    document.body.append(field);
    field.select();
    const copied = typeof document.execCommand === 'function' ? document.execCommand('copy') : false;
    field.remove();
    return copied === true;
  } catch {
    return false;
  }
}

const focusableSelector = 'a[href], button, input, select, textarea, [tabindex]';

// Move keyboard focus to an in-page target. The skip link points at `#tool`,
// which carries tabindex="-1", but Safari/Chrome do not reliably move focus to
// a non-interactive target from a plain fragment link, so focus is applied
// explicitly. Returns true when a target was found and focused.
export function focusHashTarget(hash) {
  if (!hash || hash === '#' || typeof document === 'undefined') return false;
  let id = hash.startsWith('#') ? hash.slice(1) : hash;
  try {
    id = decodeURIComponent(id);
  } catch {
    return false;
  }
  const target = document.getElementById(id) || document.getElementsByName(id)[0];
  if (!target) return false;
  if (typeof target.focus !== 'function') return false;
  if (!target.matches?.(focusableSelector)) target.setAttribute('tabindex', '-1');
  target.focus({ preventScroll: true });
  if (typeof target.scrollIntoView === 'function') {
    target.scrollIntoView({ block: 'start' });
  }
  return true;
}

function renderFilters() {
  if (!filtersMount) return;
  const topics = ['all', ...new Set(exampleForms.map((form) => form.topic))];
  const complexities = ['all', ...new Set(exampleForms.map((form) => form.complexity))];

  filtersMount.innerHTML = `<div class="filter-row">
    <div>
      <label for="topic-filter">Topic</label>
      <select id="topic-filter" name="topic-filter">
        ${topics.map((topic) => `<option value="${escapeHtml(topic)}">${escapeHtml(topic === 'all' ? 'All topics' : topic)}</option>`).join('')}
      </select>
    </div>
    <div>
      <label for="complexity-filter">Complexity</label>
      <select id="complexity-filter" name="complexity-filter">
        ${complexities.map((complexity) => `<option value="${escapeHtml(complexity)}">${escapeHtml(complexity === 'all' ? 'All complexity levels' : complexity)}</option>`).join('')}
      </select>
    </div>
  </div>`;
}

function currentFilters() {
  return {
    topic: document.querySelector('#topic-filter')?.value || 'all',
    complexity: document.querySelector('#complexity-filter')?.value || 'all'
  };
}

function renderForms() {
  if (!mount) return;
  const filtered = filterForms(exampleForms, currentFilters());
  mount.innerHTML = filtered.length
    ? filtered.map(renderForm).join('')
    : '<p class="panel">No forms match these filters. Choose "All topics" and "All complexity levels" to see every example.</p>';
  if (statusMount) {
    statusMount.textContent = `${filtered.length} of ${exampleForms.length} forms shown.`;
  }
}

function renderCurrentGuidance() {
  if (!currentGuidanceMount) return;
  currentGuidanceMount.innerHTML = currentGuidance.map((item) => `<article class="card">
    <h3>${escapeHtml(item.title)}</h3>
    <p>${escapeHtml(item.detail)}</p>
    <a href="${escapeHtml(item.url)}" rel="noreferrer">${escapeHtml(item.source)}</a>
  </article>`).join('');
}

function fieldValue(formEl, field) {
  if (field.type === 'radio' || field.type === 'checkbox') {
    return [...formEl.querySelectorAll(`input[name="${field.id}"]:checked`)].map((input) => input.value);
  }
  if (field.type === 'file') {
    const input = formEl.querySelector(`#${field.id}`);
    return input?.files ? [...input.files].map((file) => file.name) : [];
  }
  const control = formEl.querySelector(`#${field.id}`);
  return control ? String(control.value ?? '').trim() : '';
}

export function validateSubmission(formEl, form = {}) {
  const errors = [];
  for (const field of form.fields || []) {
    if (!field.required) continue;
    const value = fieldValue(formEl, field);
    const empty = Array.isArray(value) ? value.length === 0 : value === '';
    if (empty) {
      errors.push({
        field,
        targetId: field.type === 'radio' || field.type === 'checkbox' ? `${field.id}-0` : field.id,
        message: field.error || `Enter ${field.label || field.id}.`
      });
    }
  }
  return errors;
}

function markFieldInvalid(formEl, field, invalid) {
  const errorId = `${field.id}-error`;
  const errorEl = formEl.querySelector(`#${errorId}`);
  if (errorEl) errorEl.hidden = !invalid;

  const group = formEl.querySelector(`[data-field-group="${field.id}"]`);
  if (group) {
    const ids = [group.dataset.hint, invalid ? errorId : null].filter(Boolean);
    if (ids.length) group.setAttribute('aria-describedby', ids.join(' '));
    else group.removeAttribute('aria-describedby');
    for (const input of formEl.querySelectorAll(`input[name="${field.id}"]`)) {
      if (invalid) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    }
    return;
  }

  const control = formEl.querySelector(`#${field.id}`);
  if (!control) return;
  const ids = [control.dataset.hint, invalid ? errorId : null].filter(Boolean);
  if (ids.length) control.setAttribute('aria-describedby', ids.join(' '));
  else control.removeAttribute('aria-describedby');
  if (invalid) control.setAttribute('aria-invalid', 'true');
  else control.removeAttribute('aria-invalid');
}

export function showValidationResult(formEl, form, errors) {
  for (const field of form.fields || []) markFieldInvalid(formEl, field, false);

  const summary = formEl.querySelector('.error-summary');
  const status = formEl.querySelector('.form-status');

  if (!errors.length) {
    if (summary) {
      summary.hidden = true;
      const list = summary.querySelector('ul');
      if (list) list.innerHTML = '';
    }
    if (status) status.textContent = 'Preview checked locally. Nothing has been sent.';
    return { valid: true, errors };
  }

  for (const error of errors) markFieldInvalid(formEl, error.field, true);

  if (summary) {
    const list = summary.querySelector('ul');
    if (list) {
      list.innerHTML = errors
        .map((error) => `<li><a href="#${escapeHtml(error.targetId)}">${escapeHtml(error.message)}</a></li>`)
        .join('');
    }
    summary.hidden = false;
    if (typeof summary.focus === 'function') summary.focus();
  }
  if (status) {
    status.textContent = errors.length === 1
      ? 'There is 1 problem with this preview.'
      : `There are ${errors.length} problems with this preview.`;
  }
  return { valid: false, errors };
}

function renderLinter() {
  if (!linterMount) return;
  const filtered = filterForms(exampleForms, currentFilters());
  const rows = filtered.map((form) => {
    const readiness = assessFormReadiness(form);
    const issues = readiness.issues.length ? readiness.issues.join('; ') : 'No blocking accessibility issues found.';
    return `<li><strong>${escapeHtml(form.title)} — ${readiness.score}%:</strong> ${escapeHtml(issues)}</li>`;
  });
  linterMount.innerHTML = `<h2>Accessibility linter</h2><ul>${rows.join('') || '<li>No forms match these filters.</li>'}</ul>`;
}

function announceAction(message) {
  if (actionStatusMount) actionStatusMount.textContent = message;
}

async function handleActionClick(event) {
  const button = event.target.closest(
    '.copy-spec, .copy-report, .copy-implementation-pack, .copy-local-action-pack, .download-spec'
  );
  if (!button) return;

  const form = findForm(button.dataset.formTitle);
  if (!form) {
    announceAction('That form could not be found.');
    return;
  }

  const exported = createFormExport(form);

  if (button.classList.contains('download-spec')) {
    const ok = downloadJson(exported.filename, exported.json);
    button.textContent = ok ? 'Download started' : 'Download unavailable';
    announceAction(ok ? `Downloading ${exported.filename}.` : 'Download is not available in this browser.');
    return;
  }

  let text = exported.json;
  if (button.classList.contains('copy-report')) text = createRemediationReport(form).markdown;
  else if (button.classList.contains('copy-implementation-pack')) text = createFormImplementationPack(form).markdown;
  else if (button.classList.contains('copy-local-action-pack')) text = createLocalActionPack(form, savedNotes[form.title]).markdown;

  const ok = await copyText(text);
  button.textContent = ok ? 'Copied' : 'Copy failed';
  announceAction(
    ok
      ? `Copied ${form.title} to the clipboard.`
      : `Could not copy ${form.title}. Select the text and copy it manually.`
  );
}

renderFilters();
renderForms();
renderCurrentGuidance();
renderLinter();

filtersMount?.addEventListener('change', () => {
  renderForms();
  renderLinter();
});

mount?.addEventListener('input', (event) => {
  const notesField = event.target.closest('[data-note-title]');
  if (!notesField) return;

  savedNotes = { ...savedNotes, [notesField.dataset.noteTitle]: notesField.value };
  saveNotes();
});

mount?.addEventListener('submit', (event) => {
  const formEl = event.target;
  if (!formEl.matches?.('form[data-form-title]')) return;
  event.preventDefault();
  const form = findForm(formEl.dataset.formTitle);
  if (!form) return;
  const errors = validateSubmission(formEl, form);
  showValidationResult(formEl, form, errors);
});

mount?.addEventListener('click', handleActionClick);

initTheme('#theme-toggle');

const navToggle = document.querySelector('.nav-toggle');
const primaryNav = document.querySelector('#primary-nav');

function setNavOpen(open) {
  if (!navToggle || !primaryNav) return;
  navToggle.setAttribute('aria-expanded', String(open));
  primaryNav.classList.toggle('is-open', open);
}

navToggle?.addEventListener('click', () => {
  setNavOpen(navToggle.getAttribute('aria-expanded') !== 'true');
});

primaryNav?.addEventListener('click', (event) => {
  if (event.target.closest('a')) setNavOpen(false);
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && navToggle?.getAttribute('aria-expanded') === 'true') {
    setNavOpen(false);
    navToggle.focus();
  }
});

// Skip links and error-summary links move focus, not just the scroll position.
document.addEventListener('click', (event) => {
  const link = event.target.closest?.('a[href^="#"]');
  if (!link) return;
  if (focusHashTarget(link.getAttribute('href'))) event.preventDefault();
});

export { initTheme, nextTheme, resolveInitialTheme, safeFormFilename, parseSavedNotes };
