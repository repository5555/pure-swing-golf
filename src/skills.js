// Your golfer’s skills and what each one does to the swing pad. 0–100; at 50 the ball, lane and distances are as they are without them. On trial: they're
// for trying out (the Golfer Skills panel), and off unless you switch them on.
import { clamp } from './util.js';

export const SKILLS = [
  { id: 'power', name: 'Power', does: 'More yards, most of all off the tee' },
  { id: 'strike', name: 'Ball Striking', does: 'Bigger ball and sweet spot' },
  { id: 'steady', name: 'Consistency', does: 'Pushes yellow and red further down' },
  { id: 'shape', name: 'Shot Shaping', does: 'More room to choose how much it draws or fades' },
  { id: 'spin', name: 'Spin', does: 'More backspin, and more you can add' },
  { id: 'craft', name: 'Shot Making', does: 'Change loft and stance without the ball shrinking' },
  { id: 'short', name: 'Short Game', does: 'Bigger ball on chips, pitches and sand shots' },
  { id: 'putt', name: 'Putting', does: 'Bigger ball and more forgiving on putts' },
  { id: 'read', name: 'Green Reading', does: 'More dots, finer breaks and more of the line when you read a putt' },
  { id: 'nerve', name: 'Nerve', does: 'Steadier hands when it’s tense, and bad shots hurt less' },
];
export const PRESETS = {
  rookie: ['Rookie', { power: 25, strike: 20, steady: 15, shape: 15, spin: 10, craft: 15, short: 20, putt: 25, read: 20, nerve: 20 }],
  club: ['Club Player', { power: 50, strike: 50, steady: 50, shape: 50, spin: 50, craft: 50, short: 50, putt: 50, read: 50, nerve: 50 }],
  pro: ['Tour Pro', { power: 85, strike: 88, steady: 90, shape: 88, spin: 90, craft: 88, short: 88, putt: 85, read: 88, nerve: 85 }],
};
/** In the zone from here up, till your confidence is back below the second. */
export const HOT = [90, 78];

/** 0 gives lo, 50 mid, 100 hi. */
const scale = (v, lo, mid, hi) => (v < 50 ? lo + ((mid - lo) * v) / 50 : mid + ((hi - mid) * (v - 50)) / 50);

/** The most spin you can put on it either way (0–1). */
export const spinLimit = (S) => scale(S.spin, 0.2, 0.6, 1);

/**
 * How much of a stretch the set-up is, 0 (easy) to 1: loft and stance, each as a share of all there is, past what you can do comfortably.
 */
export function strainOf(S, { loft = 0, stance = 0 }) {
  const ease = scale(S.craft, 0.1, 0.4, 0.92);
  const over = (x) => clamp((Math.abs(x) - ease) / (0.35 + 0.5 * (1 - ease)), 0, 1);
  const a = over(loft);
  const b = over(stance);
  return { loft: a, stance: b, all: Math.min(1, Math.max(a, b) + 0.5 * Math.min(a, b)) };
}

/** How much more it spins off his irons than the game's own, and how much grass and sand throw his short ones off. */
export const spinFor = (S) => scale(S.spin, 0.9, 1, 1.12);
export const scatterFor = (S) => scale(S.short, 1.35, 1, 0.5);

/** What it all comes to on the pad (for setDifficulty). conf: confidence, 0–100; short: a chip, a pitch or out of sand by the green. */
export function padFor(S, conf, { putter = false, short = false, strain = 0, zone = false } = {}) {
  const c = zone ? 50 : conf; // (in the zone the ball's as big as it gets)
  const push = scale(S.steady, -0.09, 0, 0.09) + scale(S.power, -0.04, 0, 0.05);
  const k = strain;
  const ball = putter ? S.putt : short ? S.short : S.strike;
  const hold = putter ? S.putt : short ? S.short : S.steady;
  return {
    ball: scale(ball, 0.74, 1, 1.38) * scale(c, 0.78, 1, 1.24) * (1 - 0.36 * k),
    tol: scale(hold, 0.75, 1, 1.35) * (1 - 0.3 * k),
    luck: scale(hold, 1.5, 1, 0.5) * scale(c, 1.35, 1, 0.75) * (1 + 0.7 * k),
    warnAt: 0.85 + push,
    redAt: 1 + push,
    gate: scale(S.shape, 0.8, 1, 1.25), // how wide the gate to swing through is, and the mark past the ball
    tight: scale(S.shape, 0.36, 0.66, 1.05) / scale(S.shape, 0.8, 1, 1.25), // …and how narrow they are for a draw or a fade
    strain: k,
  };
}
/** How well he reads a green, and how steady his hands are when it's tense, for each level: when his skills don't count. */
export const READS = { beginner: 92, easy: 78, medium: 62, hard: 42, expert: 24, realism: 24 };
const SHAKY = { beginner: 0.3, easy: 0.5, medium: 0.75, hard: 0.95, expert: 1.15, realism: 1.15 };
/**
 * How much his hands shake, 0 to 1. heat: how much this hole means (see moment.js); more: what this one shot adds to that (to win it, say);
 * S, conf: his skills and confidence, if they count. In the zone they don't shake at all.
 */
export function shakes({ heat = 0, more = 0, putt = false, level = 'medium', S = null, conf = 50, zone = false }) {
  if (zone) return 0;
  const tense = heat + more + (S ? clamp((38 - conf) / 38, 0, 1) * 0.45 : 0);
  return clamp(((tense - 0.3) / 0.6) * (S ? scale(S.nerve, 1.3, 0.75, 0.2) : SHAKY[level] ?? 0.75) * (putt ? 1.2 : 1), 0, 1);
}
export const reachFor = (S) => scale(S.power, 0.82, 1, 1.15);

/**
 * Skills grow by being used well. What a swing, then where it finished, did for which: { skill: how much }, before it's harder to
 * get better the better you are (see grown).
 */
export function practised(r, { short, strain = 0, spin = 0, conf = 50 }) {
  if (r.putter || r.tapIn || r.whiff) return {};
  const pure = r.contactLabel === 'Pure';
  if (!pure && r.contactLabel !== 'Solid') return {};
  const k = pure ? 1 : 0.4;
  const g = {};
  if (r.did && Math.abs(r.bend) > 0.15) g.shape = 1.3 * k;
  if (short) g.short = 0.6 * k;
  else g.strike = pure ? 0.8 : 0;
  if (!short && r.rawPower >= r.warnAt) {
    g.power = 0.7 * k;
    if (r.rawPower <= r.redAt + 0.02) g.steady = 0.8 * k;
  }
  if (strain > 0.15) g.craft = 1.2 * k;
  if (Math.abs(spin) > 0.15) g.spin = 0.9 * k;
  if (conf < 40 && pure) g.nerve = 1;
  return g;
}
export function finished({ what, putt, from, left, short, under = 0, read = false }) {
  const g = {};
  if (putt && read && from > 2.5 && (what === 'holed' || left < 0.7)) g.read = Math.min(1.6, 0.5 + from * 0.08);
  if (putt && what === 'holed' && from > 1.6) g.putt = Math.min(1.8, 0.4 + from * 0.12);
  else if (putt && what === 'rest' && from > 8 && left < 1) g.putt = 0.6;
  else if (!putt && short && (what === 'holed' || left < 3)) g.short = what === 'holed' ? 3 : left < 1.3 ? 1.6 : 0.9;
  if (what === 'holed' && under >= 0) g.nerve = 0.5 + 0.5 * under;
  return g;
}
export const grown = (v, by) => Math.min(100, v + by * Math.max(0.12, 1.25 - v / 88));

/** How a strike (then what came of it) moves your confidence. */
const STRUCK = { Pure: 9, Solid: 4, Thin: -6, Heavy: -6, Toe: -7, Heel: -7, 'Mis-hit': -5, Topped: -13, Chunked: -13, Shank: -17 };
const nerved = (S, d) => Math.round(d * (d < 0 ? scale(S.nerve, 1.6, 1, 0.45) : scale(S.nerve, 0.8, 1, 1.25)));
export function afterStrike(S, r) {
  if (r.whiff) return nerved(S, -15);
  let d = STRUCK[r.contactLabel] ?? 0;
  if (r.putter) d = d > 0 ? d / 3 : d / 2; // (it's where a putt finishes that counts)
  if (/Hook|Slice/.test(r.shape)) d = Math.min(d, 0) - 4;
  return nerved(S, d);
}
/** what: 'lost' (water, out of bounds), 'holed' or 'rest'; from, left: yards to the hole before and after; under: strokes below par, once it's in. */
export function afterShot(S, { what, putt, from, left, under = 0, lie }) {
  if (what === 'lost') return nerved(S, -14);
  if (what === 'holed') return nerved(S, (putt ? clamp(from * 1.1, 1, 16) : 16) + (under > 0 ? 8 * under : under < 0 ? Math.max(-14, 7 * under) : 2));
  if (putt) return from < 1.7 ? nerved(S, -11) : left > Math.max(1.4, from * 0.2) ? nerved(S, -5) : 0;
  if (lie === 'green') return nerved(S, left < 3 ? 9 : left < 7 ? 6 : 3);
  if (lie === 'bunker') return nerved(S, -4);
  return 0;
}
