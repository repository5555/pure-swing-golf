// Course data and geometry. All distances are in yards.
// World axes: x to the right, y down the screen. Every hole plays "up" the screen.
import {
  mulberry32,
  smoothClosedPath,
  closedPoints,
  nearBox,
  blobPoints,
  fairwayPoints,
  bunkerPoints,
  distToPolyline,
  distToSegment,
  polylineLength,
  dist,
  smoothLine,
} from './util.js';
import { LANDS, landHoles, linksWorld, plant, dress, undergrowth } from './lands.js';
import { DESIGNS } from './courses.js';
import { PINS } from './pins.js';
import { landmarkOf, hides } from './places.js';
import { kept, planting } from './grounds.js';
import { draw } from './designs.js';
import { makeFrame, oceanLocal, watersLocal, worldAt, coastDist, waterNear } from './world.js';

const ORIGINAL = [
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
        line: [[96, 368], [99, 300], [106, 235], [119, 170], [133, 115], [140, 84]],
        widths: [12, 18, 21, 21, 17, 12],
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
      [185, 537], [183, 460], [171, 385], [150, 310], [120, 245], [95, 180], [82, 115], [80, 62], [84, 43],
    ],
    fairways: [
      {
        line: [[184, 502], [178, 430], [162, 352], [138, 286], [111, 226], [92, 166], [83, 112], [81, 79]],
        widths: [12, 19, 22, 22, 19, 18, 16, 11],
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

// ── The nine: each placed on the property (see world.js). The original three keep their local designs and
//    are set down with a place (the property spot of their tee and the bearing they play); the new six are
//    drawn straight onto the property: a playing line from tee to pin, and everything else measured along it
//    (s: yd from the tee, o: yd right (+) or left (−) of the line). ──
const NINE = [
  // (its pond goes: the creek crossing in front of the green takes its place)
  { ...ORIGINAL[0], water: [], place: { at: [742, 772], heading: 66 }, teeHeight: 1.2 },
  {
    name: 'Spruce Hollow',
    par: 4,
    seed: 61,
    line: [[1152, 722], [1150, 860], [1166, 990], [1200, 1075], [1232, 1124]],
    fairways: [{ s: [205, 380], widths: [15, 19, 18, 13] }],
    green: { rx: 15, ry: 12, rot: 0.25, slope: { x: 0.24, y: 0.22 } },
    bunkers: [[238, -17, 7, 4, -0.3], [262, 18, 7.5, 4.2, 0.5], [398, -15, 6, 3.8, 1.1], [402, 16, 6.5, 3.6, -0.5], [425, 6, 5, 3, 0.2]],
    clear: 30,
    teeHeight: 1.5,
  },
  { ...ORIGINAL[1], place: { at: [1246, 1186], heading: 232 }, teeHeight: 3 },
  {
    name: 'The Ravine',
    par: 5,
    seed: 67,
    line: [[1122, 1334], [1114, 1470], [1088, 1600], [1048, 1720], [1016, 1810], [1002, 1856]],
    fairways: [
      { s: [395, 518], widths: [18, 17, 14] },
      { s: [200, 330], widths: [16, 20, 19, 15] },
    ],
    green: { rx: 15, ry: 13, rot: -0.35, slope: { x: -0.18, y: 0.3 } },
    bunkers: [[250, 19, 7, 4.2, 0.4], [292, -19, 7.5, 4, -0.2], [430, -16, 6, 3.6, 0.6], [528, 15, 6.5, 3.8, -0.4], [552, -12, 5.5, 3.2, 0.3]],
    clear: 30,
    teeHeight: 1.5,
  },
  {
    name: 'Cliff Walk',
    par: 4,
    seed: 71,
    line: [[930, 1850], [820, 1840], [690, 1830], [575, 1822], [502, 1816]],
    fairways: [{ s: [150, 410], widths: [14, 19, 18, 16, 12] }],
    green: { rx: 14, ry: 13, rot: 0.2, slope: { x: -0.28, y: 0.14 } },
    bunkers: [[225, 18, 7, 4, 0.5], [262, -15, 5.5, 3.6, -0.3], [418, -14, 5.5, 3.5, 0.9], [432, 14, 6.5, 3.8, -0.6]],
    clear: 28,
    teeHeight: 1.2,
  },
  {
    name: 'The Inlet',
    par: 3,
    seed: 73,
    line: [[458, 1746], [366, 1596]],
    fairways: [{ s: [144, 163], o: 33, widths: [8, 8] }],
    green: { rx: 15, ry: 12, rot: -0.2, slope: { x: 0.22, y: -0.18 } },
    bunkers: [[164, 18.5, 5.5, 3.3, -0.5], [196, -7, 5.5, 3, -0.1]],
    // the green sits on a shelf cut into the hill: rough round it, then a ridge of bare rock at its back
    shelf: { room: 8, rock: 2.6 },
    clear: 34,
    teeHeight: 2.5,
  },
  {
    name: 'The Lookout',
    par: 4,
    seed: 79,
    line: [[374, 1544], [366, 1420], [370, 1300], [384, 1205], [396, 1146]],
    fairways: [{ s: [195, 375], widths: [15, 20, 19, 14] }],
    green: { rx: 15, ry: 12, rot: 0.3, slope: { x: -0.2, y: 0.24 } },
    bunkers: [[232, 17, 7, 4.2, 0.4], [272, 19, 6, 3.6, -0.3], [388, 16, 6, 3.6, -0.6], [392, -14, 5.5, 3.4, 0.8]],
    clear: 28,
    teeHeight: 5,
  },
  {
    name: 'Ridge Climb',
    par: 4,
    seed: 83,
    line: [[442, 1122], [560, 1146], [680, 1200], [770, 1256], [818, 1288]],
    fairways: [{ s: [190, 390], widths: [16, 20, 18, 13] }],
    green: { rx: 14, ry: 13, rot: -0.2, slope: { x: 0.16, y: 0.32 } },
    bunkers: [[236, -18, 7, 4, -0.4], [256, 17, 7, 4.2, 0.3], [330, 16, 6, 3.6, 0.6], [404, -14, 6, 3.6, 0.9], [412, 15, 5.5, 3.4, -0.4]],
    clear: 30,
    teeHeight: 1.5,
  },
  // (its river and pond come from the property now: the creek that crosses it)
  { ...ORIGINAL[2], water: [], place: { at: [832, 1330], heading: 4.5 }, teeHeight: 2 },
];

// ── The back nine, north of the river: over the cove, up the cliffs, round through the big timber and home. ──
const BACK = [
  {
    name: 'Over the Cove',
    par: 4,
    seed: 89,
    line: [[640, 766], [650, 640], [664, 520], [654, 430], [638, 372]],
    fairways: [{ s: [196, 362], widths: [15, 20, 20, 14] }],
    green: { rx: 15, ry: 13, rot: 0.2, slope: { x: 0.2, y: 0.26 } },
    bunkers: [[238, -19, 7, 4.2, 0.3], [276, 19, 7, 4, -0.4], [382, 17, 6, 3.6, 0.8], [392, -15, 6, 3.6, -0.5]],
    clear: 32,
    teeHeight: 2,
  },
  {
    name: 'The Ledge',
    par: 3,
    seed: 97,
    line: [[600, 304], [454, 216]],
    fairways: [{ s: [128, 146], widths: [9, 12] }],
    green: { rx: 14, ry: 12, rot: 0.35, slope: { x: 0.18, y: 0.28 } },
    bunkers: [[146, -17, 5.5, 3.4, 0.6], [152, 17, 6, 3.6, -0.5]],
    clear: 36,
    teeHeight: 2,
  },
  {
    name: 'The Bite',
    par: 4,
    seed: 101,
    line: [[452, 92], [520, 24], [572, -66], [556, -170], [500, -262]],
    fairways: [{ s: [130, 352], widths: [14, 20, 21, 18, 14] }],
    green: { rx: 15, ry: 12, rot: -0.3, slope: { x: 0.22, y: 0.2 } },
    bunkers: [[214, 20, 7, 4.2, 0.4], [262, 20, 6.5, 4, -0.3], [388, 17, 6, 3.6, 0.7], [394, -15, 5.5, 3.4, -0.4]],
    clear: 32,
    teeHeight: 2,
  },
  {
    name: 'Big Timber',
    par: 5,
    seed: 103,
    line: [[470, -330], [600, -362], [740, -352], [860, -400], [956, -486]],
    fairways: [{ s: [180, 492], widths: [16, 21, 21, 18, 19, 14] }],
    green: { rx: 15, ry: 13, rot: 0.4, slope: { x: -0.2, y: 0.3 } },
    bunkers: [[236, 20, 7, 4, 0.3], [262, -20, 7, 4.2, -0.5], [398, 18, 6.5, 3.8, 0.5], [430, -17, 6, 3.6, -0.2], [512, 16, 6, 3.6, 0.9], [520, -15, 5.5, 3.4, -0.6]],
    clear: 29,
    teeHeight: 2,
  },
  {
    name: 'Heron Pond',
    par: 4,
    seed: 107,
    line: [[1016, -410], [1034, -280], [1050, -170], [1072, -80], [1092, -14]],
    fairways: [{ s: [180, 376], widths: [15, 20, 19, 13] }],
    green: { rx: 14, ry: 13, rot: -0.2, slope: { x: 0.26, y: 0.18 } },
    bunkers: [[232, -19, 7, 4.2, 0.4], [394, -15, 6, 3.6, 0.8], [424, -4, 5.5, 3.2, 0.1]],
    ponds: [[352, 40, 17, 30, 0.1]],
    clear: 30,
    teeHeight: 2.5,
  },
  {
    name: 'Fern Creek',
    par: 3,
    seed: 109,
    line: [[1126, 32], [1296, 84]],
    fairways: [{ s: [142, 160], widths: [9, 13] }],
    green: { rx: 16, ry: 12, rot: 0.1, slope: { x: -0.24, y: 0.22 } },
    bunkers: [[162, -18, 6, 3.6, 0.5], [172, 19, 6, 3.6, -0.6], [199, 4, 6, 3.2, 0.1]],
    clear: 36,
    teeHeight: 2,
  },
  {
    name: 'River Bend',
    par: 4,
    seed: 113,
    line: [[1344, 80], [1384, 200], [1376, 320], [1310, 416], [1236, 470]],
    fairways: [{ s: [190, 414], widths: [15, 20, 20, 18, 13] }],
    green: { rx: 15, ry: 13, rot: 0.3, slope: { x: 0.2, y: 0.28 } },
    bunkers: [[226, 20, 7, 4.2, -0.3], [268, -20, 7, 4, 0.4], [430, 17, 6, 3.6, 0.7], [438, -15, 6, 3.6, -0.7]],
    clear: 30,
    teeHeight: 1.8,
  },
  {
    name: 'Temptation',
    par: 4,
    seed: 127,
    line: [[1196, 412], [1142, 296], [1056, 176]],
    fairways: [{ s: [108, 246], widths: [14, 18, 17, 11] }],
    green: { rx: 13, ry: 11, rot: -0.4, slope: { x: 0.2, y: 0.3 } },
    bunkers: [[186, 16, 7, 4.2, 0.5], [214, -15, 7, 4, -0.4], [256, 13, 6.5, 3.8, 0.2], [262, -14, 6, 3.6, 0.8], [290, 9, 5.5, 3.2, -0.2]],
    clear: 30,
    teeHeight: 2,
  },
  {
    name: 'The Long Crossing',
    par: 5,
    seed: 131,
    line: [[1000, 228], [928, 330], [844, 430], [776, 548], [708, 740]],
    fairways: [{ s: [180, 448], widths: [16, 21, 22, 19, 14] }],
    green: { rx: 16, ry: 13, rot: 0.2, slope: { x: -0.18, y: 0.26 } },
    bunkers: [[232, 20, 7, 4.2, 0.4], [270, -20, 7, 4, -0.3], [392, 19, 6.5, 3.8, 0.6], [556, 17, 6, 3.6, -0.5], [562, -17, 6, 3.6, 0.6]],
    clear: 31,
    teeHeight: 2.5,
  },
];

/**
 * The property's ground over a hole (and 40 yd round it), a yard a cell, worked out the first time it's
 * asked for: the terrain, the painted shore and the 3D view all ask the same points many times over.
 */
function worldCache(def, look = (x, y) => worldAt(...def.frame.toProp(x, y))) {
  const M = 40;
  const { w, h } = def.bounds;
  const W = Math.ceil(w) + M * 2 + 1;
  const H = Math.ceil(h) + M * 2 + 1;
  let A = null;
  const fill = () => {
    A = { h: new Float32Array(W * H), d: new Float32Array(W * H), cliff: new Float32Array(W * H), beach: new Float32Array(W * H), coastal: new Float32Array(W * H), bank: new Float32Array(W * H) };
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const r = look(i - M, j - M);
        const k = j * W + i;
        A.h[k] = r.h;
        A.d[k] = r.d;
        A.cliff[k] = r.cliff;
        A.beach[k] = r.beach;
        A.coastal[k] = r.coastal;
        A.bank[k] = r.bank;
      }
    }
  };
  return (x, y) => {
    const i = x + M;
    const j = y + M;
    if (Number.isInteger(i) && Number.isInteger(j) && i >= 0 && j >= 0 && i < W && j < H) {
      if (!A) fill();
      const k = j * W + i;
      const d = A.d[k];
      return { h: A.h[k], d, cliff: A.cliff[k], beach: A.beach[k], coastal: A.coastal[k], bank: A.bank[k], sea: d < 0 };
    }
    return look(x, y);
  };
}

/** A hole drawn on the property, turned into its local yards (tee at the bottom, playing up the screen). */
function localize(def) {
  if (def.place) {
    const frame = makeFrame({ at: def.place.at, local: [def.tee.x, def.tee.y], heading: def.place.heading });
    return { ...def, frame };
  }
  const P = def.line;
  const [tx, ty] = P[0];
  const [px, py] = P[P.length - 1];
  const heading = (Math.atan2(px - tx, -(py - ty)) * 180) / Math.PI;
  // first in yards round the tee (tee at 0,0, pin straight up), then moved so everything sits inside
  const f0 = makeFrame({ at: [tx, ty], local: [0, 0], heading });
  const line = P.map(([x, y]) => f0.toLocal(x, y));
  const segs = [];
  let tot = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, ay] = line[i];
    const [bx, by] = line[i + 1];
    const l = Math.hypot(bx - ax, by - ay);
    segs.push({ ax, ay, dx: (bx - ax) / l, dy: (by - ay) / l, s0: tot, l });
    tot += l;
  }
  // the point s yd along the line, o yd to its right
  const at = (sv, o = 0) => {
    const g = segs.find((q) => sv <= q.s0 + q.l) || segs[segs.length - 1];
    const t = sv - g.s0;
    return [g.ax + g.dx * t - g.dy * o, g.ay + g.dy * t + g.dx * o];
  };
  const L = tot;
  const g = def.green;
  const [gx, gy] = at(L + 3);
  const pin = def.pinAt ? [gx + def.pinAt[0], gy + def.pinAt[1]] : at(L - 1, 0);
  const fairways = def.fairways.map((fw) => {
    const [a, b] = fw.s;
    const n = Math.max(2, Math.round((b - a) / 32) + 1);
    const pts = [];
    const widths = [];
    for (let i = 0; i < n; i++) {
      const sv = a + ((b - a) * i) / (n - 1);
      pts.push(at(sv, fw.o || 0));
      const k = (i / (n - 1)) * (fw.widths.length - 1);
      const j = Math.min(fw.widths.length - 2, Math.floor(k));
      widths.push(fw.widths[j] + (fw.widths[j + 1] - fw.widths[j]) * (k - j));
    }
    return { line: pts, widths };
  });
  const bunkers = def.bunkers.map(([sv, o, rx, ry, rot], i) => {
    const [cx, cy] = at(sv, o);
    return { cx, cy, rx, ry, rot, seed: def.seed + 3 + i };
  });
  // sample the line every 20 yd for the hole's playing line
  const centerline = [];
  for (let sv = 0; sv < L; sv += 20) centerline.push(at(sv));
  centerline.push([pin[0], pin[1]]);
  // the hole's ground: the playing line and its features, with room either side
  const xs = [...centerline.map((p) => p[0]), ...bunkers.map((b) => b.cx), gx];
  const ys = [...centerline.map((p) => p[1]), ...bunkers.map((b) => b.cy), gy];
  const side = (def.clear || 30) + 38;
  const x0 = Math.min(...xs) - side;
  const x1 = Math.max(...xs) + side;
  const y0 = Math.min(...ys) - 34;
  const y1 = Math.max(...ys) + 26;
  const sh = (p) => [Math.round((p[0] - x0) * 10) / 10, Math.round((p[1] - y0) * 10) / 10];
  const T = sh([0, 0]);
  const hole = {
    name: def.name,
    par: def.par,
    seed: def.seed,
    bounds: { w: Math.round(x1 - x0), h: Math.round(y1 - y0) },
    tee: { x: T[0], y: T[1], w: 14, h: 9 },
    teeHeight: def.teeHeight ?? 1.5,
    pin: { x: sh(pin)[0], y: sh(pin)[1] },
    clear: def.clear || 30,
    centerline: centerline.map(sh),
    fairways: fairways.map((fw) => ({ line: fw.line.map(sh), widths: fw.widths })),
    green: { cx: sh([gx, gy])[0], cy: sh([gx, gy])[1], rx: g.rx, ry: g.ry, rot: g.rot, seed: def.seed },
    slope: g.slope,
    shelf: def.shelf,
    bunkers: bunkers.map((b) => ({ ...b, cx: sh([b.cx, b.cy])[0], cy: sh([b.cx, b.cy])[1] })),
    // (a pond is given like a bunker: s, o, rx, ry, rot)
    water: (def.ponds || []).map(([sv, o, rx, ry, rot, more], i) => ({ cx: sh(at(sv, o))[0], cy: sh(at(sv, o))[1], rx, ry, rot, seed: def.seed + 41 + i, bays: more?.island ? 0 : 0.34, ...more })),
  };
  if (g.tier) hole.green.tier = g.tier;
  if (def.beds) hole.beds = true;
  // creeks: across the hole and away into the trees either side. And where there's a bridge: about where, and which way it goes
  hole.bridges = [];
  const way = (sv) => {
    const [ax, ay] = at(Math.max(0, sv - 4));
    const [bx, by] = at(Math.min(L, sv + 4));
    const l = Math.hypot(bx - ax, by - ay) || 1;
    return [(bx - ax) / l, (by - ay) / l];
  };
  for (const c of def.creeks || []) {
    const rnd = mulberry32(c.seed * 53 + 1);
    const [dx, dy] = way(c.s);
    const [ox, oy] = at(c.s);
    const pts = [];
    const width = [];
    const f = rnd() * 6;
    for (let k = -230; k <= 230; k += 11) {
      const bow = Math.sin(k / 31 + f) * (4 + Math.abs(k) * 0.07) - Math.sin(f) * 4 + Math.sin(k / 13 + f * 2) * 1.6 + k * Math.tan(c.turn);
      pts.push(sh([ox - dy * k + dx * bow, oy + dx * k + dy * bow]));
      width.push(c.wide * (0.72 + rnd() * 0.6));
    }
    hole.water.push({ river: pts, width, seed: c.seed });
    for (const o of c.bridges) hole.bridges.push({ at: sh(at(c.s + o * Math.tan(c.turn), o)), dir: [dx, dy], kind: 'stone' });
  }
  (def.ponds || []).forEach(([sv, o, rx, ry, , more]) => {
    if (more?.island) {
      const a = def.seed % 2 ? -0.64 : -2.5; // (round behind the green, to one side)
      hole.bridges.push({ at: sh([gx + Math.cos(a) * (g.rx + 20), gy + Math.sin(a) * (g.ry + 20)]), dir: [Math.cos(a), Math.sin(a)], kind: 'wood' });
    } else if (def.bridge && !(def.creeks || []).length) {
      const d = way(sv);
      hole.bridges.push({ at: sh(at(sv, o + (o > 4 ? 1 : o < -4 ? -1 : def.seed % 2 ? 1 : -1) * rx * 0.9)), dir: d, kind: 'stone' });
    }
  });
  if (def.stands) {
    hole.stands = {
      always: !!def.stands.always,
      list: def.stands.list.map(([sv, o, len, rows, look]) => {
        const [x, y] = at(sv, o);
        const [dx, dy] = way(sv);
        let [fx, fy] = [(o > 0 ? 1 : -1) * dy, (o > 0 ? -1 : 1) * dx];
        if (look === 'green') {
          const l = Math.hypot(gx - x, gy - y) || 1;
          [fx, fy] = [(gx - x) / l, (gy - y) / l];
        }
        const [px, py] = sh([x, y]);
        return { x: px, y: py, fx, fy, len, rows };
      }),
    };
  }
  hole.frame = makeFrame({ at: [tx, ty], local: [T[0], T[1]], heading });
  return hole;
}

/**
 * The courses: the three-hole demo (the original holes, each on its own ground) and Seastack Shores, eighteen holes on the one
 * property: its front nine (coast), its back nine (back) or the lot (full). HOLES is whichever is being played. A hole's
 * `number` is what's on its flag; its place in HOLES is its index.
 */
export const COURSE_NAME = 'Seastack Shores';
const numbered = (list) => list.map((h, i) => ({ ...h, number: i + 1 }));
const EIGHTEEN = numbered([...NINE, ...BACK].map(localize));
const LAND = landHoles(localize);
export const COURSES = {
  demo: { name: `${COURSE_NAME}, 3 Holes`, holes: numbered(ORIGINAL) },
  coast: { name: `${COURSE_NAME}, Front Nine`, holes: EIGHTEEN.slice(0, 9) },
  back: { name: `${COURSE_NAME}, Back Nine`, holes: EIGHTEEN.slice(9) },
  full: { name: `${COURSE_NAME}, All 18`, holes: EIGHTEEN },
};
for (const [land, name] of Object.entries({ desert: 'Ember Mesa', links: 'Gannet Links' })) {
  const all = numbered(LAND[land]);
  COURSES[land] = { name: `${name}, Front Nine`, holes: all.slice(0, 9) };
  COURSES[land + 'Back'] = { name: `${name}, Back Nine`, holes: all.slice(9) };
  COURSES[land + 'Full'] = { name: `${name}, All 18`, holes: all };
}
/** The rest, drawn up (from designs.js) the first time anybody asks for them. */
for (const [land, C] of Object.entries(DESIGNS)) {
  let all = null;
  const eighteen = () =>
    (all ??= numbered(
      draw(C).map((d, i) => {
        const { frame, ...h } = localize({ ...d, pinAt: PINS[land]?.[i] || d.pinAt });
        return { ...h, land, sea: d.sea, relief: { ...LANDS[land].relief, rise: d.rise }, contour: C.style.contour, dome: C.style.dome, wall: C.style.wall };
      })
    ));
  const set = (key, name, a, b) => (COURSES[key] = { name: `${C.name}, ${name}`, get holes() { return (this.list ??= eighteen().slice(a, b)); } });
  set(land, 'Front Nine', 0, 9);
  set(land + 'Back', 'Back Nine', 9, 18);
  set(land + 'Full', 'All 18', 0, 18);
}
/** All of them: what each is called, and its front nine, back nine and all eighteen. */
export const PLACES = {
  coast: { name: COURSE_NAME, kind: 'Pacific Coast', front: 'coast', back: 'back', full: 'full' },
  desert: { name: 'Ember Mesa', kind: 'The Desert', front: 'desert', back: 'desertBack', full: 'desertFull' },
  links: { name: 'Gannet Links', kind: 'Seaside Links', front: 'links', back: 'linksBack', full: 'linksFull' },
  ...Object.fromEntries(Object.entries(DESIGNS).map(([k, C]) => [k, { name: C.name, kind: C.kind, where: C.where, front: k, back: k + 'Back', full: k + 'Full' }])),
};
/** Its par and length. */
export const about = (key) => ({ holes: COURSES[key].holes.length, par: COURSES[key].holes.reduce((a, h) => a + h.par, 0), yds: COURSES[key].holes.reduce((a, h) => a + Math.round(polylineLength(h.centerline)), 0) });
export let HOLES = COURSES.demo.holes;
let courseKey = 'demo';
export const currentCourse = () => courseKey;
export function useCourse(key) {
  courseKey = key;
  HOLES = COURSES[key].holes;
}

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

export const buildHole = (index) => build(HOLES[index], index, courseKey + index);
export const buildRange = () => build(RANGE, 'range');
/**
 * Playing hole i: the ones either side of it are kept as they were laid out, and any others forgotten (each is several
 * megabytes of ground). One that's wanted again is laid out afresh, just the same.
 */
export function forgetHoles(i) {
  const near = new Set([i - 1, i, i + 1].map((k) => courseKey + k));
  for (const k of cache.keys()) if (k !== 'range' && !near.has(k)) cache.delete(k);
}

function build(def, index, key = index) {
  if (cache.has(key)) return cache.get(key);
  const hole = { ...def, index };
  if (def.frame) {
    // the property's rivers and creeks that pass this way, and its sea
    const { w, h } = def.bounds;
    hole.water = [...def.water, ...watersLocal(def.frame, [0, 0, w, h])];
    const sea = oceanLocal(def.frame);
    hole.oceanPath = new Path2D();
    sea.forEach(([x, y], i) => (i ? hole.oceanPath.lineTo(x, y) : hole.oceanPath.moveTo(x, y)));
    hole.oceanPath.closePath();
    hole.oceanPts = sea;
    // the property spot of a local one, and what the land is like there
    hole.prop = (x, y) => def.frame.toProp(x, y);
    hole.world = worldCache(def);
    hole.coastDist = (x, y) => coastDist(...def.frame.toProp(x, y));
    // the property's rivers and creeks: the water surface (yd above the sea) and how far from the nearest
    hole.waterLevel = (x, y) => waterNear(...def.frame.toProp(x, y)).level;
    hole.waterDist = (x, y) => waterNear(...def.frame.toProp(x, y)).d;
    hole.length = 0;
  }
  if (def.sea) {
    // a links: its own shore, not the property's
    const { world, inland, ocean } = linksWorld(def);
    hole.oceanPath = new Path2D();
    ocean.forEach(([x, y], i) => (i ? hole.oceanPath.lineTo(x, y) : hole.oceanPath.moveTo(x, y)));
    hole.oceanPath.closePath();
    hole.oceanPts = ocean;
    hole.world = worldCache(def, world);
    hole.coastDist = inland;
    hole.waterLevel = () => null;
    hole.waterDist = () => 1e9;
  }
  hole.rim = LANDS[def.land]?.rim;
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
    if (hole.coastDist && !keepOffCliffs(line, widths, hole)) {
      // all of it out over the edge (a par 3 across the water): instead, a bailout beside the green, short
      // of it, on the side away from the sea
      const g = def.green;
      const t = def.tee;
      const l = Math.hypot(g.cx - t.x, g.cy - t.y) || 1;
      const ux = (g.cx - t.x) / l;
      const uy = (g.cy - t.y) / l;
      const R = Math.max(g.rx, g.ry);
      const sd = hole.coastDist(g.cx - uy * 30, g.cy + ux * 30) > hole.coastDist(g.cx + uy * 30, g.cy - ux * 30) ? 1 : -1;
      const side = (k, f) => [g.cx - ux * f - uy * sd * k, g.cy - uy * f + ux * sd * k];
      line.splice(0, line.length, side(R + 8, R * 0.9), side(R + 9, -R * 0.2));
      widths.splice(0, widths.length, 8, 9);
      keepOffCliffs(line, widths, hole);
    }
    return smoothClosedPath(fairwayPoints(line, widths, def.seed * 13 + i, { wander: def.range ? 0.08 : 0.24 }));
  });
  // Extra target greens (range): each with its own flag.
  hole.targets = (def.targets || []).map((t) => ({ ...t, pin: { x: t.cx, y: t.cy }, path: smoothClosedPath(blobPoints({ ...t, wobble: 0.08, n: 10 })) }));
  hole.flags = [hole.pin, ...hole.targets.map((t) => t.pin)];
  // Ponds are blobs; a river is a winding band along its line (its ends out in the woods). A river
  // also carries its smooth centre line and half width, and a middle point and reach like a pond's.
  hole.water = hole.water.map((w) => {
    if (!w.river) return { ...w };
    const line = smoothLine(w.river, 4);
    const hw = Math.max(...w.width) / 2;
    const xs = line.map((p) => p[0]);
    const ys = line.map((p) => p[1]);
    // the middle: the point on the line nearest the middle of the hole
    const mid = line.reduce((b, p) => (dist(p[0], p[1], def.bounds.w / 2, def.bounds.h / 2) < dist(b[0], b[1], def.bounds.w / 2, def.bounds.h / 2) ? p : b));
    return { ...w, line, hw, cx: mid[0], cy: mid[1], rx: (Math.max(...xs) - Math.min(...xs)) / 2, ry: (Math.max(...ys) - Math.min(...ys)) / 2 + hw, rot: 0 };
  });
  // (a pond a stream all but touches is one the stream runs into: it's moved up to it, and there's no wall between them)
  for (const w of hole.water) {
    if (w.river || w.island || def.frame) continue;
    const edge = blobPoints(w);
    let [gap, by, to] = [Infinity, null, null];
    for (const q of hole.water) if (q.line) for (const p of edge) for (const l of q.line) {
      const d = dist(p[0], p[1], l[0], l[1]) - q.hw;
      if (d < gap) [gap, by, to] = [d, p, [l, q]];
    }
    if (gap > 7) continue;
    w.joins = hole.water.indexOf(to[1]);
    delete w.wall;
    const push = gap + Math.min(3, to[1].hw * 0.6);
    const l = dist(w.cx, w.cy, ...to[0]) || 1;
    if (push > 0) [w.cx, w.cy] = [w.cx + ((to[0][0] - w.cx) / l) * push, w.cy + ((to[0][1] - w.cy) / l) * push];
  }
  hole.walls = []; // where timber or stone holds a pond in: { pts: round its edge, kind, pond }
  hole.waterEdges = []; // (and every pond's edge, as points: none for a stream)
  hole.waterPaths = hole.water.map((w, i) => {
    if (w.river) return null;
    const edge = blobPoints(w);
    const path = smoothClosedPath(edge);
    hole.waterEdges[i] = { pts: closedPoints(edge), walled: !!(w.wall || w.island), island: !!w.island };
    const kind = w.wall || (w.island && 'wood');
    if (kind) hole.walls.push({ pts: closedPoints(edge), kind, pond: i });
    if (w.island) {
      // the green on its island: the water goes all the way round (a hole in the pond, wound the other way)
      const g = def.green;
      const shore = blobPoints({ ...g, rx: g.rx + w.island, ry: g.ry + w.island, wobble: 0.05, n: 12, seed: def.seed + 5 }).reverse();
      path.addPath(smoothClosedPath(shore));
      hole.walls.push({ pts: closedPoints(shore), kind, pond: i });
    }
    return path;
  }).map((p, i) => p || ((w) => w.river ? smoothClosedPath(fairwayPoints(w.river, w.width.map((x) => x / 2), w.seed, { wander: 0.18, step: 3 })) : null)(hole.water[i]));
  // the strip of rough along a river's banks (the fairway stops short of it)
  hole.riverBanks = hole.water.filter((w) => w.river).map((w) => smoothClosedPath(fairwayPoints(w.river, w.width.map((x) => x / 2 + 4.5), w.seed, { wander: 0.12, step: 3 })));
  // Bunkers: bigger and lobed, but never cut into a green or a pond (shrunk until they clear them).
  hitCtx.lineWidth = 6;
  const clearOf = (pts) =>
    pts.every(([x, y]) => !hitCtx.isPointInPath(hole.greenPath, x, y) && !hitCtx.isPointInStroke(hole.greenPath, x, y) && !hole.waterPaths.some((w) => hitCtx.isPointInPath(w, x, y) || hitCtx.isPointInStroke(w, x, y)));
  // never on the green or its fringe: one that would be is moved off it, away from the green's middle;
  // and on the property, never out on a cliff top or down its face: moved back inland
  hitCtx.lineWidth = 5;
  const onGreen = (pts) => pts.some(([x, y]) => hitCtx.isPointInPath(hole.greenPath, x, y) || hitCtx.isPointInStroke(hole.greenPath, x, y));
  hole.bunkers = def.bunkers.map((b0) => {
    const b = { ...b0 };
    const g = def.green;
    for (let n = 0; n < 40 && onGreen(bunkerPoints(b, 1.1)); n++) {
      const d = Math.hypot(b.cx - g.cx, b.cy - g.cy) || 1;
      b.cx += ((b.cx - g.cx) / d) * 1;
      b.cy += ((b.cy - g.cy) / d) * 1;
    }
    if (hole.coastDist) {
      // inland until it's well back from the edge, and off the green (each move may undo the other, so
      // round again); if there's no such spot, no bunker
      const room = Math.max(b.rx, b.ry) * 1.5 + 14;
      const nearEdge = () => hole.coastDist(b.cx, b.cy) < room || hole.world(b.cx, b.cy).cliff > 0.01;
      for (let n = 0; n < 120 && (nearEdge() || onGreen(bunkerPoints(b, 1.1))); n++) {
        if (onGreen(bunkerPoints(b, 1.1))) {
          const d = Math.hypot(b.cx - g.cx, b.cy - g.cy) || 1;
          b.cx += ((b.cx - g.cx) / d) * 1;
          b.cy += ((b.cy - g.cy) / d) * 1;
        } else {
          const e = 2;
          const gx = hole.coastDist(b.cx + e, b.cy) - hole.coastDist(b.cx - e, b.cy);
          const gy = hole.coastDist(b.cx, b.cy + e) - hole.coastDist(b.cx, b.cy - e);
          const l = Math.hypot(gx, gy) || 1;
          b.cx += (gx / l) * 1.5;
          b.cy += (gy / l) * 1.5;
        }
      }
      if (nearEdge() || onGreen(bunkerPoints(b, 1.1))) return null;
    }
    return b;
  }).filter(Boolean);
  hitCtx.lineWidth = 6;
  const sizeOf = (b) => {
    let k = 1.4;
    while (k > 0.8 && !clearOf(bunkerPoints(b, k))) k -= 0.05;
    return bunkerPoints(b, k);
  };
  // No two bunkers run into each other: there's always a strip of turf you could walk between them. The later one's moved off, if
  // there's room for it there; if there isn't, both are made smaller; and if that's no good, it goes.
  const TURF = 4.5;
  const gap = (P, Q) => {
    let d = Infinity;
    for (const [A, B] of [[P, Q], [Q, P]])
      for (const [x, y] of A) {
        let inn = false;
        for (let i = 0, j = B.length - 1; i < B.length; j = i++) {
          d = Math.min(d, distToSegment(x, y, B[j][0], B[j][1], B[i][0], B[i][1]));
          if (B[i][1] > y !== B[j][1] > y && x < ((B[j][0] - B[i][0]) * (y - B[i][1])) / (B[j][1] - B[i][1]) + B[i][0]) inn = !inn;
        }
        if (inn) return -1;
      }
    return d;
  };
  const edges = [];
  const laid = [];
  for (const b of hole.bunkers) {
    let P = sizeOf(b);
    let ok = true;
    for (let n = 0; n < 60; n++) {
      const j = edges.findIndex((Q) => gap(P, Q) < TURF);
      ok = j < 0;
      if (ok) break;
      const o = laid[j];
      const l = Math.hypot(b.cx - o.cx, b.cy - o.cy) || 1;
      const was = [b.cx, b.cy];
      if (n < 26 && !hole.coastDist) {
        b.cx += (b.cx - o.cx || 1) / l;
        b.cy += (b.cy - o.cy) / l;
        if (onGreen(bunkerPoints(b, 1.1)) || !clearOf(bunkerPoints(b, 1))) [b.cx, b.cy] = was;
      }
      if (b.cx === was[0] && b.cy === was[1]) {
        for (const q of [b, o]) if (Math.min(q.rx, q.ry) > 2.6) [q.rx, q.ry] = [q.rx * 0.95, q.ry * 0.95];
        edges[j] = sizeOf(o);
      }
      P = sizeOf(b);
    }
    if (!ok && edges.some((Q) => gap(P, Q) < TURF * 0.6)) continue;
    laid.push(b);
    edges.push(P);
  }
  hole.bunkers = laid;
  hole.bunkerPaths = edges.map((P) => smoothClosedPath(P));
  const t = def.tee;
  hole.teePath = new Path2D();
  hole.teePath.roundRect(t.x - t.w / 2, t.y - t.h / 2, t.w, t.h, 2.5);
  hole.teePath.bb = [t.x - t.w / 2, t.y - t.h / 2, t.x + t.w / 2, t.y + t.h / 2];
  hole.length = Math.round(polylineLength(def.centerline));
  const g = def.green;
  const r = Math.max(g.rx, g.ry) + 8;
  hole.greenBox = { x: g.cx - r, y: g.cy - r, w: r * 2, h: r * 2 };
  hole.bridges = (def.bridges || []).map((b) => spanOf(hole, b)).filter(Boolean);
  const C = LANDS[def.land];
  hole.landmark = landmarkOf(hole);
  if (C?.trees) {
    hole.trees = generateTrees(hole).map((t) => dress(t, hole));
    hole.scrub = undergrowth(hole, (x, y, r) => openGround(hole, x, y, r), hole.trees);
    // (a building's grounds: nothing wild in them, and its own beds and trees)
    if (hole.landmark) {
      hole.scrub = hole.scrub.filter((t) => !kept(hole, t.x, t.y)).concat(planting(hole));
      hole.trees = hole.trees.filter((t) => !kept(hole, t.x, t.y, 2));
    }
  } else if (def.land) Object.assign(hole, plant(hole, (x, y, r) => openGround(hole, x, y, r)));
  else hole.trees = generateTrees(hole);
  cache.set(key, hole);
  return hole;
}

/** A bridge from a rough idea of one: where the water really begins and ends under it. */
function spanOf(hole, { at: [x, y], dir: [dx, dy], kind }) {
  const wet = (k) => hole.waterPaths.some((p) => nearBox(p, x + dx * k, y + dy * k) && hitCtx.isPointInPath(p, x + dx * k, y + dy * k));
  let best = null;
  for (let k = -60, from = null; k <= 60; k += 0.5) {
    const w = wet(k);
    if (w && from == null) from = k;
    if (!w && from != null) {
      const mid = (from + k) / 2;
      if (!best || Math.abs(mid) < Math.abs(best.mid)) best = { mid, len: k - from };
      from = null;
    }
  }
  if (!best || best.len > 62) return null;
  return { x: x + dx * best.mid, y: y + dy * best.mid, dx, dy, len: best.len + (kind === 'wood' ? 2.4 : 4), kind };
}

/** Is (x, y) under a grandstand, or within pad of one? (Its front middle is at x, y; it goes back from there, a row every 0.85 yd.) */
export function inStand(hole, x, y, pad = 0) {
  for (const s of hole.stands?.list || []) {
    const dx = x - s.x;
    const dy = y - s.y;
    const back = -(dx * s.fx + dy * s.fy);
    const along = Math.abs(dx * s.fy - dy * s.fx);
    if (back > -pad && back < s.rows * 0.85 + 2 + pad && along < s.len / 2 + pad) return true;
  }
  return false;
}

/**
 * On the property, a fairway stays well back from the cliffs and the sea: where an edge would come within
 * 16 yd of the shore it's narrowed (to no less than 7 yd either side), then moved inland.
 */
function keepOffCliffs(line, widths, hole) {
  const bad = (x, y) => hole.coastDist(x, y) < 16 || hole.world(x, y).cliff > 0.01;
  // (every few yards along it, not just at its corners)
  for (let i = 0; i < line.length - 1; i++) {
    const l = dist(line[i][0], line[i][1], line[i + 1][0], line[i + 1][1]);
    if (l > 7) {
      line.splice(i + 1, 0, [(line[i][0] + line[i + 1][0]) / 2, (line[i][1] + line[i + 1][1]) / 2]);
      widths.splice(i + 1, 0, (widths[i] + widths[i + 1]) / 2);
      i--;
    }
  }
  // where the middle itself is too near the edge, that part of the fairway goes (it's rough there)
  const keep = line.map(([x, y], i) => !bad(x, y) && hole.coastDist(x, y) > widths[i] * 0.6 + 16);
  let best = [0, -1];
  for (let i = 0, st = -1; i <= line.length; i++) {
    if (i < line.length && keep[i]) {
      if (st < 0) st = i;
    } else if (st >= 0) {
      if (i - st > best[1] - best[0] + 1) best = [st, i - 1];
      st = -1;
    }
  }
  if (best[1] - best[0] < 1) return false;
  line.splice(best[1] + 1);
  widths.splice(best[1] + 1);
  line.splice(0, best[0]);
  widths.splice(0, best[0]);
  // and where an edge would reach it, narrower (to no less than 7 yd either side), then a little inland
  for (let i = 0; i < line.length; i++) {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / l;
    const ny = (b[0] - a[0]) / l;
    for (const sd of [-1, 1]) {
      for (let n = 0; n < 24; n++) {
        const w = widths[i] * 1.35 + 4;
        if (!bad(line[i][0] + sd * nx * w, line[i][1] + sd * ny * w)) break;
        if (widths[i] > 7) widths[i] -= 1;
        else if (n < 18) {
          line[i][0] -= sd * nx * 0.5;
          line[i][1] -= sd * ny * 0.5;
        }
      }
    }
  }
  return true;
}

// (the most a 3.4 yd stroke reaches past its path: half its width times the canvas's miter limit of 10)
const FRINGE_PAD = 17;
export function surfaceAt(hole, x, y) {
  const { w, h } = hole.bounds;
  // (the sea is a hazard wherever it is, in bounds or out)
  if (hole.oceanPath && hole.coastDist(x, y) < 8 && hitCtx.isPointInPath(hole.oceanPath, x, y)) return 'water';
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
  return hole.rim && !inRim(hole, x, y) ? 'waste' : 'rough';
}

/** In the desert there's grass only so far round the fairways, greens and tee. */
function inRim(hole, x, y) {
  const { fairway, green, tee } = hole.rim;
  const by = (p, yd) => {
    if (!nearBox(p, x, y, yd)) return false;
    hitCtx.lineWidth = yd * 2;
    return hitCtx.isPointInStroke(p, x, y);
  };
  hitCtx.lineJoin = 'round';
  const yes = hole.fairwayPaths.some((p) => by(p, fairway)) || by(hole.greenPath, green) || by(hole.teePath, tee);
  hitCtx.lineJoin = 'miter';
  return yes;
}

/** Room for a plant or a rock r yards across: off the grass that's mown (or, in the desert, watered), and out of the hazards. */
export function openGround(hole, x, y, r) {
  const { w, h } = hole.bounds;
  if (hole.stands && inStand(hole, x, y, r + 1)) return false;
  if (hides(hole, x, y, r)) return false;
  if (x < -30 || y < -30 || x > w + 30 || y > h + 30) return true;
  if (hole.rim && inRim(hole, x, y)) return false;
  if (dist(x, y, hole.tee.x, hole.tee.y) < 9 + r) return false;
  hitCtx.lineWidth = r * 2 + (hole.rim ? 1 : 5);
  hitCtx.lineJoin = 'round';
  const hit = [...hole.fairwayPaths, hole.greenPath, ...hole.waterPaths, ...hole.bunkerPaths].some((p) => nearBox(p, x, y, r + 5) && (hitCtx.isPointInPath(p, x, y) || hitCtx.isPointInStroke(p, x, y)));
  hitCtx.lineJoin = 'miter';
  return !hit;
}

/**
 * openGround for a great many places at once (the gallery): drawn as a little map, half a yard to the dot, and looked up on it.
 * Gives (x, y) => is it open?
 */
export function openMap(hole, r) {
  const S = 2;
  const PAD = 30;
  const { w, h } = hole.bounds;
  const c = document.createElement('canvas');
  const W = (c.width = Math.ceil((w + PAD * 2) * S));
  const D = (c.height = Math.ceil((h + PAD * 2) * S));
  const g = c.getContext('2d', { willReadFrequently: true });
  g.setTransform(S, 0, 0, S, PAD * S, PAD * S);
  g.lineJoin = 'round';
  const mark = (p, wide, fill) => {
    g.lineWidth = wide;
    g.stroke(p);
    if (fill) g.fill(p);
  };
  for (const p of [...hole.fairwayPaths, hole.greenPath, ...hole.waterPaths, ...hole.bunkerPaths]) mark(p, r * 2 + (hole.rim ? 1 : 5), true);
  if (hole.rim) {
    const { fairway, green, tee } = hole.rim;
    for (const p of hole.fairwayPaths) mark(p, fairway * 2, true);
    mark(hole.greenPath, green * 2, true);
    mark(hole.teePath, tee * 2, true);
  }
  g.beginPath();
  g.arc(hole.tee.x, hole.tee.y, 9 + r, 0, 7);
  g.fill();
  const px = g.getImageData(0, 0, W, D).data;
  return (x, y) => {
    const a = Math.floor((x + PAD) * S);
    const b = Math.floor((y + PAD) * S);
    return a < 0 || b < 0 || a >= W || b >= D || px[(b * W + a) * 4 + 3] < 40;
  };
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
  if (hole.rim) return 'rough'; // (what grass there is, is watered and cut)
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
  waste: 'Desert',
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
  // (how thick the trees are in this country; in some, in groves with open ground between)
  const C = LANDS[hole.land];
  const wood = C?.wood ?? 1;
  const thick = (x, y) => (C?.grove ? Math.min(1, Math.max(0, (valueNoise(x / 38, y / 38, hole.seed + 19) - 0.42) * 5)) * (wood + 0.35) : wood);

  const fits = (x, y, r, inside) => {
    if (hides(hole, x, y, r)) return false;
    if (C) {
      if (rnd() > thick(x, y)) return false;
      if (inStand(hole, x, y, r + 1.5)) return false;
      if (!inside) for (const p of hole.waterPaths) if (nearBox(p, x, y, r) && (hitCtx.isPointInPath(p, x, y) || hitCtx.isPointInPath(p, x + r, y) || hitCtx.isPointInPath(p, x - r, y) || hitCtx.isPointInPath(p, x, y + r) || hitCtx.isPointInPath(p, x, y - r))) return false;
      for (const b of hole.bridges) if (dist(x, y, b.x, b.y) < b.len / 2 + 4 + r) return false;
    }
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

  // (on the property: not in the sea, on a cliff or a beach; few, and low, on the windswept bluffs; and
  // nearly all firs, spruces and pines, with alders and maples along the water)
  const shore = (x, y) => (hole.world ? hole.world(x, y) : null);
  const add = (x, y, r) => {
    const W = shore(x, y);
    if (W) {
      if (W.sea || W.cliff > 0.05 || W.beach > 0.2 || W.d < 14) return;
      if (rnd() < W.coastal * 0.55 + (W.d < 30 ? 0.3 : 0)) return;
      const low = 1 - 0.5 * W.coastal;
      trees.push({ x, y, r: r * (1 - 0.15 * W.coastal), h: (r * 2.3 + 4 + rnd() * 5) * low, v: Math.floor(rnd() * 8), rot: rnd() * Math.PI * 2, pine: rnd() < (W.bank > 0.3 ? 0.45 : 0.88) });
      return;
    }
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
    const density = Math.min(1, Math.max(0.12, (d - hole.clear) / 32));
    if (rnd() > density * 0.68) continue;
    const r = 3.8 + rnd() * 4.2;
    if (fits(x, y, r, true)) add(x, y, r);
  }
  // Stands that frame the hole: clumps of three to seven trees just beyond the rough, every 30–55 yd down
  // each side (now one side, now the other, now both), so the fairway is lined, not set in an empty field.
  if (!hole.range) {
    const line = hole.centerline;
    const segs = [];
    let L = 0;
    for (let i = 1; i < line.length; i++) {
      const l = dist(line[i - 1][0], line[i - 1][1], line[i][0], line[i][1]);
      segs.push([line[i - 1], line[i], L, l]);
      L += l;
    }
    const at = (s0) => {
      const sg = segs.find((q) => s0 <= q[2] + q[3]) || segs[segs.length - 1];
      const t = Math.min(1, (s0 - sg[2]) / (sg[3] || 1));
      const [a, b] = sg;
      const ux = (b[0] - a[0]) / (sg[3] || 1);
      const uy = (b[1] - a[1]) / (sg[3] || 1);
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, -uy, ux];
    };
    for (let s0 = 30 + rnd() * 20; s0 < L - 25; s0 += 30 + rnd() * 25) {
      for (const side of [-1, 1]) {
        if (rnd() < 0.3) continue;
        const [px, py, nx, ny] = at(s0);
        const d0 = hole.clear + 4 + rnd() * 12;
        const cx = px + nx * side * d0;
        const cy = py + ny * side * d0;
        const n = 3 + Math.floor(rnd() * 5);
        for (let k = 0; k < n * 2 && k < 14; k++) {
          const a = rnd() * Math.PI * 2;
          const rr = 2 + rnd() * 9;
          const x = cx + Math.cos(a) * rr + nx * side * rnd() * 4;
          const y = cy + Math.sin(a) * rr + ny * side * rnd() * 4;
          const r = 3.2 + rnd() * 3.6;
          if (x < 2 || y < 2 || x > w - 2 || y > h - 2) continue;
          if (fits(x, y, r, true)) add(x, y, r);
        }
      }
    }
  }
  trees.sort((a, b) => a.y - b.y);
  return trees;
}
