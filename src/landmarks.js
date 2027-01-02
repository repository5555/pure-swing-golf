// What stands beyond the green on a few well-known holes: a clubhouse, a barn, a lighthouse (buildings.js makes them), well past where a
// ball comes down. Also the white board fences, and the city across the harbor. Yards, as everywhere.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from './util.js';
import { Kit, building, lighting, pools, raise, shadowOn } from './buildings.js';
import { grounds } from './grounds.js';
import { surfaceAt as courseAt } from './course.js';

const COURSE = new Set(['green', 'fringe', 'fairway', 'bunker', 'tee', 'water']);

/** Put up this hole's. H(x, y): how high the ground is. */
export function landmark(hole, H) {
  const m = hole.landmark;
  const at = new THREE.Group();
  if (!m) return at;
  let low = Infinity;
  let high = -Infinity;
  for (let i = 0; i < 12; i++) {
    const [u, v] = [Math.cos(i * 0.5236) * m.r * 0.75, Math.sin(i * 0.5236) * m.r * 0.4];
    const h = H(m.x + u * Math.cos(m.facing) + v * Math.sin(m.facing), m.y - u * Math.sin(m.facing) + v * Math.cos(m.facing));
    low = Math.min(low, h);
    high = Math.max(high, h);
  }
  at.position.set(m.x, Math.min(high - 0.2, low + 5), m.y);
  at.rotation.y = m.facing;
  const b = building(m.kind, m.more, m.kind + hole.land);
  const k = new Kit();
  const { sheet, lamps } = grounds(m, H, k, at.position.y, m.kind + hole.land + hole.name, (x, y) => [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].some(([a, b]) => COURSE.has(courseAt(hole, x + a, y + b))));
  const more = raise(k.done());
  at.add(b, more);
  const out = new THREE.Group();
  const mid = [m.x + Math.sin(m.facing) * 11, m.y + Math.cos(m.facing) * 11];
  out.add(at, sheet, shadowOn(H, ...mid, m.r + 30));
  if (lamps.length) out.add(pools(lamps, H));
  out.userData.light = lighting([b, more], new THREE.Vector3(mid[0], at.position.y + 6, mid[1]), m.r + 24);
  return out;
}

/** White board fences, either side of the hole. off(x, y): how far from its line; open(x, y): nothing there. */
export function fences(hole, H, off, open) {
  const P = [];
  const idx = [];
  const bar = (a, b, lo, hi, t) => {
    // (a flat board from a to b, its two faces)
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    const [nx, nz] = [(-(b[2] - a[2]) / l) * t, ((b[0] - a[0]) / l) * t];
    for (const s of [-1, 1]) {
      const k = P.length / 3;
      P.push(a[0] + nx * s, a[1] + lo, a[2] + nz * s, b[0] + nx * s, b[1] + lo, b[2] + nz * s, a[0] + nx * s, a[1] + hi, a[2] + nz * s, b[0] + nx * s, b[1] + hi, b[2] + nz * s);
      idx.push(...(s > 0 ? [k, k + 1, k + 2, k + 2, k + 1, k + 3] : [k, k + 2, k + 1, k + 2, k + 3, k + 1]));
    }
  };
  for (const side of [-1, 1]) {
    const D = hole.clear + 9;
    let last = null;
    const cl = hole.centerline;
    for (let i = 1; i < cl.length; i++) {
      const [[x0, y0], [x1, y1]] = [cl[i - 1], cl[i]];
      const l = Math.hypot(x1 - x0, y1 - y0);
      for (let s = 0; s < l; s += 2.7) {
        const x = x0 + ((x1 - x0) * s) / l - ((y1 - y0) / l) * D * side;
        const y = y0 + ((y1 - y0) * s) / l + ((x1 - x0) / l) * D * side;
        if (off(x, y) < D - 2 || !open(x, y)) {
          last = null;
          continue;
        }
        const at = [x, H(x, y), y];
        bar([x - 0.07, at[1], y], [x + 0.07, at[1], y], -0.4, 1.5, 0.07);
        if (last && Math.hypot(last[0] - x, last[2] - y) < 5) for (const k of [0.35, 0.78, 1.2]) bar(last, at, k, k + 0.17, 0.03);
        last = at;
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0xf2efe6 }));
}

const FRONTS = {
  // (each: how far across a repeat is, and what's painted for 16 floors of it. From this far off a floor's only a few dots tall, so it's the
  // broad things that tell: sky caught in the glass, the run of the floors, the piers up the front)
  glass: [44, (g, rnd) => {
    const q = g.createLinearGradient(0, 0, 0, 512);
    q.addColorStop(0, '#8fa3b0');
    q.addColorStop(0.5, '#6d8292');
    q.addColorStop(1, '#8b9fac');
    g.fillStyle = q;
    g.fillRect(0, 0, 512, 512);
    g.filter = 'blur(26px)';
    for (let i = 0; i < 16; i++) {
      g.fillStyle = rnd() < 0.55 ? 'rgba(206,220,228,0.34)' : 'rgba(44,60,74,0.34)';
      const [x, y, w, h] = [rnd() * 512, rnd() * 512, 50 + rnd() * 130, 40 + rnd() * 150];
      for (const o of [-512, 0, 512]) for (const p of [-512, 0, 512]) g.fillRect(x + o, y + p, w, h);
    }
    g.filter = 'none';
    for (let y = 0; y < 16; y++) {
      g.fillStyle = 'rgba(38,50,60,0.42)';
      g.fillRect(0, y * 32, 512, 8);
      g.fillStyle = 'rgba(226,234,238,0.16)';
      g.fillRect(0, y * 32 + 8, 512, 3);
      for (let x = 0; x < 32; x++) if (rnd() < 0.1) { g.fillStyle = rnd() < 0.5 ? 'rgba(232,238,240,0.16)' : 'rgba(30,40,50,0.2)'; g.fillRect(x * 16, y * 32 + 9, 16, 23); }
    }
    g.fillStyle = 'rgba(214,224,230,0.2)';
    for (let x = 0; x < 16; x++) g.fillRect(x * 32, 0, 3, 512);
  }],
  stone: [40, (g, rnd) => {
    g.fillStyle = '#cfc4b2';
    g.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 16; x++) {
      g.fillStyle = 'rgba(255,248,236,0.2)';
      g.fillRect(x * 32, 0, 8, 512);
      for (let y = 0; y < 16; y++) {
        const v = rnd();
        g.fillStyle = v < 0.12 ? '#93a1a8' : v < 0.6 ? '#57585a' : '#6a6b6b';
        g.fillRect(x * 32 + 11, y * 32 + 8, 17, 19);
      }
    }
    g.fillStyle = 'rgba(84,72,58,0.28)';
    for (const y of [0, 256]) g.fillRect(0, y, 512, 7);
  }],
  bands: [44, (g, rnd) => {
    g.fillStyle = '#c9c7c0';
    g.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 16; y++) {
      g.fillStyle = '#56626b';
      g.fillRect(0, y * 32 + 12, 512, 18);
      for (let x = 0; x < 24; x++) { g.fillStyle = rnd() < 0.4 ? 'rgba(178,192,200,0.3)' : 'rgba(30,40,50,0.22)'; g.fillRect(x * 21.33, y * 32 + 12, 20, 18); }
      g.fillStyle = 'rgba(70,66,60,0.3)';
      g.fillRect(0, y * 32 + 29, 512, 3);
    }
  }],
};
let CITY = null;
const HAZE = new THREE.Color();
const LIT = { value: 0 };
const col = new THREE.Color();
/**
 * A city across the water: a downtown of tall towers, each stepped, crowned or tapered its own way, falling away to low blocks and a green
 * shore along the harbor wall. way: the direction it's in the middle of.
 */
/** air: the color of the haze; lit: 0 by day … 1 when its lights are on. */
export function skyline(at, way, air, lit) {
  HAZE.copy(air).multiplyScalar(1 - lit * 0.34);
  LIT.value = lit;
  if (!CITY) {
    const rnd = mulberry32(77);
    const parts = { glass: [], stone: [], bands: [], plain: [] };
    const prism = (kind, pts, y0, y1, tone, { top = 1, turn = 0, x = 0, z = 0, roof = '#8b9196' } = {}) => {
      // (pts: the plan of it; top: how much it draws in by the top)
      const P = [];
      const U = [];
      const c = Math.cos(turn);
      const s = Math.sin(turn);
      const at = ([a, b], k, y) => [x + (a * c - b * s) * k, y, z + (a * s + b * c) * k];
      const W = FRONTS[kind]?.[0] || 30;
      let u = 0;
      for (let i = 0; i < pts.length; i++) {
        const [p, q] = [pts[i], pts[(i + 1) % pts.length]];
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        const n = Math.max(1, Math.round((l / W) * 16)) / 16;
        const [A, B, D, E] = [at(p, 1, y0), at(q, 1, y0), at(q, top, y1), at(p, top, y1)];
        for (const [v, a, b] of [[A, u, y0], [D, u + n, y1], [B, u + n, y0], [A, u, y0], [E, u, y1], [D, u + n, y1]]) { P.push(...v); U.push(a, Math.round(b / 3) / 16); }
        u += n;
      }
      const add = (kind, P, U, tone) => {
        const G = new THREE.BufferGeometry();
        G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
        G.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
        const k = new Float32Array(P.length);
        col.set(tone);
        for (let i = 0; i < k.length; i += 3) k.set([col.r, col.g, col.b], i);
        G.setAttribute('color', new THREE.BufferAttribute(k, 3));
        G.computeVertexNormals();
        parts[kind].push(G);
      };
      add(kind, P, U, tone);
      const R = [];
      for (let i = 1; i < pts.length - 1; i++) R.push(...at(pts[0], top, y1), ...at(pts[i + 1], top, y1), ...at(pts[i], top, y1));
      add('plain', R, new Array((R.length / 3) * 2).fill(0), roof);
    };
    const rect = (w, d) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
    const cut = (w, d, k = 0.22) => { const [a, b, e] = [w / 2, d / 2, w * k]; return [[-a + e, -b], [a - e, -b], [a, -b + e], [a, b - e], [a - e, b], [-a + e, b], [-a, b - e], [-a, -b + e]]; };
    const round = (w, n = 18) => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * 6.2832) * w / 2, Math.sin((i / n) * 6.2832) * w / 2]);
    const TONE = { glass: ['#f2f6f8', '#b9c6ce', '#8fa2ae', '#a9b8b2', '#8a8a86', '#cfd8dc'], stone: ['#f4ead8', '#cdb49c', '#b08f78', '#e4dccd', '#9d7a66', '#d8d2c8'], bands: ['#ffffff', '#ddd6c8', '#b8bcbe', '#a59a8c'] };
    const tower = (a, r, w, h, kind, form) => {
      // (a good mile off: smaller, and more of them)
      w *= 0.62;
      h *= 0.66;
      const o = { x: Math.sin(a) * r, z: -Math.cos(a) * r, turn: a + (rnd() - 0.5) * 0.3 };
      const tone = TONE[kind][Math.floor(rnd() * TONE[kind].length)];
      const d = w * (0.75 + rnd() * 0.4);
      const mast = (y, l) => prism('plain', rect(1.1, 1.1), y, y + l, '#d5dade', { ...o, top: 0.3 });
      if (form === 'deco') {
        let [y, k] = [0, 1];
        for (const q of [0.52, 0.76, 0.9, 1]) { prism(kind, cut(w * k, d * k, 0.08), y, h * q, tone, o); y = h * q; k *= 0.78; }
        prism('plain', rect(w * 0.3, w * 0.3), h, h * 1.09, '#8fae9f', { ...o, top: 0.1 });
        mast(h * 1.07, h * 0.13);
      } else if (form === 'taper') {
        prism(kind, cut(w, d, 0.2), 0, h * 0.94, tone, { ...o, top: 0.66 });
        prism('glass', cut(w * 0.6, d * 0.6, 0.2), h * 0.94, h, '#ffffff', { ...o, top: 0.8 });
        mast(h, h * 0.2);
      } else if (form === 'round') {
        prism(kind, round(w), 0, h, tone, o);
        prism('plain', round(w * 0.7), h, h + 7, '#dfe5e8', o);
      } else if (form === 'twin') {
        for (const s of [-1, 1]) prism(kind, rect(w * 0.42, d), 0, h * (s > 0 ? 1 : 0.88), tone, { ...o, x: o.x + Math.cos(a) * s * w * 0.27, z: o.z + Math.sin(a) * s * w * 0.27 });
        prism('glass', rect(w * 0.5, d * 0.6), h * 0.5, h * 0.56, '#ffffff', o);
      } else if (form === 'wedge') {
        prism(kind, rect(w, d), 0, h, tone, o);
        prism('glass', rect(w, d), h, h * 1.13, '#eaf3f8', { ...o, top: 0.35 });
      } else {
        prism('stone', rect(w * 1.25, d * 1.2), 0, Math.min(h * 0.16, 26), '#d8cdbb', o);
        prism(kind, rect(w, d), 0, h, tone, o);
        prism('plain', rect(w * 0.5, d * 0.45), h, h + 6 + rnd() * 6, '#a9b0b4', o);
      }
    };
    // the towers everyone knows it by, then the rest of downtown round them, and a second cluster along the shore
    for (const q of [[0.05, 960, 46, 262, 'glass', 'taper'], [-0.03, 940, 42, 205, 'stone', 'deco'], [0.13, 930, 48, 186, 'glass', 'wedge'], [0.2, 985, 50, 168, 'bands', 'twin'], [-0.1, 990, 40, 172, 'glass', 'round'], [-0.4, 950, 40, 148, 'glass', 'wedge'], [-0.46, 985, 38, 120, 'stone', 'deco']]) tower(...q);
    for (let i = 0; i < 190; i++) {
      const g = (rnd() + rnd() + rnd() - 1.5) * 0.2;
      const near2 = rnd() < 0.24;
      const kind = ['glass', 'stone', 'bands', 'glass'][Math.floor(rnd() * 4)];
      tower((near2 ? -0.42 : 0.05) + g * (near2 ? 0.7 : 1.15), 925 + rnd() * 190, 22 + rnd() * 18, (near2 ? 40 : 52) + rnd() * rnd() * 110 * (1 - Math.abs(g) * 2), kind, ['', '', '', 'deco', 'wedge', 'round'][Math.floor(rnd() * 6)]);
    }
    // the low streets, four or five deep, right along
    for (let i = 0; i < 380; i++) {
      const a = (rnd() - 0.5) * 1.7;
      const r = 905 + rnd() * 170;
      const h = 6 + rnd() * 11 + Math.exp(-(a * a) / 0.08) * rnd() * 20;
      prism(rnd() < 0.62 ? 'stone' : 'bands', rect(13 + rnd() * 20, 12 + rnd() * 11), 0, h, TONE.stone[Math.floor(rnd() * 5)], { x: Math.sin(a) * r, z: -Math.cos(a) * r, turn: a + (rnd() - 0.5) * 0.24, roof: '#8f8d88' });
    }
    // the harbor wall, and the trees along it
    const N = 60;
    for (let i = 0; i < N; i++) {
      const [a, b] = [-0.9 + (1.8 * i) / N, -0.9 + (1.8 * (i + 1)) / N];
      const m = (a + b) / 2;
      prism('plain', rect(1.8 * 884 / N + 2, 16), 0, 4.6, '#9a958a', { x: Math.sin(m) * 884, z: -Math.cos(m) * 884, turn: m, roof: '#9a9c88' });
      for (let j = 0; j < 4; j++) if (rnd() < 0.72) {
        const q = m + (rnd() - 0.5) * 0.028;
        const w = 7 + rnd() * 6;
        const h = 5 + rnd() * 4;
        prism('plain', round(w, 7), 6, 6 + h * 0.6, rnd() < 0.5 ? '#54724a' : '#466642', { x: Math.sin(q) * 889, z: -Math.cos(q) * 889, top: 0.86, roof: '#5f7f52' });
        prism('plain', round(w * 0.86, 7), 6 + h * 0.6, 6 + h, '#5f7f52', { x: Math.sin(q) * 889, z: -Math.cos(q) * 889, top: 0.4, roof: '#6a8a5a' });
      }
    }
    CITY = new THREE.Group();
    for (const k in parts) {
      let map = null;
      if (FRONTS[k]) {
        const c = document.createElement('canvas');
        c.width = c.height = 512;
        FRONTS[k][1](c.getContext('2d'), mulberry32(k.length * 9));
        map = new THREE.CanvasTexture(c);
        map.wrapS = map.wrapT = THREE.RepeatWrapping;
        map.colorSpace = THREE.SRGBColorSpace;
        map.anisotropy = 8;
      }
      const mat = new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide, fog: false });
      // (all seen through a mile of air off the water: thickest low down, so their feet are lost in it)
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.uAir = { value: HAZE };
        sh.uniforms.uLit = LIT;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOn;').replace('#include <project_vertex>', '#include <project_vertex>\nvOn = position;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOn; uniform vec3 uAir; uniform float uLit;')
          .replace('#include <opaque_fragment>', 'float deep = smoothstep(900.0, 1130.0, length(vOn.xz));\noutgoingLight = mix(outgoingLight * 1.06, uAir, clamp(0.3 + deep * 0.24 + 0.26 * exp(-max(vOn.y, 0.0) / 26.0), 0.0, 0.78));\n#ifdef USE_MAP\nvec2 rm = floor(vMapUv * vec2(20.0, 16.0)); float on = fract(sin(dot(rm, vec2(12.9898, 78.233)) + floor(vOn.x * 0.05) * 3.1) * 43758.5453);\nvec2 rf = fract(vMapUv * vec2(20.0, 16.0)); on *= step(0.25, rf.y) * step(0.2, rf.x);\noutgoingLight += vec3(1.0, 0.58, 0.24) * step(0.9, on) * uLit * (0.1 + 0.3 * fract(on * 37.0)) * (1.0 - deep * 0.6);\n#endif\n#include <opaque_fragment>');
      };
      CITY.add(new THREE.Mesh(mergeGeometries(parts[k]), mat));
    }
  }
  const g = new THREE.Group();
  g.add(CITY);
  g.position.set(at.x, -4, at.y);
  g.rotation.y = -way;
  return g;
}
