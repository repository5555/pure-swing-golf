// A real-looking golf ball for the 2D canvases (swing pad, spin ball, tutorial)
// and a dimple bump map for the 3D ball.

import { printMark } from './logos.js';

/** Points spread evenly over a sphere (golden spiral). */
function spherePoints(n) {
  const pts = [];
  const ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    const a = i * ga;
    pts.push([Math.cos(a) * r, y, Math.sin(a) * r]);
  }
  return pts;
}
const DIMPLES = spherePoints(360);

const cache = new Map();
const BIG = 384;
let big = null;
/**
 * Which ball it is: null for a plain white one, or { id, color, ink, mark, word, no, lines: 'side' | 'bands' | 'rail' | '', half: its other side's colour }
 * (see career/shop.js): what's printed on it, as it looks from the front.
 */
let LOOK = null;
const made = new Map();
export const ballId = () => LOOK?.id || '';
export const ballColor = () => LOOK?.color || '#ffffff';
export function playBall(look) {
  if ((look?.id || '') === ballId()) return false;
  LOOK = look || null;
  big = made.get(ballId()) || null;
  cache.clear();
  return true;
}
/** What's on the cover, seen square on. */
function cover(n, L) {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = L.color || '#ffffff';
  x.fillRect(0, 0, n, n);
  x.translate(n / 2, n / 2);
  x.rotate(-0.2);
  if (L.half) {
    x.fillStyle = L.half;
    x.fillRect(-n, n * 0.13, n * 2, n);
  }
  x.fillStyle = L.ink;
  x.strokeStyle = L.ink;
  const s = n * 0.15;
  if (L.lines === 'bands') for (const y of [-0.2, 0.16]) x.fillRect(-n, n * y, n * 2, n * 0.035);
  if (L.lines === 'rail') for (const [y, w] of [[0.212, 0.008], [0.233, 0.02], [0.266, 0.008]]) x.fillRect(-n * 0.22, n * y, n * 0.44, n * w);
  if (L.lines === 'side') {
    x.fillRect(-n * 0.2, n * 0.212, n * 0.4, n * 0.01);
    for (const q of [-1, 1]) {
      x.beginPath();
      x.moveTo(q * n * 0.25, n * 0.217);
      x.lineTo(q * n * 0.19, n * 0.193);
      x.lineTo(q * n * 0.19, n * 0.241);
      x.fill();
    }
  }
  if (L.mark) printMark(x, L.mark, -s / 2, -s * 1.02, s, L.ink, L.color || '#fff');
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  if (L.word) {
    x.font = `700 ${n * 0.058}px "Barlow Condensed", "Arial Narrow", sans-serif`;
    x.fillText(L.word, 0, n * (L.mark ? 0.045 : -0.02), n * 0.5);
  }
  if (L.no) {
    x.fillStyle = L.noInk || '#b3222c';
    x.font = `700 ${n * 0.052}px "Barlow Condensed", "Arial Narrow", sans-serif`;
    x.fillText(L.no, 0, n * 0.108);
  }
  return x.getImageData(0, 0, n, n).data;
}
/**
 * The ball, front-on, worked out dot by dot like a photo of one: every dimple a little hollow in the surface, lit by the sun from the
 * upper left, blue sky from above and light off the grass from below, with a gloss coat. Done once, at one size; the rest are scaled
 * from it, so it costs nothing to have on screen.
 */
function photoBall() {
  if (big) return big;
  const print = LOOK ? cover(BIG, LOOK) : null;
  const n = BIG;
  const R = n / 2 - 1.5;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const ctx = c.getContext('2d');
  // how far each dimple tips the surface, and how deep it is there
  const tx = new Float32Array(n * n);
  const ty = new Float32Array(n * n);
  const deep = new Float32Array(n * n);
  const rd = 0.098; // (how big a dimple is, on a ball 1 across the middle)
  const [ca, sa, cb, sb] = [Math.cos(0.42), Math.sin(0.42), Math.cos(0.5), Math.sin(0.5)];
  for (const [x0, y0, z0] of DIMPLES) {
    // (turned, so the pattern doesn't sit square)
    const xa = x0 * ca + z0 * sa;
    const z = -x0 * sa + z0 * ca;
    const x = xa * cb - y0 * sb;
    const y = xa * sb + y0 * cb;
    if (z < -0.05) continue;
    const [px, py] = [n / 2 + x * R, n / 2 - y * R];
    const box = rd * R + 2;
    for (let j = Math.max(0, Math.floor(py - box)); j <= Math.min(n - 1, py + box); j++)
      for (let i = Math.max(0, Math.floor(px - box)); i <= Math.min(n - 1, px + box); i++) {
        const nx = (i + 0.5 - n / 2) / R;
        const ny = -(j + 0.5 - n / 2) / R;
        const q = nx * nx + ny * ny;
        if (q >= 1) continue;
        const nz = Math.sqrt(1 - q);
        const [dx, dy, dz] = [nx - x, ny - y, nz - z];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) / rd;
        if (d >= 1) continue;
        // a shallow bowl with a rounded lip: steepest two thirds of the way out
        const tip = 0.8 * d * (1 - d ** 5);
        const k = j * n + i;
        if (d > 0.001) {
          tx[k] -= (dx / (d * rd)) * tip;
          ty[k] -= (dy / (d * rd)) * tip;
        }
        deep[k] = 1 - d * d;
      }
  }
  const unit = (v) => v.map((a) => a / Math.hypot(...v));
  const sun = unit([-0.52, 0.7, 0.5]);
  const half = unit([sun[0], sun[1], sun[2] + 1]);
  const img = ctx.createImageData(n, n);
  const tone = (v) => 255 * Math.pow(clamp01((v * (1 + v * 0.1)) / (1 + v * 0.13)), 1 / 2.2);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const X = (i + 0.5 - n / 2) / R;
      const Y = -(j + 0.5 - n / 2) / R;
      const q = Math.hypot(X, Y);
      const edge = clamp01((1 - q) * R + 0.5);
      if (!edge) continue;
      const Z = Math.sqrt(Math.max(0, 1 - q * q));
      const k = j * n + i;
      let nx = X + tx[k];
      let ny = Y + ty[k];
      let nz = Z;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l;
      ny /= l;
      nz /= l;
      const lit = nx * sun[0] + ny * sun[1] + nz * sun[2];
      const key = clamp01((lit + 0.12) / 1.12); // (it's a little see-through: the light creeps round)
      const up = 0.5 + 0.5 * ny;
      const shade = (1 - 0.26 * deep[k]) * (0.5 + 0.5 * Z) * (1 - 0.35 * clamp01(-Y) ** 2); // (less light gets into a hollow, and round the side by the grass)
      const down = clamp01(-ny) * (0.35 + 0.65 * (1 - Z)) * (1 - 0.6 * clamp01(-Y - 0.6));
      const s = clamp01(nx * half[0] + ny * half[1] + nz * half[2]);
      // (a hard little sun in every dimple near it, and the softer sheen of the lacquer; the horizon shows as a paler band round the top)
      const gloss = 0.85 * s ** 150 + 0.13 * s ** 18 + 0.05 * clamp01(1 - Math.abs(ny - 0.72) / 0.16) * (1 - Z);
      const rim = 0.16 * (1 - Z) ** 4 * up;
      const o = k * 4;
      // (the colour of it, and the print: bent round the side as it goes)
      let [cr, cg, cb] = [1, 1, 1];
      if (print) {
        const w = q > 0.001 ? Math.asin(Math.min(1, q)) / (q * 1.45) : 1 / 1.45;
        const u = Math.max(0, Math.min(n - 1, Math.round(n / 2 + X * w * (n / 2)))) + n * Math.max(0, Math.min(n - 1, Math.round(n / 2 - Y * w * (n / 2))));
        [cr, cg, cb] = [0, 1, 2].map((c) => (print[u * 4 + c] / 255) ** 2.2);
      }
      img.data[o] = tone(cr * 0.88 * (1.0 * key + shade * (0.15 * up + 0.035) + 0.085 * down) + gloss + rim * 0.85);
      img.data[o + 1] = tone(cg * 0.88 * (0.965 * key + shade * (0.18 * up + 0.04) + 0.15 * down) + gloss + rim * 0.95);
      img.data[o + 2] = tone(cb * 0.86 * (0.9 * key + shade * (0.24 * up + 0.04) + 0.045 * down) + gloss + rim);
      img.data[o + 3] = 255 * edge;
    }
  ctx.putImageData(img, 0, 0);
  made.set(ballId(), c);
  return (big = c);
}
/** …of another ball than the one in play. */
export function photoOf(look) {
  const was = LOOK;
  playBall(look);
  const c = photoBall();
  playBall(was);
  return c;
}
/** That picture itself. */
export const ballPhoto = () => photoBall();
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);


/** …at the size it's wanted (halved a step at a time, so the dimples stay clean). */
function ballSprite(px) {
  px = Math.max(8, Math.round(px));
  if (cache.has(px)) return cache.get(px);
  let from = photoBall();
  let at = from.width;
  for (;;) {
    const to = at / 2 > px ? Math.round(at / 2) : px;
    const c = document.createElement('canvas');
    c.width = c.height = to;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(from, 0, 0, to, to);
    from = c;
    at = to;
    if (to === px) break;
  }
  if (cache.size > 60) cache.clear(); // (it's tried in every size, with the skills' sliders)
  cache.set(px, from);
  return from;
}

/** Draw a dimpled golf ball centred at (x, y) with radius r (CSS px). */
export function drawGolfBall(ctx, x, y, r, { shadow = true } = {}) {
  const dpr = ctx.getTransform().a || 1;
  if (shadow) {
    // a soft shadow, away from the sun, darkest right up against the ball
    const [sx, sy] = [x + r * 0.22, y + r * 0.3];
    const g = ctx.createRadialGradient(sx, sy, r * 0.55, sx, sy, r * 1.28);
    g.addColorStop(0, 'rgba(0,0,0,0.66)');
    g.addColorStop(0.5, 'rgba(0,0,0,0.38)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, r * 1.28, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.drawImage(ballSprite(2 * r * dpr), x - r, y - r, 2 * r, 2 * r);
}

/** A data URL of the ball, for CSS backgrounds. */
export function golfBallURL(px) {
  return ballSprite(px).toDataURL();
}

/** Equirectangular dimple height map for the 3D ball (white = surface, dark = hollow). */
export function dimpleBumpCanvas(w = 1024, h = 512) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  const ang = 0.1; // dimple angular radius (rad)
  for (const [x, y, z] of DIMPLES) {
    const lat = Math.asin(y);
    const lon = Math.atan2(z, x);
    const u = ((lon / (2 * Math.PI)) + 1) % 1;
    const v = 0.5 - lat / Math.PI;
    const ry = (ang / Math.PI) * h;
    const rx = Math.min(w / 2, (ang / (2 * Math.PI)) * w / Math.max(0.08, Math.cos(lat)));
    for (const du of [-1, 0, 1]) {
      const px = (u + du) * w;
      if (px + rx < 0 || px - rx > w) continue;
      ctx.save();
      ctx.translate(px, v * h);
      ctx.scale(rx / ry, 1);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, ry);
      g.addColorStop(0, '#5a5a5a');
      g.addColorStop(0.6, '#8a8a8a');
      g.addColorStop(0.92, '#f2f2f2');
      g.addColorStop(1, '#ffffff');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, ry, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  return c;
}

/**
 * The ball in its lie, for the spin ball: `back` is drawn behind the ball, `front` over it.
 * Both canvases share one frame where the ball is centred at (cx, cy) with radius r (CSS px).
 */
export function drawLie(back, front, lie, { cx, cy, r }) {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const prep = (c) => {
    const w = c.clientWidth;
    const h = c.clientHeight;
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  };
  const B = prep(back);
  const F = prep(front);
  const bottom = cy + r; // where the ball sits on a mown surface
  let seed = { tee: 1, fairway: 2, firstcut: 3, rough: 4, deep: 5, bunker: 6, green: 7, fringe: 8 }[lie] || 9;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const greens = ['#4f8a34', '#5c9a3c', '#3f7629', '#6aa846', '#467f2f'];
  const darkGreens = ['#2f5a1f', '#376626', '#28501b'];

  // A soft ground strip with a contact shadow under the ball.
  const ground = (ctx, top, col1, col2) => {
    const g = ctx.createLinearGradient(0, top, 0, F.h);
    g.addColorStop(0, col1);
    g.addColorStop(1, col2);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, top + 10, r * 1.25, 12, 0, Math.PI, 0);
    ctx.lineTo(cx + r * 1.25, F.h);
    ctx.lineTo(cx - r * 1.25, F.h);
    ctx.closePath();
    ctx.fill();
  };
  // One tapered, slightly curved blade of grass.
  const blade = (ctx, x, base, height, lean, width, color) => {
    const tipX = x + lean;
    const tipY = base - height;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - width / 2, base);
    ctx.quadraticCurveTo(x - width / 2 + lean * 0.2, base - height * 0.6, tipX, tipY);
    ctx.quadraticCurveTo(x + width / 2 + lean * 0.35, base - height * 0.55, x + width / 2, base);
    ctx.closePath();
    ctx.fill();
  };
  const field = (ctx, n, base, hMin, hMax, spread, palette, width = 2.2) => {
    for (let i = 0; i < n; i++) {
      const x = cx + (rnd() * 2 - 1) * spread;
      const h = hMin + rnd() * (hMax - hMin);
      const edge = Math.abs(x - cx) / spread; // shorter towards the ends so it trails off
      blade(ctx, x, base + rnd() * 3, h * (1 - 0.45 * edge * edge), (rnd() - 0.5) * h * 0.55, width * (0.8 + rnd() * 0.5), palette[Math.floor(rnd() * palette.length)]);
    }
  };
  const shadow = (ctx, y, a = 0.35) => {
    ctx.fillStyle = `rgba(0,0,0,${a})`;
    ctx.beginPath();
    ctx.ellipse(cx + 3, y, r * 0.7, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
  };

  switch (lie) {
    case 'tee': {
      ground(B.ctx, F.h - 4, '#5c9a3c', '#3f7629');
      shadow(B.ctx, F.h - 2, 0.25);
      // the peg under the ball
      const ctx = F.ctx;
      const g = ctx.createLinearGradient(cx - 5, 0, cx + 5, 0);
      g.addColorStop(0, '#d8b27a');
      g.addColorStop(0.5, '#f6dfb4');
      g.addColorStop(1, '#b98d55');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx - 7, bottom - 2);
      ctx.lineTo(cx + 7, bottom - 2);
      ctx.lineTo(cx + 2.2, bottom + 3);
      ctx.lineTo(cx + 2, F.h);
      ctx.lineTo(cx - 2, F.h);
      ctx.lineTo(cx - 2.2, bottom + 3);
      ctx.closePath();
      ctx.fill();
      field(F.ctx, 18, F.h + 1, 2, 4, r * 1.2, greens, 1.6);
      break;
    }
    case 'fairway':
    case 'green':
    case 'fringe': {
      const g1 = lie === 'fairway' ? '#5fa041' : lie === 'green' ? '#6cb24c' : '#5a9a3e';
      ground(B.ctx, bottom - 6, g1, '#3f7629');
      shadow(B.ctx, bottom - 1);
      // mown stripes just at the base of the ball
      const ctx = F.ctx;
      ctx.fillStyle = g1;
      ctx.beginPath();
      ctx.ellipse(cx, bottom + 2, r * 1.25, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(cx - r * 1.25, bottom + 2, r * 2.5, F.h);
      if (lie !== 'green') field(ctx, lie === 'fringe' ? 34 : 26, bottom + 3, 2, lie === 'fringe' ? 6 : 4, r * 1.2, greens, 1.6);
      break;
    }
    case 'waste': {
      ground(B.ctx, bottom - 6, '#c0966c', '#9a6f4c');
      shadow(B.ctx, bottom - 1);
      const ctx = F.ctx;
      ctx.fillStyle = '#c0966c';
      ctx.beginPath();
      ctx.ellipse(cx, bottom + 3, r * 1.25, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(cx - r * 1.25, bottom + 3, r * 2.5, F.h);
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = ['#8d6a4e', '#a98463', '#d8c3a4'][i % 3];
        ctx.beginPath();
        ctx.ellipse(cx + (rnd() * 2 - 1) * r * 1.15, bottom + 4 + rnd() * 8, 1 + rnd() * 2.4, 0.8 + rnd() * 1.4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'firstcut':
    case 'rough':
    case 'deep': {
      // how far the grass comes up the ball, as a share of its height
      const cover = lie === 'firstcut' ? 0.16 : lie === 'rough' ? 0.36 : 0.62;
      const base = bottom + 6;
      const hMax = cover * 2 * r + 6;
      ground(B.ctx, bottom - 8, '#3f7629', '#28501b');
      field(B.ctx, lie === 'deep' ? 46 : 28, base - 6, hMax * 0.7, hMax * 1.35, r * 1.3, darkGreens, 2.4);
      field(F.ctx, lie === 'firstcut' ? 30 : lie === 'rough' ? 46 : 70, base, hMax * 0.45, hMax, r * 1.25, greens, lie === 'deep' ? 2.8 : 2.3);
      // a couple of strands lying across the ball
      if (lie !== 'firstcut')
        for (let i = 0; i < (lie === 'deep' ? 6 : 3); i++) {
          const x = cx - r * 0.7 + rnd() * r * 1.4;
          blade(F.ctx, x, base, hMax * (1.05 + rnd() * 0.3), (rnd() < 0.5 ? -1 : 1) * hMax * 0.5, 2.6, greens[i % greens.length]);
        }
      break;
    }
    case 'bunker': {
      const top = bottom - r * 0.42;
      const sand = (ctx, y, a = 1) => {
        const g = ctx.createLinearGradient(0, y - 8, 0, F.h);
        g.addColorStop(0, `rgba(240,222,176,${a})`);
        g.addColorStop(1, `rgba(196,166,112,${a})`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(cx - r * 1.3, y + 4);
        ctx.quadraticCurveTo(cx - r * 0.6, y - 4, cx, y);
        ctx.quadraticCurveTo(cx + r * 0.7, y + 3, cx + r * 1.3, y - 2);
        ctx.lineTo(cx + r * 1.3, F.h);
        ctx.lineTo(cx - r * 1.3, F.h);
        ctx.closePath();
        ctx.fill();
      };
      sand(B.ctx, top - 10);
      sand(F.ctx, top);
      // grains
      for (let i = 0; i < 90; i++) {
        const x = cx + (rnd() * 2 - 1) * r * 1.25;
        const y = top + 2 + rnd() * (F.h - top);
        F.ctx.fillStyle = rnd() < 0.5 ? 'rgba(150,120,70,0.5)' : 'rgba(255,248,225,0.7)';
        F.ctx.fillRect(x, y, 1.2, 1.2);
      }
      break;
    }
  }
}
