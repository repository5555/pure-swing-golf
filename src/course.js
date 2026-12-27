// Course data and geometry. All distances are in yards.
// World axes: x to the right, y down the screen. Every hole plays "up" the screen.
import {
  mulberry32,
  smoothClosedPath,
  nearBox,
  blobPoints,
  fairwayPoints,
  bunkerPoints,
  distToPolyline,
  polylineLength,
  dist,
  smoothLine,
} from './util.js';

export const HOLES = [
  {
    name: 'The Opener',
    par: 4,
    seed: 11,
    bounds: { w: 220, h: 430 },
    tee: { x: 95, y: 400, w: 14, h: 9 },
    teeHeight: 1.5, // yards the tee sits above the ground round it (3D view only)
    pin: { x: 149, y: 46 },
    clear: 30,
    centerline: [[95, 400], [96, 330], [100, 260], [112, 190], [130, 125], [142, 72], [149, 46]],
    fairways: [
      {
        line: [[96, 368], [98, 300], [104, 235], [118, 170], [133, 115], [140, 84]],
        widths: [12, 17, 19, 18, 16, 12],
      },
    ],
    green: { cx: 146, cy: 50, rx: 16, ry: 13, rot: 0.3, seed: 11 },
    slope: { x: -0.22, y: 0.3 },
    bunkers: [
      { cx: 127, cy: 207, rx: 7, ry: 4.5, rot: -0.5, seed: 3 },
      { cx: 126, cy: 54, rx: 6, ry: 4, rot: 1.2, seed: 4 },
      { cx: 164, cy: 67, rx: 7, ry: 3.8, rot: -0.6, seed: 5 },
      { cx: 158, cy: 31, rx: 5.5, ry: 3.4, rot: 0.4, seed: 6 },
    ],
    water: [{ cx: 57, cy: 218, rx: 16, ry: 30, rot: 0.15, seed: 7 }],
  },
  {
    name: 'Over the Pond',
    par: 3,
    seed: 23,
    bounds: { w: 200, h: 230 },
    tee: { x: 100, y: 205, w: 16, h: 9 },
    teeHeight: 5,
    pin: { x: 94, y: 41 },
    clear: 42,
    centerline: [[100, 205], [94, 41]],
    fairways: [{ line: [[100, 80], [100, 66]], widths: [9, 13] }],
    green: { cx: 100, cy: 45, rx: 17, ry: 13, rot: -0.15, seed: 5 },
    slope: { x: 0.34, y: 0.12 },
    bunkers: [
      { cx: 79, cy: 38, rx: 6, ry: 4, rot: 0.8, seed: 8 },
      { cx: 121, cy: 59, rx: 7, ry: 4, rot: -0.4, seed: 9 },
      { cx: 111, cy: 25, rx: 7, ry: 3.5, rot: 0.1, seed: 10 },
    ],
    water: [{ cx: 101, cy: 113, rx: 60, ry: 21, rot: 0.04, seed: 21 }],
  },
  {
    name: 'The Long Way Home',
    par: 5,
    seed: 37,
    bounds: { w: 260, h: 565 },
    tee: { x: 185, y: 537, w: 14, h: 9 },
    teeHeight: 3,
    pin: { x: 84, y: 43 },
    clear: 31,
    centerline: [
      [185, 537], [184, 460], [176, 385], [155, 310], [122, 245], [95, 180], [82, 115], [80, 62], [84, 43],
    ],
    fairways: [
      {
        line: [[184, 502], [180, 430], [168, 352], [143, 286], [113, 226], [92, 166], [83, 112], [81, 79]],
        widths: [12, 18, 20, 19, 17, 18, 16, 11],
      },
    ],
    green: { cx: 80, cy: 47, rx: 15, ry: 14, rot: 0.5, seed: 9 },
    slope: { x: 0.2, y: -0.28 },
    bunkers: [
      { cx: 158, cy: 397, rx: 7, ry: 4, rot: 0.3, seed: 12 },
      { cx: 184, cy: 322, rx: 6, ry: 4, rot: -0.6, seed: 13 },
      { cx: 62, cy: 50, rx: 4.5, ry: 6.5, rot: 0.2, seed: 14 },
      { cx: 97, cy: 64, rx: 7, ry: 3.5, rot: -0.3, seed: 15 },
      { cx: 92, cy: 28, rx: 6, ry: 3, rot: 0.1, seed: 16 },
    ],
    water: [
      // a river crossing the hole, in from the woods on one side and away into them on the other
      {
        river: [[-130, 300], [-88, 268], [-50, 262], [-14, 252], [20, 246], [50, 232], [80, 226], [108, 215], [134, 206], [162, 206], [192, 196], [222, 184], [252, 182], [282, 175], [314, 170], [350, 150], [392, 140]],
        width: [9, 10, 10, 11, 13, 11, 12, 14, 12, 10, 13, 15, 12, 11, 10, 10, 9],
        seed: 31,
      },
      { cx: 152, cy: 138, rx: 17, ry: 22, rot: 0.2, seed: 32 },
    ],
  },
];

/** Practice ground: one wide mown field with target greens every 50 yards. */
export const RANGE = {
  name: 'Driving Range',
  range: true,
  par: 0,
  seed: 51,
  bounds: { w: 260, h: 352 },
  tee: { x: 130, y: 330, w: 50, h: 10 },
  pin: { x: 127, y: 180 }, // the 150-yard flag
  clear: 120,
  centerline: [[130, 330], [130, 8]],
  fairways: [{ line: [[130, 300], [130, 200], [130, 70]], widths: [62, 78, 86] }],
  green: { cx: 127, cy: 180, rx: 11, ry: 9, rot: 0.2, seed: 3 },
  targets: [
    { cx: 121, cy: 280, rx: 6.5, ry: 5.5, rot: 0.3, seed: 41, yds: 50 },
    { cx: 140, cy: 230, rx: 8.5, ry: 7, rot: -0.2, seed: 42, yds: 100 },
    { cx: 115, cy: 130, rx: 12, ry: 10, rot: 0.1, seed: 43, yds: 200 },
    { cx: 142, cy: 80, rx: 14, ry: 11, rot: -0.3, seed: 44, yds: 250 },
  ],
  yardLines: [50, 100, 150, 200, 250, 300],
  slope: { x: 0, y: 0 },
  relief: { broad: 0.2, roll: 0.9, rise: 0.018 }, // an open field rising gently away from the tee, with soft rolls
  greenLift: 0.55, // target greens built up a little, so they stand out from the field
  bunkers: [
    { cx: 106, cy: 236, rx: 6, ry: 3.6, rot: 0.4, seed: 45 },
    { cx: 144, cy: 186, rx: 6.5, ry: 3.8, rot: -0.3, seed: 46 },
    { cx: 133, cy: 136, rx: 7, ry: 4, rot: 0.6, seed: 47 },
    { cx: 131, cy: 286, rx: 3.8, ry: 2.4, rot: -0.5, seed: 48 },
    { cx: 152, cy: 236, rx: 4.5, ry: 2.8, rot: 0.5, seed: 49 },
    { cx: 100, cy: 124, rx: 5, ry: 3, rot: -0.4, seed: 50 },
    { cx: 125, cy: 88, rx: 6, ry: 3.4, rot: 0.3, seed: 52 },
    { cx: 159, cy: 72, rx: 5, ry: 3, rot: -0.6, seed: 53 },
  ],
  water: [],
};

const hitCtx = document.createElement('canvas').getContext('2d');
const cache = new Map();

export const buildHole = (index) => build(HOLES[index], index);
export const buildRange = () => build(RANGE, 'range');

function build(def, index) {
  if (cache.has(index)) return cache.get(index);
  const hole = { ...def, index };
  hole.greenPts = blobPoints({ ...def.green, wobble: 0.08, n: 10 });
  hole.greenPath = smoothClosedPath(hole.greenPts);
  // Fairways with natural, wandering edges; the main one runs on up into the front of the green as an
  // approach (the green is drawn over it), the way real holes are mown.
  hole.fairwayPaths = def.fairways.map((f, i) => {
    const line = f.line.map((p) => [...p]);
    const widths = [...f.widths];
    if (i === 0 && !def.range) {
      const g = def.green;
      const [lx, ly] = line[line.length - 1];
      const d = Math.hypot(g.cx - lx, g.cy - ly) || 1;
      const R = (g.rx + g.ry) / 2;
      const ux = (g.cx - lx) / d;
      const uy = (g.cy - ly) / d;
      const w0 = widths[widths.length - 1];
      const wg = Math.min(g.rx, g.ry) * 0.8;
      if (d > R * 0.6 + 6) {
        const half = (d - R * 0.6) / 2;
        line.push([lx + ux * half, ly + uy * half]);
        widths.push((w0 + wg) / 2);
      }
      line.push([g.cx - ux * R * 0.6, g.cy - uy * R * 0.6]);
      widths.push(wg);
    }
    return smoothClosedPath(fairwayPoints(line, widths, def.seed * 13 + i, { wander: def.range ? 0.08 : 0.24 }));
  });
  // Extra target greens (range): each with its own flag.
  hole.targets = (def.targets || []).map((t) => ({ ...t, pin: { x: t.cx, y: t.cy }, path: smoothClosedPath(blobPoints({ ...t, wobble: 0.08, n: 10 })) }));
  hole.flags = [hole.pin, ...hole.targets.map((t) => t.pin)];
  // Ponds are blobs; a river is a winding band along its line (its ends out in the woods). A river
  // also carries its smooth centre line and half width, and a middle point and reach like a pond's.
  hole.water = def.water.map((w) => {
    if (!w.river) return w;
    const line = smoothLine(w.river, 4);
    const hw = Math.max(...w.width) / 2;
    const xs = line.map((p) => p[0]);
    const ys = line.map((p) => p[1]);
    // the middle: the point on the line nearest the middle of the hole
    const mid = line.reduce((b, p) => (dist(p[0], p[1], def.bounds.w / 2, def.bounds.h / 2) < dist(b[0], b[1], def.bounds.w / 2, def.bounds.h / 2) ? p : b));
    return { ...w, line, hw, cx: mid[0], cy: mid[1], rx: (Math.max(...xs) - Math.min(...xs)) / 2, ry: (Math.max(...ys) - Math.min(...ys)) / 2 + hw, rot: 0 };
  });
  hole.waterPaths = hole.water.map((w) => (w.river ? smoothClosedPath(fairwayPoints(w.river, w.width.map((x) => x / 2), w.seed, { wander: 0.18, step: 3 })) : smoothClosedPath(blobPoints(w))));
  // the strip of rough along a river's banks (the fairway stops short of it)
  hole.riverBanks = hole.water.filter((w) => w.river).map((w) => smoothClosedPath(fairwayPoints(w.river, w.width.map((x) => x / 2 + 4.5), w.seed, { wander: 0.12, step: 3 })));
  // Bunkers: bigger and lobed, but never cut into a green or a pond (shrunk until they clear them).
  hitCtx.lineWidth = 6;
  const clearOf = (pts) =>
    pts.every(([x, y]) => !hitCtx.isPointInPath(hole.greenPath, x, y) && !hitCtx.isPointInStroke(hole.greenPath, x, y) && !hole.waterPaths.some((w) => hitCtx.isPointInPath(w, x, y) || hitCtx.isPointInStroke(w, x, y)));
  hole.bunkerPaths = def.bunkers.map((b) => {
    let k = 1.4;
    while (k > 0.8 && !clearOf(bunkerPoints(b, k))) k -= 0.05;
    return smoothClosedPath(bunkerPoints(b, k));
  });
  const t = def.tee;
  hole.teePath = new Path2D();
  hole.teePath.roundRect(t.x - t.w / 2, t.y - t.h / 2, t.w, t.h, 2.5);
  hole.teePath.bb = [t.x - t.w / 2, t.y - t.h / 2, t.x + t.w / 2, t.y + t.h / 2];
  hole.length = Math.round(polylineLength(def.centerline));
  const g = def.green;
  const r = Math.max(g.rx, g.ry) + 8;
  hole.greenBox = { x: g.cx - r, y: g.cy - r, w: r * 2, h: r * 2 };
  hole.trees = generateTrees(hole);
  cache.set(index, hole);
  return hole;
}

// (the most a 3.4 yd stroke reaches past its path: half its width times the canvas's miter limit of 10)
const FRINGE_PAD = 17;
export function surfaceAt(hole, x, y) {
  const { w, h } = hole.bounds;
  if (x < 0 || y < 0 || x > w || y > h) return 'ob';
  // (each shape's box is checked first: the same answers, but the physics asks this every step of a roll)
  const inP = (p) => nearBox(p, x, y) && hitCtx.isPointInPath(p, x, y);
  for (const p of hole.waterPaths) if (inP(p)) return 'water';
  for (const p of hole.bunkerPaths) if (inP(p)) return 'bunker';
  if (inP(hole.greenPath)) return 'green';
  hitCtx.lineWidth = 3.4;
  if (nearBox(hole.greenPath, x, y, FRINGE_PAD) && hitCtx.isPointInStroke(hole.greenPath, x, y)) return 'fringe';
  for (const t of hole.targets) {
    if (inP(t.path)) return 'green';
    if (nearBox(t.path, x, y, FRINGE_PAD) && hitCtx.isPointInStroke(t.path, x, y)) return 'fringe';
  }
  if (inP(hole.teePath)) return 'tee';
  for (const p of hole.riverBanks || []) if (inP(p)) return 'rough';
  for (const p of hole.fairwayPaths) if (inP(p)) return 'fairway';
  return 'rough';
}

/**
 * The lie: the surface plus how deep the grass is. Rough next to the fairway or green is a light
 * first cut; further out it's rough, with patches of deep stuff that get thicker the wilder you go.
 */
export function lieAt(hole, x, y) {
  const s = surfaceAt(hole, x, y);
  if (s !== 'rough') return s;
  const within = (w) => {
    hitCtx.lineWidth = w * 2;
    if (hitCtx.isPointInStroke(hole.greenPath, x, y) || hitCtx.isPointInStroke(hole.teePath, x, y)) return true;
    return hole.fairwayPaths.some((p) => hitCtx.isPointInStroke(p, x, y));
  };
  if (within(2.5)) return 'firstcut';
  const n = valueNoise(x / 10, y / 10, hole.seed);
  return n > (within(14) ? 0.72 : 0.4) ? 'deep' : 'rough';
}

/** Smooth 0–1 noise, the same every time for a given hole. */
export function valueNoise(x, y, seed) {
  const h = (i, j) => {
    let t = Math.imul(i * 374761393 + j * 668265263 + seed * 2246822519, 3266489917);
    t ^= t >>> 15;
    return ((Math.imul(t, 2654435761) >>> 0) % 10000) / 10000;
  };
  const i = Math.floor(x);
  const j = Math.floor(y);
  const fx = x - i;
  const fy = y - j;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = h(i, j) + (h(i + 1, j) - h(i, j)) * sx;
  const b = h(i, j + 1) + (h(i + 1, j + 1) - h(i, j + 1)) * sx;
  return a + (b - a) * sy;
}

/** The base surface for a lie (the ball rolls the same through any rough). */
export const lieSurface = (lie) => (lie === 'firstcut' || lie === 'deep' ? 'rough' : lie);

export const LIE_NAMES = {
  tee: 'Tee',
  fairway: 'Fairway',
  firstcut: 'First Cut',
  rough: 'Rough',
  deep: 'Deep Rough',
  bunker: 'Bunker',
  green: 'Green',
  fringe: 'Fringe',
  water: 'Water',
  ob: 'Out of Bounds',
};

function generateTrees(hole) {
  const rnd = mulberry32(hole.seed * 131 + 7);
  const { w, h } = hole.bounds;
  const trees = [];
  const g = hole.green;
  const greenR = Math.max(g.rx, g.ry);
  const hazards = [...hole.waterPaths, ...hole.bunkerPaths];

  const fits = (x, y, r, inside) => {
    if (inside) {
      if (distToPolyline(x, y, hole.centerline) < hole.clear + r) return false;
      if (dist(x, y, hole.tee.x, hole.tee.y) < 24 + r) return false;
      if (dist(x, y, g.cx, g.cy) < greenR + 15 + r) return false;
      if (hole.range) return false; // keep the practice field open
      for (const p of hazards) {
        for (const [ox, oy] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
          if (hitCtx.isPointInPath(p, x + ox, y + oy)) return false;
        }
      }
    }
    for (const t of trees) if (dist(x, y, t.x, t.y) < (r + t.r) * 0.78) return false;
    return true;
  };

  const add = (x, y, r) => {
    trees.push({ x, y, r, h: r * 2.3 + 4 + rnd() * 5, v: Math.floor(rnd() * 8), rot: rnd() * Math.PI * 2 });
  };

  // Dense woods along (and just beyond) the out-of-bounds line.
  const margin = 34;
  for (let i = 0; i < ((w + h) * 2 * margin) / 28; i++) {
    const x = -margin + rnd() * (w + margin * 2);
    const y = -margin + rnd() * (h + margin * 2);
    const inside = x > 6 && y > 6 && x < w - 6 && y < h - 6;
    if (inside) continue;
    const r = 4.5 + rnd() * 4.5;
    if (hole.water.some((wd) => wd.line && distToPolyline(x, y, wd.line) < wd.hw + r * 0.8 + 2)) continue;
    if (fits(x, y, r, false)) add(x, y, r);
  }
  // Scattered stands of trees through the rough: thicker further from the playing line.
  const attempts = (w * h) / 45;
  for (let i = 0; i < attempts; i++) {
    const x = 4 + rnd() * (w - 8);
    const y = 4 + rnd() * (h - 8);
    const d = distToPolyline(x, y, hole.centerline);
    const density = Math.min(1, Math.max(0.08, (d - hole.clear) / 45));
    if (rnd() > density * 0.55) continue;
    const r = 3.8 + rnd() * 4.2;
    if (fits(x, y, r, true)) add(x, y, r);
  }
  trees.sort((a, b) => a.y - b.y);
  return trees;
}
