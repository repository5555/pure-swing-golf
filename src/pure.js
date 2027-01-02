// The Pure Swing Score: one number, 1 to 100, for how near a swing came to a perfect one. 100's dead on the line the whole way down, through the
// middle of the gate, back and through at just the right speeds, off the very middle of the face and out by the mark. It's measured against that
// perfect swing, not against how forgiving the level is, so a 90's a 90 on Beginner and on Expert.
import { callLine } from './softpad.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** 1 within a (as good as perfect), falling away to 0 at b. */
const near = (v, a, b) => clamp(1 - (Math.abs(v) - a) / (b - a), 0, 1);

/** What each part's worth: [name, points, key]. */
const SWING = [['Line', 22, 'line'], ['Downswing', 20, 'down'], ['Strike', 16, 'strike'], ['Gate', 13, 'gate'], ['Finish', 13, 'out'], ['Backswing', 8, 'back'], ['How Far Back', 8, 'far']];
const PUTT = [['Line', 30, 'line'], ['Through Speed', 27, 'down'], ['Square', 18, 'out'], ['Strike', 15, 'strike'], ['Backstroke', 10, 'back']];

/** r: a swing's result, with its stroke. Gives { score, parts: [[name, got, of]], tone } or null if there's nothing to go by. */
export function pureOf(r) {
  const S = r?.stroke;
  if (!S || r.tapIn || S.samples.length < 4) return null;
  const { samples: s, geo: g, want = 1 } = S;
  const u = (g.half ?? g.ballX) * 0.3; // (a finger's width, more or less)
  let top = 0;
  for (let i = 1; i < s.length; i++) if (s[i].y >= s[top].y) top = i;
  // how far from the dots, over the whole of the way down
  const C = r.putter ? null : callLine(g, r.call || 0);
  let [sum, far] = [0, 0];
  for (let i = top + 1; i < s.length; i++) {
    const step = Math.max(0, s[i - 1].y - s[i].y);
    sum += Math.abs(s[i].x - (C ? C.x(s[i].y) : g.arcX(s[i].y))) * step;
    far += step;
  }
  const off = sum / Math.max(1, far) / u;
  const q = {
    line: near(off, 0.04, 1.1),
    down: near(r.paceLn, 0.03, 0.75),
    back: near(Math.log(r.tempo / r.idealTempo), 0.1, 1.2),
    strike: near(r.strikePx / u, 0.05, 1.2),
    gate: near((r.gateDx ?? 0) / u, 0.06, 1.4),
    out: near(r.putter ? r.fingerAngle : r.exitDeg ?? 0, r.putter ? 0.7 : 1, r.putter ? 13 : 25),
    far: near(r.rawPower - (want >= 0.97 ? 0.975 : want), 0.025, 0.22),
  };
  const parts = (r.putter ? PUTT : SWING).map(([name, of, k]) => [name, q[k] * of, of]);
  let score = Math.round(parts.reduce((a, p) => a + p[1], 0));
  if (r.shank) score = Math.min(score, 25);
  else if (/Topped|Chunked/.test(r.contactLabel)) score = Math.min(score, 55);
  score = clamp(score, 1, 100);
  return { score, parts, tone: toneOfScore(score) };
}
/** Green, yellow or red. */
export const toneOfScore = (v) => (v >= 80 ? 'good' : v >= 60 ? 'ok' : 'bad');
/** …and in a word or two. */
export const wordOf = (v) => (v >= 100 ? 'Perfect' : v >= 95 ? 'Nearly Perfect' : v >= 88 ? 'Superb' : v >= 80 ? 'Very Good' : v >= 70 ? 'Good' : v >= 60 ? 'Fair' : v >= 40 ? 'Loose' : 'Rough');

// ── the ones you've hit: this round's, and your best ever ──
const KEY = 'pureSwing.pureBest';
export const PURE = { round: [], best: 0 };
try {
  PURE.best = +localStorage.getItem(KEY) || 0;
} catch {
  /* private browsing */
}
/** Onto the list. Gives true if it's the best you've ever hit (and a good one). n: the swing it was, for a mulligan. */
export function notePure(score, n) {
  PURE.round = PURE.round.filter((q) => q.n !== n);
  PURE.round.push({ n, score });
  if (score <= PURE.best) return false;
  PURE.best = score;
  try {
    localStorage.setItem(KEY, String(score));
  } catch {
    /* private browsing */
  }
  return score >= 80;
}
export const pureAverage = () => (PURE.round.length ? Math.round(PURE.round.reduce((a, q) => a + q.score, 0) / PURE.round.length) : 0);
