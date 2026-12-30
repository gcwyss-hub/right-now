// Writes the file list, with hashes, into sw.js, and gives every script and the style sheet in index.html an address
// that changes with its contents: Safari can reuse an old script from memory after an update, and would mix two versions.
// Run before every push; `--check` only verifies.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const root = new URL('..', import.meta.url).pathname.replace(/%20/g, ' ');
const SKIP = new Set(['test', 'tools', 'node_modules', 'sw.js', 'package.json', 'README.md', 'LICENSE']);
const walk = (dir = '') => readdirSync(join(root, dir), { withFileTypes: true }).filter(f => !f.name.startsWith('.') && !SKIP.has(f.name))
  .flatMap(f => f.isDirectory() ? walk(join(dir, f.name)) : join(dir, f.name)).sort();
const hash = b => createHash('sha256').update(b).digest('hex').slice(0, 16);
const at = p => `${p}?v=${hash(readFileSync(join(root, p)))}`, page = readFileSync(join(root, 'index.html'), 'utf8');
const map = JSON.stringify({ imports: Object.fromEntries(walk().filter(p => p.endsWith('.js')).map(p => [`./${p}`, `./${at(p)}`])) });
const stamped = page.replace(/<script type="importmap">.*?<\/script>/, () => `<script type="importmap">${map}</script>`)
  .replace(/script-src 'self'(?: 'sha256-[^']+')?/, () => `script-src 'self' 'sha256-${createHash('sha256').update(map).digest('base64')}'`)
  .replace(/src="js\/main\.js[^"]*"/, () => `src="${at('js/main.js')}"`).replace(/href="css\/app\.css[^"]*"/, () => `href="${at('css/app.css')}"`);
const files = Object.fromEntries(walk().map(p => [p, hash(p === 'index.html' ? stamped : readFileSync(join(root, p)))]));
const before = readFileSync(join(root, 'sw.js'), 'utf8');
const after = before.replace(/^const FILES = .*$/m, `const FILES = ${JSON.stringify(files)};`).replace(/^const VERSION = .*$/m, `const VERSION = '${hash(JSON.stringify(files))}'; /*version*/`);
if (process.argv.includes('--check')) { if (after !== before || stamped !== page) { console.error('The stamps are out of date: run node tools/stamp.mjs'); process.exit(1); } }
else { writeFileSync(join(root, 'index.html'), stamped); writeFileSync(join(root, 'sw.js'), after); }
console.log(`${Object.keys(files).length} files stamped`);
