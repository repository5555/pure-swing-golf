// The grounds round a building (landmarks.js): what a clubhouse has about it, so it isn't just stood in the grass. Terraces and dining
// patios, paths that go somewhere, a cart path, a practice green, beds of shrubs and flowers, lamps, tables, benches, carts and a flag.
// Everything flat is painted on one sheet laid over the lawn; the shrubs and trees are the course's own (plants.js). Yards, from the
// middle of the building: x along it, z out in front.
import * as THREE from 'three';
import { mulberry32 } from './util.js';
import { LITE } from './lite.js';

/** Where (x, z) in front of the building is on the course. */
export const placeOf = (m, x, z) => [m.x + x * Math.cos(m.facing) + z * Math.sin(m.facing), m.y - x * Math.sin(m.facing) + z * Math.cos(m.facing)];

// each country's own planting: [at the back, in flower, along the front], and the trees by the corners [kind, how tall, how wide to that]
const GREEN = {
  club: [['box', 'hydrangea', 'lavender'], ['dogwood', 6, 0.5]],
  villa: [['oleander', 'bougain', 'lavender'], ['cypress', 9, 0.12]],
  lodge: [['juniper', 'rhodo', 'fern'], ['birch', 9, 0.28]],
  manor: [['box', 'rhodo', 'heatherb'], ['birch', 9, 0.28]],
  chateau: [['clipped', 'clipped', 'lavender'], ['cypress', 7, 0.13]],
  barn: [['juniper', 'meadow', 'meadow'], null],
  stable: [['box', 'hydrangea', 'box'], ['dogwood', 6, 0.5]],
  lighthouse: [['thrift', 'thrift', 'thrift'], null],
  limpkin: [['box', 'azalea', 'saw'], ['palmetto', 8, 0.3]],
  pecan: [['box', 'azalea', 'lupin'], ['dogwood', 6, 0.5]],
  luna: [['oleander', 'bougain', 'agave'], ['royal', 11, 0.26]],
  ever: [['box', 'azalea', 'azalea2'], ['dogwood', 6, 0.5]],
};
const LOOKS = {
  club: { patio: 'blue', path: 'brick', drive: 'concrete' },
  villa: { patio: 'cream', path: 'cream', drive: 'gravel' },
  lodge: { patio: 'flag', path: 'flag', drive: 'gravel' },
  manor: { patio: 'flag', path: 'gravel', drive: 'gravel' },
  chateau: { patio: 'gravel', path: 'gravel', drive: 'gravel' },
  barn: { patio: 'gravel', path: 'gravel', drive: 'gravel' },
  stable: { patio: 'gravel', path: 'gravel', drive: 'concrete' },
  lighthouse: { patio: 'gravel', path: 'flag', drive: 'gravel' },
};
const DOOR = { club: [0, 15], villa: [-4, 15.8], lodge: [0, 16.2], manor: [1, 13.3], chateau: [0, 20.7] };

/** What's where (yards from the middle of it): { look, paths: [points, width, stuff], yards: [x0, z0, x1, z1, stuff], rounds: [x, z, r, stuff], beds, lamps, tables, … }. */
export function plan(m) {
  const R = m.r;
  const P = { look: LOOKS[m.kind], paths: [], yards: [], rounds: [], beds: [], lamps: [], tables: [], benches: [], carts: [], hedges: [], plants: [], deep: 36, side: R + 21 };
  const { patio, path, drive } = P.look;
  const [sx, F] = DOOR[m.kind] || [0, 14];
  if (m.kind === 'chateau') {
    P.yards.push([-33, F - 2.6, 33, F + 7, patio]);
    P.paths.push([[[0, F + 6], [0, F + 40]], 6.4, path]);
    P.rounds.push([0, F + 19, 9.2, path]);
    P.basin = [0, F + 19, 4.6];
    for (const s of [-1, 1]) {
      P.paths.push([[[s * 31, F + 5], [s * 31, F + 17], [s * 31.4, F + 30], [s * 27, F + 32.4], [s * 14, F + 32], [s * 2, F + 32]], 3.4, path]);
      // (a panel of lawn, hedged, with a bed of color down the middle of it)
      P.hedges.push([s * 12, F + 10, s * 27.5, F + 27.5]);
      P.beds.push([s * 15.5, F + 16, s * 24.5, F + 21.5]);
      for (const z of [8.5, 28.5]) P.lamps.push([s * 5, F + z]);
      for (const x of [14, 26]) P.benches.push([s * x, F + 5.9, 0]);
      for (const z of [12, 20, 28]) P.plants.push(['tree', s * 36.4, F + z]);
    }
    return P;
  }
  if (m.kind === 'barn') {
    P.yards.push([-17, 6, 15, 19, patio]);
    P.paths.push([[[0, 15], [6, 25], [17, 33], [37, 39]], 4, drive], [[[9, 8], [20, 3], [39, -8]], 4, drive]);
    P.beds.push([-20, 1, -17.5, 9], [16, 9, 18, 15]);
    P.fence = [[-36, 27], [-4, 27], [3, 30]];
    return P;
  }
  if (m.kind === 'stable') {
    P.yards.push([-21, 7.2, 21, 15, patio]);
    P.paths.push([[[0, 14], [0, 25], [5, 34], [20, 41], [43, 43]], 4, drive], [[[19, 11], [31, 8], [44, -2]], 3.6, drive]);
    for (const s of [-1, 1]) {
      P.beds.push([s * 3.4, 15.4, s * 20, 17.6]);
      P.lamps.push([s * 3.6, 24], [s * 21.5, 15.5]);
      P.benches.push([s * 8, 13.9, 0]);
      P.plants.push(['tree', s * 12, 24], ['tree', s * 25.5, 3]);
    }
    return P;
  }
  if (m.kind === 'lighthouse') {
    P.yards.push([-7, 3.6, 17, 8.6, patio]);
    P.paths.push([[[-3, 8], [-7, 16], [-5, 27], [3, 38], [6, 52]], 2, path]);
    P.beds.push([-14, 11, -8, 14], [0, 11, 13, 13]);
    return P;
  }
  // ── a clubhouse ──
  const right = R - 1.5;
  const near = Math.max(sx + 10, 8);
  P.rounds.push([sx, F + 5.4, 5.4, patio]);
  P.ring = [sx, F + 5.4, 1.9];
  P.yards.push([near, F + 2.6, right, F + 12, patio]);
  P.paths.push([[[sx + 4, F + 5.6], [near + 1, F + 6.4]], 2.5, path]);
  P.paths.push([[[sx, F + 9], [sx + 1.6, F + 14], [sx + 0.4, F + 21.6]], 2.6, path]);
  const green = [-R * 0.7, F + 12.6, 7.2, 4.6];
  P.green = green;
  P.paths.push([[[sx - 4, F + 5.6], [(sx + green[0]) / 2 + 3, F + 4.3], [green[0] + 4, F + 3.6], [green[0] - 9, F + 2.8], [-R - 5, F + 2], [-R - 12.4, F + 3]], 1.9, path]);
  // (the cart path: in from behind, past the carts, along below the terrace and away round the other side)
  P.paths.push([[[R + 15, -22], [R + 13, -4], [R + 9.5, F + 5], [R + 7.5, F + 18], [near + 4, F + 21], [-6, F + 22.5], [-R + 2, F + 23], [-R - 9, F + 17], [-R - 13, F + 2], [-R - 15, -22]], 3, drive]);
  P.yards.push([R + 4.5, F - 11, R + 12.5, F + 1.5, drive]);
  for (let i = 0; i < 5; i++) P.carts.push([R + 8.2, F - 9.4 + i * 2.35, -Math.PI / 2 + 0.1]);
  // beds along the front of it, round the patio, and down the sides
  P.beds.push([sx - 4, F - 1.3, -R + 1.5, F + 1.2], [sx + 4, F - 1.3, right, F + 1.4]);
  for (const s of [-1, 1]) P.beds.push([s * (R + 0.6), -7, s * (R + 2.8), F - 5]);
  P.beds.push([near, F + 12.3, right, F + 14.3], [right + 0.3, F + 2.6, right + 2.2, F + 14.3]);
  for (const x of [0, 1, 2]) for (const z of [0, 1]) P.tables.push([near + 2.6 + (x * (right - near - 5.2)) / 2, F + 5.1 + z * 4.5]);
  P.benches.push([green[0] + 3, F + 5.75, 0], [sx - 4.4, F + 9.2, 2.4], [sx + 4.6, F + 14.5, -1.4]);
  P.lamps.push([sx - 5.8, F + 1.9], [sx + 5.8, F + 1.9], [near - 0.5, F + 12.4], [right + 0.5, F + 2], [sx - 2.6, F + 17.5], [green[0] - 3, F + 5.4], [R + 3.6, F + 1.6], [near + 5, F + 17.6], [-R + 8, F + 20.4]);
  P.flag = [sx + 6.4, F + 11.4];
  for (const [x, z] of [[-R - 5, F - 5], [-R - 7.5, -2], [R + 2.5, -11], [R + 15.5, F + 2], [green[0] - 11.4, F + 14]]) P.plants.push(['tree', x, z]);
  return P;
}

/** What grows there: [{ as, x, y, h, r, rot, v }], as lands.js plants things. And clear(x, y): is the spot taken up by any of this? */
export function planting(hole) {
  const m = hole.landmark;
  const P = plan(m);
  const [[back, bloom, front], tree] = GREEN[hole.land] || GREEN[m.kind];
  const rnd = mulberry32(hole.seed * 41 + 9);
  const out = [];
  // (within: the bed it's in; it never hangs out over the edge of that)
  const put = (as, x, z, h, wide, within) => {
    const tall = h * (0.82 + rnd() * 0.36);
    if (within) {
      const r = tall * wide + 0.06;
      const [a, b, c, d] = within;
      x = c - a > r * 2 ? Math.min(c - r, Math.max(a + r, x)) : (a + c) / 2;
      z = d - b > r * 2 ? Math.min(d - r, Math.max(b + r, z)) : (b + d) / 2;
    }
    const [X, Y] = placeOf(m, x, z);
    out.push({ as, x: X, y: Y, h: tall, r: tall * wide, rot: rnd() * 6.283, v: Math.floor(rnd() * 8) });
  };
  const wild = m.kind === 'barn' || m.kind === 'lighthouse';
  for (const [x0, z0, x1, z1] of P.beds) {
    const [a, b, c, d] = [Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)];
    // (in drifts: a few of one thing, then a few of the next; the tall ones to the back, the low ones at the edge)
    const along = c - a > d - b;
    const [L, W] = along ? [c - a, d - b] : [d - b, c - a];
    for (let s = 0.5; s < L - 0.3; s += 0.95) {
      const at = (q) => (along ? [a + s + (rnd() - 0.5) * 0.35, b + W * q] : [a + W * (x0 + x1 > 0 ? q : 1 - q), b + s + (rnd() - 0.5) * 0.35]);
      if (!wild || rnd() < 0.6) put(back, ...at(0.26), wild ? 0.5 : 1, 0.6, [a, b, c, d]);
      const drift = Math.sin(s * 0.55 + x0) > -0.25;
      if (!wild || rnd() < 0.5) put(drift ? bloom : back, ...at(0.56), drift ? 0.85 : 0.75, 0.62, [a, b, c, d]);
      for (let k = 0; k < 2; k++) if (rnd() < 0.85) { const [x, z] = at(0.84); put(front, x + (k - 0.5) * (along ? 0.5 : 0), z + (k - 0.5) * (along ? 0 : 0.5), 0.46, 0.7, [a, b, c, d]); }
    }
  }
  for (const [x0, z0, x1, z1] of P.hedges) {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x += 0.85) for (const z of [z0, z1]) put('clipped', x, z, 0.75, 0.56);
    for (let z = z0; z <= z1; z += 0.85) for (const x of [x0, x1]) put('clipped', x, z, 0.75, 0.56);
  }
  if (P.ring) {
    for (let i = 0; i < 9; i++) put(front, P.ring[0] + Math.cos(i * 0.698) * 1.35, P.ring[1] + Math.sin(i * 0.698) * 1.35, 0.5, 0.7);
    for (let i = 0; i < 4; i++) put(bloom, P.ring[0] + Math.cos(i * 1.571) * 0.6, P.ring[1] + Math.sin(i * 1.571) * 0.6, 0.9, 0.6);
  }
  if (tree) for (const [, x, z] of P.plants) {
    put(tree[0], x, z, tree[1], tree[2]);
    for (let i = 0; i < 5; i++) put(i % 2 ? front : bloom, x + Math.cos(i * 1.257) * 1.5, z + Math.sin(i * 1.257) * 1.5, 0.6, 0.7);
  }
  return out;
}
/** What else has to be grown for it, on a course with one of these kinds of building. */
export const garden = (land, kind) => { const g = GREEN[land] || GREEN[kind]; return g ? [...new Set([...g[0], ...(g[1] ? [g[1][0]] : []), ...(kind === 'chateau' ? ['clipped'] : [])])] : []; };
/** Is (x, y) in among the building's lawns and terraces? Nothing wild grows there. */
export function kept(hole, x, y, r = 0) {
  const m = hole.landmark;
  if (!m) return false;
  const [dx, dy] = [x - m.x, y - m.y];
  const a = Math.abs(dx * Math.cos(m.facing) - dy * Math.sin(m.facing));
  const f = dx * Math.sin(m.facing) + dy * Math.cos(m.facing);
  return a < m.r + 13 + r && f > -14 - r && f < 46 + r;
}

// ── the sheet ──
const PAVE = {
  // [the color of it, how far it varies, the joints, the edge]
  blue: [[126, 134, 142], 22, '#5c6062', '#a7a69f'],
  cream: [[206, 190, 160], 20, '#94856a', '#b5916a'],
  flag: [[158, 150, 136], 30, '#6b6a50', '#8a8374'],
  brick: [[150, 92, 74], 26, '#8d7f72', '#8a5344'],
  concrete: [[178, 176, 168], 6, '#85847c', '#9b9a92'],
  gravel: [[202, 190, 164], 10, null, '#8f8471'],
};
/** The stuff itself, to fill a shape with. */
function paver(name, S) {
  const [c, far, joint] = PAVE[name];
  const size = 256;
  const p = document.createElement('canvas');
  p.width = p.height = size;
  const g = p.getContext('2d');
  const rnd = mulberry32(name.length * 19 + 3);
  const tone = (k) => `rgb(${c.map((v) => Math.round(v + k)).join()})`;
  g.fillStyle = joint || tone(0);
  g.fillRect(0, 0, size, size);
  const yards = size / S;
  if (name === 'gravel') {
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = tone((rnd() - 0.5) * 90);
      g.fillRect(rnd() * size, rnd() * size, 1 + rnd() * 1.6, 1 + rnd() * 1.6);
    }
  } else {
    const [w, h] = { blue: [0.9, 0.6], cream: [0.8, 0.8], flag: [1.05, 0.72], brick: [0.36, 0.18], concrete: [3.2, 3.2] }[name];
    const rows = Math.max(1, Math.round(yards / h));
    const cols = Math.max(1, Math.round(yards / w));
    const t = name === 'brick' ? 0.7 : name === 'flag' ? 2 : 1.1;
    for (let j = 0; j < rows; j++) {
      let x = 0;
      const step = name === 'concrete' || name === 'cream' ? 0 : (j % 2) * 0.5;
      for (let i = 0; i < cols + 1; i++) {
        const q = mulberry32(j * 91 + (i % cols) * 7);
        const d = (q() - 0.5) * 2 * far;
        const warm = name === 'flag' || name === 'cream' ? (q() - 0.5) * 14 : 0;
        const wide = size / cols;
        x = (i - step) * wide;
        g.fillStyle = `rgb(${c[0] + d + warm},${c[1] + d},${c[2] + d - warm})`;
        g.fillRect(x + t / 2, (j * size) / rows + t / 2, wide - t, size / rows - t);
      }
    }
    for (let i = 0; i < 1500; i++) {
      g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)';
      g.fillRect(rnd() * size, rnd() * size, 1 + rnd() * 4, 1 + rnd() * 3);
    }
  }
  return p;
}
function paint(m, P) {
  const size = LITE.on ? 1024 : 2048;
  const [w, d0, d1] = [P.side, -16, (DOOR[m.kind]?.[1] || 14) + P.deep];
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const [X, Z] = [size / (w * 2), size / (d1 - d0)];
  // (drawn in yards; what it's filled with is at one scale both ways)
  g.setTransform(X, 0, 0, Z, w * X, -d0 * Z);
  const S = Math.min(X, Z);
  const fills = {};
  const fill = (name) => {
    if (fills[name]) return fills[name];
    const q = g.createPattern(paver(name, S), 'repeat');
    q.setTransform(new DOMMatrix().scale(1 / S, 1 / S));
    return (fills[name] = q);
  };
  const rnd = mulberry32(23);
  const lines = P.paths.map(([pts, wide, name]) => {
    const t = new Path2D();
    t.moveTo(...pts[0]);
    for (let i = 1; i < pts.length - 1; i++) t.quadraticCurveTo(...pts[i], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
    t.lineTo(...pts.at(-1));
    return [t, wide, name];
  });
  const shapes = [];
  const rect = ([x0, z0, x1, z1], r = 0.3) => { const t = new Path2D(); t.roundRect(Math.min(x0, x1), Math.min(z0, z1), Math.abs(x1 - x0), Math.abs(z1 - z0), r); return t; };
  for (const q of P.yards) shapes.push([rect(q), q[4]]);
  for (const [x, z, r, name] of P.rounds) { const t = new Path2D(); t.arc(x, z, r, 0, 7); shapes.push([t, name]); }
  g.lineCap = 'butt';
  g.lineJoin = 'round';
  // where the grass meets it: a thin dark line, softly
  g.filter = `blur(${S * 0.14}px)`;
  g.strokeStyle = g.fillStyle = 'rgba(24,26,14,0.5)';
  for (const [t, wide] of lines) { g.lineWidth = wide + 0.62; g.stroke(t); }
  g.lineWidth = 0.66;
  for (const [t] of shapes) g.stroke(t);
  g.filter = 'none';
  for (const [t, wide, name] of lines) {
    g.lineWidth = wide + 0.3;
    g.strokeStyle = PAVE[name][3];
    g.stroke(t);
    g.lineWidth = wide - 0.06;
    g.strokeStyle = fill(name);
    g.stroke(t);
  }
  for (const [t, name] of shapes) {
    g.lineWidth = 0.5;
    g.strokeStyle = PAVE[name][3];
    g.stroke(t);
    g.fillStyle = fill(name);
    g.fill(t);
  }
  // (the joints of a cart path, and where the wheels have been)
  for (const [t, wide, name] of lines) {
    if (name === 'brick' || name === 'flag' || name === 'cream') continue;
    g.strokeStyle = 'rgba(60,54,44,0.1)';
    g.lineWidth = wide * 0.62;
    g.stroke(t);
  }
  // beds: dark mulch, cut clean along the lawn
  const bed = (t) => {
    g.lineWidth = 0.34;
    g.strokeStyle = 'rgba(30,24,14,0.7)';
    g.stroke(t);
    g.fillStyle = '#43311f';
    g.fill(t);
    g.save();
    g.clip(t);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = rnd() < 0.5 ? 'rgba(96,70,44,0.5)' : 'rgba(26,18,10,0.5)';
      g.fillRect((rnd() * 2 - 1) * w, d0 + rnd() * (d1 - d0), 0.2, 0.07);
    }
    g.restore();
  };
  for (const q of P.beds) bed(rect(q, 0.7));
  for (const [x0, z0, x1, z1] of P.hedges) for (const q of [[x0, z0 - 0.5, x1, z0 + 0.5], [x0, z1 - 0.5, x1, z1 + 0.5], [x0 - 0.5, z0, x0 + 0.5, z1], [x1 - 0.5, z0, x1 + 0.5, z1]]) bed(rect(q, 0.2));
  if (P.ring) { const t = new Path2D(); t.arc(P.ring[0], P.ring[1], P.ring[2], 0, 7); bed(t); g.lineWidth = 0.34; g.strokeStyle = '#a8a294'; g.stroke(t); }
  for (const [, x, z] of P.plants) { const t = new Path2D(); t.ellipse(x, z, 2, 1.9, 0, 0, 7); bed(t); }
  // the practice green
  if (P.green) {
    const [x, z, a, b] = P.green;
    const blob = (k) => { const t = new Path2D(); for (let i = 0; i <= 40; i++) { const q = (i / 40) * 6.2832; const r = k + 0.1 * Math.sin(q * 2 + 1) + 0.06 * Math.sin(q * 3); t.lineTo(x + Math.cos(q) * a * r, z + Math.sin(q) * b * r); } t.closePath(); return t; };
    g.filter = `blur(${S * 0.1}px)`;
    g.fillStyle = 'rgba(96,158,66,0.85)';
    g.fill(blob(1.14));
    g.filter = 'none';
    const t = blob(1);
    g.fillStyle = '#84c25c';
    g.fill(t);
    g.save();
    g.clip(t);
    g.fillStyle = 'rgba(255,255,255,0.07)';
    for (let i = -12; i < 12; i += 2) g.fillRect(x + i, z - b * 1.3, 1, b * 2.6);
    g.restore();
    g.fillStyle = '#20301a';
    for (const [u, v] of P.cups = [[-4.2, 1], [-1.3, -2.1], [1.6, 1.9], [4.4, -0.7]]) { g.beginPath(); g.arc(x + u, z + v, 0.09, 0, 7); g.fill(); }
  }
  if (P.basin) { g.fillStyle = '#b9ab8c'; g.beginPath(); g.arc(P.basin[0], P.basin[1], P.basin[2] + 0.5, 0, 7); g.fill(); }
  // (out at the edges it all melts away)
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'destination-out';
  for (const [a, b, x0, y0, x1, y1] of [[0, 0, 0, 0, size * 0.05, 0], [size * 0.95, 0, size, 0, size * 0.95, 0], [0, size * 0.93, 0, size, 0, size * 0.93], [0, -1, 0, 0, 0, size * 0.07]]) {
    const q = g.createLinearGradient(x0, y0, x1, y1);
    q.addColorStop(0, '#000');
    q.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = q;
    g.fillRect(a, Math.max(b, 0), b ? size : size * 0.05, b ? size * 0.07 : size);
  }
  return { c, w, d0, d1 };
}

const sheets = new Map();
/**
 * All of it but the plants, put up. kit: a Kit (buildings.js) to make the solid things with, standing where the building does; H(x, y): how
 * high the ground is; base: how high the building's own ground is; taken(x, y): is that the course's (sand, green, fairway)? None of this goes
 * there. Gives the sheet's mesh, and where the lamps are (for their light).
 */
export function grounds(m, H, kit, base, key, taken = () => false) {
  const P = plan(m);
  if (!sheets.has(key)) {
    if (sheets.size > 1) for (const [k, q] of sheets) { q.map.dispose(); q.mat.dispose(); sheets.delete(k); }
    const q = paint(m, P);
    const map = new THREE.CanvasTexture(q.c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    const mat = new THREE.MeshLambertMaterial({ map, transparent: true, depthWrite: false, vertexColors: true });
    mat.onBeforeCompile = (sh) => {
      // (drawn a hair nearer than it is, so the lawn doesn't come up through it a long way off)
      sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nmvPosition.xyz *= 1.0 - (0.06 + 0.0045 * length(mvPosition.xyz)) / max(1.0, length(mvPosition.xyz));\ngl_Position = projectionMatrix * mvPosition;');
    };
    sheets.set(key, { map, mat, w: q.w, d0: q.d0, d1: q.d1, cups: P.cups });
  }
  const { mat, w, d0, d1 } = sheets.get(key);
  const nx = Math.round(w * 1.5);
  const nz = Math.round((d1 - d0) * 0.75);
  const geo = new THREE.PlaneGeometry(w * 2, d1 - d0, nx, nz).rotateX(-Math.PI / 2).translate(0, 0, (d0 + d1) / 2);
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  const V = new THREE.Vector3();
  const K = new Float32Array(p.count * 4).fill(1);
  geo.setAttribute('color', new THREE.BufferAttribute(K, 4));
  for (let i = 0; i < p.count; i++) {
    const [x, y] = placeOf(m, p.getX(i), p.getZ(i));
    const h = H(x, y);
    if (taken(x, y)) K[i * 4 + 3] = 0;
    p.setXYZ(i, x, h + 0.045, y);
    V.set(H(x - 1, y) - H(x + 1, y), 2, H(x, y - 1) - H(x, y + 1)).normalize();
    n.setXYZ(i, V.x, V.y, V.z);
  }
  const sheet = new THREE.Mesh(geo, mat);
  sheet.renderOrder = 0;
  const up = (x, z) => H(...placeOf(m, x, z)) - base;
  const iron = '#2c312f';
  // lamps
  for (const [x, z] of P.lamps) {
    const y = up(x, z);
    kit.turned('plain', [[0.2, y - 0.1], [0.2, y + 0.18], [0.1, y + 0.3], [0.065, y + 0.5], [0.05, y + 3]], x, z, iron, 8);
    kit.turned('plain', [[0.05, y + 3], [0.16, y + 3.08], [0.17, y + 3.12]], x, z, iron, 6);
    kit.turned('lamp', [[0.13, y + 3.12], [0.19, y + 3.55]], x, z, '#ffffff', 6);
    kit.turned('plain', [[0.26, y + 3.55], [0.12, y + 3.74], [0.03, y + 3.82], [0.001, y + 3.94]], x, z, iron, 6);
  }
  const canvas = { club: '#2f5a44', villa: '#f4ecd8', lodge: '#7a3b2c', manor: '#3c4a5e' }[m.kind];
  P.tables.forEach(([x, z]) => kit.umbrella(x, z, up(x, z), canvas));
  for (const [x, z, turn] of P.benches) kit.at(x, up(x, z), z, turn, () => {
    for (let i = 0; i < 4; i++) { kit.box('boards', 1.9, 0.05, 0.1, 0, 0.46, -0.16 + i * 0.13, '#b88d5e'); if (i < 3) kit.box('boards', 1.9, 0.1, 0.04, 0, 0.62 + i * 0.16, -0.26 - i * 0.02, '#b88d5e'); }
    for (const s of [-1, 1]) { kit.box('plain', 0.07, 0.46, 0.5, s * 0.8, 0, 0, iron); kit.box('plain', 0.07, 1.05, 0.06, s * 0.8, 0, -0.3, iron); kit.box('plain', 0.07, 0.05, 0.5, s * 0.8, 0.72, 0, iron); }
  });
  for (const [x, z, turn] of P.carts) kit.at(x, up(x, z), z, turn, () => {
    const body = '#f1efe8';
    kit.box('plain', 1.2, 0.34, 2.35, 0, 0.28, 0, body);
    kit.box('plain', 1.16, 0.34, 0.6, 0, 0.56, 0.86, body);
    kit.box('plain', 1.12, 0.14, 0.56, 0, 0.62, -0.2, '#b9a988');
    kit.box('plain', 1.12, 0.46, 0.12, 0, 0.74, -0.5, '#b9a988');
    for (const a of [-1, 1]) for (const b of [0.56, -0.62]) kit.beam('plain', [a * 0.54, 0.7, b], [a * 0.5, 1.98, b * 0.86], 0.05, iron);
    kit.box('plain', 1.3, 0.09, 1.7, 0, 1.96, -0.06, body);
    for (const a of [-1, 1]) for (const b of [0.78, -0.78]) kit.at(a * 0.6, 0.24, b, 0, () => { for (let i = 0; i < 8; i++) { const [p, q] = [i * 0.7854, (i + 1) * 0.7854]; const R = (t, k) => [k, Math.sin(t) * 0.25, Math.cos(t) * 0.25]; kit.face('plain', [R(p, 0.08), R(p, -0.08), R(q, -0.08), R(q, 0.08)], '#22221f'); kit.face('plain', a > 0 ? [[0.08, 0, 0], R(q, 0.08), R(p, 0.08)] : [[-0.08, 0, 0], R(p, -0.08), R(q, -0.08)], '#4c4b46'); } });
    // (two bags on the back)
    for (const a of [-0.28, 0.28]) { kit.turned('plain', [[0.15, 0.62], [0.16, 1.4], [0.13, 1.42]], a, -1.02, a > 0 ? '#3d5a72' : '#7c3a34', 8); for (let i = 0; i < 4; i++) kit.beam('plain', [a + (i - 1.5) * 0.05, 1.4, -1.02], [a + (i - 1.5) * 0.09, 1.78, -1.04], 0.035, i % 2 ? '#c9ccce' : '#2a2a2a'); }
  });
  if (P.flag) {
    const [x, z] = P.flag;
    const y = up(x, z);
    kit.turned('plain', [[0.34, y], [0.34, y + 0.2], [0.09, y + 0.24], [0.045, y + 11], [0.11, y + 11.1], [0.001, y + 11.28]], x, z, '#eceae4', 8);
    for (let i = 0; i < 6; i++) { const f = (k) => [x + 0.06 + k * 0.42, 0.07 * Math.sin(k * 1.4) * Math.min(1, k)]; const [[a, b], [c, d]] = [f(i), f(i + 1)]; for (const s of [1, -1]) kit.face('plain', s > 0 ? [[a, y + 9.3 - i * 0.03, z + b], [c, y + 9.27 - i * 0.03, z + d], [c, y + 10.86 - i * 0.03, z + d], [a, y + 10.9 - i * 0.03, z + b]] : [[c, y + 9.27 - i * 0.03, z + d], [a, y + 9.3 - i * 0.03, z + b], [a, y + 10.9 - i * 0.03, z + b], [c, y + 10.86 - i * 0.03, z + d]], canvas === '#f4ecd8' ? '#8a3a34' : canvas); }
  }
  if (P.green) for (const [u, v] of sheets.get(key).cups) {
    const [x, z] = [P.green[0] + u, P.green[1] + v];
    const y = up(x, z);
    kit.turned('plain', [[0.02, y], [0.018, y + 0.95]], x, z, '#f4f2ea', 5);
    for (const s of [1, -1]) kit.face('plain', s > 0 ? [[x, y + 0.68, z], [x + 0.34, y + 0.8, z], [x, y + 0.94, z]] : [[x + 0.34, y + 0.8, z], [x, y + 0.68, z], [x, y + 0.94, z]], '#c8402f');
  }
  if (P.basin) {
    const [x, z, r] = P.basin;
    const y = up(x, z);
    kit.turned('ashlar', [[r + 0.35, y - 0.2], [r + 0.35, y + 0.55], [r + 0.42, y + 0.6], [r + 0.42, y + 0.75], [r, y + 0.75], [r - 0.02, y + 0.2]], x, z, '#efe3c8', 32);
    kit.turned('plain', [[r, y + 0.52], [0.001, y + 0.53]], x, z, '#6f97a8', 32);
    kit.turned('ashlar', [[0.7, y + 0.3], [0.5, y + 0.7], [0.24, y + 1], [0.2, y + 1.7], [1.35, y + 2.1], [1.4, y + 2.22], [0.2, y + 2.2], [0.16, y + 2.7], [0.6, y + 2.95], [0.001, y + 3]], x, z, '#efe3c8', 18);
  }
  if (P.fence) for (let i = 0; i < P.fence.length - 1; i++) {
    const [[a, b], [c, d]] = [P.fence[i], P.fence[i + 1]];
    const k = Math.round(Math.hypot(c - a, d - b) / 2.8);
    for (let j = 0; j <= k; j++) {
      const at = (t) => [a + ((c - a) * t) / k, b + ((d - b) * t) / k];
      const [x, z] = at(j);
      kit.box('boards', 0.16, 1.75, 0.16, x, up(x, z) - 0.3, z, '#b3a894');
      if (j < k) { const [X, Z] = at(j + 1); for (const h of [0.45, 0.85, 1.25]) kit.beam('boards', [x, up(x, z) + h, z], [X, up(X, Z) + h, Z], 0.12, '#b3a894', 0.06); }
    }
  }
  return { sheet, lamps: P.lamps.map(([x, z]) => { const [X, Y] = placeOf(m, x, z); return [X, H(X, Y), Y]; }) };
}
