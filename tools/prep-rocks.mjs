// Turn the Poly Haven rock scans in assets/raw/rocks (git-ignored, CC0) into the small files the game
// ships:
//   assets/rocks/rocks.bin + rocks.json: eight rock shapes, each cut down (vertex clustering) to a low
//     version for the many small rocks and a high one for the big rocks and stacks, with the scan's own
//     light and dark (crevices, ambient occlusion) and its moss baked into the vertices;
//   assets/rocks/cliff.jpg and stone.jpg: the light-and-shadow detail of two rock-face photos (strata
//     and cracks; their sandstone colour taken out), tiling, for the cliffs and the rocks' faces.
// Usage: node tools/prep-rocks.mjs     (needs the dev-only jpeg-js package: npm install)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import jpeg from 'jpeg-js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(root, 'assets/raw/rocks');
const OUT = path.join(root, 'assets/rocks');
fs.mkdirSync(OUT, { recursive: true });

const readJpg = (f) => jpeg.decode(fs.readFileSync(f), { useTArray: true, maxMemoryUsageInMB: 1024 });

// ---------- rock shapes ----------
function loadGltf(name) {
  const dir = path.join(RAW, name);
  const g = JSON.parse(fs.readFileSync(path.join(dir, name + '.gltf'), 'utf8'));
  const bin = fs.readFileSync(path.join(dir, g.buffers[0].uri));
  const acc = (i) => {
    const a = g.accessors[i];
    const bv = g.bufferViews[a.bufferView];
    const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const off = (bv.byteOffset || 0) + (a.byteOffset || 0);
    const T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }[a.componentType];
    const stride = bv.byteStride ? bv.byteStride / T.BYTES_PER_ELEMENT : n;
    const src = new T(bin.buffer, bin.byteOffset + off, (a.count - 1) * stride + n);
    const out = new Float64Array(a.count * n);
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = src[k * stride + c];
    return out;
  };
  const tex = (key) => {
    const m = g.materials[0];
    const t = key === 'diff' ? m.pbrMetallicRoughness?.baseColorTexture : key === 'arm' ? m.occlusionTexture : null;
    if (!t) return null;
    return readJpg(path.join(dir, g.images[g.textures[t.index].source].uri));
  };
  const diff = tex('diff');
  const arm = tex('arm');
  return g.meshes.map((mesh) => {
    const p = mesh.primitives[0];
    return { pos: acc(p.attributes.POSITION), uv: acc(p.attributes.TEXCOORD_0), idx: acc(p.indices), diff, arm };
  });
}

const sample = (img, u, v, ch) => {
  const x = Math.min(img.width - 1, Math.max(0, Math.floor((u - Math.floor(u)) * img.width)));
  const y = Math.min(img.height - 1, Math.max(0, Math.floor((v - Math.floor(v)) * img.height)));
  return img.data[(y * img.width + x) * 4 + ch] / 255;
};

/** Vertex clustering on a grid of `cells` across the rock's widest side. */
function cluster(rock, cells) {
  const { pos, idx } = rock;
  const n = pos.length / 3;
  let lo = [1e9, 1e9, 1e9];
  let hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) {
    lo[c] = Math.min(lo[c], pos[i * 3 + c]);
    hi[c] = Math.max(hi[c], pos[i * 3 + c]);
  }
  const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / cells;
  const key = new Map();
  const cid = new Int32Array(n);
  const sum = [];
  for (let i = 0; i < n; i++) {
    const k = [0, 1, 2].map((c) => Math.floor((pos[i * 3 + c] - lo[c]) / size)).join(',');
    let id = key.get(k);
    if (id === undefined) {
      id = sum.length;
      key.set(k, id);
      sum.push([0, 0, 0, 0, 0, 0, 0]);
    }
    cid[i] = id;
    const s = sum[id];
    s[0] += pos[i * 3];
    s[1] += pos[i * 3 + 1];
    s[2] += pos[i * 3 + 2];
    s[3] += rock.shade[i];
    s[4] += rock.moss[i];
    s[6]++;
  }
  const tris = [];
  const seen = new Set();
  for (let t = 0; t < idx.length; t += 3) {
    const a = cid[idx[t]];
    const b = cid[idx[t + 1]];
    const c = cid[idx[t + 2]];
    if (a === b || b === c || a === c) continue;
    const k = [a, b, c].sort((x, y) => x - y).join(',');
    if (seen.has(k)) continue;
    seen.add(k);
    tris.push(a, b, c);
  }
  // keep only the clusters triangles use, renumbered
  const used = new Int32Array(sum.length).fill(-1);
  const verts = [];
  for (const id of tris) if (used[id] < 0) {
    used[id] = verts.length;
    const s = sum[id];
    verts.push([s[0] / s[6], s[1] / s[6], s[2] / s[6], s[3] / s[6], s[4] / s[6]]);
  }
  return { verts, tris: tris.map((id) => used[id]) };
}

/** The finest grid that keeps the rock at or under `target` triangles. */
function decimate(rock, target) {
  let a = 4;
  let b = 200;
  let best = cluster(rock, a);
  while (b - a > 1) {
    const m = (a + b) >> 1;
    const r = cluster(rock, m);
    if (r.tris.length / 3 <= target) {
      a = m;
      best = r;
    } else b = m;
  }
  return best;
}

const rocks = [];
for (const name of ['rock_moss_set_01', 'rock_07', 'rock_09']) {
  for (const r of loadGltf(name)) {
    const n = r.pos.length / 3;
    // per vertex: how light the scan is there (its crevices and occlusion), and how mossy
    r.shade = new Float64Array(n);
    r.moss = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const u = r.uv[i * 2];
      const v = r.uv[i * 2 + 1];
      const R = sample(r.diff, u, v, 0);
      const G = sample(r.diff, u, v, 1);
      const B = sample(r.diff, u, v, 2);
      const ao = r.arm ? sample(r.arm, u, v, 0) : 1;
      r.shade[i] = (0.2126 * R + 0.7152 * G + 0.0722 * B) * ao;
      r.moss[i] = Math.max(0, Math.min(1, (G - (R + B) / 2 - 0.02) * 9));
    }
    let mean = 0;
    for (let i = 0; i < n; i++) mean += r.shade[i] / n;
    for (let i = 0; i < n; i++) r.shade[i] /= mean;
    rocks.push({ name, r });
  }
}

// one binary: per rock and level, Int16 positions (normalised), Uint8 shade+moss, Uint16 indices
const parts = [];
let off = 0;
const meta = [];
const push = (typed) => {
  const buf = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
  const pad = (4 - (buf.length % 4)) % 4;
  parts.push(buf, Buffer.alloc(pad));
  const at = off;
  off += buf.length + pad;
  return at;
};
for (const { name, r } of rocks) {
  const levels = {};
  for (const [lv, target] of [['lo', 450], ['hi', 1200]]) {
    const d = decimate(r, target);
    // centred across, its widest half-width 1, its foot at y = -0.5
    let lo = [1e9, 1e9, 1e9];
    let hi = [-1e9, -1e9, -1e9];
    for (const v of d.verts) for (let c = 0; c < 3; c++) {
      lo[c] = Math.min(lo[c], v[c]);
      hi[c] = Math.max(hi[c], v[c]);
    }
    const half = Math.max(hi[0] - lo[0], hi[2] - lo[2]) / 2;
    const P = new Int16Array(d.verts.length * 3);
    const C = new Uint8Array(d.verts.length * 2);
    d.verts.forEach((v, i) => {
      const x = (v[0] - (lo[0] + hi[0]) / 2) / half;
      const y = (v[1] - lo[1]) / half - 0.5;
      const z = (v[2] - (lo[2] + hi[2]) / 2) / half;
      P[i * 3] = Math.round((x / 2) * 32767);
      P[i * 3 + 1] = Math.round((y / 2) * 32767);
      P[i * 3 + 2] = Math.round((z / 2) * 32767);
      C[i * 2] = Math.round(Math.min(1, v[3] / 2) * 255);
      C[i * 2 + 1] = Math.round(v[4] * 255);
    });
    levels[lv] = { verts: d.verts.length, tris: d.tris.length / 3, pos: push(P), col: push(C), idx: push(new Uint16Array(d.tris)) };
  }
  meta.push({ name, ...levels });
}
fs.writeFileSync(path.join(OUT, 'rocks.bin'), Buffer.concat(parts));
fs.writeFileSync(path.join(OUT, 'rocks.json'), JSON.stringify({ scale: 2, rocks: meta }));
for (const m of meta) console.log(m.name.padEnd(18), 'lo', m.lo.tris, 'tris', ' hi', m.hi.tris, 'tris');
console.log('rocks.bin', (off / 1024).toFixed(0), 'KB');

// ---------- rock-face detail ----------
// Brightness only, each pixel over its neighbourhood's average (so the photo's big light and dark
// patches, and its colour, go, and what's left is strata, cracks and crevices round a middle grey).
function detail(file, outName, S = 512) {
  const img = readJpg(file);
  const W = img.width;
  const k = W / S;
  const L = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let s = 0;
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) {
      const o = ((y * k + j) * W + x * k + i) * 4;
      s += 0.2126 * img.data[o] + 0.7152 * img.data[o + 1] + 0.0722 * img.data[o + 2];
    }
    L[y * S + x] = s / (k * k);
  }
  // wrap-around box blur, twice (≈ gaussian), radius 24 px
  const blur = (src, r) => {
    const a = new Float32Array(S * S);
    const b = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let s = 0;
      for (let i = -r; i <= r; i++) s += src[y * S + ((x + i + S) % S)];
      a[y * S + x] = s / (2 * r + 1);
    }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let s = 0;
      for (let i = -r; i <= r; i++) s += a[((y + i + S) % S) * S + x];
      b[y * S + x] = s / (2 * r + 1);
    }
    return b;
  };
  const avg = blur(blur(L, 24), 24);
  const data = Buffer.alloc(S * S * 4);
  for (let i = 0; i < S * S; i++) {
    const v = Math.max(0, Math.min(255, Math.round(128 * Math.pow(L[i] / avg[i], 1.25))));
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const jpg = jpeg.encode({ data, width: S, height: S }, 82).data;
  fs.writeFileSync(path.join(OUT, outName), jpg);
  console.log(outName, (jpg.length / 1024).toFixed(0), 'KB');
}
detail(path.join(RAW, 'cliff_side/cliff_side_Diffuse.jpg'), 'cliff.jpg');
detail(path.join(RAW, 'rock_face_03/rock_face_03_Diffuse.jpg'), 'stone.jpg');
