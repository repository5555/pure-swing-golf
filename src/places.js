// Where the landmarks stand (landmarks.js makes them): beyond the green on a course's best-known holes.
import { DESIGNS } from './courses.js';

/** Where they are: course: [which, [hole, yards past the green, yards across from the line]…, how it's made]. */
const PLACED = {
  // (a clubhouse, mostly, and a few things that were there before the golf was)
  bellecygne: ['chateau', [17, 98, 0], [18, 118, -14]],
  fetlock: ['stable', [9, 92, 20], [5, 80, -36]],
  cider: ['barn', [18, 92, -40]],
  prairie: ['barn', [18, 120, 50], { tint: '#8d4a34', top: '#a6a29a' }],
  skellan: ['lighthouse', [18, 96, -40]],
  valcigale: ['villa', [18, 96, 20], [9, 94, -30], { wall: 'rubble', tint: '#e9d6b0', top: '#dba88a', trim: '#eee0c2', shut: '#8c9a86', cell: 0, tower: false }],
  quailvine: ['villa', [18, 98, -34], [9, 94, -30], { wall: 'rubble', tint: '#dcc59c', top: '#c99680', trim: '#e8d8b6', wood: '#5a3a28' }],
  olivar: ['villa', [18, 98, 34], { tint: '#f8f3e8', top: '#dca284', trim: '#e4d2b0', wood: '#7a5a3c' }],
  sombra: ['villa', [18, 94, 24], { tint: '#f7f0e2', top: '#d69a80', trim: '#e9dcc4', wood: '#5a3c2a' }],
  luna: ['villa', [18, 98, 34], { tint: '#efdfc2', top: '#deb094', trim: '#dcc6a0', wood: '#7a5a42' }],
  millrace: ['club', [18, 98, -26], { top: '#666d75' }],
  pecan: ['club', [18, 98, 32], { wall: 'brick', tint: '#b8664c', top: '#77736c', shut: '#26362e', stack: '#a05844' }],
  limpkin: ['club', [18, 100, 34], { tint: '#f6efd9', roof: 'seam', top: '#a3b0ae', shut: '#5f7f78', stack: '#d9cdb4' }],
  tarn: ['lodge', [18, 96, -36], {}],
  raven: ['lodge', [18, 100, 30], { tint: '#c69a72', boards: '#a98562', top: '#98a09a', stone: '#cfd0cb' }],
  fogmantle: ['lodge', [18, 84, -24], { tint: '#cf8c62', boards: '#b87a56', top: '#9a9782' }],
  corrie: ['manor', [18, 100, 30]],
  wex: ['club', [18, 104, 34], { wall: 'brick', tint: '#a9604a', top: '#5f656c', shut: '#1f2a24' }],
  ever: ['club', [18, 104, -34], { top: '#5d6660', shut: '#2f5a44' }],
  ironwharf: ['club', [18, 100, 34], { tint: '#dfe3e2', top: '#4f5860', shut: '#2b3a48' }],
  jade: ['lodge', [18, 104, 34], { tint: '#d8bd96', boards: '#b89a76', top: '#8f989c', stone: '#dcdad2' }],
};

/** What kind of building a course has, if any. */
export const kindOn = (land) => PLACED[land]?.[0];

/** The one on this hole: { kind, x, y, r, facing } or null. Worked out before the trees go in, so they leave it a gap to be seen through. */
export function landmarkOf(hole) {
  const L = PLACED[hole.land];
  const D = DESIGNS[hole.land];
  if (!L || !D || hole.range) return null;
  const n = D.holes.findIndex((h) => h[0] === hole.name) + 1;
  const at = L.find((q) => Array.isArray(q) && q[0] === n);
  if (!at) return null;
  const cl = hole.centerline;
  const [[x0, y0], [x1, y1]] = [cl.length > 2 || hole.par > 3 ? cl.at(-2) : cl[0], cl.at(-1)];
  const l = Math.hypot(x1 - x0, y1 - y0) || 1;
  const [fx, fy] = [(x1 - x0) / l, (y1 - y0) / l];
  const r = { chateau: 36, barn: 19, stable: 23, villa: 27, club: 28, lodge: 27, manor: 26, lighthouse: 16 }[L[0]];
  // (somewhere dry; over the other side, or further off, if it has to be)
  for (const [dx, k] of [[0, 1], [0, -1], [30, 1], [30, -1], [60, 1], [60, -1]]) {
    const [b, a] = [at[1] + dx, at[2] * k];
    const [x, y] = [hole.green.cx + fx * b - fy * a, hole.green.cy + fy * b + fx * a];
    const wet = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([p, q]) => {
      const W = hole.world?.(x + p * r * 0.8, y + q * r * 0.8);
      return W && (W.sea || W.h < 1 || W.cliff > 0.05);
    });
    const stream = (q) => q.line.some(([a, b]) => Math.hypot(a - x, b - y) < r + q.hw + 8);
    if (wet || (hole.water || []).some((p) => p.line ? stream(p) : p.rx && Math.hypot(p.cx - x, p.cy - y) < Math.max(p.rx, p.ry) + r)) continue;
    return { kind: L[0], more: L.find((q) => q && !Array.isArray(q) && typeof q === 'object'), x, y, r, facing: Math.atan2(-fx, -fy) + (a ? Math.sign(a) * 0.35 : 0) };
  }
  return null;
}
/** Does (x, y) stand on it, or right in front of it as it's seen from the green? */
export function hides(hole, x, y, r = 0) {
  const m = hole.landmark;
  if (!m) return false;
  if (Math.hypot(x - m.x, y - m.y) < m.r + 5 + r) return true;
  const [dx, dy] = [m.x - hole.green.cx, m.y - hole.green.cy];
  const l = Math.hypot(dx, dy);
  const [u, v] = [((x - hole.green.cx) * dx + (y - hole.green.cy) * dy) / l, Math.abs((x - hole.green.cx) * dy - (y - hole.green.cy) * dx) / l];
  return u > 0 && u < l && v < m.r * 0.8 + 3;
}
