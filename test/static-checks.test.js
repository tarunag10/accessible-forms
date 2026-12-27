import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const checkScript = path.join(repoRoot, 'scripts', 'check-static.mjs');

const baseHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Fixture</title>
  <link rel="stylesheet" href="styles.css">
  <script type="application/ld+json">{"@context":"https://schema.org","@type":"WebApplication"}</script>
</head>
<body>
  <a class="skip-link" href="#tool">Skip to content</a>
  <main>
    <section id="tool" tabindex="-1" aria-label="Examples">
      <label for="name">Name</label>
      <input id="name" type="text">
      <div role="group" aria-label="Filters"></div>
    </section>
  </main>
  <p>This is not legal advice.</p>
  <script type="module" src="src/app.js"></script>
</body>
</html>
`;

function makeFixture(overrides = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'accessible-forms-static-'));
  fs.mkdirSync(path.join(dir, 'src'));
  const files = {
    'index.html': baseHtml,
    'styles.css': '.site-header {\n  position: sticky;\n  display: flex;\n}\n@media (max-width: 880px) { .site-header { display: grid; grid-template-areas: "brand" "nav"; } }\n@media print { .skip-link { display: none; } }\n',
    'src/app.js': "document.querySelector('#tool');\n",
    'robots.txt': 'User-agent: *\nAllow: /\n',
    'sitemap.xml': '<urlset></urlset>\n',
    'vercel.json': JSON.stringify({
      headers: [
        {
          source: '/(.*)',
          headers: [
            { key: 'Content-Security-Policy', value: "default-src 'self'; connect-src 'none'; frame-ancestors 'none'" }
          ]
        }
      ]
    }),
    ...overrides
  };
  for (const [name, content] of Object.entries(files)) {
    if (content === null) continue;
    fs.writeFileSync(path.join(dir, name), content);
  }
  return dir;
}

function runCheck(dir) {
  return spawnSync(process.execPath, [checkScript], { cwd: dir, encoding: 'utf8' });
}

test('check-static passes on a well-formed fixture', () => {
  const dir = makeFixture();
  const result = runCheck(dir);
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Static checks passed/);
});

test('check-static rejects aria-label on a plain div without a role', () => {
  const dir = makeFixture({
    'index.html': baseHtml.replace('role="group" aria-label="Filters"', 'aria-label="Filters"')
  });
  const result = runCheck(dir);
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /aria-label on a plain <div> needs a role/);
});

test('check-static rejects duplicate ids and dangling aria/anchor references', () => {
  const dir = makeFixture({
    'index.html': baseHtml
      .replace('<input id="name" type="text">', '<input id="name" type="text"><input id="name" type="text" aria-describedby="ghost">')
      .replace('href="#tool"', 'href="#nowhere"')
  });
  const result = runCheck(dir);
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Duplicate id="name"/);
  assert.match(result.stderr, /aria reference to missing id: ghost/);
  assert.match(result.stderr, /Anchor href="#nowhere" has no matching id/);
});

test('check-static rejects CSP-unsafe markup and network calls', () => {
  const dir = makeFixture({
    'index.html': baseHtml
      .replace('<input id="name" type="text">', '<input id="name" type="text" onfocus="alert(1)">')
      .replace('<p>This is not legal advice.</p>', '<p style="color:red">This is not legal advice.</p>'),
    'src/app.js': "document.querySelector('#tool');\nfetch('https://example.test/leak');\n"
  });
  const result = runCheck(dir);
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /inline event handler/);
  assert.match(result.stderr, /inline CSS/);
  assert.match(result.stderr, /must not call fetch/);
});

test('check-static rejects a skip link whose target cannot hold focus', () => {
  const dir = makeFixture({
    'index.html': baseHtml.replace('<section id="tool" tabindex="-1"', '<section id="tool"')
  });
  const result = runCheck(dir);
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /skip link target #tool needs tabindex="-1"/);
});

test('check-static rejects missing crawlable files, print styles and a weak CSP', () => {
  const dir = makeFixture({
    'robots.txt': null,
    'sitemap.xml': null,
    'styles.css': '.site-header { display: grid; }\n',
    'vercel.json': JSON.stringify({
      headers: [{ source: '/(.*)', headers: [{ key: 'Content-Security-Policy', value: "default-src 'self' 'unsafe-inline'" }] }]
    })
  });
  const result = runCheck(dir);
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /robots\.txt is missing/);
  assert.match(result.stderr, /sitemap\.xml is missing/);
  assert.match(result.stderr, /has no @media print rules/);
  assert.match(result.stderr, /has no ≤880px mobile header rules/);
  assert.match(result.stderr, /unsafe-inline/);
  assert.match(result.stderr, /connect-src 'none'/);
});

test('the repository itself passes the static checks', () => {
  const result = runCheck(repoRoot);
  assert.equal(result.status, 0, result.stderr);
});
