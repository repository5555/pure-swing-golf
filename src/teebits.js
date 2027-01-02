// What stands on the tee: a pair of markers either side of where the ball's played from, and a sign with the hole's number, par and length, off to
// the side of it. Every course has its own (see manner.js). Moved from tee to tee, and only made again when the course changes; it's part of the
// still background, so it costs next to nothing.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { putText } from './hand.js';
import { mannerOf } from './manner.js';
import { mulberry32 } from './util.js';

const APART = 2.9; // each marker from the ball, across the line (yd)

/** A soft round shadow to sit things on the grass. */
function softSpot() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(16, 16, 1, 16, 16, 16);
  r.addColorStop(0, 'rgba(0,0,0,0.62)');
  r.addColorStop(0.45, 'rgba(0,0,0,0.42)');
  r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

// ── the markers ──
/** The same thing in one colour, or coloured by where it is: by(x, y, z) → colour. */
function paint(geo, by) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (!g.attributes.normal) g.computeVertexNormals();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  const p = g.attributes.position;
  const c = new Float32Array(p.count * 3);
  const col = new THREE.Color();
  for (let t = 0; t < p.count; t += 3) {
    const m = [0, 1, 2].map((a) => (p.getComponent(t, a) + p.getComponent(t + 1, a) + p.getComponent(t + 2, a)) / 3);
    col.set(typeof by === 'function' ? by(...m) : by);
    for (let k = 0; k < 3; k++) c.set([col.r, col.g, col.b], (t + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
/** Turned on a lathe: [[how wide, how high] …] from the bottom up. */
const turned = (pts, n = 20) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)), n);
/** A lump of rock. */
function rough(geo, by, seed) {
  const rnd = mulberry32(seed);
  const at = new Map();
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = [0, 1, 2].map((a) => p.getComponent(i, a).toFixed(3)).join();
    const v = at.get(k) || at.set(k, [0, 1, 2].map(() => (rnd() - 0.5) * by)).get(k);
    p.setXYZ(i, p.getX(i) + v[0], p.getY(i) + v[1], p.getZ(i) + v[2]);
  }
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  return g;
}
const cyl = (a, b, h, y, n = 18) => new THREE.CylinderGeometry(a, b, h, n).translate(0, y + h / 2, 0);
const box = (w, h, d, y = 0, x = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z);
/** What they're like: (colour, second colour) → its parts. About a hand high, standing on the grass, facing the way you're going. */
/** The shapes of marker: plain, solid things, as you'd see on tour. (a, b: its color and its trim.) */
const SHAPES = {
  // (a painted wooden ball with a stripe)
  ball: (a, b) => {
    const arc = (from, to, n, r = 0.095) => turned(Array.from({ length: n + 1 }, (_, i) => { const q = from + ((to - from) * i) / n; return [Math.cos(q) * r, 0.088 + Math.sin(q) * r]; }), 32);
    return [paint(arc(-1.5708, -0.15, 8), a), paint(arc(-0.15, 0.15, 2, 0.0962), b), paint(arc(0.15, 1.5708, 9), a)];
  },
  // (a low painted dome on a trim ring)
  dome: (a, b) => [paint(turned([[0.112, 0], [0.114, 0.012], [0.108, 0.024], [0.102, 0.026]], 28), b), paint(turned([[0.102, 0.024], [0.1, 0.048], [0.086, 0.078], [0.058, 0.1], [0.026, 0.11], [0, 0.112]], 28), a)],
  // (a painted block, its edges eased, with a trim plate let into the top)
  block: (a, b) => [paint(new THREE.CylinderGeometry(0.1, 0.112, 0.012, 4, 1).rotateY(Math.PI / 4).translate(0, 0.116, 0), a), paint(new THREE.CylinderGeometry(0.112, 0.112, 0.1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.06, 0), a), paint(new THREE.CylinderGeometry(0.078, 0.078, 0.006, 4, 1).rotateY(Math.PI / 4).translate(0, 0.124, 0), b), paint(box(0.168, 0.014, 0.168, 0.0), b)],
  // (a length of hardwood, oiled, sawn off on the slant so its face is to the tee)
  timber: (a, b) => {
    const s = new THREE.Shape([new THREE.Vector2(-0.07, -0.02), new THREE.Vector2(0.07, -0.02), new THREE.Vector2(0.07, 0.085), new THREE.Vector2(-0.07, 0.165)]);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.13, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1 }).translate(0, 0, -0.065).rotateY(-Math.PI / 2);
    const grain = new THREE.Color(a).multiplyScalar(0.8).getStyle();
    return [paint(g, (x, y, z) => (Math.sin(y * 210 + Math.sin(x * 40) * 2) > 0.6 ? grain : a)), paint(new THREE.BoxGeometry(0.1, 0.006, 0.118).rotateX(0.519).translate(0, 0.1295, 0), b)];
  },
  // (a block of the local stone: rough sides, a dressed top)
  granite: (a, b) => {
    const g = new THREE.BoxGeometry(0.19, 0.12, 0.15, 5, 3, 4).translate(0, 0.055, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.11) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const k = 1 + 0.07 * Math.sin(x * 97 + y * 61 + z * 83) * Math.cos(z * 55 - y * 120);
      p.setX(i, x * k);
      p.setZ(i, z * k);
    }
    g.computeVertexNormals();
    const dark = new THREE.Color(a).multiplyScalar(0.86).getStyle();
    return [paint(g, (x, y, z) => (y > 0.112 ? b : Math.sin(x * 90 + z * 70 + y * 110) > 0.3 ? dark : a))];
  },
  // (cast in bronze, on its plinth)
  bronze: (a, b) => [paint(turned([[0.098, 0], [0.098, 0.016], [0.09, 0.022]], 28), b), paint(turned([[0.082, 0.02], [0.078, 0.1], [0.084, 0.104]], 28), a), paint(turned([[0.084, 0.104], [0.086, 0.112], [0.082, 0.12]], 28), b), paint(turned([[0.08, 0.12], [0.064, 0.136], [0.036, 0.147], [0, 0.15]], 28), a)],
};

const WOOD = '#5b3f28';
const slab = (w, h, top) => {
  // (a board with a rounded top)
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0).lineTo(w / 2, 0).lineTo(w / 2, h - top).quadraticCurveTo(w / 2, h, 0, h).quadraticCurveTo(-w / 2, h, -w / 2, h - top).lineTo(-w / 2, 0);
  return s;
};
/** Kinds of sign: { parts: what holds it up, face: [wide, tall, middle height, how far forward, tipped back], px: [w, h], clip: shape of it }. */
const SIGNS = {
  // (two posts and a board)
  board: (c) => ({ face: [0.84, 0.6, 0.68, 0.027, 0], px: [336, 240], parts: [paint(box(0.9, 0.66, 0.05, 0.35), c.edge), ...[-1, 1].map((s) => paint(box(0.075, 1.04, 0.075, -0.06, s * 0.37, -0.05), WOOD))] }),
  // (the same, with an arched top and turned posts)
  arch: (c) => ({
    face: [0.84, 0.7, 0.72, 0.03, 0], px: [336, 280], clip: 'arch',
    parts: [paint(new THREE.ExtrudeGeometry(slab(0.92, 0.78, 0.24), { depth: 0.05, bevelEnabled: false, curveSegments: 12 }).translate(0, 0.33, -0.025), c.edge), ...[-1, 1].flatMap((s) => [paint(cyl(0.032, 0.04, 0.95, -0.05, 12).translate(s * 0.5, 0, 0), '#f1eee4'), paint(new THREE.SphereGeometry(0.05, 12, 9).translate(s * 0.5, 0.94, 0), c.edge)])],
  }),
  // (one post, the board hanging from its arm)
  post: (c) => ({
    face: [0.66, 0.5, 0.78, 0.022, 0], px: [320, 242],
    parts: [paint(box(0.085, 1.42, 0.085, -0.05, -0.47), WOOD), paint(box(0.13, 0.03, 0.13, 1.37, -0.47), WOOD), paint(box(0.86, 0.06, 0.06, 1.18, -0.06), WOOD), paint(box(0.3, 0.045, 0.045).translate(0, -0.02, 0).rotateZ(0.8).translate(-0.34, 1.08, 0), WOOD), ...[-1, 1].map((s) => paint(cyl(0.007, 0.007, 0.16, 1.03, 6).translate(s * 0.25, 0, 0), '#2a2c30')), paint(box(0.71, 0.55, 0.036, 0.505), c.edge)],
  }),
  // (cut into a boulder)
  stone: (c) => ({
    face: [0.8, 0.5, 0.43, 0.236, -0.14], px: [336, 210], bare: true,
    parts: [paint(rough(new THREE.SphereGeometry(0.5, 14, 9).scale(1.28, 1, 0.5).translate(0, 0.3, -0.07), 0.05, 21), (x, y, z) => (Math.sin(x * 31 + y * 23 + z * 17) > 0.5 ? c.edge : c.board)), paint(new THREE.BoxGeometry(0.86, 0.56, 0.05).rotateX(-0.14).translate(0, 0.42, 0.204), c.board), paint(rough(new THREE.SphereGeometry(0.17, 8, 6).translate(0.62, 0.05, 0.16), 0.05, 4), c.edge)],
  }),
  // (bronze, on a low stone block, tipped back to be read)
  plaque: (c) => ({
    face: [0.84, 0.56, 0.6, 0.04, -0.62], px: [336, 224],
    parts: [paint(rough(new THREE.BoxGeometry(0.8, 0.46, 0.34, 3, 2, 2).translate(0, 0.2, -0.05), 0.03, 33), (x, y, z) => (Math.sin(x * 21 + y * 33 + z * 11) > 0.3 ? '#8f8b80' : '#a5a195')), paint(new THREE.BoxGeometry(0.92, 0.64, 0.05).rotateX(-0.62).translate(0, 0.58, 0.005), c.edge)],
  }),
  // (a clean modern panel)
  steel: (c) => ({ face: [0.62, 0.88, 0.62, 0.032, 0], px: [256, 364], tall: true, parts: [paint(box(0.62, 1.1, 0.06, -0.04), c.board), paint(box(0.05, 1.16, 0.075, -0.04, -0.335), c.edge), paint(box(0.68, 0.03, 0.08, 1.06, -0.02), c.edge)] }),
};
const SERIF = "'Georgia', 'Times New Roman', serif";
const SANS = "'Barlow Condensed', 'Arial Narrow', sans-serif";

export class TeeBits {
  constructor() {
    this.group = new THREE.Group();
    this.group.visible = false;
    this.paint = new THREE.MeshLambertMaterial({ vertexColors: true });
    const shade = new THREE.MeshBasicMaterial({ map: softSpot(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 });
    const spot = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.markers = [-1, 1].map((side) => {
      const m = new THREE.Mesh(new THREE.BufferGeometry(), this.paint);
      m.userData = { side, shade: new THREE.Mesh(spot, shade) };
      this.group.add(m, m.userData.shade);
      return m;
    });
    // the sign
    this.canvas = document.createElement('canvas');
    // (a low stone footing under the sign, where the ground falls away beside the tee)
    this.foot = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1, 0.3).translate(0, -0.5, 0), new THREE.MeshStandardMaterial({ color: '#8d897f', roughness: 0.95 }));
    this.sign = new THREE.Group();
    this.stand = new THREE.Mesh(new THREE.BufferGeometry(), this.paint);
    this.face = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial({ alphaTest: 0.5, emissive: 0x6a6a6a, map: new THREE.CanvasTexture(this.canvas) }));
    this.sign.add(this.stand, this.face);
    this.signShade = new THREE.Mesh(spot, shade);
    this.group.add(this.sign, this.signShade);
    this.key = '';
  }

  /** The course's own markers and sign. */
  dress(land) {
    if (this.land === land) return;
    this.land = land;
    const M = mannerOf(land);
    const [shape, a, b] = M.tee;
    const g = mergeGeometries((SHAPES[shape] || SHAPES.ball)(a, b));
    this.markers[0].geometry.dispose();
    for (const m of this.markers) m.geometry = g;
    const [kind, board, edge, ink] = M.sign;
    this.kind = { ...(SIGNS[kind] || SIGNS.board)({ board, edge }), kind, board, edge, ink };
    this.stand.geometry.dispose();
    this.stand.geometry = mergeGeometries(this.kind.parts);
    const [w, h, y, z, tip] = this.kind.face;
    this.face.scale.set(w, h, 1);
    this.face.position.set(0, y, z);
    this.face.rotation.x = tip;
    // (a canvas of its own size)
    this.face.material.map.dispose();
    [this.canvas.width, this.canvas.height] = this.kind.px;
    const t = (this.tex = this.face.material.map = new THREE.CanvasTexture(this.canvas));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    this.face.material.emissiveMap = t; // (so it can be read with the sun behind it)
    this.key = '';
  }

  letter(...words) {
    const [no, par, yards, name] = (this.words = words);
    const g = this.canvas.getContext('2d');
    const { width: W, height: H } = this.canvas;
    const { kind, board, edge, ink, clip, tall, bare } = this.kind;
    const old = ['arch', 'plaque', 'post'].includes(kind);
    const big = old ? `700 {}px ${SERIF}` : `800 {}px ${SANS}`;
    const small = `600 {}px ${SANS}`;
    const say = (f, px, c, text, x, y, room) => {
      g.font = f.replace('{}', px);
      if (bare) {
        // (cut in: dark above, light below)
        g.fillStyle = 'rgba(255,255,255,0.28)';
        putText(g, text, x, y + 2, room);
      }
      g.fillStyle = c;
      putText(g, text, x, y, room);
    };
    g.save();
    g.clearRect(0, 0, W, H);
    if (clip) {
      g.beginPath();
      {
        g.moveTo(4, H - 4);
        g.lineTo(4, H * 0.3);
        g.quadraticCurveTo(4, 4, W / 2, 4);
        g.quadraticCurveTo(W - 4, 4, W - 4, H * 0.3);
        g.lineTo(W - 4, H - 4);
        g.closePath();
      }
      g.clip();
    }
    g.fillStyle = board;
    g.fillRect(0, 0, W, H);
    g.textAlign = 'center';
    if (!bare && kind !== 'steel') {
      g.strokeStyle = edge;
      g.lineWidth = 4;
      if (clip) {
        g.beginPath();
        g.moveTo(15, H - 15);
        g.lineTo(15, H * 0.31);
        g.quadraticCurveTo(15, 15, W / 2, 15);
        g.quadraticCurveTo(W - 15, 15, W - 15, H * 0.31);
        g.lineTo(W - 15, H - 15);
        g.closePath();
        g.stroke();
      } else g.strokeRect(9, 9, W - 18, H - 18);
    }
    const accent = bare ? ink : edge;
    if (tall) {
      const k = W / 184;
      say(big, kind === 'steel' ? 168 : 120, ink, no, W / 2, H * (kind === 'steel' ? 0.42 : 0.28), W - 30);
      g.fillStyle = edge;
      g.fillRect(W * 0.2, H * (kind === 'steel' ? 0.5 : 0.35), W * 0.6, 4);
      // (the name, a word to a line)
      const lines = String(name).toUpperCase().split(' ').reduce((a, w) => (a.length && (a[a.length - 1] + ' ' + w).length < 11 ? (a[a.length - 1] += ' ' + w) : a.push(w), a), []).slice(0, 3);
      const from = H * (kind === 'steel' ? 0.6 : 0.46);
      lines.forEach((l, i) => say(small, 30 * Math.min(k, 1.15), accent === board ? ink : accent, l, W / 2, from + i * 32, W - 26));
      say(small, 34 * Math.min(k, 1.1), ink, `PAR ${par}`, W / 2, H - 62, W - 26);
      say(small, 34 * Math.min(k, 1.1), ink, `${yards} YDS`, W / 2, H - 26, W - 26);
    } else {
      const d = clip === 'arch' ? 26 : 0;
      const sy = H / (clip ? 280 : 232);
      const sh = clip ? 0 : (H - 232 * sy) / 2;
      const room = W - 46;
      say(big, Math.round((bare ? 92 : 108) * Math.min(1, sy * 1.04)), ink, no, W / 2, sh + (d + (bare ? 96 : 110)) * sy);
      say(`700 {}px ${SANS}`, 31, accent, String(name).toUpperCase(), W / 2, sh + (d + 155) * sy, room);
      say(small, 35, ink, `PAR ${par}  ·  ${yards} YDS`, W / 2, sh + (d + 200) * sy, room);
    }
    g.restore();
    this.tex.needsUpdate = true;
  }

  /**
   * Set them out for a hole: ball: where it's teed (x, y in yards), aim: the line from there, hAt: the ground's height,
   * sun: towards the sun, hole: { number, par, length, name, land, trees, wet(x, y) }, or null for no sign.
   */
  place(ball, aim, hAt, sun, hole) {
    this.dress(hole?.land || 'coast');
    const F = [Math.sin(aim), -Math.cos(aim)]; // down the line
    const R = [-F[1], F[0]]; // to its right
    const at = (f, r) => {
      const x = ball.x + F[0] * f + R[0] * r;
      const z = ball.y + F[1] * f + R[1] * r;
      return [x, hAt(x, z), z];
    };
    // a shadow lies away from the sun, longer the lower it is
    const lay = (s, x, z, wide, tall) => {
      const long = (tall * Math.hypot(sun.x, sun.z)) / sun.y;
      const d = Math.hypot(sun.x, sun.z) || 1;
      const X = x - (sun.x / d) * long * 0.45;
      const Z = z - (sun.z / d) * long * 0.45;
      s.position.set(X, hAt(X, Z) + 0.012, Z);
      s.scale.set(wide * 1.5, 1, wide * 1.5 + long);
      s.rotation.y = Math.atan2(sun.x, sun.z);
    };
    for (const m of this.markers) {
      const [x, y, z] = at(0.35, m.userData.side * APART);
      m.position.set(x, y, z);
      m.rotation.y = -aim;
      lay(m.userData.shade, x, z, 0.19, 0.19);
    }
    this.sign.visible = this.signShade.visible = !!hole;
    this.foot.visible = false;
    if (hole) {
      const key = `${hole.number}/${hole.name}/${hole.length}`;
      if (key !== this.key) this.letter(hole.number, hole.par, hole.length, hole.name || '');
      this.key = key;
      // well off to the side, clear of where you're looking: wherever there's level, dry ground with no tree on it
      const y0 = hAt(ball.x, ball.y);
      const spots = [[7.4, -6.9], [6, -6.2], [8.6, -7.8], [5, -5.6], [4, -6.6], [7.4, 6.9], [6, 6.2], [4.6, -4.8]];
      const good = ([f, r]) => {
        const [x, y, z] = at(f, r);
        return Math.abs(y - y0) < 0.9 && !hole.wet?.(x, z) && !(hole.trees || []).some((t) => Math.hypot(t.x - x, t.y - z) < 1.8);
      };
      const drop = ([f, r]) => y0 - at(f, r)[1];
      const fit = spots.filter(good);
      const spot = fit.find((s) => Math.abs(drop(s)) < 0.22) || fit.sort((a, b) => Math.abs(drop(a)) - Math.abs(drop(b)))[0] || spots[spots.length - 1];
      const [x, y, z] = at(...spot);
      // (never so low that the edge of the tee hides the bottom line of it)
      const up = Math.max(0, y0 - 0.12 - y);
      this.sign.position.set(x, y + up - 0.04, z);
      if (!this.foot.parent) this.group.add(this.foot);
      this.foot.visible = up > 0.05;
      this.foot.position.set(x, y + up + 0.02, z);
      this.foot.scale.y = up + 0.3;
      this.foot.rotation.y = -aim - Math.sign(spot[1]) * 0.5;
      this.sign.scale.setScalar(1.12);
      this.sign.rotation.y = -aim - Math.sign(spot[1]) * 0.5; // turned towards the tee
      lay(this.signShade, x, z, 0.66, 0.62);
    }
    this.group.visible = true;
  }
}
