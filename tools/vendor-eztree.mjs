// Bundle the tree generator from EZ-Tree (MIT, Daniel Greenheck — github.com/dgreenheck/ez-tree), from
// the npm package unpacked in assets/raw/trees/ez-tree, into one browser module: src/eztree.js.
// Only the code that grows a tree's branches and leaf cards is used; the game draws the trees with its
// own materials (src/trees.js), so the library's texture loading is left out.
// Usage: node tools/vendor-eztree.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = path.join(root, 'assets/raw/trees/ez-tree/package');
const lib = path.join(pkg, 'src/lib');
const read = (f) => fs.readFileSync(path.join(lib, f), 'utf8');
const strip = (src) => src.replace(/^import .*$/gm, '').trim();

const PRESETS = ['Oak Medium', 'Oak Large', 'Ash Medium', 'Ash Large', 'Aspen Medium', 'Aspen Large', 'Pine Medium', 'Pine Large', 'Bush 1', 'Bush 2'];
const presetFile = (n) => n.toLowerCase().replace(/ /g, '_') + '.json';
const presets = PRESETS.map((n) => `  ${JSON.stringify(n)}: ${JSON.stringify(JSON.parse(read('presets/' + presetFile(n))))},`).join('\n');

const version = JSON.parse(fs.readFileSync(path.join(pkg, 'package.json'), 'utf8')).version;
const license = fs.readFileSync(path.join(pkg, 'LICENSE'), 'utf8').trim();

const out = `// Tree generator from EZ-Tree ${version} by Daniel Greenheck (https://github.com/dgreenheck/ez-tree),
// bundled by tools/vendor-eztree.mjs — don't edit by hand. Its licence:
/*
${license}
*/
import * as THREE from 'three';

// The game supplies its own bark and leaf materials, so the library's textures aren't loaded.
const getBarkTexture = () => null;
const getLeafTexture = () => null;

${strip(read('rng.js')).replace('export default class RNG', 'class RNG')}

${strip(read('branch.js')).replace('export class Branch', 'class Branch')}

${strip(read('enums.js'))}

${strip(read('options.js')).replace('export default class TreeOptions', 'export class TreeOptions')}

export const TreePreset = {
${presets}
};

function loadPreset(name) {
  const preset = TreePreset[name];
  return preset ? structuredClone(preset) : new TreeOptions();
}

${strip(read('trellis.js'))}

${strip(read('tree.js'))}
`;
fs.writeFileSync(path.join(root, 'src/eztree.js'), out);
console.log(`wrote src/eztree.js (${(out.length / 1024).toFixed(0)} KB) with ${PRESETS.length} presets`);
