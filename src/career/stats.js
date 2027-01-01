// Everybody's figures: greens hit, fairways, putts and the rest, counted up for a season and for a career. Holes you play are counted as
// they happen (see holeCard in main.js); a round nobody saw is made up to suit what he shot and what he's good at.
import { clamp } from '../util.js';

/** What's counted, in the order it's kept in. */
const KEYS = ['rd', 'ho', 'tp', 'fh', 'fo', 'gr', 'pu', 'p1', 'p3', 'um', 'uo', 'bm', 'bo', 'ea', 'bi', 'bg', 'db', 'ac', 'dy', 'dn', 'lo'];
const AT = Object.fromEntries(KEYS.map((k, i) => [k, i]));
const LO = AT.lo;
const blank = () => KEYS.map((_, i) => (i === LO ? 99 : 0));
/** o.x, with these added to it. (x: the lot of them, in a list, so it's small when it's saved) */
export function count(o, x) {
  const t = (o.x ||= blank());
  for (let i = 0; i < KEYS.length; i++) t[i] = i === LO ? Math.min(t[i], x[i]) : t[i] + x[i];
}
const bell = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.2832 * r());
/** s: his skills (in the order of IDS in world.js); rounds: what he shot, to par; each of this many holes. */
export function makeUp(s, rounds, holes, r) {
  const x = blank();
  const N = rounds.length * holes;
  if (!N) return x;
  const [power, strike, steady, , , craft, short, putt, read] = s;
  const some = (v) => Math.max(0, Math.floor(v + r()));
  const D = rounds.reduce((a, b) => a + b, 0);
  const wob = () => bell(r) / Math.sqrt(N);
  // what was made of the holes
  const ea = some(N * clamp(0.004 + (power - 70) * 0.00018, 0.0008, 0.011));
  const db = some(N * clamp(0.014 + (D / N) * 0.07 - (steady - 72) * 0.0005, 0.002, 0.16));
  let bi = some(N * clamp(0.198 - (D / N) * 0.42 + wob() * 0.3, 0.015, 0.42));
  let bg = D + bi + 2 * ea - db * 2;
  if (bg < 0) {
    bi -= bg;
    bg = 0;
  }
  const over = bg + db;
  if (over + bi + ea > N) bi = Math.max(0, N - over - ea);
  // greens, and getting up and down when he'd missed one
  let gr = clamp(some(N * clamp(0.655 + (strike - 73) * 0.0042 + (steady - 73) * 0.0012 - (D / N) * 0.34 + wob() * 0.4, 0.12, 0.88)), Math.min(N, bi + ea), N);
  const p3 = Math.min(over, some(gr * clamp(0.034 - (putt - 73) * 0.0009 - (read - 73) * 0.0004, 0.008, 0.16)));
  const save = clamp(0.59 + (short - 73) * 0.005 + (craft - 73) * 0.0015, 0.14, 0.78);
  // (the two have to come to what he shot)
  const fit = (q) => Math.round((N - over + p3 - q * N) / (1 - q));
  gr = clamp(gr, Math.max(0, fit(Math.min(0.9, save + 0.16))), Math.max(0, fit(Math.max(0.04, save - 0.16))));
  gr = clamp(gr, 0, N);
  const uo = N - gr;
  const um = clamp(N - over - (gr - p3), 0, uo);
  const fo = Math.round((N * 14) / 18);
  const bo = Math.min(uo, some(uo * 0.27));
  const ac = r() < N * 0.00009 ? 1 : 0;
  Object.entries({
    rd: rounds.length, ho: N, tp: D, fh: clamp(some(fo * clamp(0.6 + (steady - 73) * 0.006 - (power - 73) * 0.0028 + wob() * 0.4, 0.2, 0.9)), 0, fo), fo, gr, uo, um, bo, bm: Math.min(bo, some(bo * clamp(save - 0.08, 0.08, 0.75))),
    pu: Math.max(N - um, 2 * gr - bi - ea + p3 + Math.round(um * 0.93) + (uo - um) * 2), p1: Math.min(N, bi + Math.round(um * 0.9)), p3, ea, bi, bg, db, ac,
    dn: rounds.length * (holes > 9 ? 2 : 1), dy: Math.round(rounds.length * (holes > 9 ? 2 : 1) * (254 + (power - 50) * 0.78 + bell(r) * 3)), lo: holes > 9 ? Math.min(...rounds) : 99,
  }).forEach(([k, v]) => (x[AT[k]] = v));
  return x;
}
/** One hole. h: what really happened on it ({ f: on the fairway?, g: on in time?, p: putts, d: yards off the tee, s: 1 in the sand by the green, 2 and got out of it }), or null to make it up. */
export function oneHole(score, par, h, s, r) {
  const x = blank();
  const d = score - par;
  const put = (k, v) => (x[AT[k]] += +v);
  if (!h) {
    const on = d < 0 ? r() < 0.97 : d === 0 ? r() < 0.8 : r() < 0.22;
    h = { g: on, p: on ? clamp(2 + d, 1, 4) : d <= 0 ? 1 : 2, f: par > 3 ? r() < clamp(0.62 + (s[2] - 73) * 0.006 - Math.max(0, d) * 0.1, 0.15, 0.9) : null, d: par > 3 && r() < 0.4 ? 254 + (s[0] - 50) * 0.78 + bell(r) * 9 : 0, s: !on && r() < 0.25 ? (d <= 0 ? 2 : 1) : 0 };
  }
  put('ho', 1);
  put('tp', d);
  if (h.f != null) put('fo', 1), put('fh', h.f ? 1 : 0);
  if (h.g) put('gr', 1);
  else put('uo', 1), put('um', d <= 0 ? 1 : 0);
  put('pu', h.p);
  if (h.p === 1) put('p1', 1);
  if (h.p > 2) put('p3', 1);
  if (h.s) put('bo', 1), put('bm', h.s > 1 ? 1 : 0);
  if (h.d) put('dn', 1), put('dy', Math.round(h.d));
  if (score === 1) put('ac', 1);
  else if (d <= -2) put('ea', 1);
  if (d === -1) put('bi', 1);
  if (d === 1) put('bg', 1);
  if (d > 1) put('db', 1);
  return x;
}
/** …and that's a round of them: what it came to, over how many. */
export function endRound(x, total, holes) {
  x[AT.rd] += 1;
  if (holes > 9) x[LO] = Math.min(x[LO], total);
}
export const none = blank;

const pct = (a, b) => (x) => (x[AT[b]] ? (100 * x[AT[a]]) / x[AT[b]] : null);
const per = (...k) => (x) => (x[AT.ho] ? (18 * k.reduce((t, q) => t + x[AT[q]], 0)) / x[AT.ho] : null);
const P = (v) => `${v.toFixed(1)}%`;
const N1 = (v) => v.toFixed(1);
/** What's shown of them. of: the figure (null if there's nothing to go on); up: is more of it better? */
export const STATS = [
  { id: 'avg', name: 'Scoring Average', of: (x) => (x[AT.ho] ? 72 + (18 * x[AT.tp]) / x[AT.ho] : null), as: (v) => v.toFixed(2), up: false },
  { id: 'gir', name: 'Greens in Regulation', of: pct('gr', 'ho'), as: P, up: true },
  { id: 'fir', name: 'Fairways Hit', of: pct('fh', 'fo'), as: P, up: true },
  { id: 'dist', name: 'Driving Distance', of: (x) => (x[AT.dn] ? x[AT.dy] / x[AT.dn] : null), as: (v) => `${v.toFixed(0)} yd`, up: true },
  { id: 'putts', name: 'Putts per Round', of: per('pu'), as: N1, up: false },
  { id: 'one', name: 'One-Putts', of: pct('p1', 'ho'), as: P, up: true },
  { id: 'three', name: 'Three-Putts', of: pct('p3', 'ho'), as: P, up: false },
  { id: 'scr', name: 'Up and Downs', of: pct('um', 'uo'), as: P, up: true },
  { id: 'sand', name: 'Sand Saves', of: pct('bm', 'bo'), as: P, up: true },
  { id: 'bird', name: 'Birdies per Round', of: per('bi'), as: (v) => v.toFixed(2), up: true },
  { id: 'bog', name: 'Bogeys or Worse per Round', of: per('bg', 'db'), as: (v) => v.toFixed(2), up: false },
];
/** The plain counts. */
export const COUNTS = [['Rounds', 'rd'], ['Birdies', 'bi'], ['Eagles', 'ea'], ['Holes in One', 'ac'], ['Bogeys', 'bg'], ['Doubles or Worse', 'db'], ['Low Round', 'lo']];
export const plain = (x, k) => (!x ? '–' : k === 'lo' ? (x[LO] > 90 ? '–' : x[LO] === 0 ? 'E' : x[LO] < 0 ? `−${-x[LO]}` : `+${x[LO]}`) : x[AT[k]].toLocaleString('en-US'));
/** Everybody in the list who's played enough, best first: [[player, figure], …]. key: 'S' this season, 'K' all told. */
export function leaders(list, st, key = 'S') {
  const most = Math.max(0, ...list.map((p) => p[key].x?.[AT.ho] || 0));
  return list
    .filter((p) => p[key].x?.[AT.ho] && p[key].x[AT.ho] >= Math.min(most * 0.35, 900))
    .map((p) => [p, st.of(p[key].x)])
    .filter((q) => q[1] != null)
    .sort((a, b) => (st.up ? b[1] - a[1] : a[1] - b[1]));
}
