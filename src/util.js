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
  path.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    path.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) / 6,
      p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6,
      p2[1] - (p3[1] - p1[1]) / 6,
      p2[0],
      p2[1]
    );
  }
  path.closePath();
  return path;
}

/** Wobbly ellipse outline (bunkers, ponds, greens). */
export function blobPoints({ cx, cy, rx, ry, rot = 0, seed = 1, wobble = 0.14, n = 11 }) {
  const rnd = mulberry32(seed * 977 + 13);
  const pts = [];
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + (rnd() * 2 - 1) * wobble;
    const x = Math.cos(a) * rx * k;
    const y = Math.sin(a) * ry * k;
    pts.push([cx + x * c - y * s, cy + x * s + y * c]);
  }
  return pts;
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

export function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy || 1;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1);
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

export function distToPolyline(px, py, line) {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    best = Math.min(best, distToSegment(px, py, line[i][0], line[i][1], line[i + 1][0], line[i + 1][1]));
  }
  return best;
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
