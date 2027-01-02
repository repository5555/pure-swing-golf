// Drawing: the course is painted once per hole into an image, then the camera
// moves over it. Trees, flag, ball and aim guides are drawn live each frame.
import { mulberry32, fwd, clamp } from './util.js';
import { valueNoise } from './course.js';
import { LANDS, arid, eachRow } from './lands.js';
import { LITE } from './lite.js';
import { putText } from './hand.js';

const GRASS = {
  forest: '#1c3520',
  forestFloor: '#26432a',
  rough: '#517f3b',
  deep: '#477232',
  firstCut: '#5e9445',
  fairway: '#72ab4d',
  tee: '#79b153',
  fringe: '#6aa84a',
  green: '#88c55b',
  sand: '#ead9a6',
  sandDark: '#cfb77c',
  waterTop: '#3d8fbf',
  waterDeep: '#1d5a87',
  bank: '#3c6a31',
};

function makeNoise(size, seed, alpha) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const rnd = mulberry32(seed);
  for (let i = 0; i < size * size; i++) {
    const v = rnd();
    const light = v > 0.5;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = light ? 255 : 0;
    img.data[i * 4 + 3] = Math.abs(v - 0.5) * 2 * alpha * 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** Pre-rendered tree canopies (with their soft shadow) in a few varieties. */
function makeTreeSprites() {
  const sprites = [];
  const palettes = [
    ['#8cc063', '#4f8a3a', '#2c5a2a'],
    ['#7fb55c', '#3f7a35', '#23502a'],
    ['#9bc76d', '#5b9442', '#30612d'],
    ['#78ad57', '#3a7334', '#1f4826'],
  ];
  for (let v = 0; v < 8; v++) {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const rnd = mulberry32(v * 71 + 5);
    const R = size * 0.27; // canopy radius in sprite pixels
    const cx = size * 0.42;
    const cy = size * 0.42;
    const blobs = [];
    const n = 6 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.6;
      const d = R * (0.35 + rnd() * 0.25);
      blobs.push({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, r: R * (0.48 + rnd() * 0.2) });
    }
    blobs.push({ x: cx, y: cy, r: R * 0.62 });
    // Soft shadow, cast down and to the right (sun from the top left).
    for (let k = 6; k >= 1; k--) {
      g.fillStyle = `rgba(10, 30, 12, ${0.05})`;
      for (const b of blobs) {
        g.beginPath();
        g.arc(b.x + R * 0.42, b.y + R * 0.55, b.r + k * 2.2, 0, Math.PI * 2);
        g.fill();
      }
    }
    const pal = palettes[v % palettes.length];
    // Dark base, then lit tops for depth.
    for (const b of blobs) {
      g.fillStyle = pal[2];
      g.beginPath();
      g.arc(b.x + 3, b.y + 4, b.r, 0, Math.PI * 2);
      g.fill();
    }
    for (const b of blobs) {
      const gr = g.createRadialGradient(b.x - b.r * 0.35, b.y - b.r * 0.4, b.r * 0.1, b.x, b.y, b.r);
      gr.addColorStop(0, pal[0]);
      gr.addColorStop(0.55, pal[1]);
      gr.addColorStop(1, pal[2]);
      g.fillStyle = gr;
      g.beginPath();
      g.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      g.fill();
    }
    // Leaf texture speckles
    for (let i = 0; i < 140; i++) {
      const a = rnd() * Math.PI * 2;
      const d = Math.sqrt(rnd()) * R * 1.05;
      const x = cx + Math.cos(a) * d;
      const y = cy + Math.sin(a) * d;
      g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,220,0.10)' : 'rgba(0,30,0,0.13)';
      g.beginPath();
      g.arc(x, y, 2 + rnd() * 4, 0, Math.PI * 2);
      g.fill();
    }
    sprites.push({ canvas: c, R, cx, cy, size });
  }
  return sprites;
}

let C = GRASS; // (the colours of the country being painted)

function stripes(g, x0, y0, w, h, band, alpha, angle = 0) {
  g.save();
  g.translate(x0 + w / 2, y0 + h / 2);
  g.rotate(angle);
  const L = Math.hypot(w, h);
  g.fillStyle = `rgba(255,255,255,${alpha})`;
  for (let y = -L / 2; y < L / 2; y += band * 2) g.fillRect(-L / 2, y, L, band);
  g.restore();
}

/** The fairways' mowing (see mow in countries.js). */
function mown(g, hole, w, h) {
  const how = LANDS[hole.land]?.mow;
  if (how === 'cross') {
    stripes(g, 0, 0, w, h, 6.5, 0.075, 0.785);
    stripes(g, 0, 0, w, h, 6.5, 0.075, -0.785);
  } else if (how === 'diamond') {
    stripes(g, 0, 0, w, h, 9, 0.075, 0.46);
    stripes(g, 0, 0, w, h, 9, 0.075, -0.46);
  } else if (how === 'halves') {
    // (up one side and back down the other)
    const line = hole.centerline;
    const out = line.map(([x, y], i) => {
      const a = line[Math.max(0, i - 1)];
      const b = line[Math.min(line.length - 1, i + 1)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [x - ((b[1] - a[1]) / l) * 70, y + ((b[0] - a[0]) / l) * 70];
    });
    g.fillStyle = 'rgba(255,255,255,0.11)';
    g.beginPath();
    [...line, ...out.reverse()].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.fill();
  } else stripes(g, 0, 0, w, h, how === 'bands' ? 8 : 6, how === 'bands' ? 0.1 : 0.085);
}

function noiseFill(g, noise, S, path) {
  const pat = g.createPattern(noise, 'repeat');
  pat.setTransform(new DOMMatrix([1.5 / S, 0, 0, 1.5 / S, 0, 0]));
  g.fillStyle = pat;
  if (path) g.fill(path);
  else g.fillRect(-100, -100, 2000, 2000);
}

/**
 * The deep-rough patches, as an image at one pixel per yard: the same patches lieAt() uses
 * (thicker further out, only the densest close to the fairway, green and tee).
 */
const deepCache = new WeakMap();
function deepRough(hole) {
  if (deepCache.has(hole)) return deepCache.get(hole);
  const W = Math.ceil(hole.bounds.w);
  const H = Math.ceil(hole.bounds.h);
  const layer = (thr) => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    const img = g.createImageData(W, H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const n = valueNoise((x + 0.5) / 10, (y + 0.5) / 10, hole.seed);
        if (n > thr) {
          const i = (y * W + x) * 4;
          img.data[i + 3] = Math.min(255, (n - thr) * 2600);
        }
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  };
  const far = layer(0.4);
  far.getContext('2d').filter = 'none';
  const g = far.getContext('2d');
  // clear the deep stuff from within 14 yd of the short grass (with a soft edge, not a cut-out)…
  g.globalCompositeOperation = 'destination-out';
  g.lineJoin = 'round';
  g.lineWidth = 26;
  g.filter = 'blur(3px)';
  for (const p of [...hole.fairwayPaths, hole.greenPath, hole.teePath]) {
    g.stroke(p);
    g.fill(p);
  }
  g.filter = 'none';
  // …except the thickest patches
  g.globalCompositeOperation = 'source-over';
  g.drawImage(layer(0.72), 0, 0);
  // and tint it
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = C.deep;
  g.fillRect(0, 0, W, H);
  deepCache.set(hole, far);
  return far;
}

/**
 * Little things all over the ground: TILE yards square of them, painted once and laid side by side (painted one by one over a whole
 * hole they took most of a second). each(rnd): one of them, as [x, y, r, [colour, sideways, down, how flat], …], in yards.
 */
const TILE = 60;
function strew(g, S, key, n, turn, each, [ox, oy, wYd, hYd]) {
  const px = Math.max(64, Math.round(TILE * S));
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const q = c.getContext('2d');
  q.scale(px / TILE, px / TILE);
  const rnd = mulberry32(key);
  for (let i = 0; i < n; i++) {
    const x = rnd() * TILE;
    const y = rnd() * TILE;
    const [r, ...parts] = each(rnd);
    for (const [fill, dx, dy, flat] of parts) {
      q.fillStyle = fill;
      q.beginPath();
      // (over the edge, and it comes in again on the other side)
      for (const ax of x < 1 ? [0, TILE] : x > TILE - 1 ? [0, -TILE] : [0]) for (const ay of y < 1 ? [0, TILE] : y > TILE - 1 ? [0, -TILE] : [0]) {
        q.moveTo(x + ax + r * dx + r, y + ay + r * dy);
        q.ellipse(x + ax + r * dx, y + ay + r * dy, r, r * flat, turn ?? i * 1.7, 0, 6.3);
      }
      q.fill();
    }
  }
  const p = g.createPattern(c, 'repeat');
  p.setTransform(new DOMMatrix().scale(TILE / px));
  g.fillStyle = p;
  g.fillRect(ox, oy, wYd, hYd);
}

/** The desert floor: sand and grit in drifts of different reds and tans, small stones, and the watered grass in its midst. */
function paintDesert(g, hole, S, [ox, oy, wYd, hYd], tones, noise) {
  const rnd = mulberry32(hole.seed * 23 + 5);
  const M = 45;
  const { w, h } = hole.bounds;
  g.save();
  g.fillStyle = tones[0];
  g.fillRect(ox, oy, wYd, hYd);
  const W = w + M * 2;
  const H = h + M * 2;
  for (let i = 0; i < (W * H) / 190; i++) {
    const x = -M + rnd() * W;
    const y = -M + rnd() * H;
    const r = 3 + rnd() * rnd() * 22;
    const c = tones[1 + Math.floor(rnd() * 3)];
    const a = 0.22 + rnd() * 0.3;
    if (x + r < ox || y + r < oy || x - r > ox + wYd || y - r > oy + hYd) continue;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, c + Math.round(a * 255).toString(16).padStart(2, '0'));
    gr.addColorStop(1, c + '00');
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // stones (each with the dark side it throws), and dry stalks
  strew(g, S, 41, (TILE * TILE) / 9, null, (q) => {
    const r = 0.03 + q() * q() * q() * 0.2;
    const t = q();
    return [r, ['rgba(74,48,30,0.5)', 0.35, 0.3, 0.8], [t < 0.4 ? '#8d6a4e' : t < 0.75 ? '#b3947a' : t < 0.9 ? '#7c8055' : '#d8c3a4', 0, 0, 0.8]];
  }, [ox, oy, wYd, hYd]);
  noiseFill(g, noise, S);
  // the watered grass
  g.lineJoin = 'round';
  g.fillStyle = g.strokeStyle = C.rough;
  const rim = hole.rim;
  const lay = () => {
    for (const fw of hole.fairwayPaths) {
      g.lineWidth = rim.fairway * 2;
      g.stroke(fw);
    }
    g.lineWidth = rim.green * 2;
    g.stroke(hole.greenPath);
    g.lineWidth = rim.tee * 2;
    g.stroke(hole.teePath);
    g.fill(hole.teePath);
  };
  g.filter = 'blur(' + Math.max(0.6, S * 0.5) + 'px)';
  lay();
  g.filter = 'none';
  g.restore();
}

/** The links' rough: green in the hollows, wheat-gold where the grass has dried, brown with heather here and there, all tussocks. */
function paintLinks(g, hole, S, [ox, oy, wYd, hYd]) {
  const rnd = mulberry32(hole.seed * 23 + 5);
  const M = 45;
  const { w, h } = hole.bounds;
  const W = w + M * 2;
  const H = h + M * 2;
  const seen = (x, y, r) => x + r > ox && y + r > oy && x - r < ox + wYd && y - r < oy + hYd;
  const tones = ['#5d7a35', '#6b843f', '#c4b070', '#b8a463', '#a59a58', '#4f6c30'];
  for (let i = 0; i < (W * H) / 90; i++) {
    const x = -M + rnd() * W;
    const y = -M + rnd() * H;
    const r = 2.5 + rnd() * rnd() * 27;
    const c = rnd() < 0.07 ? '#705a4c' : tones[Math.floor(rnd() * tones.length)];
    const a = (0.3 + rnd() * 0.42) * Math.min(1, 0.1 + (r - 2.5) / 9); // (the small ones only just there: they look like rings otherwise)
    const flat = 0.5 + rnd() * 0.5;
    const turn = rnd() * 3.14;
    if (!seen(x, y, r) || hole.coastDist(x, y) < 27 + r * 0.6) continue;
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    g.scale(1, flat);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
    gr.addColorStop(0, c + Math.round(a * 255).toString(16).padStart(2, '0'));
    gr.addColorStop(1, c + '00');
    g.fillStyle = gr;
    g.fillRect(-r, -r, r * 2, r * 2);
    g.restore();
  }
  // tussocks: each a pale crown with its own shade beside it
  g.lineCap = 'round';
  strew(g, S, 43, (TILE * TILE) / 2.6, 0.6, (q) => {
    const r = 0.12 + q() * 0.34;
    const t = q();
    return [r, ['rgba(52,58,24,0.26)', 0.5, 0.4, 0.7], [t < 0.4 ? 'rgba(206,188,122,0.42)' : t < 0.8 ? 'rgba(150,158,84,0.42)' : 'rgba(110,126,60,0.42)', 0, 0, 0.7]];
  }, [ox, oy, wYd, hYd]);
}

/** Paint the ground for a region of the hole at S device pixels per yard. */
/**
 * The property's shore round a hole, at a yard a pixel over the hole's ground (worked out once a hole):
 * the sea (deep blue on the map; in 3D its bed, under the water surface), the rock of the cliffs and sea
 * stacks, the cove's sand, and the windswept bunch grass along the bluffs. Also a mask of the bare
 * ground (rock, sand, sea bed) for the 3D view, where no turf grows.
 */
const coastCache = new WeakMap();
export function coastLayers(hole, ox, oy, wYd, hYd) {
  const key = ox + ',' + oy + ',' + wYd + ',' + hYd;
  const hit = coastCache.get(hole);
  if (hit && hit.key === key) return hit;
  const W = Math.ceil(wYd);
  const H = Math.ceil(hYd);
  const mk = () => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    return c;
  };
  const map = mk();
  const bed = mk();
  const bare = mk();
  const im = [map, bed, bare].map((c) => c.getContext('2d').createImageData(W, H));
  const rnd = mulberry32(hole.seed * 5 + 3);
  const put = (img, o, r, g, b, a) => {
    img.data[o] = r;
    img.data[o + 1] = g;
    img.data[o + 2] = b;
    img.data[o + 3] = a;
  };
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const x = ox + i;
      const y = oy + j;
      const w = hole.world(x, y);
      const o = (j * W + i) * 4;
      const n = rnd() * 16 - 8;
      if (w.sea || w.h < 0.15) {
        // the sea: on the map, blue (lighter in the shallows and the surf); in 3D, its bed
        const dpt = Math.max(0, -w.h);
        const k = Math.min(1, dpt / 14);
        put(im[0], o, 61 - 40 * k + n * 0.3, 143 - 70 * k + n * 0.3, 191 - 60 * k, 255);
        const sandy = w.beach > 0.2 ? 1 : 0.35;
        put(im[1], o, (96 + 40 * sandy) * (1 - 0.5 * k) + n, (92 + 34 * sandy) * (1 - 0.5 * k) + n, (74 + 20 * sandy) * (1 - 0.45 * k) + n, 255);
        put(im[2], o, 30, 0, 0, 255);
        if (w.cliff > 0.5 && w.h > -1.2) {
          // rocks breaking the surface at the foot of the cliffs
          put(im[0], o, 104 + n, 98 + n, 86 + n, 255);
          put(im[1], o, 92 + n, 86 + n, 76 + n, 255);
        }
        continue;
      }
      if (w.cliff > 0.35) {
        // bare rock: grey-brown, banded and mottled
        const band = Math.sin(w.h * 1.7 + x * 0.05) * 10;
        const [kr, kg, kb] = LANDS[hole.land]?.rock || [1, 1, 1];
        const r = 112 + band + n;
        put(im[0], o, r * kr, (r - 6) * kg, (r - 18) * kb, 255);
        put(im[1], o, r * kr, (r - 6) * kg, (r - 18) * kb, 255);
        put(im[2], o, 30, 0, 0, 255);
        continue;
      }
      if (w.beach > 0.25) {
        const pale = LANDS[hole.land]?.sea ? 1 : 0; // (coral sand)
        put(im[0], o, 214 + n + 24 * pale, 198 + n + 28 * pale, 150 + n + 58 * pale, 255);
        put(im[1], o, 196 + n + 34 * pale, 182 + n + 36 * pale, 140 + n + 62 * pale, 255);
        put(im[2], o, 30, 0, 0, 255);
        continue;
      }
      // the bluffs: coastal grass in drifts (green in the hollows, tawny and dry where the wind takes it),
      // and patches of sage; fading into the plain rough inland
      const a = Math.min(1, w.coastal * 1.1 + w.cliff * 1.5) * 0.8;
      if (a > 0.02) {
        const big = valueNoise(x / 24, y / 24, 401) * 0.65 + valueNoise(x / 9, y / 9, 403) * 0.35;
        const dry = Math.min(1, Math.max(0, (big - 0.42) / 0.3)) * (0.5 + 0.5 * w.coastal);
        const t = rnd();
        let r = 96 + (150 - 96) * dry + 18 * t + n;
        let g = 126 + (146 - 126) * dry + 12 * t + n;
        let b = 58 + (80 - 58) * dry + n;
        const shore = LANDS[hole.land]?.shore;
        if (shore) {
          // (this country's own long grass, drier on the edge)
          const t2 = [C.deep, C.forestFloor].map((q) => [1, 3, 5].map((k) => parseInt(q.slice(k, k + 2), 16)));
          [r, g, b] = [0, 1, 2].map((k) => t2[0][k] + (t2[1][k] - t2[0][k]) * dry + 14 * (t - 0.5) + n);
        } else if (hole.land) {
          // (dunes: pale gold on the tops, a little green left in the hollows)
          const gold = Math.min(1, Math.max(0, (big - 0.25) / 0.35));
          r = 112 + 58 * gold + 16 * t + n;
          g = 128 + 22 * gold + 12 * t + n;
          b = 60 + 26 * gold + n;
        }
        const shrub = valueNoise(x / 6, y / 6, 409) * 0.6 + valueNoise(x / 2.5, y / 2.5, 411) * 0.4;
        // (patches of a cooler sage green, faint: dark patches here read as shadows with no trees)
        if (shrub > 0.64 && w.cliff < 0.2) {
          const k = Math.min(1, (shrub - 0.64) / 0.1) * 0.3;
          r += (100 - r) * k;
          g += (124 - g) * k;
          b += (84 - b) * k;
        }
        put(im[0], o, r, g, b, a * 255);
        put(im[1], o, r, g, b, a * 255);
      }
    }
  }
  [map, bed, bare].forEach((c, i) => c.getContext('2d').putImageData(im[i], 0, 0));
  const out = { key, map, bed, bare, ox, oy, W, H };
  coastCache.set(hole, out);
  return out;
}

/**
 * Each pond's bed, and the mud at its edge, where the water really gets to (the bank above that is grass, like the rest): a picture of each at
 * three dots a yard, worked out once a hole. Null until the lie of the land's known.
 */
const bedCache = new WeakMap();
function pondBeds(hole) {
  const T = hole.terrain;
  if (!T?.waterLevelAt) return null;
  if (bedCache.has(hole)) return bedCache.get(hole);
  const Q = 3;
  const all = hole.water.map((wd, i) => {
    if (hole.walls?.some((q) => q.pond === i)) return null;
    const pts = hole.waterEdges?.[i]?.pts || wd.river;
    if (!pts) return null;
    const pad = wd.river ? Math.max(...[].concat(wd.width)) + 3 : 3;
    const [x0, y0] = [0, 1].map((k) => Math.floor(Math.min(...pts.map((p) => p[k])) - pad));
    const [x1, y1] = [0, 1].map((k) => Math.ceil(Math.max(...pts.map((p) => p[k])) + pad));
    const c = document.createElement('canvas');
    c.width = (x1 - x0) * Q;
    c.height = (y1 - y0) * Q;
    const g = c.getContext('2d', { willReadFrequently: true });
    // (where it could be wet at all: its outline and a step outside it)
    g.setTransform(Q, 0, 0, Q, -x0 * Q, -y0 * Q);
    g.lineWidth = 2.4;
    g.fill(hole.waterPaths[i]);
    g.stroke(hole.waterPaths[i]);
    const im = g.getImageData(0, 0, c.width, c.height);
    const d = im.data;
    for (let j = 0, o = 0; j < c.height; j++)
      for (let k = 0; k < c.width; k++, o += 4) {
        if (!d[o + 3]) continue;
        const [x, y] = [x0 + (k + 0.5) / Q, y0 + (j + 0.5) / Q];
        const level = T.waterLevelAt(x, y);
        const up = (level == null ? 0.2 : T.meshAt(x, y) - level) + (valueNoise(x / 0.9, y / 0.9, 77) - 0.5) * 0.16 + (valueNoise(x / 4, y / 4, 79) - 0.5) * 0.14;
        // (from the bottom up: the bed, mud, and grass growing down to it)
        const deep = Math.min(1, Math.max(0, (0.02 - up) / 0.3));
        d[o] = 78 - 34 * deep;
        d[o + 1] = 76 - 18 * deep;
        d[o + 2] = 48 - 10 * deep;
        d[o + 3] *= Math.min(1, Math.max(0, (0.3 - up) / 0.2)) * 0.96;
      }
    g.putImageData(im, 0, 0);
    return { c, x0, y0, w: x1 - x0, h: y1 - y0 };
  });
  bedCache.set(hole, all);
  return all;
}

export function paintGround(hole, S, ox, oy, wYd, hYd, noise, opts = {}) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(wYd * S);
  c.height = Math.ceil(hYd * S);
  const g = c.getContext('2d');
  g.setTransform(S, 0, 0, S, -ox * S, -oy * S);
  const { w, h } = hole.bounds;
  const rnd = mulberry32(hole.seed * 7 + 1);
  const land = LANDS[hole.land];
  const sands = land?.sand || ['#ddcfa6', '#e9dcb4', '#efe3be'];
  C = land ? { ...GRASS, ...land.paint } : GRASS;

  // Woods floor outside the course, rough inside.
  g.fillStyle = C.forestFloor;
  g.fillRect(ox, oy, wYd, hYd);
  // (the rough fading into the woods floor over a few yards, not along a ruled line)
  g.fillStyle = C.rough;
  g.filter = 'blur(' + Math.max(1, S * 3) + 'px)';
  g.beginPath();
  g.roundRect(-4, -4, w + 8, h + 8, 14);
  g.fill();
  g.filter = 'none';
  g.beginPath();
  g.roundRect(0, 0, w, h, 12);
  g.fill();

  // Large soft mottling so the rough isn't flat.
  for (let i = 0; i < (w * h) / 700; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const r = 8 + rnd() * 24;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const light = rnd() < 0.5;
    gr.addColorStop(0, light ? 'rgba(170,205,100,0.1)' : 'rgba(15,45,20,0.08)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  noiseFill(g, noise, S);

  if (hole.rim) paintDesert(g, hole, S, [ox, oy, wYd, hYd], land.waste, noise);
  // Deep rough: darker, coarser patches (soft-edged).
  else if (!hole.range) {
    g.save();
    g.imageSmoothingEnabled = true;
    g.globalAlpha = 0.7;
    g.filter = 'blur(' + Math.max(0.5, S * 0.8) + 'px)';
    g.drawImage(deepRough(hole), 0, 0, Math.ceil(w), Math.ceil(h));
    g.filter = 'none';
    g.restore();
  }
  // (the lawn round a building, kept like the rest of the place)
  if (hole.landmark) {
    const m = hole.landmark;
    g.save();
    g.translate(m.x, m.y);
    g.rotate(-m.facing);
    g.filter = 'blur(' + Math.max(1, S * 4) + 'px)';
    g.fillStyle = C.rough;
    g.beginPath();
    g.roundRect(-m.r - 12, -20, (m.r + 12) * 2, 54, 16);
    g.fill();
    g.restore();
  }
  // (the ground under what's planted in lines: its colour, so a field still shows when the plants are too far off to draw)
  if (land?.rows && !hole.range) {
    const R = land.rows;
    g.save();
    for (const [wide, tones] of [[R.gap * 1.02, R.soil && [R.soil]], [R.gap * (R.soil ? 0.66 : 1.02), R.paint]])
      if (tones)
        eachRow(hole, (x, y, k, turn) => {
          if (x < ox - 3 || y < oy - 3 || x > ox + wYd + 3 || y > oy + hYd + 3) return;
          g.fillStyle = tones[k % tones.length];
          g.translate(x, y);
          g.rotate(turn);
          g.fillRect(-1.15, -wide / 2, 2.3, wide);
          g.rotate(-turn);
          g.translate(-x, -y);
        }, 2.1);
    g.restore();
  }

  // The property's shore: the sea, the cliffs and the cove's sand (over the rough and the woods floor)
  if (hole.world) {
    const M = 40;
    const L = coastLayers(hole, -M, -M, w + M * 2, h + M * 2);
    g.save();
    g.imageSmoothingEnabled = true;
    g.drawImage(opts.bed ? L.bed : L.map, L.ox, L.oy, L.W, L.H);
    g.restore();
    if (hole.land === 'links') paintLinks(g, hole, S, [ox, oy, wYd, hYd]);
  }

  // Fairways: a narrow first cut that fades into the rough, mowing stripes, grain.
  for (const fw of hole.fairwayPaths) {
    g.save();
    g.lineJoin = 'round';
    g.strokeStyle = C.firstCut;
    g.filter = 'blur(' + Math.max(0.5, S * 0.7) + 'px)';
    g.lineWidth = 4.5;
    g.stroke(fw);
    g.filter = 'none';
    g.lineWidth = 3;
    g.stroke(fw);
    g.fillStyle = C.fairway;
    g.fill(fw);
    g.clip(fw);
    mown(g, hole, w, h);
    noiseFill(g, noise, S, fw);
    g.restore();
  }

  // Along a river the fairway gives way to a strip of rough on each bank (ending in its first cut,
  // as it does at its other edges).
  for (const bp of hole.riverBanks || []) {
    for (const fw of hole.fairwayPaths) {
      g.save();
      g.clip(fw);
      g.save();
      g.clip(bp);
      g.fillStyle = C.rough;
      g.fill(bp);
      noiseFill(g, noise, S, bp);
      g.restore();
      g.lineJoin = 'round';
      g.strokeStyle = C.firstCut;
      g.filter = 'blur(' + Math.max(0.5, S * 0.7) + 'px)';
      g.lineWidth = 4.5;
      g.stroke(bp);
      g.filter = 'none';
      g.lineWidth = 3;
      g.stroke(bp);
      g.restore();
    }
  }

  // Tee box
  g.save();
  g.fillStyle = C.firstCut;
  g.fill(hole.teePath);
  g.clip(hole.teePath);
  g.fillStyle = C.tee;
  g.fill(hole.teePath);
  stripes(g, hole.tee.x - 10, hole.tee.y - 10, 20, 20, 1.6, 0.07);
  g.restore();

  // Green with fringe and checkerboard mowing.
  g.save();
  g.lineJoin = 'round';
  g.strokeStyle = C.fringe;
  g.lineWidth = 3.4;
  g.stroke(hole.greenPath);
  g.fillStyle = C.green;
  g.fill(hole.greenPath);
  g.clip(hole.greenPath);
  const gb = hole.greenBox;
  stripes(g, gb.x, gb.y, gb.w, gb.h, 2.2, 0.065, 0.785);
  stripes(g, gb.x, gb.y, gb.w, gb.h, 2.2, 0.045, -0.785);
  const gr = g.createRadialGradient(hole.green.cx - 4, hole.green.cy - 4, 1, hole.green.cx, hole.green.cy, Math.max(hole.green.rx, hole.green.ry) * 1.2);
  gr.addColorStop(0, 'rgba(255,255,220,0.12)');
  gr.addColorStop(1, 'rgba(0,40,0,0.10)');
  g.fillStyle = gr;
  g.fill(hole.greenPath);
  g.restore();

  // Range targets: smaller greens with the same finish.
  for (const t of hole.targets || []) {
    g.save();
    g.lineJoin = 'round';
    g.strokeStyle = C.fringe;
    g.lineWidth = 3.4;
    g.stroke(t.path);
    g.fillStyle = C.green;
    g.fill(t.path);
    g.clip(t.path);
    stripes(g, t.cx - 16, t.cy - 16, 32, 32, 2.2, 0.045, 0.785);
    g.restore();
  }
  // Range yardage lines and numbers painted on the grass.
  if (hole.yardLines) {
    g.save();
    g.strokeStyle = 'rgba(255,255,255,0.22)';
    g.lineWidth = 0.6;
    g.setLineDash([3, 3]);
    g.fillStyle = 'rgba(255,255,255,0.5)';
    g.font = '600 7px system-ui, sans-serif';
    g.textAlign = 'center';
    for (const yd of hole.yardLines) {
      const y = hole.tee.y - yd;
      if (y < 4) continue;
      g.beginPath();
      g.moveTo(20, y);
      g.lineTo(hole.bounds.w - 20, y);
      g.stroke();
      putText(g, String(yd), 34, y - 2);
      putText(g, String(yd), hole.bounds.w - 34, y - 2);
    }
    g.restore();
  }

  // Bunkers: grass lip, sand gradient, inner shadow under the top-left lip, grain.
  hole.bunkerPaths.forEach((bp, i) => {
    const b = hole.bunkers[i];
    g.save();
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(40,75,30,0.55)';
    g.lineWidth = 1.4;
    g.stroke(bp);
    if (opts.bed) {
      // 3D view: the sun does the shading, so even, bright sand (a touch darker and damper towards the
      // middle, where it's been splashed out and settles), a cut sod edge, and sand flecked over the lip
      const sg = g.createRadialGradient(b.cx, b.cy, 0, b.cx, b.cy, Math.max(b.rx, b.ry) * 1.3);
      sg.addColorStop(0, sands[0]);
      sg.addColorStop(0.7, sands[1]);
      sg.addColorStop(1, sands[2]);
      g.fillStyle = sg;
      g.fill(bp);
      g.clip(bp);
      g.strokeStyle = 'rgba(96,78,44,0.35)';
      g.lineWidth = 1.2;
      g.stroke(bp);
      noiseFill(g, noise, S, bp);
      g.restore();
      return;
    }
    const sg = g.createLinearGradient(b.cx - b.rx, b.cy - b.ry, b.cx + b.rx, b.cy + b.ry);
    sg.addColorStop(0, land?.sand ? sands[2] : '#f3e6bb');
    sg.addColorStop(1, land?.sand ? sands[0] : C.sandDark);
    g.fillStyle = sg;
    g.fill(bp);
    g.clip(bp);
    g.translate(0.7, 0.9);
    g.strokeStyle = 'rgba(120,88,40,0.38)';
    g.lineWidth = 2.6;
    g.stroke(bp);
    g.translate(-0.7, -0.9);
    noiseFill(g, noise, S, bp);
    g.restore();
  });

  // Water: bank, depth gradient, inner shadow, glints.
  // (the banks first, all of them: where a stream runs into a pond there's none between the two)
  const beds = opts.bed && hole.water?.length ? pondBeds(hole) : null;
  g.save();
  g.lineJoin = 'round';
  hole.waterPaths.forEach((wp, i) => {
    if (beds?.[i]) return;
    const held = hole.walls?.find((q) => q.pond === i);
    if (opts.bed && held) return; // (a walled pond has no muddy edge: the grass runs right up to the boards)
    g.strokeStyle = opts.bed ? 'rgba(52,70,38,0.9)' : held ? (held.kind === 'wood' ? '#7c5b3c' : '#a39c8e') : C.bank;
    g.lineWidth = opts.bed ? 2.4 : held ? 1.5 : 2.6;
    g.stroke(wp);
  });
  g.restore();
  hole.waterPaths.forEach((wp, i) => {
    const wd = hole.water[i];
    if (opts.bed) {
      // 3D view: the pond's bed and wet margin (the water itself is a separate surface)
      const b = beds?.[i];
      g.save();
      g.imageSmoothingEnabled = true;
      if (b) g.drawImage(b.c, b.x0, b.y0, b.w, b.h);
      else {
        g.fillStyle = '#2c3a26';
        g.fill(wp);
      }
      g.restore();
      return;
    }
    g.save();
    g.lineJoin = 'round';
    const big = Math.max(wd.rx, wd.ry);
    const wg = g.createRadialGradient(wd.cx, wd.cy, 0, wd.cx, wd.cy, big);
    wg.addColorStop(0, C.waterDeep);
    wg.addColorStop(1, C.waterTop);
    g.fillStyle = wg;
    g.fill(wp);
    g.clip(wp);
    g.translate(0.9, 1.2);
    g.strokeStyle = 'rgba(5,30,50,0.45)';
    g.lineWidth = 4;
    g.stroke(wp);
    g.translate(-0.9, -1.2);
    g.strokeStyle = 'rgba(255,255,255,0.18)';
    g.lineCap = 'round';
    g.lineWidth = 0.5;
    const wr = mulberry32(wd.seed * 3 + 1);
    for (let k = 0; k < big * 1.2; k++) {
      const x = wd.cx + (wr() * 2 - 1) * wd.rx;
      const y = wd.cy + (wr() * 2 - 1) * wd.ry;
      const l = 1.5 + wr() * 4;
      g.beginPath();
      g.moveTo(x - l / 2, y);
      g.lineTo(x + l / 2, y);
      g.stroke();
    }
    g.restore();
  });

  // Bridges, and the grandstands' ground (trodden and rolled flat)
  if (!opts.bed)
    for (const b of hole.bridges || []) {
      g.save();
      g.translate(b.x, b.y);
      g.rotate(Math.atan2(b.dy, b.dx));
      g.fillStyle = b.kind === 'wood' ? '#8a6844' : '#b5ae9f';
      g.fillRect(-b.len / 2, -1.2, b.len, 2.4);
      g.strokeStyle = 'rgba(40,34,26,0.6)';
      g.lineWidth = 0.35;
      g.strokeRect(-b.len / 2, -1.2, b.len, 2.4);
      g.restore();
    }
  return c;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.trees = makeTreeSprites();
    this.noise = makeNoise(128, 99, 0.09);
    this.resize();
  }

  resize() {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = window.innerWidth;
    this.H = window.innerHeight;
    this.canvas.width = Math.round(this.W * this.dpr);
    this.canvas.height = Math.round(this.H * this.dpr);
    this.vcx = this.W / 2;
    // Narrow screens have more HUD at the top, so centre the course view a little lower.
    this.vcy = this.H * (this.W < 700 ? 0.56 : 0.5);
  }

  /** The course photographed from above (see View3D.bakeMap): drawn in place of the painted map. */
  setPhoto(ground, green) {
    const a = this.ground;
    const b = this.greenHi;
    this.photo = {
      ground: ground && { ...a, img: ground },
      green: green && { ...b, img: green },
      at: performance.now(),
    };
  }

  setHole(hole) {
    this.hole = hole;
    this.photo = null;
    const M = 40;
    const wYd = hole.bounds.w + M * 2;
    const hYd = hole.bounds.h + M * 2;
    const S = Math.min(LITE.on ? 6 : 8, Math.sqrt((LITE.on ? 3.2e6 : 6.5e6) / (wYd * hYd)));
    this.ground = { img: paintGround(hole, S, -M, -M, wYd, hYd, this.noise), x: -M, y: -M, w: wYd, h: hYd, S };
    this._greenHi = null;
  }

  /** The green painted finely, for the map close up (only once it's looked at). */
  get greenHi() {
    const { hole } = this;
    const gb = hole.greenBox;
    const S2 = LITE.on ? 18 : 28;
    return (this._greenHi ||= { img: paintGround(hole, S2, gb.x, gb.y, gb.w, gb.h, this.noise), x: gb.x, y: gb.y, w: gb.w, h: gb.h, S: S2 });
  }

  toWorld(sx, sy, cam) {
    return { x: (sx - this.vcx) / cam.scale + cam.x, y: (sy - this.vcy) / cam.scale + cam.y };
  }

  draw(G, now) {
    const { ctx, dpr, hole } = this;
    const cam = G.cam;
    const s = cam.scale;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = C.forest;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (!hole) return;
    ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (this.vcx - cam.x * s), dpr * (this.vcy - cam.y * s));
    const px = 1 / s; // one CSS pixel in yards

    const ph = this.photo;
    const gnd = this.ground;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    // the painted map until the photo's ready, then the photo (fading in over it)
    const fade = ph?.ground ? Math.min(1, (now - ph.at) / 500) : 0;
    if (fade < 1) ctx.drawImage(gnd.img, gnd.x, gnd.y, gnd.w, gnd.h);
    if (fade > 0) {
      ctx.globalAlpha = fade;
      ctx.drawImage(ph.ground.img, gnd.x, gnd.y, gnd.w, gnd.h);
      ctx.globalAlpha = 1;
    }
    if (s * dpr > gnd.S * 1.25) {
      const gh = fade >= 1 && ph.green ? ph.green : this.greenHi;
      ctx.drawImage(gh.img, gh.x, gh.y, gh.w, gh.h);
    }
    // the picture's edges fade into the dark of the woods beyond, so it isn't a pasted-on rectangle
    this.drawEdges(ctx, gnd);

    // Visible world rectangle (for culling).
    const view = {
      x0: cam.x - this.vcx / s - 12,
      x1: cam.x + (this.W - this.vcx) / s + 12,
      y0: cam.y - this.vcy / s - 12,
      y1: cam.y + (this.H - this.vcy) / s + 12,
    };

    this.drawTeeMarkers(ctx, px);
    this.drawCup(ctx, px);
    if (G.landMark) this.drawLandMark(ctx, G.landMark, now, px);
    if (G.state === 'aim') this.drawAim(ctx, G, now, px);
    this.drawTrail(ctx, G.trail, px);
    if (G.state === 'aim' && !G.club.putter && !this.hole.range) this.drawYardages(ctx, G, px);
    this.drawBall(ctx, G, px, 'shadow');
    if (fade < 1) {
      ctx.globalAlpha = 1 - fade;
      this.drawTrees(ctx, view);
      ctx.globalAlpha = 1;
    }
    this.drawFlag(ctx, G, now, px);
    this.drawBall(ctx, G, px, 'ball');
  }

  drawTeeMarkers(ctx, px) {
    const t = this.hole.tee;
    for (const dx of [-t.w / 2 + 2, t.w / 2 - 2]) {
      const r = Math.max(0.6, 3 * px);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.arc(t.x + dx + r * 0.4, t.y - 2 + r * 0.5, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f4f0e4';
      ctx.beginPath();
      ctx.arc(t.x + dx, t.y - 2, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  cupRadius(px) {
    return clamp(0.36, 4.5 * px, 9 * px);
  }

  drawCup(ctx, px) {
    for (const p of this.hole.flags) this.drawCupAt(ctx, px, p);
  }

  drawCupAt(ctx, px, { x, y }) {
    const r = this.cupRadius(px);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.arc(x, y, r + 1.2 * px, 0, Math.PI * 2);
    ctx.fill();
    const gr = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
    gr.addColorStop(0, '#060d08');
    gr.addColorStop(1, '#1d3221');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  drawFlag(ctx, G, now, px) {
    for (const p of this.hole.flags) this.drawFlagAt(ctx, G, now, px, p);
  }

  drawFlagAt(ctx, G, now, px, { x, y }) {
    const pole = clamp(2.6, 26 * px, 64 * px);
    // shadow
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 2 * px;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + pole * 0.55, y + pole * 0.35);
    ctx.stroke();
    // pole
    ctx.strokeStyle = '#f5f1e6';
    ctx.lineWidth = 2 * px;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - pole);
    ctx.stroke();
    // flag, streaming with the wind
    const dir = G.wind.vx >= 0 ? 1 : -1;
    const strength = clamp(G.wind.mph / 14, 0.25, 1);
    const fl = pole * 0.5;
    const fh = pole * 0.3;
    const t = now / 1000;
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath();
    ctx.moveTo(x, y - pole);
    const segs = 6;
    for (let i = 1; i <= segs; i++) {
      const k = i / segs;
      const wave = Math.sin(t * 7 - k * 4) * fh * 0.12 * k * strength;
      ctx.lineTo(x + dir * fl * k, y - pole + fh * 0.45 * k + wave);
    }
    for (let i = segs; i >= 0; i--) {
      const k = i / segs;
      const wave = Math.sin(t * 7 - k * 4) * fh * 0.12 * k * strength;
      ctx.lineTo(x + dir * fl * k, y - pole + fh * (1 - 0.55 * k) + wave);
    }
    ctx.closePath();
    ctx.fill();
  }

  drawAim(ctx, G, now, px) {
    const b = G.ball;
    const f = fwd(G.aim);
    const L = G.aimDist;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.setLineDash([2 * px, 7 * px]);
    ctx.lineDashOffset = -((now / 40) % 9) * px;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2.5 * px;
    ctx.beginPath();
    ctx.moveTo(b.x + f.x * 8 * px, b.y + f.y * 8 * px);
    ctx.lineTo(b.x + f.x * L, b.y + f.y * L);
    ctx.stroke();
    ctx.setLineDash([]);
    const tx = b.x + f.x * L;
    const ty = b.y + f.y * L;
    if (G.club.putter) {
      // arrow head
      const a = G.aim;
      const s = 7 * px;
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.moveTo(tx + f.x * s, ty + f.y * s);
      ctx.lineTo(tx - f.x * s * 0.3 + Math.cos(a) * s * 0.7, ty - f.y * s * 0.3 + Math.sin(a) * s * 0.7);
      ctx.lineTo(tx - f.x * s * 0.3 - Math.cos(a) * s * 0.7, ty - f.y * s * 0.3 - Math.sin(a) * s * 0.7);
      ctx.closePath();
      ctx.fill();
    } else {
      const pulse = 1 + Math.sin(now / 300) * 0.08;
      const r = Math.max(3, L * 0.035) * pulse;
      ctx.beginPath();
      ctx.ellipse(tx, ty, r, r * 0.9, G.aim, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(40,214,112,0.42)';
      ctx.fill();
      ctx.strokeStyle = '#37e07e';
      ctx.lineWidth = 4.5 * px;
      ctx.stroke();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.8 * px;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath();
      ctx.arc(tx, ty, 2.5 * px, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawEdges(ctx, gnd) {
    const F = 26; // yards of fade
    const edge = (x0, y0, x1, y1, rx, ry, rw, rh) => {
      const gr = ctx.createLinearGradient(x0, y0, x1, y1);
      gr.addColorStop(0, C.forest);
      gr.addColorStop(1, 'rgba(28,53,32,0)');
      ctx.fillStyle = gr;
      ctx.fillRect(rx, ry, rw, rh);
    };
    const { x, y, w, h } = gnd;
    edge(x, 0, x + F, 0, x, y, F, h);
    edge(x + w, 0, x + w - F, 0, x + w - F, y, F, h);
    edge(0, y, 0, y + F, x, y, w, F);
    edge(0, y + h, 0, y + h - F, x, y + h - F, w, F);
  }

  /**
   * Yardages, as on a golf GPS: how far to the target, and from there on to the flag (a dotted line to
   * the pin with the distance part way along). Kept clear of the ball and the target ring.
   */
  drawYardages(ctx, G, px) {
    const b = G.ball;
    const f = fwd(G.aim);
    const L = G.aimDist;
    const tx = b.x + f.x * L;
    const ty = b.y + f.y * L;
    const pin = this.hole.pin;
    const rest = Math.hypot(pin.x - tx, pin.y - ty);
    ctx.save();
    if (rest > 12) {
      const r = Math.max(3, L * 0.035) * 1.1;
      const ux = (pin.x - tx) / rest;
      const uy = (pin.y - ty) / rest;
      ctx.setLineDash([1.5 * px, 5 * px]);
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(169,245,196,0.9)';
      ctx.lineWidth = 2 * px;
      ctx.beginPath();
      ctx.moveTo(tx + ux * r, ty + uy * r);
      ctx.lineTo(pin.x - ux * 3, pin.y - uy * 3);
      ctx.stroke();
      ctx.setLineDash([]);
      const k = Math.min(0.5, 40 / rest);
      this.tag(ctx, tx + (pin.x - tx) * k, ty + (pin.y - ty) * k, `${Math.round(rest)}`, px, true);
    }
    // the carry, beside the target ring on the side away from the pin's line
    const side = (pin.x - b.x) * f.y - (pin.y - b.y) * f.x > 0 ? 1 : -1;
    const off = Math.max(3, L * 0.035) + 16 * px;
    this.tag(ctx, tx + -f.y * off * side, ty + f.x * off * side, `${Math.round(L)}`, px, false);
    ctx.restore();
  }

  /** A small yardage label (pale green for distances to the flag), drawn the same size whatever the zoom. */
  tag(ctx, x, y, text, px, gold) {
    // (in screen pixels: crisp text at any zoom)
    const p = ctx.getTransform().transformPoint(new DOMPoint(x, y));
    const d = this.dpr;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.font = `700 ${14 * d}px 'Barlow Condensed', 'Arial Narrow', sans-serif`;
    const w = ctx.measureText(text).width + 14 * d;
    const h = 20 * d;
    ctx.fillStyle = 'rgba(12,22,14,0.8)';
    ctx.beginPath();
    ctx.roundRect(p.x - w / 2, p.y - h / 2, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = gold ? '#a9f5c4' : '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    putText(ctx, text, p.x, p.y + 1 * d);
    ctx.restore();
  }

  drawTrail(ctx, trail, px) {
    if (!trail || trail.length < 2) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = this.trailColor || 'rgba(255,255,255,0.55)';
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = 2.2 * px;
    ctx.beginPath();
    ctx.moveTo(trail[0].x, trail[0].y);
    for (const p of trail) ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.restore();
  }

  drawLandMark(ctx, m, now, px) {
    const age = (now - m.t) / 1000;
    if (age > 2.5) return;
    const a = 1 - age / 2.5;
    ctx.strokeStyle = `rgba(255,255,255,${0.6 * a})`;
    ctx.lineWidth = 1.5 * px;
    ctx.beginPath();
    ctx.arc(m.x, m.y, (4 + age * 10) * px, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawBall(ctx, G, px, layer) {
    const b = G.ball;
    if (G.ballHidden) return;
    const z = b.z || 0;
    const sink = G.sink ?? 1;
    const base = clamp(0.3, 4.2 * px, 7 * px) * sink;
    const r = base * (1 + z / 28);
    if (layer === 'shadow') {
      ctx.fillStyle = `rgba(0,0,0,${0.32 - Math.min(0.18, z / 120)})`;
      ctx.beginPath();
      ctx.ellipse(b.x + z * 0.35 + base * 0.3, b.y + z * 0.5 + base * 0.4, base * 1.05, base * 0.9, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    const gr = ctx.createRadialGradient(b.x - r * 0.35, b.y - r * 0.4, r * 0.1, b.x, b.y, r);
    gr.addColorStop(0, '#ffffff');
    gr.addColorStop(0.7, '#eef0ea');
    gr.addColorStop(1, '#b9beb4');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
    ctx.fill();
    if (G.state === 'aim') {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1.5 * px;
      ctx.beginPath();
      ctx.arc(b.x, b.y, r + (5 + Math.sin(performance.now() / 260) * 1.5) * px, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  drawTrees(ctx, view) {
    for (const t of this.hole.trees) {
      if (t.x < view.x0 || t.x > view.x1 || t.y < view.y0 || t.y > view.y1) continue;
      const sp = this.trees[t.v];
      const k = t.r / sp.R; // yards per sprite pixel
      ctx.drawImage(sp.canvas, t.x - sp.cx * k, t.y - sp.cy * k, sp.size * k, sp.size * k);
    }
  }
}
