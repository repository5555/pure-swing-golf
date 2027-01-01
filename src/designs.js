// How a hole is drawn up from a line of plain words. Each course (see courses.js) gives its eighteen as
//   [name, par, yards, which way it goes, what's on it]
// and its own style: how wide, how big the greens and how much they break, what the sand's like, what holds the ponds in. This turns
// each into the same kind of plan the first three courses were drawn in by hand, which course.js sets out on the ground.
//
// Which way it goes: S straight; L30 / R30 a dogleg that many degrees left or right; LR25 / RL25 one way and then the other.
// What's on it:
//   pondL pondR   a pond up against that side of the green          front       a pond across the front of the green
//   capeL capeR   a lake on the inside of the corner                lakeL lakeR water all the way down that side, and by the green
//   runL runR     a long narrow pond beside the fairway             carry       (par 3) nothing but water from tee to green
//   island        the green out in a lake, with a footbridge        creek@260   a creek across at 260 yards (creek@g: just short of the green)
//   seaL70 seaR70 seaT50   the shore that far off the line          wasteL wasteR   a long stretch of sand down that side
//   split         two fairways with trouble between them            drive       you might get there from the tee
//   tight wide    the fairway        big small shallow deep tier    the green   b0 … b9   how many bunkers
//   up3 dn4       the land rises or falls that many in a hundred    hi8         the tee stands that high
//   beds          flowers banked up behind the green                stand       where the grandstands go      stadium   stands all round it
//   bridge        a stone bridge over the creek or the pond
import { mulberry32 } from './util.js';

const SAND = {
  flash: [6, 8, 3.7, 4.6],
  big: [8, 11.5, 5, 6.6],
  ragged: [7, 11, 4.6, 7],
  pot: [3.9, 4.7, 3.3, 3.8],
};

/** The plans of a course's eighteen. */
export const draw = (C) => C.holes.map((H, i) => plan(C, H, i));

function plan(C, [name, par, yds, way, words = ''], i) {
  const S = C.style;
  const seed = C.seed + i * 7;
  const rnd = mulberry32(seed * 31 + 7);
  const between = (a, b) => a + (b - a) * rnd();
  const W = words.split(' ').filter(Boolean);
  const has = (w) => W.includes(w);
  const num = (k) => {
    const q = W.find((w) => w.startsWith(k) && /^-?[\d.]+$/.test(w.slice(k.length)));
    return q ? +q.slice(k.length) : null;
  };
  const side = (k) => (has(k + 'L') ? -1 : has(k + 'R') ? 1 : 0);

  // ── the line of play ──
  const L = yds + 1;
  const bend = (+way.replace(/\D/g, '') || 0) * (Math.PI / 180) * (/^[LR]\d/.test(way) ? 1.45 : 1.25);
  const turns = [];
  const first = par === 5 ? Math.min(275, yds * 0.52) : Math.min(262, Math.max(205, yds * 0.6));
  if (way[0] !== 'S' && par > 3) {
    const one = way[0] === 'L' ? -1 : 1;
    turns.push([first, bend * one]);
    if (way[1] === 'L' || way[1] === 'R') turns.push([Math.min(yds - 95, first + Math.max(110, (yds - first) * 0.5)), bend * -one * 1.1]);
  } else if (par > 3) turns.push([first * 0.8, between(-0.05, 0.05)], [first * 1.3, between(-0.06, 0.06)]);
  // (each corner taken over sixty yards, not at a point)
  const steps = [];
  for (const [s, a] of turns) for (const k of [-30, 0, 30]) steps.push([s + k, a / 3]);
  const line = [[0, 0]];
  const legs = []; // [from, which way]
  let x = 0;
  let y = 0;
  let s0 = 0;
  let a = 0;
  for (const [s, da] of [...steps.filter(([s]) => s < L - 30), [L, 0]]) {
    legs.push([s0, a]);
    x += Math.sin(a) * (s - s0);
    y -= Math.cos(a) * (s - s0);
    line.push([x, y]);
    s0 = s;
    a += da;
  }
  const whole = Math.atan2(x, -y); // (course.js turns the hole till the pin's straight up)
  const lean = (s) => legs.filter((l) => l[0] <= s).pop()[1] - whole;

  // ── the green ──
  let [rx, ry] = S.green || [15, 13];
  const k = has('big') ? 1.24 : has('small') ? 0.8 : between(0.94, 1.08);
  rx *= k;
  ry *= k;
  if (has('shallow')) [rx, ry] = [rx * 1.28, ry * 0.78];
  if (has('deep')) [rx, ry] = [rx * 0.82, ry * 1.32];
  const br = (S.break ?? 1) * between(0.85, 1.15);
  const green = { rx, ry, rot: between(-0.35, 0.35) + lean(L) * 0.5, slope: { x: between(0.16, 0.3) * (rnd() < 0.5 ? -1 : 1) * br, y: between(0.18, 0.3) * br } };
  if (has('tier')) green.tier = { rise: 0.5, at: between(1, 3.5) };
  const pinAt = [between(-0.42, 0.42) * rx, between(-0.35, 0.4) * ry];

  // ── water ──
  const wall = S.wall ?? null;
  const wide = (S.fw || 19) * (has('tight') ? 0.74 : has('wide') ? 1.35 : 1);
  const ponds = [];
  const wet = new Set(); // which sides of the green have water by them
  const pond = (s, o, prx, pry, more = {}) => ponds.push([s, o, prx, pry, lean(s), { wall, ...more }]);
  let to = L - ry - 4; // where the fairway gives out
  if (side('pond')) {
    const d = side('pond');
    wet.add(d);
    const r = between(15, 20);
    pond(L - between(2, 9), d * (rx + 6 + r), r, between(24, 32));
  }
  if (side('lake')) {
    const d = side('lake');
    wet.add(d);
    const r = between(30, 38);
    const from = par === 3 ? 34 : Math.max(150, yds - 270);
    pond((from + L + 6) / 2, d * (Math.max(rx + 7, wide + 7) + r), r, (L + 12 - from) / 2);
  }
  if (side('cape')) {
    const d = side('cape');
    const r = between(24, 32);
    pond(first - 12, d * (wide + 7 + r), r, between(62, 78));
  }
  if (side('run')) pond(first + between(-10, 30), side('run') * (wide + 17), 9.5, between(54, 74));
  if (has('front')) {
    const r = between(12, 15);
    pond(L + 3 - ry - 6.5 - r, between(-5, 5), between(27, 36), r);
    to = L - ry - r * 2 - 18;
    wet.add(0);
  }
  if (has('carry')) {
    const end = L + 3 - ry - 6;
    const from = 34;
    pond((from + end) / 2, between(-4, 4), between(34, 44), (end - from) / 2);
    wet.add(0);
  }
  if (has('island')) {
    const r = ry + 30;
    pond(L + 1, 0, rx + 34, par === 3 ? Math.min(r + 8, (L - 30) / 1.15) : r, { island: 5.5 });
    for (const q of [-1, 0, 1, 2]) wet.add(q);
    to = L - r - 12;
  }
  const creeks = [];
  for (const w of W.filter((q) => q.startsWith('creek@'))) {
    const at = w.slice(6) === 'g' ? L - ry - 11 : +w.slice(6);
    creeks.push({ s: at, turn: between(-0.22, 0.22), wide: between(5.5, 7.5), seed: seed + creeks.length, bridges: has('bridge') ? [-1, 1].slice(rnd() < 0.5 ? 0 : 1, 2).concat(par === 3 ? [-1] : []).map((d) => d * (par === 3 ? rx + 13 : wide + 9)) : [] });
  }
  const sea = W.map((w) => /^sea([LRT])(\d+)$/.exec(w)).find(Boolean);

  // ── the fairway ──
  const from = par === 3 ? 0 : has('drive') ? Math.min(110, yds * 0.34) : yds < 365 ? 145 : 168;
  let fairways;
  if (par === 3) {
    const n = has('carry') || has('island') || has('front') || creeks.length ? 12 : between(22, 34);
    fairways = [{ s: [L - ry - n, L - ry - 3], widths: [rx * 0.55, rx * 0.8] }];
  } else if (has('split')) {
    const b = first + 52;
    fairways = [
      { s: [b - 4, to], widths: [wide * 1.1, wide, wide * 0.72] },
      { s: [from + 12, b], o: -wide * 1.35, widths: [wide * 0.5, wide * 0.66, wide * 0.6, wide * 0.5] },
      { s: [from + 12, b], o: wide * 1.35, widths: [wide * 0.5, wide * 0.66, wide * 0.6, wide * 0.5] },
    ];
  } else fairways = [{ s: [from, to], widths: [wide * 0.74, wide, wide * between(0.95, 1.1), wide * between(0.9, 1.05), wide * 0.94, wide * 0.7] }];

  // ── sand ──
  const kind = S.sand || 'flash';
  const size = (big = 1) => {
    const [a1, b1, c1, d1] = SAND[kind];
    return [between(a1, b1) * big, between(c1, d1) * big];
  };
  const bunkers = [];
  const left = num('b');
  const nearGreen = left != null ? Math.min(4, left) : S.gs ?? 3;
  const outThere = left != null ? Math.max(0, left - 4) : par === 3 ? 0 : S.out ?? 3;
  // round the green: [how far past its middle, across], the likeliest first
  const spots = [[-0.45, -1], [-0.35, 1], [0.35, 1], [0.5, -1], [-1.05, 0.62], [-1.05, -0.6], [1.1, 0.2]];
  if (rnd() < 0.5) spots.forEach((q) => (q[1] *= -1));
  let n = 0;
  for (const [f, o] of spots) {
    if (n >= nearGreen || has('island')) break;
    if (Math.abs(o) > 0.9 && wet.has(Math.sign(o))) continue;
    if (f < -1 && wet.has(0)) continue;
    const [bx, by] = size(kind === 'pot' ? 1 : 0.86);
    const clear = Math.abs(o) > 0.9 ? [f * ry, o * (rx + by + 3)] : [f * (ry + by + 2.5), o * rx];
    bunkers.push([L + 3 + clear[0], clear[1], bx, by, Math.abs(o) > 0.9 ? 1.57 + between(-0.35, 0.35) + lean(L) : between(-0.3, 0.3) + lean(L)]);
    n++;
  }
  // and where the drives come down, and the second shots on a par 5
  const inside = turns[0] && Math.abs(turns[0][1]) > 0.1 ? Math.sign(turns[0][1]) : rnd() < 0.5 ? -1 : 1;
  for (let q = 0; q < outThere; q++) {
    const far = par === 5 && q % 3 === 2;
    const s = far ? L - between(70, 130) : Math.min(L - 70, between(222, 258) + q * 21);
    const d = far ? (rnd() < 0.5 ? 1 : -1) : q % 2 ? -inside : inside;
    if (side('cape') === d || side('lake') === d || side('run') === d) continue;
    const [bx, by] = size();
    bunkers.push([s, d * (wide + by + 1.5), bx, by, 1.57 + between(-0.4, 0.4) + lean(s)]);
    if (kind === 'ragged' && rnd() < 0.55) bunkers.push([s + between(10, 15), d * (wide + by + between(3, 8)), bx * 0.7, by * 0.8, between(0, 3)]);
  }
  if (has('split')) for (const q of [0, 1, 2]) bunkers.push([first - 34 + q * 27, between(-3, 3), ...size(0.9), 1.57 + lean(first)]);
  if (side('waste')) {
    const d = side('waste');
    const a0 = par === 3 ? 60 : Math.max(from + 6, first - 78);
    const a1 = par === 3 ? L - ry - 24 : Math.min(L - 60, first + 78);
    for (let s = a0, q = 0; s < a1; s += 25, q++) bunkers.push([s, d * (wide + 9 + 3 * Math.sin(q * 1.7)), 15.5, 7.6 + 1.6 * Math.sin(q * 2.3), 1.57 + lean(s)]);
  }

  // ── grandstands ──: [along, across, how long, how many rows, which way it looks]
  let stands = null;
  if (has('stadium')) {
    // (round an island, they stand on the far side of the water)
    const edge = has('island') ? rx + 37 : 33;
    const off = has('island') ? rx + 39 : rx + 21;
    stands = { always: true, list: [[L * 0.3, -32, L * 0.42, 12, 'line'], [L * 0.3, 32, L * 0.42, 12, 'line'], [L * 0.74, -edge, L * 0.3, 16, 'line'], [L * 0.74, edge, L * 0.3, 16, 'line'], [L + 3, -off, 30, 18, 'green'], [L + 3, off, 30, 18, 'green'], [L + off, -14, 26, 18, 'green'], [L + off, 14, 26, 18, 'green']] };
  } else if (has('stand')) {
    const list = [];
    for (const [f, o, len] of [[0.1, -1, 26], [0.1, 1, 26], [1, 0, 30]]) {
      if (wet.has(Math.sign(o)) || (o === 0 && (sea?.[1] === 'T' || has('island'))) || (sea && { L: -1, R: 1 }[sea[1]] === o && +sea[2] < 90)) continue;
      list.push([L + 3 + (f === 1 ? ry + 20 : f * ry), o * (rx + 19), len, 12, 'green']);
      if (list.length === 2) break;
    }
    if (par > 3) list.push([L - 62, (wet.has(-1) ? 1 : -1) * (wide + 16), 34, 9, 'line']);
    stands = { list };
  }

  return {
    name,
    par,
    seed,
    line,
    fairways,
    green,
    pinAt,
    bunkers,
    ponds,
    creeks,
    sea: sea ? { side: { L: 'left', R: 'right', T: 'top' }[sea[1]], at: +sea[2] } : undefined,
    rise: ((num('up') || 0) - (num('dn') || 0)) / 100,
    clear: (S.clear || 30) + (has('wide') ? 5 : has('tight') ? -5 : 0),
    teeHeight: num('hi') ?? S.tee ?? 2,
    beds: has('beds') || !!S.beds,
    bridge: has('bridge'),
    stands,
  };
}
