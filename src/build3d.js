// What people have built on a course: the timber and stone walls that hold the ponds in, bridges, and grandstands.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from './util.js';
import { LANDS } from './lands.js';

const tex = {};
function paintOn(key, w, h, draw) {
  if (tex[key]) return tex[key];
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h, mulberry32(key.length * 77 + 5));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return (tex[key] = t);
}
/** Upright boards, weathered: 12 of them across. */
const boards = () =>
  paintOn('boards', 768, 256, (g, w, h, rnd) => {
    const n = 12;
    for (let i = 0; i < n; i++) {
      const k = 0.78 + rnd() * 0.34;
      const c = [132 * k, 104 * k, 76 * k];
      g.fillStyle = `rgb(${c})`;
      g.fillRect((i * w) / n, 0, w / n, h);
      for (let q = 0; q < 26; q++) {
        g.fillStyle = rnd() < 0.5 ? `rgba(40,26,14,${0.08 + rnd() * 0.16})` : `rgba(225,205,172,${0.05 + rnd() * 0.1})`;
        g.fillRect((i * w) / n + rnd() * (w / n), rnd() * h * 0.4 - 20, 1 + rnd() * 2, h * (0.5 + rnd()));
      }
      if (rnd() < 0.5) {
        g.fillStyle = 'rgba(38,24,14,0.6)';
        g.beginPath();
        g.ellipse((i + 0.3 + rnd() * 0.4) * (w / n), rnd() * h, 4, 7, 0, 0, 7);
        g.fill();
      }
      g.fillStyle = 'rgba(20,12,6,0.75)';
      g.fillRect((i * w) / n - 1.5, 0, 3, h);
      for (const y of [0.16, 0.5]) {
        g.fillStyle = 'rgba(52,40,32,0.9)';
        g.beginPath();
        g.arc((i + 0.5) * (w / n), y * h, 3.4, 0, 7);
        g.fill();
      }
    }
  });
/** One weathered plank, its grain running up it: long dark splits, knots, silver where the sun's been, nail heads. */
const plank = () =>
  paintOn('plank', 256, 512, (g, w, h, rnd) => {
    const n = 4; // (four different ones, side by side)
    for (let i = 0; i < n; i++) {
      const [x0, W] = [(i * w) / n, w / n];
      const k = 0.86 + rnd() * 0.2;
      g.save();
      g.beginPath();
      g.rect(x0, 0, W, h);
      g.clip();
      g.fillStyle = `rgb(${150 * k},${122 * k},${92 * k})`;
      g.fillRect(x0, 0, W, h);
      const knots = [0, 1].map(() => [x0 + W * (0.25 + rnd() * 0.5), rnd() * h]);
      for (let q = 0; q < 70; q++) {
        // (the grain, going round the knots)
        const gx = x0 + rnd() * W;
        g.strokeStyle = rnd() < 0.6 ? `rgba(58,38,22,${0.08 + rnd() * 0.25})` : `rgba(226,214,192,${0.05 + rnd() * 0.16})`;
        g.lineWidth = 0.6 + rnd() * 1.3;
        g.beginPath();
        for (let y = 0; y <= h; y += 16) {
          let x = gx + Math.sin(y * 0.01 + q) * 1.6;
          for (const [kx, ky] of knots) x += Math.sign(x - kx || 1) * 7 * Math.exp(-(((y - ky) / 26) ** 2) - ((x - kx) / 12) ** 2);
          y ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.stroke();
      }
      for (const [kx, ky] of knots) {
        g.fillStyle = 'rgba(52,32,18,0.75)';
        g.beginPath();
        g.ellipse(kx, ky, 4, 6.5, 0, 0, 7);
        g.fill();
        g.strokeStyle = 'rgba(190,160,122,0.5)';
        g.lineWidth = 1.4;
        g.stroke();
      }
      for (let q = 0; q < 3; q++) {
        g.strokeStyle = 'rgba(24,14,8,0.7)';
        g.lineWidth = 1 + rnd();
        const [sx, sy] = [x0 + W * (0.15 + rnd() * 0.7), rnd() < 0.5 ? 0 : h * 0.5 + rnd() * h * 0.3];
        g.beginPath();
        g.moveTo(sx, sy);
        g.lineTo(sx + (rnd() - 0.5) * 5, sy + 60 + rnd() * 120);
        g.stroke();
      }
      for (const y of [0.12, 0.17, 0.55, 0.6]) {
        g.fillStyle = 'rgba(60,42,30,0.35)';
        g.fillRect(x0 + W * 0.5 - 1.5, y * h, 3, 34);
        g.fillStyle = '#3b322b';
        g.beginPath();
        g.arc(x0 + W * 0.5, y * h, 2.6, 0, 7);
        g.fill();
      }
      // (worn paler down its edges, dark right at them)
      const e = g.createLinearGradient(x0, 0, x0 + W, 0);
      for (const [at, c] of [[0, 'rgba(14,8,4,0.85)'], [0.05, 'rgba(232,216,188,0.28)'], [0.16, 'rgba(232,216,188,0)'], [0.84, 'rgba(20,12,6,0)'], [0.95, 'rgba(20,12,6,0.35)'], [1, 'rgba(14,8,4,0.85)']]) e.addColorStop(at, c);
      g.fillStyle = e;
      g.fillRect(x0, 0, W, h);
      g.restore();
    }
  });
/** Laid stone, rough and uneven. */
const stones = () =>
  paintOn('stones', 512, 512, (g, w, h, rnd) => {
    g.fillStyle = '#6f695e';
    g.fillRect(0, 0, w, h);
    const rows = 11;
    for (let r = 0; r < rows; r++) {
      let x = -rnd() * 50;
      while (x < w) {
        const l = 34 + rnd() * 62;
        const k = 0.8 + rnd() * 0.36;
        const warm = rnd() * 16;
        for (const dx of [0, w]) {
          g.fillStyle = `rgb(${(160 + warm) * k},${(152 + warm * 0.6) * k},${138 * k})`;
          g.beginPath();
          g.roundRect(x + 2 - dx + w * (dx ? 2 : 0) * 0, (r * h) / rows + 2, l - 4, h / rows - 4, 6);
          g.fill();
        }
        for (let q = 0; q < 16; q++) {
          g.fillStyle = rnd() < 0.55 ? `rgba(50,46,38,${rnd() * 0.2})` : `rgba(240,236,220,${rnd() * 0.16})`;
          g.beginPath();
          g.ellipse(x + rnd() * l, ((r + rnd()) * h) / rows, 2 + rnd() * 8, 1.5 + rnd() * 5, rnd() * 3, 0, 7);
          g.fill();
        }
        if (rnd() < 0.22) {
          g.fillStyle = `rgba(96,112,62,${0.15 + rnd() * 0.25})`;
          g.beginPath();
          g.ellipse(x + l / 2, ((r + 0.8) * h) / rows, l * 0.4, 9, 0, 0, 7);
          g.fill();
        }
        x += l;
      }
    }
  });
const flat = (color, more) => new THREE.MeshLambertMaterial({ color, ...more });

/** A mesh being put together: quads, each corner [x, y, z, u, v], and how bright. */
class Build {
  p = [];
  uv = [];
  c = [];
  idx = [];
  quad(a, b, c, d, k = 1, tint = [1, 1, 1]) {
    const i = this.p.length / 3;
    for (const [n, q] of [a, b, c, d].entries()) {
      this.p.push(q[0], q[1], q[2]);
      this.uv.push(q[3] ?? 0, q[4] ?? 0);
      const s = Array.isArray(k) ? k[n] : k;
      this.c.push(tint[0] * s, tint[1] * s, tint[2] * s);
    }
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  /** A box: its middle, half sizes along (dx, dz), up and across. */
  box(x, y, z, dx, dz, l, h, w, tint = [1, 1, 1], u = 1) {
    const at = (a, b, c) => [x + dx * l * a - dz * w * c, y + h * b, z + dz * l * a + dx * w * c];
    const P = (a, b, c, s, t) => [...at(a, b, c), s * u, t * u];
    this.quad(P(-1, 1, 1, -l, 0), P(1, 1, 1, l, 0), P(1, 1, -1, l, w), P(-1, 1, -1, -l, w), 1.08, tint);
    this.quad(P(-1, -1, 1, -l, 0), P(1, -1, 1, l, 0), P(1, 1, 1, l, h), P(-1, 1, 1, -l, h), 0.9, tint);
    this.quad(P(1, -1, -1, -l, 0), P(-1, -1, -1, l, 0), P(-1, 1, -1, l, h), P(1, 1, -1, -l, h), 0.9, tint);
    this.quad(P(1, -1, 1, 0, 0), P(1, -1, -1, w, 0), P(1, 1, -1, w, h), P(1, 1, 1, 0, h), 0.8, tint);
    this.quad(P(-1, -1, -1, 0, 0), P(-1, -1, 1, w, 0), P(-1, 1, 1, w, h), P(-1, 1, -1, 0, h), 0.8, tint);
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    mat.vertexColors = true;
    mat.side = THREE.DoubleSide;
    return new THREE.Mesh(g, mat);
  }
}

/** The walls round the ponds, standing in the water with a rail along the top; the ground's cut off behind them. */
export function pondWalls(hole, T) {
  const out = [];
  const wood = new Build();
  const planks = new Build();
  const beams = new Build();
  const stone = new Build();
  for (const { pts, kind, pond } of hole.walls || []) {
    const level = T.ponds[pond].level;
    const n = pts.length;
    const B = kind === 'wood' ? wood : stone;
    const edge = pts.map(([x, y], i) => {
      const a = pts[(i - 1 + n) % n];
      const b = pts[(i + 1) % n];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      // (towards the land)
      const [nx, ny] = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
      return { x, y, nx, ny, top: Math.max(T.meshAt(x, y), T.meshAt(x + nx * 0.5, y + ny * 0.5), level + 0.5) + 0.05 };
    });
    const rnd = mulberry32(Math.round(edge[0].x * 31 + edge[0].y * 7) + n);
    let s = 0;
    let post = 0;
    let left = 0; // (how far along to the next plank)
    const big = kind === 'wood' ? 3.4 : 2.6; // (yards across the picture)
    for (let i = 0; i < n; i++) {
      const a = edge[i];
      const b = edge[(i + 1) % n];
      const l = Math.hypot(b.x - a.x, b.y - a.y);
      const P = (e, y, o, u, v) => [e.x + e.nx * o, y, e.y + e.ny * o, u, v];
      const u0 = s / big;
      const u1 = (s + l) / big;
      const low = level - 0.8;
      const wet = level + 0.16;
      if (kind === 'wood') {
        // plank by plank: each its own shade, a hair in front of or behind the next, no two cut quite the same height
        B.quad(P(a, low, -0.03, 0, 0), P(b, low, -0.03, 0, 0), P(b, b.top, -0.03, 0, 0), P(a, a.top, -0.03, 0, 0), 0.1);
        const WIDE = 0.265;
        for (; left < l; left += WIDE) {
          const m = (t) => {
            // (round the corner and on along the next side, if it's the last one of this)
            let [u, v, d] = [a, b, l];
            if (t > l && i + 1 < n) {
              t -= l;
              [u, v] = [b, edge[(i + 2) % n]];
              d = Math.hypot(v.x - u.x, v.y - u.y) || 1;
            }
            const k = Math.min(1, t / d);
            return { x: u.x + (v.x - u.x) * k, y: u.y + (v.y - u.y) * k, nx: u.nx, ny: u.ny, top: u.top + (v.top - u.top) * k };
          };
          const [p, q] = [m(left + 0.008), m(left + WIDE - 0.008)];
          const o = -0.075 - rnd() * 0.045;
          const k = 0.78 + rnd() * 0.36;
          const warm = rnd() * 0.12;
          const tint = [k * (1 + warm * 0.5), k, k * (1 - warm)];
          const v0 = Math.floor(rnd() * 4) / 4;
          const [u2, u3] = rnd() < 0.5 ? [v0, v0 + 0.25] : [v0 + 0.25, v0];
          const hi = -rnd() * 0.035;
          const line = wet + 0.1 + rnd() * 0.16;
          const t1 = (p.top - low) / 2.6;
          const slip = rnd();
          // (black under the water, green slime at its edge, a stain above that, then dry wood)
          planks.quad(P(p, low, o, u2, slip), P(q, low, o, u3, slip), P(q, wet, o, u3, slip + t1 * 0.35), P(p, wet, o, u2, slip + t1 * 0.35), [0.22, 0.22, 0.4, 0.4], [0.75, 1, 0.55]);
          planks.quad(P(p, wet, o, u2, slip + t1 * 0.35), P(q, wet, o, u3, slip + t1 * 0.35), P(q, line, o, u3, slip + t1 * 0.5), P(p, line, o, u2, slip + t1 * 0.5), [0.46, 0.46, 0.74, 0.74], [tint[0] * 0.92, tint[1], tint[2] * 0.82]);
          planks.quad(P(p, line, o, u2, slip + t1 * 0.5), P(q, line, o, u3, slip + t1 * 0.5), P(q, Math.max(line, q.top + hi), o, u3, slip + t1), P(p, Math.max(line, p.top + hi), o, u2, slip + t1), [0.82, 0.82, 1.02, 1.02], tint);
        }
        left -= l;
      } else {
      // (dark and green where the water's been)
      B.quad(P(a, low, -0.1, u0, 0), P(b, low, -0.1, u1, 0), P(b, wet, -0.1, u1, 0.42), P(a, wet, -0.1, u0, 0.42), [0.3, 0.3, 0.52, 0.52], [0.9, 1, 0.82]);
      B.quad(P(a, wet, -0.1, u0, 0.42), P(b, wet, -0.1, u1, 0.42), P(b, b.top, -0.1, u1, 1), P(a, a.top, -0.1, u0, 1), [0.74, 0.74, 1, 1]);
      }
      // the rail (or coping) along the top, a hand's breadth over both sides
      const R = kind === 'wood' ? beams : stone;
      const [f, k, t] = kind === 'wood' ? [-0.2, 0.2, 0.09] : [-0.22, 0.34, 0.12];
      R.quad(P(a, a.top + t, f, u0, 0), P(b, b.top + t, f, u1, 0), P(b, b.top + t, k, u1, 0.16), P(a, a.top + t, k, u0, 0.16), 1.2);
      R.quad(P(a, a.top - 0.04, f, u0, 0), P(b, b.top - 0.04, f, u1, 0), P(b, b.top + t, f, u1, 0.1), P(a, a.top + t, f, u0, 0.1), 0.85);
      R.quad(P(a, a.top + t, k, u0, 0), P(b, b.top + t, k, u1, 0), P(b, b.top - 0.1, k, u1, 0.1), P(a, a.top - 0.1, k, u0, 0.1), 0.8);
      if (kind === 'wood') {
        // a beam along the boards, and a post every couple of yards
        const y = (v) => v.top - 0.5;
        beams.quad(P(a, y(a), -0.2, u0, 0.2), P(b, y(b), -0.2, u1, 0.2), P(b, y(b) + 0.15, -0.2, u1, 0.3), P(a, y(a) + 0.15, -0.2, u0, 0.3), 0.82);
        // (and the shadow it throws on the planks under it)
        beams.quad(P(a, y(a) - 0.12, -0.123, u0, 0.2), P(b, y(b) - 0.12, -0.123, u1, 0.2), P(b, y(b), -0.123, u1, 0.3), P(a, y(a), -0.123, u0, 0.3), [0.34, 0.34, 0.2, 0.2]);
        beams.quad(P(a, y(a) + 0.15, -0.2, u0, 0.2), P(b, y(b) + 0.15, -0.2, u1, 0.2), P(b, y(b) + 0.15, -0.08, u1, 0.25), P(a, y(a) + 0.15, -0.08, u0, 0.25), 1.1);
        post -= l;
        if (post <= 0) {
          post = 2.4;
          // a round pile driven into the bed, its top sawn off and weathered pale, bound with an iron strap
          const [cx, cz] = [a.x - a.nx * 0.29, a.y - a.ny * 0.29];
          const hi = a.top + 0.26 + rnd() * 0.1;
          const R0 = 0.135 + rnd() * 0.025;
          const shade = 0.72 + rnd() * 0.26;
          const S = 9;
          const ring = (q, y2, r) => { const t = (q / S) * 6.2832; return [cx + Math.cos(t) * r, y2, cz + Math.sin(t) * r]; };
          for (let q = 0; q < S; q++) {
            const side = 0.8 + 0.3 * Math.cos(((q + 0.5) / S) * 6.2832 + 2.2);
            const at = (e, y2, r, v) => [...ring(q + e, y2, r), ((q + e) / S) * 0.5, v];
            planks.quad(at(0, low, R0 * 1.06, 0), at(1, low, R0 * 1.06, 0), at(1, wet, R0 * 1.04, 0.3), at(0, wet, R0 * 1.04, 0.3), [0.2, 0.2, 0.38, 0.38], [0.75, 1, 0.55]);
            planks.quad(at(0, wet, R0 * 1.04, 0.3), at(1, wet, R0 * 1.04, 0.3), at(1, hi, R0 * 0.94, 0.8), at(0, hi, R0 * 0.94, 0.8), [0.6 * side, 0.6 * side, shade * side, shade * side], [1, 0.95, 0.9]);
            planks.quad(at(0, hi, R0 * 0.94, 0.8), at(1, hi, R0 * 0.94, 0.8), [cx, hi + 0.03, cz, 0.1, 0.9], [cx, hi + 0.03, cz, 0.1, 0.9], 1.3, [1, 0.94, 0.84]);
            beams.quad(at(0, a.top - 0.46, R0 * 1.07, 0), at(1, a.top - 0.46, R0 * 1.07, 0), at(1, a.top - 0.39, R0 * 1.07, 0), at(0, a.top - 0.39, R0 * 1.07, 0), 0.24 * side, [0.9, 0.95, 1.1]);
          }
        }
      }
      s += l;
    }
  }
  if (wood.idx.length) out.push(wood.mesh(new THREE.MeshLambertMaterial({ color: 0x2a1c12 })), planks.mesh(new THREE.MeshLambertMaterial({ map: plank() })), beams.mesh(new THREE.MeshLambertMaterial({ map: boards() })));
  if (stone.idx.length) out.push(stone.mesh(new THREE.MeshLambertMaterial({ map: stones() })));
  for (const m of out) m.receiveShadow = true;
  return out;
}

/** A bridge. Stone: arches, with low walls either side. Wood: planks on posts, with a rail. */
export function bridge(b, hole, T) {
  const L = b.len;
  const g = new THREE.Group();
  const H = T.meshAt;
  const y0 = H(b.x - (b.dx * L) / 2, b.y - (b.dy * L) / 2);
  const y1 = H(b.x + (b.dx * L) / 2, b.y + (b.dy * L) / 2);
  const water = T.waterLevelAt(b.x, b.y) ?? Math.min(y0, y1) - 1;
  const rise = b.kind === 'wood' ? 0.25 + L * 0.02 : 0.35 + L * 0.045;
  const deck = (u) => y0 + (y1 - y0) * (u / L + 0.5) + rise * (1 - ((2 * u) / L) ** 2) + 0.05;
  if (b.kind === 'stone') {
    const mat = new THREE.MeshLambertMaterial({ map: stones() });
    const top = (up, from = -L / 2, to = L / 2) => {
      const p = [];
      for (let i = 0; i <= 24; i++) {
        const u = from + ((to - from) * i) / 24;
        p.push([u, deck(u) + up]);
      }
      return p;
    };
    const part = (up, low, wide, off, arches) => {
      const s = new THREE.Shape();
      const t = top(up);
      s.moveTo(-L / 2, low ?? t[0][1] - up);
      t.forEach(([u, y]) => s.lineTo(u, y));
      if (low == null) top(0).reverse().forEach(([u, y]) => s.lineTo(u, y));
      else s.lineTo(L / 2, low);
      s.closePath();
      if (arches) {
        const n = Math.max(1, Math.round((L - 2) / 8));
        const a = (L - 2.4) / n;
        for (let i = 0; i < n; i++) {
          const m = -L / 2 + 1.2 + a * (i + 0.5);
          const r = a / 2 - 0.45;
          const spring = water - 0.9;
          const crown = Math.min(deck(m) - 0.34, water + r * 1.05);
          const e = new THREE.Path();
          e.moveTo(m - r, spring);
          for (let k = 0; k <= 14; k++) {
            const q = Math.PI * (1 - k / 14);
            e.lineTo(m + Math.cos(q) * r, water - 0.15 + Math.sin(q) * (crown - water + 0.15));
          }
          e.lineTo(m + r, spring);
          e.closePath();
          s.holes.push(e);
        }
      }
      const geo = new THREE.ExtrudeGeometry(s, { depth: wide, bevelEnabled: false, curveSegments: 8 });
      geo.translate(0, 0, off - wide / 2);
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.36, uv.getY(i) * 0.36);
      const m = new THREE.Mesh(geo, mat);
      g.add(m);
    };
    const low = Math.min(water - 1, y0 - 1, y1 - 1);
    part(0, low, 2.5, 0, true);
    part(0.55, null, 0.3, -1.3);
    part(0.55, null, 0.3, 1.3);
  } else {
    const red = LANDS[hole.land]?.bridge;
    const B = new Build();
    const wood = red ? [1.5, 0.42, 0.3] : [1, 1, 1];
    const n = Math.round(L / 0.3);
    for (let i = 0; i < n; i++) {
      const u = -L / 2 + ((i + 0.5) * L) / n;
      B.box(u, deck(u), 0, 1, 0, 0.13, 0.04, 0.85, red ? [1.1, 0.8, 0.6] : [1.05 + (i % 3) * 0.06, 1.05, 1.05], 0.3);
    }
    for (const d of [-1, 1]) {
      const posts = Math.max(3, Math.round(L / 1.8));
      for (let i = 0; i <= posts; i++) {
        const u = -L / 2 + 0.1 + ((L - 0.2) * i) / posts;
        const lo = water - 0.9;
        const hi = deck(u) + 1.0;
        B.box(u, (lo + hi) / 2, d * 0.86, 1, 0, 0.06, (hi - lo) / 2, 0.06, wood, 0.4);
        if (i < posts) {
          const v = -L / 2 + 0.1 + ((L - 0.2) * (i + 1)) / posts;
          for (const up of [0.94, 0.5]) {
            const [ya, yb] = [deck(u) + up, deck(v) + up];
            for (const [e, t] of [[-0.045, 0], [0.045, 0]]) B.quad([u, ya - 0.05, d * 0.86 + e, 0, 0], [v, yb - 0.05, d * 0.86 + e, 1, 0], [v, yb + 0.05, d * 0.86 + e, 1, 0.1], [u, ya + 0.05, d * 0.86 + e, 0, 0.1], 0.95 + t, wood);
            B.quad([u, ya + 0.05, d * 0.86 - 0.045, 0, 0], [v, yb + 0.05, d * 0.86 - 0.045, 1, 0], [v, yb + 0.05, d * 0.86 + 0.045, 1, 0.1], [u, ya + 0.05, d * 0.86 + 0.045, 0, 0.1], 1.15, wood);
          }
        }
      }
    }
    g.add(B.mesh(new THREE.MeshLambertMaterial({ map: boards() })));
  }
  g.position.set(b.x, 0, b.y);
  g.rotation.y = -Math.atan2(b.dy, b.dx);
  return g;
}

const ROW = 0.85; // how deep a row is, and how much higher the one behind it
const UP = 0.42;
/**
 * Grandstands: rows of benches going up and back, hung with cloth front, sides and back, flags along the top; the biggest with a roof.
 * Gives { meshes, seats: [[x, y, z, which way they face (fx, fz)] …] }.
 */
export function grandstands(hole, T, colors = {}) {
  const cloth = new THREE.Color(colors.cloth || '#1a2b52');
  const trim = new THREE.Color(colors.trim || '#f2efe6');
  const gay = [colors.flag || '#c9a24a', '#f2efe6', colors.cloth || '#1a2b52'];
  const B = new Build();
  const seats = [];
  const rgb = (c) => [c.r, c.g, c.b];
  const H = T.meshAt;
  const pale = [0.62, 0.64, 0.66];
  const grey = [0.2, 0.21, 0.23];
  for (const s of hole.stands?.list || []) {
    const [ax, az] = [-s.fy, s.fx]; // along it
    const at = (a, b) => [s.x + ax * a - s.fx * b, s.y + az * a - s.fy * b];
    const deep = s.rows * ROW;
    let floor = -1e9;
    let low = 1e9;
    for (let a = -1; a <= 1; a += 0.25)
      for (let b = 0; b <= 1; b += 0.25) {
        const h = H(...at((a * s.len) / 2, b * deep));
        if (b === 0) floor = Math.max(floor, h);
        low = Math.min(low, h);
      }
    const base = floor + 1.0;
    const P = (a, b, y, u = 0, v = 0) => {
      const [x, z] = at(a, b);
      return [x, y, z, u, v];
    };
    const half = s.len / 2;
    const top = base + s.rows * UP;
    for (let r = 0; r < s.rows; r++) {
      const y = base + r * UP;
      // (the step, its front, and a bench along it)
      B.quad(P(-half, r * ROW, y), P(half, r * ROW, y), P(half, (r + 1) * ROW, y), P(-half, (r + 1) * ROW, y), 1, grey);
      B.quad(P(-half, (r + 1) * ROW, y), P(half, (r + 1) * ROW, y), P(half, (r + 1) * ROW, y + UP), P(-half, (r + 1) * ROW, y + UP), 0.8, grey);
      B.quad(P(-half, r * ROW + 0.42, y + 0.42), P(half, r * ROW + 0.42, y + 0.42), P(half, r * ROW + 0.72, y + 0.42), P(-half, r * ROW + 0.72, y + 0.42), 1.2, pale);
      B.quad(P(-half, r * ROW + 0.42, y + 0.3), P(half, r * ROW + 0.42, y + 0.3), P(half, r * ROW + 0.42, y + 0.42), P(-half, r * ROW + 0.42, y + 0.42), 0.9, pale);
      for (let a = -half + 0.5; a < half - 0.3; a += 0.66) {
        // (the steps up between the seats)
        if (Math.abs(((a + half) % 9) - 4.5) < 0.55) continue;
        const [x, z] = at(a, r * ROW + 0.5);
        seats.push([x, y, z, s.fx, s.fy]);
      }
    }
    // the cloth: folds in it, and a pale band along the top
    const fold = (a, b, y0, y1, n) => {
      for (let i = 0; i < n; i++) {
        const q = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        const [u, v] = [q(i / n), q((i + 1) / n)];
        const Y = (f, t) => (typeof f === 'function' ? f(t) : f);
        const k = 0.86 + 0.3 * Math.abs(Math.sin(i * 1.9));
        B.quad(P(u[0], u[1], Y(y0, i / n)), P(v[0], v[1], Y(y0, (i + 1) / n)), P(v[0], v[1], Y(y1, (i + 1) / n)), P(u[0], u[1], Y(y1, i / n)), k, rgb(cloth));
      }
    };
    const rail = base + 0.95;
    fold([-half, -0.05], [half, -0.05], low - 0.4, rail, Math.round(s.len / 1.1));
    B.quad(P(-half, -0.08, rail - 0.2), P(half, -0.08, rail - 0.2), P(half, -0.08, rail), P(-half, -0.08, rail), 1, rgb(trim));
    for (const d of [-half, half]) fold([d, -0.05], [d, deep], low - 0.4, (t) => rail + (top + 0.75 - rail) * t, Math.round(deep / 1.1));
    fold([-half, deep], [half, deep], low - 0.4, top + 1.05, Math.round(s.len / 1.1));
    B.quad(P(-half, deep + 0.03, top + 0.85), P(half, deep + 0.03, top + 0.85), P(half, deep + 0.03, top + 1.05), P(-half, deep + 0.03, top + 1.05), 1, rgb(trim));
    // flags along the back
    const n = Math.max(2, Math.round(s.len / 7));
    for (let i = 0; i <= n; i++) {
      const a = -half + 0.2 + ((s.len - 0.4) * i) / n;
      const [x, z] = at(a, deep);
      const hi = top + 3.9;
      B.box(x, (top + hi) / 2, z, 1, 0, 0.035, (hi - top) / 2, 0.035, [0.86, 0.86, 0.84]);
      const c = rgb(new THREE.Color(gay[i % gay.length]));
      let [px, pz, py] = [x, z, 0];
      for (let q = 0; q < 4; q++) {
        const [nx, nz, ny] = [px + 0.36, pz + 0.16 * Math.sin(q * 1.6 + i), -0.03 * (q + 1)];
        B.quad([px, hi - 0.85 + py, pz], [nx, hi - 0.85 + ny, nz], [nx, hi - 0.05 + ny, nz], [px, hi - 0.05 + py, pz], q % 2 ? 0.86 : 1.08, c);
        [px, pz, py] = [nx, nz, ny];
      }
    }
    // a roof over the biggest
    if (s.rows >= 16) {
      const y = top + 3.1;
      const white = rgb(new THREE.Color('#f4f2ec'));
      B.quad(P(-half - 0.4, deep * 0.38, y + 0.5), P(half + 0.4, deep * 0.38, y + 0.5), P(half + 0.4, deep + 0.5, y), P(-half - 0.4, deep + 0.5, y), 1, white);
      B.quad(P(-half - 0.4, deep * 0.38, y + 0.05), P(half + 0.4, deep * 0.38, y + 0.05), P(half + 0.4, deep * 0.38, y + 0.5), P(-half - 0.4, deep * 0.38, y + 0.5), 1, rgb(cloth));
      for (let a = -half; a <= half + 0.1; a += s.len / 4) {
        const [x, z] = at(a, deep - 0.1);
        B.box(x, (top + y) / 2, z, 1, 0, 0.07, (y - top) / 2 + 0.2, 0.07, [0.8, 0.8, 0.8]);
      }
    }
  }
  const mesh = B.mesh(flat(0xffffff));
  mesh.receiveShadow = false;
  return { meshes: [mesh], seats };
}
