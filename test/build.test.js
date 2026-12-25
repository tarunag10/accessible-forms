import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const buildScript = path.join(repoRoot, 'scripts', 'build-static.mjs');
const checkScript = path.join(repoRoot, 'scripts', 'check-static.mjs');

function runScript(script, cwd) {
  return spawnSync(process.execPath, [script], { cwd, encoding: 'utf8' });
}

test('build-static verify mode succeeds for the committed bundle', () => {
  const result = runScript(buildScript, repoRoot);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Build complete/);
});

test('build-static verify mode fails when app.js retains a shared import', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'accessible-forms-build-'));
  fs.mkdirSync(path.join(dir, 'src'));
  fs.writeFileSync(
    path.join(dir, 'src', 'app.js'),
    "import { initTheme } from '../../shared/theme/index.mjs';\n"
  );

  const result = runScript(buildScript, dir);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /un-inlined/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('check-static fails when required markup or metadata is missing', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'accessible-forms-check-'));
  fs.mkdirSync(path.join(dir, 'src'));
  fs.writeFileSync(path.join(dir, 'index.html'), '<main></main>');
  fs.writeFileSync(path.join(dir, 'src', 'app.js'), '');
  fs.writeFileSync(path.join(dir, 'vercel.json'), '{}');

  const result = runScript(checkScript, dir);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Error/);
  fs.rmSync(dir, { recursive: true, force: true });
});
