export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const rad = (d) => (d * Math.PI) / 180;
export const deg = (r) => (r * 180) / Math.PI;
export const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);

/** Small, fast seeded random generator so every course looks the same each time. */
export function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function gauss(rand = Math.random) {
  let u = 0;
  let v = 0;
  while (!u) u = rand();
  while (!v) v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Closed Catmull-Rom spline through points → smooth Path2D. */
export function smoothClosedPath(pts) {
  const path = new Path2D();
  const n = pts.length;
  // its bounding box (each curve stays inside its control points), so a point well away from it can be
  // ruled out without asking the canvas, which is slow: path.bb = [minX, minY, maxX, maxY]
  const bb = [Infinity, Infinity, -Infinity, -Infinity];
  const grow = (x, y) => {
    if (x < bb[0]) bb[0] = x;
    if (y < bb[1]) bb[1] = y;
    if (x > bb[2]) bb[2] = x;
    if (y > bb[3]) bb[3] = y;
  };
  path.moveTo(pts[0][0], pts[0][1]);
  grow(pts[0][0], pts[0][1]);
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    path.bezierCurveTo(c1x, c1y, c2x, c2y, p2[0], p2[1]);
    grow(c1x, c1y);
    grow(c2x, c2y);
    grow(p2[0], p2[1]);
  }
  path.closePath();
  path.bb = bb;
  return path;
}

/** The same curve as points, about `step` apart (the first isn't repeated at the end). */
export function closedPoints(pts, step = 0.6) {
  const n = pts.length;
  const out = [];
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [-1, 0, 1, 2].map((k) => pts[(i + k + n) % n]);
    const k = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let j = 0; j < k; j++) out.push([cr(p0[0], p1[0], p2[0], p3[0], j / k), cr(p0[1], p1[1], p2[1], p3[1], j / k)]);
  }
  return out;
}

/** Could (x, y) be inside the path, or within pad of it? (false only when it surely isn't) */
export function nearBox(path, x, y, pad = 0) {
  const b = path.bb;
  return !b || (x >= b[0] - pad && x <= b[2] + pad && y >= b[1] - pad && y <= b[3] + pad);
}

/** Wobbly ellipse outline (bunkers, ponds, greens). bays: how far the shore comes in, in a place or two (a pond's no perfect oval; it never goes further out). */
export function blobPoints({ cx, cy, rx, ry, rot = 0, seed = 1, wobble = 0.14, bays = 0, n = bays ? 16 : 11 }) {
  const rnd = mulberry32(seed * 977 + 13);
  const pts = [];
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  bays *= Math.min(1, Math.max(0.25, (1.7 * Math.min(rx, ry)) / Math.max(rx, ry))); // (a long thin one only a little)
  const from = bays ? mulberry32(seed * 311 + 7) : null;
  const inlets = bays ? [[from() * 6.283, bays, 0.5 + from() * 0.3]] : [];
  if (bays) inlets.push([inlets[0][0] + 1.9 + from() * 2.2, bays * (0.45 + 0.4 * from()), 0.5 + from() * 0.35]);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    let k = 1 + (rnd() * 2 - 1) * wobble * (bays ? 0.55 : 1);
    for (const [at, deep, wide] of inlets) k *= 1 - deep * Math.exp(-((Math.atan2(Math.sin(a - at), Math.cos(a - at)) / wide) ** 2));
    const x = Math.cos(a) * rx * k;
    const y = Math.sin(a) * ry * k;
    pts.push([cx + x * c - y * s, cy + x * s + y * c]);
  }
  return pts;
}

/** A smooth curve through a line's points (Catmull-Rom), as points about `step` apart. */
export function smoothLine(line, step = 2) {
  const n = line.length;
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  const out = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = line[Math.max(0, i - 1)];
    const p1 = line[i];
    const p2 = line[i + 1];
    const p3 = line[Math.min(n - 1, i + 2)];
    const k = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let j = 0; j < k; j++) out.push([cr(p0[0], p1[0], p2[0], p3[0], j / k), cr(p0[1], p1[1], p2[1], p3[1], j / k)]);
  }
  out.push([...line[n - 1]]);
  return out;
}

/** Fairway-style ribbon around a centre line with per-point half widths. */
export function ribbonPoints(line, widths) {
  const n = line.length;
  const left = [];
  const right = [];
  const tan = (i) => {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(n - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  };
  for (let i = 0; i < n; i++) {
    const [tx, ty] = tan(i);
    const nx = -ty;
    const ny = tx;
    const w = widths[i];
    left.push([line[i][0] + nx * w, line[i][1] + ny * w]);
    right.push([line[i][0] - nx * w, line[i][1] - ny * w]);
  }
  const [t0x, t0y] = tan(0);
  const [t1x, t1y] = tan(n - 1);
  const startCap = [line[0][0] - t0x * widths[0] * 0.8, line[0][1] - t0y * widths[0] * 0.8];
  const endCap = [line[n - 1][0] + t1x * widths[n - 1] * 0.8, line[n - 1][1] + t1y * widths[n - 1] * 0.8];
  return [startCap, ...left, endCap, ...right.reverse()];
}

/** Smooth 1D noise in −1…1: random values at whole numbers, eased between. */
function noise1(x, seed) {
  const h = (i) => {
    let t = Math.imul((i | 0) ^ Math.imul(seed | 0, 0x9e3779b1), 0x85ebca6b);
    t ^= t >>> 13;
    t = Math.imul(t, 0xc2b2ae35);
    t ^= t >>> 16;
    return ((t >>> 0) / 4294967296) * 2 - 1;
  };
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return h(i) + (h(i + 1) - h(i)) * u;
}

/**
 * A natural fairway outline: a smooth curve through the centre line with the half widths eased between
 * its points, each edge wandering in and out on its own (long sweeps plus smaller scallops, as mowers
 * follow the land), and rounded ends.
 */
export function fairwayPoints(line, widths, seed = 1, { wander = 0.24, step = 4 } = {}) {
  const n = line.length;
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  const mid = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = line[Math.max(0, i - 1)];
    const p1 = line[i];
    const p2 = line[i + 1];
    const p3 = line[Math.min(n - 1, i + 2)];
    const k = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let j = 0; j < k; j++) {
      const t = j / k;
      const e = t * t * (3 - 2 * t);
      mid.push([cr(p0[0], p1[0], p2[0], p3[0], t), cr(p0[1], p1[1], p2[1], p3[1], t), widths[i] + (widths[i + 1] - widths[i]) * e]);
    }
  }
  mid.push([...line[n - 1], widths[n - 1]]);
  const left = [];
  const right = [];
  let sLen = 0;
  for (let i = 0; i < mid.length; i++) {
    if (i) sLen += Math.hypot(mid[i][0] - mid[i - 1][0], mid[i][1] - mid[i - 1][1]);
    const a = mid[Math.max(0, i - 1)];
    const b = mid[Math.min(mid.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / l;
    const ny = (b[0] - a[0]) / l;
    const w = mid[i][2];
    const edge = (side) => 1 + wander * (0.7 * noise1(sLen / 55 + side * 31.7, seed) + 0.3 * noise1(sLen / 19 + side * 17.3, seed + 7));
    const wl = w * edge(1);
    const wr = w * edge(2);
    left.push([mid[i][0] + nx * wl, mid[i][1] + ny * wl, nx, ny, wl]);
    right.push([mid[i][0] - nx * wr, mid[i][1] - ny * wr, nx, ny, wr]);
  }
  // rounded ends: half ellipses from one edge round to the other
  const cap = (i, dir) => {
    const L = left[i];
    const R = right[i];
    const c = [(L[0] + R[0]) / 2, (L[1] + R[1]) / 2];
    const ax = [(L[0] - R[0]) / 2, (L[1] - R[1]) / 2]; // centre to the left edge
    const tx = -L[3] * dir; // along the line, outward
    const ty = L[2] * dir;
    const reach = Math.hypot(ax[0], ax[1]) * 0.85;
    const pts = [];
    for (let k = 1; k < 6; k++) {
      const a = (k / 6) * Math.PI;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      pts.push([c[0] + ax[0] * ca + tx * reach * sa, c[1] + ax[1] * ca + ty * reach * sa]);
    }
    return pts;
  };
  const last = mid.length - 1;
  // forward along the left edge, round the far end, back along the right edge, round the near end
  const far = cap(last, -1);
  const near = cap(0, 1).reverse();
  return [...left.map((p) => [p[0], p[1]]), ...far, ...right.map((p) => [p[0], p[1]]).reverse(), ...near];
}

/** A bunker outline: an oval with a few broad lobes and bays, like a real bunker's flashed edge. */
export function bunkerPoints({ cx, cy, rx, ry, rot = 0, seed = 1 }, scale = 1) {
  const rnd = mulberry32(seed * 613 + 29);
  const f1 = rnd() * 6.28;
  const f2 = rnd() * 6.28;
  const f3 = rnd() * 6.28;
  const a2 = 0.1 + rnd() * 0.1;
  const a3 = 0.07 + rnd() * 0.08;
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const pts = [];
  const n = 22;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = scale * (1 + a2 * Math.sin(2 * a + f1) + a3 * Math.sin(3 * a + f2) + 0.05 * Math.sin(5 * a + f3));
    const x = Math.cos(a) * rx * k;
    const y = Math.sin(a) * ry * k;
    pts.push([cx + x * c - y * s, cy + x * s + y * c]);
  }
  return pts;
}

export function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy || 1;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1);
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

export function distToPolyline(px, py, line) {
  // (asked hundreds of thousands of times as a hole's laid out: so no square roots till the end)
  let best = Infinity;
  let [ax, ay] = line[0];
  for (let i = 1; i < line.length; i++) {
    const q = line[i];
    const bx = q[0];
    const by = q[1];
    const dx = bx - ax;
    const dy = by - ay;
    const ox = px - ax;
    const oy = py - ay;
    let t = (ox * dx + oy * dy) / (dx * dx + dy * dy || 1);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = ox - dx * t;
    const ey = oy - dy * t;
    const d = ex * ex + ey * ey;
    if (d < best) best = d;
    ax = bx;
    ay = by;
  }
  return Math.sqrt(best);
}

export function polylineLength(line) {
  let l = 0;
  for (let i = 0; i < line.length - 1; i++) l += dist(line[i][0], line[i][1], line[i + 1][0], line[i + 1][1]);
  return l;
}

/** Unit vector for a heading (0 = straight up the screen, positive = clockwise/right). */
export const fwd = (h) => ({ x: Math.sin(h), y: -Math.cos(h) });
export const right = (h) => ({ x: Math.cos(h), y: Math.sin(h) });
export const headingTo = (ax, ay, bx, by) => Math.atan2(bx - ax, -(by - ay));
