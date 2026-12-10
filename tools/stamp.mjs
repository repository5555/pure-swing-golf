// Stamp a fresh version on every game script before publishing, so browsers load the new
// files together instead of mixing cached old ones with new ones.
// Usage: node tools/stamp.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const v = Date.now().toString(36);
const files = fs.readdirSync(path.join(root, 'src')).filter((f) => f.endsWith('.js')).sort();
const htmlPath = path.join(root, 'index.html');
let html = fs.readFileSync(htmlPath, 'utf8');

const imports = {
  three: 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js',
  'three/addons/': 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/',
};
for (const f of files) imports[`./src/${f}`] = `./src/${f}?v=${v}`;
const map = JSON.stringify({ imports }, null, 2).replace(/\n/g, '\n    ');

html = html.replace(/<script type="importmap">[\s\S]*?<\/script>/, `<script type="importmap">\n    ${map}\n  </script>`);
html = html.replace(/<script type="module" src="src\/main\.js[^"]*"><\/script>/, `<script type="module" src="src/main.js?v=${v}"></script>`);
fs.writeFileSync(htmlPath, html);
console.log(`stamped ${files.length} scripts with v=${v}`);
