// The plants of the desert and the links, all made here (no models to download): cactuses, agaves, brush, gorse and long grass. Each is
// one small mesh standing 1 unit tall, grown once when its course is first played; trees.js then plants them like its trees, in
// 3D close by and as flat pictures further off.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from './util.js';

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const col = (h) => new THREE.Color(h);

/** A mesh from its points: { p: [x, y, z …], c: [r, g, b …], uv, idx }. */
export function mesh({ p, c, uv, idx }) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Stand it on the ground, a unit tall; how wide that makes it. */
export function stand(geo) {
  geo.computeBoundingBox();
  const b = geo.boundingBox;
  const s = 1 / (b.max.y - Math.max(b.min.y, 0));
  geo.scale(s, s, s);
  return { geo, width: Math.max(b.max.x - b.min.x, b.max.z - b.min.z) * s };
}

/** A picture drawn on a canvas, as a texture. */
export function picture(w, h, draw, opts = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  Object.assign(t, opts);
  return t;
}

// ── Cactuses ──

/** A cactus's skin: pleats, dark in the folds, with rows of pale spines down each ridge. */
let skinTex = null;
const cactusSkin = () =>
  (skinTex ??= picture(
    64,
    256,
    (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, 0);
      gr.addColorStop(0, '#4d4d4d');
      gr.addColorStop(0.3, '#c4c4c4');
      gr.addColorStop(0.5, '#ffffff');
      gr.addColorStop(0.7, '#c4c4c4');
      gr.addColorStop(1, '#4d4d4d');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      const rnd = mulberry32(5);
      for (let y = 8; y < h; y += 16) {
        g.fillStyle = '#8a7c5c';
        g.beginPath();
        g.ellipse(w / 2, y, 5, 3.5, 0, 0, 6.3);
        g.fill();
        g.strokeStyle = '#fff6df';
        g.lineWidth = 1.6;
        for (let k = 0; k < 9; k++) {
          const a = rnd() * 6.283;
          g.beginPath();
          g.moveTo(w / 2, y);
          g.lineTo(w / 2 + Math.cos(a) * 15, y + Math.sin(a) * 9);
          g.stroke();
        }
      }
    },
    { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }
  ));

/** A pleated stem along a line of points: how fat at each, how many ridges. Rounded off at the tip. */
function stem(line, fat, ribs, colour, { spin = 0, foot = 1 } = {}) {
  const curve = new THREE.CatmullRomCurve3(line);
  const L = curve.getLength();
  const rows = Math.max(6, Math.round(L / (fat * 1.3)));
  const across = ribs * 4;
  const out = { p: [], c: [], uv: [], idx: [] };
  let side = V(1, 0, 0);
  const dark = col(colour).multiplyScalar(0.62);
  const light = col(colour);
  const c = new THREE.Color();
  for (let j = 0; j <= rows + 4; j++) {
    // (the last rows close over the top)
    const cap = Math.max(0, j - rows) / 4;
    const t = Math.min(1, j / rows) * (1 - fat / L);
    const at = curve.getPointAt(Math.max(0, t));
    const dir = curve.getTangentAt(Math.max(0, t));
    if (cap) at.addScaledVector(dir, Math.sin((cap * Math.PI) / 2) * fat);
    side.addScaledVector(dir, -side.dot(dir)).normalize();
    const up = dir.clone().cross(side);
    const r = fat * (cap ? Math.cos((cap * Math.PI) / 2) : 1) * (1 - (1 - foot) * (1 - Math.min(1, t * 4))) + 1e-4;
    for (let i = 0; i <= across; i++) {
      const a = (i / across) * Math.PI * 2 + spin;
      const k = (i % 4) / 4;
      const ridge = 1 - 0.2 * Math.pow(Math.abs(Math.cos(k * Math.PI)), 1.5);
      const x = Math.cos(a) * r * ridge;
      const z = Math.sin(a) * r * ridge;
      out.p.push(at.x + side.x * x + up.x * z, at.y + side.y * x + up.y * z, at.z + side.z * x + up.z * z);
      c.copy(dark).lerp(light, 0.45 + 0.55 * Math.min(1, t * 1.4 + 0.1));
      out.c.push(c.r, c.g, c.b);
      out.uv.push((i / across) * ribs, (t * L) / (fat * 5));
    }
  }
  const W = across + 1;
  for (let j = 0; j < rows + 4; j++)
    for (let i = 0; i < across; i++) {
      const q = j * W + i;
      out.idx.push(q, q + W, q + 1, q + 1, q + W, q + W + 1);
    }
  return mesh(out);
}
const waxy = () => new THREE.MeshLambertMaterial({ map: cactusSkin(), vertexColors: true, side: THREE.DoubleSide });

/** A saguaro: a tall trunk, and arms that go out and turn up. arms: [how high, which way, how long, how far out]. */
const saguaro = (arms, fat = 0.052, colour = '#8fa36a') => () => {
  const parts = [stem([V(0, -0.05, 0), V(0.004, 0.35, 0.004), V(-0.004, 0.7, 0), V(0, 1, 0)], fat, 11, colour, { foot: 0.82 })];
  arms.forEach(([y, a, long, out], i) => {
    const d = V(Math.cos(a), 0, Math.sin(a));
    const at = (o, h) => d.clone().multiplyScalar(o).setY(h);
    parts.push(stem([at(fat * 0.5, y), at(out * 0.72, y - 0.012), at(out, y + 0.055), at(out * 1.03, y + long * 0.6), at(out * 1.0, y + long)], fat * 0.68, 8, colour, { spin: i }));
  });
  return { ...stand(mergeGeometries(parts)), mat: waxy() };
};

/** A barrel cactus: squat and fat, gold with spines, a ring of flowers on top. */
const barrel = () => {
  const body = stem([V(0, -0.1, 0), V(0, 0.3, 0), V(0, 0.62, 0), V(0, 1, 0)], 0.4, 15, '#b3a95e', { foot: 0.8 });
  const parts = [body];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.283;
    const f = new THREE.IcosahedronGeometry(0.055, 0).translate(Math.cos(a) * 0.15, 0.985, Math.sin(a) * 0.15);
    parts.push(paint(plain(f), i % 3 ? '#e8b23a' : '#e0643c'));
  }
  return { ...stand(mergeGeometries(parts.map(plain))), mat: waxy() };
};
/** One flat colour all over (and a uv in the pale of the ridge). */
function paint(g, h) {
  const c = col(h);
  const n = g.attributes.position.count;
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2).map((_, i) => (i % 2 ? 0 : 0.5)), 2));
  return g;
}
export const plain = (g) => (g.index ? g.toNonIndexed() : g);

/** Prickly pear: flat pads growing out of the edges of one another, with fruit along the top ones. */
const pear = () => {
  const rnd = mulberry32(77);
  const parts = [];
  const pad = (at, up, face, size, deep) => {
    const x = up.clone().cross(face).normalize();
    const m = new THREE.Matrix4().makeBasis(x.clone().multiplyScalar(size * 0.4), up.clone().multiplyScalar(size * 0.52), face.clone().multiplyScalar(size * 0.085));
    m.setPosition(at.clone().addScaledVector(up, size * 0.48));
    const g = new THREE.SphereGeometry(1, 12, 8);
    // (rounder at the top than the foot)
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (0.86 + 0.2 * p.getY(i)));
    g.applyMatrix4(m);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 5, uv.getY(i) * 0.8);
    const c = col(deep ? '#93ab78' : '#7d9566').multiplyScalar(0.92 + rnd() * 0.2);
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(p.count * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3));
    parts.push(plain(g));
    const n = deep === 0 ? 3 : deep === 1 ? 2 : 0;
    for (let k = 0; k < n; k++) {
      const a = (k - (n - 1) / 2) * 0.95 + (rnd() - 0.5) * 0.35;
      const dir = up.clone().multiplyScalar(Math.cos(a)).addScaledVector(x, Math.sin(a)).addScaledVector(face, (rnd() - 0.5) * 0.7).normalize();
      const turn = face.clone().applyAxisAngle(up, (rnd() - 0.5) * 2).addScaledVector(dir, -face.dot(dir)).normalize();
      pad(at.clone().addScaledVector(up, size * 0.5).addScaledVector(x, Math.sin(a) * size * 0.36).addScaledVector(up, Math.cos(a) * size * 0.42), dir, turn, size * (0.78 + rnd() * 0.12), deep + 1);
    }
    if (!n)
      for (let k = -1; k <= 1; k++) {
        const f = new THREE.IcosahedronGeometry(size * 0.085, 0);
        f.translate(...at.clone().addScaledVector(up, size * (0.98 - Math.abs(k) * 0.07)).addScaledVector(x, k * size * 0.2).toArray());
        parts.push(paint(plain(f), k ? '#c0365a' : '#e2b53c'));
      }
  };
  for (let i = 0; i < 4; i++) {
    const a = i * 1.6 + 0.3;
    const lean = V(Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35).normalize();
    const f = V(-Math.sin(a), 0, Math.cos(a));
    pad(V(Math.cos(a) * 0.17, 0, Math.sin(a) * 0.17), lean, f.addScaledVector(lean, -f.dot(lean)).normalize(), 0.42, 0);
  }
  return { ...stand(mergeGeometries(parts)), mat: waxy() };
};

// ── Leaves in a rosette ──

/** A stiff pointed leaf: folded down its middle, curving out and down. */
export function blade(out, root, dir, long, wide, droop, inner, outer) {
  const b = out.p.length / 3;
  const side = V(-dir.z, 0, dir.x).normalize();
  const n = 4;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const at = root.clone().addScaledVector(dir, long * t);
    at.y -= droop * t * t * long;
    const w = wide * (i === n ? 0 : Math.sin(Math.PI * (0.28 + 0.6 * t)));
    const c = inner.clone().lerp(outer, t);
    for (const s of [-1, 0, 1]) {
      out.p.push(at.x + side.x * w * s, at.y + (s ? w * 0.5 : 0), at.z + side.z * w * s);
      const k = s ? 1.12 : 0.86;
      out.c.push(c.r * k, c.g * k, c.b * k);
      out.uv.push(0.5, 0);
    }
  }
  for (let i = 0; i < n; i++)
    for (const s of [0, 1]) {
      const q = b + i * 3 + s;
      out.idx.push(q, q + 3, q + 1, q + 1, q + 3, q + 4);
    }
}
export const leafy = () => new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });

export function rosette(out, at, size, { n = 34, wide = 0.075, droop = 0.25, inner, outer, low = 0.05, seed = 3 }) {
  const rnd = mulberry32(seed);
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const a = i * 2.39996;
    const el = low + (1.45 - low) * Math.pow(t, 0.8);
    const dir = V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
    blade(out, at, dir, size * (0.8 + 0.2 * rnd()) * (1 - 0.15 * t), size * wide, droop * (1 - t), col(inner), col(outer));
  }
}
const agave = () => {
  const out = { p: [], c: [], uv: [], idx: [] };
  rosette(out, V(0, 0, 0), 1, { wide: 0.085, inner: '#8fa58c', outer: '#a9bda4', low: 0.12 });
  return { ...stand(mesh(out)), mat: leafy() };
};
/** A joshua tree: a shaggy forked trunk with a burst of spikes at the end of every branch. */
const joshua = () => {
  const out = { p: [], c: [], uv: [], idx: [] };
  const parts = [];
  const rnd = mulberry32(19);
  const branch = (from, dir, long, fat, deep) => {
    const to = from.clone().addScaledVector(dir, long);
    const g = new THREE.CylinderGeometry(fat * 0.8, fat, long, 7, 1);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir));
    g.translate(...from.clone().add(to).multiplyScalar(0.5).toArray());
    parts.push(paint(plain(g), deep ? '#8a7354' : '#75604a'));
    if (deep === 2 || (deep === 1 && rnd() < 0.3)) {
      rosette(out, to, 0.17, { n: 40, wide: 0.06, droop: 0, inner: '#6f7f4a', outer: '#a3ad6c', low: -0.7, seed: parts.length });
      return;
    }
    const n = deep ? 2 : 3;
    const a0 = rnd() * 6.283;
    for (let k = 0; k < n; k++) {
      const a = a0 + (k / n) * 6.283;
      branch(to, dir.clone().multiplyScalar(0.8).add(V(Math.cos(a) * 0.75, 0.25, Math.sin(a) * 0.75)).normalize(), long * (0.55 + rnd() * 0.2), fat * 0.75, deep + 1);
    }
  };
  branch(V(0, -0.05, 0), V(0.05, 1, 0).normalize(), 0.4, 0.045, 0);
  return { ...stand(mergeGeometries([...parts, plain(mesh(out))])), mat: leafy() };
};

// ── Brush and long grass: a few crossed cards with stalks drawn on them ──

/** Cards standing round a middle, leaning out a little; lit as one soft mound. */
export function cards(n, wide, lean, seed, tones, foot = 0.62) {
  const rnd = mulberry32(seed);
  const out = { p: [], c: [], uv: [], idx: [] };
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.5;
    const sx = Math.cos(a);
    const sz = Math.sin(a);
    const off = 0.05 + rnd() * wide * 0.24;
    const tall = 0.72 + rnd() * 0.28;
    const c = col(tones[i % tones.length]);
    const b = out.p.length / 3;
    for (const [u, v] of [[-0.5, 0], [0.5, 0], [-0.5, 1], [0.5, 1]]) {
      const l = off + lean * v * (0.6 + rnd() * 0.3);
      out.p.push(sx * u * wide - sz * l, v * tall, sz * u * wide + sx * l);
      const k = v ? 1.1 : foot;
      out.c.push(c.r * k, c.g * k, c.b * k);
      out.uv.push(u + 0.5, v);
    }
    out.idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
  }
  const g = mesh(out);
  // (its light: all facing up and a little out, so it's one mound rather than so many boards)
  const P = g.attributes.position;
  const N = g.attributes.normal;
  const q = V(0, 0, 0);
  for (let i = 0; i < P.count; i++) {
    q.set(P.getX(i), 0.75, P.getZ(i)).normalize();
    N.setXYZ(i, q.x, q.y, q.z);
  }
  return g;
}
export const stalks = (n, tones, { heads = null, bend = 0.3, thick = 2.2, fork = 0, seed = 1 }) =>
  picture(256, 256, (g, w, h) => {
    const rnd = mulberry32(seed);
    g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const x0 = w * (0.3 + rnd() * 0.4);
      const x1 = Math.min(w - 8, Math.max(8, x0 + (rnd() - 0.5) * w * bend * 2.4));
      const tall = h * (0.55 + rnd() * 0.42) * (1 - Math.abs(x1 - w / 2) / w * 0.5);
      const c = tones[Math.floor(rnd() * tones.length)];
      g.strokeStyle = c;
      g.lineWidth = thick * (0.7 + rnd() * 0.7);
      const mx = x0 + (x1 - x0) * 0.3;
      g.beginPath();
      g.moveTo(x0, h);
      g.quadraticCurveTo(mx, h - tall * 0.6, x1, h - tall);
      g.stroke();
      if (heads) {
        g.strokeStyle = heads[i % heads.length];
        g.lineWidth = thick * 2.1;
        g.beginPath();
        g.moveTo(x1, h - tall);
        g.lineTo(x1 - (x1 - mx) * 0.12, h - tall * 0.86);
        g.stroke();
      }
      for (let k = 0; k < fork; k++) {
        // small leaves up the twig
        const t = 0.35 + rnd() * 0.65;
        const x = x0 + (x1 - x0) * t * t + (rnd() - 0.5) * 16;
        const y = h - tall * t + (rnd() - 0.5) * 10;
        g.fillStyle = tones[Math.floor(rnd() * tones.length)];
        g.beginPath();
        g.ellipse(x, y, 3 + rnd() * 3.5, 2 + rnd() * 2, rnd() * 3, 0, 6.3);
        g.fill();
      }
    }
  });
/** A tuft of grass as it grows: every blade from nearly one root, rising and then bowing over, dark down in the middle and paler at the tips. */
export const tuft = (n, tones, { heads = null, seed = 1, arch = 1, thick = 3 }) =>
  picture(256, 256, (g, w, h) => {
    const rnd = mulberry32(seed);
    const c = new THREE.Color();
    const tone = (q, k) => '#' + c.set(q).multiplyScalar(k).getHexString();
    for (let i = 0; i < n; i++) {
      const back = 1 - i / n; // (the ones at the back first, and darker)
      const a = (rnd() + rnd() + rnd() - 1.5) * 1.05;
      const x0 = w / 2 + (rnd() - 0.5) * w * 0.2 + a * 9;
      const long = h * (0.5 + 0.47 * rnd()) * (0.66 + 0.34 * Math.cos(a * 1.2));
      const bow = (0.25 + 0.75 * rnd()) * arch;
      const mx = x0 + Math.sin(a) * long * 0.42;
      const my = h - Math.cos(a) * long * 0.68;
      const tx = Math.max(5, Math.min(w - 5, x0 + Math.sin(a) * long * (0.9 + 0.45 * bow) + Math.sign(a) * bow * 14));
      const ty = Math.max(4, h - Math.cos(a) * long * (1 - 0.34 * bow * Math.min(1, Math.abs(a) * 1.8)));
      const q = tones[Math.floor(rnd() * tones.length)];
      const k = 0.98 - 0.34 * back + rnd() * 0.12;
      const gr = g.createLinearGradient(0, h, 0, ty);
      gr.addColorStop(0, tone(q, 0.3));
      gr.addColorStop(0.3, tone(q, 0.58 * k));
      gr.addColorStop(0.75, tone(q, 0.95 * k));
      gr.addColorStop(1, tone(q, 1.12 * k));
      g.fillStyle = gr;
      const b = thick * (0.7 + rnd() * 0.6);
      g.beginPath();
      g.moveTo(x0 - b / 2, h);
      g.quadraticCurveTo(mx - b * 0.55, my, tx, ty);
      g.quadraticCurveTo(mx + b * 0.55, my + b * 0.3, x0 + b / 2, h);
      g.fill();
      if (heads && i % 3 === 0) {
        g.strokeStyle = tone(heads[i % heads.length], 0.9 + 0.2 * rnd());
        g.lineWidth = thick * 1.25;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(tx, ty);
        g.lineTo(tx - (tx - mx) * 0.16, ty - (ty - my) * 0.16);
        g.stroke();
      }
    }
  });
export const card = (map) => Object.assign(new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.42, alphaToCoverage: true }), { userData: { cards: true } });
const DRY = 'vec3(1.3, 1.1, 0.7)'; // (the sun through dry grass)
const DULL = 'vec3(0.7, 0.68, 0.4)';

/** A low round bush: twigs fanning out from the foot, small leaves thick over the outside of it, darker further in. */
export const mound = (tones, seed) =>
  picture(256, 256, (g, w, h) => {
    const rnd = mulberry32(seed);
    const c = new THREE.Color();
    const tone = (k) => '#' + c.set(tones[Math.floor(rnd() * tones.length)]).multiplyScalar(k).getHexString();
    g.lineCap = 'round';
    for (let i = 0; i < 40; i++) {
      const a = (rnd() - 0.5) * 2.7;
      const r = h * (0.6 + rnd() * 0.3);
      g.strokeStyle = tone(0.42);
      g.lineWidth = 1.5 + rnd() * 2;
      g.beginPath();
      g.moveTo(w / 2 + (rnd() - 0.5) * 26, h);
      g.quadraticCurveTo(w / 2 + Math.sin(a) * r * 0.24, h - Math.cos(a) * r * 0.6, w / 2 + Math.sin(a) * r * 0.55, h - Math.cos(a) * r);
      g.stroke();
    }
    for (let i = 0; i < 1500; i++) {
      const a = (rnd() - 0.5) * 3.05;
      const q = Math.sqrt(0.12 + 0.88 * rnd());
      const lump = 0.88 + 0.12 * Math.sin(a * 7 + seed);
      const x = w / 2 + Math.sin(a) * q * w * 0.47 * lump;
      const y = h - Math.cos(a) * q * h * 0.93 * lump;
      g.fillStyle = tone((0.38 + 0.62 * q * q) * (0.8 + 0.35 * (1 - y / h)));
      g.beginPath();
      g.ellipse(x, y, 2.4 + rnd() * 3.2, 1.6 + rnd() * 2, rnd() * 3.2, 0, 6.3);
      g.fill();
    }
  });
export const brush = (tones, seed) => () => ({ ...stand(cards(6, 1.5, 0.1, seed, ['#ffffff', '#e8e4d8', '#f6f2e6'])), mat: card(mound(tones, seed)), sways: DULL });
export const grass = (tones, heads, seed, n = 7) => () => ({ ...stand(cards(n, 1.5, 0.1, seed, ['#ffffff', '#f4efe2', '#e9e2cf'], 0.9)), mat: card(tuft(74, tones, { heads, seed, thick: 2.6 })), sways: DRY });

export const FLORA = {
  desert: {
    edge: 0x7d8560,
    types: [
      { as: 'saguaro', kind: 'post', make: saguaro([[0.4, 0.4, 0.34, 0.17], [0.5, 3.4, 0.26, 0.15]]) },
      { as: 'saguaro2', kind: 'post', make: saguaro([[0.36, 1.1, 0.42, 0.18], [0.46, 3.3, 0.3, 0.16], [0.55, 5.1, 0.2, 0.14], [0.6, 2.2, 0.16, 0.13]], 0.055, '#879d66') },
      { as: 'saguaro3', kind: 'post', make: saguaro([], 0.075, '#97aa70') },
      { as: 'joshua', kind: 'broad', make: joshua },
      // a palo verde: a small spreading tree, green even in its bark
      { as: 'paloverde', preset: 'Ash Medium', leaf: 'ash', bark: 'birch', kind: 'broad', tint: 0xaeb25c, full: [1.5, 1.05], tune: (o) => {
        o.seed = 4417;
        o.bark.tint = 0x9aa860;
        o.branch.length[0] *= 0.55;
        o.branch.angle[1] = 58;
      } },
      { as: 'pear', kind: 'bush', make: pear },
      { as: 'agave', kind: 'bush', make: agave },
      { as: 'barrel', kind: 'bush', make: barrel },
      { as: 'brush', kind: 'bush', sinks: 420, pale: 1.15, make: brush(['#75783f', '#878549', '#5f6434', '#97915a'], 31) },
      { as: 'brush2', kind: 'bush', sinks: 420, pale: 1.15, make: brush(['#8a8d74', '#767b62', '#9c9a7c', '#a8a285'], 37) },
      { as: 'tuft', kind: 'grass', sinks: 130, pale: 1.2, make: grass(['#c9b077', '#b59a62', '#dcc690'], null, 41, 5) },
    ],
  },
  links: {
    ground: '#9a8c52',
    edge: 0x8a7e45,
    types: [
      { as: 'fescue', kind: 'grass', sinks: 120, pale: 0.74, make: grass(['#a39c5c', '#8f9650', '#b3a566', '#7f8a48'], ['#cdb981', '#bda56c'], 43) },
      { as: 'fescue2', kind: 'grass', sinks: 120, pale: 0.74, make: grass(['#8a9450', '#7b8845', '#a59d5c', '#98964f'], ['#c4ad74', '#b39a64'], 47) },
      // gorse: dark, dense and prickly, half covered in yellow flower
      { as: 'gorse', kind: 'bush', make: () => ({ ...stand(cards(7, 1.6, 0.14, 53, ['#ffffff', '#dfe6cf', '#f3f3df'])), mat: card(mound(['#3c5a2c', '#46642f', '#314c26', '#e3bb2a', '#3a562b', '#50703a'], 59)), sways: DULL }) },
    ],
  },
};
