// The property: one stretch of Pacific Northwest coast that every hole is laid out on.
//
// Property coordinates are yards: x runs east, y runs south (north is up on the map). Heights are yards
// above the sea. The ocean lies to the west and south; a river comes down out of the mountains in the
// north-east, winds through a valley and reaches the sea in a sheltered cove; two creeks run down from
// the hills to join it, and a third cuts a ravine to the south shore. The clubhouse stands on the rise
// above the cove. The front nine loops out south of the river (inland, then back along the cliffs); the
// back nine goes over the cove to the land north of the river: up the cliffs, round through the big timber,
// down along the river and home across it.
//
// Every hole has its own frame: its "local" coordinates are the game's usual ones (tee at the bottom,
// playing up the screen), turned and moved onto the property. Everything shared — coast, cliffs,
// rivers, the lie of the land, the mountains — is worked out here in property coordinates, so it is
// the same from every hole, every camera and the course map.

const clamp01 = (t) => Math.max(0, Math.min(1, t));
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function hash(i, j, seed) {
  let t = Math.imul(i * 374761393 + j * 668265263 + seed * 2246822519, 3266489917);
  t ^= t >>> 15;
  return ((Math.imul(t, 2654435761) >>> 0) % 10000) / 10000;
}
function vnoise(x, y, seed) {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const fx = x - i;
  const fy = y - j;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash(i, j, seed) + (hash(i + 1, j, seed) - hash(i, j, seed)) * sx;
  const b = hash(i, j + 1, seed) + (hash(i + 1, j + 1, seed) - hash(i, j + 1, seed)) * sx;
  return a + (b - a) * sy;
}
function fbm(x, y, seed, oct = 3) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < oct; o++) {
    sum += vnoise(x, y, seed + o * 17) * amp;
    norm += amp;
    amp *= 0.5;
    x *= 2.03;
    y *= 2.03;
  }
  return sum / norm;
}

// ── The coastline, north to south and round to the east (the land is on its left as you walk it) ──
export const COAST = [
  [520, -1500], [490, -1200], [450, -950], [395, -720], [430, -520], [378, -330],
  // the bay the 12th plays round
  [384, -230], [418, -178], [476, -150], [514, -104], [512, -46], [470, -8], [418, 14], [396, 50], [418, 124],
  [405, 300], [440, 470], [470, 560],
  // the cove where the river meets the sea, under the clubhouse
  [520, 600], [585, 618], [632, 650], [646, 690], [618, 724], [560, 744], [500, 760],
  // the long run of bluffs south, past the 7th
  [450, 820], [405, 930], [365, 1050], [338, 1170], [318, 1290], [290, 1410], [262, 1520],
  // the inlet the 6th plays across
  [262, 1590], [300, 1604], [352, 1616], [404, 1630], [442, 1648], [452, 1668], [430, 1688], [376, 1702], [318, 1714],
  [270, 1742],
  // round the point and east along the south shore: the 5th runs along these cliffs
  [278, 1800], [322, 1846], [392, 1872], [480, 1876], [580, 1886], [680, 1898], [770, 1906],
  // a little cove where the ravine reaches the sea, and the headland the 4th green sits out towards
  [812, 1922], [846, 1948], [872, 1944], [902, 1912], [944, 1896], [992, 1912], [1050, 1950],
  [1180, 1978], [1400, 2014], [1700, 2052], [2200, 2104], [3000, 2160], [4200, 2240],
];
const OCEAN = [...COAST, [4200, 7000], [-6000, 7000], [-6000, -5000], [520, -5000]];

// sea stacks and reefs: rocks standing out of the water off the cliffs
export const STACKS = [
  [300, 1300, 9, 9], [258, 1460, 6, 6], [232, 1560, 7, 10], [330, 1665, 4, 4], [240, 1790, 8, 12],
  [430, 1905, 5, 6], [610, 1915, 6, 8], [760, 1930, 4, 5], [880, 1975, 7, 11], [990, 1945, 5, 6],
  [352, 1030, 5, 7], [395, 880, 4, 5], [340, -60, 9, 14], [360, 340, 6, 8],
];

// ── Fresh water. Each line runs downstream. w: width (yd) at the start and the end. ──
// mouth: where it ends (the sea, or the river it joins)
export const WATERS = [
  {
    id: 'river',
    kind: 'river',
    w: [12, 24],
    line: [
      [2700, -520], [2380, -330], [2120, -120], [1880, 100], [1680, 290], [1470, 440], [1290, 540], [1140, 590],
      [1010, 608], [900, 622], [800, 640], [722, 652], [668, 668], [636, 688],
    ],
  },
  // runs down from the hills in the south-east, through the pond on the 3rd, across the 1st in front of its
  // green, and into the river
  {
    id: 'mill',
    kind: 'creek',
    w: [5, 9],
    joins: 'river',
    line: [
      [1760, 1470], [1640, 1400], [1520, 1338], [1400, 1290], [1300, 1258], [1222, 1240], [1160, 1238],
      [1100, 1205], [1060, 1140], [1032, 1060], [1018, 960], [1012, 860], [1006, 760], [1002, 690], [1000, 612],
    ],
  },
  // rises in a boggy hollow east of the 9th, crosses it on its way home and runs north-west down to the cove
  {
    id: 'home',
    kind: 'creek',
    w: [4, 8],
    joins: 'sea',
    line: [
      [940, 1130], [900, 1080], [850, 1052], [800, 1042], [750, 1036], [700, 1010], [660, 960], [630, 900],
      [610, 840], [592, 790], [565, 732],
    ],
  },
  // out of the hills in the north-east, across the 15th in front of its green and the 17th, to the river
  {
    id: 'fern',
    kind: 'creek',
    w: [5, 9],
    joins: 'river',
    line: [
      [1620, -520], [1500, -380], [1390, -250], [1300, -130], [1240, -20], [1218, 70], [1206, 170], [1186, 270],
      [1150, 360], [1132, 440], [1136, 520], [1130, 590],
    ],
  },
  // a ravine down to the little cove on the south shore, crossing the 4th short of its green
  {
    id: 'ravine',
    kind: 'creek',
    w: [4, 8],
    joins: 'sea',
    line: [[1520, 1700], [1400, 1665], [1280, 1648], [1160, 1652], [1060, 1676], [980, 1730], [920, 1800], [872, 1866], [846, 1930]],
  },
];

// [x1, y1, x2, y2, radius, height]: a ridge from one point to the other (a knoll or hollow if they're the same)
const LANDFORMS = [
  [690, 790, 760, 780, 110, 9], // the clubhouse terrace and the 1st tee
  [1250, 1182, 1250, 1182, 75, 10], // the 3rd tee knoll
  [1160, 930, 1175, 1010, 110, -9], // Spruce Hollow
  [1225, 1125, 1225, 1125, 60, 6], // ...climbing out of it to the 2nd green
  [370, 1525, 370, 1525, 52, 12], // the Lookout: the 7th tee high on the bluff (north of the 6th green, which stays low)
  [460, 1745, 460, 1745, 45, -3], // the 6th tee: kept down, not much above its green across the inlet
  [760, 1180, 880, 1400, 85, 14], // the ridge the 8th climbs to (the 9th tees off it)
  [1122, 1334, 1122, 1334, 60, 7], // the 4th tee, high above the ravine
  [930, 1850, 930, 1850, 40, 5], // the 5th tee, up where you can see along the cliffs
  [600, 1450, 900, 1560, 140, -8], // the low ground in the middle of the course
  [610, 310, 610, 310, 70, 7], // the 11th tee, up above its green on the cliff
  [440, 100, 440, 100, 45, 4], // the 12th tee, out on the point
  [700, -350, 760, -345, 90, -7], // a dip in the 13th fairway
  [1010, -400, 1010, -400, 70, 9], // the 14th tee, looking down over its pond
  [1122, 30, 1122, 30, 40, 12], // the 15th tee, above the creek
  [1168, 45, 1300, 86, 50, -9], // …and its green, down below it
  [1344, 78, 1344, 78, 45, 6], // the 16th tee
  [638, 374, 638, 368, 90, 9], // the 10th green, up where it can be seen
  [500, -262, 500, -262, 75, 5], // the 12th's
  [956, -486, 956, -486, 80, 5], // the 13th's
  [704, 742, 710, 742, 75, 9], // the 18th green, level under the clubhouse
  [1000, 230, 1000, 230, 75, 10], // the 18th tee: the whole way home in view
];

export const CLUBHOUSE = { x: 690, y: 800, heading: 120 }; // faces the 1st tee and the 9th green
export const MOUTH = [636, 688];

// ── Grids over the property: distance to the coast (signed: + on land) and to the nearest fresh water
//    (with that water's level and width there), worked out once. ──
const G0 = { x: -900, y: -1700, cell: 4, nx: 1150, ny: 1150 }; // 4600 × 4600 yd
let grid = null;

function pointInPoly(poly, x, y) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** A Catmull-Rom smoothing of a polyline, about `step` yd between points. */
function smoothLine(line, step = 4) {
  const out = [];
  for (let i = 0; i < line.length - 1; i++) {
    const p0 = line[Math.max(0, i - 1)];
    const p1 = line[i];
    const p2 = line[i + 1];
    const p3 = line[Math.min(line.length - 1, i + 2)];
    const n = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push([...line[line.length - 1]]);
  return out;
}

/** The lie of the land before any water cuts into it (yd above the sea), d: yd inland from the coast. */
function upland(x, y, d) {
  const mouth = Math.hypot(x - MOUTH[0], y - MOUTH[1]);
  // bluffs 9–26 yd high along the shore, coming down to a beach in the cove
  let top = 9 + 17 * fbm(x / 170, y / 170, 5, 3);
  top *= 0.18 + 0.82 * smooth(40, 125, mouth);
  const inland = Math.min(Math.max(d, 0), 1100);
  let h = top + inland * 0.026;
  // broad rises and valleys, then the foothills climbing to the mountains in the north-east
  h += (fbm(x / 320, y / 320, 21, 3) - 0.5) * 30 + (fbm(x / 110, y / 110, 33, 2) - 0.5) * 7;
  h += smooth(1250, 2900, x - 0.55 * y) * 95;
  // the landforms the holes are built round: knolls for the high tees, the ridge the 8th climbs to, the
  // hollow on the 2nd, the terrace the clubhouse stands on
  for (const [ax, ay, bx, by, r, hgt] of LANDFORMS) {
    const dx = bx - ax;
    const dy = by - ay;
    const t = dx || dy ? clamp01(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)) : 0;
    const q = Math.hypot(x - ax - dx * t, y - ay - dy * t) / r;
    if (q < 1) h += hgt * (1 - q * q) * (1 - q * q);
  }
  return h;
}

function buildGrid() {
  const { x: X0, y: Y0, cell, nx, ny } = G0;
  const N = nx * ny;
  // the sea, painted cell by cell (a cell is sea if its middle is)
  const sea = new Uint8Array(N);
  // (row by row: where the coast's edges cross each row, the cells between crossings flip)
  for (let j = 0; j < ny; j++) {
    const y = Y0 + (j + 0.5) * cell;
    const xs = [];
    for (let i = 0, k = OCEAN.length - 1; i < OCEAN.length; k = i++) {
      const [xi, yi] = OCEAN[i];
      const [xk, yk] = OCEAN[k];
      if (yi > y !== yk > y) xs.push(((xk - xi) * (y - yi)) / (yk - yi) + xi);
    }
    xs.sort((a, b) => a - b);
    for (let q = 0; q + 1 < xs.length; q += 2) {
      const a = Math.max(0, Math.ceil((xs[q] - X0) / cell - 0.5));
      const b = Math.min(nx - 1, Math.floor((xs[q + 1] - X0) / cell - 0.5));
      for (let i = a; i <= b; i++) sea[j * nx + i] = 1;
    }
  }
  // distance to the shore line, exactly near it (from the coast's segments), by chamfer further out
  const coast = new Float32Array(N).fill(1e6);
  const seg = smoothLine(COAST, 6);
  for (let s = 0; s < seg.length - 1; s++) {
    const [ax, ay] = seg[s];
    const [bx, by] = seg[s + 1];
    const R = 16;
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - R - X0) / cell));
    const i1 = Math.min(nx - 1, Math.ceil((Math.max(ax, bx) + R - X0) / cell));
    const j0 = Math.max(0, Math.floor((Math.min(ay, by) - R - Y0) / cell));
    const j1 = Math.min(ny - 1, Math.ceil((Math.max(ay, by) + R - Y0) / cell));
    const dx = bx - ax;
    const dy = by - ay;
    const L2 = dx * dx + dy * dy || 1;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const px = X0 + (i + 0.5) * cell;
        const py = Y0 + (j + 0.5) * cell;
        const t = clamp01(((px - ax) * dx + (py - ay) * dy) / L2);
        const d = Math.hypot(px - ax - dx * t, py - ay - dy * t);
        const k = j * nx + i;
        if (d < coast[k]) coast[k] = d;
      }
    }
  }
  chamfer(coast, nx, ny, cell, []);
  for (let k = 0; k < N; k++) if (sea[k]) coast[k] = -coast[k];
  // the lie of the land (before the water cuts in), every 8 yd over the property's core
  {
    const U = UP;
    U.a = new Float32Array(U.nx * U.ny);
    for (let j = 0; j < U.ny; j++) {
      for (let i = 0; i < U.nx; i++) {
        const x = U.x + i * U.cell;
        const y = U.y + j * U.cell;
        U.a[j * U.nx + i] = upland(x, y, bilerpA(coast, x, y));
      }
    }
  }

  // fresh water: distance to the nearest line, and that line's level and half width there
  const wd = new Float32Array(N).fill(1e6);
  const wl = new Float32Array(N);
  const ww = new Float32Array(N);
  const wk = new Uint8Array(N); // 1 river, 2 creek
  const sampleCoast = (x, y) => bilerp(coast, x, y);
  WATER_LINES.length = 0;
  for (const W of WATERS) {
    const line = smoothLine(W.line, 4);
    // levels: a little under the ground it runs through, never rising downstream, reaching the sea (or the
    // river it joins) at its mouth
    const lv = line.map(([x, y]) => upland(x, y, sampleCoast(x, y)) - (W.kind === 'river' ? 5 : 3.2));
    for (let i = 1; i < lv.length; i++) lv[i] = Math.min(lv[i], lv[i - 1] - 0.004 * Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
    const end = W.kind === 'river' || W.joins === 'sea' ? 0.25 : null;
    const endLv = end ?? riverLevelNear(line[line.length - 1]);
    // ease the last stretch down to where it ends
    let run = 0;
    for (let i = lv.length - 1; i > 0 && run < 260; i--) {
      const t = smooth(0, 260, run);
      lv[i] = Math.min(lv[i], endLv + (lv[i] - endLv) * t);
      run += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
    }
    lv[lv.length - 1] = endLv;
    // (and never lower than what it runs into, or the river's mouth would lie under the sea)
    for (let i = lv.length - 2; i >= 0; i--) lv[i] = Math.max(lv[i], lv[i + 1]);
    const hw = line.map((p, i) => (W.w[0] + (W.w[1] - W.w[0]) * (i / (line.length - 1))) / 2);
    WATER_LINES.push({ ...W, pts: line, level: lv, hw });
    // the line itself, cell by cell, as the seeds of the distance
    for (let i = 0; i < line.length - 1; i++) {
      const [ax, ay] = line[i];
      const [bx, by] = line[i + 1];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (cell * 0.5)));
      for (let q = 0; q <= n; q++) {
        const t = q / n;
        const x = ax + (bx - ax) * t;
        const y = ay + (by - ay) * t;
        const ci = Math.floor((x - X0) / cell);
        const cj = Math.floor((y - Y0) / cell);
        if (ci < 0 || cj < 0 || ci >= nx || cj >= ny) continue;
        const k = cj * nx + ci;
        const d = Math.hypot(X0 + (ci + 0.5) * cell - x, Y0 + (cj + 0.5) * cell - y);
        if (d < wd[k]) {
          wd[k] = d;
          wl[k] = lv[i] + (lv[i + 1] - lv[i]) * t;
          ww[k] = hw[i] + (hw[i + 1] - hw[i]) * t;
          wk[k] = W.kind === 'river' ? 1 : 2;
        }
      }
    }
  }
  chamfer(wd, nx, ny, cell, [wl, ww, wk]);
  grid = { coast, wd, wl, ww, wk, sea };
  return grid;

  function riverLevelNear([x, y]) {
    let best = 0.25;
    let bd = Infinity;
    for (const L of WATER_LINES) {
      if (L.kind !== 'river') continue;
      L.pts.forEach((p, i) => {
        const d = Math.hypot(p[0] - x, p[1] - y);
        if (d < bd) {
          bd = d;
          best = L.level[i];
        }
      });
    }
    return best;
  }
}

/** Two-pass chamfer distance over a grid, carrying along the seed's other values (`carry`). */
function chamfer(d, nx, ny, cell, carry) {
  const D1 = cell;
  const D2 = cell * Math.SQRT2;
  const pass = (nb, jStart, jEnd, dj, iStart, iEnd, di) => {
    for (let j = jStart; j !== jEnd; j += dj) {
      for (let i = iStart; i !== iEnd; i += di) {
        const k = j * nx + i;
        let best = d[k];
        let from = -1;
        for (const [oi, oj, w] of nb) {
          const ii = i + oi;
          const jj = j + oj;
          if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
          const kk = jj * nx + ii;
          const v = d[kk] + (w ? D2 : D1);
          if (v < best) {
            best = v;
            from = kk;
          }
        }
        if (from >= 0) {
          d[k] = best;
          for (const c of carry) c[k] = c[from];
        }
      }
    }
  };
  const f = [[-1, 0, 0], [0, -1, 0], [-1, -1, 1], [1, -1, 1]];
  const b = [[1, 0, 0], [0, 1, 0], [1, 1, 1], [-1, 1, 1]];
  pass(f, 0, ny, 1, 0, nx, 1);
  pass(b, ny - 1, -1, -1, nx - 1, -1, -1);
  pass(f, 0, ny, 1, 0, nx, 1);
  pass(b, ny - 1, -1, -1, nx - 1, -1, -1);
}

const UP = { x: -400, y: -840, cell: 8, nx: 376, ny: 406, a: null };
/** The upland, from its grid where there is one. */
function uplandAt(x, y, d) {
  const U = UP;
  const fx = (x - U.x) / U.cell;
  const fy = (y - U.y) / U.cell;
  if (!U.a || fx < 0 || fy < 0 || fx >= U.nx - 1 || fy >= U.ny - 1) return upland(x, y, d);
  const i = Math.floor(fx);
  const j = Math.floor(fy);
  const u = fx - i;
  const v = fy - j;
  const k = j * U.nx + i;
  const a = U.a;
  const p = a[k] + (a[k + 1] - a[k]) * u;
  const q = a[k + U.nx] + (a[k + U.nx + 1] - a[k + U.nx]) * u;
  return p + (q - p) * v;
}
const bilerpA = (a, x, y) => bilerp(a, x, y);
function bilerp(a, x, y) {
  const { x: X0, y: Y0, cell, nx, ny } = G0;
  const fx = Math.max(0, Math.min(nx - 1.001, (x - X0) / cell - 0.5));
  const fy = Math.max(0, Math.min(ny - 1.001, (y - Y0) / cell - 0.5));
  const i = Math.floor(fx);
  const j = Math.floor(fy);
  const u = fx - i;
  const v = fy - j;
  const k = j * nx + i;
  const p = a[k] + (a[k + 1] - a[k]) * u;
  const q = a[k + nx] + (a[k + nx + 1] - a[k + nx]) * u;
  return p + (q - p) * v;
}
function nearest(a, x, y) {
  const { x: X0, y: Y0, cell, nx, ny } = G0;
  const i = Math.max(0, Math.min(nx - 1, Math.floor((x - X0) / cell)));
  const j = Math.max(0, Math.min(ny - 1, Math.floor((y - Y0) / cell)));
  return a[j * nx + i];
}

export const WATER_LINES = [];
const ready = () => grid || buildGrid();

/** Yards inland from the shore (negative out at sea). */
export function coastDist(x, y) {
  ready();
  return bilerp(grid.coast, x, y);
}
export const isSea = (x, y) => coastDist(x, y) < 0;

/** The nearest fresh water: distance from its middle line, its level and half width there, and kind. */
export function waterNear(x, y) {
  ready();
  return { d: bilerp(grid.wd, x, y), level: nearest(grid.wl, x, y), hw: nearest(grid.ww, x, y), kind: nearest(grid.wk, x, y) === 1 ? 'river' : 'creek' };
}

/**
 * The ground on the property (yd above the sea), and what kind of ground it is:
 * cliff (0–1: how much of a cliff face), beach (0–1), coastal (0–1: windswept grass near the shore),
 * sea (true out in the water).
 */
export function worldAt(x, y) {
  ready();
  const d = bilerp(grid.coast, x, y);
  let land = uplandAt(x, y, d);
  // valleys: the land falls to each river and creek, more gently the bigger it is
  const W = waterNear(x, y);
  let bank = 0;
  if (W.d < 260) {
    const floor = W.level + 0.9;
    const wide = W.kind === 'river' ? 70 + 40 * fbm(x / 140, y / 140, 61, 2) : 26 + 14 * fbm(x / 80, y / 80, 67, 2);
    const v = smooth(W.hw + 1.5, W.hw + wide, W.d);
    if (land > floor) land = floor + (land - floor) * v;
    bank = 1 - v;
  }
  // stacks out in the water
  let stack = 0;
  if (d < 25) for (const [sx, sy, r, hgt] of STACKS) {
    const q = Math.hypot(x - sx, y - sy) / r;
    if (q < 1.6) stack = Math.max(stack, hgt * (1 - smooth(0.55, 1.6, q)) * (0.85 + 0.3 * fbm(x / 3, y / 3, 81, 2)));
  }
  const mouth = Math.hypot(x - MOUTH[0], y - MOUTH[1]);
  const beach = 1 - smooth(110, 230, mouth);
  // the cliff: from the sea up to the land within a few yards (a long sandy slope in the cove). Never the
  // same for long: sheer in one stretch and a steep slope of broken rock the next; its top edge cut back
  // into gullies and pushed out in buttresses; here and there a bench of rock part way up; rubble at its foot.
  let cw = 3.5 + 6 * fbm(x / 60, y / 60, 71, 2) + beach * 38;
  let h;
  let cliff = 0;
  let grassy = 0; // how much of the face is grown over (the slopes round the 6th's inlet)
  if (d >= 0) {
    let face;
    let rough = 0;
    if (d < 70 && beach < 0.95) {
      // the cliff top rises and falls along the shore, and here and there a gully cuts down through it
      // (round the 6th's inlet: lower, and a steep slope of grass and rock rather than a sheer wall)
      const soft = 1 - smooth(120, 220, Math.hypot(x - 390, y - 1670));
      const near = 1 - smooth(10, 60, d);
      const lift = (0.6 + 0.75 * fbm(x / 38, y / 38, 113, 2)) * (1 - soft) + 0.75 * soft;
      const gully = smooth(0.66, 0.8, fbm(x / 16, y / 16, 117, 2)) * (1 - smooth(8, 34, d)) * (1 - soft);
      land = 1.4 + (land - 1.4) * (1 + (lift - 1) * near) * (1 - 0.6 * gully);
      const slopey = Math.max(smooth(0.55, 0.8, fbm(x / 90, y / 90, 101, 2)), gully, soft * 0.85);
      cw = cw * (1 + slopey * 1.6) * (0.55 + 0.9 * fbm(x / 11, y / 11, 103, 2));
      cw = Math.max(2.5, cw);
      const t = clamp01(d / cw);
      // (on the gentler slopes the upper face is grown over: only its foot is bare rock)
      grassy = soft * smooth(0.22, 0.5, t + (fbm(x / 9, y / 9, 119, 2) - 0.5) * 0.4);
      const sheer = Math.pow(t, 0.42 - 0.17 * beach + slopey * 0.35);
      const bench = smooth(0.58, 0.72, fbm(x / 45, y / 45, 107, 2)) * (1 - beach);
      const benched = smooth(0, 0.22, t) * 0.3 + smooth(0.5, 0.92, t) * 0.7;
      face = sheer + (benched - sheer) * bench;
      // rubble piled at the foot, and the face itself rough and broken at two sizes
      face += Math.pow(1 - t, 3) * t * 0.6 * fbm(x / 7, y / 7, 109, 2) * (1 - beach);
      rough = (1 - t) * t * 4 * ((fbm(x / 4, y / 4, 75, 2) - 0.5) * 6 + (fbm(x / 1.8, y / 1.8, 111, 1) - 0.5) * 2.5) * (1 - beach);
    } else {
      const t = clamp01(d / cw);
      face = Math.pow(t, 0.5 - 0.25 * beach);
      rough = (1 - t) * t * 4 * (fbm(x / 4, y / 4, 75, 2) - 0.5) * 6 * (1 - beach);
    }
    h = -1.4 + (land + 1.4) * face + rough;
    // (still above 0.01 where grown over: no bunkers or fairway on it)
    cliff = (1 - smooth(cw, cw + 6, d)) * (1 - beach) * (1 - 0.88 * grassy);
  } else {
    // the sea floor shelving away, rocky near the cliffs
    const out = -d;
    h = -1.4 - Math.min(out, 120) * 0.16 - (1 - smooth(0, 30, out)) * (fbm(x / 5, y / 5, 77, 2) - 0.5) * 2;
    h = Math.max(h, -1.4 + stack - 1.2);
    cliff = (1 - smooth(0, 18, out)) * (1 - beach);
  }
  if (stack > 1.5) cliff = Math.max(cliff, smooth(1.5, 4, stack));
  const coastal = (1 - smooth(40, 200, d)) * (d > -2 ? 1 : 0);
  // (bare sand down by the water; grown over with dune grass further up)
  const sand = beach > 0 && d > 0 ? 1 - smooth(4, 8.5, h + (fbm(x / 14, y / 14, 121, 2) - 0.5) * 7) : 1;
  return { h, d, cliff, beach: beach * (1 - smooth(0, 60, d)) * sand, coastal, sea: d < 0, bank, land };
}
export const worldHeight = (x, y) => worldAt(x, y).h;

/**
 * The far mountains: how high the skyline stands (yd) looking out across this spot. Snow-capped
 * peaks to the north-east, foothills round to the south-east; nothing out to sea.
 */
export function skylineAt(x, y) {
  const cd = coastDist(x, y);
  if (cd < -40) return -60;
  // (low along the coast, rising inland: no mountain stands on the shore)
  const inland = smooth(0, 900, cd);
  const ne = smooth(600, 2600, x - 0.7 * y);
  return 10 + inland * (30 + 70 * fbm(x / 700, y / 700, 91, 3)) + ne * (120 + 160 * fbm(x / 400, y / 400, 93, 3));
}

// ── A hole's frame: its local yards (tee at the bottom, playing up) ↔ property yards ──
// at: the property spot of local point (lx, ly); heading: compass bearing (deg) that local "up" faces.
export function makeFrame({ at, local, heading }) {
  const h = (heading * Math.PI) / 180;
  const c = Math.cos(h);
  const s = Math.sin(h);
  const [px, py] = at;
  const [lx, ly] = local;
  return {
    heading,
    toProp: (x, y) => {
      const u = x - lx;
      const v = y - ly;
      return [px + u * c - v * s, py + u * s + v * c];
    },
    toLocal: (x, y) => {
      const u = x - px;
      const v = y - py;
      return [lx + u * c + v * s, ly - u * s + v * c];
    },
    // turn a direction (radians, local) into property, and back
    rot: h,
  };
}

/** The sea's outline in a hole's local yards (for its painting and its hazard). */
export function oceanLocal(frame) {
  return OCEAN.map(([x, y]) => frame.toLocal(x, y));
}

/** The rivers and creeks that come within `reach` yd of a hole's ground, in its local yards. */
export function watersLocal(frame, box, reach = 260) {
  ready();
  const out = [];
  const [x0, y0, x1, y1] = box;
  for (const L of WATER_LINES) {
    const pts = L.pts.map(([x, y]) => frame.toLocal(x, y));
    // keep the stretch near the hole (and a little more, so it runs away out of sight)
    const near = pts.map(([x, y]) => x > x0 - reach && x < x1 + reach && y > y0 - reach && y < y1 + reach);
    const inside = pts.map(([x, y]) => x > x0 - 40 && x < x1 + 40 && y > y0 - 40 && y < y1 + 40);
    if (!inside.some(Boolean)) continue;
    let a = near.indexOf(true);
    let b = near.lastIndexOf(true);
    a = Math.max(0, a - 2);
    b = Math.min(pts.length - 1, b + 2);
    const line = pts.slice(a, b + 1);
    const hw = L.hw.slice(a, b + 1);
    // the level where it passes closest to the middle of the hole
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    let bi = 0;
    line.forEach((p, i) => {
      if (Math.hypot(p[0] - cx, p[1] - cy) < Math.hypot(line[bi][0] - cx, line[bi][1] - cy)) bi = i;
    });
    // (thinned to every 3rd point: the course smooths it again)
    const keep = line.map((p, i) => i).filter((i) => i % 3 === 0 || i === line.length - 1);
    out.push({ id: L.id, kind: L.kind, river: keep.map((i) => line[i]), width: keep.map((i) => hw[i] * 2), level: L.level[a + bi], seed: L.id.length * 13 + 7 });
  }
  return out;
}
