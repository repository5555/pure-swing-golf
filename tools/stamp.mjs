// Stamp a fresh version on every game script before publishing, so browsers load the new
// files together instead of mixing cached old ones with new ones.
// Usage: node tools/stamp.mjs
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const v = Date.now().toString(36);
// How fast each club must be swung for each distance: worked out here, so a phone needn't (see src/shot.js).
const speeds = path.join(root, 'src', 'speeds.js');
if (!fs.existsSync(speeds)) fs.writeFileSync(speeds, 'export const SPEEDS = {};\n');
// (the course's outlines are tried on a canvas in the page: not needed for this)
globalThis.document ??= { createElement: () => ({ getContext: () => ({}) }) };
// (nor is anything drawn: what asks for the 3D library is given an empty one)
registerHooks({ resolve: (name, ctx, next) => (name === 'three' ? { url: 'data:text/javascript,export default null', shortCircuit: true } : next(name, ctx)) });
const { CLUBS, makeTable } = await import('../src/shot.js');
const rows = CLUBS.filter((c) => !c.putter).map((c) => `  '${c.id}': ${JSON.stringify(makeTable(c))},`);
fs.writeFileSync(speeds, `// Made by tools/stamp.mjs from the clubs and the ball's physics: don't edit.\nexport const SPEEDS = {\n${rows.join('\n')}\n};\n`);

const files = fs.readdirSync(path.join(root, 'src')).filter((f) => f.endsWith('.js')).sort();
const htmlPath = path.join(root, 'index.html');
let html = fs.readFileSync(htmlPath, 'utf8');

const imports = {
  three: 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js',
  'three/addons/': 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/',
};
// (the career's are only fetched when it's opened: fresh, but not asked for ahead)
const later = fs.readdirSync(path.join(root, 'src', 'career')).filter((f) => f.endsWith('.js')).sort().map((f) => `career/${f}`);
for (const f of [...files, ...later]) imports[`./src/${f}`] = `./src/${f}?v=${v}`;
const map = JSON.stringify({ imports }, null, 2).replace(/\n/g, '\n    ');

html = html.replace(/<script type="importmap">[\s\S]*?<\/script>/, `<script type="importmap">\n    ${map}\n  </script>`);
// (all asked for at once, rather than each when the one before turns out to need it)
const ahead = [imports.three, ...files.map((f) => `src/${f}?v=${v}`)].map((u) => `<link rel="modulepreload" href="${u}" />`).join('\n  ');
html = html.replace(/<!-- ahead -->[\s\S]*?<!-- \/ahead -->/, `<!-- ahead -->\n  ${ahead}\n  <!-- /ahead -->`);
html = html.replace(/<script type="module" src="src\/main\.js[^"]*"><\/script>/, `<script type="module" src="src/main.js?v=${v}"></script>`);
fs.writeFileSync(htmlPath, html);
// The game checks this on start-up and when a phone brings it back from the background, and reloads
// onto a newer version (src/main.js, useNewest).
fs.writeFileSync(path.join(root, 'version.json'), JSON.stringify({ v }) + '\n');
console.log(`stamped ${files.length} scripts with v=${v}`);
