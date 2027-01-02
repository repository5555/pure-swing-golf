// The rest of the trophies: one of its own for nearly every tournament, and the great ones the majors give. See cups.js, which lights them and takes
// their pictures. What each part's made of: m the metal, a the other metal, g glowing glass, s stone, w wood, e enamel in its own colour, k black marble,
// i pearl, c copper, v velvet, r red stones, b blue stones, j green marble, d dark bronze.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { turned, cut, tube, at, STEM } from './cupbits.js';

const TAU = Math.PI * 2;
const ring = (r, t, y, seg = 72) => at(new THREE.TorusGeometry(r, t, 10, seg), 0, y, 0, Math.PI / 2);
const ball = (r, x, y, z, seg = 24) => at(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7)), x, y, z);
const around = (n, fn) => Array.from({ length: n }, (_, i) => fn((i / n) * TAU, i)).flat();
/** Lots of small things as one. */
const many = (list) => mergeGeometries(list.map((g) => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); return q; }));
/** A cut stone: a brilliant, seen from any side. */
const gem = (r, x, y, z, rx = 0, ry = 0) => at(new THREE.OctahedronGeometry(r, 1), x, y, z, rx, ry);
/** One feather, or a leaf: from its root up, leaning to one side at the tip. */
const leaf = (L, w, lean = 0.05, d = 0.012) => cut((s) => { s.moveTo(0, 0); s.bezierCurveTo(-w, L * 0.3, -w * 0.9, L * 0.8, lean, L); s.bezierCurveTo(w * 1.1, L * 0.75, w, L * 0.3, 0, 0); }, d, 0.006);
/** A wing: three rows of feathers, spread from the shoulder. s: which side. */
const wing = (s, L, x, y, z, { lift = 0.9, n = 11, back = 0 } = {}) =>
  at(many(around(1, () => [0, 1, 2].flatMap((row) => Array.from({ length: n - row * 2 }, (_, i) => {
    const t = i / (n - 1 - row * 2);
    const len = L * (0.34 + 0.66 * t) * (1 - row * 0.3);
    return at(leaf(len, 0.03 + 0.012 * row, 0.02), s * (0.03 + 0.2 * L * t), 0.16 * L * t, 0.012 * row, 0, 0, -s * (2.5 - lift * (0.5 + 1.25 * t)));
  })))), x, y, z, 0, -s * back);
/** A body, or anything else drawn out along a line and fatter in the middle: pts with a thickness each. */
function limb(pts, seg = 48, sides = 20, flat = 1) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  const thick = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[3], 0, 0)));
  const g = new THREE.TubeGeometry(curve, seg, 1, sides);
  const P = g.attributes.position;
  const c = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    curve.getPointAt(i / seg, c);
    const r = Math.max(0.0015, thick.getPoint(curve.getUtoTmapping(i / seg)).x);
    for (let k = 0; k <= sides; k++) {
      const j = i * (sides + 1) + k;
      P.setXYZ(j, c.x + (P.getX(j) - c.x) * r, c.y + (P.getY(j) - c.y) * r, c.z + (P.getZ(j) - c.z) * r * flat);
    }
  }
  g.computeVertexNormals();
  return g;
}
/** Steps of a base, round: [[what, radius, height]…], with a bright line on each edge. */
const steps = (list) => {
  let y = 0;
  const out = [];
  for (const [k, r, h] of list) {
    out.push([k, turned([[r - 0.006, y], [r, y + 0.008], [r, y + h - 0.008], [r - 0.008, y + h, 1], [0.001, y + h]], 96)], ['m', ring(r + 0.001, 0.007, y + h - 0.006, 96)]);
    y += h;
  }
  return out;
};
const laurel = (r, y, n = 22, L = 0.1) => many(around(n, (a) => [at(leaf(L, 0.022, 0.01, 0.006), Math.cos(a) * r, y, Math.sin(a) * r, 0.5, -a + Math.PI / 2, 0.9), at(leaf(L, 0.022, 0.01, 0.006), Math.cos(a) * r, y, Math.sin(a) * r, -0.5, -a + Math.PI / 2, 2.2)]));

/** The four majors', and the season's: half as tall again as the rest, and made of everything. */
export const GRAND = {
  // The Evergreen: a tall fir in gold and green, in a ring of flowers, over green marble
  tree: () => {
    const boughs = { m: [], a: [] };
    for (let i = 0; i < 13; i++) {
      const t = i / 12;
      const y = 0.62 + t * 0.94;
      const r = 0.44 * (1 - t) ** 0.85 + 0.035;
      const n = Math.round(9 + (1 - t) * 11);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * TAU + i * 0.37;
        const g = new THREE.ConeGeometry(0.034 + 0.022 * (1 - t), r * 1.05, 5);
        g.scale(1, 1, 0.45);
        boughs[i % 3 === 1 ? 'a' : 'm'].push(at(at(g, 0, r / 2, 0), 0, y, 0, 0, 0, 0).applyMatrix4(new THREE.Matrix4().makeTranslation(0, -y, 0)).applyMatrix4(new THREE.Matrix4().makeRotationZ(-1.95 - 0.1 * (1 - t))).applyMatrix4(new THREE.Matrix4().makeRotationY(a)).applyMatrix4(new THREE.Matrix4().makeTranslation(0, y + 0.1, 0)));
      }
    }
    return [
      ...steps([['j', 0.43, 0.1], ['j', 0.35, 0.09]]),
      ['m', turned([[0.2, 0.19], [0.21, 0.21, 1], [0.13, 0.25], [0.06, 0.32], [0.05, 0.4], [0.085, 0.44], [0.05, 0.48], [0.04, 0.62], [0.03, 1.5], [0.001, 1.66]])],
      ['a', at(laurel(0.25, 0, 26, 0.1), 0, 0.19, 0)],
      ['m', many(boughs.m)], ['j', many(boughs.a)],
      // (azaleas round its foot)
      ['i', many(around(14, (a) => around(5, (b) => [at(new THREE.SphereGeometry(0.019, 8, 6).scale(1, 0.4, 1.3), Math.cos(a) * 0.3 + Math.cos(b) * 0.022, 0.215, Math.sin(a) * 0.3 + Math.sin(b) * 0.022, 0.4, -b)])))], ['r', many(around(14, (a) => [gem(0.011, Math.cos(a) * 0.3, 0.226, Math.sin(a) * 0.3)]))],
      ['m', turned([[0.02, 1.58], [0.014, 1.66], [0.001, 1.76]], 12)],
    ];
  },
  // The Sundial: a great sun standing on the mesas, and you can tell the time by it
  sun: () => {
    const Y = 1.06;
    const ray = (a, L, w, r0, d = 0.02) => at(cut((s) => { s.moveTo(-w, 0); s.quadraticCurveTo(-w * 0.5, L * 0.5, 0, L); s.quadraticCurveTo(w * 0.5, L * 0.5, w, 0); }, d, 0.006), Math.cos(a) * r0, Y + Math.sin(a) * r0, 0, 0, 0, a - Math.PI / 2);
    const wavy = (a, L, r0) => at(cut((s) => { s.moveTo(-0.022, 0); s.bezierCurveTo(-0.05, L * 0.3, 0.03, L * 0.55, 0, L); s.bezierCurveTo(0.055, L * 0.6, -0.012, L * 0.3, 0.022, 0); }, 0.016, 0.005), Math.cos(a) * r0, Y + Math.sin(a) * r0, 0, 0, 0, a - Math.PI / 2);
    return [
      ['c', turned([[0.43, 0], [0.43, 0.07, 1], [0.37, 0.085], [0.35, 0.15, 1], [0.27, 0.165], [0.24, 0.27, 1], [0.15, 0.285], [0.12, 0.42, 1], [0.001, 0.42]], 9)],
      ['m', turned([[0.13, 0.42], [0.14, 0.44, 1], [0.05, 0.47], [0.035, 0.56], [0.06, 0.6], [0.03, 0.64], [0.001, 0.66]])],
      ['m', many(around(12, (a) => [ray(a, 0.36, 0.045, 0.3)]))], ['a', many(around(12, (a) => [wavy(a + TAU / 24, 0.27, 0.3)]))], ['m', many(around(24, (a) => [ray(a + TAU / 48, 0.13, 0.018, 0.3)]))],
      ['m', at(turned([[0, 0.07], [0.12, 0.066], [0.25, 0.045], [0.31, 0.02], [0.325, 0, 1], [0.31, -0.02], [0.2, -0.05], [0, -0.06]], 96), 0, Y, 0, Math.PI / 2)],
      ['k', at(turned([[0.2, 0.06], [0.205, 0.066], [0.275, 0.052], [0.28, 0.04], [0.2, 0.05]], 96), 0, Y, 0.002, Math.PI / 2)], ['a', at(new THREE.TorusGeometry(0.2, 0.008, 10, 90), 0, Y, 0.064)], ['a', at(new THREE.TorusGeometry(0.283, 0.008, 10, 90), 0, Y, 0.046)],
      // (the hours, a stone at each quarter, and the hand that throws the shadow)
      ['a', many(around(12, (a, i) => [at(new THREE.BoxGeometry(i % 3 ? 0.007 : 0.013, 0.045, 0.01), Math.cos(a) * 0.241, Y + Math.sin(a) * 0.241, 0.064, 0, 0, a - Math.PI / 2)]))],
      ['g', ball(0.075, 0, Y, 0.05)], ['a', at(new THREE.TorusGeometry(0.08, 0.01, 10, 50), 0, Y, 0.07)],
      ['m', at(cut((s) => { s.moveTo(0, -0.02); s.lineTo(0.19, 0); s.lineTo(0, 0.14); }, 0.012, 0.004), 0, Y + 0.02, 0.15, 0, -Math.PI / 2, 0)],
      ...around(8, (a) => [['r', gem(0.02, Math.cos(a) * 0.4, 0.045, Math.sin(a) * 0.4)]]),
    ];
  },
  // The Gannet Shield: older than your grandfather, a bird coming up off the sea over it, and the winners' own small shields all round
  shield: () => {
    const sh = (k) => (s) => { s.moveTo(0, 0.5 * k); s.bezierCurveTo(0.14 * k, 0.43 * k, 0.28 * k, 0.43 * k, 0.4 * k, 0.47 * k); s.bezierCurveTo(0.45 * k, 0, 0.32 * k, -0.34 * k, 0, -0.55 * k); s.bezierCurveTo(-0.32 * k, -0.34 * k, -0.45 * k, 0, -0.4 * k, 0.47 * k); s.bezierCurveTo(-0.28 * k, 0.43 * k, -0.14 * k, 0.43 * k, 0, 0.5 * k); };
    const Y = 0.82;
    const small = [[-0.36, 0.3], [-0.37, 0.14], [-0.345, -0.02], [-0.29, -0.17], [-0.21, -0.31], [-0.11, -0.42], [0, -0.5]].flatMap(([x, y]) => (x ? [[x, y], [-x, y]] : [[x, y]]));
    const wave = (z, x0, k) => at(cut((s) => { s.moveTo(-0.3, -0.12); for (let i = 0; i < 4; i++) { const x = -0.3 + i * 0.15 + x0; s.bezierCurveTo(x + 0.05, 0.02, x + 0.1, 0.06, x + 0.14, 0.035 + k); s.bezierCurveTo(x + 0.11, 0.02, x + 0.12, -0.02, x + 0.15, -0.02); } s.lineTo(0.3, -0.12); }, 0.014, 0.006), 0, Y - 0.1, z);
    return [
      ...steps([['k', 0.4, 0.09], ['w', 0.32, 0.08]]), ['a', turned([[0.16, 0.17], [0.16, 0.19, 1], [0.07, 0.22], [0.05, 0.32], [0.001, 0.34]])],
      ['w', at(cut(sh(1.12), 0.06), 0, Y, -0.01)], ['m', at(cut(sh(0.8), 0.03, 0.018), 0, Y + 0.01, 0.045)], ['a', at(cut(sh(0.72), 0.02, 0.012), 0, Y + 0.01, 0.065)], ['e', at(cut(sh(0.66), 0.012, 0.01), 0, Y + 0.01, 0.083)],
      ['m', many(small.map(([x, y]) => at(cut(sh(0.13), 0.012, 0.008), x, Y + y, 0.035)))], ['a', many(small.map(([x, y]) => ball(0.006, x, Y + y + 0.075, 0.035, 8)))],
      ['m', wave(0.1, 0, 0)], ['a', wave(0.118, -0.05, -0.02)],
      // (the gannet, out over the top of it)
      ['i', limb([[0, Y - 0.04, 0.12, 0.012], [0, Y + 0.08, 0.15, 0.05], [0, Y + 0.22, 0.16, 0.072], [0, Y + 0.36, 0.15, 0.05], [0, Y + 0.46, 0.14, 0.036], [0.01, Y + 0.53, 0.15, 0.042], [0.03, Y + 0.57, 0.17, 0.03], [0.06, Y + 0.585, 0.19, 0.01]])],
      ['k', limb([[0.045, Y + 0.578, 0.182, 0.016], [0.1, Y + 0.597, 0.215, 0.009], [0.15, Y + 0.6, 0.24, 0.002]], 16, 10)], ['a', ball(0.043, 0.008, Y + 0.535, 0.151)],
      ['i', wing(1, 0.78, 0.05, Y + 0.3, 0.13, { lift: 1.02, n: 13 })], ['i', wing(-1, 0.78, -0.05, Y + 0.3, 0.13, { lift: 1.02, n: 13 })],
      ['m', at(laurel(0.36, 0, 26, 0.1), 0, 0.1, 0)],
    ];
  },
  // The Northern Crown: a proper one, with the northern lights going up inside it
  crown: () => {
    const Y = 0.72;
    return [
      ...steps([['k', 0.43, 0.09], ['k', 0.34, 0.08]]),
      ['m', turned([[0.17, 0.17], [0.18, 0.19, 1], [0.1, 0.22], [0.055, 0.3], [0.05, 0.38], [0.09, 0.42], [0.05, 0.46], [0.1, 0.52], [0.26, 0.56], [0.27, 0.58, 1], [0.001, 0.58]])],
      ...around(6, (a) => [['a', at(tube([[0.1, 0, 0], [0.19, 0.06, 0], [0.16, 0.18, 0], [0.22, 0.34, 0]], 0.012), 0, 0.2, 0, 0, a)]]),
      // (a cushion, with its tassels)
      ['v', turned([[0.001, 0.58], [0.24, 0.585], [0.34, 0.62], [0.34, 0.65], [0.24, 0.69], [0.001, 0.7]])], ['a', ring(0.345, 0.01, 0.635)], ...around(4, (a) => [['a', at(turned([[0.001, 0.02], [0.016, 0.01], [0.012, -0.01], [0.022, -0.08, 1], [0.001, -0.08]], 16), Math.cos(a + 0.785) * 0.36, 0.63, Math.sin(a + 0.785) * 0.36)]]),
      ['i', turned([[0.27, Y - 0.03], [0.305, Y - 0.02], [0.315, Y + 0.02], [0.3, Y + 0.055], [0.27, Y + 0.06]], 90)], ['k', many(around(18, (a, i) => [at(new THREE.SphereGeometry(0.009, 8, 6).scale(1, 1.8, 0.6), Math.cos(a) * 0.313, Y + (i % 2 ? 0.03 : 0.005), Math.sin(a) * 0.313, 0, -a + Math.PI / 2)]))],
      ['m', turned([[0.285, Y + 0.05], [0.292, Y + 0.06], [0.3, Y + 0.17], [0.31, Y + 0.185, 1], [0.295, Y + 0.185, 1], [0.275, Y + 0.06]], 90)], ['a', ring(0.298, 0.009, Y + 0.072, 90)], ['a', ring(0.307, 0.009, Y + 0.178, 90)],
      ...around(16, (a, i) => [[i % 2 ? 'b' : 'r', at(gem(i % 2 ? 0.03 : 0.024, 0, 0, 0), Math.cos(a) * 0.303, Y + 0.124, Math.sin(a) * 0.303)]]), ['a', many(around(32, (a) => [ball(0.008, Math.cos(a + 0.098) * 0.304, Y + 0.124, Math.sin(a + 0.098) * 0.304, 8)]))],
      ...around(8, (a, i) => {
        const L = i % 2 ? 0.2 : 0.3;
        const g = at(cut((q) => { q.moveTo(-0.1, 0); q.bezierCurveTo(-0.05, 0.03, -0.035, L * 0.45, -0.07, L * 0.62); q.bezierCurveTo(-0.03, L * 0.6, -0.015, L * 0.8, 0, L); q.bezierCurveTo(0.015, L * 0.8, 0.03, L * 0.6, 0.07, L * 0.62); q.bezierCurveTo(0.035, L * 0.45, 0.05, 0.03, 0.1, 0); }, 0.012, 0.006), 0, 0, 0, 0.1);
        return [['m', at(at(g, 0, 0, 0.3), 0, Y + 0.18, 0, 0, a)], ['i', at(ball(0.02, 0, 0, 0), Math.sin(a) * (0.3 + L * 0.1), Y + 0.19 + L, Math.cos(a) * (0.3 + L * 0.1))], ['b', at(gem(0.016, 0, L * 0.4, 0.325), 0, Y + 0.18, 0, 0, a)]];
      }),
      ['v', turned([[0.27, Y + 0.14], [0.26, Y + 0.3], [0.17, Y + 0.4], [0.001, Y + 0.43]])],
      ...[0, 1].map((i) => ['m', at(tube([[-0.3, Y + 0.17, 0], [-0.31, Y + 0.38, 0], [-0.19, Y + 0.55, 0], [0, Y + 0.5, 0], [0.19, Y + 0.55, 0], [0.31, Y + 0.38, 0], [0.3, Y + 0.17, 0]], 0.017, 90), 0, 0, 0, 0, (i * Math.PI) / 2 + 0.39)]), ...[0, 1].map((i) => ['i', at(many(Array.from({ length: 15 }, (_, k) => { const t = (k / 14) * 2 - 1; return ball(0.011, t * 0.295, Y + 0.28 + 0.275 * (1 - Math.abs(t) ** 2.4) - 0.03 * Math.exp(-t * t * 20), 0, 8); })), 0, 0, 0, 0, (i * Math.PI) / 2 + 0.39)]),
      ['m', ball(0.06, 0, Y + 0.58, 0)], ['a', ring(0.061, 0.006, Y + 0.58, 40)], ['g', gem(0.06, 0, Y + 0.71, 0)],
    ];
  },
  // The Meridian Championship: the world, held up
  globe: () => {
    const Y = 1.12;
    const R = 0.34;
    const arm = (a) => at(limb([[0.16, 0.24, 0, 0.032], [0.24, 0.4, 0, 0.026], [0.14, 0.56, 0, 0.022], [0.16, 0.7, 0, 0.022], [0.26, 0.84, 0, 0.02], [0.3, 0.93, 0, 0.008]], 50, 14), 0, 0, 0, 0, a);
    const land = [[0.5, 0.5, 0.17], [0.75, 0.2, 0.12], [0.2, 0.35, 0.1], [0.55, -0.35, 0.13], [-0.35, 0.45, 0.15], [-0.6, 0.1, 0.16], [-0.3, -0.25, 0.1], [2.1, 0.5, 0.2], [2.5, 0.1, 0.14], [2.9, -0.4, 0.11], [3.5, 0.45, 0.15], [1.5, 0.1, 0.1]];
    return [
      ...steps([['k', 0.43, 0.08], ['e', 0.37, 0.05], ['k', 0.3, 0.08]]), ['m', turned([[0.2, 0.21], [0.21, 0.235, 1], [0.08, 0.27], [0.05, 0.36], [0.04, 0.6], [0.07, 0.68], [0.001, 0.74]])],
      ...around(4, (a) => [['m', arm(a + 0.4)]]), ['a', at(laurel(0.3, 0, 24, 0.11), 0, 0.15, 0)],
      ['e', ball(R, 0, Y, 0, 64)],
      ['m', many(land.map(([l, t, r]) => { const g = new THREE.SphereGeometry(R + 0.006, 18, 12, 0, TAU, 0, r * 2.2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)); const k = 1 + 0.3 * Math.sin(a * 3 + l * 9) * (1 - p.getY(i) / R) * 2; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } return at(g, 0, 0, 0, Math.PI / 2 - t, 0, 0).applyMatrix4(new THREE.Matrix4().makeRotationY(l)).applyMatrix4(new THREE.Matrix4().makeTranslation(0, Y, 0)); }))],
      ...[-0.6, 0, 0.6].map((l) => ['a', ring((R + 0.006) * Math.cos(l), 0.004, Y + (R + 0.006) * Math.sin(l), 90)]), ...[0, 1, 2, 3].map((i) => ['a', at(new THREE.TorusGeometry(R + 0.006, 0.004, 8, 90), 0, Y, 0, 0, (i * Math.PI) / 4)]),
      ['m', at(new THREE.TorusGeometry(R + 0.085, 0.02, 14, 110).scale(1, 1, 1.5), 0, Y, 0, 0, 0.35, 0.4)], ['i', at(many(around(36, (a) => [ball(0.008, Math.cos(a) * (R + 0.085), Math.sin(a) * (R + 0.085), 0.031, 8)])), 0, Y, 0, 0, 0.35, 0.4)],
      ['m', turned([[0.05, Y + R], [0.03, Y + R + 0.03], [0.012, Y + R + 0.06], [0.009, Y + R + 0.28], [0.001, Y + R + 0.3]], 20)], ['r', at(cut((s) => { s.moveTo(0, 0.07); s.bezierCurveTo(0.07, 0.1, 0.12, 0.03, 0.2, 0.05); s.lineTo(0.2, -0.04); s.bezierCurveTo(0.12, -0.06, 0.07, 0.01, 0, -0.02); }, 0.008, 0.003), 0.008, Y + R + 0.22, 0)],
    ];
  },
};

const foot = () => ['m', turned([...STEM, [0.045, 0.2], [0.07, 0.23], [0.04, 0.26], [0.001, 0.28]])];
/** A bird standing: { body colour, beak, tail… } */
const bird = (body, head, more) => [[body, limb([[-0.2, 0.4, 0, 0.012], [-0.12, 0.47, 0, 0.055], [0, 0.56, 0, 0.1], [0.07, 0.67, 0, 0.085], [0.085, 0.76, 0, 0.055], [0.09, 0.83, 0, 0.062], [0.1, 0.89, 0, 0.03], [0.1, 0.905, 0, 0.002]], 60, 24)], ...[1, -1].map((s) => [head, ball(0.011, 0.128, 0.845, 0.045 * s, 12)]), ...more];

export const MORE_KINDS = {
  palm: () => [
    ['c', turned([[0.3, 0], [0.3, 0.03, 1], [0.24, 0.07], [0.12, 0.13], [0.001, 0.15]])], ['g', at(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 40).scale(1.4, 1, 0.8), 0.12, 0.1, 0.15)],
    ...[[0, 0, 0.9, 0.1], [-0.13, 0.02, 0.66, -0.2]].flatMap(([x, z, h, lean]) => [
      ['a', limb([[x, 0.1, z, 0.045], [x + lean * 0.3, h * 0.4, z, 0.03], [x + lean, h * 0.75, z, 0.024], [x + lean * 1.5, h, z, 0.022]], 50, 14)], ['a', many(Array.from({ length: 11 }, (_, i) => { const t = (i + 1) / 12; return ring(0.036 - t * 0.01, 0.006, 0, 20).applyMatrix4(new THREE.Matrix4().makeTranslation(x + lean * 1.5 * t ** 1.5, 0.1 + (h - 0.1) * t, z)); }))],
      ['m', many(around(10, (a, i) => [at(at(limb([[0, 0, 0, 0.008], [0.13, 0.08, 0, 0.034], [0.26, 0.04, 0, 0.03], [0.36, -0.1 - (i % 2) * 0.05, 0, 0.003]], 24, 8, 0.24), 0, 0, 0, Math.PI / 2 * 0, a), x + lean * 1.5, h, z)]))], ['r', many(around(5, (a) => [ball(0.02, x + lean * 1.5 + Math.cos(a) * 0.035, h - 0.035, z + Math.sin(a) * 0.035, 12)]))],
    ]),
  ],
  gull: () => [foot(), ['m', limb([[-0.17, 0.46, 0, 0.01], [-0.08, 0.5, 0, 0.045], [0.02, 0.54, 0, 0.06], [0.11, 0.6, 0, 0.038], [0.16, 0.63, 0, 0.032], [0.21, 0.63, 0, 0.005]])], ['a', limb([[0, 0.26, 0, 0.016], [-0.02, 0.38, 0, 0.012], [0, 0.5, 0, 0.02]], 20, 10)], ...[1, -1].map((s) => ['m', at(wing(s, 0.6, 0, 0, 0, { lift: 1.5, n: 9 }), 0.02, 0.56, 0.02 * s, 0, s * 0 + 0.5, 0)]), ['i', ball(0.045, 0, 0.3, 0)]],
  wave: () => [
    ['k', turned([[0.34, 0], [0.34, 0.05, 1], [0.3, 0.06], [0.001, 0.06]])],
    ...[0, 1, 2].map((i) => [['e', 'm', 'a'][i], at(cut((s) => { s.moveTo(-0.36, 0); s.bezierCurveTo(-0.2, 0.02, -0.18, 0.5, 0.1, 0.72); s.bezierCurveTo(0.24, 0.8, 0.38, 0.72, 0.38, 0.55); s.bezierCurveTo(0.38, 0.45, 0.28, 0.42, 0.24, 0.5); s.bezierCurveTo(0.23, 0.57, 0.31, 0.57, 0.3, 0.53); s.bezierCurveTo(0.34, 0.62, 0.2, 0.68, 0.13, 0.55); s.bezierCurveTo(0.05, 0.4, 0.1, 0.12, 0.34, 0); }, 0.05, 0.02).scale(1 - i * 0.14, 1 - i * 0.13, 1), -0.02 + i * 0.03, 0.06, -0.08 + i * 0.085)]),
    ['i', ball(0.055, 0.2, 0.86, 0)], ['a', many(Array.from({ length: 9 }, (_, i) => ball(0.012 + 0.006 * (i % 3), 0.28 + Math.sin(i * 2.1) * 0.1, 0.72 + Math.cos(i * 1.7) * 0.1, -0.06 + (i % 4) * 0.04, 10)))],
  ],
  mesa: () => [
    ['c', turned([[0.36, 0], [0.33, 0.08], [0.28, 0.12, 1], [0.26, 0.3, 1], [0.24, 0.31], [0.22, 0.36, 1], [0.21, 0.52, 1], [0.001, 0.53]], 13)], ...[0.12, 0.3, 0.37, 0.52].map((y, i) => ['m', ring([0.285, 0.265, 0.222, 0.213][i], 0.007, y, 60)]),
    ['a', limb([[0, 0.52, 0, 0.03], [0, 0.7, 0, 0.016], [-0.005, 0.82, 0, 0.014]], 20, 10)], ['a', many(around(14, (a) => [at(new THREE.SphereGeometry(0.055, 10, 7).scale(1.5, 0.34, 1.1), Math.cos(a) * (0.1 + 0.07 * (Math.round(a * 9) % 2)), 0.83 + 0.02 * Math.sin(a * 5), Math.sin(a) * 0.11)]))],
  ],
  lantern: () => [
    ['s', turned([[0.27, 0], [0.27, 0.05, 1], [0.2, 0.08], [0.16, 0.1, 1], [0.001, 0.1]], 6)], ['m', turned([[0.1, 0.1], [0.06, 0.14], [0.05, 0.32], [0.1, 0.38], [0.2, 0.41], [0.2, 0.43, 1], [0.001, 0.43]], 6)],
    ['g', at(new THREE.CylinderGeometry(0.11, 0.11, 0.2, 6), 0, 0.53, 0)], ...around(6, (a) => [['m', at(new THREE.CylinderGeometry(0.011, 0.011, 0.2, 8), Math.cos(a) * 0.13, 0.53, Math.sin(a) * 0.13)]]),
    ['e', turned([[0.3, 0.66], [0.31, 0.655, 1], [0.27, 0.64], [0.14, 0.63, 1], [0.14, 0.64], [0.16, 0.7], [0.08, 0.79], [0.05, 0.83, 1], [0.001, 0.83]], 6)], ['m', turned([[0.05, 0.83], [0.055, 0.85], [0.025, 0.88], [0.045, 0.92], [0.02, 0.97], [0.001, 1.02]])], ...around(6, (a) => [['a', ball(0.018, Math.cos(a) * 0.31, 0.655, Math.sin(a) * 0.31)], ['a', at(new THREE.ConeGeometry(0.014, 0.05, 10), Math.cos(a) * 0.31, 0.61, Math.sin(a) * 0.31)]]),
  ],
  shell: () => [foot(), ...Array.from({ length: 11 }, (_, i) => { const t = (i - 5) / 5; const L = 0.62 - 0.14 * t * t; return [i % 2 ? 'a' : 'm', at(limb([[0, 0, 0, 0.012], [0, L * 0.3, 0.05, 0.034], [0, L * 0.7, 0.05, 0.05], [0, L, -0.01, 0.03], [0, L + 0.02, -0.03, 0.004]], 30, 12, 0.7), 0, 0.3, 0, 0, 0, -t * 1.05)]; }), ['i', ball(0.07, 0, 0.36, 0.11)], ['a', at(cut((s) => { s.moveTo(-0.13, -0.04); s.lineTo(0.13, -0.04); s.lineTo(0.08, 0.05); s.lineTo(-0.08, 0.05); }, 0.05, 0.01), 0, 0.31, 0)]],
  ewer: () => [
    ['m', turned([[0.19, 0], [0.19, 0.02, 1], [0.13, 0.05], [0.05, 0.1], [0.045, 0.15], [0.1, 0.2], [0.2, 0.34], [0.22, 0.46], [0.17, 0.6], [0.09, 0.72], [0.075, 0.84], [0.1, 0.94], [0.13, 0.98, 1], [0.12, 0.985, 1], [0.085, 0.93], [0.06, 0.8], [0.001, 0.7]])], ['m', at(limb([[0.07, 0.9, 0, 0.05], [0.13, 0.96, 0, 0.035], [0.19, 1.02, 0, 0.012]], 16, 14), 0, 0, 0)], ['a', tube([[-0.09, 0.95, 0], [-0.22, 1, 0], [-0.3, 0.86, 0], [-0.25, 0.66, 0], [-0.19, 0.55, 0], [-0.23, 0.5, 0]], 0.018, 60)],
    ...[0.34, 0.55].map((y, i) => ['a', ring(i ? 0.19 : 0.203, 0.008, y)]), ['a', many(around(16, (a) => [at(leaf(0.19, 0.03, 0, 0.008), Math.cos(a) * 0.205, 0.35, Math.sin(a) * 0.205, 0, -a + Math.PI / 2)]))], ['a', ring(0.078, 0.01, 0.8)], ['a', ball(0.03, -0.1, 1.01, 0)],
  ],
  moon: () => [foot(), ['m', at(cut((s) => { s.absarc(0, 0, 0.33, 0.9, TAU - 0.9 + 0.55, false); s.absarc(0.13, 0.03, 0.25, -1.15, 1.25, true); }, 0.05, 0.02), 0, 0.62, 0)], ['d', at(limb([[-0.12, 0, 0, 0.006], [-0.05, 0.02, 0, 0.03], [0.03, 0.035, 0, 0.036], [0.1, 0.045, 0, 0.022], [0.14, 0.045, 0, 0.003]], 24, 12), 0.06, 0.6, 0.06)], ...[1, -1].map((s) => ['d', at(wing(s, 0.3, 0, 0, 0, { lift: 1.3, n: 8 }), 0.08, 0.62, 0.06, 0, 0.6)]), ['g', many([[0.2, 0.84], [0.27, 0.5], [0.3, 0.72]].map(([x, y]) => gem(0.024, x, y, 0)))]],
  horseshoe: () => [
    foot(), ['m', at(cut((s) => { const o = (r, k, n) => Array.from({ length: n + 1 }, (_, i) => { const a = -1.15 + (i / n) * (Math.PI + 2.3); return [Math.cos(a) * r * k, Math.sin(a) * r]; }); const A = o(0.32, 0.92, 40); const B = o(0.21, 0.88, 40).reverse(); s.moveTo(...A[0]); for (const p of [...A.slice(1), ...B]) s.lineTo(...p); }, 0.05, 0.014), 0, 0.6, 0)],
    ['d', many(Array.from({ length: 9 }, (_, i) => { const a = -0.8 + (i / 8) * (Math.PI + 1.6); return at(new THREE.BoxGeometry(0.022, 0.034, 0.02), Math.cos(a) * 0.243, 0.6 + Math.sin(a) * 0.265, 0.036, 0, 0, a - Math.PI / 2); }))],
    ...[[-0.14, 0.3], [0, 0.27], [0.14, 0.3], [-0.07, 0.36], [0.07, 0.36]].map(([x, y]) => ['r', at(many([0, 1, 2].flatMap((k) => around(5, (a) => [at(new THREE.SphereGeometry(0.026, 10, 7).scale(1, 0.5, 1.2), Math.cos(a + k) * (0.034 - k * 0.011), k * 0.011, Math.sin(a + k) * (0.034 - k * 0.011), 0.7, -a - k + Math.PI / 2)]))), x, y, 0.06, Math.PI / 2 - 0.3)]), ['a', many([-0.22, 0.22, -0.16, 0.16].map((x, i) => at(leaf(0.12, 0.03), x, 0.3, 0.05, 0, 0, (x > 0 ? -1 : 1) * (1.2 - i * 0.1))))],
  ],
  bolt: () => [foot(), ['m', at(cut((s) => [[0.04, 0.42], [-0.2, 0.0], [-0.02, 0.02], [-0.13, -0.4], [0.2, 0.1], [0.02, 0.08], [0.18, 0.42]].forEach((p, i) => (i ? s.lineTo(...p) : s.moveTo(...p))), 0.07, 0.02), 0, 0.7, 0)], ...[-1, 1].map((d) => ['a', at(cut((s) => { s.moveTo(-0.24, 0); s.bezierCurveTo(-0.34, 0.02, -0.34, 0.14, -0.22, 0.14); s.bezierCurveTo(-0.2, 0.25, -0.04, 0.27, 0, 0.17); s.bezierCurveTo(0.1, 0.25, 0.22, 0.2, 0.22, 0.12); s.bezierCurveTo(0.33, 0.12, 0.32, 0, 0.22, 0); }, 0.05, 0.02).scale(0.85, 0.85, 1), d * 0.1, 0.36 + (d > 0 ? 0.04 : 0), d * 0.08)])],
  pearl: () => [
    foot(), ['i', ball(0.2, 0, 0.66, 0, 60)], ...around(5, (a, i) => [[i % 2 ? 'm' : 'm', at(at(limb([[0.03, 0.26, 0, 0.022], [0.17, 0.36, 0, 0.05], [0.255, 0.56, 0, 0.062], [0.235, 0.78, 0, 0.034], [0.27, 0.92, 0, 0.004]], 50, 16, 0.42), 0, 0, 0), 0, 0, 0, 0, a)]]), ['a', ring(0.1, 0.014, 0.29)], ['a', many(around(20, (a) => [ball(0.011, Math.cos(a) * 0.1, 0.31, Math.sin(a) * 0.1, 10)]))],
  ],
  tower: () => [
    ['k', at(new THREE.BoxGeometry(0.5, 0.08, 0.5), 0, 0.04, 0)], ['m', at(new THREE.BoxGeometry(0.42, 0.03, 0.42), 0, 0.095, 0)], ...[[0, 0, 1.02, 0.1], [0.13, 0.05, 0.76, 0.075], [-0.13, 0.04, 0.84, 0.08], [0.04, 0.14, 0.58, 0.07], [-0.06, -0.13, 0.68, 0.075]].map(([x, z, h, r], i) => [i % 2 ? 'm' : 'g', at(new THREE.CylinderGeometry(r * 0.72, r, h, 6, 1).toNonIndexed(), x, 0.11 + h / 2, z, 0.0, i * 0.5)]), ['a', at(new THREE.ConeGeometry(0.073, 0.12, 6).toNonIndexed(), 0, 1.19, 0)],
    ...[0.3, 0.55].map((y, i) => ['a', at(new THREE.TorusGeometry(0.29 - i * 0.05, 0.012, 10, 80), 0, y, 0, Math.PI / 2 + 0.25, i * 0.2)]),
  ],
  hawk: () => [foot(), ['w', at(limb([[-0.26, 0.38, 0, 0.018], [0, 0.35, 0, 0.032], [0.24, 0.41, 0, 0.014]], 24, 12), 0, 0, 0)], ...bird('m', 'k', [['a', limb([[0.145, 0.85, 0, 0.022], [0.185, 0.835, 0, 0.014], [0.19, 0.8, 0, 0.002]], 14, 10)], ...[1, -1].map((s) => ['a', at(many([0, 1, 2, 3].map((i) => at(leaf(0.36 - i * 0.05, 0.035, -0.02), -0.02 * i, 0.02 * i, 0.007 * i, 0, 0, 2.5 - i * 0.12))), 0.05, 0.7, 0.088 * s, 0, s > 0 ? 0 : 0)]), ['a', many([-1, 0, 1].map((i) => at(leaf(0.28, 0.03), -0.13, 0.5, i * 0.03, 0, 0, 2.3 + i * 0.08)))], ['a', many([1, -1].flatMap((s) => [0, 1, 2].map((i) => ball(0.016, 0.02 + i * 0.022, 0.39, 0.045 * s + (i - 1) * 0.01, 10))))]])],
  wreath: () => [foot(), ...[1, -1].map((s) => ['m', at(many(Array.from({ length: 13 }, (_, i) => { const a = -1.35 + (i / 12) * 2.55; return [at(leaf(0.17, 0.035, 0.02 * s), s * Math.cos(a) * 0.3, 0.66 + Math.sin(a) * 0.32, 0.02, 0.25, 0, s * (a + 0.5)), at(leaf(0.15, 0.03, 0.02 * s), s * Math.cos(a) * 0.3, 0.66 + Math.sin(a) * 0.32, -0.01, -0.25, 0, s * (a - 0.7))]; }).flat()), 0, 0, 0)]), ['a', at(new THREE.TorusGeometry(0.3, 0.013, 10, 80), 0, 0.66, 0)], ['e', at(turned([[0, 0.03], [0.15, 0.025], [0.17, 0.01], [0.175, 0, 1], [0, -0.01]], 60), 0, 0.66, 0, Math.PI / 2)], ['a', at(cut((s) => { s.moveTo(-0.01, -0.1); s.lineTo(-0.01, 0.11); s.lineTo(0.1, 0.065); s.lineTo(0.01, 0.025); s.lineTo(0.01, -0.1); }, 0.012, 0.004), -0.02, 0.66, 0.04)], ['r', gem(0.03, 0, 0.35, 0.05)]],
  fan: () => [
    ['w', at(cut((s) => { s.moveTo(-0.26, 0); s.lineTo(0.26, 0); s.lineTo(0.2, 0.08); s.lineTo(-0.2, 0.08); }, 0.16, 0.01), 0, 0, 0)], ['a', at(new THREE.BoxGeometry(0.03, 0.18, 0.03), 0, 0.16, -0.03)],
    ...Array.from({ length: 15 }, (_, i) => { const a = -1.15 + (i / 14) * 2.3; const w = 0.16 * 0.56; return [i % 2 ? 'i' : 'e', at(at(cut((s) => { s.moveTo(-0.022, 0.24); s.lineTo(0.022, 0.24); s.lineTo(w / 2, 0.68); s.lineTo(-w / 2, 0.68); }, 0.005, 0.003), 0, 0, 0, 0, (i % 2 ? 1 : -1) * 0.3), 0, 0.22, 0, 0, 0, -a)]; }), ['m', many(Array.from({ length: 15 }, (_, i) => at(at(new THREE.BoxGeometry(0.016, 0.3, 0.01), 0, 0.12, 0), 0, 0.22, 0.012, 0, 0, 1.15 - (i / 14) * 2.3)))], ['m', at(new THREE.TorusGeometry(0.685, 0.01, 8, 70, 2.34), 0, 0.22, 0, 0, 0, Math.PI / 2 - 1.17)], ['a', ball(0.032, 0, 0.22, 0.02)],
    ['r', many([[0.1, 0.72], [-0.16, 0.66], [0.27, 0.6], [-0.05, 0.56]].flatMap(([x, y]) => around(5, (a) => [at(new THREE.SphereGeometry(0.02, 8, 6).scale(1, 1, 0.4), x + Math.cos(a) * 0.024, y + Math.sin(a) * 0.024, 0.045)])))],
  ],
  toucan: () => [foot(), ['w', at(limb([[-0.26, 0.37, 0, 0.018], [0, 0.35, 0, 0.032], [0.26, 0.4, 0, 0.014]], 24, 12), 0, 0, 0)], ...bird('m', 'k', [['a', limb([[0.13, 0.86, 0, 0.055], [0.24, 0.87, 0, 0.058], [0.36, 0.81, 0, 0.034], [0.41, 0.74, 0, 0.004]], 30, 16, 0.55)], ['a', limb([[0.34, 0.828, 0, 0.041], [0.385, 0.785, 0, 0.026], [0.413, 0.738, 0, 0.004]], 12, 14, 0.55)], ['a', at(new THREE.SphereGeometry(0.068, 20, 14).scale(0.72, 1.1, 1), 0.112, 0.72, 0)], ['a', many([-1, 0, 1].map((i) => at(leaf(0.3, 0.035), -0.13, 0.5, i * 0.03, 0, 0, 2.5 + i * 0.07)))], ...[1, -1].map((s) => ['e', at(many([0, 1, 2].map((i) => at(leaf(0.28 - i * 0.05, 0.04, -0.02), -0.02 * i, 0.02 * i, 0.007 * i, 0, 0, 2.5 - i * 0.12))), 0.04, 0.68, 0.09 * s)])])],
  midnight: () => [['k', turned([[0.38, 0], [0.38, 0.05, 1], [0.33, 0.07], [0.001, 0.07]])], ['m', turned([[0.3, 0.07], [0.27, 0.12], [0.17, 0.3], [0.1, 0.4, 1], [0.05, 0.37], [0.001, 0.36]], 11)], ['i', turned([[0.175, 0.3], [0.108, 0.405, 1], [0.05, 0.378], [0.001, 0.372]], 11)], ['g', at(new THREE.SphereGeometry(0.19, 40, 24), 0, 0.62, -0.02)], ['a', at(new THREE.TorusGeometry(0.34, 0.016, 12, 100), 0, 0.62, -0.02)], ...around(20, (a) => [['a', at(new THREE.ConeGeometry(0.014, 0.1, 4), Math.cos(a) * 0.265, 0.62 + Math.sin(a) * 0.265, -0.02, 0, 0, a - Math.PI / 2)]]), ['a', at(new THREE.CylinderGeometry(0.01, 0.01, 0.1, 8), 0, 0.33, -0.02)]],
  loving: () => [
    ['w', turned([[0.25, 0], [0.25, 0.04, 1], [0.21, 0.05], [0.001, 0.05]])], ['m', turned([[0.17, 0.05], [0.18, 0.07, 1], [0.08, 0.12], [0.045, 0.19], [0.07, 0.23], [0.045, 0.27], [0.12, 0.34], [0.2, 0.46], [0.22, 0.62], [0.21, 0.74], [0.225, 0.76, 1], [0.001, 0.76]])], ['e', turned([[0.216, 0.58], [0.228, 0.59], [0.226, 0.68], [0.214, 0.69]])], ...[0.58, 0.69].map((y) => ['a', ring(0.222, 0.008, y)]),
    ['m', turned([[0.225, 0.765], [0.2, 0.8], [0.1, 0.86], [0.04, 0.88], [0.03, 0.91], [0.001, 0.92]])], ['a', ball(0.038, 0, 0.945, 0)], ['a', turned([[0.022, 0.97], [0.012, 1.0], [0.001, 1.04]], 20)], ...[1, -1].map((s) => ['a', tube([[0.2 * s, 0.7, 0], [0.32 * s, 0.77, 0], [0.36 * s, 0.62, 0], [0.28 * s, 0.48, 0], [0.16 * s, 0.4, 0]], 0.017, 60)]),
    ['a', many(around(12, (a) => [at(leaf(0.16, 0.035, 0, 0.008), Math.cos(a) * 0.125, 0.35, Math.sin(a) * 0.125, 0, -a + Math.PI / 2, 0).applyMatrix4(new THREE.Matrix4())]))],
  ],
  tulip: () => [
    foot(), ...around(3, (a) => [['m', at(at(cut((s) => { s.moveTo(-0.05, 0); s.bezierCurveTo(-0.26, 0.14, -0.2, 0.42, 0, 0.56); s.bezierCurveTo(0.2, 0.42, 0.26, 0.14, 0.05, 0); }, 0.014, 0.01), 0, 0, 0.13, 0.05), 0, 0.3, 0, 0, a)], ['e', at(at(cut((s) => { s.moveTo(-0.05, 0); s.bezierCurveTo(-0.24, 0.14, -0.18, 0.4, 0, 0.53); s.bezierCurveTo(0.18, 0.4, 0.24, 0.14, 0.05, 0); }, 0.014, 0.01), 0, 0, 0.1, 0.02), 0, 0.3, 0, 0, a + TAU / 6)]]),
    ['m', at(new THREE.SphereGeometry(0.13, 30, 12, 0, TAU, Math.PI / 2, Math.PI / 2), 0, 0.33, 0)], ['a', at(leaf(0.44, 0.06, 0.1), 0.05, 0.1, 0, 0, 0.3, -0.7)], ['a', at(leaf(0.38, 0.055, -0.1), -0.05, 0.1, 0, 0, -0.3, 0.75)],
  ],
  block: () => [['s', at(new THREE.BoxGeometry(0.56, 0.14, 0.42), 0, 0.07, 0)], ['i', at(new THREE.BoxGeometry(0.42, 0.2, 0.32), -0.03, 0.245, 0, 0, 0.2)], ['m', at(new THREE.BoxGeometry(0.28, 0.24, 0.26), 0.02, 0.47, 0, 0, -0.15)], ['g', at(new THREE.OctahedronGeometry(0.17, 0).scale(1, 1.25, 1), 0.01, 0.79, 0, 0, 0.4)], ...[0.146, 0.352].map((y, i) => ['a', at(new THREE.BoxGeometry(i ? 0.43 : 0.57, 0.012, i ? 0.33 : 0.43), i ? -0.03 : 0, y, 0, 0, i ? 0.2 : 0)]), ['a', at(at(new THREE.CylinderGeometry(0.011, 0.013, 0.5, 12), 0, 0, 0, 0, 0, 0.9), 0.1, 0.26, 0.24)], ['d', at(at(new THREE.BoxGeometry(0.06, 0.15, 0.06), 0, 0, 0, 0, 0, 0.9), -0.09, 0.415, 0.24)]],
  swan: () => [
    ['k', turned([[0.34, 0], [0.34, 0.05, 1], [0.3, 0.06], [0.001, 0.06]])], ['g', turned([[0.29, 0.06], [0.3, 0.075], [0.28, 0.09], [0.001, 0.085]])], ['i', limb([[-0.3, 0.27, 0, 0.008], [-0.2, 0.22, 0, 0.07], [-0.03, 0.18, 0, 0.115], [0.12, 0.22, 0, 0.085], [0.19, 0.34, 0, 0.042], [0.15, 0.5, 0, 0.03], [0.08, 0.64, 0, 0.027], [0.1, 0.78, 0, 0.028], [0.19, 0.83, 0, 0.038], [0.25, 0.8, 0, 0.026], [0.28, 0.785, 0, 0.012]], 120, 22)],
    ['a', limb([[0.265, 0.795, 0, 0.024], [0.31, 0.77, 0, 0.014], [0.34, 0.755, 0, 0.003]], 12, 12, 0.8)], ...[1, -1].map((s) => ['k', ball(0.009, 0.215, 0.835, 0.03 * s, 10)]), ...[1, -1].map((s) => ['m', at(many([0, 1, 2, 3, 4, 5].map((i) => at(leaf(0.4 - i * 0.04, 0.05, -0.05), 0.02 * i, 0.012 * i, s * (0.01 * i), 0, 0, 1.15 - i * 0.13))), 0.05, 0.21, s * 0.1, s * 0.22)]), ['a', at(turned([[0.045, 0], [0.05, 0.01], [0.042, 0.03, 1], [0.042, 0.02]], 30), 0.168, 0.44, 0, 0, 0, 0.24)],
  ],
  rings: () => [
    ['s', turned([[0.3, 0], [0.3, 0.06, 1], [0.24, 0.09], [0.001, 0.09]], 9)], ['w', at(turned([[0, 0.05], [0.33, 0.05], [0.37, 0.03], [0.38, 0], [0.37, -0.03], [0.33, -0.05], [0, -0.05]], 40).scale(1, 1, 1.06), 0, 0.5, 0, Math.PI / 2)], ...[0.32, 0.265, 0.2, 0.135, 0.07].map((r, i) => ['a', at(new THREE.TorusGeometry(r, 0.006, 8, 80).scale(1, 1.06 - i * 0.01, 1), 0.006 * i, 0.5, 0.05)]), ['m', at(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 30), 0.03, 0.5, 0.055, Math.PI / 2)],
    ...[[-0.1, 0.86, 0.3], [0.02, 0.84, 0.42], [0.13, 0.87, 0.27]].flatMap(([x, y, h]) => [['m', at(new THREE.ConeGeometry(h * 0.16, h, 9), x, y + h * 0.42, 0)], ['a', at(new THREE.CylinderGeometry(0.01, 0.014, 0.08, 8), x, y - 0.02, 0)]]),
  ],
  urn: () => [
    ['k', turned([[0.24, 0], [0.24, 0.04, 1], [0.2, 0.05], [0.001, 0.05]])], ['m', turned([[0.16, 0.05], [0.17, 0.07, 1], [0.08, 0.11], [0.06, 0.18], [0.11, 0.23], [0.2, 0.36], [0.225, 0.52], [0.19, 0.66], [0.12, 0.75], [0.11, 0.82], [0.16, 0.89], [0.17, 0.9, 1], [0.15, 0.89], [0.09, 0.8], [0.001, 0.76]])], ['e', turned([[0.222, 0.45], [0.232, 0.46], [0.23, 0.56], [0.218, 0.57]])], ['a', ring(0.227, 0.009, 0.45)], ['a', ring(0.224, 0.009, 0.57)], ['a', ring(0.113, 0.01, 0.78)],
    ...[1, -1].map((s) => ['a', tube([[0.13 * s, 0.85, 0], [0.27 * s, 0.88, 0], [0.33 * s, 0.72, 0], [0.24 * s, 0.6, 0], [0.19 * s, 0.63, 0]], 0.015, 60)]), ['a', many(around(14, (a) => [at(leaf(0.15, 0.028, 0, 0.008), Math.cos(a) * 0.13, 0.25, Math.sin(a) * 0.13, 0, -a + Math.PI / 2, 0)]))],
  ],
  stag: () => {
    const horn = (s) => many([limb([[0.035 * s, 0.6, 0, 0.02], [0.16 * s, 0.72, -0.03, 0.019], [0.27 * s, 0.86, 0, 0.016], [0.25 * s, 1.04, 0.03, 0.013], [0.17 * s, 1.17, 0.04, 0.003]], 40, 12), ...[[0.08, 0.645, 0.16, 0.72, 0.13], [0.2, 0.765, 0.3, 0.77, 0.12], [0.268, 0.88, 0.37, 0.98, 0.05], [0.26, 1.0, 0.33, 1.12, 0.05], [0.225, 1.09, 0.13, 1.1, 0.1]].map(([x, y, X, Y, Z]) => limb([[x * s, y, 0, 0.014], [((x + X) / 2 + 0.01) * s, (y + Y) / 2 - 0.02, Z * 0.6, 0.011], [X * s, Y + 0.03, Z, 0.002]], 14, 10))]);
    return [
      ['s', turned([[0.3, 0], [0.3, 0.05, 1], [0.22, 0.09], [0.001, 0.1]], 9)], ['m', limb([[0, 0.08, -0.06, 0.15], [0, 0.22, -0.05, 0.125], [0, 0.4, -0.01, 0.09], [0, 0.52, 0.02, 0.075], [0, 0.6, 0.06, 0.066], [0, 0.575, 0.15, 0.05], [0, 0.53, 0.23, 0.036], [0, 0.515, 0.26, 0.016]], 70, 22)], ...[1, -1].map((s) => ['a', horn(s)]), ...[1, -1].map((s) => ['m', at(leaf(0.13, 0.034, 0), 0.05 * s, 0.6, 0.02, 0.2, 0, -1.35 * s)]), ...[1, -1].map((s) => ['k', ball(0.011, 0.047 * s, 0.6, 0.11, 12)]), ['k', at(new THREE.SphereGeometry(0.02, 14, 10).scale(1.3, 0.8, 0.8), 0, 0.53, 0.262)],
      ['e', many(around(16, (a) => around(3, (b) => [ball(0.018, Math.cos(a) * 0.21 + Math.cos(b) * 0.015, 0.11 + 0.016 * Math.sin(b * 2), Math.sin(a) * 0.21, 8)])))],
    ];
  },
  grapes: () => [
    ['m', turned([[0.19, 0], [0.19, 0.02, 1], [0.1, 0.045], [0.03, 0.09], [0.024, 0.2], [0.045, 0.24], [0.024, 0.28], [0.03, 0.4], [0.12, 0.47], [0.2, 0.6], [0.215, 0.76], [0.19, 0.92], [0.195, 0.93, 1], [0.18, 0.93, 1], [0.2, 0.76], [0.18, 0.61], [0.001, 0.48]])], ['a', ring(0.214, 0.008, 0.8)], ['r', turned([[0.19, 0.82], [0.001, 0.82]])],
    ['e', many(Array.from({ length: 22 }, (_, i) => { const row = Math.floor((Math.sqrt(8 * i + 1) - 1) / 2); const k = i - (row * (row + 1)) / 2; const n = row + 1; return ball(0.03, (k - (n - 1) / 2) * 0.054, 0.47 + row * 0.046, 0.215 + 0.02 * Math.sin(k * 2 + row), 14); }))], ['a', many([[-0.12, 1.1], [0.13, -1], [0.02, 0.1]].map(([x, a]) => at(leaf(0.16, 0.07, 0), x * 0.3, 0.74, 0.25, 0.1, 0, a)))], ['a', tube([[0, 0.76, 0.24], [0.1, 0.86, 0.22], [0.2, 0.84, 0.1], [0.23, 0.72, 0], [0.19, 0.6, -0.12]], 0.01)],
  ],
  anchor: () => [
    foot(), ['m', at(new THREE.BoxGeometry(0.055, 0.56, 0.05), 0, 0.64, 0)], ['m', at(new THREE.BoxGeometry(0.36, 0.045, 0.045), 0, 0.84, 0)], ...[1, -1].map((s) => ['a', ball(0.035, 0.19 * s, 0.84, 0)]), ['a', at(new THREE.TorusGeometry(0.065, 0.017, 12, 40), 0, 0.985, 0)], ['m', at(new THREE.TorusGeometry(0.29, 0.03, 14, 60, Math.PI * 0.86).scale(1, 1, 0.8), 0, 0.66, 0, 0, 0, Math.PI * 1.07)], ...[1, -1].map((s) => ['m', at(cut((q) => { q.moveTo(-0.075, -0.03); q.lineTo(0.075, -0.03); q.lineTo(0, 0.13); }, 0.03, 0.01), 0.285 * s, 0.6, 0, 0, 0, -0.3 * s)]),
    ['a', tube([[0, 0.98, 0.05], [0.12, 0.9, 0.09], [0.06, 0.74, 0.07], [-0.1, 0.64, 0.06], [-0.07, 0.5, -0.06], [0.1, 0.46, -0.05], [0.14, 0.36, 0.06], [-0.02, 0.3, 0.1]], 0.013, 110)], ['e', ring(0.1, 0.02, 0.28)],
  ],
  compass: () => [
    foot(), ['k', at(turned([[0, 0.03], [0.3, 0.03], [0.33, 0.02], [0.33, -0.02, 1], [0, -0.03]], 80), 0, 0.66, 0, Math.PI / 2)], ['m', at(new THREE.TorusGeometry(0.335, 0.026, 14, 100), 0, 0.66, 0)], ['a', at(many(around(32, (a, i) => [at(new THREE.BoxGeometry(i % 4 ? 0.004 : 0.01, i % 4 ? 0.02 : 0.035, 0.008), Math.cos(a) * 0.285, Math.sin(a) * 0.285, 0.036, 0, 0, a - Math.PI / 2)])), 0, 0.66, 0)],
    ...around(8, (a, i) => { const L = i % 2 ? 0.15 : 0.26; const w = i % 2 ? 0.03 : 0.045; const half = (s) => { const g = new THREE.BufferGeometry(); const P = [0, 0, 0.05, 0, L, 0.008, s * w, w, 0.008]; g.setAttribute('position', new THREE.Float32BufferAttribute(s > 0 ? [P[0], P[1], P[2], P[6], P[7], P[8], P[3], P[4], P[5]] : P, 3)); g.computeVertexNormals(); return at(g, 0, 0.66, 0.033, 0, 0, a); }; return [['m', half(1)], [i % 2 ? 'c' : 'e', half(-1)]]; }), ['g', gem(0.028, 0, 0.66, 0.08)], ['a', at(new THREE.TorusGeometry(0.05, 0.012, 10, 36), 0, 1.07, 0)],
  ],
  crystal: () => {
    const cutGlass = (pts) => { const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 14).toNonIndexed(); g.computeVertexNormals(); return g; };
    return [['k', turned([[0.25, 0], [0.25, 0.05, 1], [0.21, 0.06], [0.001, 0.06]])], ['m', turned([[0.17, 0.06], [0.17, 0.09, 1], [0.1, 0.12], [0.08, 0.16, 1], [0.001, 0.16]])], ['g', cutGlass([[0.001, 0.16], [0.08, 0.16], [0.11, 0.24], [0.09, 0.3], [0.17, 0.44], [0.2, 0.58], [0.185, 0.72], [0.225, 0.86], [0.2, 0.88], [0.16, 0.72], [0.001, 0.5]])], ['m', ring(0.222, 0.01, 0.872)], ['a', ring(0.092, 0.012, 0.3)]];
  },
  // the year's awards
  poy: () => [
    ...steps([['k', 0.3, 0.07], ['k', 0.23, 0.06]]), ['m', limb([[0, 0.13, 0, 0.1], [0, 0.2, 0, 0.04], [0, 0.4, 0, 0.026], [0, 0.56, 0, 0.05], [0, 0.62, 0, 0.03]], 40, 24)], ...around(3, (a) => [['a', at(limb([[0.05, 0.2, 0, 0.016], [0.22, 0.42, 0, 0.018], [0.16, 0.68, 0, 0.016], [0.24, 0.9, 0, 0.012], [0.2, 1.06, 0, 0.002]], 50, 12), 0, 0, 0, 0, a)]]), ['i', ball(0.15, 0, 0.78, 0, 48)], ['a', ring(0.153, 0.008, 0.78, 80)], ['m', at(many(around(5, (a) => [at(cut((s) => { s.moveTo(-0.05, 0); s.lineTo(0, 0.17); s.lineTo(0.05, 0); }, 0.02, 0.006), Math.sin(-a) * 0.04, Math.cos(a) * 0.04, 0, 0, 0, a)])), 0, 1.14, 0)], ['r', gem(0.035, 0, 1.14, 0.02)],
  ],
  roy: () => [foot(), ['a', limb([[0, 0.26, 0, 0.02], [0.02, 0.42, 0, 0.017], [-0.02, 0.58, 0, 0.014], [0.01, 0.74, 0, 0.01]], 40, 12)], ['m', at(leaf(0.36, 0.1, 0.08, 0.016), 0.01, 0.62, 0, 0.1, 0.2, -0.85)], ['m', at(leaf(0.33, 0.09, -0.08, 0.016), 0, 0.68, 0, 0.1, -0.2, 0.8)], ['e', at(leaf(0.3, 0.075, 0.02, 0.014), 0.01, 0.72, 0, 0, 0.3, -0.1)], ['i', ball(0.075, 0, 0.32, 0.0, 30)], ['a', ring(0.1, 0.012, 0.27)]],
  mip: () => {
    // (a ball gone all the way up)
    const P = Array.from({ length: 60 }, (_, i) => { const t = i / 59; const a = t * TAU * 2.25 - 0.6; const r = 0.27 - 0.17 * t; return [Math.cos(a) * r, 0.12 + 0.82 * t ** 0.9, Math.sin(a) * r, 0.034 - 0.02 * t]; });
    return [...steps([['k', 0.33, 0.06], ['k', 0.27, 0.05]]), ['m', limb(P, 260, 18)], ['a', turned([[0.05, 0.11], [0.03, 0.15], [0.016, 0.3], [0.012, 0.8], [0.03, 0.86], [0.001, 0.87]])], ['i', ball(0.085, 0, 0.945, 0, 40)], ['e', ring(0.2, 0.02, 0.125)]];
  },
};
