// What the golfer does before a shot and once it's away: reads the putt, picks up his tee, pumps a fist, throws his arms out.
// Every one is a recorded person (see moves.js), played by whichever golfer's out there (see "recorded" in golfer.js):
//   rec    the recording; time: [[seconds in, seconds into the recording], …]; len: how long it's worth watching
//   ease   live ones start as the ball's still flying: when it takes over from the end of his swing
//   reach  when (in the recording) his hand is at the ball, or at the cup if cup is set; tee: how far his fingers are drawn to it (0–1)
//   over   for a live one that reaches: when his hips and each foot step across from where he hit it (see recorded())
//   settle for one before a shot: when (in the recording) he's at the ball, ready to hit it
//   yaw    turned round (degrees)
//   by     whose hand has the club: 0 his lead hand, 1 the other; hang: is it dangling from his fingers (0–1)
//   grab, stow   when he picks up his tee and pockets it; sets: he's putting it down instead, his ball on it; ball: it's his ball
//   fist   his free hand closed (0–1), if more than it was recorded
//   mid    when he's in the middle of what the camera should look at (seconds in)
// Curves are keys, [[seconds in, value], …].

export const smooth = (t) => t * t * (3 - 2 * t);
const clamp01 = (v) => Math.max(0, Math.min(1, v));
/** A value that goes from one key to the next, [[time, value], …]. */
export function keyed(keys, t) {
  let i = 0;
  while (i < keys.length - 1 && t >= keys[i + 1][0]) i++;
  const [t0, a] = keys[i];
  const [t1, b] = keys[Math.min(i + 1, keys.length - 1)];
  return a + (b - a) * (t1 > t0 ? smooth(clamp01((t - t0) / (t1 - t0))) : 0);
}
/** The same, straight from one to the next, and on at the last pace beyond the end. */
export function linear(keys, t) {
  let i = 0;
  while (i < keys.length - 2 && t >= keys[i + 1][0]) i++;
  const [t0, a] = keys[i];
  const [t1, b] = keys[i + 1];
  return a + ((b - a) * Math.max(0, t - t0)) / (t1 - t0);
}
/** Played at the speed it happened, from `from` seconds into the recording. */
const real = (from) => [[0, from], [20, from + 20]];

/** How a swing ends, for each size of it: from the moment it's struck (hit: when that is in the recording). */
const finish = (rec, hit, ease = [0.12, 0.5]) => ({ rec, live: true, ease, time: real(hit), len: 99, finish: true });

/** Standing about: to and fro through a quiet part of a recording, slowly, never stopping dead. */
const linger = (rec, a, b, slow = 1.6) => {
  const time = [];
  const w = (2.6 / ((b - a) * slow)) * 0.72;
  for (let t = 0; t <= 90; t += 0.2) time.push([t, (a + b) / 2 + ((b - a) / 2) * (0.82 * Math.sin(t * w) + 0.18 * Math.sin(t * w * 1.63 + 1))]);
  return { pre: true, rec, time, len: 1e9 };
};

export const ACTS = {
  // ── before a shot ──
  // comes in, sets his ball up on its tee, and walks round behind it to look down the line
  teeup: {
    pre: true, rec: 'teeup', yaw: -90, time: real(0.75), reach: 2.6, len: 4.7, grab: 2.2, sets: true,
    tee: [[0, 0], [1.1, 0], [1.6, 1], [2.25, 1], [2.75, 0]], fist: [[0, 0.7], [2.1, 0.7], [2.3, 0], [3, 0]],
  },
  teeup2: {
    pre: true, rec: 'teeup2', yaw: -90, time: real(1), reach: 2.9, len: 4.7, grab: 2.2, sets: true,
    tee: [[0, 0], [1.1, 0], [1.6, 1], [2.25, 1], [2.75, 0]], fist: [[0, 0.7], [2.1, 0.7], [2.3, 0], [3, 0]],
  },
  // walks in from behind the ball and takes his stance
  setup: { pre: true, rec: 'setup', time: real(1.2), settle: 6.4, len: 4, mid: 2.4 },
  setup2: { pre: true, rec: 'setup2', time: real(1.2), settle: 5.4, len: 3.4, mid: 2 },
  // down on his haunches where his ball came down, working the turf back in with his repair tool, then up again
  mend: {
    pre: true, rec: 'teeup', yaw: -90, time: [[0, 1.1], [1.1, 2.3], [1.5, 2.6], [1.85, 2.5], [2.2, 2.62], [2.55, 2.52], [2.9, 2.62], [3.2, 2.6], [5.2, 4.6]], reach: 2.6, len: 4.5, mends: [1.6, 3.1], grab: 0.01, stow: 4.2,
    tee: [[0, 0], [0.9, 0], [1.4, 1], [3.15, 1], [3.7, 0]], fist: [[0, 0.7], [4, 0.7]],
  },
  // crouches behind his ball to read the putt
  read: { pre: true, rec: 'read', time: real(1.4), settle: 10.9, len: 4.4, mid: 2 },
  // …or holds the putter up in front of him and lines it up
  plumb: { pre: true, rec: 'plumb', time: real(0.4), settle: 10.9, len: 4, mid: 2, by: [[0, 1]], hang: [[0, 0.6], [0.8, 1], [3.8, 1]] },

  // ── how each size of swing ends ──
  drive1: finish('drive1', 1.3, [0.5, 1.1]),
  drive2: finish('drive2', 1.25, [0.5, 1.1]),
  drive4: finish('drive4', 1.3, [0.5, 1.1]),
  pitch: finish('pitch', 0.95, [0.2, 0.6]),
  chipLong: finish('chipLong', 1.6),
  chip: finish('chip', 1.0),
  chipShort: finish('chipShort', 0.88),
  puttLong: finish('puttLong', 1.15),
  putt: finish('putt', 1.4),
  puttShort: finish('puttShort', 1.05),

  // ── as the ball flies ──
  // off to the right: waves it left with the club, again and again (go left!); and the other way for one that's gone left
  goLeft: { rec: 'watch', live: true, ease: [0.8, 1.7], time: real(0), len: 8 },
  goRight: { rec: 'steer', live: true, ease: [0.5, 1.2], time: real(0), len: 7.5 },
  // straight down for his tee as it flies
  pickup: {
    rec: 'post', live: true, ease: [0.55, 1.35], time: [[0, 0], [0.9, 0.15], [1.4, 0.6], [2.2, 1.65], [3.15, 2.73], [20.15, 19.73]], reach: 2.73, over: [[1.0, 2.3], [1.0, 1.45], [1.85, 2.35]], len: 9, grab: 3.18, stow: 4.6,
    tee: [[0, 0], [2.65, 0], [3.05, 1], [3.3, 1], [3.8, 0]],
  },
  // a poor one: spins away from it, then his arms out: where's that going?
  spin: { rec: 'bad2', live: true, ease: [0.3, 0.9], time: real(0.1), len: 5.5 },
  // worse: turns right away and walks it off
  turn: { rec: 'bad1', live: true, ease: [0.4, 1.1], time: real(0.6), len: 7.8 },
  // the worst: up go his hands, and he's doubled over
  despair: { rec: 'bad', live: true, ease: [0.3, 0.9], time: real(0.1), len: 7 },

  // ── once it's come to rest, after a full shot ──
  tee: { rec: 'post', time: real(1.5), reach: 2.73, len: 8, grab: 1.25, stow: 2.75, tee: [[0, 0], [0.75, 0], [1.15, 1], [1.4, 1], [1.9, 0]] },
  tee2: { rec: 'post2', time: real(2.2), reach: 3.5, len: 6, grab: 1.35, stow: 2.9, tee: [[0, 0], [0.75, 0], [1.2, 1], [1.5, 1], [2, 0]] },
  // stands and looks at it, a word with himself
  stare: { rec: 'bad', time: real(5.2), len: 3.8 },
  // arms out: what was that?
  what: { rec: 'bad1', time: real(5.6), len: 3.8 },
  // a hand up to the gallery
  wave: { rec: 'fetch', time: real(4.6), len: 2.8 },

  // ── a putt (or anything else) that's gone in, or finished dead ──
  // a small one: a step after it, and the fist
  pump: { rec: 'pump', time: real(1.6), len: 4.6, fist: [[0, 0.2], [0.5, 1], [3.6, 1], [4.4, 0.3]] },
  // a real one, swung up as he walks after it
  fist: { rec: 'fist', time: real(0.7), len: 3.6, fist: [[0, 0.2], [0.4, 1], [2.6, 1], [3.4, 0.3]] },
  // the big one: down, and up with both arms
  big: { rec: 'big', time: real(2.6), len: 5.4, fist: [[0, 0.3], [0.6, 1], [4.6, 1], [5.2, 0.5]] },
  // takes his ball out of the hole, and a hand up
  fetch: { rec: 'fetch', time: real(2.7), reach: 3.75, cup: true, len: 4.6, mid: 1.4, grab: 1.05, stow: 99, ball: true, tee: [[0, 0], [0.5, 0], [0.9, 1], [1.2, 1], [1.7, 0]], fist: [[0, 0], [0.85, 0], [1.1, 0.65], [6, 0.65]] },

  // ── …or that hasn't ──
  // knees go, and round he comes, arms out
  miss: { rec: 'miss', time: real(1.5), len: 6 },
  // sinks right down
  crouch: { rec: 'crouch', time: real(1.1), len: 5.8 },

  // ── a caddie, and you listening to him (see caddie.js and confab.js) ──
  restHip: linger('post', 7.9, 9.3),
  restEasy: linger('post2', 6.7, 8.3),
  restQuiet: linger('bad', 7.7, 8.9),
  listen: linger('post2', 6.8, 8.2, 1.3),
  stroll: { pre: true, rec: 'walk', time: real(0), len: 5 },
  // his hand going as he explains; an arm out down the line: there; both hands: what can you do?
  tell: { pre: true, rec: 'bad', time: [[0, 5.35], [2.1, 7.35], [2.5, 7.55], [5, 5.6], [7.1, 7.4], [7.6, 7.6], [60, 7.8]], len: 7.6 },
  point: { pre: true, rec: 'plumb', time: [[0, 0.5], [0.95, 1.45], [4.6, 3.2], [5.5, 4.9], [6.7, 6.2], [60, 6.4]], len: 6.7, finger: [[0, 0], [0.5, 0], [0.95, 1], [5.2, 1], [6.1, 0]] },
  shrug: { pre: true, rec: 'bad1', time: [[0, 5.6], [2.1, 7.7], [60, 7.9]], len: 2.1 },
};
