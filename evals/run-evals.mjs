// Deterministic, offline form-spec evals.
// Each case asserts core output contracts: validation issues, readiness score and
// status, safe export filenames, exported schema shape, remediation and handoff packs.
// No network, no browser, no LLM calls.

import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import {
  assessFormReadiness,
  createFormExport,
  createFormImplementationPack,
  createLocalActionPack,
  createRemediationReport,
  exampleForms,
  filterForms,
  validateFormSpec
} from '../src/forms.js';

const caseFile = JSON.parse(readFileSync(new URL('./cases/forms.json', import.meta.url), 'utf8'));
const cases = caseFile.cases;
const failures = [];
let passed = 0;

for (const item of cases) {
  try {
    const form = item.input || {};
    const validation = validateFormSpec(form);
    const readiness = assessFormReadiness(form);
    const exported = createFormExport(form);
    const report = createRemediationReport(form);
    const implementation = createFormImplementationPack(form);
    const actionPack = createLocalActionPack(form, item.reviewNotes || '');

    assert.equal(validation.valid, item.expectValid, 'validation validity drifted');
    assert.equal(validation.issues.length, item.expectIssueCount, `unexpected issue count: ${JSON.stringify(validation.issues)}`);
    assert.equal(readiness.score, item.expectScore, 'readiness score drifted');
    assert.equal(readiness.status, item.expectStatus, 'readiness status drifted');
    assert.equal(readiness.issues.length, validation.issues.length, 'readiness issues must mirror validation issues');

    for (const text of item.issueContains || []) {
      assert.ok(
        validation.issues.some((issue) => issue.includes(text)),
        `validation issues missing: ${text}`
      );
    }

    assert.equal(exported.filename, item.expectFilename, 'export filename drifted');
    assert.match(exported.filename, /^[a-z0-9-]+\.json$/, 'filename must be safe ASCII');
    assert.ok(exported.filename.length <= 90, 'filename must stay bounded');
    assert.equal(exported.spec.schemaVersion, 'open-access-uk.form.v1');
    assert.deepEqual(exported.spec.fields.map((field) => field.id), item.expectFieldIds, 'field ids drifted');
    assert.deepEqual(JSON.parse(exported.json), exported.spec, 'json string must match spec');
    for (const text of item.exportContains || []) {
      assert.ok(exported.json.includes(text), `export json missing: ${text}`);
    }

    assert.ok(report.markdown.startsWith(`# ${form.title || 'Form'} remediation report`));
    assert.doesNotMatch(report.markdown, /\bundefined\b|\bnull\b|\[object Object\]/, 'report leaked a raw value');
    assert.doesNotMatch(exported.json, /\bundefined\b/, 'export leaked undefined');

    // The compactness contract: every generated text is finite and non-empty.
    for (const [name, text] of Object.entries({
      markdown: report.markdown,
      plain: report.plain,
      export: exported.json,
      implementation: implementation.markdown,
      actionPack: actionPack.markdown
    })) {
      assert.ok(typeof text === 'string' && text.trim().length > 0, `${name} must be non-empty text`);
      assert.ok(text.length < 20000, `${name} must stay bounded`);
    }
    for (const text of item.implementationContains || []) {
      assert.ok(implementation.markdown.includes(text), `implementation pack missing: ${text}`);
    }
    for (const text of item.actionPackContains || []) {
      assert.ok(actionPack.markdown.includes(text), `action pack missing: ${text}`);
    }

    passed += 1;
  } catch (error) {
    failures.push(`${item.name}: ${error.message}`);
  }
}

// Repository-level invariants: the shipped examples are the product's promise.
const catalogueFailures = [];
try {
  assert.equal(exampleForms.length, 5, 'shipped example count drifted');
  for (const form of exampleForms) {
    const readiness = assessFormReadiness(form);
    assert.equal(readiness.score, 100, `${form.title} should be ready to reuse`);
    assert.deepEqual(readiness.issues, [], `${form.title} should have no issues`);
    assert.ok(form.fields.every((field) => field.id && field.label), `${form.title} has an unlabelled field`);
    assert.deepEqual(createFormExport(form).spec.fields, form.fields, 'export must round-trip fields');
  }
  assert.equal(filterForms(exampleForms, { topic: 'housing' }).length, 1);
  assert.equal(filterForms(exampleForms, { complexity: 'complex' }).length, 2);
  assert.equal(filterForms(exampleForms, { topic: 'all', complexity: 'all' }).length, 5);
  assert.equal(filterForms(exampleForms, { topic: 'nope' }).length, 0);
} catch (error) {
  catalogueFailures.push(error.message);
}

if (failures.length || catalogueFailures.length) {
  for (const failure of [...failures, ...catalogueFailures]) console.error(`FAIL ${failure}`);
  console.error(`Form spec evals failed: ${failures.length + catalogueFailures.length} failure(s) of ${cases.length} cases plus catalogue invariants`);
  process.exit(1);
}
console.log(`Form spec evals passed: ${passed}/${cases.length} cases plus 5 catalogue invariants`);
