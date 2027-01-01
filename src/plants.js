// What grows on the new courses: palms, live oaks hung with moss, pines of a dozen shapes, autumn maples, cherry blossom, eucalyptus,
// azaleas, heather, bamboo and the rest. Some are EZ-Trees of a different shape and colour (see trees.js), some made here leaf by leaf.
// Nothing to download; each is grown the first time its course is played.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from './util.js';
import { COUNTRIES } from './countries.js';
import { V, col, mesh, stand, picture, cards, stalks, card, mound, blade, leafy, rosette, plain, grass, brush, FLORA } from './flora.js';

const PALE = 'vec3(0.8, 0.85, 0.45)';
const WAX = 'vec3(1.0, 1.05, 0.4)';

// ── Palms: a ringed trunk and a head of feathered leaves ──

/** One picture for the whole palm: a feather leaf on the left, a fan leaf in the middle, trunk down the right. */
const palmTex = {};
const palmPicture = (tone, trunk) =>
  (palmTex[tone + trunk] ??= picture(512, 512, (g, w, h) => {
    const rnd = mulberry32(91);
    const c = new THREE.Color();
    const shade = (k) => '#' + c.set(tone).multiplyScalar(k).getHexString();
    // (a feather leaf, its stalk up the middle of x 0–200, tip at the top)
    g.lineCap = 'round';
    for (let i = 0; i < 64; i++) {
      const t = i / 63;
      const y = h - 8 - t * (h - 30);
      const long = 96 * Math.sin(Math.PI * (0.13 + 0.8 * t)) ** 0.7;
      for (const d of [-1, 1]) {
        g.strokeStyle = shade(0.75 + rnd() * 0.55);
        g.lineWidth = 6.2 - 2.6 * t;
        g.beginPath();
        g.moveTo(100, y);
        g.quadraticCurveTo(100 + d * long * 0.5, y - 14 - long * 0.16, 100 + d * long, y - 8 - long * (0.1 + rnd() * 0.12));
        g.stroke();
      }
    }
    g.strokeStyle = '#b9b070';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(100, h);
    g.lineTo(100, 22);
    g.stroke();
    // (a fan leaf, x 210–410)
    for (let i = 0; i < 34; i++) {
      const a = ((i / 33) * 2 - 1) * 1.75;
      const r = 98 * (0.86 + rnd() * 0.14);
      g.strokeStyle = shade(0.75 + rnd() * 0.5);
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(310, h - 170);
      g.lineTo(310 + Math.sin(a) * r, h - 170 - Math.cos(a) * r * 1.1);
      g.stroke();
    }
    g.strokeStyle = '#8f9a58';
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(310, h);
    g.lineTo(310, h - 170);
    g.stroke();
    // (trunk, x 424–512)
    g.fillStyle = trunk;
    g.fillRect(424, 0, 88, h);
    for (let y = 0; y < h; y += 15) {
      g.fillStyle = `rgba(${rnd() < 0.5 ? '255,245,220' : '30,22,14'},${0.1 + rnd() * 0.14})`;
      g.fillRect(424, y, 88, 8);
      g.fillStyle = 'rgba(24,18,12,0.4)';
      g.fillRect(424, y + 11 + rnd() * 2, 88, 2.4);
    }
    for (let i = 0; i < 300; i++) {
      g.fillStyle = `rgba(20,14,8,${rnd() * 0.25})`;
      g.fillRect(424 + rnd() * 88, rnd() * h, 1.5, 6 + rnd() * 16);
    }
  }));

const UV = { feather: [4 / 512, 196 / 512, 0, 1], fan: [208 / 512, 412 / 512, 0, 0.58], trunk: [430 / 512, 506 / 512] };

/** A leaf of it: a strip along a falling curve, folded down its middle. */
function frond(out, at, dir, long, wide, droop, kind, lit, fold = 0.35) {
  const n = 6;
  const side = V(-dir.z, 0, dir.x).normalize();
  const [u0, u1, v0, v1] = UV[kind];
  const b = out.p.length / 3;
  const p = at.clone();
  const d = dir.clone();
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const c = col('#ffffff').multiplyScalar(lit * (0.62 + 0.45 * t));
    for (const s of [-1, 0, 1]) {
      const w = wide * s;
      out.p.push(p.x + side.x * w, p.y - Math.abs(w) * fold, p.z + side.z * w);
      out.c.push(c.r, c.g, c.b);
      out.uv.push((u0 + u1) / 2 + ((u1 - u0) / 2) * s, v0 + (v1 - v0) * t);
    }
    p.addScaledVector(d, long / n);
    d.y -= (droop / n) * (0.6 + t);
    d.normalize();
  }
  for (let i = 0; i < n; i++)
    for (const s of [0, 1]) {
      const q = b + i * 3 + s;
      out.idx.push(q, q + 3, q + 1, q + 1, q + 3, q + 4);
    }
}
/** A trunk along a line of points, this fat at the foot and the top. */
function trunk(out, line, f0, f1, tone = 1) {
  const curve = new THREE.CatmullRomCurve3(line);
  const rows = 12;
  const n = 8;
  const b = out.p.length / 3;
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    const at = curve.getPointAt(t);
    const r = (f0 + (f1 - f0) * Math.min(1, t * 1.6)) * (t < 0.06 ? 1.5 - t * 8 : 1);
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * 6.2832;
      out.p.push(at.x + Math.cos(a) * r, at.y, at.z + Math.sin(a) * r);
      const k = tone * (0.72 + 0.34 * (0.5 + 0.5 * Math.cos(a - 2.2)));
      out.c.push(k, k, k);
      out.uv.push(UV.trunk[0] + (UV.trunk[1] - UV.trunk[0]) * Math.abs((i / n) * 2 - 1), t * 0.98);
    }
  }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < n; i++) {
      const q = b + j * (n + 1) + i;
      out.idx.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2);
    }
}
/** lean: how far over the trunk goes; n leaves, so long, falling so much; up: how far up the lowest and highest of them start. */
const palm = ({ lean = 0.1, n = 20, long = 0.36, wide = 0.085, droop = 1.5, low = -0.35, high = 1.2, fat = [0.018, 0.012], tone = '#4a7030', bark = '#8d8069', kind = 'feather', seed = 3, top = 0.8, dead = 0, shaft = null }) => () => {
  const out = { p: [], c: [], uv: [], idx: [] };
  const rnd = mulberry32(seed);
  const head = V(lean, top, 0);
  if (top > 0.05) trunk(out, [V(0, -0.03, 0), V(lean * 0.18, top * 0.33, 0), V(lean * 0.6, top * 0.7, 0), head], fat[0], fat[1]);
  if (shaft) trunk(out, [V(lean * 0.9, top * 0.9, 0), V(lean * 0.95, top * 0.95, 0), head], fat[1] * 1.3, fat[1] * 1.1, 1.3);
  for (let i = 0; i < n + dead; i++) {
    const t = i / n;
    const a = i * 2.39996 + rnd() * 0.3;
    const el = i >= n ? -1.15 - rnd() * 0.25 : low + (high - low) * t ** 0.9;
    const dir = V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
    frond(out, head, dir, long * (0.85 + rnd() * 0.25) * (i >= n ? 0.7 : 1), wide * (0.9 + rnd() * 0.2), i >= n ? 0.3 : droop * (0.75 + rnd() * 0.5), kind, i >= n ? 0.55 : 0.8 + 0.35 * t);
  }
  const g = mesh(out);
  // (lit as one head of leaves)
  const P = g.attributes.position;
  const N = g.attributes.normal;
  const q = V(0, 0, 0);
  const cut = out.p.length / 3 - (n + dead) * 21;
  for (let i = cut; i < P.count; i++) {
    q.set(P.getX(i) - head.x, (P.getY(i) - head.y) * 0.6 + 0.28, P.getZ(i)).normalize();
    N.setXYZ(i, q.x, q.y, q.z);
  }
  const map = palmPicture(tone, bark);
  return { ...stand(g), mat: new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.4, alphaToCoverage: true }), sways: WAX };
};

// ── Big soft leaves ──

const bigLeaf = ({ n = 11, wide = 0.15, droop = 0.55, inner = '#3f6b2c', outer = '#6f9f45', low = 0.5, seed = 5, stem: st = 0 }) => () => {
  const out = { p: [], c: [], uv: [], idx: [] };
  const rnd = mulberry32(seed);
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + rnd() * 0.4;
    const el = low + (1.4 - low) * (i / n) ** 0.8;
    const dir = V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
    blade(out, V(0, st * (0.6 + 0.4 * rnd()), 0), dir, 1 - st * 0.55, wide * (0.85 + rnd() * 0.3), droop * (0.7 + rnd() * 0.6), col(inner), col(outer).multiplyScalar(0.85 + rnd() * 0.3));
  }
  const parts = [plain(mesh(out))];
  if (st) {
    const t = new THREE.CylinderGeometry(0.035, 0.055, st, 8, 1).translate(0, st / 2, 0);
    const n2 = t.attributes.position.count;
    const c = col('#7d8a4c');
    t.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n2 * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3));
    parts.push(plain(t));
  }
  return { ...stand(mergeGeometries(parts)), mat: leafy() };
};
const spray = (opts) => () => {
  const out = { p: [], c: [], uv: [], idx: [] };
  rosette(out, V(0, 0, 0), 1, opts);
  return { ...stand(mesh(out)), mat: leafy() };
};

// ── Bushes: round ones, in leaf or in flower ──

const bush = (tones, seed, { n = 7, wide = 1.55, lean = 0.14, low = false } = {}) => () => ({ ...stand(cards(n, wide, lean, seed, low ? ['#ffffff'] : ['#ffffff', '#ece8e0', '#f6f4ee'])), mat: card(mound(tones, seed)), sways: PALE });
/** In flower: leaves below, so much of it flower. */
const inFlower = (leaf, flower, share, seed, more) => bush([...Array(Math.round((1 - share) * 10)).fill(0).map((_, i) => leaf[i % leaf.length]), ...Array(Math.round(share * 10)).fill(0).map((_, i) => flower[i % flower.length])], seed, more);

/** Four cards through one middle. */
function crossed(wide) {
  const out = { p: [], c: [], uv: [], idx: [] };
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI;
    const [x, z] = [(Math.cos(a) * wide) / 2, (Math.sin(a) * wide) / 2];
    const b = out.p.length / 3;
    for (const [u, v] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) {
      out.p.push(x * u, v, z * u);
      out.c.push(1, 1, 1);
      out.uv.push(u * 0.5 + 0.5, v);
    }
    out.idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
  }
  const g = mesh(out);
  const P = g.attributes.position;
  const N = g.attributes.normal;
  for (let i = 0; i < P.count; i++) {
    const l = Math.hypot(P.getX(i), P.getZ(i), 0.02);
    N.setXYZ(i, P.getX(i) / l, 0.45, P.getZ(i) / l);
  }
  return g;
}

/** A tall narrow thing (an Italian cypress, bamboo): cards standing on end. */
const spire = (tones, seed, { wide = 0.17, draw } = {}) => () => {
  const map = picture(128, 512, (g, w, h) => {
    const rnd = mulberry32(seed);
    const c = new THREE.Color();
    const tone = (k) => '#' + c.set(tones[Math.floor(rnd() * tones.length)]).multiplyScalar(k).getHexString();
    if (draw) return draw(g, w, h, rnd, tone);
    for (let i = 0; i < 2600; i++) {
      const t = rnd() ** 0.9;
      const half = w * 0.45 * Math.min(1, t * 14) * (1 - t) ** 0.52 * (0.92 + 0.08 * Math.sin(t * 40 + seed));
      const u = (rnd() * 2 - 1) * Math.sqrt(rnd());
      g.fillStyle = tone((0.5 + 0.5 * Math.abs(u)) * (0.75 + 0.4 * t));
      g.beginPath();
      g.ellipse(w / 2 + u * half, h - t * h * 0.98, 2.5 + rnd() * 2.5, 5 + rnd() * 7, (rnd() - 0.5) * 0.7, 0, 6.3);
      g.fill();
    }
  });
  return { ...stand(crossed(wide)), mat: card(map), sways: PALE };
};

/** Moss hanging under the limbs of a live oak: grey-green beards on a ring of cards (the oak itself is a tree apart). */
const veil = () => {
  const rnd = mulberry32(61);
  const out = { p: [], c: [], uv: [], idx: [] };
  for (let i = 0; i < 30; i++) {
    const a = i * 2.39996;
    const r = 0.14 + 0.3 * Math.sqrt((i + 0.5) / 30);
    const turn = rnd() * 3.14;
    const [dx, dz] = [Math.cos(turn) * 0.06, Math.sin(turn) * 0.06];
    const top = 0.72 - r * 0.7 + rnd() * 0.22;
    const long = 0.15 + rnd() * 0.15;
    const b = out.p.length / 3;
    for (const [u, v] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) {
      out.p.push(Math.cos(a) * r + dx * u, top - long * (1 - v), Math.sin(a) * r + dz * u);
      const k = 0.5 + 0.35 * r + rnd() * 0.1;
      out.c.push(k, k, k);
      out.uv.push(u * 0.5 + 0.5, v);
    }
    out.idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
  }
  const g = mesh(out);
  const map = picture(128, 256, (c, w, h) => {
    const r2 = mulberry32(8);
    c.lineCap = 'round';
    for (let i = 0; i < 90; i++) {
      const x = 14 + r2() * (w - 28);
      const long = h * (0.35 + r2() * 0.62) * (1 - Math.abs(x - w / 2) / w);
      c.strokeStyle = ['#5f6a50', '#525c44', '#707a5e', '#48523c'][i % 4];
      c.lineWidth = 2 + r2() * 2.5;
      c.beginPath();
      c.moveTo(x, 0);
      c.bezierCurveTo(x + (r2() - 0.5) * 22, long * 0.4, x + (r2() - 0.5) * 22, long * 0.7, x + (r2() - 0.5) * 14, long);
      c.stroke();
    }
  });
  const N = g.attributes.normal;
  for (let i = 0; i < N.count; i++) N.setXYZ(i, 0, 1, 0);
  return { geo: g, width: 1.1, mat: card(map), sways: PALE };
};

// ── EZ-Trees of our own shapes ── (leaf: which photo of a leaf; colour: bleached and coloured afresh, see trees.js)

const pine = (colour, more = {}) => ({ preset: 'Pine Large', leaf: 'pine', bark: 'pine', kind: 'pine', colour, full: [1.75, 1.4], ...more });
const broad = (leaf, colour, more = {}) => ({ preset: 'Ash Medium', leaf, bark: 'oak', kind: 'broad', colour, full: [1.7, 1.45], ...more });
const pineW = (from, wide, colour, more) => pine(colour, { spread: [from, wide], flat: 0.86, ...more });
/** A tall bare trunk with its boughs up top. */
const tallPine = (seed, start, long, angle, kids = 60) => (o) => {
  o.seed = seed;
  o.branch.gnarliness[0] = 0.015;
  o.branch.start[1] = start;
  o.branch.length[1] = long;
  o.branch.angle[1] = angle;
  o.branch.children[0] = kids;
};
const spreading = (seed, angle, trunkLong, limb, start = 0.36, kids = 10) => (o) => {
  o.seed = seed;
  o.branch.angle[1] = angle;
  o.branch.length[0] = trunkLong;
  o.branch.length[1] = limb;
  o.branch.start[1] = start;
  o.branch.children[0] = kids;
};
const round = (seed, angle = 48, start = 0.3, kids = 9) => (o) => {
  o.seed = seed;
  o.branch.angle[1] = angle;
  o.branch.start[1] = start;
  o.branch.children[0] = kids;
};
const oakBig = (colour, seed, ...a) => broad('oak', colour, { preset: 'Oak Large', full: [1.5, 1.4], flat: 0.5, tune: spreading(seed, ...a) });

const AZ = ['#3f6330', '#4a7038', '#35562a'];
export const PLANTS = {
  // pines and their like
  loblolly: pineW(0.5, 1.4, '#4d6b35', { tune: tallPine(411, 0.44, 15, 78, 54) }),
  loblolly2: pineW(0.56, 1.45, '#56743a', { tune: tallPine(1733, 0.52, 17, 70, 46) }),
  longleaf: pineW(0.58, 1.5, '#5d7c40', { full: [1.5, 1.75], tune: tallPine(2201, 0.52, 13, 72, 40) }),
  slash: pineW(0.62, 1.7, '#547040', { tune: tallPine(927, 0.58, 14, 68, 42) }),
  whitepine: pine('#4a6a48', { full: [1.7, 1.5], tune: tallPine(638, 0.3, 20, 88, 52) }),
  scots: pineW(0.56, 1.6, '#5a7248', { full: [1.9, 1.5], tune: (o) => { tallPine(5501, 0.56, 19, 66, 34)(o); o.bark.tint = 0xd58a58; } }),
  blackpine: pine('#3c5836', { preset: 'Pine Medium', full: [2, 1.5], tune: (o) => { tallPine(811, 0.34, 22, 86, 30)(o); o.branch.gnarliness[0] = 0.12; } }),
  stonepine: pine('#4f6f3a', { spread: [0.7, 2.6], flat: 0.9, full: [2.4, 1.7], tune: tallPine(7411, 0.76, 27, 62, 46) }),
  monterey: pine('#3b5535', { preset: 'Pine Medium', full: [2.2, 1.6], tune: (o) => { tallPine(3137, 0.5, 30, 74, 40)(o); o.branch.gnarliness[0] = 0.16; } }),
  monterey2: pine('#435e38', { preset: 'Pine Medium', full: [2.2, 1.7], tune: (o) => { tallPine(6173, 0.58, 34, 68, 34)(o); o.branch.gnarliness[0] = 0.2; } }),
  norfolk: pine('#3f6038', { full: [1.8, 1.2], tune: tallPine(229, 0.12, 15, 94, 64) }),
  firspire: pine('#33523d', { full: [1.9, 1.3], tune: tallPine(7713, 0.1, 13, 114, 112) }),
  firspire2: pine('#3f6048', { full: [1.9, 1.3], tune: tallPine(1277, 0.14, 15, 110, 100) }),
  spruce: pine('#34543c', { full: [1.9, 1.35], tune: tallPine(4409, 0.08, 18, 112, 104) }),
  sugi: pine('#37563a', { full: [2, 1.3], tune: tallPine(9931, 0.28, 10, 96, 96) }),
  larch: pine('#c39a3c', { full: [1.5, 1.2], tune: tallPine(319, 0.16, 15, 98, 84) }),
  cedarbush: pine('#4b6340', { preset: 'Pine Medium', full: [2, 1.6], tune: tallPine(77, 0.05, 24, 100, 80) }),
  // oaks and other broad trees
  oak: oakBig('#47692f', 3301, 52, 52, 28),
  elm: broad('ash', '#4c7034', { preset: 'Ash Large', full: [1.8, 1.4], tune: (o) => { round(8123, 36, 0.34, 10)(o); } }),
  copperbeech: broad('oak', '#5a2f2c', { full: [1.9, 1.5], tune: round(1409, 50, 0.16, 12) }),
  magnolia: broad('oak', '#33552c', { full: [2, 1.5], tune: round(5077, 54, 0.12, 12) }),
  liveoak: oakBig('#526c38', 9187, 66, 34, 36, 0.3, 11),
  liveoak2: oakBig('#5c7640', 2287, 70, 30, 34, 0.28, 10),
  mossoak: { ...oakBig('#4d6636', 7129, 68, 32, 38, 0.3, 11), hangs: 'veil' },
  mossoak2: { ...oakBig('#58703c', 4517, 72, 30, 36, 0.28, 10), hangs: 'veil' },
  corkoak: oakBig('#5f7044', 8461, 60, 34, 30, 0.34, 10),
  turkeyoak: broad('oak', '#7d8246', { tune: round(317, 52, 0.24, 8) }),
  cottonwood: broad('aspen', '#73904a', { preset: 'Ash Large', bark: 'oak', tune: round(2711, 42, 0.28, 10) }),
  monkeypod: oakBig('#4c7434', 6607, 74, 34, 44, 0.5, 11),
  kapok: broad('ash', '#3c6a30', { preset: 'Ash Large', full: [1.7, 1.6], tune: (o) => { round(997, 64, 0.66, 10)(o); o.bark.tint = 0xb8b09a; } }),
  jungle: oakBig('#2f5c2a', 1187, 56, 50, 30, 0.3, 11),
  grapetree: broad('oak', '#557f45', { full: [1.8, 1.7], tune: round(7703, 62, 0.14, 10) }),
  // turning, and in flower
  maplered: broad('oak', '#a5311f', { full: [1.8, 1.45], tune: round(6204) }),
  maplegold: broad('ash', '#cf9a2c', { full: [1.8, 1.5], tune: round(1907, 46, 0.26) }),
  mapleorange: broad('oak', '#c9621f', { full: [1.8, 1.45], tune: round(3583, 52, 0.28) }),
  oakrust: oakBig('#8a4b26', 6733, 54, 48, 28),
  aspenfall: broad('aspen', '#d8ab35', { preset: 'Aspen Medium', bark: 'birch', full: [1.6, 1.3] }),
  birch: broad('aspen', '#7d9a46', { preset: 'Aspen Medium', bark: 'birch', full: [1.6, 1.25] }),
  cherry: broad('oak', '#eda9bb', { full: [2, 1.5], exact: 1.9, tune: round(4127, 58, 0.22, 10) }),
  cherry2: broad('ash', '#f6d6dc', { full: [2, 1.5], exact: 1.9, tune: round(811, 62, 0.24, 10) }),
  dogwood: broad('oak', '#eeeadb', { full: [1.7, 1.4], exact: 1.5, tune: round(5099, 60, 0.22, 8) }),
  // dry country
  olive: broad('ash', '#8a9a72', { full: [1.7, 1.2], tune: round(271, 56, 0.2, 9) }),
  olive2: broad('ash', '#7c8e66', { full: [1.7, 1.2], tune: round(2963, 60, 0.24, 8) }),
  gum: broad('aspen', '#7f9468', { preset: 'Aspen Large', bark: 'birch', full: [1.5, 1.35], tune: (o) => { o.seed = 3709; o.bark.tint = 0xe9dcc8; o.branch.angle[1] = 46; } }),
  gum2: broad('ash', '#75895c', { preset: 'Ash Large', bark: 'birch', full: [1.5, 1.3], tune: (o) => { round(6997, 44, 0.42, 8)(o); o.bark.tint = 0xe2cbb0; } }),
  banksia: broad('ash', '#6c7f4e', { full: [1.8, 1.3], tune: round(139, 56, 0.18, 9) }),
  wattle: broad('ash', '#cfae3a', { full: [1.9, 1.2], tune: round(4723, 54, 0.14, 10) }),
  // palms
  coconut: { kind: 'broad', make: palm({ lean: 0.24, n: 19, long: 0.36, droop: 1.7, seed: 3, dead: 3 }) },
  coconut2: { kind: 'broad', make: palm({ lean: 0.1, n: 21, long: 0.42, wide: 0.1, droop: 1.6, seed: 9, top: 0.74, dead: 4, tone: '#527a34' }) },
  royal: { kind: 'broad', make: palm({ lean: 0.01, n: 16, long: 0.27, wide: 0.07, droop: 1.3, low: 0, seed: 15, top: 0.82, fat: [0.03, 0.02], bark: '#c3beb0', shaft: 1, tone: '#3c682c' }) },
  palmetto: { kind: 'broad', make: palm({ lean: 0.03, n: 34, long: 0.24, wide: 0.1, droop: 0.9, low: -0.9, high: 1.35, seed: 21, top: 0.82, fat: [0.026, 0.022], bark: '#7a6c58', kind: 'fan', dead: 6, tone: '#4a6634' }) },
  palmjungle: { kind: 'broad', make: palm({ lean: 0.06, n: 18, long: 0.44, wide: 0.11, droop: 1.5, seed: 33, top: 0.7, tone: '#34642a' }) },
  treefern: { kind: 'broad', make: palm({ lean: 0.03, n: 18, long: 0.52, wide: 0.13, droop: 1.6, low: 0.1, high: 1.1, seed: 41, top: 0.62, fat: [0.03, 0.03], bark: '#4a3b2c', tone: '#427a30' }) },
  saw: { kind: 'bush', make: palm({ n: 15, long: 0.95, wide: 0.34, droop: 0.5, low: 0.35, high: 1.3, seed: 51, top: 0, kind: 'fan', tone: '#4c6a38' }) },
  fern: { kind: 'bush', make: palm({ n: 15, long: 1.15, wide: 0.26, droop: 1.5, low: 0.4, high: 1.25, seed: 57, top: 0, tone: '#467a32' }) },
  // big leaves
  banana: { kind: 'bush', make: bigLeaf({ n: 11, wide: 0.13, droop: 0.5, low: 0.55, stem: 0.42, inner: '#5c8a3a', outer: '#86b04e' }) },
  elephant: { kind: 'bush', make: bigLeaf({ n: 12, wide: 0.2, droop: 0.45, low: 0.75, seed: 11, inner: '#2f5f2c', outer: '#4f8a3c' }) },
  ti: { kind: 'bush', make: spray({ n: 30, wide: 0.1, droop: 0.45, inner: '#5c2f3c', outer: '#9c3a52', low: 0.35, seed: 13 }) },
  yucca: { kind: 'bush', make: spray({ n: 40, wide: 0.045, droop: 0.1, inner: '#6f8258', outer: '#9aa873', low: 0.15, seed: 17 }) },
  agave: FLORA.desert.types.find((t) => t.as === 'agave'),
  // bushes
  azalea: { kind: 'bush', make: inFlower(AZ, ['#d6367a', '#e35c95', '#c92c6c'], 0.62, 101) },
  azalea2: { kind: 'bush', make: inFlower(AZ, ['#f1ecea', '#f6e3e8', '#f0b8c8'], 0.6, 103) },
  azalea3: { kind: 'bush', make: inFlower(AZ, ['#d8452f', '#e4694a', '#c9362a'], 0.6, 107) },
  rhodo: { kind: 'bush', make: inFlower(['#2c4a28', '#345630', '#274224'], ['#8b4a9c', '#a365b2', '#c79ad0'], 0.4, 109) },
  hydrangea: { kind: 'bush', make: inFlower(['#3c6434', '#4a743c'], ['#6f8fd0', '#8fa8dc', '#b4c0e8'], 0.45, 113) },
  hibiscus: { kind: 'bush', make: inFlower(['#2f5f2c', '#3c7034', '#467c3a'], ['#d9352f', '#e8643a'], 0.2, 127) },
  bougain: { kind: 'bush', make: inFlower(['#3c6a30', '#4a7838'], ['#c22a86', '#d8459c', '#a8247c'], 0.68, 131, { lean: 0.2 }) },
  oleander: { kind: 'bush', make: inFlower(['#4c6c40', '#5a7a4a'], ['#e88aa4', '#f4e9e6', '#dc6a8c'], 0.35, 137) },
  bottlebrush: { kind: 'bush', make: inFlower(['#5a7446', '#4c663a'], ['#c02a28', '#d64038'], 0.35, 139) },
  box: { kind: 'bush', make: bush(['#2f5030', '#385c36', '#28472a'], 149, { n: 8, wide: 1.35, lean: 0.08 }) },
  clipped: { kind: 'bush', make: bush(['#3f6c38', '#4a7a40', '#386232'], 151, { n: 9, wide: 1.5, lean: 0.06 }) },
  leafbush: { kind: 'bush', make: bush(['#b5502a', '#c9762f', '#8f3a24', '#a98a38'], 157) },
  juniper: { kind: 'bush', make: bush(['#3f5c46', '#4c6a50', '#38523e'], 163, { wide: 2.1, lean: 0.3 }) },
  brushy: { kind: 'bush', make: brush(['#6f7a48', '#7f8452', '#5f6c3e'], 167) },
  gorse: FLORA.links.types.find((t) => t.as === 'gorse'),
  heatherb: { kind: 'bush', sinks: 210, make: inFlower(['#5a5a3a', '#6a5c44'], ['#8a5a86', '#9c6c94', '#7c4c78'], 0.7, 173, { wide: 2.1, n: 6 }) },
  heatherb2: { kind: 'bush', sinks: 210, make: inFlower(['#5c6440', '#6c6444'], ['#a07a98', '#8c6a7c', '#b08ca8'], 0.45, 179, { wide: 2, n: 6 }) },
  lavender: { kind: 'bush', sinks: 260, make: inFlower(['#7c8a6c'], ['#7c6cb8', '#9484c8'], 0.62, 181, { n: 6 }) },
  thrift: { kind: 'bush', sinks: 150, make: inFlower(['#5f7a44'], ['#e08aa8', '#eba8bc'], 0.45, 191, { wide: 2.4, n: 5 }) },
  iceplant: { kind: 'bush', sinks: 220, make: inFlower(['#6c8a4a', '#7c9458', '#8a6c48'], ['#d45a9c', '#e078b0'], 0.34, 193, { wide: 3.2, n: 6, lean: 0.4 }) },
  lupin: { kind: 'bush', sinks: 240, make: inFlower(['#4c7a3c', '#5a8646'], ['#6454b8', '#8674d0', '#c07ac0'], 0.5, 197, { n: 6, wide: 1.3 }) },
  sunflower: { kind: 'bush', sinks: 240, make: inFlower(['#6c8040', '#7c8a48'], ['#e8b52c', '#f0c848'], 0.35, 199, { n: 6, wide: 1.2 }) },
  // grasses and reeds
  cord: { kind: 'grass', sinks: 240, pale: 0.9, make: grass(['#a89c50', '#8f9448', '#bcae62', '#7c8a40'], null, 211, 8) },
  wiregrass: { kind: 'grass', sinks: 170, pale: 0.95, make: grass(['#b59a5c', '#a88c50', '#8f9050', '#c9b074'], null, 223, 7) },
  tuftpine: { kind: 'grass', sinks: 170, make: grass(['#5f8a3c', '#6f9648', '#4f7a34'], null, 227, 7) },
  bluestem: { kind: 'grass', sinks: 190, pale: 0.9, make: grass(['#b08a50', '#a07a48', '#c09c5c', '#8c8a4c'], ['#b87a58', '#c89a6c'], 229, 8) },
  bluestem2: { kind: 'grass', sinks: 190, pale: 0.9, make: grass(['#c2a860', '#a89a54', '#8f9450', '#d0b870'], ['#d8c088', '#c8aa70'], 233, 8) },
  meadow: { kind: 'grass', sinks: 150, make: grass(['#7c9c4a', '#8ca854', '#6c8c42'], ['#e8e4d0', '#e8c048', '#b87cc0'], 239, 7) },
  fescue: FLORA.links.types.find((t) => t.as === 'fescue'),
  fescue2: FLORA.links.types.find((t) => t.as === 'fescue2'),
  cattail: { kind: 'grass', sinks: 240, make: grass(['#6c8a40', '#7c9448', '#8f9a50'], ['#5a3a24', '#4a3020'], 241, 7) },
  pampas: { kind: 'grass', make: grass(['#8a9450', '#9ca05c'], ['#efe6d0', '#f6eedc', '#e6dac0'], 251, 9) },
  // tall and thin
  cypress: { kind: 'pine', make: spire(['#2c4a30', '#35563a', '#244028', '#3e6042'], 257, { wide: 0.19 }) },
  bamboo: {
    kind: 'broad',
    make: spire(['#5c7c38', '#6c8a44', '#4f6e30'], 263, {
      wide: 0.34,
      draw: (g, w, h, rnd, tone) => {
        for (let i = 0; i < 11; i++) {
          const x = w * (0.16 + 0.68 * (i / 10)) + rnd() * 5;
          const top = h * (0.06 + rnd() * 0.2);
          g.strokeStyle = tone(0.95);
          g.lineWidth = 4.2;
          g.beginPath();
          g.moveTo(w / 2 + (x - w / 2) * 0.7, h);
          g.quadraticCurveTo(x, h * 0.5, x + (rnd() - 0.5) * 26, top);
          g.stroke();
          for (let y = h; y > top; y -= 26) {
            g.fillStyle = '#d8dca0';
            g.fillRect(x - 3, y, 6, 2);
          }
        }
        for (let i = 0; i < 1500; i++) {
          const y = rnd() ** 1.25 * h * 0.72;
          g.save();
          const mid = 1 - y / h;
          const half = 0.46 * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, 0.2 + mid * 0.62))) * (mid > 0.82 ? 1 - (mid - 0.82) * 3.6 : 1);
          g.translate(w * (0.5 + (rnd() * 2 - 1) * half), y + 10 * Math.sin(y * 0.3));
          g.rotate((rnd() - 0.5) * 2.4);
          g.fillStyle = tone(0.6 + rnd() * 0.5);
          g.beginPath();
          g.ellipse(0, 0, 1.7, 9 + rnd() * 5, 0, 0, 6.3);
          g.fill();
          g.restore();
        }
      },
    }),
  },
  veil: { kind: 'bush', make: veil },
};

/** Everything that grows in a country, for trees.js to grow. */
export function floraOf(land) {
  const C = COUNTRIES[land];
  if (!C) return FLORA[land];
  const names = new Set();
  for (const k of ['trees', 'under', 'banks', 'flowers']) for (const [as] of C[k] || []) names.add(as);
  for (const n of [...names]) if (PLANTS[n]?.hangs) names.add(PLANTS[n].hangs);
  const own = [...names].map((as) => {
    if (!PLANTS[as]) throw new Error('No such plant: ' + as);
    return { ...PLANTS[as], as };
  });
  const more = C.like ? FLORA[C.like].types.filter((t) => !names.has(t.as)) : [];
  return { edge: new THREE.Color(C.hills?.[0] || '#2c4626').getHex(), types: [...own, ...more] };
}
export const hangs = (as) => PLANTS[as]?.hangs;
