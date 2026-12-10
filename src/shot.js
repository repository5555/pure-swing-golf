// Shots: turn the swing into launch conditions (ball speed, launch angle, spin, spin axis),
// run the physics simulation once, then play the resulting timeline back frame by frame.
import { surfaceAt } from './course.js';
import { clamp, lerp, rad, dist } from './util.js';
import { simulateShot, carryOf, SURF, YD } from './physics.js';

// ballMph = full-swing ball speed (calibrated so a pure strike carries `carry` in still air),
// launch = launch angle (°), spin = backspin (rpm) at full speed. roll is only used for club choice.
export const CLUBS = [
  { id: 'DR', name: 'Driver', carry: 240, roll: 22, launch: 13, spin: 2900, curveK: 1.1 },
  { id: '3W', name: '3 Wood', carry: 215, roll: 17, launch: 12, spin: 3700, curveK: 1.05 },
  { id: '5I', name: '5 Iron', carry: 180, roll: 11, launch: 14, spin: 5000, curveK: 1.0 },
  { id: '7I', name: '7 Iron', carry: 155, roll: 7, launch: 17, spin: 6500, curveK: 0.95 },
  { id: '9I', name: '9 Iron', carry: 130, roll: 4, launch: 21, spin: 8000, curveK: 0.85 },
  { id: 'PW', name: 'Pitching Wedge', carry: 110, roll: 3, launch: 25, spin: 8800, curveK: 0.75 },
  { id: 'SW', name: 'Sand Wedge', carry: 80, roll: 2, launch: 30, spin: 9500, curveK: 0.65, sand: true },
  { id: 'PT', name: 'Putter', putter: true, roll: 30, curveK: 0 },
];

export const PUTT_MAX = 30; // yards of roll on the green for a full putting stroke

const LIE_CARRY = { tee: 1, fairway: 1, fringe: 0.97, green: 0.97, rough: 0.86, bunker: 0.62 };

/** Full-power, pure-strike carry for display (aim ring, auto club choice). */
export function expectedCarry(club, lie) {
  if (club.putter) return 0;
  let m = LIE_CARRY[lie] ?? 1;
  if (lie === 'bunker' && club.sand) m = 0.86;
  return club.carry * m;
}

export const powerToCarry = (club, p) => club.carry * Math.pow(Math.max(0, p), 1.08);
export const powerToPutt = (p) => PUTT_MAX * Math.pow(Math.max(0, p), 1.4);

// Spin drops on part swings.
const spinAt = (club, f) => club.spin * (0.45 + 0.55 * Math.min(f, 1.1));

/** Carry as a function of swing speed, per club: built once, then inverted to find speed. */
const tables = new Map();
function speedTable(club) {
  if (tables.has(club.id)) return tables.get(club.id);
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
  const t = { full, rows };
  tables.set(club.id, t);
  return t;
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
 * Build a shot from the swing analysis: work out launch conditions, simulate, and
 * return a playback object for advance().
 */
export function createShot({ ball, aim, club, lie, spin, wind, swing, hole }) {
  const heading = aim + rad(swing.startDeg);
  const common = {
    x: ball.x,
    y: ball.y,
    heading,
    wind: { vx: wind.vx, vy: wind.vy },
    surface: (x, y) => surfaceAt(hole, x, y),
    pin: hole.pin,
    slope: hole.slope,
  };

  let sim;
  if (club.putter) {
    // Roll distance from the stroke, then the speed that rolls that far on this surface.
    const d = powerToPutt(swing.power) * swing.paceMult * (0.9 + 0.1 * swing.contact) * (swing.strikeMult ?? 1);
    const decel = (SURF[lie] || SURF.green).roll;
    sim = simulateShot({ ...common, speed: 0, launchDeg: 0, rollSpeed: Math.sqrt(2 * decel * d * YD) });
  } else {
    const lieM = lie === 'bunker' && club.sand ? 0.86 : LIE_CARRY[lie] ?? 1;
    const target = powerToCarry(club, swing.power) * lieM * swing.paceMult;
    let f = speedFracFor(club, target) * swing.contactMult * (swing.strikeMult ?? 1);
    let launch = club.launch;
    let spinRpm = spinAt(club, f);

    switch (swing.contactLabel) {
      case 'Thin':
        launch = Math.max(3, launch - 4);
        spinRpm *= 0.6;
        break;
      case 'Topped':
        launch = 1.5;
        spinRpm *= 0.2;
        f *= 0.8;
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
    if (lie === 'rough') {
      spinRpm *= 0.55; // grass between face and ball: a "flyer"
      launch += 1;
    } else if (lie === 'bunker' && !club.sand) spinRpm *= 0.7;

    // Face-to-path tilts the spin axis: that's what curves the ball.
    const axisDeg = clamp(swing.curveDeg * 2.2 * club.curveK, -45, 45);
    const speed = speedTable(club).full * f;
    sim = simulateShot({
      ...common,
      h0: lie === 'tee' ? 0.03 : 0,
      speed,
      launchDeg: launch,
      spinRpm,
      axisDeg,
      tree: treeTest(hole, ball),
    });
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
    s.x = x[x.length - 1];
    s.y = y[y.length - 1];
    s.z = 0;
  }
  return ev.type;
}
