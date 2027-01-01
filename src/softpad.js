// The way to swing, lit softly over the ground: a band of light along the line for the shot you've called, down through the gate,
// through the ball and out past it. Past the end of a full swing it's all red.
// Worked out dot by dot from the same numbers a swing is judged by, once for each size of pad and set of skills, and kept as
// pictures: so all there is to do each frame is lay them down.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const soft = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

export const TINT = { 1: [236, 240, 214], '-1': [236, 240, 214] }; // a draw's, and a fade's: just light, no colour of their own
const PALE = TINT;
const HOT = [255, 34, 40];
const GOLD = [255, 206, 52];
/** Past the line: orange to begin with, red, then deeper and deeper. k: 0 at the line … 1 at the foot of the pad. */
export const tooFar = (k) => (k < 0.45 ? mix([255, 146, 30], [232, 40, 28], k / 0.45) : mix([232, 40, 28], [112, 4, 16], (k - 0.45) / 0.55));
const PLAIN = [240, 243, 246];

/** The lanes d px below the ball: the middle one is `mid` either side of the line, and a side one goes on from there to `far`. */
export function laneAt(g, d) {
  const mid = Math.min(g.br * 1.12, g.half * 0.36);
  const far = Math.min(g.half * 0.86, mid + g.br * 1.95);
  const k = soft(g.br * 0.9, g.br * 3.2, d); // (they draw in to the ball)
  return { mid: mid * (0.9 + 0.1 * k), far: mid + (far - mid) * (0.6 + 0.4 * k) };
}
/**
 * How it's washed with colour across, all one sweep from a draw's blue through plain white to a fade's pink: a touch stronger down
 * the middle, and again out at the edges, where it's boldest. t: 0 the middle … 1 where a side one starts … 2 its far edge.
 * Gives [how strong the plain one is, how strong the coloured one, how deep its colour].
 */
const wash = (t) => [(0.26 + 0.3 * Math.exp(-((t / 0.5) ** 2))) * soft(1.6, 0.4, t), soft(0.3, 1.15, t) * (0.36 + 0.26 * soft(1.2, 1.9, t)), soft(0.35, 1.55, t)];

const kept = new Map();
let made = 0;

/** Which way you're going through the ball for a shot called that big (+ a draw … 1, − a fade), degrees right of straight on. */
export const leanFor = (call) => (call ? Math.sign(call) * (9 + 16 * Math.min(1, Math.abs(call))) : 0);
/** …and the other way about: the shot a lean's worth, past `z` degrees (less than that is straight). */
export const callFor = (lean, z) => (Math.abs(lean) <= z ? 0 : Math.sign(lean) * clamp(0.1 + (0.9 * (Math.abs(lean) - z)) / Math.max(8, 25 - z), 0, 1));
/** How far out to one side there's room to come down. */
export const sideRoom = (g) => g.half * 0.56;
/**
 * The line to swing along: down one side for a draw, the other for a fade, and through the ball in one gentle curve that never
 * turns sharply (off to the side by t·d − t²d²/4W: steepest past the ball, upright once it's as far out as it goes). x(y) is where
 * it is; t is how steep it is at the ball.
 */
export function callLine(g, call) {
  const lean = leanFor(call);
  const t = Math.tan((Math.abs(lean) * Math.PI) / 180);
  const W = sideRoom(g);
  const sd = -Math.sign(lean);
  const off = (d) => (t ? (t * d >= 2 * W ? W : t * d - (t * d) ** 2 / (4 * W)) : 0);
  return { lean, t, W, x: (y) => (y > g.ballY ? g.arcX(y) : g.ballX) + sd * off(y - g.ballY) };
}
/** How steep a line like that it'd take to be o px out, d px below the ball (d < 0: past it, o the other way): degrees. */
export function leanOf(g, o, d) {
  const W = sideRoom(g);
  const a = Math.abs(o);
  const q = d > 0 ? 2 * W * (1 - Math.sqrt(Math.max(0, 1 - a / W))) + Math.max(0, a - W) * 2 : 2 * W * (Math.sqrt(1 + a / W) - 1);
  return ((Math.sign(o) * Math.atan(q / Math.max(1, Math.abs(d)))) * 180) / Math.PI;
}
/**
 * o: { call: the shot that's been called (+ a draw, − a fade: only the way to swing for that one's lit), room: how wide that light is, fan: is it a full swing?, reach: how far past the ball it goes, end: how far down the lanes go, red (px below the ball: too
 * far back past there), strain, zone }. Without a fan (putting) there's only the middle. Gives { base }, the picture.
 */
export function softMap(g, w, h, o) {
  const key = [w, h, g.ballX, g.ballY, g.br, g.arcX(h) - g.ballX, JSON.stringify(o)].join();
  const had = kept.get(key);
  if (had) return had;
  if (kept.size > 8) kept.delete(kept.keys().next().value);
  const S = Math.min(0.4, 90 / w); // (it's all soft: it doesn't need many dots)
  const W = Math.ceil(w * S);
  const H = Math.ceil(h * S);
  const make = () => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const x = c.getContext('2d');
    return { c, x, d: x.createImageData(W, H) };
  };
  const base = make();
  const put = (m, i, c, a) => {
    const d = m.d.data;
    d[i] = c[0];
    d[i + 1] = c[1];
    d[i + 2] = c[2];
    d[i + 3] = 255 * clamp(a, 0, 1);
  };
  const plain = o.zone ? mix(PLAIN, GOLD, 0.7) : o.strain > 0.45 ? mix(PLAIN, HOT, 0.7) : o.strain > 0.02 ? mix(PLAIN, GOLD, 0.6) : PLAIN;
  const top = g.br * 1.02;
  const path = o.fan && callLine(g, o.call || 0);
  const wide = o.room || g.br;
  for (let j = 0; j < H; j++) {
    const y = (j + 0.5) / S;
    const d = y - g.ballY;
    const line = g.arcX(y);
    const { mid, far } = laneAt(g, d);
    // past the line it's all red, right across, and redder the further back
    const hot = o.red ? soft(o.red - 1, o.red + 5, d) : 0;
    const deep = o.red ? clamp((d - o.red) / (o.end - o.red), 0, 1) : 0;
    for (let i = 0; i < W; i++) {
      const x = (i + 0.5) / S;
      const at = (j * W + i) * 4;
      const off = x - line;
      const a = Math.abs(off);
      const r = Math.hypot(x - g.ballX, d);
      const near = soft(top, top + g.br * 0.8, r);
      if (!near) continue;
      if (d > 0) {
        const t = a < mid ? a / mid : 1 + (a - mid) / (far - mid);
        const edge = soft(2.3, 1.8, t);
        if (hot) {
          put(base, at, tooFar(deep), hot * (0.5 + 0.4 * deep) * edge);
          continue;
        }
        const end = o.red ? 1 : soft(o.end + 4, o.end - g.br * 0.9, d);
        const [p] = wash(t);
        if (path) put(base, at, plain, 0.56 * Math.exp(-(((x - path.x(y)) / wide) ** 2)) * near * end);
        else put(base, at, plain, p * near * end * soft(1.1, 0.6, t));
        continue;
      }
      if (!o.fan) {
        put(base, at, plain, 0.42 * Math.exp(-((a / (mid * 0.5)) ** 2)) * near * soft(o.reach, o.reach * 0.6, r));
        continue;
      }
      put(base, at, plain, 0.6 * Math.exp(-(((x - path.x(y)) / wide) ** 2)) * near * soft(o.reach, o.reach * 0.7, r));
    }
  }
  base.x.putImageData(base.d, 0, 0);
  const out = { id: ++made, base: base.c };
  kept.set(key, out);
  return out;
}

/**
 * The same, as numbers for the grass to be lit by (see turf.js): how strong the middle lane is at each dot, a draw's, a fade's, and
 * the red. Gives { w, h, data } (four bytes to a dot).
 */
export function lanes(g, w, h, o) {
  const m = softMap(g, w, h, o);
  if (m.lanes) return m.lanes;
  const get = (c) => c?.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  const [b, d, f] = [get(m.base), get(m[1]), get(m[-1])];
  const n = b.length / 4;
  const data = new Uint8Array(n * 4);
  const W = m.base.width;
  const from = o.red ? g.ballY + o.red : 1e9;
  for (let i = 0; i < n; i++) {
    const y = ((Math.floor(i / W) + 0.5) * h) / m.base.height;
    const red = y > from - 1 && b[i * 4 + 2] < 90;
    data[i * 4] = red ? 0 : b[i * 4 + 3];
    data[i * 4 + 1] = d ? d[i * 4 + 3] : 0;
    data[i * 4 + 2] = f ? f[i * 4 + 3] : 0;
    data[i * 4 + 3] = red ? b[i * 4 + 3] : 0;
  }
  return (m.lanes = { id: m.id, w: W, h: m.base.height, data });
}

/** Lay one down, at some strength (past 1: brighter still). */
export function lay(ctx, pic, w, h, how) {
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  for (let k = how; k > 0.01; k -= 1) {
    ctx.globalAlpha = Math.min(1, k);
    ctx.drawImage(pic, 0, 0, w, h);
  }
  ctx.restore();
}
/** A pool of light. */
export function pool(ctx, x, y, r, [R, G, B], a) {
  if (a < 0.01) return;
  const l = ctx.createRadialGradient(x, y, 0, x, y, r);
  l.addColorStop(0, `rgba(${R + (255 - R) * 0.6},${G + (255 - G) * 0.6},${B + (255 - B) * 0.6},${a})`);
  l.addColorStop(0.35, `rgba(${R},${G},${B},${a * 0.7})`);
  l.addColorStop(1, `rgba(${R},${G},${B},0)`);
  ctx.fillStyle = l;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
