// The ways to swing, washed softly over the ground in one sweep of colour: a draw's blue on one side, through plain white, to a
// fade's pink on the other. Under the ball is where to come down; past it, across from there, where to swing out through. The
// colour deepens the further out you go: more bend, and harder to pull off. Past the end of a full swing it's all red.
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
const PLAIN = [240, 243, 246];

/** The lanes d px below the ball: the middle one is `mid` either side of the line, and a side one goes on from there to `far`. */
export function laneAt(g, d) {
  const mid = Math.min(g.br * 1.12, g.half * 0.36);
  const far = Math.min(g.half * 0.86, mid + g.br * 1.95);
  const k = soft(g.br * 0.9, g.br * 3.2, d); // (they draw in to the ball)
  return { mid: mid * (0.9 + 0.1 * k), far: mid + (far - mid) * (0.6 + 0.4 * k) };
}
/** Where a point on the way down is: 0 in the middle lane, then up to 1 at the far edge of a side one (+ a draw's, on his side; − a fade's). */
export function laneOf(g, x, y) {
  const { mid, far } = laneAt(g, y - g.ballY);
  const off = g.arcX(y) - x;
  return Math.sign(off) * clamp((Math.abs(off) - mid) / (far - mid), 0, 1.4);
}

/**
 * How it's washed with colour across, all one sweep from a draw's blue through plain white to a fade's pink: a touch stronger down
 * the middle, and again out at the edges, where it's boldest. t: 0 the middle … 1 where a side one starts … 2 its far edge.
 * Gives [how strong the plain one is, how strong the coloured one, how deep its colour].
 */
const wash = (t) => [(0.26 + 0.3 * Math.exp(-((t / 0.5) ** 2))) * soft(1.6, 0.4, t), soft(0.3, 1.15, t) * (0.36 + 0.26 * soft(1.2, 1.9, t)), soft(0.35, 1.55, t)];

const kept = new Map();
let made = 0;
/**
 * o: { fan: [from, to] degrees, reach: how far past the ball it goes, end: how far down the lanes go, red (px below the ball: too
 * far back past there), strain, zone }. Without a fan (putting) there's only the middle. Gives { base, 1, -1 }: the middle, a draw's
 * side, a fade's.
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
  const side = o.fan ? { 1: make(), '-1': make() } : {};
  const put = (m, i, c, a) => {
    const d = m.d.data;
    d[i] = c[0];
    d[i + 1] = c[1];
    d[i + 2] = c[2];
    d[i + 3] = 255 * clamp(a, 0, 1);
  };
  const plain = o.zone ? mix(PLAIN, GOLD, 0.7) : o.strain > 0.45 ? mix(PLAIN, HOT, 0.7) : o.strain > 0.02 ? mix(PLAIN, GOLD, 0.6) : PLAIN;
  const top = g.br * 1.02;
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
          put(base, at, HOT, hot * (0.4 + 0.34 * deep) * edge);
          continue;
        }
        const end = o.red ? 1 : soft(o.end + 4, o.end - g.br * 0.9, d);
        const [p, c, k] = wash(t);
        put(base, at, plain, p * near * end * (o.fan ? 1 : soft(1.1, 0.6, t)));
        if (o.fan) {
          const sd = off < 0 ? 1 : -1;
          put(side[sd], at, mix(PALE[sd], TINT[sd], k), c * edge * near * end * soft(g.br * 0.1, g.br * 1.5, d));
        }
        continue;
      }
      if (!o.fan) {
        put(base, at, plain, 0.42 * Math.exp(-((a / (mid * 0.5)) ** 2)) * near * soft(o.reach, o.reach * 0.6, r));
        continue;
      }
      // past the ball it's by which way it's going
      const ang = (Math.atan2(x - g.ballX, -d) * 180) / Math.PI;
      const [z0, z1] = o.fan;
      const b = Math.abs(ang);
      const t = b < z0 ? b / z0 : 1 + (b - z0) / (z1 - z0);
      const [p, c, k] = wash(t);
      const out = soft(o.reach, o.reach * 0.7, r);
      put(base, at, plain, p * 1.1 * near * out);
      put(side[ang > 0 ? 1 : -1], at, mix(PALE[ang > 0 ? 1 : -1], TINT[ang > 0 ? 1 : -1], k), c * 1.35 * soft(2.3, 1.85, t) * near * out);
    }
  }
  for (const m of [base, side[1], side[-1]]) m?.x.putImageData(m.d, 0, 0);
  const out = { id: ++made, base: base.c, 1: side[1]?.c, '-1': side[-1]?.c };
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
    const red = y > from - 1 && b[i * 4] > 200 && b[i * 4 + 1] < 90;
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
