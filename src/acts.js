// What the golfer does once a shot's away: twirls the club, picks up his tee, pumps a fist, hangs his head.
// Each move is written as keys, [[seconds in, value], …], for the few things that make it, and played over the
// address pose of the motion capture (see act* in golfer.js). Body space throughout: +x the target, +y up,
// +z out in front of him to the ball; metres and radians unless it says otherwise.
//   tall   how far he's straightened up out of his stance (about 1.6: stood upright)
//   turn   his chest towards the hole; hips: his hips (left out: about half as much)
//   look   his head towards it (0–1); bow: head and shoulders down (less than 0: up at the sky)
//   fold   bent forward at the hips; squat: how far they sink; tilt: head and shoulders to the side (m)
//   shift  his hips along the line (m); go: how far he's walked, [along the line, out in front]
//   steps  [foot (0 lead, 1 trail), from, to, x, z, turn°]: each foot set down somewhere new, from its place at address
//   heel   [lead, trail] heel off the ground (radians)
//   hand   his free hand, from its shoulder, in the way his chest faces; elbow: which way that elbow points
//   off    is that hand off the club (0–1); fist (0–1); tee: is it down at the tee (0–1)
//   club   [t, { at: his lead hand from its shoulder, lift: degrees the club's swung up in front (0 hanging, 180 upright), yaw, roll }]
//   spin   turns of the club through his fingers
//   ease   when it takes over from the end of his swing: moves that start as the ball's still flying (live)

export const smooth = (t) => t * t * (3 - 2 * t);
const clamp01 = (v) => Math.max(0, Math.min(1, v));
/** A value that goes from one key to the next, [[time, value], …]: numbers, lists, or things made of them. */
export function keyed(keys, t) {
  let i = 0;
  while (i < keys.length - 1 && t >= keys[i + 1][0]) i++;
  const [t0, a] = keys[i];
  const [t1, b] = keys[Math.min(i + 1, keys.length - 1)];
  return mix(a, b, t1 > t0 ? smooth(clamp01((t - t0) / (t1 - t0))) : 0);
}
function mix(a, b, k) {
  if (typeof a === 'number') return a + (b - a) * k;
  if (Array.isArray(a)) return a.map((v, n) => mix(v, b[n], k));
  return Object.fromEntries(Object.keys(a).map((n) => [n, mix(a[n], b[n], k)]));
}
/** Where each foot has got to: { x, z, up, yaw, heel }. */
export function feetAt(act, t, out) {
  const heel = act.heel ? keyed(act.heel, t) : null;
  out.forEach((f, i) => {
    f.x = f.z = f.up = f.yaw = 0;
    f.heel = heel ? heel[i] : 0;
  });
  for (const [i, t0, t1, x, z, yaw] of act.steps || []) {
    if (t <= t0) continue;
    const f = out[i];
    const u = clamp01((t - t0) / (t1 - t0));
    const k = smooth(u);
    const far = Math.hypot(x - f.x, z - f.z);
    f.x += (x - f.x) * k;
    f.z += (z - f.z) * k;
    f.yaw += ((yaw * Math.PI) / 180 - f.yaw) * k;
    if (u < 1) {
      f.up = Math.min(0.09, 0.03 + far * 0.1) * Math.sin(Math.PI * u);
      f.heel += Math.min(0.7, far * 1.1) * Math.sin(Math.PI * Math.min(1, u * 1.25)) * (1 - u * 0.4);
    }
  }
  return out;
}

// where hands and club are kept
const SIDE = [-0.07, -0.51, 0.07]; // the free hand, hanging
const HIP = [-0.1, -0.42, 0.02]; // …on his hip
const HANG = { at: [0.1, -0.5, 0.08], lift: 0, yaw: 20, roll: 0 };
const UP = { at: [-0.1, -0.13, 0.33], lift: 178, yaw: 0, roll: -8 }; // upright, in front of his chest
const OUT = { at: [0.02, -0.27, 0.36], lift: 95, yaw: 25, roll: 0 };
// the fist: drawn back low, swung up in front of him, held
const BACK = [-0.24, -0.4, -0.16];
const LOW = [-0.05, -0.42, 0.2];
const HIGH = [0.03, 0.06, 0.28];
const TIGHT = [0.02, -0.1, 0.25];

export const ACTS = {
  // ── as the ball flies ──
  // holds the finish, brings the club down in front of him, and lets it spin down through his fingers
  twirl: {
    live: true, ease: [0.55, 1.35], len: 3.6,
    tall: [[0, 1.55], [2.4, 1.6], [3.6, 1.65]], turn: [[0, 1.15], [1.4, 0.95], [2.6, 0.8]], hips: [[0, 0.95], [2.6, 0.6]],
    look: [[0, 0.75], [3.6, 0.85]], bow: [[0, -0.3], [1.5, -0.26], [2.2, -0.2], [3.2, -0.3]],
    steps: [[1, 0.7, 1.35, 0.1, 0.02, 35]],
    off: [[0, 0], [1.55, 0], [1.85, 1]], hand: [[0, [0.1, -0.3, 0.3]], [1.9, [0.08, -0.3, 0.28]], [2.7, SIDE]],
    club: [[0, UP], [1.45, UP], [2.0, OUT], [2.55, HANG]], spin: [[0, 0], [1.4, 0], [2.6, 2]],
  },
  // the same, quicker and with an extra turn: for one struck pure
  twirlQuick: {
    live: true, ease: [0.3, 0.95], len: 3.2,
    tall: [[0, 1.6], [2.4, 1.65]], turn: [[0, 1.2], [1.0, 1.05], [2.2, 0.95]], hips: [[0, 1], [2.2, 0.8]],
    look: [[0, 0.7], [3.2, 0.8]], bow: [[0, -0.32], [1.6, -0.24], [2.6, -0.32]],
    steps: [[1, 0.45, 1.05, 0.2, 0.04, 50]],
    off: [[0, 0], [1.05, 0], [1.3, 1]], hand: [[0, [0.1, -0.3, 0.3]], [1.4, [0.05, -0.34, 0.24]], [2.0, SIDE]],
    club: [[0, UP], [1.0, UP], [1.45, OUT], [1.95, HANG]], spin: [[0, 0], [0.95, 0], [2.0, 3]],
  },
  // poses on it, then lowers the club and watches it all the way
  admire: {
    live: true, ease: [1.2, 2.3], len: 4,
    tall: [[0, 1.5], [3, 1.65]], turn: [[0, 1.05], [3, 0.75]], hips: [[0, 0.85], [3, 0.5]],
    look: [[0, 0.75], [4, 0.9]], bow: [[0, -0.3], [2.4, -0.38], [4, -0.32]],
    steps: [[1, 1.35, 2.1, 0.08, 0.02, 30]],
    off: [[0, 0], [2.1, 0], [2.5, 1]], hand: [[0, [0.1, -0.3, 0.3]], [2.4, [0.06, -0.38, 0.24]], [3.2, SIDE]],
    club: [[0, UP], [1.7, UP], [2.4, OUT], [3.1, HANG]],
  },
  // knows it at once: a hand comes off the club, it drops to his side, and so does his head
  letgo: {
    live: true, ease: [0.12, 0.8], len: 3.6,
    tall: [[0, 1.4], [1.2, 1.35], [3, 1.4]], turn: [[0, 1.0], [1.2, 0.75], [3, 0.6]], hips: [[0, 0.8], [3, 0.45]],
    look: [[0, 0.8], [1.5, 0.85], [2.0, 0.45], [3, 0.5]], bow: [[0, -0.2], [1.4, -0.22], [2.0, 0.34], [3.2, 0.3]],
    tilt: [[0, 0], [0.7, 0.05], [1.8, 0]],
    steps: [[1, 0.35, 0.95, 0.14, 0, 40]],
    off: [[0, 0], [0.18, 0], [0.45, 1]], hand: [[0, [0.15, -0.2, 0.3]], [0.7, [-0.25, -0.3, 0.16]], [1.5, SIDE]],
    elbow: [[0, [-1, 0.1, -0.2]], [0.7, [-1, -0.5, -0.3]], [1.4, [-0.45, -1, -0.5]]],
    club: [[0, { at: [0.12, 0.02, 0.38], lift: 150, yaw: 35, roll: 0 }], [0.6, { at: [0.12, 0.02, 0.38], lift: 150, yaw: 35, roll: 0 }], [1.0, { at: [0.14, -0.2, 0.36], lift: 85, yaw: 40, roll: 0 }], [1.5, HANG]],
  },

  // ── once it's come to rest: good ──
  // a short one: a step in, his weight behind it, and the fist up from his hip
  pump: {
    len: 2.6,
    tall: [[0, 1.55], [0.32, 1.4], [0.58, 1.7], [1.4, 1.6], [2.4, 1.65]], turn: [[0, 0.5], [0.32, 0.3], [0.58, 0.85], [1.4, 0.75], [2.4, 0.6]], hips: [[0, 0.3], [0.32, 0.3], [0.54, 0.6], [2.4, 0.4]],
    look: [[0, 0.8], [2.6, 0.85]], bow: [[0, -0.28], [0.32, -0.08], [0.6, -0.2], [0.78, -0.02], [1.5, -0.16], [2.4, -0.32]],
    squat: [[0, 0], [0.32, 0.06], [0.58, 0.035], [0.76, 0.065], [1.4, 0.04], [2.2, 0]], tilt: [[0, 0], [0.32, -0.04], [0.58, 0.03], [1.6, 0]], shift: [[0, 0], [0.32, -0.02], [0.58, 0.06], [2.2, 0.03]],
    steps: [[0, 0.1, 0.5, 0.1, 0.02, 25]], heel: [[0, [0, 0]], [0.35, [0, 0]], [0.6, [0, 0.35]], [1.6, [0, 0.2]], [2.2, [0, 0]]],
    hand: [[0, SIDE], [0.3, BACK], [0.44, LOW], [0.6, HIGH], [0.78, TIGHT], [1.35, TIGHT], [2.2, SIDE]],
    elbow: [[0, [-0.45, -1, -0.5]], [0.3, [-0.5, 0.1, -1]], [0.46, [-0.4, -0.8, -0.8]], [0.6, [-0.35, -1, 0]], [2.2, [-0.45, -1, -0.5]]],
    fist: [[0, 0.2], [0.25, 1], [1.7, 1], [2.3, 0]],
  },
  // the big one: a lunge, the arm swung round and up, and held there leaning back from it
  uppercut: {
    len: 3.4,
    tall: [[0, 1.5], [0.42, 1.0], [0.72, 1.85], [1.5, 1.8], [1.8, 1.5], [3.2, 1.65]], turn: [[0, 0.5], [0.42, 0.1], [0.72, 1.15], [1.6, 1.0], [3.2, 0.7]], hips: [[0, 0.35], [0.42, 0.25], [0.68, 0.95], [1.6, 0.8], [3.2, 0.45]],
    look: [[0, 0.8], [0.42, 0.85], [0.8, 0.5], [2, 0.7], [3.4, 0.9]], bow: [[0, -0.25], [0.42, 0.12], [0.74, -0.4], [1.45, -0.34], [1.8, 0.02], [3.2, -0.3]],
    squat: [[0, 0], [0.42, 0.13], [0.72, 0.05], [1.5, 0.05], [1.78, 0.1], [2.6, 0]], tilt: [[0, 0], [0.42, 0.06], [0.72, -0.07], [1.5, -0.06], [2.4, 0]], shift: [[0, 0], [0.42, 0.04], [0.72, 0.13], [1.6, 0.12], [2.8, 0.1]],
    steps: [[0, 0.08, 0.46, 0.26, 0.04, 40], [1, 1.75, 2.35, 0.2, 0.03, 30]], heel: [[0, [0, 0]], [0.42, [0, 0.15]], [0.7, [0, 0.75]], [1.6, [0, 0.55]], [1.75, [0, 0.3]], [2.35, [0, 0]]],
    hand: [[0, SIDE], [0.4, [-0.42, -0.3, -0.2]], [0.54, [-0.1, -0.45, 0.24]], [0.72, [0.08, 0.2, 0.26]], [1.45, [0.06, 0.16, 0.26]], [1.62, TIGHT], [1.78, [0.0, -0.22, 0.3]], [2.3, [0.0, -0.2, 0.28]], [3.1, SIDE]],
    elbow: [[0, [-0.45, -1, -0.5]], [0.38, [-0.8, 0.2, -0.8]], [0.56, [-0.5, -0.8, -0.5]], [0.72, [-0.4, -1, 0.1]], [3, [-0.45, -1, -0.5]]],
    fist: [[0, 0.2], [0.3, 1], [2.5, 1], [3.2, 0]],
  },
  // both arms up, his head back, then a fist brought down
  roar: {
    len: 3.6,
    tall: [[0, 1.55], [0.3, 1.25], [0.62, 1.9], [1.6, 1.85], [1.9, 1.35], [3.2, 1.65]], turn: [[0, 0.5], [0.62, 0.55], [1.6, 0.5], [1.9, 0.75], [3.2, 0.6]], hips: [[0, 0.3], [1.9, 0.5], [3.2, 0.4]],
    look: [[0, 0.8], [0.62, 0.6], [1.6, 0.6], [3.2, 0.9]], bow: [[0, -0.25], [0.3, 0.05], [0.65, -0.6], [1.5, -0.55], [1.9, 0.05], [2.6, -0.1], [3.4, -0.32]],
    squat: [[0, 0], [0.3, 0.08], [0.6, 0], [1.6, 0], [1.9, 0.1], [2.8, 0]],
    steps: [[1, 0.2, 0.62, -0.06, 0.02, 10]],
    hand: [[0, SIDE], [0.3, [-0.12, -0.42, 0.18]], [0.62, [-0.2, 0.47, 0.1]], [1.5, [-0.18, 0.48, 0.12]], [1.88, [0.0, -0.22, 0.31]], [2.5, [0.0, -0.2, 0.3]], [3.3, SIDE]],
    fist: [[0, 0.2], [0.35, 1], [2.7, 1], [3.4, 0]],
    club: [[0, HANG], [0.3, HANG], [0.66, { at: [0.2, 0.42, 0.18], lift: 165, yaw: 20, roll: -25 }], [1.5, { at: [0.2, 0.43, 0.16], lift: 168, yaw: 20, roll: -25 }], [2.0, { at: [0.14, -0.2, 0.34], lift: 70, yaw: 35, roll: -10 }], [2.6, HANG]],
  },
  // a long putt dropping: the putter goes up, he goes after it, and a fist as he does
  raise: {
    len: 3.6,
    tall: [[0, 1.15], [0.5, 1.5], [1.4, 1.65], [3.2, 1.65]], turn: [[0, 0.55], [0.6, 1.0], [1.3, 1.3], [3.2, 1.3]], hips: [[0, 0.4], [0.6, 0.85], [1.3, 1.25], [3.2, 1.25]],
    look: [[0, 0.8], [0.8, 0.4], [3.6, 0.3]], bow: [[0, 0], [1.5, -0.1], [1.85, 0.05], [3.2, -0.25]],
    squat: [[0, 0.02], [0.5, 0.05], [1.5, 0.02], [1.78, 0.09], [2.3, 0.03], [3, 0]],
    steps: [[1, 0.25, 0.8, 0.62, 0.1, 80], [0, 0.72, 1.3, 0.66, -0.08, 80], [1, 1.22, 1.8, 1.32, 0.08, 80]], go: [[0, [0, 0]], [0.25, [0.02, 0]], [0.8, [0.3, 0]], [1.3, [0.62, 0]], [1.85, [0.96, 0]], [2.4, [1.0, 0]]],
    hand: [[0, SIDE], [0.8, [-0.08, -0.45, 0.16]], [1.35, BACK], [1.55, LOW], [1.76, HIGH], [1.95, TIGHT], [2.6, TIGHT], [3.4, SIDE]],
    fist: [[0, 0], [1.2, 1], [2.8, 1], [3.4, 0]],
    club: [[0, HANG], [0.25, HANG], [0.75, { at: [0.12, 0.16, 0.42], lift: 150, yaw: -5, roll: 0 }], [1.35, { at: [0.12, 0.18, 0.42], lift: 156, yaw: -5, roll: 0 }], [2.2, HANG]],
  },
  // a tip of his cap
  cap: {
    len: 2.8,
    tall: [[0, 1.6], [2.6, 1.65]], turn: [[0, 0.55], [2.6, 0.6]], look: [[0, 0.7], [2.6, 0.75]], bow: [[0, -0.28], [0.55, -0.05], [0.95, 0.1], [1.4, -0.2], [2.6, -0.32]],
    hand: [[0, SIDE], [0.3, [-0.06, -0.28, 0.28]], [0.62, [0.03, 0.27, 0.17]], [1.15, [0.035, 0.24, 0.2]], [1.5, [0.0, 0.18, 0.36]], [2.2, SIDE]],
    elbow: [[0, [-0.45, -1, -0.5]], [0.6, [-0.9, -0.6, 0.2]], [1.3, [-0.9, -0.6, 0.2]], [2.2, [-0.45, -1, -0.5]]],
    fist: [[0, 0.1], [0.6, 0.35], [1.2, 0.35], [2, 0]],
  },

  // ── just golf ──
  // bends down for his tee
  tee: {
    len: 3.6, grab: 1.42, stow: 2.75,
    tall: [[0, 1.6], [0.5, 1.5], [1.4, 0.5], [2.35, 1.6]], turn: [[0, 0.5], [0.7, 0.12], [1.7, 0.1], [2.7, 0.55]], hips: [[0, 0.25], [0.7, 0], [1.8, 0], [2.7, 0.3]],
    look: [[0, 0.8], [0.6, 0.05], [1.9, 0.05], [2.7, 0.85]], bow: [[0, -0.3], [0.6, 0.35], [1.4, 0.1], [2.0, 0.1], [2.8, -0.3]],
    fold: [[0, 0], [0.55, 0.05], [1.4, 1.08], [1.62, 1.08], [2.45, 0]], squat: [[0, 0], [0.6, 0.02], [1.4, 0.47], [1.62, 0.47], [2.4, 0]],
    steps: [[1, 0.25, 0.85, 0.06, 0.4, 0]], go: [[0, [0, 0]], [0.3, [0, 0]], [1.3, [0.07, 0.42]], [2.6, [0.03, 0.28]]],
    heel: [[0, [0, 0]], [0.7, [0, 0]], [1.4, [0.75, 0]], [1.65, [0.75, 0]], [2.4, [0, 0]]],
    hand: [[0, SIDE], [0.9, [-0.02, -0.5, 0.2]], [1.6, [0, -0.5, 0.2]], [2.1, [0.02, -0.36, 0.3]], [2.45, [0.0, -0.33, 0.29]], [2.85, [-0.06, -0.45, 0.08]]],
    tee: [[0, 0], [0.85, 0], [1.38, 1], [1.52, 1], [2.0, 0]], fist: [[0, 0], [1.2, 0.2], [1.42, 0.75], [2.7, 0.75], [3.1, 0.1]],
    club: [[0, HANG], [0.8, HANG], [1.4, { at: [0.2, -0.44, 0.05], lift: 14, yaw: 65, roll: 0 }], [1.65, { at: [0.2, -0.44, 0.05], lift: 14, yaw: 65, roll: 0 }], [2.4, HANG]],
  },
  // sets off after it
  stroll: {
    len: 4.2,
    tall: [[0, 1.6], [4, 1.68]], turn: [[0, 0.6], [0.8, 1.35], [4, 1.45]], hips: [[0, 0.4], [0.8, 1.3], [4, 1.45]],
    look: [[0, 0.7], [1, 0.2], [4, 0.12]], bow: [[0, -0.3], [4, -0.22]],
    steps: [[1, 0.2, 0.8, 0.62, 0.1, 82], [0, 0.74, 1.3, 0.8, -0.09, 82], [1, 1.24, 1.8, 1.98, 0.09, 84], [0, 1.74, 2.3, 2.16, -0.09, 84], [1, 2.24, 2.8, 3.34, 0.09, 84], [0, 2.74, 3.3, 3.5, -0.09, 84], [1, 3.24, 3.8, 4.0, 0.09, 84]],
    go: [[0, [0, 0]], [0.3, [0.04, 0]]], walk: [0.3, 0.75, 1.3, 3.5], // (from, up to speed by, metres a second, slowing from)
    hand: [[0, SIDE], [0.75, [-0.05, -0.48, 0.2]], [1.25, [-0.07, -0.48, -0.1]], [1.75, [-0.05, -0.47, 0.22]], [2.25, [-0.07, -0.48, -0.1]], [2.75, [-0.05, -0.47, 0.22]], [3.25, [-0.07, -0.48, -0.08]], [3.9, SIDE]],
    club: [[0, HANG], [0.7, { at: [0.08, -0.48, 0.02], lift: 10, yaw: 8, roll: 0 }], [1.25, { at: [0.08, -0.46, 0.16], lift: 20, yaw: 8, roll: 0 }], [1.75, { at: [0.08, -0.48, 0], lift: 8, yaw: 8, roll: 0 }], [2.25, { at: [0.08, -0.46, 0.16], lift: 20, yaw: 8, roll: 0 }], [2.75, { at: [0.08, -0.48, 0], lift: 8, yaw: 8, roll: 0 }], [3.25, { at: [0.08, -0.46, 0.14], lift: 18, yaw: 8, roll: 0 }], [4, HANG]],
  },

  // ── once it's come to rest: bad ──
  // head down, and a slow shake of it
  sag: {
    len: 3.6,
    tall: [[0, 1.6], [0.8, 1.25], [2.6, 1.2], [3.6, 1.45]], turn: [[0, 0.42], [1, 0.2], [3.6, 0.3]],
    look: [[0, 0.8], [0.7, 0.4], [1.05, 0.7], [1.45, 0.1], [1.85, 0.6], [2.25, 0.15], [2.7, 0.4], [3.6, 0.7]], bow: [[0, -0.3], [0.7, 0.3], [2.6, 0.36], [3.6, -0.15]],
    squat: [[0, 0], [0.8, 0.03], [3, 0.02]], shift: [[0, 0], [0.9, 0.05], [3.6, 0.04]],
    hand: [[0, SIDE], [0.5, [-0.12, -0.46, 0.1]], [0.95, HIP], [3.6, HIP]], elbow: [[0, [-0.45, -1, -0.5]], [0.95, [-1, 0, -0.55]], [3.6, [-1, 0, -0.55]]],
  },
  // up at the sky, his arm flung out, then a slap of his thigh
  fling: {
    len: 3.4,
    tall: [[0, 1.6], [0.35, 1.8], [0.95, 1.75], [1.2, 1.3], [2.6, 1.3], [3.4, 1.5]], turn: [[0, 0.5], [0.4, 0.25], [1.2, 0.35], [3.4, 0.35]],
    look: [[0, 0.8], [0.4, 0.55], [1.2, 0.5], [1.6, 0.2], [2.0, 0.6], [2.4, 0.25], [3.4, 0.7]], bow: [[0, -0.3], [0.38, -0.6], [0.95, -0.55], [1.25, 0.16], [2.6, 0.2], [3.4, -0.2]],
    squat: [[0, 0], [0.95, 0], [1.2, 0.05], [2, 0.03], [3.2, 0]],
    hand: [[0, SIDE], [0.38, [-0.4, -0.12, 0.2]], [0.95, [-0.38, -0.16, 0.2]], [1.14, [-0.07, -0.5, 0.04]], [1.24, [-0.12, -0.48, 0.07]], [3.4, SIDE]],
  },
  // it had to go in: knees give, head back, a hand to his cap
  agony: {
    len: 3.4,
    tall: [[0, 0.9], [0.4, 1.5], [1.5, 1.45], [2.2, 1.1], [3.4, 1.4]], turn: [[0, 0.5], [0.4, 0.4], [3.4, 0.35]],
    look: [[0, 0.8], [0.5, 0.5], [2.0, 0.4], [3.4, 0.6]], bow: [[0, 0], [0.4, -0.6], [1.4, -0.55], [2.1, 0.32], [3.4, 0.15]],
    squat: [[0, 0.02], [0.45, 0.17], [1.4, 0.15], [2.1, 0.05], [3, 0]], tilt: [[0, 0], [0.45, -0.05], [1.4, -0.05], [2.1, 0]],
    heel: [[0, [0, 0]], [0.45, [0.25, 0.4]], [1.4, [0.2, 0.35]], [2.0, [0, 0]]],
    hand: [[0, SIDE], [0.45, [-0.02, -0.02, 0.3]], [0.7, [0.06, 0.32, 0.06]], [1.5, [0.06, 0.32, 0.06]], [2.3, SIDE]], elbow: [[0, [-0.45, -1, -0.5]], [0.7, [-1, -0.3, 0.3]], [1.5, [-1, -0.3, 0.3]], [2.3, [-0.45, -1, -0.5]]],
    fist: [[0, 0]],
  },
  // hands on hips, staring after it
  stare: {
    len: 3.6,
    tall: [[0, 1.6], [3.4, 1.55]], turn: [[0, 0.9], [3.4, 0.85]], hips: [[0, 0.7], [3.4, 0.65]],
    look: [[0, 0.7], [1.6, 0.7], [2.0, 0.35], [2.4, 0.75], [2.8, 0.4], [3.4, 0.6]], bow: [[0, -0.3], [1.4, -0.28], [1.9, 0.12], [3.4, 0.05]],
    shift: [[0, 0], [0.8, 0.07], [3.4, 0.06]], squat: [[0, 0], [0.8, 0.02], [3.4, 0.02]],
    steps: [[1, 0.05, 0.5, 0.1, 0, 30]],
    hand: [[0, SIDE], [0.35, [-0.14, -0.44, 0.08]], [0.75, HIP], [3.6, HIP]], elbow: [[0, [-0.45, -1, -0.5]], [0.75, [-1, 0, -0.55]], [3.6, [-1, 0, -0.55]]],
  },
};
