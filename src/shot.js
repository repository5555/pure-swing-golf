// Shots: turn the swing into launch conditions (ball speed, launch angle, spin, spin axis),
// run the physics simulation once, then play the resulting timeline back frame by frame.
import { surfaceAt } from './course.js';
import { buildTerrain } from './terrain.js';
import { LANDS } from './lands.js';
import { clamp, lerp, rad, dist, gauss } from './util.js';
import { simulateShot, carryOf, SURF, YD } from './physics.js';
import { SPEEDS } from './speeds.js';

// ballMph = full-swing ball speed (calibrated so a pure strike carries `carry` in still air),
// launch = launch angle (°), spin = backspin (rpm) at full speed. roll is only used for club choice.
export const CLUBS = [
// loft = the club's built-in loft (°); minAdj/maxAdj = how far you can take loft off (lean the shaft, ball back)
// or add it (open the face, ball forward) at address.
  { id: 'DR', name: 'Driver', wood: 1, carry: 240, roll: 22, launch: 13, spin: 2900, curveK: 1.1, loft: 10.5, minAdj: -3, maxAdj: 4 },
  { id: '2W', name: '2 Wood', wood: 0.72, carry: 228, roll: 19, launch: 12, spin: 3300, curveK: 1.07, loft: 13, minAdj: -4, maxAdj: 5 },
  { id: '3W', name: '3 Wood', wood: 0.5, carry: 215, roll: 17, launch: 12, spin: 3700, curveK: 1.05, loft: 15, minAdj: -4, maxAdj: 5 },
  { id: '5I', name: '5 Iron', carry: 180, roll: 11, launch: 14, spin: 5000, curveK: 1.0, loft: 26, minAdj: -8, maxAdj: 7 },
  { id: '6I', name: '6 Iron', carry: 168, roll: 9, launch: 15.5, spin: 5750, curveK: 0.98, loft: 29, minAdj: -8, maxAdj: 7 },
  { id: '7I', name: '7 Iron', carry: 155, roll: 7, launch: 17, spin: 6500, curveK: 0.95, loft: 33, minAdj: -8, maxAdj: 8 },
  { id: '8I', name: '8 Iron', carry: 143, roll: 5.5, launch: 19, spin: 7250, curveK: 0.9, loft: 37, minAdj: -8, maxAdj: 8 },
  { id: '9I', name: '9 Iron', carry: 130, roll: 4, launch: 21, spin: 8000, curveK: 0.85, loft: 41, minAdj: -8, maxAdj: 9 },
  { id: 'PW', name: 'Pitching Wedge', wedge: true, carry: 110, roll: 3, launch: 25, spin: 8800, curveK: 0.75, loft: 46, minAdj: -8, maxAdj: 12 },
  { id: 'SW', name: 'Sand Wedge', wedge: true, carry: 80, roll: 2, launch: 30, spin: 9500, curveK: 0.65, sand: true, loft: 56, minAdj: -8, maxAdj: 12 },
  { id: 'LW', name: 'Lob Wedge', wedge: true, carry: 62, roll: 1.5, launch: 34, spin: 9700, curveK: 0.6, sand: true, loft: 60, minAdj: -8, maxAdj: 10 },
  { id: 'PT', name: 'Putter', putter: true, roll: 30, curveK: 0, loft: 3, minAdj: 0, maxAdj: 0 },
];

/** What a loft change does to the flight: a name for it. */
export function flightName(club, adj) {
  if (club.putter || Math.abs(adj) < 1) return 'Stock';
  const wedge = club.wedge;
  if (adj >= 7 && wedge) return 'Flop';
  if (adj >= 3) return 'High';
  if (adj > 0) return 'A Touch Higher';
  if (adj <= -4 || adj <= club.minAdj) return wedge || club.loft > 30 ? 'Knockdown' : 'Stinger';
  if (adj <= -2) return 'Low';
  return 'A Touch Lower';
}

export const PUTT_MAX = 30; // yards of roll on the green for a full putting stroke

/**
 * What each lie does to a shot.
 *   carry   share of the club's full distance you can get
 *   spin    backspin kept (grass between the face and ball kills it, so the ball runs on landing)
 *   launch  extra launch (degrees): the ball pops up out of grass
 *   scatter how unpredictable it comes out (degrees of random start line and curve)
 *   grab    deep grass wraps the hosel and shuts the face: pulls it left with a hook
 *   comp    trims the swing speed so the extra launch and lower spin don't win the distance back
 *   flyer   the chance of a flyer: grass trapped between the face and the ball takes most of the spin
 *           away, so it comes out hot, flies on and runs (spin retention from launch-monitor ranges:
 *           first cut 75–95%, light rough 55–85%, flyer 30–65%, heavy rough 20–70%)
 */
export const LIES = {
  tee: { carry: 1, spin: 1, launch: 0, scatter: 0 },
  fairway: { carry: 0.97, spin: 1, launch: 0, scatter: 0 },
  fringe: { carry: 0.96, spin: 0.95, launch: 0, scatter: 0.2 },
  green: { carry: 0.96, spin: 0.95, launch: 0, scatter: 0.2 },
  firstcut: { carry: 0.96, spin: 0.85, launch: 0.5, scatter: 0.6, comp: 0.99 },
  rough: { carry: 0.94, spin: 0.66, launch: 1, scatter: 1.4, comp: 0.98, flyer: 0.25 },
  deep: { carry: 0.84, spin: 0.42, launch: 2.5, scatter: 2.6, grab: 3, comp: 0.975, flyer: 0.08 },
  waste: { carry: 0.93, spin: 0.72, launch: 0.5, scatter: 1.5, comp: 0.98 },
  bunker: { carry: 0.62, spin: 0.7, launch: 0, scatter: 1.2 },
};
const SAND_SHOT = { carry: 0.86, spin: 0.85, launch: 0, scatter: 0.6 }; // sand wedge out of a bunker
/**
 * Splashed out of a bunker by the green: the face laid open, and the club into the sand a couple of inches behind the ball, which
 * rides out on what it throws up. It takes a big swing to go a short way, up steeply, and the ball's hardly been touched.
 */
export const SPLASH = { SW: { id: 'SW splash', carry: 38, launch: 47, spin: 5200 }, LW: { id: 'LW splash', carry: 30, launch: 53, spin: 5400 } };
export const SAND_IN = 2; // how far behind the ball the club should go in, in inches
const splashOf = (club, lie) => (GOLFER.splash && lie === 'bunker' && SPLASH[club.id]) || null;
const WOOD_PENALTY = { fairway: 0.94, fringe: 0.92, green: 0.92, firstcut: 0.9, rough: 0.85, deep: 0.7, bunker: 0.75, waste: 0.82 };

export function lieEffect(club, lie) {
  const S = splashOf(club, lie);
  if (S) return { ...SAND_SHOT, carry: S.carry / club.carry, scatter: 0.45 };
  const e = lie === 'bunker' && club.sand ? SAND_SHOT : LIES[lie] || LIES.fairway;
  // Woods are built to sweep off a tee: off the deck (and worse, out of grass or sand) they lose more.
  const wood = club.wood || 0;
  const wp = 1 - (1 - (WOOD_PENALTY[lie] ?? 1)) * wood;
  return { ...e, carry: e.carry * wp };
}

/** How far your golfer hits it, next to the game's own distances (the Power skill). Longest clubs most; a wedge hardly at all. */
// (reachFor: (club) => how far, 1 as the game has it; spin: off the irons; scatter: how much grass and sand throw it off)
export const GOLFER = { splash: false, reachFor: null, spin: 1, scatter: 1 };
const REACH = { DR: 1, '2W': 0.96, '3W': 0.92, '5I': 0.75, '6I': 0.69, '7I': 0.62, '8I': 0.55, '9I': 0.48, PW: 0.4, SW: 0.3, LW: 0.26 };
const reachOf = (club) => (GOLFER.reachFor ? 1 + (GOLFER.reachFor(club) - 1) * (REACH[club.id] ?? 0.5) : 1);

/** Full-power, pure-strike carry for display (aim ring, auto club choice). */
export function expectedCarry(club, lie) {
  if (club.putter) return 0;
  return club.carry * reachOf(club) * lieEffect(club, lie).carry;
}

export const powerToCarry = (club, p) => club.carry * reachOf(club) * Math.pow(Math.max(0, p), 1.08);
/** most: how far a full stroke rolls it (the pad shows less of it for a short putt: see puttFull in main). */
export const powerToPutt = (p, most = PUTT_MAX) => most * Math.pow(Math.max(0, p), 1.4);

// Spin drops on part swings, and faster than the ball speed: a full wedge spins at 9–10,000 rpm, a 50
// yard pitch at about 7,000, a 25 yard one at about 3,500 and a little chip at 2,000 (spin grows with how
// hard the face squeezes the ball, so a soft, slow strike gets little of it).
const spinAt = (club, f) => club.spin * (f < 1 ? Math.pow(Math.max(f, 0), 1.35) : Math.min(f, 1.1));

/** Carry as a function of swing speed, per club: built once, then inverted to find speed. */
const tables = new Map();
const tableKey = (club) => [club.carry, club.launch, club.spin].join('/');
/** (Worked out ahead by tools/stamp.mjs and kept in speeds.js: a second or more of sums on a phone, otherwise.) */
function speedTable(club) {
  if (tables.has(club.id)) return tables.get(club.id);
  const kept = SPEEDS[club.id];
  const t = kept?.key === tableKey(club) ? kept : makeTable(club);
  tables.set(club.id, t);
  return t;
}
export function makeTable(club) {
  // Full speed: solve so a full, pure swing carries club.carry.
  let lo = 10;
  let hi = 100;
  for (let i = 0; i < 26; i++) {
    const mid = (lo + hi) / 2;
    if (carryOf(mid, club.launch, club.spin).carry < club.carry) lo = mid;
    else hi = mid;
  }
  const full = (lo + hi) / 2;
  const rows = [];
  for (let f = 0.1; f <= 1.25; f += 0.05) rows.push([f, carryOf(full * f, club.launch, spinAt(club, f)).carry]);
  return { key: tableKey(club), full, rows };
}

function speedFracFor(club, carry) {
  const { rows } = speedTable(club);
  if (carry <= rows[0][1]) return (rows[0][0] * carry) / Math.max(rows[0][1], 1e-3);
  for (let i = 1; i < rows.length; i++) {
    if (carry <= rows[i][1]) {
      const [f0, c0] = rows[i - 1];
      const [f1, c1] = rows[i];
      return f0 + ((f1 - f0) * (carry - c0)) / (c1 - c0);
    }
  }
  return rows[rows.length - 1][0];
}

/** Warm up the speed tables during idle time so the first swing doesn't hitch. */
export function prepareClubs() {
  const todo = CLUBS.filter((c) => !c.putter);
  const step = () => {
    const c = todo.shift();
    if (!c) return;
    speedTable(c);
    setTimeout(step, 0);
  };
  setTimeout(step, 0);
}

/** The ground (or a pond's surface) anywhere, as a height above the spot the ball is struck from. */
export function groundFrom(hole, ball) {
  const T = buildTerrain(hole);
  const h0 = T.heightAt(ball.x, ball.y);
  return (x, y) => {
    const lv = T.waterLevelAt(x, y);
    const h = T.heightAt(x, y);
    return (lv == null ? h : Math.max(h, lv)) - h0;
  };
}

/**
 * How much shorter (+) or longer (−) a full shot with this club carries when where it comes down is rise
 * yards above (+) or below (−) where it's struck from: from its flight on level ground, the distance
 * along the way down to that height (beyond the landing, carried on at the angle it comes down).
 */
const flatFlights = new Map();
export function elevationLoss(club, rise) {
  if (club.putter) return 0;
  let fl = flatFlights.get(club.id);
  if (!fl) {
    const { carry, r } = carryOf(speedTable(club).full, club.launch, club.spin);
    fl = { carry, r, tanD: Math.tan(rad(Math.max(10, r.launch.descentDeg))) };
    flatFlights.set(club.id, fl);
  }
  const { r, carry } = fl;
  if (rise <= 0) return rise / fl.tanD;
  const n = r.t.length;
  let top = 0;
  for (let i = 1; i < n; i++) if (r.z[i] > r.z[top]) top = i;
  if (rise >= r.z[top]) return carry; // it can't get up there
  for (let i = n - 1; i > top; i--) {
    if (r.z[i - 1] >= rise) {
      const a = r.z[i - 1], b = r.z[i];
      const u = a > b ? (a - rise) / (a - b) : 0;
      const d0 = Math.hypot(r.x[i - 1], r.y[i - 1]), d1 = Math.hypot(r.x[i], r.y[i]);
      return carry - (d0 + (d1 - d0) * u);
    }
  }
  return 0;
}

function treeTest(hole, ball) {
  return (x, y, z) => {
    if (z > 26 || dist(x, y, ball.x, ball.y) < 6) return false;
    for (const tr of hole.trees) {
      if (z < tr.h && Math.abs(tr.x - x) < tr.r && Math.abs(tr.y - y) < tr.r && dist(tr.x, tr.y, x, y) < tr.r * 0.8) return true;
    }
    return false;
  };
}

/**
 * Launch conditions for a full (non-putter) swing: ball speed (m/s), launch angle, backspin, spin axis.
 * Pure (no course needed) so the physics bench can run the game's own numbers.
 * swing: the swing analysis; spin: −1 (back) … +1 (top) spin control; loft: degrees added at address;
 * slope: the lie's slope; curveDeg: face-to-path curve after the lie's scatter; rand: the dice (flyers).
 */
export function fullLaunch({ club, lie, swing, spin = 0, loft = 0, slope = null, curveDeg = swing.curveDeg, rand = Math.random }) {
  if (swing.splash && lie === 'bunker' && SPLASH[club.id]) return splashLaunch(SPLASH[club.id], club, swing, slope, curveDeg);
  const le = lieEffect(club, lie);
  const flyer = !!le.flyer && rand() < le.flyer;
  const target = powerToCarry(club, swing.power) * le.carry * (le.comp ?? 1) * swing.paceMult;
  let f = speedFracFor(club, target) * swing.contactMult * (swing.strikeMult ?? 1);
  let launch = club.launch;
  let spinRpm = spinAt(club, f);

  switch (swing.contactLabel) {
    case 'Thin':
      launch = Math.max(3, launch - 4);
      spinRpm *= 0.6;
      break;
    case 'Topped':
      // struck with the bottom edge: it comes off low and slow and skips along the ground
      launch = 1.5;
      spinRpm *= 0.2;
      f *= 0.55;
      break;
    case 'Heavy':
      launch += 1;
      spinRpm *= 1.1;
      break;
    case 'Chunked':
      launch += 2;
      spinRpm *= 1.15;
      f *= 0.85;
      break;
    case 'Shank':
      launch *= 0.65;
      spinRpm *= 0.55;
      break;
    case 'Toe':
    case 'Heel':
      launch -= 1.5;
      spinRpm *= 0.8;
      break;
  }
  // Spin control: backspin flies a touch higher and stops, topspin flies lower and runs.
  const top = Math.max(0, spin);
  const back = Math.max(0, -spin);
  spinRpm *= 1 + 0.4 * back - 0.55 * top;
  launch += 1.5 * back - 2 * top;
  spinRpm *= le.spin * (club.loft > 20 ? GOLFER.spin : 1);
  launch += le.launch;
  if (flyer) {
    spinRpm *= 0.55;
    launch -= 0.5;
    f *= 1.02;
  }
  // Loft at address: take it off for a low, running flight with less spin; add it for a high, soft one.
  if (loft) {
    launch = Math.max(2, launch + loft * 0.8);
    spinRpm *= clamp(1 + loft * 0.035, 0.55, 1.5);
    f *= clamp(1 - loft * 0.006, 0.88, 1.04);
  }

  // Uphill adds loft (higher and shorter); downhill takes it off (lower, and it runs).
  if (slope) {
    launch = Math.max(2, launch + slope.along * 0.75);
    spinRpm *= clamp(1 + slope.along * 0.02, 0.75, 1.3);
    f *= 1 - Math.max(0, slope.along) * 0.006 - Math.max(0, -slope.across) * 0.004;
  }
  // A draw comes off a touch lower with less spin, so it runs; a fade flies higher and stops sooner.
  const bend = clamp(curveDeg / 5, -1, 1);
  spinRpm *= 1 + 0.07 * bend;
  launch += 0.5 * bend;
  // Face-to-path tilts the spin axis: that's what curves the ball.
  const axisDeg = clamp(curveDeg * 2.2 * club.curveK, -45, 45);
  const speed = speedTable(club).full * f;
  return { speed, launchDeg: launch, spinRpm, axisDeg, h0: lie === 'tee' ? 0.03 : 0, flyer };
}

/** …and for a splash shot: it all hangs on how far behind the ball the club went in (swing.entry, in inches). */
function splashLaunch(S, club, swing, slope, curveDeg) {
  const target = S.carry * reachOf(club) * Math.pow(Math.max(0, swing.power), 1.08) * swing.paceMult;
  const e = swing.entry ?? SAND_IN;
  let f = speedFracFor(S, target);
  let launch = S.launch;
  let spinRpm = S.spin * Math.pow(Math.min(1, Math.max(0.15, f)), 0.9);
  if (e < 0.9) {
    // the ball before the sand: out low and hot, over the green if nothing stops it
    const k = clamp((0.9 - e) / 0.9, 0, 1);
    launch -= 18 + 22 * k;
    f *= 1.2 + 0.45 * k;
    spinRpm *= 0.55;
  } else if (e < SAND_IN) {
    // less sand between them: it comes out quicker, and bites
    const k = (SAND_IN - e) / 1.1;
    f *= 1 + 0.1 * k;
    launch -= 5 * k;
    spinRpm *= 1 + 0.25 * k;
  } else {
    // more of it: softer and shorter, with nothing on it, so it runs
    const k = clamp((e - SAND_IN - 0.3) / 2.6, 0, 1);
    f *= 1 - 0.62 * Math.pow(k, 1.1);
    spinRpm *= 1 - 0.75 * k;
  }
  if (slope) {
    launch = Math.max(4, launch + slope.along * 0.3);
  }
  return { speed: speedTable(S).full * f, launchDeg: clamp(launch, 4, 66), spinRpm: spinRpm * GOLFER.spin, axisDeg: clamp(curveDeg * 1.1, -20, 20), h0: 0, flyer: false };
}

/**
 * A shot as it should fly, full out and well struck, on the level in still air: a called shape (+ a draw … 1, − a fade), with this
 * spin, loft and stance. Gives { x, y, z: along its flight, in yards, hit straight up the page; carry; lead: how far to one side
 * (radians) it has to start for the bend to bring it back to where it's aimed }.
 */
let flew = {};
export function shapeFlight({ club, shape = 0, spin = 0, loft = 0, stance = 0 }) {
  const key = [club.id, shape.toFixed(2), spin.toFixed(2), loft, stance].join();
  if (flew.key === key) return flew;
  const fly = (path, curve, start) => {
    const L = fullLaunch({ club, lie: 'fairway', swing: { power: 1, paceMult: 1, contactMult: 1, contactLabel: 'Pure', curveDeg: curve }, spin, loft, curveDeg: curve, rand: () => 1 });
    return simulateShot({ x: 0, y: 0, heading: rad(start), speed: L.speed, launchDeg: L.launchDeg, spinRpm: L.spinRpm, axisDeg: L.axisDeg, surface: () => 'fairway', pin: { x: 9999, y: 9999 } });
  };
  const path = shape ? Math.sign(shape) * (0.8 + 3.8 * Math.abs(shape)) : 0;
  const plain = fly(path, -path, 0.2 * path);
  const lead = shape ? -Math.atan2(plain.landX, -plain.landY) : 0;
  const r = stance ? fly(path, -path - stance * 0.4, 0.2 * path + stance * 0.15) : plain;
  let n = r.t.findIndex((t) => t >= r.landT);
  if (n < 2) n = r.t.length - 1;
  return (flew = { key, lead, carry: Math.hypot(r.landX, r.landY), x: r.x.slice(0, n + 1), y: r.y.slice(0, n + 1), z: r.z.slice(0, n + 1) });
}

/** How the ground slows a putt, yard by yard along its line (m/s²): the fringe holds it more than the green does. */
const drag = (hole, x, y) => (SURF[surfaceAt(hole, x, y)] || SURF.rough).roll;
const STEP = 0.25; // yd

/**
 * The speed (m/s) that rolls a ball d yards along this line if it were all level, over whatever it crosses. (From the
 * fringe that's a yard or two of fringe and then green: worked out as if it were all fringe, it went twice as far.)
 */
export function puttSpeed(hole, ball, heading, d) {
  let e = 0;
  for (let s = 0; s < d; s += STEP) {
    const ds = Math.min(STEP, d - s);
    e += drag(hole, ball.x + Math.sin(heading) * (s + ds / 2), ball.y - Math.cos(heading) * (s + ds / 2)) * ds;
  }
  return Math.sqrt(2 * e * YD);
}

/** …and the other way about: how far (yards) this speed would roll it on the level. */
export function puttRoll(hole, ball, heading, v) {
  let e = (v * v) / (2 * YD);
  for (let s = 0; s < 200; s += STEP) {
    const k = drag(hole, ball.x + Math.sin(heading) * (s + STEP / 2), ball.y - Math.cos(heading) * (s + STEP / 2));
    if (e <= k * STEP) return s + e / k;
    e -= k * STEP;
  }
  return 200;
}

/**
 * How to hole this putt: { heading, d (how far it'd roll on the level: what the stroke has to send it), pts (its way there, [x, y]
 * a little at a time), side (yards to the right of the hole you'd aim, less than 0: left) }, or null if it can't be worked out. Rolled
 * out a few times over, each from what the last one missed by: to drop in at about a foot past.
 */
export function bestPutt(hole, ball) {
  const { pin } = hole;
  const D = Math.hypot(pin.x - ball.x, pin.y - ball.y);
  if (D < 0.4) return null;
  const ux = (pin.x - ball.x) / D;
  const uy = (pin.y - ball.y) / D;
  const to = Math.atan2(ux, -uy);
  const T = buildTerrain(hole);
  const roll = (heading, d) =>
    simulateShot({
      x: ball.x, y: ball.y, heading, speed: 0, launchDeg: 0, rollSpeed: puttSpeed(hole, ball, heading, d), surface: (x, y) => surfaceAt(hole, x, y),
      pin: { x: 9999, y: 9999 }, slope: hole.slope, greenGrad: T.greenGrad, groundGrad: T.groundGrad, ground: groundFrom(hole, ball),
    });
  let heading = to;
  let d = D + 0.4;
  let best = null;
  for (let n = 0; n < 14; n++) {
    const s = roll(heading, d);
    const along = (i) => (s.x[i] - ball.x) * ux + (s.y[i] - ball.y) * uy;
    let i = 1;
    while (i < s.x.length && along(i) < D) i++;
    if (i >= s.x.length) {
      d += Math.max(0.2, (D - along(s.x.length - 1)) * 0.9 + 0.2);
      continue;
    }
    const k = (D - along(i - 1)) / Math.max(1e-6, along(i) - along(i - 1));
    const x = s.x[i - 1] + (s.x[i] - s.x[i - 1]) * k;
    const y = s.y[i - 1] + (s.y[i] - s.y[i - 1]) * k;
    const side = (x - ball.x) * -uy + (y - ball.y) * ux; // (to the right of the hole)
    const end = s.x.length - 1;
    const past = Math.hypot(s.x[end] - x, s.y[end] - y);
    const off = Math.abs(side) + Math.max(0, past - 0.7) * 0.15;
    if (!best || off < best.off) {
      const pts = [];
      for (let j = 0; j < i; j++) pts.push([s.x[j], s.y[j]]);
      best = { heading, d, side: Math.tan(heading - to) * D, pts: [...pts, [x, y]], off };
    }
    if (Math.abs(side) < 0.012 && Math.abs(past - 0.4) < 0.15) break;
    heading -= Math.atan(side / D) * 0.9;
    d += clamp(0.4 - past, -D * 0.3, 0.4) * 0.6;
  }
  return best;
}

/**
 * Part way down a sea cliff, a ball doesn't stay: which way it tumbles (towards the sea), or null anywhere else.
 * (On a ledge or a tuft it would stop where nobody could play it.)
 */
export function tumbleOf(hole) {
  if (!hole.coastDist || (hole.land && !LANDS[hole.land].shore?.cliff)) return null; // (a links has a beach, not cliffs)
  const T = buildTerrain(hole);
  return (x, y) => {
    const d = hole.coastDist(x, y);
    if (d > 24 || d < 0) return null;
    const e = 2;
    let gx = hole.coastDist(x + e, y) - hole.coastDist(x - e, y);
    let gy = hole.coastDist(x, y + e) - hole.coastDist(x, y - e);
    const l = Math.hypot(gx, gy);
    if (l < 0.2) return null;
    gx /= l;
    gy /= l;
    const top = T.heightAt(x + gx * (26 - d), y + gy * (26 - d));
    return T.heightAt(x, y) < top - 3.5 ? { x: -gx, y: -gy } : null;
  };
}

/**
 * Build a shot from the swing analysis: work out launch conditions, simulate, and
 * return a playback object for advance().
 */
export function createShot({ ball, aim, club, lie, spin, wind, swing, hole, loft = 0, slope = null, pinIn = true, tapIn = false }) {
  const le = lieEffect(club, lie);
  let startDeg = swing.startDeg;
  let curveDeg = swing.curveDeg;
  // Sloping lies (degrees). Ball above the feet: the swing gets flatter and the ball goes left
  // (more so with lofted clubs); below the feet: it goes right and loses a little.
  if (slope && !club.putter) {
    const k = 0.45 + club.loft / 60;
    startDeg -= slope.across * 0.3 * k;
    curveDeg -= slope.across * 0.32 * k;
  }
  if (!club.putter) {
    // Manufactured shots (big loft changes) are harder to control.
    const sc = le.scatter * GOLFER.scatter + Math.abs(loft) * 0.06;
    startDeg += gauss() * sc * 0.5;
    curveDeg += gauss() * sc;
    if (le.grab) {
      const g = le.grab * (0.4 + 0.6 * Math.random());
      startDeg -= g;
      curveDeg -= g * 0.8;
    }
  }
  const heading = aim + rad(startDeg);
  const common = {
    x: ball.x,
    y: ball.y,
    heading,
    wind: { vx: wind.vx, vy: wind.vy },
    surface: (x, y) => surfaceAt(hole, x, y),
    firm: !!LANDS[hole.land]?.firm,
    pin: hole.pin,
    pinIn,
    slope: hole.slope,
    greenGrad: buildTerrain(hole).greenGrad,
    groundGrad: buildTerrain(hole).groundGrad,
    ground: groundFrom(hole, ball),
    tumble: tumbleOf(hole),
  };

  // a tap-in: straight in from inches, nothing on the green to turn it
  if (tapIn) {
    common.greenGrad = null;
    common.slope = null;
    common.heading = aim;
  }
  let sim;
  if (club.putter) {
    // Roll distance from the stroke, then the speed that rolls that far over what's in front of it.
    const d = powerToPutt(swing.power, swing.full) * swing.paceMult * (0.9 + 0.1 * swing.contact) * (swing.strikeMult ?? 1);
    sim = simulateShot({ ...common, speed: 0, launchDeg: 0, rollSpeed: puttSpeed(hole, ball, common.heading, d) });
  } else {
    const L = fullLaunch({ club, lie, swing, spin, loft, slope, curveDeg });
    sim = simulateShot({
      ...common,
      h0: L.h0,
      speed: L.speed,
      launchDeg: L.launchDeg,
      spinRpm: L.spinRpm,
      axisDeg: L.axisDeg,
      tree: treeTest(hole, ball),
    });
    sim.flyer = L.flyer;
  }

  return {
    sim,
    launch: sim.launch,
    putt: !!club.putter,
    phase: club.putter ? 'roll' : 'flight',
    T: sim.landT, // time in the air
    end: sim.end,
    t: 0,
    idx: 0,
    evIdx: 0,
    sx: ball.x,
    sy: ball.y,
    heading,
    x: ball.x,
    y: ball.y,
    z: 0,
    landX: sim.landX,
    landY: sim.landY,
    lastEvent: null,
  };
}

/** Where the ball first comes down (or finishes, for a putt) — used to frame the map camera. */
export function shotLanding(s) {
  if (s.landX != null) return { x: s.landX, y: s.landY };
  return { x: s.sim.x[s.sim.x.length - 1], y: s.sim.y[s.sim.y.length - 1] };
}

const TERMINAL = new Set(['water', 'ob', 'holed', 'rest']);

/** Where it is at t seconds (and on, past the moment it's holed, to where it comes to rest in the bottom of the cup). */
export function ballAt(sim, time, from = 0) {
  const { t: T, x, y, z } = sim;
  let i = from;
  while (i < T.length - 2 && T[i + 1] <= time) i++;
  const j = Math.min(i + 1, T.length - 1);
  const u = T[j] > T[i] ? clamp((time - T[i]) / (T[j] - T[i]), 0, 1) : 1;
  return { x: lerp(x[i], x[j], u), y: lerp(y[i], y[j], u), z: lerp(z[i], z[j], u), i };
}
/**
 * Advance playback by dt. Returns an event name when something happens:
 * 'tree' | 'land' | 'bounce' | 'water' | 'ob' | 'lip' | 'holed' | 'rest' | null
 * (details of the event are in s.lastEvent).
 */
export function advance(s, dt) {
  if (s.phase === 'done') return null;
  const { t: T, x, y, z, events } = s.sim;
  s.t += dt;
  while (s.idx < T.length - 2 && T[s.idx + 1] <= s.t) s.idx++;
  const i = s.idx;
  const j = Math.min(i + 1, T.length - 1);
  const u = T[j] > T[i] ? clamp((s.t - T[i]) / (T[j] - T[i]), 0, 1) : 1;
  s.x = lerp(x[i], x[j], u);
  s.y = lerp(y[i], y[j], u);
  s.z = lerp(z[i], z[j], u);
  if (s.phase === 'flight' && s.t >= s.T) s.phase = 'roll';

  const ev = events[s.evIdx];
  if (!ev || ev.t > s.t) return null;
  s.evIdx++;
  s.lastEvent = ev;
  if (ev.type === 'land') {
    s.landX = ev.x;
    s.landY = ev.y;
  } else if (ev.type === 'tree') {
    s.landX = s.x;
    s.landY = s.y;
  }
  if (TERMINAL.has(ev.type)) {
    s.phase = 'done';
    // (in the hole it's still rattling about down there: see dropInCup in main.js)
    if (ev.type !== 'holed') {
      s.x = x[x.length - 1];
      s.y = y[y.length - 1];
      s.z = 0;
    }
  }
  return ev.type;
}
