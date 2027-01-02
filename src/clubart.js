// Studio renders of real-looking club heads (driver, fairway wood, irons, wedges, putter),
// built in 3D and lit like a product shot, then drawn into ordinary 2D canvases for the HUD and
// the shot report. Views: 'face' (straight at the face), 'toe' (side-on, shows loft), 'top' (from above).
//
// Head space (metres): x heel(−) → toe(+), y up (sole on y = 0), z towards the target (face on z = 0).
// Heads are built with an upright face; loft leans it back about the leading edge: heights shrink by
// cos(loft) and slide back by sin(loft), so the face keeps its length and the sole stays on the
// ground. The shaft is kept out of the lean.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { dimpleBumpCanvas } from './ballart.js';
import { printMark } from './logos.js';

export const BALL_R = 0.02135;
let R = null; // renderer, scene, camera — made on first use

function setup() {
  if (R) return R;
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.debug.checkShaderErrors = false; // (asking after each one holds everything up)
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.02).texture;
  const key = new THREE.DirectionalLight(0xfff4e6, 1.8);
  key.position.set(0.5, 1, 0.9);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xbfd8ff, 1.1);
  rim.position.set(-0.9, 0.6, -0.7);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffffff, 0.35);
  fill.position.set(0, -0.3, 1);
  scene.add(fill);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.001, 10);
  R = { renderer, scene, camera, heads: new Map(), ball: null };
  return R;
}

/** The little studio itself (for the trophies: see career/cups.js). */
export const clubStudio = () => setup();

// ── Materials ──
function canvasTex(draw, w = 512, h = 256) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** Milled face with grooves (irons), score lines (woods) or a fine-milled insert (putter). */
function faceTexture(kind) {
  return canvasTex((ctx, w, h) => {
    const base = { wood: '#3a3f45', wedge: '#aab0b5', iron: '#c3c9ce', putter: '#9aa1a6' }[kind];
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    // fine milling: concentric arcs from below the face
    ctx.lineWidth = 1;
    for (let r = 4; r < w * 1.4; r += 2.5) {
      ctx.strokeStyle = `rgba(255,255,255,${kind === 'wood' ? 0.05 : 0.08 + 0.04 * Math.sin(r * 0.21)})`;
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 2.1, r, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
    }
    if (kind === 'wood') {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      for (let i = 0; i < 6; i++) ctx.fillRect(w * 0.32, h * (0.24 + i * 0.095), w * 0.36, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(w * 0.497, h * 0.1, 3, h * 0.1); // centre mark
    } else if (kind === 'putter') {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      for (let i = 0; i < 26; i++) ctx.fillRect(0, i * (h / 26), w, 2);
    } else {
      const wedge = kind === 'wedge';
      const [x0, x1] = [w * 0.16, w * 0.74];
      ctx.fillStyle = wedge ? '#6d7276' : '#8e9499';
      ctx.fillRect(x0, 0, x1 - x0, h);
      for (let i = 0; i < 5200; i++) {
        ctx.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${0.05 + 0.08 * Math.random()})`;
        ctx.fillRect(x0 + Math.random() * (x1 - x0), Math.random() * h, 1.6, 1.6);
      }
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillRect(x1, 0, 1.5, h);
      const n = wedge ? 16 : 14;
      for (let i = 0; i < n; i++) {
        const y = h * (0.1 + i * (wedge ? 0.052 : 0.058));
        ctx.fillStyle = 'rgba(14,17,20,0.78)';
        ctx.fillRect(x0 + 6, y, x1 - x0 - 12, 4);
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.fillRect(x0 + 6, y + 4, x1 - x0 - 12, 1.4);
      }
    }
  });
}
/** Carbon fibre twill for the woods' crowns: dark, the weave showing where the light catches it. */
let CARBON = null;
function carbonTex() {
  if (CARBON) return CARBON;
  CARBON = canvasTex((ctx, w, h) => {
    ctx.fillStyle = '#0c0e11';
    ctx.fillRect(0, 0, w, h);
    const n = 16;
    const cw = w / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const on = (i + j) % 4 < 2; // 2×2 twill
        const gr = on ? ctx.createLinearGradient(i * cw, 0, (i + 1) * cw, 0) : ctx.createLinearGradient(0, j * cw, 0, (j + 1) * cw);
        gr.addColorStop(0, 'rgba(255,255,255,0.02)');
        gr.addColorStop(0.5, 'rgba(255,255,255,0.11)');
        gr.addColorStop(1, 'rgba(255,255,255,0.02)');
        ctx.fillStyle = gr;
        ctx.fillRect(i * cw + 0.5, j * cw + 0.5, cw - 1, cw - 1);
      }
  }, 256, 256);
  CARBON.wrapS = CARBON.wrapT = THREE.RepeatWrapping;
  CARBON.repeat.set(10, 4);
  return CARBON;
}
/** The fine lines polishing leaves in steel: what keeps a flat side from looking like paper. */
let BRUSHED = null;
function brushed() {
  if (BRUSHED) return BRUSHED;
  BRUSHED = canvasTex((ctx, w, h) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const v = Math.random() < 0.5 ? 0 : 255;
      ctx.fillStyle = `rgba(${v},${v},${v},${0.04 + 0.12 * Math.random()})`;
      ctx.fillRect(Math.random() * w - 40, Math.random() * h, 30 + Math.random() * w * 0.7, 0.6 + Math.random());
    }
  }, 256, 256);
  BRUSHED.colorSpace = THREE.NoColorSpace;
  BRUSHED.wrapS = BRUSHED.wrapT = THREE.RepeatWrapping;
  return BRUSHED;
}
const MAT = {
  forged: () => new THREE.MeshPhysicalMaterial({ color: 0xc9ced2, metalness: 1, roughness: 0.36, roughnessMap: brushed(), bumpMap: brushed(), bumpScale: 0.35 }),
  raw: () => new THREE.MeshPhysicalMaterial({ color: 0xa9adb0, metalness: 1, roughness: 0.46, roughnessMap: brushed(), bumpMap: brushed(), bumpScale: 0.4 }),
  chrome: () => new THREE.MeshPhysicalMaterial({ color: 0xdfe4e8, metalness: 1, roughness: 0.12 }),
  satin: () => new THREE.MeshPhysicalMaterial({ color: 0xb4b9bd, metalness: 1, roughness: 0.34 }),
  crown: () => new THREE.MeshPhysicalMaterial({ map: carbonTex(), color: 0x8a9098, metalness: 0.05, roughness: 0.5, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 0.34 }),
  badge: () => new THREE.MeshPhysicalMaterial({ color: 0x1d3e70, metalness: 0.6, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 }),
  steel: () => new THREE.MeshPhysicalMaterial({ color: 0xb9bfc5, metalness: 1, roughness: 0.3, envMapIntensity: 0.72 }),
  gun: () => new THREE.MeshPhysicalMaterial({ color: 0x6b7075, metalness: 1, roughness: 0.34, envMapIntensity: 0.75 }),
  pearl: () => new THREE.MeshPhysicalMaterial({ color: 0xdfe3e6, metalness: 0.15, roughness: 0.34, clearcoat: 0.8, clearcoatRoughness: 0.15 }),
  graphite: () => new THREE.MeshPhysicalMaterial({ color: 0x1b1f24, metalness: 0.3, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08 }),
  ink: () => new THREE.MeshBasicMaterial({ color: 0x16191c, side: THREE.DoubleSide }),
  sole: () => new THREE.MeshPhysicalMaterial({ color: 0x8a9299, metalness: 1, roughness: 0.26 }),
  black: () => new THREE.MeshPhysicalMaterial({ color: 0x14171a, metalness: 0.4, roughness: 0.32 }),
  shaft: () => new THREE.MeshPhysicalMaterial({ color: 0xd3d8dc, metalness: 1, roughness: 0.16 }),
  white: () => new THREE.MeshBasicMaterial({ color: 0xf4f1ea, side: THREE.DoubleSide }),
};
function faceMat(kind, minX, minY, sizeX, sizeY) {
  const t = faceTexture(kind);
  t.repeat.set(1 / sizeX, 1 / sizeY);
  t.offset.set(-minX / sizeX, -minY / sizeY);
  return new THREE.MeshPhysicalMaterial({ map: t, metalness: 0.75, roughness: kind === 'wood' ? 0.55 : 0.42, envMapIntensity: kind === 'wood' ? 0.8 : 0.62 });
}

// ── Heads ──
/** A badge: the mark and a word, on a plate. b: [its colour ('' for none), the print's, whose mark, a word]. wide: how many times as wide as it's high. Gives a texture. */
function stamp([back, ink, mark, word], wide = 2.6) {
  const h = 128;
  const c = document.createElement('canvas');
  c.width = Math.round(h * wide);
  c.height = h;
  const x = c.getContext('2d');
  if (back) {
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, back);
    g.addColorStop(1, back);
    x.fillStyle = g;
    x.beginPath();
    x.roundRect(3, 3, c.width - 6, h - 6, h * 0.16);
    x.fill();
    x.strokeStyle = ink;
    x.lineWidth = 4;
    x.stroke();
  }
  const tall = wide < 1.3 ? h * 0.8 : h * 0.64;
  x.font = `700 ${h * 0.5}px "Barlow Condensed", "Arial Narrow", sans-serif`;
  const room = wide < 1.3 || !word ? 0 : Math.min(x.measureText(word).width, c.width - tall - h * 0.45);
  const at = (c.width - tall - (room ? room + h * 0.1 : 0)) / 2;
  printMark(x, mark, at, (h - tall) / 2, tall, ink, back || 'rgba(0,0,0,0)');
  if (room) {
    x.fillStyle = ink;
    x.textBaseline = 'middle';
    x.fillText(word, at + tall + h * 0.1, h * 0.53, room);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/**
 * What's in the bag. putter: blade, mallet or balanced (see gear.js). driver, wood: { id, crown, accent, line: colours, design: see paint in woodHead,
 * shape: 'round' | 'square' | 'pear' | 'wing' | 'long', matte, flake, weight, band, mark: 'tri' | 'line' | 'dots' }; iron: { id, finish, line, back: see BACKS,
 * badge: [its colour, the print's, whose mark, a word], tip: the collar's colour, shaft }; putt: { id, main, line }; each null for the plain ones (see career/shop.js).
 */
export const STYLE = { putter: 'blade', driver: null, wood: null, iron: null, putt: null };
/** Which of all that a club's drawn from, as a few letters. */
export const styleOf = (club) => (club?.putter ? (STYLE.putt ? STYLE.putt.id : '') : club?.wood || club?.id === 'DR' ? (club.id === 'DR' ? STYLE.driver : STYLE.wood)?.id || '' : STYLE.iron?.id || '');
/**
 * What the dearest of them are made from. folded: steel folded over and over, its layers showing as lines on water; star: iron that fell out of the
 * sky, all crossing splinters; burl: the knotted foot of a walnut. Each gives 0 (dark) to 1 at a spot (both about 0 to 1 across the club).
 */
const wob = (x, y) => Math.sin(x * 9.1 + 2.3 * Math.sin(y * 7.3 + 1.1)) + Math.sin(y * 11.7 + 2.1 * Math.sin(x * 5.9 + 4.2)) + 0.5 * Math.sin((x + y) * 17.3 + 1.7 * Math.sin((x - y) * 13.1));
const GRAIN = {
  folded: (x, y) => 0.5 + 0.5 * Math.sin((y * 2.2 + 0.32 * wob(x * 0.9, y * 0.9)) * 34),
  star: (x, y) => {
    let v = 0.5;
    for (const [a, k] of [[0.35, 31], [1.4, 27], [2.44, 35]]) {
      const u = x * Math.cos(a) + y * Math.sin(a);
      const w = y * Math.cos(a) - x * Math.sin(a);
      const n = Math.floor(u * k);
      const r = Math.abs(Math.sin(n * 91.7 + a * 50) * 437.5) % 1;
      const along = Math.abs(Math.sin(Math.floor(w * 5 + r * 9) * 37.1 + n * 7.7 + a) * 91.3) % 1;
      if (along > 0.42) v = 0.15 + 0.85 * r;
    }
    return v;
  },
  burl: (x, y) => {
    const q = wob(x * 0.62 + 0.4, y * 0.62);
    return Math.max(0, Math.min(1, 0.5 + 0.34 * Math.sin(q * 7.5) + 0.2 * Math.sin(q * 23 + x * 9) + 0.12 * Math.sin(x * 190 + 6 * q)));
  },
};
const grainMaps = {};
/** …as a picture to go over a metal part. */
function grainMap(kind) {
  if (!GRAIN[kind]) return null;
  return (grainMaps[kind] ??= (() => {
    const t = canvasTex((ctx, w, h) => {
      const img = ctx.createImageData(w, h);
      for (let i = 0; i < w * h; i++) {
        const v = (kind === 'folded' ? 0.36 + 0.64 * GRAIN[kind]((i % w) / w, Math.floor(i / w) / h) ** 0.8 : 0.5 + 0.5 * GRAIN[kind]((i % w) / w, Math.floor(i / w) / h)) * 255;
        img.data.set([v, v, v, 255], i * 4);
      }
      ctx.putImageData(img, 0, 0);
    }, 512, 512);
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
    t.anisotropy = 8;
    return t;
  })());
}
const painted = (mat, c, more) => {
  if (c) mat.color.set(c);
  return Object.assign(mat, more);
};

const mm = (v) => v / 1000;
/** Points round a closed, rounded outline given in mm. */
function outlineOf(pts, n = 120) {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(mm(x), mm(y), 0)), true, 'centripetal');
  return c.getSpacedPoints(n).slice(0, n);
}
/**
 * A solid from an outline: rings of it, one after another, each drawn in by so much and set at some depth, joined up, with a cap on
 * the last. rings: [inset, z(y)] (metres). Smooth all over, so it catches the light like something milled and polished.
 */
function ringed(out, rings, mat, cap = true) {
  const n = out.length;
  const mid = out.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / n);
  const nor = out.map((_, i) => {
    const t = out[(i + 1) % n].clone().sub(out[(i + n - 1) % n]).normalize();
    const v = new THREE.Vector3(-t.y, t.x, 0);
    return v.dot(mid.clone().sub(out[i])) < 0 ? v.negate() : v;
  });
  const pos = [];
  const idx = [];
  for (const [inset, z] of rings) out.forEach((p, i) => pos.push(p.x + nor[i].x * inset, p.y + nor[i].y * inset, z(p.y + nor[i].y * inset)));
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [a, b, c, d] = [r * n + i, r * n + j, (r + 1) * n + i, (r + 1) * n + j];
    idx.push(a, c, b, b, c, d);
  }
  if (cap) {
    const at = (rings.length - 1) * n;
    pos.push(mid.x, mid.y, rings[rings.length - 1][1](mid.y));
    for (let i = 0; i < n; i++) idx.push(at + i, pos.length / 3 - 1, at + ((i + 1) % n));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.material.side = THREE.DoubleSide;
  return m;
}
/** A tube along a line of points, thick or thin as it goes. pts: [x, y, z, radius] in mm. */
function tube(pts, mat, seg = 40, round = 24) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(mm(p[0]), mm(p[1]), mm(p[2]))));
  const g = new THREE.TubeGeometry(c, seg, 1, round, false);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    const o = c.getPointAt(i / seg);
    const t = c.getUtoTmapping(i / seg) * (pts.length - 1);
    const k = Math.min(pts.length - 2, Math.floor(t));
    const r = mm(pts[k][3] + (pts[k + 1][3] - pts[k][3]) * (t - k));
    for (let j = 0; j <= round; j++) {
      const at = i * (round + 1) + j;
      v.fromBufferAttribute(p, at).sub(o).multiplyScalar(r).add(o);
      p.setXYZ(at, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}
/** The shaft going into the head at (x, y, z), rising towards his hands: a ferrule, then the steel. lie: degrees; in mm. */
function shaftUp(group, x, y, z, lie, { steel = MAT.shaft(), ferrule = 5.2, r = 4.7, tip = null } = {}) {
  const tilt = ((90 - lie) * Math.PI) / 180;
  const dir = new THREE.Vector3(-Math.sin(tilt), Math.cos(tilt), 0);
  const shaft = new THREE.Group();
  shaft.userData.base = new THREE.Vector3(mm(x), mm(y), mm(z));
  const add = (from, len, r0, r1, m) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(mm(r1), mm(r0), mm(len), 28), m);
    c.position.copy(dir).multiplyScalar(mm(from + len / 2));
    c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    shaft.add(c);
  };
  if (ferrule) {
    add(-1, 19, ferrule + 1.1, ferrule, MAT.black());
    if (tip) add(8, 6, ferrule + 1.0, ferrule + 0.75, painted(MAT.black(), tip));
    add(3, 1.2, ferrule + 1.25, ferrule + 1.2, MAT.chrome());
  }
  add(ferrule ? 17 : -4, 620, r, r + 1.2, steel);
  group.add(shaft);
  group.userData.shaft = shaft;
}

/** A wood: a deep glossy crown, a satin band behind the face, a rounded back. p: its size, in mm. */
function woodHead(p) {
  const g = new THREE.Group();
  const { a, back, top, bot, lie } = p;
  const front = 6; // (how far the face bulges forward of the crown's widest)
  const cy = bot;
  const N = 128;
  const M = 40;
  // looked down on: nearly straight across the front, widest just behind it, then round to the back, a touch fuller on the toe side
  const W = p === WOOD.DR ? STYLE.driver : STYLE.wood;
  const [round, deep] = { square: [0.52, 0.72], pear: [1.02, 1.12], wing: [0.5, 0.86], long: [0.9, 1.3] }[W?.shape] || [0.84, 1.02];
  const notch = (c) => (W?.shape === 'wing' ? 1 - 0.2 * Math.exp(-((c / 0.42) ** 2)) : 1);
  const rim = (th) => {
    const c = Math.cos(th);
    const s = Math.sin(th);
    if (s >= 0) return [a * Math.sign(c) * Math.abs(c) ** 0.62, front * s ** 0.8]; // the front
    const u = -s;
    const x = a * Math.sign(c) * Math.abs(c) ** round * (1 - 0.04 * u);
    return [x - 4 * u * u, -back * notch(c) * u ** deep * (c < 0 ? 1 - 0.05 * -c : 1)];
  };
  let crownArt = null;
  const dome = (up) => {
    const pos = [];
    const idx = [];
    const uv = [];
    for (let j = 0; j <= M; j++) {
      const t = j / M; // 0 the rim … 1 the top (or bottom)
      const f = Math.cos((t * Math.PI) / 2);
      const hgt = Math.sin((t * Math.PI) / 2);
      for (let i = 0; i <= N; i++) {
        const th = (i / N) * Math.PI * 2;
        const [x, z] = rim(th);
        const fr = Math.max(0, Math.sin(th));
        const k = f + (1 - f) * 0; // (towards the highest point, a third of the way back)
        const zc = -back * 0.3;
        // the face stands up straight: the front of the dome is held out
        const kz = fr > 0 ? 1 - (1 - f) ** (1 + 2.6 * fr) : k;
        const px = x * k ** (fr > 0 ? 0.9 : 1);
        const pz = zc + (z - zc) * kz;
        pos.push(mm(px), mm(cy + (up ? top : -bot) * hgt), mm(pz - front));
        if (up && W) uv.push(px / (2 * a) + 0.5, 1 - (pz - front) / -back);
        else uv.push(px / 120 + 0.5, pz / 120);
      }
    }
    const w = N + 1;
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
      const q = j * w + i;
      if (up) idx.push(q, q + 1, q + w, q + 1, q + w + 1, q + w);
      else idx.push(q, q + w, q + 1, q + 1, q + w, q + w + 1);
    }
    const b = new THREE.BufferGeometry();
    b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    b.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    b.setIndex(idx);
    b.computeVertexNormals();
    if (up && W) {
      // (painted: two colours, and where one gives way to the other)
      const [c0, c1, c2] = [W.crown, W.accent, W.line || W.accent].map((c) => new THREE.Color(c));
      const paint = {
        front: (x, z) => 0.2 + 0.08 * x * x - z, back: (x, z) => z - 0.66 + 0.3 * x * x, ring: (x, z) => 0.035 - Math.abs(Math.hypot(x * 0.96, (z - 0.46) * 1.9) - 0.86),
        split: (x, z) => x * 0.8 + 0.5 * (z - 0.5) - 0.12, stripe: (x) => 0.085 - Math.abs(x), twin: (x) => 0.035 - Math.abs(Math.abs(x) - 0.2), chevron: (x, z) => 0.055 - Math.abs(z - 0.26 - Math.abs(x) * 0.62),
        burst: (x, z) => (Math.cos(Math.atan2(x, z + 0.25) * 24) * 0.11 + 0.01) * (z > 0.3 ? 1 : 0) - (z > 0.3 ? 0 : 1), tips: (x, z) => Math.abs(x) + 0.22 * z - 0.84,
      }[W.design] || (() => -1);
      const n = 512;
      const cv = document.createElement('canvas');
      cv.width = cv.height = n;
      const cx = cv.getContext('2d');
      const img = cx.createImageData(n, n);
      const put = (i, c) => [c.r, c.g, c.b].forEach((v, k) => (img.data[i + k] = 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)));
      const mix = new THREE.Color();
      for (let i = 0; i < img.data.length; i += 4) {
        const [x, z] = [(((i / 4) % n) / n) * 2 - 1, Math.floor(i / 4 / n) / n]; // (x: −1 heel … 1 toe; z: 0 the front … 1 the back)
        img.data[i + 3] = 255;
        const at = paint(x, z);
        const k = W.design === 'fade' ? Math.max(0, Math.min(1, z * 1.25 - 0.1)) ** 1.4 : Math.max(0, Math.min(1, at * 130 + 0.5));
        const j = W.line && W.design !== 'fade' ? Math.max(0, Math.min(1, (0.02 - Math.abs(at + 0.052)) * 130 + 0.5)) : 0;
        mix.copy(c0);
        // (wood with its figure in it, or splinters of sky iron)
        if (W.grain) mix.multiplyScalar(0.3 + 1.1 * GRAIN[W.grain](x * 0.5 + 0.5, z));
        put(i, mix.lerp(c1, k).lerp(c2, j));
      }
      cx.putImageData(img, 0, 0);
      crownArt = new THREE.CanvasTexture(cv);
      crownArt.colorSpace = THREE.SRGBColorSpace;
      crownArt.anisotropy = 8;
    }
    return b;
  };
  const top3 = dome(true);
  const crown = W ? Object.assign(MAT.crown(), { map: crownArt, roughness: W.matte ? 0.62 : 0.34, metalness: W.flake ? 0.7 : 0.25, clearcoat: W.matte ? 0.12 : 1, clearcoatRoughness: W.matte ? 0.5 : 0.06 }) : MAT.crown();
  if (W) crown.color.set(0xffffff);
  crown.side = THREE.DoubleSide;
  const sole = MAT.sole();
  sole.side = THREE.DoubleSide;
  g.add(new THREE.Mesh(top3, crown));
  g.add(new THREE.Mesh(dome(false), sole));
  // the face: its own plate, with a fine bright edge along the top
  const fw = a * 0.9;
  const face = outlineOf([[-fw, cy - bot * 0.1], [-fw * 0.72, cy - bot * 0.72], [0, cy - bot * 0.9], [fw * 0.72, cy - bot * 0.72], [fw, cy + top * 0.06], [fw * 0.74, cy + top * 0.62], [0, cy + top * 0.82], [-fw * 0.7, cy + top * 0.56]]);
  g.add(ringed(face, [[0, () => mm(-5)], [0, () => mm(-1)], [mm(0.8), () => 0]], MAT.satin(), false));
  const shape = new THREE.Shape(face.map((q) => new THREE.Vector2(q.x, q.y)));
  const fg = new THREE.ShapeGeometry(shape);
  fg.translate(0, 0, 0.00006);
  g.add(new THREE.Mesh(fg, faceMat('wood', -mm(fw), mm(cy - bot * 0.9), mm(fw * 2), mm(top * 0.82 + bot * 0.9))));
  if (W?.weight) {
    // (a weight let into the back of it)
    const at = -(front + back * notch(0)) + 3;
    const disc = (r, len, mat, z) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(mm(r), mm(r), mm(len), 32), mat);
      m.rotation.x = Math.PI / 2;
      m.position.set(0, mm(cy - 1), mm(z));
      g.add(m);
    };
    disc(8.6, 9, MAT.black(), at + 1);
    disc(6.8, 9, painted(MAT.satin(), W.weight), at - 0.6);
  }
  if (W?.band) {
    // (a bright line round the back, where the top meets the sole)
    const run = Array.from({ length: 49 }, (_, i) => rim(Math.PI + 0.1 + (i / 48) * (Math.PI - 0.2))).map(([x, z]) => new THREE.Vector3(mm(x * 1.002), mm(cy - 0.4), mm(z * 1.002 - front)));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(run), 120, mm(1.1), 10), painted(MAT.satin(), W.band)));
  }
  // the mark to line it up by
  const tri = new THREE.Shape();
  const wide = W?.mark === 'line' ? 1 : 2.6;
  tri.moveTo(-mm(wide), 0);
  tri.lineTo(mm(wide), 0);
  if (W?.mark === 'line') tri.lineTo(mm(wide), -mm(17)), tri.lineTo(-mm(wide), -mm(17));
  else tri.lineTo(0, -mm(W?.mark === 'dots' ? 2.5 : 6));
  tri.closePath();
  const mark = new THREE.Mesh(new THREE.ShapeGeometry(tri), painted(MAT.white(), W?.mark === 'line' ? W.line || W.accent : null));
  mark.rotation.x = -Math.PI / 2;
  mark.position.set(0, mm(cy + top * (W?.mark === 'line' ? 1.006 : 0.985)), -mm(front + back * 0.13));
  g.add(mark);
  // the neck, up out of the heel
  const hx = -a * 0.86;
  const tilt = ((90 - lie) * Math.PI) / 180;
  const [dx, dy] = [-Math.sin(tilt), Math.cos(tilt)];
  const hy = cy + top * 0.42;
  g.add(tube([[hx + 9, hy - 9, -14, 11], [hx + 2, hy + 1, -14, 8.6], [hx + dx * 12, hy + dy * 12, -14, 7], [hx + dx * 26, hy + dy * 26, -14, 6.6]], MAT.black()));
  shaftUp(g, hx + dx * 25, hy + dy * 25, -14, lie, { steel: MAT.graphite() });
  g.userData.face = { x: 0, y: mm(cy + top * 0.1), hw: mm(fw), hh: mm((top * 0.82 + bot * 0.9) / 2) };
  g.userData.kind = 'wood';
  return g;
}

/** The backs of irons: how thick each is behind (mm), across the head and up it (yy: up from the sole, along the lie of it), and q from its edge, 1, to its middle, 0. */
const BACKS = {
  // one smooth swell of steel low down, and a clean thin blade above it
  blade: { sole: 12, at: (yy, q, up) => 8.6 - 0.8 * up(6, 15, yy) - 5 * up(17, 31, yy), rim: () => 2.5 },
  // a big friendly one: a wide sole, a thick frame, a deep pocket
  wide: { sole: 21, big: 1.05, at: () => 3.4, rim: (q, up) => 2.4 + 6 * up(0.73, 0.79, q) },
  // filled in all the way up, its edges cut back
  hollow: { sole: 15, at: (yy, q, up) => 9 - 5.4 * up(0.84, 0.965, q) - 0.9 * (up(21, 21.8, yy) - up(23.4, 24.2, yy)), rim: () => 2.5 },
  // two struts from the sole to the corners
  wing: { sole: 15, at: (yy, q, up, x, y) => {
    const away = (ax, ay, bx, by) => {
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
      return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay));
    };
    return 2.9 + 6 * (1 - up(3, 4.6, Math.min(away(4, 8, 40, 52), away(4, 8, -36, 28))));
  }, rim: (q, up) => 2.5 + 3.4 * up(0.85, 0.9, q) },
  // steps, like a terrace
  tier: { sole: 15, at: (yy, q, up) => 10.4 - 2.1 * up(11, 12, yy) - 2.1 * up(18.5, 19.5, yy) - 2 * up(26, 27, yy) - 1.3 * up(33.5, 34.5, yy), rim: () => 2.6 },
};
/**
 * An iron or a wedge: a thin top edge, a wide sole, and a neck that comes forward of the face a little. The back's worked out point by
 * point, like something forged: thick along the sole, a bar of steel behind where it hits the ball, and a hollow above that with a rim
 * round it (a wedge is plainer: just the bar, thinning to the top). fine: for close up (the golfer's own needs far less).
 */
function ironHead(wedge, fine) {
  const g = new THREE.Group();
  const T = wedge ? 60 : 55;
  const pts = wedge
    ? [[-35, 5], [-18, 1.2], [4, 0], [24, 2], [38, 9], [45, 24], [45, 41], [38, 54], [27, 60], [15, 57], [-6, 44], [-25, 32], [-36, 26], [-40, 15]]
    : [[-35, 4.5], [-18, 1.2], [4, 0], [25, 1.8], [38, 8], [44, 21], [44, 37], [38, 49], [28, 55], [17, 53], [-4, 42.5], [-25, 32], [-36, 26], [-40, 15]];
  const n = fine ? 160 : 72;
  const out = outlineOf(pts, n).map((p) => [p.x * 1000, p.y * 1000]);
  const F = STYLE.iron;
  const B = (!wedge && BACKS[F?.back]) || null;
  if (B?.big) out.forEach((q) => ((q[0] = 4 + (q[0] - 4) * B.big), (q[1] *= B.big)));
  const steel = painted(wedge ? MAT.raw() : MAT.forged(), F?.finish, { ...(F?.gloss ? { roughness: 0.16 } : {}), ...(F?.grain ? { map: grainMap(F.grain), roughness: 0.27 } : {}) });
  steel.side = THREE.DoubleSide;
  const up = (a, b, v) => {
    const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  // how thick it is there (mm). q: 1 at the edge … 0 the middle
  const thick = (x, y, q) => {
    const sole = 3.4 + (wedge ? 18 : 15.5) * Math.exp(-((Math.max(0, y) / 9.5) ** 2));
    const yy = y - 0.17 * x;
    if (B) return Math.max(3.4 + B.sole * Math.exp(-((Math.max(0, y) / (B.big ? 12 : 9.5)) ** 2)), B.at(yy, q, up, x, y), B.rim(q, up));
    const bar = wedge ? 8.2 - 1.6 * up(8, 24, yy) - 2.9 * up(26, 30, yy) - 0.9 * up(32, 54, yy) : 9 - 1.2 * up(8, 19, yy) - 5 * up(20.5, 24, yy);
    const rim = wedge ? 0 : (2.9 - 0.012 * (y - 20)) * up(0.8, 0.87, q) + 2.6;
    return Math.max(sole, bar, rim);
  };
  const [mx, my] = [4, 26];
  const pos = [];
  const uv = [];
  const idx = [];
  let rows = 0;
  const ring = (q, z) => {
    for (const [ox, oy] of out) {
      const x = mx + (ox - mx) * q;
      const y = my + (oy - my) * q;
      pos.push(mm(x), mm(y), mm(z(x, y, q)));
      uv.push(x / 40, y / 40);
    }
    return rows++;
  };
  const join = (a, b) => {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      idx.push(a * n + i, b * n + i, a * n + j, a * n + j, b * n + i, b * n + j);
    }
  };
  // the front edge, eased; the side; then in over the back (each its own run of rings, so the corners between stay crisp)
  const run = (list) => list.reduce((was, [q, z]) => {
    const at = ring(q, z);
    if (was != null) join(was, at);
    return at;
  }, null);
  run([[0.965, () => 0], [0.985, () => -0.25], [1, () => -1]]);
  run([[1, () => -1], [1, (x, y) => -0.5 * thick(x, y, 1)], [1, (x, y) => 0.7 - thick(x, y, 1)]]);
  run([[1, (x, y) => 0.7 - thick(x, y, 1)], [0.99, (x, y) => 0.2 - thick(x, y, 0.99)], [0.975, (x, y) => -thick(x, y, 0.975)]]);
  const m = fine ? 46 : 14;
  const back = [];
  for (let i = 0; i <= m; i++) back.push([0.975 * (1 - i / m) + 0.0001, (x, y, q) => -thick(x, y, q)]);
  run(back);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  g.add(new THREE.Mesh(geo, steel));
  const fg = new THREE.ShapeGeometry(new THREE.Shape(out.map(([x, y]) => new THREE.Vector2(mm(mx + (x - mx) * 0.968), mm(my + (y - my) * 0.968)))));
  fg.translate(0, 0, 0.00005);
  g.add(new THREE.Mesh(fg, faceMat(wedge ? 'wedge' : 'iron', -mm(40), 0, mm(85), mm(T))));
  // a slim dark line let into the bar, along the top of it
  if (F?.badge && !wedge) {
    // (a plate with the maker's mark on it, in the hollow or on the flat)
    const [w, h, x, y] = { wide: [33, 12.5, 7, 29], hollow: [34, 12, 7, 33], wing: [20, 13, 9, 38], tier: [26, 6.2, 6, 24.3], blade: [15, 15, 24, 41] }[F.back] || [26, 9, 7, 32];
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(mm(w), mm(h)), new THREE.MeshPhysicalMaterial({ map: stamp(F.badge, w / h), transparent: true, metalness: 0.35, roughness: 0.4, clearcoat: 0.6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
    const d = Math.max(...[[0, 0], [-w / 2, 0], [w / 2, 0], [0, -h / 2], [0, h / 2]].map(([a, b]) => thick(x + a * 0.9, y + b * 0.9 + 0.17 * a, 0.4)));
    plate.position.set(mm(x), mm(y), -mm(d + 0.25));
    plate.rotation.z = Math.atan(0.17);
    g.add(plate);
  }
  const inlay = new THREE.Mesh(new RoundedBoxGeometry(mm(wedge ? 26 : 40), mm(1.5), mm(0.9), 2, mm(0.4)), painted(MAT.graphite(), F?.line, F ? { metalness: 0.1 } : {}));
  inlay.visible = !B || F.back === 'hollow' || F.back === 'tier';
  if (F?.back === 'hollow') inlay.scale.x = 1.35;
  if (F?.back === 'tier') inlay.scale.x = 1.5;
  inlay.position.set(mm(6), mm((wedge ? 21 : 16.2) + 0.17 * 6), -mm(wedge ? 7 : B ? thick(6, 17.2, 0.4) : 8.1));
  inlay.rotation.z = Math.atan(0.17);
  g.add(inlay);
  const lie = wedge ? 64 : 62;
  const tilt = ((90 - lie) * Math.PI) / 180;
  const [dx, dy] = [-Math.sin(tilt), Math.cos(tilt)];
  // the neck: out of the heel, and round into the line of the shaft
  g.add(tube([[-24, 11, -5.4, 4.6], [-33, 16, -5.4, 6.2], [-40.5, 25, -4.6, 6.9], [-40.5 + dx * 12, 25 + dy * 12, -4, 6.7], [-40.5 + dx * 34, 25 + dy * 34, -4, 6.4]], steel, fine ? 56 : 24, fine ? 28 : 14));
  shaftUp(g, -40.5 + dx * 33, 25 + dy * 33, -4, lie, { ferrule: 5.4, tip: F?.tip, ...(F?.shaft ? { steel: painted(MAT.graphite(), F.shaft) } : {}) });
  g.userData.face = { x: 0.001, y: mm(T) * 0.38, hw: 0.034, hh: mm(T) * 0.34 };
  g.userData.kind = wedge ? 'wedge' : 'iron';
  return g;
}

/** A piece cut to a shape as seen from above (mm: x heel → toe, z towards the target), from y0 up to y1, its edges eased. */
function cut(pts, y0, y1, mat, { ease = 0.8, holes = [], curve = false } = {}) {
  const s = new THREE.Shape();
  if (curve) s.setFromPoints(outlineOf(pts, 90).map((p) => new THREE.Vector2(p.x * 1000, p.y * 1000)));
  else pts.forEach(([x, z], i) => s[i ? 'lineTo' : 'moveTo'](x, z));
  for (const h of holes) s.holes.push(new THREE.Path(outlineOf(h, 60).map((p) => new THREE.Vector2(p.x * 1000, p.y * 1000))));
  const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0 - ease * 2, bevelEnabled: true, bevelThickness: ease, bevelSize: ease, bevelOffset: -ease, bevelSegments: 3, curveSegments: 40 });
  g.rotateX(Math.PI / 2);
  g.scale(1, -1, 1); // (rotated, its depth runs down: turned back up)
  g.translate(0, y0 + ease, 0);
  g.scale(0.001, 0.001, 0.001);
  // (turned inside out by that: put the corners the right way round again)
  const p = g.attributes.position;
  const n = g.attributes.normal;
  for (const at of [p, n]) for (let i = 0; i < at.count; i += 3) for (const c of ['X', 'Y', 'Z']) {
    const t = at['get' + c](i);
    at['set' + c](i, at['get' + c](i + 1));
    at['set' + c](i + 1, t);
  }
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}
const line = (g, x, z0, z1, y, wide, mat) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(mm(wide), mm(Math.abs(z1 - z0))), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(mm(x), mm(y), mm((z0 + z1) / 2));
  g.add(m);
};
const slab = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

const PUTTERS = {
  // a blade: a thin front, a scooped flange with two lines in it, and weight out at both ends
  blade(g, P) {
    const m = painted(MAT.steel(), P?.main, P?.grain ? { map: grainMap(P.grain).clone() } : {});
    if (m.map) m.map.repeat.set(1 / 60, 1 / 60); // (its corners are numbered in millimetres)
    g.add(cut(slab(-46, 56, -30, 0), 0, 7, m));
    g.add(cut(slab(-46, 56, -8.5, 0), 0, 24, m, { ease: 1.2 }));
    for (const s of [-1, 1]) {
      const X = (v) => 5 + s * v;
      const arc = [[X(51), -7], [X(51), -29.5], [X(33), -29.5]];
      for (let i = 1; i <= 12; i++) arc.push([X(33 + 8 * Math.sin((i / 12) * Math.PI * 0.5) ** 1.4), -29.5 + 22.5 * (i / 12)]);
      g.add(cut(s > 0 ? arc.reverse() : arc, 0, 20, m, { ease: 1.3 }));
      for (let i = 0; i < 4; i++) line(g, X(45), -12 - i * 4.2, -12.7 - i * 4.2, 20.05, 8, MAT.ink());
    }
    for (const x of [2.4, 7.6]) line(g, x, -9.5, -28.5, 7.05, 1.2, painted(MAT.ink(), P?.line));
    const lie = 71;
    g.add(tube([[-37, 18, -5, 4.6], [-37, 30, -5, 4.6], [-37.5, 36, -5.5, 4.7], [-35, 40, -11, 4.7], [-34.5, 44, -12.5, 4.7], [-36, 50, -12.6, 4.7]], m, 60));
    shaftUp(g, -36, 49, -12.6, lie, { ferrule: 4.6, r: 4.4 });
    return { x: 5, hw: 42 };
  },
  // a mallet: half a moon, pale, with a dark track the width of the ball to line up through
  mallet(g, P) {
    const m = painted(MAT.pearl(), P?.main);
    const d = [[-48, 0], [58, 0], [58, -10]];
    for (let i = 1; i < 30; i++) {
      const th = (i / 30) * Math.PI;
      d.push([5 + 53 * Math.cos(th), -10 - 52 * Math.sin(th) ** 0.9]);
    }
    d.push([-48, -10]);
    g.add(cut(d.slice().reverse(), 0, 17, m, { ease: 2.2 }));
    g.add(cut(slab(-48, 58, -9, 0), 0, 24, MAT.black(), { ease: 1.4 }));
    const track = [];
    for (let i = 0; i <= 20; i++) {
      const th = Math.PI + (i / 20) * Math.PI;
      track.push([5 + 21 * Math.cos(th), -34 + 21 * Math.sin(th)]);
    }
    track.push([26, -9], [-16, -9]);
    g.add(cut(track, 16, 17.6, MAT.black(), { ease: 0.3 }));
    line(g, 5, -10, -53, 17.75, 1.7, painted(MAT.white(), P?.line));
    line(g, 5, -1.4, -7.8, 24.05, 1.7, MAT.white());
    g.add(tube([[-24, 14, -14, 4.6], [-24, 34, -14, 4.5], [-27, 52, -12, 4.4], [-33, 70, -9, 4.4]], MAT.shaft(), 60));
    shaftUp(g, -33, 69, -9, 71, { ferrule: 0, r: 4.4 });
    return { x: 5, hw: 46 };
  },
  // balanced: a front bar, a heavy bar far behind it, joined by a spine and two swept arms; the shaft goes in over the middle of it
  balanced(g, P) {
    const m = painted(MAT.black(), P?.main);
    const X = (s, v) => 5 + s * v;
    g.add(cut(slab(-46, 56, -13, 0), 0, 24, m, { ease: 1.3 }));
    g.add(cut(slab(-4, 14, -72, -11), 0, 15, MAT.gun(), { ease: 1 }));
    for (const s of [-1, 1]) {
      const arm = [[X(s, 50), -10], [X(s, 41), -10], [X(s, 29), -40], [X(s, 33), -62], [X(s, 45), -62], [X(s, 40), -40]];
      g.add(cut(s > 0 ? arm : arm.reverse(), 0, 14, m, { ease: 1.2 }));
      g.add(cut([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => [X(1, s * 38 + 6.5 * Math.cos((i / 12) * Math.PI * 2)), -69 + 6.5 * Math.sin((i / 12) * Math.PI * 2)]), 15, 19.6, MAT.steel(), { curve: true, ease: 0.8 }));
    }
    g.add(cut([[-44, -61], [54, -61], [50, -79], [30, -84], [-20, -84], [-40, -79]].reverse(), 0, 18, m, { ease: 2 }));
    line(g, 5, -14.5, -60, 15.05, 1.8, painted(MAT.white(), P?.line));
    line(g, 5, -1.6, -11.6, 24.05, 1.8, MAT.white());
    g.add(tube([[5, 12, -24, 5.4], [4.6, 22, -24, 5], [2, 36, -24, 4.6]], MAT.gun(), 40));
    shaftUp(g, 2.4, 35, -24, 71, { steel: MAT.graphite(), ferrule: 4.6, r: 4.4 });
    return { x: 5, hw: 44 };
  },
};
function putterHead(style) {
  const g = new THREE.Group();
  const f = (PUTTERS[style] || PUTTERS.blade)(g, STYLE.putt);
  const insert = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.015), faceMat('putter', -0.035, 0.0045, 0.07, 0.015));
  insert.position.set(mm(f.x), 0.012, 0.0002);
  g.add(insert);
  g.userData.face = { x: mm(f.x), y: 0.0122, hw: mm(f.hw), hh: 0.0095 };
  g.userData.kind = 'putter';
  return g;
}

/** Which head a club has, and making one. */
const kindOf = (club) => (club?.putter ? 'PT-' + (PUTTERS[STYLE.putter] ? STYLE.putter : 'blade') : /^(DR|2W|3W)$/.test(club?.id) ? club.id : /^(PW|SW|LW)$/.test(club?.id) ? 'W' : 'I');
const WOOD = {
  DR: { a: 59, back: 86, top: 35, bot: 24, lie: 57 },
  '2W': { a: 53, back: 73, top: 28, bot: 20, lie: 57.5 },
  '3W': { a: 48, back: 62, top: 23, bot: 17, lie: 58 },
};
const makeHead = (kind, fine) => (WOOD[kind] ? woodHead(WOOD[kind]) : kind.startsWith('PT') ? putterHead(kind.slice(3)) : ironHead(kind === 'W', fine));

function headFor(club) {
  const r = setup();
  const kind = kindOf(club);
  const key = kind + styleOf(club);
  if (!r.heads.has(key)) r.heads.set(key, makeHead(kind, true));
  return r.heads.get(key);
}

/** Make every kind of head, and the graphics programs that draw them, while there's time: not as a club's picked. */
export async function warmClubs(rest) {
  const r = setup();
  const all = new THREE.Group();
  for (const id of ['DR', '2W', '3W', '7I', 'SW', 'PT']) {
    const h = headFor({ id, putter: id === 'PT' });
    if (!h.parent) all.add(h);
    await rest();
  }
  all.add(ballMesh());
  await r.renderer.compileAsync(all, r.camera, r.scene);
  // (and for the swing pad, out in the sun)
  const O = outdoors(r);
  await rest();
  const pad = new THREE.Scene();
  pad.environment = O.env;
  pad.add(O.lights.clone());
  await r.renderer.compileAsync(all, O.cam, pad);
  all.clear();
}

function ballMesh() {
  const r = setup();
  if (!r.ball) {
    const bump = new THREE.CanvasTexture(dimpleBumpCanvas(1024, 512));
    r.ball = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_R, 64, 32),
      new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.32, clearcoat: 0.7, bumpMap: bump, bumpScale: 2 })
    );
  }
  return r.ball;
}

/** Lean it back by its loft about the leading edge, and turn it; the shaft keeps out of the lean. */
function pose(head, loft, face = 0) {
  const L = (Math.max(-20, Math.min(70, loft)) * Math.PI) / 180;
  const S = new THREE.Matrix4().set(1, 0, 0, 0, 0, Math.cos(L), 0, 0, 0, -Math.sin(L), 1, 0, 0, 0, 0, 1);
  const Sinv = S.clone().invert();
  head.matrixAutoUpdate = false;
  head.matrix.makeRotationY((face * Math.PI) / 180).multiply(S);
  const shaft = head.userData.shaft;
  const sb = shaft.userData.base.clone().applyMatrix4(S);
  shaft.matrixAutoUpdate = false;
  shaft.matrix.copy(Sinv).multiply(new THREE.Matrix4().makeTranslation(sb.x, sb.y, sb.z));
  return { shaft, L };
}

/** Which way the sun shines on the swing pad: how far a shadow goes to the right, and back towards you, for each step up. */
export const SUN = [0.5, 0.42];
/** What a club out on the course has all round it: blue sky with a few clouds, dark trees along the edge of it, grass below. */
function outdoors(r) {
  if (r.out) return r.out;
  const s = new THREE.Scene();
  const t = canvasTex((x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h);
    for (const [at, c] of [[0, '#6f8fb4'], [0.3, '#a9bfd4'], [0.46, '#eaeff1'], [0.5, '#f2efe4'], [0.545, '#8d9a72'], [0.7, '#6f7c55'], [1, '#434b34']]) g.addColorStop(at, c);
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
    x.fillStyle = '#2a3327';
    for (let i = 0; i < w; i += 3) x.fillRect(i, h * (0.445 + 0.03 * Math.sin(i * 0.06) * Math.sin(i * 0.017) - 0.012 * Math.random()), 3, h * 0.085);
    for (let i = 0; i < 26; i++) {
      const [cx, cy, R] = [Math.random() * w, h * (0.12 + 0.26 * Math.random()), 14 + 34 * Math.random()];
      const c = x.createRadialGradient(cx, cy, 0, cx, cy, R);
      c.addColorStop(0, 'rgba(255,255,255,0.85)');
      c.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = c;
      x.fillRect(cx - R, cy - R, R * 2, R * 2);
    }
  }, 512, 256);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide }));
  s.add(dome);
  const glow = (dir, size, v) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(size, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v * 0.97, v * 0.9) }));
    m.position.set(...dir).normalize().multiplyScalar(40);
    s.add(m);
  };
  glow([-SUN[0], 1, SUN[1]], 5, 30);
  glow([-0.5, 0.42, -1], 9, 3.2); // (a bright bank of cloud behind you)
  glow([0.9, 0.5, -0.5], 5, 2.2);
  const p = new THREE.PMREMGenerator(r.renderer);
  r.out = { env: p.fromScene(s, 0.01).texture };
  const lights = new THREE.Group();
  const light = (c, v, d) => {
    const l = new THREE.DirectionalLight(c, v);
    l.position.set(...d);
    lights.add(l);
  };
  light(0xfff1dc, 2.6, [-SUN[0], 1, SUN[1]]);
  light(0xe4eeff, 0.9, [-0.35, 0.55, -1]);
  light(0xcfe6a8, 0.35, [0.2, -1, -0.3]);
  r.out.lights = lights;
  r.out.black = new THREE.MeshBasicMaterial({ color: 0, side: THREE.DoubleSide });
  r.out.cam = new THREE.PerspectiveCamera(30, 1, 0.05, 3);
  r.out.flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 4);
  return r.out;
}

/**
 * A club sat behind its ball on the ground, as you'd see it from above (tip 0) round to right behind it (90): for the swing pad.
 * scale: how big it's drawn next to the ball; lift: how far the ball's off the ground (in balls' radii); px: how big a picture.
 * Gives { pic, shade: the shadow it throws on the ground, seen from straight above, half: how far the pictures reach each way from
 * the spot on the ground right under the ball, in balls' radii; deep: how far back it goes; hw; shows: 'face' or 'back' }.
 */
export function clubBehind(club, { loft, tip = 0, scale = 1, lift = 0, px = 420 }) {
  const r = setup();
  const O = outdoors(r);
  const head = headFor(club);
  const { kind, face: fc } = head.userData;
  // (looked at right along its face, a club's only a sliver: so it's stood up a bit straighter, or the view kept on its face)
  let L0 = Math.max(0, Math.min(loft, 64));
  const iron = kind === 'iron' || kind === 'wedge';
  const shows = tip < L0 - (iron ? 17 : 0) ? 'face' : 'back';
  if (iron && shows === 'back') L0 = Math.max(0, Math.min(L0, tip - 21));
  const { L } = pose(head, L0);
  const Rb = BALL_R / scale;
  const yc = Rb * (1 + lift);
  const zb = Math.max(-0.004, (Rb - yc * Math.sin(L)) / Math.cos(L)) + 0.0015;
  const at = new THREE.Vector3(fc.x, 0, zb);
  const half = 0.128;
  const t = (tip * Math.PI) / 180;
  const { scene, renderer } = r;
  const was = [scene.environment, renderer.toneMappingExposure, scene.environmentIntensity];
  const others = scene.children.slice();
  scene.remove(...others);
  scene.add(head, O.lights);
  scene.environment = O.env;
  scene.environmentIntensity = kind === 'wood' ? 0.95 : 0.85;
  renderer.toneMappingExposure = 0.98;
  renderer.setPixelRatio(1);
  const shot = (cam, size) => {
    renderer.setSize(size, size, false);
    renderer.render(scene, cam);
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const x = c.getContext('2d');
    x.translate(size, 0);
    x.scale(-1, 1);
    x.drawImage(renderer.domElement, 0, 0);
    x.setTransform(1, 0, 0, 1, 0, 0);
    return [c, x];
  };
  const D = 0.62;
  const cam = O.cam;
  cam.fov = (2 * Math.atan(half / D) * 180) / Math.PI;
  cam.position.set(at.x, D * Math.cos(t), at.z - D * Math.sin(t));
  cam.up.set(0, Math.sin(t), Math.cos(t));
  cam.lookAt(at);
  cam.updateProjectionMatrix();
  const [pic, x] = shot(cam, Math.round(px));
  // (the shaft runs off up to his hands: gone before it's cut off)
  const c = px / 2;
  const f = x.createRadialGradient(c, c, c * 0.72, c, c, c * 0.985);
  f.addColorStop(0, 'rgba(0,0,0,0)');
  f.addColorStop(1, 'rgba(0,0,0,1)');
  x.globalCompositeOperation = 'destination-out';
  x.fillStyle = f;
  x.fillRect(0, 0, px, px);
  // its shadow: the whole of it pressed flat along the sun's light
  const flat = new THREE.Matrix4().set(1, SUN[0], 0, 0, 0, 0.0001, 0, 0, 0, -SUN[1], 1, 0, 0, 0, 0, 1);
  head.matrix.premultiply(flat);
  scene.overrideMaterial = O.black;
  const q = O.flat;
  [q.left, q.right, q.top, q.bottom] = [-half, half, half, -half];
  q.position.set(at.x, 1, at.z);
  q.up.set(0, 0, 1);
  q.lookAt(at);
  q.updateProjectionMatrix();
  const [shade, sx] = shot(q, 112);
  const sf = sx.createRadialGradient(56, 56, 36, 56, 56, 55);
  sf.addColorStop(0, 'rgba(0,0,0,0)');
  sf.addColorStop(1, 'rgba(0,0,0,1)');
  sx.globalCompositeOperation = 'destination-out';
  sx.fillStyle = sf;
  sx.fillRect(0, 0, 112, 112);
  scene.overrideMaterial = null;
  scene.remove(head, O.lights);
  scene.add(...others);
  [scene.environment, renderer.toneMappingExposure, scene.environmentIntensity] = was;
  const k = scale / BALL_R;
  const deep = { wood: (WOOD[kindOf(club)]?.back || 60) / 1000, putter: STYLE.putter === 'blade' ? 0.03 : 0.07 }[kind] || 0.02;
  return { pic, shade, half: half * k, deep: (deep + zb) * k, hw: 0.055 * k, shows };
}

const VIEWS = {
  face: { dir: [0.06, 0.2, 1], up: [0, 1, 0], flip: false },
  toe: { dir: [1, 0.1, 0.02], up: [0, 1, 0], flip: true },
  top: { dir: [0, 1, 0], up: [0, 0, 1], flip: true },
  back: { dir: [0.16, 0.24, -1], up: [0, 1, 0], flip: true }, // (an iron's other side)
  shelf: { dir: [0.34, 0.86, -0.62], up: [0, 0, 1], flip: true }, // (a wood, as you'd look it over in a shop)
  over: { dir: [0, 1, 0], up: [0, 0, 1], flip: true }, // (looked straight down on; tip: that many degrees back, to be behind it)
};

/**
 * Draw a club head into a 2D canvas (sized from its CSS box).
 *   view: 'face' | 'toe' | 'top'
 *   loft: degrees the face leans back
 *   face: degrees open (+) or closed (−)
 *   ball: show the ball in front of the face
 *   include: extra head-space points [x, y, z] the frame must hold (room for arrows and labels)
 *   pad: margin around the framed parts, as a fraction
 *   under(ctx, project, w, h): draws on the canvas before the club goes on (backdrop, shadow)
 * Returns { ctx, project(x, y, z) → [px, py] in CSS pixels, w, h, face, pxPerM }.
 */
export function renderClub(target, { club, view = 'face', loft = 0, face = 0, ball = false, include = [], pad = 0.1, under = null, size = null, light = 1, tip = 0 }) {
  const r = setup();
  let V = VIEWS[view];
  if (tip) V = { ...V, dir: [V.dir[0], Math.cos((tip * Math.PI) / 180), -Math.sin((tip * Math.PI) / 180)] };
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const w = size ? size[0] : target.clientWidth || 160;
  const h = size ? size[1] : target.clientHeight || 120;
  const W = Math.max(2, Math.round(w * dpr));
  const H = Math.max(2, Math.round(h * dpr));
  if (target.width !== W || target.height !== H) {
    target.width = W;
    target.height = H;
  }
  r.renderer.setPixelRatio(1);
  r.renderer.setSize(W, H, false);

  const head = headFor(club);
  const { shaft } = pose(head, loft, face);
  r.scene.add(head);
  let b = null;
  const fc = head.userData.face;
  if (ball) {
    b = ballMesh();
    b.position.set(fc.x, BALL_R, BALL_R + 0.0025);
    r.scene.add(b);
  }
  r.scene.updateMatrixWorld(true);

  // Camera: orthographic, aimed along the view, framed tightly on the head (not the shaft).
  const cam = r.camera;
  const dir = new THREE.Vector3(...V.dir).normalize();
  const look = new THREE.Vector3(fc.x, fc.y, -0.012);
  cam.position.copy(look).addScaledVector(dir, 2);
  cam.up.set(...V.up);
  cam.lookAt(look);
  cam.updateMatrixWorld(true);
  const inv = cam.matrixWorldInverse;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const v = new THREE.Vector3();
  const take = () => {
    v.applyMatrix4(inv);
    x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x);
    y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
  };
  head.traverse((o) => {
    if (!o.isMesh) return;
    for (let p = o.parent; p; p = p.parent) if (p === shaft) return;
    const pos = o.geometry.attributes.position;
    const step = Math.max(1, Math.floor(pos.count / 1500));
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      take();
    }
  });
  if (b) for (const s of [-1, 1]) for (const ax of [0, 1, 2]) {
    v.copy(b.position);
    v.setComponent(ax, v.getComponent(ax) + s * BALL_R);
    take();
  }
  for (const p of include) {
    v.set(...p).applyMatrix4(head.matrixWorld);
    take();
  }
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  let hw = ((x1 - x0) / 2) * (1 + pad);
  let hh = ((y1 - y0) / 2) * (1 + pad);
  const aspect = W / H;
  if (hw / hh > aspect) hh = hw / aspect;
  else hw = hh * aspect;
  cam.left = cx - hw;
  cam.right = cx + hw;
  cam.top = cy + hh;
  cam.bottom = cy - hh;
  cam.updateProjectionMatrix();

  r.renderer.toneMappingExposure = 1.1 * light;
  r.scene.environmentIntensity = light < 1 ? 0.8 : 1;
  r.renderer.render(r.scene, cam);
  r.scene.remove(head);
  if (b) r.scene.remove(b);

  const project = (x, y, z, world = false) => {
    const p = new THREE.Vector3(x, y, z);
    if (!world) p.applyMatrix4(head.matrixWorld);
    p.project(cam);
    const px = ((p.x + 1) / 2) * w;
    return [V.flip ? w - px : px, ((1 - p.y) / 2) * h];
  };
  const ctx = target.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (under) {
    ctx.save();
    under(ctx, project, w, h);
    ctx.restore();
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (V.flip) {
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(r.renderer.domElement, 0, 0, W, H);
  ctx.restore();
  return { ctx, project, w, h, face: fc, pxPerM: w / (2 * hw) };
}

/** A sweep of light across a picture of one: flat metal, seen square on, is otherwise all one tone. */
export function finish(x, w, h) {
  x.save();
  x.globalCompositeOperation = 'source-atop';
  const g = x.createLinearGradient(w * 0.2, 0, w * 0.75, h);
  for (const [t, c] of [[0, 'rgba(255,255,255,0.16)'], [0.3, 'rgba(255,255,255,0)'], [0.44, 'rgba(255,255,255,0.13)'], [0.52, 'rgba(0,0,0,0.05)'], [1, 'rgba(0,0,0,0.34)']]) g.addColorStop(t, c);
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  x.restore();
}

/** Where on the face (head space) the sweet spot is and how big the hitting area is. */
export function faceInfo(club) {
  return headFor(club).userData.face;
}

/**
 * A club head for the golfer in the 3D view: the same shapes as the studio renders, as its own copy,
 * with the club's loft built in and no shaft. Head space as above (metres; x heel → toe, y up with
 * the sole on y = 0, z towards the target). Returns { group, hosel, sweet }: where the shaft enters
 * the head and the middle of the face, both in that space.
 */
const HEADS = new Map();
export function clubHead3D(club) {
  const kind = kindOf(club);
  // each head made once, then handed out again: building one (its finely shaped surface and milled face
  // picture) every club change took time and left the last one's GPU buffers behind
  const key = kind + styleOf(club) + ':' + (club?.loft ?? 0);
  if (!HEADS.has(key)) HEADS.set(key, makeHead3D(club, kind));
  return HEADS.get(key);
}

function makeHead3D(club, kind) {
  const g = makeHead(kind);
  const shaft = g.userData.shaft;
  g.remove(shaft);
  const L = ((club?.loft ?? 0) * Math.PI) / 180;
  const S = new THREE.Matrix4().set(1, 0, 0, 0, 0, Math.cos(L), 0, 0, 0, -Math.sin(L), 1, 0, 0, 0, 0, 1);
  g.matrixAutoUpdate = false;
  g.matrix.copy(S);
  const group = new THREE.Group();
  group.add(g);
  const fc = g.userData.face;
  return {
    group,
    hosel: shaft.userData.base.clone().applyMatrix4(S),
    sweet: new THREE.Vector3(fc.x, BALL_R, 0).applyMatrix4(S),
  };
}

/** For the film of the strike (see strike.js): the studio, out in the sun, with this club's head (its own shaft on it), a ball and how to lean it back. */
export function strikeSet(club) {
  const r = setup();
  return { renderer: r.renderer, out: outdoors(r), head: headFor(club), ball: ballMesh(), pose };
}
