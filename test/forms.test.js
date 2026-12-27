import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assessFormReadiness,
  createLocalActionPack,
  createFormImplementationPack,
  createFormExport,
  currentGuidance,
  exampleForms,
  filterForms,
  parseSavedNotes,
  createRemediationReport,
  safeFormFilename,
  serializeSavedNotes,
  validateFormSpec
} from '../src/forms.js';

test('validates accessible form specs and catches missing labels', () => {
  assert.equal(validateFormSpec({ fields: [{ id: 'name', label: 'Full name', type: 'text' }] }).valid, true);
  assert.equal(validateFormSpec({ fields: [{ id: 'email', type: 'email' }] }).valid, false);
});

test('includes realistic public-service form examples', () => {
  const titles = exampleForms.map((form) => form.title);
  assert.deepEqual(titles, [
    'Council housing repair request',
    'Benefits evidence upload',
    'Freedom Pass issue report',
    'Social care callback request',
    'Exam adjustment request'
  ]);
});

test('flags missing hints for complex fields and grouped controls without fieldsets', () => {
  const result = validateFormSpec({
    fields: [
      { id: 'files', label: 'Upload evidence', type: 'file', required: true, error: 'Upload at least one file.' },
      { id: 'contact', label: 'Contact preference', type: 'radio', required: true, error: 'Choose a contact preference.' }
    ]
  });

  assert.equal(result.valid, false);
  assert.ok(result.issues.some((issue) => issue.includes('files needs hint text')));
  assert.ok(result.issues.some((issue) => issue.includes('contact needs fieldset and legend text')));
});

test('computes readiness score and checklist from form accessibility requirements', () => {
  const result = assessFormReadiness({
    title: 'Incomplete evidence form',
    description: 'A deliberately incomplete evidence hand-in form.',
    fields: [
      { id: 'case-ref', label: 'Case reference', type: 'text', required: true },
      { id: 'evidence', label: 'Upload evidence', type: 'file', required: true, error: 'Upload evidence.' }
    ]
  });

  assert.equal(result.score, 60);
  assert.equal(result.status, 'Needs review');
  assert.deepEqual(result.checklist.map((item) => item.key), [
    'visible-labels',
    'required-errors',
    'complex-hints',
    'grouped-controls',
    'plain-language'
  ]);
  assert.equal(result.checklist.find((item) => item.key === 'required-errors').passed, false);
  assert.equal(result.checklist.find((item) => item.key === 'complex-hints').passed, false);
  assert.ok(result.issues.some((issue) => issue.includes('case-ref needs error text')));
});

test('filters forms by topic and complexity', () => {
  assert.deepEqual(filterForms(exampleForms, { topic: 'housing' }).map((form) => form.title), [
    'Council housing repair request'
  ]);
  assert.deepEqual(filterForms(exampleForms, { complexity: 'complex' }).map((form) => form.title), [
    'Social care callback request',
    'Exam adjustment request'
  ]);
  assert.equal(filterForms(exampleForms, { topic: 'benefits', complexity: 'standard' })[0].title, 'Benefits evidence upload');
});

test('creates selected form schema exports with safe filenames', () => {
  const form = exampleForms.find((item) => item.title === 'Benefits evidence upload');
  const exported = createFormExport(form);

  assert.equal(safeFormFilename('Benefits evidence upload / trial?'), 'benefits-evidence-upload-trial.json');
  assert.equal(exported.filename, 'benefits-evidence-upload.json');
  assert.equal(exported.spec.title, 'Benefits evidence upload');
  assert.equal(exported.spec.schemaVersion, 'open-access-uk.form.v1');
  assert.deepEqual(exported.spec.fields.map((field) => field.id), ['claim-reference', 'evidence-type', 'evidence-file']);
  assert.equal(JSON.parse(exported.json).title, 'Benefits evidence upload');
});

test('serializes saved review notes safely for localStorage', () => {
  const saved = serializeSavedNotes({
    'Benefits evidence upload': 'Check file-size policy before reuse.',
    'Council housing repair request': 42,
    blank: '   '
  });

  assert.deepEqual(JSON.parse(saved), {
    'Benefits evidence upload': 'Check file-size policy before reuse.'
  });
  assert.deepEqual(parseSavedNotes(saved), {
    'Benefits evidence upload': 'Check file-size policy before reuse.'
  });
  assert.deepEqual(parseSavedNotes('{broken'), {});
  assert.deepEqual(parseSavedNotes('[]'), {});
});

test('creates prioritized remediation reports grouped by severity and category', () => {
  const report = createRemediationReport({
    title: 'Incomplete evidence form',
    description: 'Collect evidence for a benefit review.',
    topic: 'benefits',
    complexity: 'standard',
    fields: [
      { id: 'case-ref', label: 'Case reference', type: 'text', required: true },
      { id: 'evidence', label: 'Upload evidence', type: 'file', required: true, error: 'Upload evidence.' },
      { id: 'contact', label: 'Contact method', type: 'radio', required: true, error: 'Choose a contact method.' }
    ]
  });

  assert.equal(report.title, 'Incomplete evidence form remediation report');
  assert.equal(report.readiness.score, 40);
  assert.deepEqual(report.groups.map((group) => group.severity), ['critical', 'warning']);
  assert.deepEqual(report.groups[0].items.map((item) => item.category), ['Validation', 'Semantics']);
  assert.ok(report.groups[0].items[0].action.includes('Add clear error text'));
  assert.ok(report.groups[1].items[0].action.includes('Add hint text'));
});

test('formats remediation reports as copyable markdown and plain text', () => {
  const report = createRemediationReport({
    title: 'Callback request',
    fields: [
      { id: 'callback-number', label: 'Phone number', type: 'tel', required: true },
      { id: 'best-time', label: 'Best time', type: 'checkbox', required: true }
    ]
  });

  assert.ok(report.markdown.startsWith('# Callback request remediation report'));
  assert.ok(report.markdown.includes('## Critical'));
  assert.ok(report.markdown.includes('- [ ] **Validation**'));
  assert.ok(report.markdown.includes('Readiness score: 20%'));
  assert.ok(report.plain.includes('Callback request remediation report'));
  assert.ok(report.plain.includes('Critical'));
  assert.ok(report.plain.includes('Validation'));
});

test('creates form implementation packs with spec, remediation, and QA checks', () => {
  const form = exampleForms.find((item) => item.title === 'Benefits evidence upload');
  const pack = createFormImplementationPack(form);

  assert.equal(pack.title, 'Benefits evidence upload implementation pack');
  assert.match(pack.markdown, /^# Benefits evidence upload implementation pack/m);
  assert.match(pack.markdown, /## Remediation report/);
  assert.match(pack.markdown, /## Implementation QA/);
  assert.match(pack.markdown, /keyboard-only completion/);
  assert.match(pack.markdown, /WCAG 2\.2 AA/);
  assert.match(pack.markdown, /Current source notes/);
  assert.match(pack.markdown, /```json/);
  assert.match(pack.markdown, /"schemaVersion": "open-access-uk.form.v1"/);
});

test('creates local action packs from form readiness and review notes', () => {
  const form = {
    title: 'Local repair callback',
    description: 'A callback route for urgent housing repairs.',
    topic: 'housing',
    complexity: 'standard',
    fields: [
      { id: 'repair', label: 'Repair needed', type: 'textarea', required: true },
      { id: 'contact', label: 'Safe contact method', type: 'radio', required: true, error: 'Choose a safe contact method.' }
    ]
  };
  const pack = createLocalActionPack(form, 'Confirm emergency phone route and translation support.');

  assert.equal(pack.title, 'Local repair callback local action pack');
  assert.equal(pack.readiness.status, 'Needs review');
  assert.deepEqual(pack.sections.map((section) => section.heading), [
    'Before publishing',
    'Local handoff',
    'Review evidence'
  ]);
  assert.ok(pack.sections[0].items.some((item) => item.includes('Add clear error text')));
  assert.ok(pack.sections[1].items.some((item) => item.includes('Confirm emergency phone route')));
  assert.match(pack.markdown, /^# Local repair callback local action pack/m);
  assert.match(pack.markdown, /Generated locally in the browser/);
  assert.match(pack.markdown, /Service owner/);
  assert.match(pack.markdown, /Keyboard-only completion/);
});

test('exposes current form accessibility guidance sources', () => {
  assert.equal(currentGuidance.length, 3);
  assert.ok(currentGuidance.some((item) => item.detail.includes('WCAG 2.2')));
  assert.ok(currentGuidance.some((item) => item.title.includes('Errors')));
  assert.ok(currentGuidance.every((item) => item.url.startsWith('https://')));
});

test('an empty form is invalid and never scores as ready to reuse', () => {
  const validation = validateFormSpec({ fields: [] });
  assert.equal(validation.valid, false);
  assert.ok(validation.issues.includes('A form needs at least one field.'));

  const readiness = assessFormReadiness({ title: 'Shell', description: 'No fields yet.', fields: [] });
  assert.equal(readiness.score, 0);
  assert.equal(readiness.status, 'Needs review');

  assert.equal(validateFormSpec().valid, false);
  assert.equal(validateFormSpec(null).valid, false);
});

test('a field without an explicit type is flagged in remediation and validation-ready exports use defaults', () => {
  const form = {
    title: 'Untyped field form',
    description: 'Checks the type warning.',
    fields: [{ id: 'notes', label: 'Notes', type: '', required: false }]
  };
  const report = createRemediationReport(form);
  assert.ok(report.groups[0].items.some((item) => item.action.includes('explicit input type')));

  const fallback = createFormExport({ fields: [{ id: 'x', label: 'X', type: 'text' }] });
  assert.equal(fallback.filename, 'form-spec.json');
  assert.equal(fallback.spec.title, 'Form');
  assert.equal(fallback.spec.description, '');
  assert.equal(fallback.spec.topic, 'general');
  assert.equal(fallback.spec.complexity, 'standard');
  assert.deepEqual(JSON.parse(fallback.json), fallback.spec);
});

test('every shipped example is fully ready and exports deterministically', () => {
  for (const form of exampleForms) {
    const readiness = assessFormReadiness(form);
    assert.equal(readiness.score, 100, `${form.title} should be ready`);
    assert.deepEqual(readiness.issues, [], `${form.title} should have no issues`);
    const first = createFormExport(form);
    const second = createFormExport(form);
    assert.equal(first.json, second.json);
    assert.deepEqual(first.spec.fields, form.fields);
  }
});

test('the all-filters sentinel matches unfiltered results', () => {
  assert.equal(filterForms(exampleForms, { topic: 'all', complexity: 'all' }).length, 5);
  assert.equal(filterForms(exampleForms).length, 5);
  assert.equal(filterForms(exampleForms, { topic: 'nope' }).length, 0);
});
