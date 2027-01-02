// The trophies, in real metal: each built from a few turned and cut shapes, lit in the same little studio as the clubs, and
// kept as a picture. Every one's our own design, after the tournament it's for.
import * as THREE from 'three';
import { clubStudio } from '../clubart.js';
import { turned, cut, tube, at, STEM } from './cupbits.js';
import { GRAND, MORE_KINDS } from './cups2.js';

/** Each kind: a list of [what it's made of (m the metal, a the other metal, g glass, s stone, w wood), shape]. It stands on y = 0, about 1 tall. */
const KINDS = {
  cup: (big) => {
    const handle = (s) => tube([[0.27 * s, 0.86, 0], [0.43 * s, 0.9, 0], [0.47 * s, 0.74, 0], [0.37 * s, 0.56, 0], [0.2 * s, 0.47, 0]], 0.02);
    const out = [
      ['m', turned([...STEM, [0.045, 0.2], [0.075, 0.24], [0.045, 0.28], [0.06, 0.33], [0.17, 0.4], [0.25, 0.54], [0.28, 0.72], [0.3, 0.95], [0.325, 0.98, 1], [0.315, 0.99, 1], [0.285, 0.95], [0.25, 0.6], [0.02, 0.42]])],
      ['a', at(new THREE.TorusGeometry(0.285, 0.011, 10, 72), 0, 0.76, 0, Math.PI / 2)],
      ['a', at(new THREE.TorusGeometry(0.262, 0.008, 10, 72), 0, 0.6, 0, Math.PI / 2)],
      ['a', handle(1)], ['a', handle(-1)],
    ];
    if (big) out.push(['m', turned([[0.32, 0.985], [0.33, 1.01, 1], [0.28, 1.05], [0.15, 1.11], [0.04, 1.14], [0.03, 1.17], [0.055, 1.2], [0.03, 1.24], [0.001, 1.26]])]);
    return out;
  },
  bowl: () => [
    ['m', turned([[0.24, 0], [0.24, 0.025, 1], [0.19, 0.06], [0.11, 0.1], [0.12, 0.14], [0.3, 0.22], [0.43, 0.36], [0.48, 0.52], [0.5, 0.54, 1], [0.485, 0.55, 1], [0.45, 0.5], [0.36, 0.32], [0.02, 0.2]])],
    ['a', at(new THREE.TorusGeometry(0.472, 0.011, 10, 72), 0, 0.49, 0, Math.PI / 2)],
    ...[1, -1].flatMap((s) => [['a', at(new THREE.SphereGeometry(0.035, 20, 14), 0.47 * s, 0.42, 0)], ['a', at(new THREE.TorusGeometry(0.085, 0.013, 10, 40), 0.505 * s, 0.335, 0, 0, 0.5 * s)]]),
  ],
  plate: () => {
    const P = (g) => at(g, 0, 0.53, 0, Math.PI / 2 - 0.2);
    return [
      ['m', P(turned([[0, 0.02], [0.27, 0.02], [0.3, 0.035], [0.34, 0.06], [0.45, 0.075], [0.475, 0.07, 1], [0.475, 0.055, 1], [0.34, 0.03], [0.28, 0], [0, 0]], 96))],
      ...[0.462, 0.335].map((r, i) => ['a', P(at(new THREE.TorusGeometry(r, 0.009 - i * 0.002, 8, 90), 0, 0.072 - i * 0.012, 0, Math.PI / 2))]),
      ...Array.from({ length: 28 }, (_, i) => ['a', P(at(new THREE.SphereGeometry(0.011, 10, 8), Math.cos((i / 28) * 2 * Math.PI) * 0.4, 0.073, Math.sin((i / 28) * 2 * Math.PI) * 0.4))]),
      // (the flag in the middle of it)
      ['a', at(cut((s) => { s.moveTo(-0.012, -0.15); s.lineTo(-0.012, 0.16); s.lineTo(0.15, 0.1); s.lineTo(0.012, 0.035); s.lineTo(0.012, -0.15); }, 0.012, 0.004), 0, 0.525, 0.035, -0.2)],
      ['w', at(cut((s) => { s.moveTo(-0.3, 0); s.lineTo(0.3, 0); s.lineTo(0.24, 0.1); s.lineTo(-0.24, 0.1); }, 0.07, 0.01), 0, 0.01, 0.05)],
      ['w', at(new THREE.BoxGeometry(0.06, 0.6, 0.03), 0, 0.28, -0.13, -0.28)],
    ];
  },
  shield: () => {
    const sh = (k) => (s) => { s.moveTo(0, 0.5 * k); s.bezierCurveTo(0.14 * k, 0.44 * k, 0.28 * k, 0.43 * k, 0.37 * k, 0.45 * k); s.bezierCurveTo(0.42 * k, 0, 0.3 * k, -0.33 * k, 0, -0.52 * k); s.bezierCurveTo(-0.3 * k, -0.33 * k, -0.42 * k, 0, -0.37 * k, 0.45 * k); s.bezierCurveTo(-0.28 * k, 0.43 * k, -0.14 * k, 0.44 * k, 0, 0.5 * k); };
    return [
      ['w', at(cut(sh(1), 0.05), 0, 0.56, 0, -0.1)], ['a', at(cut(sh(0.86), 0.02, 0.016), 0, 0.56, 0.05, -0.1)], ['m', at(cut(sh(0.74), 0.02, 0.02), 0, 0.56, 0.07, -0.1)],
      ['a', at(cut((s) => { s.moveTo(-0.014, -0.22); s.lineTo(-0.014, 0.2); s.lineTo(0.2, 0.12); s.lineTo(0.014, 0.04); s.lineTo(0.014, -0.22); }, 0.014, 0.006), 0, 0.55, 0.105, -0.1)],
      ['w', at(new THREE.BoxGeometry(0.34, 0.07, 0.2), 0, 0.035, 0)],
    ];
  },
  lamp: () => [
    ['m', turned([[0.23, 0], [0.23, 0.03, 1], [0.2, 0.05], [0.17, 0.12], [0.135, 0.4], [0.115, 0.6], [0.115, 0.62, 1], [0.19, 0.645], [0.19, 0.67, 1], [0.001, 0.67]])],
    ...[0.18, 0.34, 0.5].map((y, i) => ['a', at(new THREE.CylinderGeometry(0.149 - i * 0.017, 0.157 - i * 0.017, 0.055, 48), 0, y + 0.015, 0)]),
    ['a', at(new THREE.TorusGeometry(0.18, 0.007, 8, 60), 0, 0.735, 0, Math.PI / 2)],
    ...Array.from({ length: 12 }, (_, i) => ['a', at(new THREE.CylinderGeometry(0.005, 0.005, 0.07, 6), Math.cos(i * Math.PI / 6) * 0.18, 0.7, Math.sin(i * Math.PI / 6) * 0.18)]),
    ['g', at(new THREE.CylinderGeometry(0.095, 0.095, 0.15, 32), 0, 0.745, 0)],
    ...Array.from({ length: 6 }, (_, i) => ['m', at(new THREE.CylinderGeometry(0.008, 0.008, 0.15, 6), Math.cos(i * Math.PI / 3) * 0.1, 0.745, Math.sin(i * Math.PI / 3) * 0.1)]),
    ['m', turned([[0.13, 0.82], [0.135, 0.835, 1], [0.1, 0.88], [0.04, 0.93], [0.018, 0.96], [0.028, 0.985], [0.001, 1.02]])],
  ],
  tree: () => [
    ['m', turned([[0.2, 0], [0.2, 0.02, 1], [0.1, 0.05], [0.045, 0.09], [0.035, 0.24, 1], [0.001, 0.24]])],
    ...[0, 1, 2, 3, 4].map((i) => {
      const r = 0.34 - i * 0.062;
      const g = new THREE.CylinderGeometry(0.012, r, 0.3 - i * 0.018, 14, 1);
      const p = g.attributes.position;
      // (boughs: every other edge pulled in, and the tips hung down)
      for (let k = 0; k < p.count; k++) { const q = Math.hypot(p.getX(k), p.getZ(k)); if (q > 0.03) { const a = Math.round((Math.atan2(p.getZ(k), p.getX(k)) / Math.PI) * 7); const f = a % 2 ? 0.72 : 1; p.setXYZ(k, p.getX(k) * f, p.getY(k) + (a % 2 ? 0.03 : -0.02), p.getZ(k) * f); } }
      const f = g.toNonIndexed(); f.computeVertexNormals();
      return [i % 2 ? 'a' : 'm', at(f, 0, 0.35 + i * 0.145, 0, 0, i * 0.22)];
    }),
  ],
  sun: () => [
    ['m', turned([...STEM, [0.03, 0.26], [0.001, 0.28]])],
    ['m', at(turned([[0, 0.05], [0.1, 0.045], [0.18, 0.02], [0.2, 0, 1], [0.18, -0.02], [0.1, -0.045], [0, -0.05]]), 0, 0.62, 0, Math.PI / 2)],
    ['a', at(new THREE.TorusGeometry(0.205, 0.012, 10, 72), 0, 0.62, 0)],
    ...Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2; const L = i % 2 ? 0.1 : 0.19; const g = new THREE.ConeGeometry(i % 2 ? 0.018 : 0.027, L, 4); g.scale(1, 1, 0.5); return [i % 2 ? 'a' : 'm', at(g, Math.cos(a) * (0.222 + L / 2), 0.62 + Math.sin(a) * (0.222 + L / 2), 0, 0, 0, a - Math.PI / 2)]; }),
    // (the hand of a sundial)
    ['a', at(cut((s) => { s.moveTo(-0.1, -0.08); s.lineTo(0.12, -0.08); s.lineTo(0.12, 0.12); }, 0.014, 0.004), 0, 0.62, 0.075)],
  ],
  flame: () => [
    ['a', turned([[0.2, 0], [0.2, 0.02, 1], [0.1, 0.06], [0.05, 0.13], [0.06, 0.2], [0.17, 0.27], [0.19, 0.31, 1], [0.16, 0.3], [0.001, 0.24]])],
    ...[0, 1, 2, 3].map((i) => ['m', at(cut((s) => { s.moveTo(0, 0); s.bezierCurveTo(0.2, 0.08, 0.22, 0.28, 0.1, 0.42); s.bezierCurveTo(0.09, 0.34, 0.05, 0.32, 0.03, 0.3); s.bezierCurveTo(0.07, 0.48, 0, 0.62, -0.07, 0.7); s.bezierCurveTo(-0.05, 0.52, -0.2, 0.42, -0.17, 0.2); s.bezierCurveTo(-0.15, 0.08, -0.08, 0.02, 0, 0); }, 0.03, 0.014).scale(1 - i * 0.06, 1 - i * 0.07, 1), 0, 0.27, 0, 0, (i * Math.PI) / 4)]),
  ],
  bell: () => [
    ['w', at(new THREE.BoxGeometry(0.72, 0.06, 0.26), 0, 0.03, 0)],
    ['a', tube([[-0.31, 0.05, 0], [-0.31, 0.5, 0], [-0.25, 0.84, 0], [0, 0.97, 0], [0.25, 0.84, 0], [0.31, 0.5, 0], [0.31, 0.05, 0]], 0.021, 90)],
    ['m', turned([[0.001, 0.82], [0.09, 0.81], [0.125, 0.74], [0.135, 0.6], [0.16, 0.44], [0.225, 0.33], [0.235, 0.3, 1], [0.215, 0.3, 1], [0.15, 0.42], [0.12, 0.6], [0.001, 0.78]])],
    ...[0.4, 0.68].map((y, i) => ['a', at(new THREE.TorusGeometry(i ? 0.132 : 0.182, 0.008, 8, 60), 0, y, 0, Math.PI / 2)]),
    ['a', at(new THREE.TorusGeometry(0.04, 0.012, 10, 30), 0, 0.87, 0)], ['a', at(new THREE.SphereGeometry(0.045, 24, 16), 0, 0.275, 0)],
  ],
  wing: () => [
    ['m', turned([...STEM, [0.035, 0.24], [0.06, 0.28], [0.001, 0.31]])],
    ...[0, 1, 2, 3, 4, 5, 6].map((i) => { const L = 0.78 - i * 0.075; const w = 0.055; return [i % 2 ? 'a' : 'm', at(at(cut((s) => { s.moveTo(-0.02, 0); s.bezierCurveTo(-w, L * 0.4, -w, L * 0.85, 0.03, L); s.bezierCurveTo(w * 1.3, L * 0.8, w, L * 0.3, 0.02, 0); }, 0.014, 0.008), 0, 0, 0, 0, 0.16), -0.07 + i * 0.01, 0.25, 0.03 - i * 0.024, 0, 0, 0.28 - i * 0.24)]; }),
  ],
  obelisk: () => [
    ['a', at(new THREE.BoxGeometry(0.4, 0.06, 0.4), 0, 0.03, 0)], ['m', at(new THREE.BoxGeometry(0.32, 0.06, 0.32), 0, 0.09, 0)],
    ['m', at(new THREE.CylinderGeometry(0.1, 0.175, 0.72, 4, 1), 0, 0.48, 0, 0, Math.PI / 4)], ['a', at(new THREE.ConeGeometry(0.104, 0.15, 4).toNonIndexed(), 0, 0.915, 0, 0, Math.PI / 4)],
    ...[0.25, 0.7].map((y, i) => ['a', at(new THREE.CylinderGeometry(0.152 - i * 0.047, 0.158 - i * 0.047, 0.03, 4).toNonIndexed(), 0, y, 0, 0, Math.PI / 4)]),
  ],
  stone: () => {
    const g = new THREE.IcosahedronGeometry(0.32, 3);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]; const f = 1 + 0.13 * Math.sin(x * 9 + 1) * Math.cos(y * 8) + 0.09 * Math.sin(z * 15 + y * 9); p.setXYZ(i, x * f * 1.15, Math.max(-0.24, y * f * 0.95), z * f); }
    g.computeVertexNormals();
    return [['a', turned([[0.33, 0], [0.33, 0.03, 1], [0.27, 0.06], [0.26, 0.09, 1], [0.001, 0.09]])], ['s', at(g, 0, 0.32, 0)], ['m', at(new THREE.CylinderGeometry(0.011, 0.011, 0.5, 12), 0.06, 0.77, 0)], ['m', at(cut((s) => { s.moveTo(0, 0.1); s.lineTo(0.24, 0.03); s.lineTo(0, -0.05); }, 0.012, 0.005), 0.07, 0.94, 0)], ['m', at(new THREE.SphereGeometry(0.02, 16, 12), 0.06, 1.03, 0)]];
  },
  anvil: () => [
    ['w', at(turned([[0.27, 0], [0.27, 0.05, 1], [0.24, 0.07], [0.235, 0.27, 1], [0.001, 0.27]]))],
    ['m', at(cut((s) => { s.moveTo(-0.2, 0); s.lineTo(0.2, 0); s.bezierCurveTo(0.19, 0.08, 0.1, 0.08, 0.1, 0.16); s.bezierCurveTo(0.1, 0.24, 0.2, 0.23, 0.24, 0.25); s.lineTo(0.24, 0.36); s.lineTo(-0.18, 0.36); s.lineTo(-0.2, 0.33); s.bezierCurveTo(-0.34, 0.34, -0.42, 0.33, -0.48, 0.345); s.bezierCurveTo(-0.38, 0.25, -0.26, 0.24, -0.1, 0.19); s.bezierCurveTo(-0.09, 0.08, -0.19, 0.08, -0.2, 0); }, 0.15, 0.014), 0.05, 0.28, 0)],
    ['a', at(at(new THREE.CylinderGeometry(0.014, 0.014, 0.5, 14), 0, 0, 0, 0, 0, -1.1), 0.02, 0.8, 0)], ['a', at(at(new THREE.CylinderGeometry(0.055, 0.055, 0.19, 24), 0, 0, 0, 0, 0, 0.47), -0.19, 0.69, 0)],
  ],
  crown: () => [
    ['w', turned([[0.3, 0], [0.3, 0.05, 1], [0.26, 0.08], [0.2, 0.22], [0.24, 0.27, 1], [0.001, 0.27]])],
    ['m', turned([[0.28, 0.28], [0.29, 0.3], [0.3, 0.42], [0.31, 0.43, 1], [0.295, 0.43, 1], [0.27, 0.3], [0.27, 0.28]])],
    ...[0.3, 0.415].map((y) => ['a', at(new THREE.TorusGeometry(0.3, 0.011, 10, 72), 0, y, 0, Math.PI / 2)]),
    ...Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; const c = Math.cos(a); const s = Math.sin(a); const L = i % 2 ? 0.17 : 0.25; return [['m', at(at(cut((q) => { q.moveTo(-0.08, 0); q.bezierCurveTo(-0.03, 0.05, -0.02, L * 0.7, 0, L); q.bezierCurveTo(0.02, L * 0.7, 0.03, 0.05, 0.08, 0); }, 0.012, 0.006), 0, 0, 0, 0.14), c * 0.3, 0.42, s * 0.3, 0, Math.PI / 2 - a)], ['a', at(new THREE.SphereGeometry(0.026, 20, 14), c * (0.3 + L * 0.14), 0.43 + L, s * (0.3 + L * 0.14))], ['g', at(new THREE.OctahedronGeometry(0.03), c * 0.31, 0.358, s * 0.31, 0, -a)]]; }).flat(),
    ...[0, 1].map((i) => ['a', at(tube([[-0.28, 0.42, 0], [-0.25, 0.68, 0], [0, 0.8, 0], [0.25, 0.68, 0], [0.28, 0.42, 0]], 0.013), 0, 0, 0, 0, (i * Math.PI) / 2 + 0.39)]),
    ['m', at(new THREE.SphereGeometry(0.052, 28, 20), 0, 0.85, 0)], ['a', at(new THREE.ConeGeometry(0.02, 0.1, 4), 0, 0.94, 0)],
  ],
  globe: () => [
    ['m', turned([...STEM, [0.035, 0.21], [0.06, 0.24], [0.001, 0.27]])],
    ['m', at(new THREE.SphereGeometry(0.29, 56, 40), 0, 0.6, 0)],
    ...[-0.5, 0, 0.5].map((l) => ['a', at(new THREE.TorusGeometry(0.292 * Math.cos(l), 0.006, 8, 72), 0, 0.6 + 0.292 * Math.sin(l), 0, Math.PI / 2)]),
    ...[0, 1, 2].map((i) => ['a', at(new THREE.TorusGeometry(0.292, 0.006, 8, 72), 0, 0.6, 0, 0, (i * Math.PI) / 3)]),
    ['a', at(new THREE.TorusGeometry(0.35, 0.014, 12, 90), 0, 0.6, 0, 0, 0.4, 0.4)],
    ['a', at(new THREE.CylinderGeometry(0.007, 0.007, 0.2, 8), 0, 0.97, 0)], ['a', at(cut((s) => { s.moveTo(0, 0.06); s.lineTo(0.12, 0.01); s.lineTo(0, -0.04); }, 0.008, 0.003), 0.006, 1.02, 0)],
  ],
};

Object.assign(KINDS, MORE_KINDS);
const grand = (e) => (e.big === 'major' || e.big === 'final') && GRAND[e.cup];

const METALS = { gold: '#e9bd5c', silver: '#cfd4d8', bronze: '#b27a48', steel: '#8f979d' };
// what each tour gives: the metal, the other one it's trimmed with, and how much of the tournament's own colour is in it
const TIERS = { grand: ['gold', 'silver', 0.05], year: ['gold', 'silver', 0.1], major: ['gold', 'silver', 0.16], tour: ['silver', 'gold', 0.42], minor: ['bronze', 'steel', 0.34], am: ['steel', 'bronze', 0.42] };
// (what glows, and how: [glass, light, how bright])
const LIT = { lamp: [0xffe3a0, 0xffb63a, 0.9], lantern: [0xffe3a0, 0xff9f3a, 1], sun: [0xffd27a, 0xff8a1e, 0.8], crown: [0xaef5dc, 0x2fd6a0, 0.6], midnight: [0xffd89a, 0xff8a2a, 0.9], palm: [0x6fd6dc, 0x1f9fb0, 0.3], swan: [0x9cc4d8, 0x2f6f90, 0.2], crystal: [0xe4f4fa, 0x5a9ab8, 0.18], moon: [0xfff0c0, 0xffd060, 0.8], block: [0x7fdcf0, 0x1f9fc0, 0.4], tower: [0xa8c8f4, 0x2f62b8, 0.3], compass: [0xffe6b0, 0xffb040, 0.6] };
let M = null;
const mats = (e, dim) => {
  if (dim) return (M ||= Object.fromEntries(Object.entries({ m: [0x3c332b, 0.55, 0.42], a: [0x4b4034, 0.5, 0.4], g: [0x3c332b, 0.3, 0.3], s: [0x342d26, 0, 0.9], w: [0x261c14, 0, 0.7], p: [0x3a3028, 0.3, 0.6], e: [0x3f352b, 0.3, 0.45], k: [0x241d18, 0.1, 0.4], i: [0x564a3c, 0.1, 0.5], c: [0x40352a, 0.5, 0.45], d: [0x2c2520, 0.4, 0.5], v: [0x2b221c, 0, 0.95], r: [0x3d3028, 0.2, 0.25], b: [0x3d3028, 0.2, 0.25], j: [0x29241d, 0.1, 0.4] }).map(([k, [color, metalness, roughness]]) => [k, new THREE.MeshStandardMaterial({ color, metalness, roughness, side: 2, envMapIntensity: 0.5 })])));
  const [a, b, mix] = TIERS[grand(e) ? 'grand' : e.big === 'major' ? 'major' : e.t];
  const t = new THREE.Color(e.tint);
  const metal = (k, x, rough) => new THREE.MeshPhysicalMaterial({ color: new THREE.Color(METALS[k]).lerp(t, x), metalness: 1, roughness: rough, clearcoat: 0.4, clearcoatRoughness: 0.15, side: 2 });
  const gloss = (color, more = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.22, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06, side: 2, ...more });
  const stone = (color) => gloss(color, { metalness: 0.35, roughness: 0.04, emissive: color, emissiveIntensity: 0.22, flatShading: true });
  return {
    e: gloss(t.clone().multiplyScalar(0.62), { metalness: 0.35 }), k: gloss(0x17181b), i: gloss(0xf3ece0, { sheen: 0.4, roughness: 0.3 }), c: metal('bronze', 0.25, 0.3), d: new THREE.MeshPhysicalMaterial({ color: 0x4a3626, metalness: 0.85, roughness: 0.4, clearcoat: 0.3, side: 2 }),
    v: new THREE.MeshPhysicalMaterial({ color: 0x2b1550, roughness: 0.95, sheen: 1, sheenColor: new THREE.Color(0x7a55c8), sheenRoughness: 0.4, side: 2 }), r: stone(0xc01830), b: stone(0x1f4fd0), j: gloss(0x14483a),
    m: metal(a, mix, 0.2), a: metal(b, 0, 0.26),
    g: new THREE.MeshPhysicalMaterial({ color: LIT[e.cup]?.[0] ?? t, emissive: LIT[e.cup]?.[1] ?? t, emissiveIntensity: LIT[e.cup]?.[2] ?? 0.25, roughness: 0.08, metalness: 0, clearcoat: 1 }),
    s: new THREE.MeshStandardMaterial({ color: t.clone().multiplyScalar(0.3), roughness: 0.9, metalness: 0.05, flatShading: true }),
    w: new THREE.MeshPhysicalMaterial({ color: 0x3a1f12, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.2 }),
  };
};
/** The little brass plate on its plinth, with its name cut in it. */
function plaque(name) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 512, 96);
  g.addColorStop(0, '#b8924a'); g.addColorStop(0.45, '#f0d592'); g.addColorStop(1, '#a8823c');
  x.fillStyle = g;
  x.fillRect(0, 0, 512, 96);
  x.fillStyle = '#2c1f0c';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  let px = 50;
  do x.font = `700 ${px}px "Barlow Condensed", sans-serif`; while (x.measureText(name).width > 470 && --px > 20);
  x.fillText(name, 256, 52);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, metalness: 0.5, roughness: 0.4 });
}
function build(e, dim) {
  const g = new THREE.Group();
  const mt = mats(e, dim);
  const on = new THREE.Group();
  const great = grand(e);
  for (const [k, geo] of (great || KINDS[e.cup] || KINDS.cup)(e.big)) on.add(new THREE.Mesh(geo, mt[k] || mt.m));
  {
    // (its own middle over the middle of the plinth, however far it leans: then they all stand straight on a shelf, and turn true)
    const b = new THREE.Box3().setFromObject(on);
    const foot = on.children.reduce((lo, m) => (m.geometry.computeBoundingBox(), m.geometry.boundingBox.min.y < lo.boundingBox.min.y - 0.004 ? m.geometry : lo), on.children[0].geometry).boundingBox;
    const w = (b.max.x - b.min.x) / 2;
    on.position.x = -THREE.MathUtils.clamp((b.min.x + b.max.x) / 2, -w * 0.5, w * 0.5) * 0.75 - ((foot.min.x + foot.max.x) / 2) * 0.25;
  }
  // the plinth: one step, and another for a major
  const P = great ? 0.24 : e.big === 'major' ? 0.2 : 0.15;
  const wide = new THREE.Box3().setFromObject(on).getSize(new THREE.Vector3());
  const r = great ? 0.5 : Math.min(0.42, Math.max(0.27, wide.x * 0.4));
  const wood = mt.w;
  g.add(new THREE.Mesh(cut((s) => { s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, P); s.lineTo(-r, P); }, r * 1.3, 0.014), wood));
  if (e.big === 'major') g.add(new THREE.Mesh(at(cut((s) => { s.moveTo(-r - 0.06, 0); s.lineTo(r + 0.06, 0); s.lineTo(r + 0.06, 0.05); s.lineTo(-r - 0.06, 0.05); }, r * 1.3 + 0.12, 0.014), 0, -0.07, 0), wood));
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(r * 1.6, r * 0.3), dim ? mt.p : plaque(e.name));
  plate.position.set(0, P / 2, r * 0.65 + 0.016);
  g.add(plate);
  on.position.y = P + 0.014;
  g.add(on);
  const box = new THREE.Box3().setFromObject(g);
  g.position.y = -(box.min.y + box.max.y) / 2;
  const out = new THREE.Group();
  out.add(g);
  out.userData = { h: box.max.y - box.min.y, w: Math.max(box.max.x - box.min.x, r * 2), mt, dim };
  return out;
}
const drop = (o) => o.traverse((m) => {
  m.geometry?.dispose();
  if (m.isMesh && !o.userData.dim) m.material.map?.dispose(), m.material.dispose();
});
let eye = null;
/** What the metal reflects: a dark room with a few long bright lamps in it, as jewellery's photographed. Flat bright walls would wash it out. */
let room = null;
function lamps(renderer) {
  const s = new THREE.Scene();
  const box = (w, h, d, x, y, z, c, k = 1) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: 2 }));
    m.position.set(x, y, z);
    s.add(m);
    return m;
  };
  box(12, 8, 12, 0, 0, 0, '#57504a', 1);
  box(11.6, 3.6, 0.1, 0, 0.9, 5.9, '#d8cbb8', 1.15); // (what the flat ones see, facing you)
  box(9, 1.6, 0.1, 0, -2.2, 5.9, '#8d6a48', 0.9);
  box(12, 0.1, 12, 0, -3.9, 0, '#4a3322', 0.9);
  box(0.1, 5, 1.6, -5.5, 0.8, 2, '#fff3e0', 11);
  box(0.1, 5, 0.7, 5.5, 0.6, 2.6, '#ffffff', 9);
  box(0.1, 4, 2.4, 5.5, 0.6, -2.6, '#bcd4ff', 3);
  box(5, 0.1, 3, 0, 3.8, 1, '#fff6ea', 7);
  box(0.5, 4, 0.1, -1.6, 0.4, 5.8, '#ffffff', 3.5);
  const g = new THREE.PMREMGenerator(renderer);
  const t = g.fromScene(s, 0.012).texture;
  g.dispose();
  s.traverse((m) => (m.geometry?.dispose(), m.material?.dispose()));
  return t;
}
function shoot(o, canvas, turn) {
  const { renderer, scene } = clubStudio();
  eye ||= new THREE.PerspectiveCamera(20, 1, 0.1, 20);
  const { width: W, height: H } = canvas;
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.toneMappingExposure = o.userData.dim ? 0.7 : 1.05;
  const own = scene.environment;
  scene.environment = room ||= lamps(renderer);
  scene.environmentIntensity = 1;
  const { h, w } = o.userData;
  eye.aspect = W / H;
  const d = (Math.max(h, w / eye.aspect) / 2 / Math.tan((10 * Math.PI) / 180)) * 1.16;
  eye.position.set(0, d * 0.14, d);
  // (stood at the bottom of the picture, so they all stand on the shelf)
  const low = Math.max(0, (d / 1.16) * Math.tan((10 * Math.PI) / 180) - h / 2);
  eye.position.y += low;
  eye.lookAt(0, low, 0);
  eye.updateProjectionMatrix();
  o.rotation.y = turn;
  scene.add(o);
  renderer.render(scene, eye);
  scene.remove(o);
  scene.environment = own;
  const x = canvas.getContext('2d');
  x.clearRect(0, 0, W, H);
  x.drawImage(renderer.domElement, 0, 0);
}
const done = new Map(); // (pictures already taken)
const queue = [];
let busy = false;
const next = () => {
  let q;
  while ((q = queue.shift()) && !q.c.isConnected);
  if (!q) return void (busy = false);
  const { c, e, dim } = q;
  const key = `${e.id}|${dim}|${c.width}`;
  let p = done.get(key);
  if (!p) {
    const o = build(e, dim);
    p = document.createElement('canvas');
    p.width = p.height = c.width;
    shoot(o, p, -0.32);
    drop(o);
    done.set(key, p);
  }
  c.getContext('2d').drawImage(p, 0, 0);
  c.classList.add('in');
  requestAnimationFrame(next);
};
/** Draws every trophy on a page, one a frame. The ones to be held up (data-spin) turn slowly, and turn in your hand. */
export function paintCups(root, eventAt) {
  for (const c of root.querySelectorAll('canvas[data-cup]')) {
    const e = eventAt(c.dataset.cup);
    const px = Math.round(c.dataset.px * Math.min(2, window.devicePixelRatio || 1));
    c.width = c.height = px;
    const dim = c.classList.contains('dim');
    const p = done.get(`${e.id}|${dim}|${px}`);
    if (c.dataset.spin) spin(c, e, dim);
    else if (p) c.getContext('2d').drawImage(p, 0, 0), c.classList.add('in');
    else queue.push({ c, e, dim });
  }
  if (queue.length && !busy) {
    busy = true;
    requestAnimationFrame(next);
  }
}
function spin(c, e, dim) {
  const o = build(e, dim);
  let turn = -0.5;
  let was = 0;
  let held = null;
  c.style.touchAction = 'none';
  c.addEventListener('pointerdown', (v) => ((held = v.clientX), c.setPointerCapture(v.pointerId)));
  c.addEventListener('pointermove', (v) => held != null && ((turn += (v.clientX - held) * 0.012), (held = v.clientX)));
  for (const k of ['pointerup', 'pointercancel']) c.addEventListener(k, () => (held = null));
  const tick = (t) => {
    if (!c.isConnected) return drop(o);
    if (held == null) turn += Math.min(0.05, (t - (was || t)) / 1000) * 0.5;
    was = t;
    shoot(o, c, turn);
    c.classList.add('in');
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
