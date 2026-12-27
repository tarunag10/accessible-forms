import fs from 'node:fs';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const html = fs.readFileSync('index.html', 'utf8');
const failures = [];

if (!html.includes('<main')) failures.push('Missing <main landmark');
if (!html.includes('<label') && !html.includes('aria-label') && !html.includes('aria-labelledby')) {
  failures.push('Missing accessible labelling marker');
}
if (!html.includes('aria-')) failures.push('Missing ARIA marker for dynamic UI');

// Every element id the bundled script looks up must exist in the page, and no id should repeat.
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
const idCounts = new Map();
for (const id of ids) idCounts.set(id, (idCounts.get(id) ?? 0) + 1);
for (const [id, count] of idCounts) {
  if (count > 1) failures.push(`Duplicate id="${id}" in index.html`);
}
const idSet = new Set(ids);

// Every form control must have a programmatic label (a <label for> or a wrapping label).
const controls = [...html.matchAll(/<(?:input|select|textarea)\b[^>]*\bid="([^"]+)"[^>]*>/g)].map((m) => m[1]);
for (const controlId of controls) {
  const hasFor = new RegExp(`<label[^>]*\\bfor="${controlId}"`, 'i').test(html);
  const wrapping = new RegExp(
    `<label\\b[^>]*>(?:(?!</label>)[\\s\\S])*?<(?:input|select|textarea)\\b[^>]*\\bid="${controlId}"`,
    'i'
  ).test(html);
  if (!hasFor && !wrapping) {
    failures.push(`Form control #${controlId} has no <label> association`);
  }
}

// Ids used by aria-describedby / aria-labelledby / aria-controls must exist.
for (const attr of [...html.matchAll(/\baria-(?:describedby|labelledby|controls)="([^"]+)"/g)]) {
  for (const id of attr[1].split(/\s+/).filter(Boolean)) {
    if (!idSet.has(id)) failures.push(`aria reference to missing id: ${id}`);
  }
}

// In-page anchors must resolve to an element that exists.
for (const anchor of [...html.matchAll(/href="#([^"]+)"/g)]) {
  if (anchor[1] && !idSet.has(anchor[1])) failures.push(`Anchor href="#${anchor[1]}" has no matching id`);
}

// A name on a plain <div> is ignored by assistive tech unless it carries a role.
for (const tag of [...html.matchAll(/<div\b[^>]*\baria-label="[^"]+"[^>]*>/g)]) {
  if (!/\brole=/.test(tag[0])) {
    failures.push(`aria-label on a plain <div> needs a role: ${tag[0].slice(0, 80)}`);
  }
}

if (/\son[a-z]+\s*=\s*["']/i.test(html)) {
  failures.push('index.html uses an inline event handler, which the Content-Security-Policy blocks');
}
if (/<style\b/i.test(html) || /\sstyle\s*=\s*["']/i.test(html)) {
  failures.push('index.html uses inline CSS, which the Content-Security-Policy blocks');
}
if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/gi, ''))) {
  failures.push('index.html has an inline executable <script>, which the Content-Security-Policy blocks');
}

const scriptPath = resolve('src/app.js');
if (existsSync(scriptPath)) {
  const js = fs.readFileSync(scriptPath, 'utf8');
  const selectors = new Set([...js.matchAll(/querySelector\('#([^']+)'\)/g)].map((m) => m[1]));
  for (const selector of selectors) {
    // Controls rendered by the script itself (e.g. the filter selects) are
    // created after load, so they are checked against the script's own markup.
    const renderedByScript = js.includes(`id="${selector}"`);
    if (!idSet.has(selector) && !renderedByScript) {
      failures.push(`src/app.js looks up #${selector} but index.html has no such id`);
    }
  }

  // Relative imports are fine (the browser loads them as ES modules), but every one
  // must resolve on disk or the page breaks at runtime.
  const importRegex = /\bimport\s+(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g;
  let match;
  while ((match = importRegex.exec(js)) !== null) {
    const specifier = match[1];
    if (specifier.startsWith('node:') || specifier.startsWith('http')) continue;
    if (!specifier.startsWith('.')) {
      failures.push(`src/app.js imports bare specifier "${specifier}" that a browser cannot resolve`);
      continue;
    }
    const target = resolve(dirname(scriptPath), specifier);
    if (!existsSync(target)) {
      failures.push(`src/app.js imports missing module: ${specifier}`);
    }
  }

  // Current-state check: nothing may send user data anywhere.
  if (/\bfetch\s*\(|XMLHttpRequest|navigator\.sendBeacon|new\s+WebSocket|EventSource/.test(js)) {
    failures.push('src/app.js must not call fetch/XHR/beacon/WebSocket; this tool is local-only');
  }
}

// The example catalogue is no-backend by contract and must carry the safety note.
if (!/not legal advice/i.test(html)) {
  failures.push('index.html is missing the "not legal advice" disclaimer');
}
const formsPath = resolve('src/forms.js');
if (existsSync(formsPath) && /Fetch|sendBeacon|XMLHttpRequest/.test(fs.readFileSync(formsPath, 'utf8'))) {
  failures.push('src/forms.js must not perform network requests; this tool is local-only');
}

// Local scripts and styles referenced by the page must exist on disk.
const assets = [...html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/g)]
  .map((match) => match[1])
  .filter((url) => !/^(?:https?:)?\/\//.test(url) && !url.startsWith('data:'));
for (const asset of assets) {
  if (!existsSync(resolve(asset))) failures.push(`index.html references missing asset: ${asset}`);
}

// The skip link must target an element that can hold focus.
const skipLink = html.match(/<a[^>]*class="skip-link"[^>]*href="#([^"]+)"/);
if (!skipLink) {
  failures.push('index.html is missing a skip link');
} else {
  const target = html.match(new RegExp(`<[a-z]+[^>]*\\bid="${skipLink[1]}"[^>]*>`));
  if (!target) failures.push(`skip link target #${skipLink[1]} is missing`);
  else if (!/tabindex="-1"/.test(target[0])) failures.push(`skip link target #${skipLink[1]} needs tabindex="-1"`);
}

// Structured data must at least be valid JSON.
for (const block of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
  try {
    const parsed = JSON.parse(block[1]);
    if (!parsed['@context'] || !parsed['@type']) failures.push('JSON-LD block is missing @context/@type');
  } catch {
    failures.push('JSON-LD block is not valid JSON');
  }
}

// Print styles and the crawlable metadata files belong to the shipped contract.
const stylesPath = resolve('styles.css');
if (existsSync(stylesPath)) {
  const css = fs.readFileSync(stylesPath, 'utf8');
  if (!/@media print\b/.test(css)) failures.push('styles.css has no @media print rules');

  // The suite skin declares a desktop flex header late in the file; the mobile
  // layout must be re-declared after it or the shared rules win on small screens.
  const lastMobile = css.lastIndexOf('@media (max-width: 880px)');
  const desktopHeader = css.search(/\n\.site-header\s*\{\s*\n\s*position:\s*sticky/);
  if (lastMobile === -1) {
    failures.push('styles.css has no ≤880px mobile header rules');
  } else {
    const mobile = css.slice(lastMobile);
    if (!/\.site-header\s*\{[^}]*display:\s*grid/.test(mobile)) {
      failures.push('styles.css mobile header does not reset display:grid at ≤880px');
    }
    if (!/grid-template-areas/.test(mobile)) {
      failures.push('styles.css is missing the mobile header grid override');
    }
    if (desktopHeader !== -1 && desktopHeader > lastMobile) {
      failures.push('styles.css desktop header rules override the ≤880px mobile header');
    }
  }
} else {
  failures.push('styles.css is missing');
}
for (const required of ['robots.txt', 'sitemap.xml']) {
  if (!existsSync(resolve(required))) failures.push(`${required} is missing`);
}

// The CSP declared for the deployed site must be strict enough to match this markup.
const vercelPath = resolve('vercel.json');
if (existsSync(vercelPath)) {
  try {
    const vercel = JSON.parse(fs.readFileSync(vercelPath, 'utf8'));
    const headers = (vercel.headers || []).flatMap((entry) => entry.headers || []);
    const csp = headers.find((header) => header.key === 'Content-Security-Policy')?.value || '';
    if (!csp) failures.push('vercel.json is missing a Content-Security-Policy header');
    if (/unsafe-inline|unsafe-eval/.test(csp)) {
      failures.push('vercel.json Content-Security-Policy allows unsafe-inline/unsafe-eval');
    }
    if (csp && !/connect-src 'none'/.test(csp)) {
      failures.push("vercel.json Content-Security-Policy should set connect-src 'none'");
    }
  } catch {
    failures.push('vercel.json is not valid JSON');
  }
}

if (failures.length) {
  for (const failure of failures) console.error(`Error: ${failure}`);
  process.exit(1);
}

console.log(
  `Static checks passed (${idSet.size} ids, ${assets.length} local assets, CSP-safe markup, disclaimer present)`,
);
