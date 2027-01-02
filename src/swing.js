// The swing pad: touch the ball, pull down (backswing), swing up through it.
// Everything about the shot comes from how that finger/mouse stroke was made.
import { clamp, gauss, deg } from './util.js';
import { lanes, laneAt, callLine, callFor, leanOf, pool } from './softpad.js';
import { headPic, debrisOf, sinkOf } from './closeup.js';
import { Turf } from './turf.js';
import { SUN } from './clubart.js';
import { drawGolfBall } from './ballart.js';
import { HAND, putText } from './hand.js';
import { pureOf } from './pure.js';

const SAND_LINE = 2 / 0.84; // where to go into the sand for a splash shot: two inches behind the ball, in balls' radii

/** Which way the swing meter runs: straight up and down, or round the club's own arc. */
export const METER = { straight: true };

/** Knobs for the feel of the swing. Tweak these to make it easier or harder. */
export const TUNING = {
  ballYFrac: 0.2, // where the ball sits in the pad (fraction of pad height)
  ballXFrac: 0.56, // a little right of centre, so the arc has room on the golfer's side
  ballR: 21, // ball radius on the pad (px)
  // The club swings on an arc around the golfer (a right-hander stands to the left of the ball):
  // back and inside, square at the ball, then inside again on the follow-through.
  arcDepth: 0.21, // how far inside the arc is at a full backswing (fraction of pad width)
  backswingFrac: 0.69, // pull this far below the ball (fraction of pad height) = 100% power
  addressRadius: 56, // how close to the ball (px) your touch must start
  reverseThreshold: 10, // px of upward movement that counts as starting the downswing
  idealTempo: 3.0, // backswing time ÷ downswing time (tour players are ~3:1)
  idealTempoPutt: 2.0,
  tempoTolerance: 0.4, // how far (log-ratio) from ideal still counts as perfect
  idealDownswing: (p) => 0.11 + 0.15 * Math.min(p, 1), // seconds from top to impact
  paceTolerance: 0.25, // how far (log-ratio) from ideal pace still counts as perfect
  straightTolerance: 0.08, // max sideways wobble, as a fraction of swing length
  pathScale: 0.4, // finger angle (relative to the arc) → club path degrees
  maxPath: 14,
  faceFromPace: 14, // putts: degrees of face rotation per unit of pace error
  // A full swing's speed doesn't bend the ball unless it's a long way out: then too fast shuts the face, too slow leaves it open.
  bendFrom: 0.22, // how far (log-ratio) from the ideal pace before it does
  bendRate: 6, // degrees of face per unit past that
  // What a harder swing gets you, and what it risks: the sweet spot shrinks from 85% power on, more past 100%, and with speed.
  speedBonus: 0.05, // extra distance from a quick downswing, if it's struck well
  lineBonus: 0.02, // …and from a full swing that stays on the dotted line
  risk: 1,
  pull: 0, // in the zone: how strongly the finger's drawn to the dotted line
  // Where the downswing crosses the ball = where on the club face you hit it.
  sweetSpot: 7.5, // px either side of the ball's centre that still counts as a centre strike
  strikeRadius: 26, // px: pass further from the centre than this and you miss the ball completely
  gearEffect: 3.5, // degrees of curve from a toe/heel strike (toe draws, heel fades)
  // Set by setDifficulty() — Hard is the values above with these all at 1.
  level: 'expert',
  spanScale: 1, // how gently scores fall away once outside tolerance
  aim: 1, // how much swing faults turn into a crooked path / face
  luck: 1, // random face scatter
  shankAt: 0.6, // strike offset (0 middle … 1 edge) that shanks
  missPenalty: 1, // distance lost from poor contact, off-centre strikes and a slow downswing
  overswingPenalty: 1,
  warnAt: 0.85, // how far back the lane turns yellow (the sweet spot starts to shrink)…
  redAt: 1, // …and red: past here it's an overswing
  // Every full shot's a line (see callLine in softpad.js): down through a gate, straight through the ball, and out by a mark.
  // fan: [how far off the mark still counts, as far out to the side as makes any sense], degrees.
  fan: null,
  gate: 0.28, // half the width of the gate, as a share of the ground there is beside the ball
  tight: 0.7, // …and how much narrower both are for a draw or a fade: those have to be earned
  hitR: 21, // how big the ball counts as for the strike (it stops growing on the screen well before it stops getting easier to hit)
  commit: 11, // how far (degrees) your line can turn at the ball and still count as straight through it
  strain: 0, // …and how much of a stretch the set-up is, 0–1
};

/**
 * Difficulty: all but Expert widen every tolerance and soften every penalty, so a swing that is
 * close to right still produces the shot you meant. Expert is the game as originally tuned.
 * The ball on the pad is biggest on Beginner and smallest on Expert, and the strike zone (sweet spot and
 * how far off-centre still makes contact) grows and shrinks with it: you have to swing through the ball.
 */
export const LEVELS = {
  beginner: { ball: 35, tol: 3.2, sweet: 1.95, exit: 23, gate: 0.44, reach: 1.73, aim: 0.2, luck: 0.15, shank: 2, miss: 0.25, over: 0.38, risk: 0.3 },
  easy: { ball: 28, tol: 2.6, sweet: 1.85, exit: 20, gate: 0.38, reach: 1.73, aim: 0.28, luck: 0.25, shank: 2, miss: 0.4, over: 0.5, risk: 0.4 },
  medium: { ball: 23, tol: 1.6, sweet: 1.55, exit: 16, gate: 0.3, reach: 1.23, aim: 0.62, luck: 0.55, shank: 0.8, miss: 0.7, over: 0.75, risk: 0.75 },
  hard: { ball: 20.5, tol: 1.3, sweet: 1.3, exit: 12.5, gate: 0.24, reach: 1.12, aim: 0.8, luck: 0.77, shank: 0.7, miss: 0.85, over: 0.88, risk: 0.88 },
  expert: { ball: 18, tol: 1, sweet: 1.05, exit: 10, gate: 0.19, reach: 1, aim: 1, luck: 1, shank: 0.6, miss: 1, over: 1, risk: 1 },
  // (a career's own: harder than Expert at 18, and about Medium for the best there is. See realism)
  realism: { ball: 17, tol: 0.95, sweet: 1, exit: 9, gate: 0.17, reach: 1, aim: 1, luck: 1.1, shank: 0.6, miss: 1.05, over: 1.05, risk: 1.05 },
};
const REAL = { ...LEVELS.realism };
/** How Realism is for somebody this good (0–99, all told). Gives true if that's changed. */
export function realism(ovr) {
  const k = Math.round(clamp((ovr - 44) / 46, 0, 1) * 50) / 50;
  if (LEVELS.realism.at === k) return false;
  const to = LEVELS.medium;
  for (const id of Object.keys(REAL)) LEVELS.realism[id] = REAL[id] + (to[id] - REAL[id]) * k;
  LEVELS.realism.at = k;
  return true;
}
const BASE = { ...TUNING };
/**
 * How touchy the swing is. feel: 0 (calm: easiest to do what you meant) … 50 (as it comes) … 100 (sharp: every wobble counts). A tablet's swing is a whole arm's, not a thumb's: the
 * finger goes twice as far in the same moment, so there it gets longer to do it in, and more room either side.
 */
export const TOUCH = { feel: 50, tablet: false };
const touchNow = () => {
  const q = (TOUCH.feel - 50) / 50;
  const [k, t] = q < 0 ? [1 - q * 0.75, 1 - q * 0.25] : [1 - q * 0.32, 1 - q * 0.11];
  return TOUCH.tablet ? [k * 1.3, t * 1.2] : [k, t];
};
export function setTouch(feel, tablet = TOUCH.tablet) {
  Object.assign(TOUCH, { feel: clamp(feel, 0, 100), tablet });
  setDifficulty(...lastSet);
}
/** The pad's own size: the ball and everything measured from it grow with it. */
const PAD = { k: 1, w: 156 };
let lastSet = ['medium'];
export function sizePad(w, h) {
  const k = clamp(Math.min(w / 138, h / 400), 0.75, 1.5);
  if (Math.abs(k - PAD.k) < 0.01 && w === PAD.w) return;
  Object.assign(PAD, { k, w });
  setDifficulty(...lastSet);
}
/**
 * zone: in the zone, where the ball looks huge, the club finds the line by itself and little goes wrong.
 * K: what your golfer's skills do to it (padFor in skills.js), if they're on.
 */
export function setDifficulty(level, zone = false, K = null) {
  lastSet = [level, zone, K];
  const L = LEVELS[level] ? LEVELS[level] : LEVELS.medium;
  // (past a fair size the ball only grows a little more: any bigger and there's no room left to swing. What's easier is the strike.)
  const full = L.ball * (zone ? 1.4 : 1) * (K?.ball ?? 1);
  const ball = Math.min((full < 21 ? Math.max(9, full) : Math.min(24, 21 + (full - 21) * 0.15)) * PAD.k, PAD.w * 0.175);
  const hitR = ball + 0.55 * (Math.min(full, 40) * PAD.k - ball);
  const [give, longer] = touchNow();
  const tol = L.tol * (K?.tol ?? 1) * give;
  const wide = 1 + (give - 1) * 0.6;
  const size = hitR / BASE.ballR;
  Object.assign(TUNING, BASE, {
    level: LEVELS[level] ? level : 'medium',
    zone,
    pull: zone ? 0.5 : 0,
    ballR: ball,
    hitR,
    addressRadius: BASE.addressRadius * PAD.k,
    commit: BASE.commit * tol,
    tempoTolerance: BASE.tempoTolerance * tol,
    paceTolerance: BASE.paceTolerance * tol,
    straightTolerance: BASE.straightTolerance * tol,
    spanScale: tol,
    sweetSpot: BASE.sweetSpot * L.sweet * size * wide,
    strikeRadius: BASE.strikeRadius * L.reach * size * wide,
    idealDownswing: (p) => BASE.idealDownswing(p) * longer,
    aim: L.aim,
    luck: L.luck * (zone ? 0.5 : 1) * (K?.luck ?? 1),
    shankAt: L.shank,
    missPenalty: L.miss,
    overswingPenalty: L.over,
    bendFrom: BASE.bendFrom * tol,
    risk: L.risk * (zone ? 0.5 : 1),
    // (the harder the level, the narrower the gate and the mark; the better the golfer, the wider)
    fan: [clamp(L.exit * (K?.gate ?? 1) * (zone ? 1.2 : 1) * wide, 7, 28), 46],
    gate: clamp(L.gate * (K?.gate ?? 1) * (zone ? 1.25 : 1) * wide, 0.13, 0.55),
    tight: (K?.tight ?? BASE.tight) * (zone ? 0.9 : 1),
    ...(K && { warnAt: K.warnAt, redAt: K.redAt, strain: K.strain }),
  });
}

/** The furthest a backswing counts for. */
export const mostPower = () => TUNING.redAt + 0.08;
/** How much of the sweet spot a swing gives up: from 85% power on, more past 100%, and with a quick downswing. */
export const riskOf = (power, paceLn = 0) => TUNING.risk * (clamp((power - TUNING.warnAt) / 0.15, 0, 1) * 0.2 + clamp((power - TUNING.redAt) / 0.12, 0, 1) * 0.3 + clamp((paceLn - 0.08) / 0.5, 0, 1) * 0.2);

/** How far below the ball the gate is: a good way back, but not past where a swing that only needs to go a little way starts from (want: how hard it's to be hit). */
export const gateFor = (lmax, want = 1, br = 20) => Math.max(br * 2.6, lmax * Math.min(0.7, 0.77 * want));
/** Half the width of the gate (px) and of the mark (degrees) for a shot called that big: a draw or a fade's are narrower, the more so the bigger it is. */
export const gateHalf = (g, call) => {
  if (!call) return g.half * TUNING.gate;
  const room = Math.min(g.half, 0.5 * g.half + 37); // (a wide pad doesn't make it that much wider)
  return Math.max(0.085 * room, room * TUNING.gate * TUNING.tight * (1 - 0.18 * Math.abs(call)));
};
export const markHalf = (call) => (call ? Math.max(4, TUNING.fan[0] * TUNING.tight * (1 - 0.12 * Math.abs(call))) : TUNING.fan?.[0] || 15);
/** …and where a swing that went back L is judged by it: there, if it went back that far. */
const gateAt = (g, L) => (L > (g.gate ?? 0.6 * g.lmax) * 1.08 ? g.gate ?? 0.6 * g.lmax : 0.72 * L);
/** How far above the middle of the ball the way out's judged. */
const outAt = (g) => Math.min(g.ballY - 14, g.br * 2.1);

const score = (err, tol, span) => clamp(1 - Math.max(0, err - tol) / span, 0, 1);

/**
 * Turn the recorded stroke into swing numbers.
 * samples: [{x, y, t}] in pad pixels / seconds, from address to just before impact.
 * out: { a, e, fade }: which way it went on past the ball, degrees right of straight up, seen from the middle of the ball (for the
 * zones) and from where it was struck (how straight a line that was); fade: how much it had slowed (1: not at all).
 */
export function analyzeSwing(samples, impact, geo, putter, out = null, call = 0) {
  const { ballX, ballY, lmax } = geo;
  let maxY = -Infinity;
  for (const s of samples) maxY = Math.max(maxY, s.y);
  const L = Math.max(1, maxY - ballY);
  const rawPower = L / lmax;
  const overswing = putter ? 0 : Math.max(0, rawPower - TUNING.redAt);
  const power = Math.min(rawPower, putter ? 1 : mostPower());

  const iStart = Math.max(0, samples.findIndex((s) => s.y - Math.max(ballY, samples[0].y) > 5)); // (from the club's face, which sits a little behind the ball)
  const iTopArrive = Math.max(0, samples.findIndex((s) => s.y >= maxY - 4));
  let iTopLeave = iTopArrive;
  for (let i = iTopArrive; i < samples.length; i++) if (samples[i].y >= maxY - 4) iTopLeave = i;

  const tB = Math.max(0.04, samples[iTopArrive].t - samples[iStart].t);
  const tD = Math.max(0.02, impact.t - samples[iTopLeave].t);
  const pause = Math.max(0, samples[iTopLeave].t - samples[iTopArrive].t);
  const tempo = tB / tD;
  const idealTempo = putter ? TUNING.idealTempoPutt : TUNING.idealTempo;
  const tempoLn = Math.log(tempo / idealTempo);
  const T = TUNING;
  const tempoScore = score(Math.abs(tempoLn), T.tempoTolerance, 0.9 * T.spanScale);

  const idealD = TUNING.idealDownswing(power) * (putter ? 1.5 : 1);
  const paceLn = Math.log(idealD / tD); // + means faster than ideal
  const paceScore = score(Math.abs(paceLn), T.paceTolerance, 0.8 * T.spanScale);

  // Straightness: biggest wobble away from a smooth arc-shaped downswing. Measured from the ideal
  // arc, with any steady lean (in-to-out / out-to-in) taken out — that's the path, not a wobble.
  const arcX = geo.arcX || (() => ballX);
  const A = samples[iTopLeave];
  const B = impact;
  const resA = A.x - arcX(A.y);
  const resB = B.x - arcX(B.y);
  const spanY = Math.max(1, A.y - B.y);
  let maxDev = 0;
  let sumDev = 0;
  // (a draw or a fade can lean away from the dots all the way down, or bend away and hold off to one side of them until the
  // ball's near: whichever this is closer to is what it's measured by)
  let maxHeld = 0;
  let sumHeld = 0;
  let maxArc = 0;
  let sumArc = 0;
  for (let i = iTopLeave; i < samples.length; i++) {
    const s = samples[i];
    const k = clamp((A.y - s.y) / spanY, 0, 1);
    const dev = Math.abs(s.x - arcX(s.y) - (resA + (resB - resA) * k));
    maxDev = Math.max(maxDev, dev);
    // (by how far it's come, not how long it took: the slow start of it would count for too much)
    const held = Math.abs(s.x - arcX(s.y) - (resB + (resA - resB) * (Math.tanh(2 * (1 - k)) / Math.tanh(2))));
    maxHeld = Math.max(maxHeld, held);
    const u = 1 - k;
    const arc = Math.abs(s.x - arcX(s.y) - (resB + (resA - resB) * (2 * u - u * u))); // (or one gentle curve all the way)
    maxArc = Math.max(maxArc, arc);
    if (i > iTopLeave) {
      const far = Math.max(0, samples[i - 1].y - s.y);
      sumDev += dev * far;
      sumHeld += held * far;
      sumArc += arc * far;
    }
  }
  maxDev = Math.min(maxDev, maxHeld, maxArc);
  sumDev = Math.min(sumDev, sumHeld, sumArc);
  // How closely it kept to the dotted line, 0 … 1 (a draw or a fade leans steadily away from it: that's not held against it).
  const lineScore = clamp(1 - (sumDev / spanY / T.hitR - 0.07) / 0.25, 0, 1);
  // …and how near to the dots themselves, all the way down from where it turned: in half-widths of the gate, 1 … 0.
  let onLine = 1;
  let drift = 0; // (which side of them, mostly: + to the right)
  const near = (shot) => {
    const C = callLine(geo, shot);
    const room = gateHalf({ half: geo.half ?? ballX }, shot);
    let sum = 0;
    let side = 0;
    let far = 0;
    for (let i = iTopLeave + 1; i < samples.length; i++) {
      const s = samples[i];
      const step = Math.max(0, samples[i - 1].y - s.y);
      // (the very top of a big swing doesn't matter as much as the way into the ball)
      const w = step * (1.25 - 0.6 * clamp((s.y - ballY) / lmax, 0, 1));
      const d = (s.x - C.x(s.y)) / room;
      sum += Math.min(2, Math.abs(d)) * w;
      side += d * w;
      far += w;
    }
    const m = sum / Math.max(1, far);
    return [clamp(1 - (m - 0.42) / 1.05, 0, 1), side / Math.max(1, far)];
  };
  if (!putter && T.fan) [onLine, drift] = near(call);
  const straightErr = maxDev / Math.max(L, 30);
  const straightScore = score(straightErr, T.straightTolerance, 0.22 * T.spanScale);

  // Path: direction the finger travelled through the last part of the downswing.
  let P = A;
  for (let i = iTopLeave; i < samples.length; i++) {
    if (samples[i].y <= ballY + 0.45 * L) {
      P = samples[i];
      break;
    }
  }
  if (P.y - B.y < 8) P = A;
  // Compared with the arc over the same stretch: + = coming from inside the arc (in-to-out).
  const arcDx = arcX(B.y) - arcX(P.y);
  let fingerAngle = deg(Math.atan2(B.x - P.x - arcDx, P.y - B.y));
  // A small lean's a slip, and forgiven on the easier levels; a big one's meant, and gets its draw or fade on all of them.
  const lean = Math.abs(fingerAngle);
  let meant = putter ? 0 : clamp((lean - 5) / 8, 0, 1);
  const aimBy = T.aim + Math.max(0, 0.62 - T.aim) * clamp((lean - 7) / 6, 0, 1) * (putter ? 0 : 1);
  let path = clamp(fingerAngle * T.pathScale * aimBy, -T.maxPath, T.maxPath);
  let wild = 0;
  let came = 0; // (which side it came down, 1 a draw's, -1 a fade's, 0 the middle, and which it went out on)
  let went = 0;
  let gateOff = 0; // (how far off the middle of the gate it came down, and off the mark it went out: 1 is the edge; + to the right)
  let exitOff = 0;
  let gateDx = 0; // (the same in pixels, and in degrees: for the Pure Swing Score)
  let exitDeg = 0;
  let out2 = 0;
  let route = 0;
  let turn = 0; // (how far its line turned at the ball: 0 is straight on through it)
  let did = false; // (did what was called)
  let bend = 0; // how much of a draw (+) or a fade (-) was asked for: 0 none … 1 all there is
  if (T.fan && out != null && !putter) {
    // Through the gate for the shot you called and out by its mark, and that's the shot. If not, where it came down and where it
    // went out, together: the further to the side, the more it bends. One without the other isn't a line through the ball: it bends
    // less, and it's struck worse.
    const [z0, z1] = T.fan;
    const at = (y) => {
      let i = iTopLeave;
      while (i < samples.length - 1 && samples[i].y > y) i++;
      const b = samples[i];
      const p = samples[Math.max(iTopLeave, i - 1)];
      return p.x + (b.x - p.x) * (p.y > b.y ? clamp((p.y - y) / (p.y - b.y), 0, 1) : 1);
    };
    const P = callLine(geo, call);
    const half = geo.half ?? ballX;
    const dG = gateAt(geo, L);
    const xG = at(ballY + dG);
    gateDx = xG - P.x(ballY + dG);
    gateOff = gateDx / gateHalf({ half }, call);
    const inLean = leanOf(geo, arcX(ballY + dG) - xG, dG);
    const u = outAt(geo);
    out2 = leanOf(geo, Math.tan((clamp(out.a, -80, 80) * Math.PI) / 180) * u, -u);
    exitDeg = out2 - P.lean;
    exitOff = exitDeg / markHalf(call);
    came = Math.abs(inLean) > z0 * 0.7 ? Math.sign(inLean) : 0;
    went = Math.abs(out2) > z0 ? Math.sign(out2) : 0;
    const past = Math.max(0, Math.abs(out2) - z1);
    const lean2 = 0.42 * inLean + 0.58 * out2;
    did = Math.abs(gateOff) <= 1 && Math.abs(exitOff) <= 1;
    bend = did ? call : callFor(lean2, z0);
    route = (did && call) || (went && came === went) ? 1 : 0;
    // (a draw or a fade he swung for without calling it has a line of its own)
    if (route && bend !== call) onLine = Math.max(onLine, call ? 0.5 : 0.6, near(bend)[0] * (call ? 0.8 : 0.95));
    // how straight it went through: the way it came into the ball, and the way it left it (but for the gentle turn the line has there)
    const dN = Math.min(A.y - ballY, 2.2 * T.ballR);
    const into = deg(Math.atan2(B.x - at(ballY + dN) - (arcX(B.y) - arcX(ballY + dN)), Math.max(4, ballY + dN - B.y)));
    const t = Math.tan((clamp(lean2, -45, 45) * Math.PI) / 180);
    const most = 1 - Math.min(0.9, (Math.abs(t) * dN) / (4 * P.W));
    turn = out.e - into - (deg(Math.atan(t * (1 + (Math.abs(t) * u) / (4 * P.W)))) - deg(Math.atan(t * most)));
    path = Math.sign(bend || out2) * Math.min(T.maxPath, (bend ? 0.8 : 0.8 * Math.min(1, Math.abs(out2) / z0) ** 2) + 3.8 * Math.abs(bend) + past * 0.4);
    if (did && !call) path *= 0.5; // (through the gate and out by the mark: that's straight)
    fingerAngle = out.a;
    meant = route;
    wild = clamp(past / 18, 0, 1);
  }
  const lineErr = Math.abs(turn);
  const commitScore = putter || out == null ? 1 : score(lineErr, T.commit, 26 * T.spanScale);

  // Face: rushing the downswing shuts the face, decelerating leaves it open.
  const paceErr = Math.sign(paceLn) * Math.max(0, Math.abs(paceLn) - (putter ? 0.08 * T.spanScale : T.bendFrom));
  let face = clamp(-paceErr * (putter ? T.faceFromPace : T.bendRate) * T.aim, -12, 12);
  const faceSpeed = face; // (the part of it the speed did: see coach.js)
  const risk = putter ? 0 : riskOf(rawPower, paceLn);
  const far = bend * bend; // (a big draw or fade is a brave one: less to find it with, and more to go wrong)
  const sigma = (1 + 0.9 * far * T.risk) * (0.5 + (1 - tempoScore) * 3 + (1 - straightScore) * 4 + overswing * 30 * T.overswingPenalty) * T.luck * (1 + risk) * (putter ? 1 : 1.15 - 0.4 * lineScore);
  face += gauss() * sigma;
  if (putter) {
    face *= 0.3;
    path *= 0.3;
  }
  // Strike point: passing left of the ball's centre hits it out of the toe, right = heel.
  const strikePx = impact.x - ballX; // − toe, + heel
  // (staying on the line makes the sweet spot bigger, swinging hard makes it smaller)
  // Coming across the ball for a draw or a fade it's harder to find the middle, so there's more of it to find.
  const sweet = putter ? T.sweetSpot : T.sweetSpot * (1 - risk) * (1 + 0.25 * lineScore) * (1 + meant * (0.35 - 0.4 * far));
  const reach = T.strikeRadius * (1 + 0.3 * meant);
  const strikeOff = clamp((Math.abs(strikePx) - sweet) / (reach - sweet), 0, 1); // 0 centre … 1 edge
  const strikeSide = strikeOff < 0.05 ? 'Center' : strikePx < 0 ? 'Toe' : 'Heel';
  const strikeSign = strikePx < 0 ? -1 : 1;
  // Off-centre hits twist the face (toe opens it, heel shuts it) and put gear-effect curve on (toe draws, heel fades).
  const twist = -strikeSign * strikeOff * (putter ? 3 : 2.5) * T.aim * (1 + risk);
  const gear = putter ? 0 : strikeSign * strikeOff * T.gearEffect * T.aim * (1 + risk);
  // Ball speed kept: the further from the middle, the more the strike costs (edge ≈ half speed).
  let strikeMult = 1 - 0.55 * T.missPenalty * Math.pow(strikeOff, 1.3);
  // Either edge of the face is a shank: off the hosel (heel) or the very tip of the toe it shoots off right, low and weak.
  const shankAt = T.shankAt + 0.15 * meant;
  const shank = !putter && strikeOff > shankAt;

  // swung too hard, it's dragged across to his own side
  const pull = putter ? 0 : -(Math.max(0, paceLn - T.bendFrom) * 5 + overswing * 22 * T.overswingPenalty) * T.aim;
  // called a draw or a fade and came down wide of its gate: it sets off to that side
  const off = call ? Math.sign(gateOff) * clamp(0.5 + (Math.abs(gateOff) - 1) * 1.2, 0, 2.5) * (Math.abs(gateOff) > 1) * 1.6 * T.missPenalty : 0;
  let startDeg = 0.8 * face + 0.2 * path + twist + pull + off;
  let curveDeg = putter ? 0 : face - path + gear;
  if (shank) {
    const k = clamp((strikeOff - shankAt) / Math.max(0.05, 1 - shankAt), 0, 1);
    if (strikePx > 0) {
      startDeg = 32 + 22 * k + gauss() * 4; // hosel rocket
      curveDeg = 2 + gauss() * 2;
      strikeMult = Math.min(strikeMult, 0.5);
    } else {
      startDeg = 20 + 18 * k + gauss() * 4; // toe shank: the face whips open
      curveDeg = 4 + gauss() * 2;
      strikeMult = Math.min(strikeMult, 0.42);
    }
  }

  // Past the yellow line: now and then it's got away with. Mostly it's fat or thin.
  const fault = clamp(Math.max(Math.abs(paceLn) / 0.4, 1 - lineScore, Math.abs(strikePx) / (sweet * 1.5)), 0, 1);
  // (there's no telling which: more likely a bad one than not, and the further past the line the worse)
  const overCost = overswing * 14 * T.overswingPenalty * (0.5 + 0.5 * fault) * (0.5 + Math.random());
  // (it's all in how you go through the ball: in one straight line, and at the right speed)
  const W = putter ? [0.38, 0.32, 0.3, 0, 0] : [0.17, 0.11, 0.32, 0.24, 0.16];
  // (wide of the gate or the mark it's not caught quite as cleanly)
  const wide = (v) => (Math.abs(v) <= 1 ? 0 : clamp((call ? 0.45 : 0) + (Math.abs(v) - 1) / (call ? 1.1 : 0.8), 0, 1));
  // (a draw or a fade that misses them is a worse miss than a straight one that does)
  const brave = call ? 2 : 1;
  const gateCost = T.missPenalty * brave * (0.16 * wide(gateOff) + 0.1 * wide(exitOff));
  let contact = clamp(tempoScore * W[0] + straightScore * W[1] + paceScore * W[2] + commitScore * W[3] + onLine * W[4] - overCost - gateCost - 0.3 * wild - (putter ? 0 : T.missPenalty * (0.3 * clamp((paceLn - 0.5 * T.spanScale ** 0.5) / 0.35, 0, 1) + 0.24 * clamp((-paceLn - 0.6 * T.spanScale ** 0.5) / 0.4, 0, 1))), 0, 1); // (snatched at, it's topped; given up on, it's fat)
  contact *= 1 - 0.38 * T.missPenalty * strikeOff * strikeOff;
  const slowed = !putter && out?.fade < 0.45; // (gave up on it at the ball)
  const quick = paceLn > 0.12 || (tempoLn < -0.5 && paceLn > -0.2) || (commitScore < 0.7 && paceLn > -0.1 && !slowed); // (rushed catches it thin; slow, or reaching too far back, catches it fat)
  const thinner = overCost > 0.12 && Math.abs(paceLn) < 0.25 ? Math.random() < 0.5 : quick;
  let contactLabel;
  if (contact >= 0.9) contactLabel = 'Pure';
  else if (contact >= 0.72) contactLabel = 'Solid';
  else if (contact >= 0.45) contactLabel = thinner ? 'Thin' : 'Heavy';
  else contactLabel = thinner ? 'Topped' : 'Chunked';
  if (contactLabel === 'Pure' && strikeOff >= 0.15) contactLabel = 'Solid'; // pure needs the middle of the face
  if (strikeOff > Math.min(0.55, shankAt - 0.05) && contact >= 0.45) contactLabel = strikeSide; // 'Toe' / 'Heel'
  if (shank) contactLabel = 'Shank';
  if (putter && contact < 0.72) contactLabel = strikeOff > 0.55 ? strikeSide : 'Mis-hit';
  const contactMult = contact >= 0.9 ? 1 : 1 - (0.3 - 0.3 * (contact / 0.9)) * T.missPenalty;
  // Slow comes up short. Quick goes further, but only if it's caught well.
  const well = clamp((contact - 0.8) / 0.12, 0, 1) * (1 - clamp(strikeOff * 3, 0, 1));
  let paceMult;
  if (paceLn < 0) paceMult = clamp(1 + paceLn * 0.35 * T.missPenalty, 0.7, 1);
  else if (putter) paceMult = 1 + Math.min(0.04, paceLn * 0.08);
  else paceMult = 1 + T.speedBonus * clamp((paceLn - 0.05) / 0.35, 0, 1) * clamp(1 - (paceLn - 0.5) / 0.25, 0, 1) * well; // (just flicked at it: nothing)
  if (!putter) paceMult *= 1 + T.lineBonus * clamp((rawPower - 0.88) / 0.12, 0, 1) * clamp((lineScore - 0.6) / 0.3, 0, 1) * well;

  const result = {
    power,
    rawPower,
    overswing,
    tB,
    tD,
    pause,
    tempo,
    idealTempo,
    tempoScore,
    paceLn,
    paceScore,
    straightErr,
    straightScore,
    lineScore,
    onLine,
    drift,
    faceSpeed,
    faceLuck: face - faceSpeed * (putter ? 0.3 : 1),
    gear,
    risk,
    sweet,
    reach,
    idealD,
    losses: { tempo: W[0] * (1 - tempoScore), wobble: W[1] * (1 - straightScore), pace: W[2] * (1 - paceScore), line: W[3] * (1 - commitScore), dots: W[4] * (1 - onLine), gate: gateCost, over: overCost },
    turn,
    commitScore,
    slowed,
    pull,
    fingerAngle,
    zone: T.fan && !putter && out != null ? (did && !call ? 'line' : Math.abs(out2) > T.fan[1] ? 'past' : route ? 'in' : went ? 'late' : 'line') : null,
    bend,
    call: putter ? 0 : call,
    did,
    came,
    went,
    gateDx,
    exitDeg,
    gateOff,
    exitOff,
    warnAt: T.warnAt,
    redAt: T.redAt,
    path,
    face,
    startDeg,
    curveDeg,
    contact,
    contactLabel,
    contactMult,
    paceMult,
    putter,
    strikePx,
    strikeOff,
    strikeSide,
    strikeMult,
    shank,
  };
  result.shape = shapeName(result);
  return result;
}

export function shapeName(r) {
  if (r.shank) return 'Shank';
  if (r.putter) {
    if (r.startDeg < -1) return 'Pulled';
    if (r.startDeg > 1) return 'Pushed';
    return 'On line';
  }
  const dir = r.startDeg < -2.5 ? 'Pull' : r.startDeg > 2.5 ? 'Push' : '';
  const c = r.curveDeg;
  let curve = '';
  if (c <= -5) curve = 'Hook';
  else if (c <= -1.5) curve = 'Draw';
  else if (c >= 5) curve = 'Slice';
  else if (c >= 1.5) curve = 'Fade';
  return [dir, curve].filter(Boolean).join(' ') || 'Straight';
}

/** A good swing for this pad, pulled back as far as this one was (but no further than 100%): along the dots, in good time. */
/* shape: 0 straight, -1 a draw, +1 a fade: just off the dots on the way down, then across the ball. */
export function idealSwing(geo, power, putter, shape = 0) {
  const p = clamp(power, 0.12, 1);
  const tD = TUNING.idealDownswing(p) * (putter ? 1.5 : 1);
  const tB = tD * (putter ? TUNING.idealTempoPutt : TUNING.idealTempo);
  const L = geo.lmax * p;
  const line = callLine({ ...geo, half: geo.half ?? geo.ballX }, putter ? 0 : -shape * 0.5);
  const samples = [];
  for (let i = 0; i <= 40; i++) {
    const y = geo.ballY + L * ease(i / 40);
    samples.push({ x: line.x(y), y, t: (tB * i) / 40 });
  }
  for (let i = 1; i <= 30; i++) {
    const y = geo.ballY + L * (1 - (i / 24) ** 1.6);
    if (y < 8) break;
    samples.push({ x: line.x(y), y, t: tB + (tD * i) / 24 });
  }
  return { samples, tB, tD };
}

/** How well that was struck, in one of three: 'good' (pure, solid), 'ok' (a bit off it) or 'bad'. r: a swing's result, or null for a miss. */
export function toneOf(r) {
  if (!r) return 'bad';
  if (/Pure|Solid/.test(r.contactLabel)) return 'good';
  if (/Topped|Chunked|Shank/.test(r.contactLabel) || (r.putter && r.contact < 0.45)) return 'bad';
  return 'ok';
}
/** …and its colour: on the pad, and the ball's path through the air. */
export const TONES = { good: [46, 226, 104], ok: [255, 212, 48], bad: [255, 62, 48] };

/** A line through the points a stroke was made of, rounded off between them. */
function through(ctx, pts, from = 0) {
  ctx.beginPath();
  ctx.moveTo(pts[from].x, pts[from].y);
  for (let i = from + 1; i < pts.length - 1; i++) ctx.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2);
  const e = pts[pts.length - 1];
  ctx.lineTo(e.x, e.y);
}

export class SwingPad {
  constructor(el, handlers) {
    this.el = el;
    this.canvas = el.querySelector('canvas');
    this.ctx = this.canvas.getContext('2d');
    // Underneath: the grass with the ball and the club in it (the graphics chip's: see turf.js), then the words, drawn only when they
    // change. On top, the line of the swing and what flies when it's hit.
    const turf = document.createElement('canvas');
    el.insertBefore(turf, this.canvas);
    this.turf = new Turf(turf);
    this.breeze = [0.06, 0]; // (to the right, and back towards you: a share of a blade's length)
    this.few = 1; // (share of the blades: see main)
    this.under = {};
    for (const k of ['ink']) {
      const c = document.createElement('canvas');
      el.insertBefore(c, this.canvas);
      this.under[k] = { c, x: c.getContext('2d'), key: '' };
    }
    this.handlers = handlers;
    this.enabled = false;
    this.phase = 'idle';
    this.samples = [];
    this.follow = [];
    this.sway = [0, 0]; // (px: see tremble)
    this.nerves = 0;
    this.lie = null; // { key, name, cost, bad, slope, land }: what it's lying on (see hud.setLie)
    this.club = null;
    this.spin = 0;
    this.shape = 0; // the shot you've called: + a draw … 1, − a fade
    this.tilt = 0;
    this.tip = 0; // how far the view's tipped back (degrees: see view())
    this.bits = [];
    this.glow = { 1: 0.5, '-1': 0.5 }; // how brightly a draw's side is lit, and a fade's
    this.trace = null; // last swing's stroke, kept on screen until the next one
    this.estimate = () => '';
    this.telling = () => false; // (true: say how each shot was struck, by the ball)
    this.ticks = () => [];
    this.flag = () => null; // how far the pin is: { p: how hard a swing that is (past 1: out of reach), label }
    this.hint = true;
    this.hintStart = performance.now();
    this.flash = 0;
    el.addEventListener('pointerdown', (e) => this.down(e));
    el.addEventListener('pointermove', (e) => this.move(e));
    el.addEventListener('pointerup', (e) => this.up(e));
    el.addEventListener('pointercancel', (e) => this.up(e, true));
    this.resize();
  }

  resize() {
    const r = this.el.getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = r.width;
    this.h = r.height;
    sizePad(r.width, r.height);
    this.canvas.width = Math.round(r.width * this.dpr);
    this.canvas.height = Math.round(r.height * this.dpr);
    for (const u of Object.values(this.under)) {
      u.c.width = this.canvas.width;
      u.c.height = this.canvas.height;
      u.key = '';
    }
    this.turf.resize(r.width, r.height, Math.min(this.dpr, this.few < 1 ? 1.5 : 2));
    this.drawnAt = 0; // (that's wiped it)
  }

  get geo() {
    const ballX = this.w * (METER.straight ? 0.5 : TUNING.ballXFrac);
    const ballY = this.h * TUNING.ballYFrac;
    const lmax = this.h * TUNING.backswingFrac;
    const depth = this.isPutter || METER.straight ? 0 : TUNING.arcDepth * this.w;
    const R = depth > 0 ? (lmax * lmax + depth * depth) / (2 * depth) : Infinity;
    const arcX = (y) => {
      if (!isFinite(R)) return ballX;
      const d = Math.min(Math.abs(y - ballY), R);
      return ballX - (R - Math.sqrt(R * R - d * d));
    };
    return { ballX, ballY, lmax, arcX, br: TUNING.ballR, half: Math.min(ballX, this.w - ballX), gate: gateFor(lmax, this.want, TUNING.ballR) };
  }

  local(e) {
    return { x: (HAND.left ? this.rect.right - e.clientX : e.clientX - this.rect.left) - this.sway[0], y: e.clientY - this.rect.top - this.sway[1], t: e.timeStamp / 1000 };
  }

  /**
   * Nerves (k: 0 none, 1 as bad as they get): what he's looking at won't keep still. The ball, the line and the club sway a few pixels, with a
   * little thump to every heartbeat, and the marks for how far breathe on their own. It's not only for show: your finger's where it is, and
   * it's the ball that's moved. beat(how hard) is called for each heartbeat.
   */
  tremble(k, now, beat) {
    if (!this.enabled || this.spinOpen || this.phase === 'through' || this.phase === 'done') k = 0;
    this.nerves += (k - this.nerves) * 0.06;
    const n = this.nerves;
    if (n < 0.02) {
      if (!this.shaking) return;
      this.shaking = false;
      this.thump = 0;
      this.sway = [0, 0];
      for (const c of this.el.querySelectorAll('canvas')) c.style.translate = '';
      return;
    }
    this.shaking = true;
    const t = now / 1000;
    const s = n * (1 + 1.3 * n * n) * clamp(this.w / 150, 0.8, 1.5); // (past halfway it gets away from him)
    const every = 0.95 - 0.28 * n - 0.19 * n * n;
    this.pulse = (this.pulse || 0) + Math.min(0.1, t - (this.beatT || t)) / every;
    this.beatT = t;
    if (this.pulse >= 1) {
      this.pulse %= 1;
      beat?.(n);
    }
    const u = this.pulse * every;
    const thump = Math.exp(-((u - 0.05) ** 2) / 0.0012) + 0.55 * Math.exp(-((u - 0.24) ** 2) / 0.0016); // (lub-dub)
    this.thump = thump * n;
    const x = s * (2.1 * Math.sin(t * 1.9) + 1.3 * Math.sin(t * 4.7 + 1) + 0.5 * Math.sin(t * 12.3 + 2));
    const y = s * (this.isPutter ? 1.8 : 1) * (1.5 * Math.sin(t * 1.4 + 0.6) + 0.7 * Math.sin(t * 5.3) + (1.5 + 1.6 * n * n) * thump);
    this.sway = [x, y];
    const sx = (HAND.left ? -x : x).toFixed(2);
    for (const c of this.el.querySelectorAll('canvas')) c.style.translate = `${sx}px ${(y + (c === this.under.ink.c ? s * 2.4 * Math.sin(t * 2.3) : 0)).toFixed(2)}px`;
  }

  setEnabled(on) {
    this.enabled = on;
    if (!on && this.spinOpen) this.openSpin(false);
    this.el.classList.toggle('disabled', !on);
    if (!on && this.phase !== 'through' && this.phase !== 'idle') this.phase = 'idle';
  }

  down(e) {
    if (!this.enabled || this.phase !== 'idle') return;
    e.preventDefault();
    this.rect = this.el.getBoundingClientRect();
    const p = this.local(e);
    const g = this.geo;
    if (this.spinOpen) {
      const b = this.spinBox();
      if (Math.hypot(p.x - b.x, p.y - b.y) > b.r * 1.15) return this.openSpin(false);
      this.spinId = e.pointerId;
      try {
        this.el.setPointerCapture(e.pointerId);
      } catch {
        /* synthetic pointer */
      }
      return this.setSpinAt(p);
    }
    this.byItself = false;
    // take hold of the face of the club (or anywhere near it): it comes to your finger as you draw it back, and the line with it
    const b = this.view(g).at(g.ballX, g.ballY);
    const grip = this.gripAt(g);
    if (Math.abs(p.x - b.x) > TUNING.addressRadius || p.y < b.y - TUNING.addressRadius || p.y > Math.max(grip.y + 44, b.y + g.br * 4)) {
      this.flash = performance.now();
      this.handlers.onMessage?.('Take hold of the club’s face and pull it back');
      return;
    }
    this.onBall = Math.hypot(p.x - b.x, p.y - b.y) < g.br * b.s * 1.02 && p.y < grip.y - 5;
    this.held = { x: grip.x - p.x, y: grip.y - p.y, from: p.y, k: 1 };
    Object.assign(p, this.spot(p, g));
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic or already-released pointer */
    }
    this.pointerId = e.pointerId;
    this.phase = 'address';
    this.samples = [p];
    this.follow = [];
    this.lastHead = null;
    this.maxY = p.y;
    this.trace = null;
    this.divot = null;
    this.tilt = 0;
    this.hint = false;
    this.handlers.onAddress?.();
  }

  move(e) {
    if (this.spinOpen && e.pointerId === this.spinId) return this.setSpinAt(this.local(e));
    if (e.pointerId !== this.pointerId) return;
    if (this.phase === 'idle' || this.phase === 'done') return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    const g = this.geo;
    for (const ev of evs.length ? evs : [e]) {
      const p = this.local(ev);
      this.add(Object.assign(p, this.spot(p, g)));
    }
  }
  /** The spot on the ground a finger's holding. */
  spot(p, g) {
    const H = this.held;
    H.k = Math.min(H.k, clamp(1 - (p.y - H.from) / 46, 0, 1));
    return this.view(g).from(p.x + H.x * H.k, p.y + H.y * H.k);
  }

  add(p) {
    const g = this.geo;
    const fan = this.isPutter ? null : TUNING.fan;
    if (TUNING.pull && !(fan && p.y < g.ballY)) {
      // in the zone: drawn in toward the line, the more so the nearer it is (out to one side for a draw or a fade, it's left alone)
      const d = p.x - (fan ? this.callPath(g).x(p.y) : g.arcX(p.y));
      p.x -= d * TUNING.pull * (fan && this.shape ? 0.3 : 1) * Math.exp(-((d / (1.1 * TUNING.hitR)) ** 2));
    }
    if (this.phase === 'through') {
      this.follow.push(p);
      if (this.waiting && g.ballY - p.y >= this.outAt(g)) this.waiting();
      return;
    }
    const prev = this.samples[this.samples.length - 1];
    if (p.t <= prev.t) p.t = prev.t + 0.001;
    this.samples.push(p);
    if (this.phase === 'address') {
      const y0 = this.samples[0].y;
      if (p.y - y0 > 5) this.phase = 'back';
      else if (y0 - p.y > 16) return this.cancel('Pull down first — that’s your backswing');
    }
    if (this.phase === 'back') {
      if (p.y > this.maxY) this.maxY = p.y;
      else if (p.y < this.maxY - TUNING.reverseThreshold) this.phase = 'down';
    } else if (this.phase === 'down') {
      if (p.y > this.maxY) {
        this.maxY = p.y;
        this.phase = 'back';
      } else if (p.y <= g.ballY) {
        // Impact! Interpolate the exact crossing moment.
        const f = (prev.y - g.ballY) / Math.max(0.001, prev.y - p.y);
        const impact = { x: prev.x + (p.x - prev.x) * f, y: g.ballY, t: prev.t + (p.t - prev.t) * f };
        this.samples.pop();
        if (this.maxY - this.samples[0].y < 6) return this.cancel('');
        let result = analyzeSwing(this.samples, impact, g, this.isPutter);
        // (with zones to swing out through, a wider pass at the ball counts as one meant for them)
        if (Math.abs(impact.x - g.ballX) > (TUNING.fan && !this.isPutter ? TUNING.strikeRadius * 1.3 : result.reach)) {
          // Whiff: the club went past the ball without touching it.
          this.samples.push(impact);
          this.phase = 'through';
          this.outV = this.rushOf(g);
          this.follow = [impact, p];
          this.bits = [];
          this.trace = { samples: this.samples, follow: this.follow, result: null, impact, whiff: true, at: performance.now() };
          this.impactAt = performance.now();
          this.lastTopB = (this.maxY - g.ballY) / g.lmax;
          this.lastResult = { tD: Math.max(0.05, impact.t - this.samples[0].t) * 0.25 };
          this.handlers.onWhiff?.({ whiff: true, putter: !!this.isPutter, strikePx: impact.x - g.ballX, rawPower: this.lastTopB, stroke: { samples: this.samples, geo: { ...g, w: this.w, h: this.h } } });
          return;
        }
        this.samples.push(impact);
        this.phase = 'through';
        this.outV = this.rushOf(g);
        this.follow = [impact, p];
        this.bits = [];
        this.trace = { samples: this.samples, follow: this.follow, result, impact, at: performance.now() };
        this.impactAt = performance.now();
        this.lastTopB = (this.maxY - g.ballY) / g.lmax;
        const hit = () => {
          if (this.splash) splashed(result);
          const stroke = { samples: this.trace.samples, geo: { ...g, w: this.w, h: this.h }, want: Math.min(1, this.want || 1) }; // (for Show Me)
          result.stroke = stroke;
          result.pure = pureOf(result);
          this.trace.result = this.lastResult = result;
          this.strikeGround(g, result);
          this.kick(result);
          navigator.vibrate?.(this.isPutter ? 8 : result.contactLabel === 'Pure' ? 16 : result.contact < 0.72 || result.shank ? [10, 40, 24] : 12);
          this.handlers.onSwing?.(result);
        };
        // (the shakes: a putt sets off the way the ball was drifting as it was hit. Wait for it to come still)
        if (this.isPutter && this.shaking) result.startDeg += (this.sway[0] / clamp(this.w / 150, 0.8, 1.5)) * 0.16;
        if (!TUNING.fan || this.isPutter) return hit();
        // which zone it goes out through: a couple of hundredths of a second more, or wherever it was headed if you let go first
        this.lastResult = result;
        const { samples, follow } = this;
        const first = result.fingerAngle;
        const late = setTimeout(() => this.waiting?.(), 90);
        this.waiting = () => {
          clearTimeout(late);
          this.waiting = null;
          result = analyzeSwing(samples, impact, g, false, this.outOf(g, follow, first), this.shape);
          hit();
        };
        if (g.ballY - p.y >= this.outAt(g)) this.waiting();
      }
    }
  }

  /** The jolt of it: the whole pad jumps, a crisp one for a pure strike, a rattle for a bad one. */
  kick(r) {
    if (this.isPutter || !this.el.animate) return;
    const bad = r.contact < 0.72 || r.shank;
    const k = (r.contactLabel === 'Pure' ? 1 : bad ? 0.8 : 0.6) * (0.4 + 0.6 * Math.min(1, r.power || 1));
    const at = (x, y, s = 1) => ({ transform: `translate(${x * k}px, ${y * k}px) scale(${1 + (s - 1) * k})` });
    this.el.animate(bad ? [at(0, 0), at(5, 3), at(-4, -2), at(3, 2), at(-2, 0), at(0, 0)] : [at(0, 0), at(0, -7, 1.022), at(0, 2, 0.997), at(0, 0)], { duration: bad ? 230 : 170, easing: 'ease-out', composite: 'add' });
  }

  /** How fast the club goes on past the ball: as fast as it came in, and a real swing never less than a crack of the whip. */
  rushOf(g) {
    const s = this.samples;
    const p = s[Math.max(0, s.length - 5)];
    const q = s[s.length - 1];
    const v = Math.max(0, p.y - q.y) / Math.max(0.004, q.t - p.t);
    const top = (this.maxY - g.ballY) / g.lmax;
    return this.isPutter ? v * 1.12 : clamp(v * (1 + 3.6 * top), this.h * (1.2 + 6 * Math.min(1, top)), this.h * 13);
  }

  /** How far above the middle of the ball the zones are judged. */
  outAt(g) {
    return outAt(g);
  }
  /** Which way it left the ball, where it reached that height (or would have): see analyzeSwing. */
  outOf(g, follow, came) {
    const y = g.ballY - this.outAt(g);
    let i = 1;
    while (i < follow.length - 1 && follow[i].y > y) i++;
    const b = follow[i];
    // (let go right at the ball: on the way it came)
    const e0 = clamp(came, -84, 84);
    if (follow[0].y - b.y < 6) return { a: e0, e: e0, fade: 1 };
    const a = follow[i - 1];
    const x = a.x + ((b.x - a.x) * (a.y - y)) / Math.max(0.5, a.y - b.y);
    // (and how fast it was still going, next to how fast it came in)
    const s = this.samples;
    const p = s[Math.max(0, s.length - 5)];
    const q = s[s.length - 1];
    const vIn = (p.y - q.y) / Math.max(0.004, q.t - p.t);
    const vOut = (follow[0].y - b.y) / Math.max(0.004, b.t - follow[0].t);
    return { a: clamp(deg(Math.atan2(x - g.ballX, g.ballY - y)), -84, 84), e: clamp(deg(Math.atan2(x - follow[0].x, g.ballY - y)), -84, 84), fade: clamp(vOut / Math.max(1, vIn), 0, 1) };
  }

  up(e, cancelled) {
    if (e.pointerId === this.spinId) this.spinId = null;
    if (e.pointerId !== this.pointerId) return;
    this.waiting?.();
    if (this.phase === 'back' || this.phase === 'down') {
      const big = this.maxY - this.geo.ballY > 15;
      this.cancel(big && !cancelled ? 'Swing up through the ball to hit it' : '');
    } else if (this.phase === 'address') {
      this.phase = 'idle';
      // (just a tap on the ball: what to do with it. The club's picked by its name, under the pad)
      const [a] = this.samples;
      const b = this.samples[this.samples.length - 1];
      if (!cancelled && e.timeStamp / 1000 - a.t < 0.45 && Math.hypot(b.x - a.x, b.y - a.y) < 8) {
        if (this.onBall && !this.isPutter && this.handlers.onSpin) this.openSpin(true);
      }
    } else if (this.phase === 'through') {
      this.phase = 'idle';
    }
    this.pointerId = null;
  }

  cancel(msg) {
    this.phase = 'idle';
    this.samples = [];
    if (msg) this.handlers.onMessage?.(msg);
  }

  /** 0 = middle of the face … 1 = edge (from the last swing). */
  strikeOff() {
    const t = this.trace;
    if (!t) return 0;
    if (t.whiff) return 1.2;
    if (t.result) return t.result.strikeOff;
    return 0;
  }

  /** The colour of how well that was hit: green, yellow or red. */
  strikeRGB() {
    return TONES[toneOf(this.trace?.whiff ? null : this.trace?.result)].join(',');
  }

  /** Impact: a flash and a ring in the strike's colour, sparks off a pure one, and what you did, in words. b: the ball, on screen. */
  drawBurst(now, b, col) {
    const { ctx } = this;
    const age = (now - this.trace.at) / 1000;
    if (age > SAY) return;
    const { x, y, r: br } = b;
    const R = this.trace.result;
    const pure = R?.contactLabel === 'Pure';
    const flush = !this.trace.whiff && this.strikeOff() < 0.05;
    ctx.save();
    const f = clamp(1 - age / 0.13, 0, 1);
    if (f > 0 && !this.trace.whiff && !this.isPutter) {
      // (the crack of it: white, and gone at once)
      const R0 = Math.min(this.w * 0.5, br * (pure ? 3.6 : flush ? 2.8 : 2.1));
      const l = ctx.createRadialGradient(x, y, 0, x, y, R0);
      l.addColorStop(0, `rgba(255,255,255,${0.95 * f})`);
      l.addColorStop(0.3, `rgba(255,255,240,${0.55 * f})`);
      l.addColorStop(1, 'rgba(255,255,230,0)');
      ctx.fillStyle = l;
      ctx.beginPath();
      ctx.arc(x, y, R0, 0, Math.PI * 2);
      ctx.fill();
    }
    const k = clamp(age / 0.5, 0, 1);
    if (k < 1) {
      ctx.strokeStyle = `rgba(${col},${(1 - k) ** 1.5 * 0.95})`;
      ctx.lineWidth = 5 * (1 - k) ** 2 + 0.8;
      ctx.beginPath();
      ctx.arc(x, y, br + 4 + easeOut(k) * br * (pure ? 3.4 : flush ? 1.9 : 1), 0, Math.PI * 2);
      ctx.stroke();
    }
    if (pure && !this.isPutter && age < 0.75) {
      // sparks, flung on the way it's gone
      const e = 1 - Math.exp(-age * 6);
      const dir = ((R.fingerAngle || 0) * Math.PI) / 180;
      ctx.lineCap = 'round';
      for (let i = 0; i < 16; i++) {
        const a = dir + ((i * 0.618) % 1 - 0.5) * 2.6;
        const d = br * (1.1 + e * (2.2 + 3.4 * ((i * 0.37) % 1)));
        const L = br * 0.5 * (1 - age / 0.75);
        ctx.strokeStyle = `rgba(${i % 3 ? '255,255,250' : col},${(1 - age / 0.75) * 0.95})`;
        ctx.lineWidth = 2.2 * (1 - age / 0.75) + 0.4;
        ctx.beginPath();
        ctx.moveTo(x + Math.sin(a) * d, y - Math.cos(a) * d);
        ctx.lineTo(x + Math.sin(a) * (d + L), y - Math.cos(a) * (d + L));
        ctx.stroke();
      }
    }
    ctx.restore();
    // how it was struck, then what kind of shot that was
    if (!R && !this.trace.whiff) return;
    const [main, sub] = this.trace.whiff ? ['Missed', '', 0] : (R.said ||= verdict(R, this.loftAdj || 0));
    const a = clamp(age / 0.1, 0, 1) * clamp((SAY - age) / 0.6, 0, 1);
    const pop = 1 + 0.35 * (1 - easeOut(clamp(age / 0.22, 0, 1)));
    ctx.save();
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 7;
    const room = this.w * 0.92;
    const say = (t, sz, c, ty) => {
      ctx.font = `italic 800 ${sz}px ${COND}`;
      const w = ctx.measureText(t).width;
      if (w > room) ctx.font = `italic 800 ${(sz * room) / w}px ${COND}`;
      ctx.fillStyle = c;
      putText(ctx, t, this.w / 2, ty);
    };
    const big = clamp(this.w * 0.17, 26, 42);
    const ty = Math.max(big * 0.75, y - br * 2.4 - big * 1.5);
    say(main.toUpperCase(), big * pop, `rgb(${col})`, ty);
    if (sub) say(sub.toUpperCase(), big * 0.56, '#ffffff', ty + big * 0.76);
    if (R && Number.isFinite(R.paceLn)) this.drawPace(R, ty + big * (sub ? 1.4 : 0.9));
    ctx.restore();
  }

  /** How fast you swung it, next to how fast it should go: a mark on a little line with slow at one end and fast at the other. */
  drawPace(r, y) {
    const { ctx, w } = this;
    const [word, at] = paceOf(r);
    const half = Math.min(w * 0.33, 58);
    const x = w / 2;
    const mid = half * 0.26;
    const c = Math.abs(at) < 0.27 ? '#46f082' : Math.abs(at) < 0.56 ? '#ffd640' : '#ff6a4d';
    ctx.lineCap = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.moveTo(x - half, y);
    ctx.lineTo(x + half, y);
    ctx.stroke();
    ctx.strokeStyle = '#46f082';
    ctx.beginPath();
    ctx.moveTo(x - mid, y);
    ctx.lineTo(x + mid, y);
    ctx.stroke();
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(x + half * at, y, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `700 17px ${COND}`;
    ctx.fillStyle = '#fff';
    putText(ctx, word, x, y + 18);
  }

  /** The colours for the pad as it is now (see softpad.js). */
  softly(g) {
    const T = TUNING;
    const o = { fan: this.isPutter ? null : T.fan, reach: Math.min(g.ballY - 2, g.br * 5.2), end: g.lmax * 1.12, red: 0, strain: T.strain > 0.45 ? 1 : T.strain > 0.02 ? 0.1 : 0, zone: T.zone, call: this.isPutter ? null : this.shape || 0, room: Math.round(g.half * clamp(T.gate, 0.22, 0.34)) };
    if (!this.isPutter) Object.assign(o, { red: g.lmax * T.redAt, end: this.h - g.ballY });
    this.soft = o;
    return lanes(g, this.w, this.h, o);
  }

  /**
   * How the ground's looked at: from straight above, or tipped back so you're behind the ball (this.tip: degrees). at() gives where
   * a spot on the ground is on the screen, and how big things are there; from() turns a finger back into a spot on the ground. The
   * ball stays where it is, and so does the foot of the pad, so there's as far to pull either way.
   */
  view(g) {
    const { h } = this;
    const key = [this.tip, this.w, h, g.ballX, g.ballY].join();
    if (this.seen?.key === key) return this.seen;
    const lean = Math.sin(((this.tip || 0) * Math.PI) / 180);
    const far = 0.46 * lean;
    const K = far / (1 - far);
    const c = 1 + (K * (h - g.ballY)) / h;
    const s0 = (1 - 0.08 * lean) * c;
    const at = (x, y) => {
      const v = h - y;
      const q = Math.max(0.15, 1 + (K * v) / h);
      return { x: g.ballX + ((x - g.ballX) * s0) / q, y: h - (c * v) / q, s: s0 / q };
    };
    const from = (x, y) => {
      const S = Math.min(h - y, h * 1.25);
      const v = S / Math.max(0.15, c - (K * S) / h);
      return { x: g.ballX + ((x - g.ballX) * Math.max(0.15, 1 + (K * v) / h)) / s0, y: h - v };
    };
    // (how far round behind it you are: 0 straight above … 80 nearly level with it)
    const tip = Math.min(80, this.tip || 0);
    return (this.seen = { key, at, from, tip, sums: [K, c, s0], flat: !this.tip, up: Math.sin((tip * Math.PI) / 180), down: Math.cos((tip * Math.PI) / 180) });
  }

  /** One of the pictures underneath, straight onto the screen: drawn again only if what it shows (key) has changed. */
  layer(k, key, draw) {
    const u = this.under[k];
    if (u.key === key) return;
    u.key = key;
    u.x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    u.x.clearRect(0, 0, this.w, this.h);
    draw(u.x);
  }
  drawFan(g, now) {
    const took = this.trace?.result;
    const ctx = this.ctx;
    if (!took || took.shank || !took.stroke) return;
    // where that one went: a pool of light where it went out
    const fade = clamp(1 - (now - this.trace.at - 6000) / 3000, 0.4, 1);
    const a = (took.fingerAngle * Math.PI) / 180;
    const r = g.br * 2;
    const p = this.view(g).at(g.ballX + Math.sin(a) * r, g.ballY - Math.cos(a) * r);
    pool(ctx, p.x, p.y, g.br * p.s * 0.9, this.strikeRGB().split(',').map(Number), 0.34 * fade);
  }

  /** The way to swing for the shot that's been called, or a straight one: where the line is at y, how far down the gate is and how wide, and the mark past the ball. */
  callPath(g) {
    const key = [this.shape, g.ballX, g.ballY, g.br, g.lmax, g.gate, TUNING.gate, TUNING.tight, TUNING.fan?.join(), METER.straight].join();
    if (this.path?.key === key) return this.path;
    const P = callLine(g, this.shape || 0);
    const r = Math.min(g.ballY - 12, g.br * 3.3);
    // (the line's gone round a little more by the time it's out at the mark)
    let out = P.lean;
    for (let i = 0; i < 4; i++) out = deg(Math.atan((Math.sign(P.lean) * (P.t * r * Math.cos((out * Math.PI) / 180) + (P.t * r * Math.cos((out * Math.PI) / 180)) ** 2 / (4 * P.W))) / (r * Math.cos((out * Math.PI) / 180))));
    return (this.path = { key, ...P, out, gate: g.gate, room: gateHalf(g, this.shape), turn: markHalf(this.shape) * 0.9, r });
  }
  /** One side of the gate, or both (k), and the way out: as thin as can be. */
  drawGate(ctx, g, P) {
    const V = this.view(g);
    const y = g.ballY + P.gate;
    ctx.beginPath();
    for (const q of [-1, 1]) {
      const x = P.x(y) + q * P.room;
      const [a, b] = [V.at(x, y - g.br * 0.34), V.at(x, y + g.br * 0.34)];
      for (const p of [a, b]) p.x = clamp(p.x, 3, this.w - 3); // (never off the grass)
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    ctx.stroke();
  }
  drawZone(ctx, g, P) {
    const V = this.view(g);
    ctx.beginPath();
    for (let i = 0; i <= 12; i++) {
      const a = ((P.out + P.turn * (i / 6 - 1)) * Math.PI) / 180;
      const p = V.at(g.ballX + Math.sin(a) * P.r, g.ballY - Math.cos(a) * P.r);
      if (i) ctx.lineTo(p.x, p.y);
      else ctx.moveTo(p.x, p.y);
    }
    ctx.stroke();
  }
  /** Out of a bunker by the green: a line drawn in the sand, where the club's to go in. After the swing, where it did. */
  drawSandLine(ctx, g) {
    const V = this.view(g);
    const line = (y, wide, color, thick, x0 = g.ballX) => {
      const [a, b] = [V.at(x0 - wide, y), V.at(x0 + wide, y)];
      ctx.strokeStyle = color;
      ctx.lineWidth = thick;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    };
    const y = g.ballY + SAND_LINE * g.br;
    ctx.save();
    ctx.lineCap = 'round';
    // (drawn with a finger: a groove, lit along its near edge)
    line(y, g.br * 2, 'rgba(96,70,38,0.75)', 4.5);
    line(y + 2.4, g.br * 2, 'rgba(255,248,226,0.85)', 1.6);
    ctx.restore();
  }
  /** …and where it did go in. */
  drawWentIn(ctx, g) {
    const R = this.trace.result;
    const V = this.view(g);
    ctx.save();
    {
      const off = Math.abs(R.entry - 2);
      const c = off < 0.6 ? '#4ade80' : off < 1.1 ? '#f5c542' : '#f2564b';
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 3;
      ctx.strokeStyle = c;
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      const y = g.ballY + (R.entry / 0.84) * g.br;
      const [a, b] = [V.at(this.trace.impact.x - g.br * 1.6, y), V.at(this.trace.impact.x + g.br * 1.6, y)];
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }
  /** The shot you've called, or straight on: a dotted line to swing along, through a gate on the way down and out by the mark past the ball. */
  drawCall(ctx, g) {
    const V = this.view(g);
    const P = this.callPath(g);
    ctx.save();
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 3;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    // (dots a finger's width apart, along the line)
    let last = null;
    const a = (P.out * Math.PI) / 180;
    const end = P.r * 0.86;
    const from = Math.min(0.97, Math.max(0.3, this.want || 1)); // (from as far back as it needs to go)
    for (let y = g.ballY + g.lmax * from - 8; y > g.ballY - end * Math.cos(a); y -= 1) {
      const x = P.x(y);
      if (Math.hypot(x - g.ballX, y - g.ballY) < g.br * 1.3) continue;
      const p = V.at(x, y);
      if (last && Math.hypot(p.x - last.x, p.y - last.y) < 9.5) continue;
      last = p;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 3;
    this.drawGate(ctx, g, P);
    this.drawZone(ctx, g, P);
    ctx.restore();
  }
  /**
   * What he's done of what there is to do, as he does it: far enough back, down through the gate, along the dots, at the right speed, and out by the
   * mark. Each is 1 (right), 0.5 (near enough) or 0 (not), or null if it hasn't come to it yet.
   */
  steps(g) {
    if (this.isPutter || this.trace?.whiff) return null;
    const live = this.phase === 'back' || this.phase === 'down';
    const r = live ? null : this.trace?.result;
    if (!live && !r) return null;
    const back = (this.maxY - g.ballY) / g.lmax;
    const want = Math.min(1, this.want || 1);
    const off = want >= 0.97 ? Math.max(0.92 - back, back - TUNING.redAt) : Math.abs(back - want) - 0.035;
    const grade = (v, a, b) => (v <= a ? 1 : v <= b ? 0.5 : 0);
    const out = { back: this.phase === 'back' ? (off <= 0 ? 1 : null) : grade(off, 0, 0.06), gate: null, line: null, speed: null, out: null };
    if (r) {
      const pace = Math.abs(r.paceLn / Math.min(TUNING.paceTolerance, 0.4));
      Object.assign(out, { gate: grade(Math.abs(r.gateOff), 1, 1.5), line: r.onLine >= 0.8 ? 1 : r.onLine >= 0.5 ? 0.5 : 0, speed: grade(pace, 0.55, 1.15), out: grade(Math.abs(r.exitOff), 1, 1.6) });
    }
    return out;
  }
  /** The dots he's passed, going back and coming down, in the colour of how near them he was; and the line to get back to, green once he's there. */
  drawPassed(ctx, g, now) {
    const active = this.phase === 'back' || this.phase === 'down';
    const s = active ? this.samples : this.trace?.samples;
    if (!s || s.length < 3 || this.trace?.whiff) return;
    const fade = active ? 1 : clamp(1 - (now - this.trace.at - 3200) / 900, 0, 1);
    if (fade <= 0) return;
    const V = this.view(g);
    const P = this.callPath(g);
    let top = 0;
    for (let i = 1; i < s.length; i++) if (s[i].y > s[top].y) top = i;
    const down = this.phase !== 'back';
    ctx.save();
    ctx.lineCap = 'round';
    const from = down ? top : 0;
    let i = from;
    let last = null;
    const y0 = down ? s[top].y : g.ballY + g.br * 1.3;
    const y1 = down ? Math.max(g.ballY + g.br * 1.3, s[s.length - 1].y) : s[top].y;
    for (let y = y0; down ? y > y1 : y < y1; y += down ? -1 : 1) {
      const x = P.x(y);
      const p = V.at(x, y);
      if (last && Math.hypot(p.x - last.x, p.y - last.y) < 9.5) continue;
      last = p;
      while (i < s.length - 1 && (down ? s[i + 1].y > y : s[i + 1].y < y)) i++;
      const a = s[i];
      const b = s[Math.min(s.length - 1, i + 1)];
      const k = Math.abs(b.y - a.y) > 0.5 ? clamp((y - a.y) / (b.y - a.y), 0, 1) : 1;
      const d = Math.abs(a.x + (b.x - a.x) * k - x) / P.room;
      const c = d < 0.55 ? '70,240,130' : d < 1.05 ? '255,214,64' : '255,106,77';
      ctx.fillStyle = `rgba(${c},${(down ? 1 : 0.75) * fade})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, down ? 2.9 : 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // the line for how far back
    const done = this.steps(g)?.back;
    const want = Math.min(1, this.want || 1);
    if (active && done != null) {
      const y = g.ballY + g.lmax * (want >= 0.97 ? TUNING.redAt : want);
      const half = laneAt(g, y - g.ballY).mid * 1.06;
      const [a, b] = [V.at(P.x(y) - half, y), V.at(P.x(y) + half, y)];
      ctx.strokeStyle = ctx.shadowColor = done === 1 ? 'rgb(70,240,130)' : done ? 'rgb(255,214,64)' : 'rgb(255,106,77)';
      ctx.shadowBlur = 10;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }
  /** …and the five of them in a row at the foot of the pad, each lit as it's done. */
  drawSteps(ctx, g, now) {
    const S = this.steps(g);
    if (this.isPutter && this.trace && (this.phase === 'idle' || this.phase === 'through')) {
      const k = clamp((4.2 - (now - this.trace.at) / 1000) / 0.6, 0, 1);
      if (k > 0) ctx.save(), (ctx.globalAlpha = k), this.drawPure(ctx, this.w / 2, this.h - 46, now), ctx.restore();
    }
    if (!S) return;
    const live = this.phase === 'back' || this.phase === 'down';
    const age = live ? 0 : (now - this.trace.at) / 1000;
    const a = live ? 1 : clamp((4.2 - age) / 0.6, 0, 1);
    if (a <= 0) return;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 5;
    const names = [['back', 'BACK'], ['gate', 'GATE'], ['line', 'LINE'], ['speed', 'SPEED'], ['out', 'FINISH']];
    const gap = Math.min(40, (this.w - 30) / 4);
    const y = this.h - 27;
    this.drawPure(ctx, this.w / 2, y - 62, now);
    names.forEach(([k, name], i) => {
      const x = this.w / 2 + (i - 2) * gap;
      const v = S[k];
      const pop = live || v == null ? 1 : 1 + 0.5 * (1 - easeOut(clamp((age - i * 0.07) / 0.25, 0, 1)));
      const r = 6.5 * pop;
      ctx.fillStyle = v == null ? 'rgba(10,22,14,0.55)' : v === 1 ? '#37d873' : v ? '#ffd640' : '#ff6a4d';
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = v == null ? 1.4 : 0;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      if (v == null) ctx.stroke();
      else {
        ctx.strokeStyle = '#0c1b12';
        ctx.lineWidth = 2;
        ctx.lineCap = ctx.lineJoin = 'round';
        ctx.beginPath();
        if (v === 1) ctx.moveTo(x - 3, y), ctx.lineTo(x - 0.8, y + 2.4), ctx.lineTo(x + 3.2, y - 2.6);
        else if (v) ctx.moveTo(x - 2.8, y), ctx.lineTo(x + 2.8, y);
        else ctx.moveTo(x - 2.4, y - 2.4), ctx.lineTo(x + 2.4, y + 2.4), ctx.moveTo(x + 2.4, y - 2.4), ctx.lineTo(x - 2.4, y + 2.4);
        ctx.stroke();
      }
      ctx.font = `700 ${gap < 30 ? 10 : 11.5}px ${COND}`;
      ctx.fillStyle = '#fff';
      putText(ctx, name, x, y + 15);
    });
    ctx.restore();
  }
  /** The Pure Swing Score: how near perfect that was, out of a hundred (see pure.js). It counts up to it. */
  drawPure(ctx, x, y, now) {
    const P = this.trace?.result?.pure;
    if (!P) return;
    const age = (now - this.trace.at) / 1000 - 0.25;
    if (age < 0) return;
    const k = easeOut(clamp(age / 0.6, 0, 1));
    const size = clamp(this.w * 0.2, 30, 46) * (1 + 0.3 * (1 - easeOut(clamp((age - 0.5) / 0.3, 0, 1))) * (age > 0.5 ? 1 : 0));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 7;
    ctx.font = `italic 800 ${size}px ${COND}`;
    ctx.fillStyle = P.tone === 'good' ? '#46f082' : P.tone === 'ok' ? '#ffd640' : '#ff6a4d';
    putText(ctx, String(Math.round(P.score * k)), x, y);
    ctx.font = `700 13px ${COND}`;
    ctx.fillStyle = '#fff';
    putText(ctx, 'Pure Swing', x, y + clamp(this.w * 0.2, 30, 46) * 0.62 + 3);
  }
  /** The gate turns green as you come down through it, and so does the way out if you went out by it; red if you missed. */
  drawMade(ctx, g, now) {
    const P = this.callPath(g);
    const r = this.trace?.result;
    const s = this.trace ? this.trace.samples : this.phase === 'down' ? this.samples : null;
    if (!s || this.trace?.whiff) return;
    const fade = this.trace ? clamp(1 - (now - this.trace.at - 6000) / 3000, 0.4, 1) : 1;
    const y = g.ballY + P.gate;
    let top = 0;
    for (let i = 1; i < s.length; i++) if (s[i].y > s[top].y) top = i;
    let i = top;
    while (i < s.length && s[i].y > y) i++;
    if (i >= s.length || i === top) return;
    const [a, b] = [s[i - 1], s[i]];
    const x = a.x + ((b.x - a.x) * (a.y - y)) / Math.max(0.5, a.y - b.y);
    const tint = (ok) => `rgba(${ok ? '60,235,120' : '255,92,72'},${fade})`;
    ctx.save();
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.shadowBlur = 8;
    ctx.strokeStyle = ctx.shadowColor = tint(Math.abs(x - P.x(y)) <= P.room);
    this.drawGate(ctx, g, P);
    if (r && !r.shank) {
      ctx.strokeStyle = ctx.shadowColor = tint(Math.abs(r.exitOff) <= 1);
      this.drawZone(ctx, g, P);
    }
    ctx.restore();
  }

  /**
   * Where the club's head is: on the ground (x, y), how far it's turned and lifted, and how plainly it's seen. It isn't tied to your
   * finger: going back it gathers pace and is soon out of the picture, and coming down it's whipped back in and through, much faster
   * than your hand, to meet the ball just as you do.
   */
  headNow(now, g) {
    const active = this.phase !== 'idle' && this.phase !== 'through';
    const tr = this.trace;
    // (it's in your hand to begin with, and only then whips away)
    const reach = (u) => (this.isPutter ? u : u + 6 * Math.max(0, u - 0.16) ** 2);
    const d = this.gripD(g);
    const s = this.samples;
    if (active) {
      const p = s[s.length - 1];
      const u = Math.max(0, (p.y - d - g.ballY) / g.lmax);
      const top = Math.max(0.02, (this.maxY - d - g.ballY) / g.lmax);
      const f = this.phase === 'down' ? reach(top) * (u / top) ** (this.isPutter ? 1 : 0.86) : reach(u);
      const q = s[Math.max(0, s.length - 5)];
      const lean = this.phase === 'down' && q.y > p.y + 3 ? clamp(Math.atan2(p.x - q.x, q.y - p.y), -0.7, 0.7) * 0.7 : 0;
      const want = lean + (this.isPutter ? 0.05 : 0.3) * Math.min(f, 1.3);
      this.tilt += (want - this.tilt) * (this.phase === 'down' ? 0.6 : 0.3);
      return { x: p.x, y: g.ballY + f * g.lmax, tilt: this.tilt, lift: clamp(f, 0, 1.2), a: 1, down: this.phase === 'down' };
    }
    const age = tr ? (now - tr.at) / 1000 : 99;
    if (tr && age < 0.7) {
      // on through the ball at the speed it came in, and away
      const dir = ((tr.result ? tr.result.fingerAngle : 0) * Math.PI) / 180;
      const v = this.outV || this.h * 6;
      const far = this.isPutter ? (v / 5) * (1 - Math.exp(-age * 5)) : v * age;
      return { x: tr.impact.x + Math.sin(dir) * far, y: g.ballY - Math.cos(dir) * far, tilt: clamp(dir, -0.8, 0.8) * 0.7 - (this.isPutter ? 0 : age * 3), lift: this.isPutter ? 0 : age * 3, a: this.isPutter ? clamp((0.7 - age) / 0.25, 0, 1) : 1, down: age < 0.1 };
    }
    if (!this.enabled || (tr && age < SAY)) return null;
    this.tilt *= 0.8;
    if (this.demo) {
      const u = (this.demo.y - g.ballY) / g.lmax;
      const f = u <= 0 ? u * 6 : this.demo.back ? reach(u) : (reach(0.8) * u) / 0.8;
      return { x: this.demo.x, y: g.ballY + f * g.lmax, tilt: 0.3 * clamp(f, 0, 1), lift: clamp(f, 0, 1), a: this.demo.a };
    }
    return { x: g.ballX, y: g.ballY, tilt: this.tilt, lift: 0, a: tr ? clamp((age - SAY) * 3, 0, 1) : 1 };
  }

  /** How high it's teed up, in balls' radii (0: it's on the ground). */
  teed() {
    if ((this.lie?.key || 'tee') !== 'tee' || this.isPutter) return 0;
    const w = this.club?.wood || 0;
    return w >= 1 ? 1.25 : w ? 0.85 : 0.5;
  }
  /** …and how far behind it the club's set down then (in balls' radii), so the peg can be seen. */
  behind() {
    return this.splash ? SAND_LINE - 1.1 : this.teed() ? (this.club.wood >= 1 ? 0.15 : 0.1) : 0;
  }

  /** The grass, with the ball in it (or on its peg) and the club behind: what it all looks like just now, for turf.js to draw. */
  turfNow(now, g, V, B, map) {
    const lie = this.lie?.key || 'tee';
    const sand = lie === 'bunker' || lie === 'waste';
    const { up } = V;
    const lift = this.teed();
    const sink = sinkOf(lie);
    const un = V.from(B.x, B.y + B.r * (1 - sink + lift) * up);
    const under = [g.ballX, un.y];
    const T = TUNING;
    const tr = this.trace;
    const age = tr ? (now - tr.at) / 1000 : 99;
    const hit = tr && !tr.whiff && this.phase !== 'address' && this.phase !== 'back' && this.phase !== 'down';
    const R = tr?.result;
    const things = [];
    const f = {
      V: [...V.sums, g.ballX], up, top: Math.max(0, V.at(0, 0).y - 4), under, br: g.br, fine: 23 * PAD.k ** 0.5, lift, sink, lie, land: this.lie?.land || '', sand, few: this.few,
      seen: (x, y) => {
        const p = V.at(x, y);
        const a = Math.abs(p.x - this.w / 2) / (this.w / 2);
        const ry = Math.min(this.h * 0.27, this.w * 0.67);
        const b = Math.max(0, ry - (p.y - V.at(0, 0).y), p.y - (this.h - ry)) / ry;
        return a * a + b * b < 1.06;
      },
      lanes: map, red: this.isPutter ? null : [g.ballY + g.lmax * TUNING.redAt, this.h - g.ballY - g.lmax * TUNING.redAt], glow: [this.glow[1] * 1.15, this.glow[-1] * 1.15, 0.8],
      plain: T.zone ? [0.66, 0.5, 0.06] : T.strain > 0.45 ? [0.72, 0.12, 0.05] : T.strain > 0.02 ? [0.6, 0.48, 0.1] : this.isPutter ? [0.34, 0.38, 0.24] : [0.52, 0.56, 0.36],
      breeze: this.breeze, things, ballS: 0.9, club: null, shade: null, hit: [0, -1, 0, 0],
    };
    const edge = (p) => clamp((p.y + g.br * 2.4) / (g.br * 1.6), 0, 1) * clamp((this.h + g.br * 0.8 - p.y) / (g.br * 1.6), 0, 1);

    // the club
    const at = this.club && this.headNow(now, g);
    let inFront = -1;
    if (at && at.a > 0.01) {
      const art = headPic(this.club, this.club.loft + (this.loftAdj || 0), V.tip, lift, B.r * this.turf.dpr);
      // (set down a little way behind a ball that's up on a peg, so the peg shows; it's gone as soon as the club moves)
      const rest = lift || this.splash ? clamp(1 - Math.abs(at.y - g.ballY) / (g.br * 2.5), 0, 1) * (at.down || (tr && age < 0.7) ? 0 : 1) : 0;
      const back = g.br * this.behind() * rest;
      const drop = lift * 0.93 * rest; // (and it sits on the ground till then, not up level with the ball)
      const spot = (x, y) => [under[0] + x - g.ballX, under[1] + y - g.ballY + back];
      const [cx, cy] = spot(at.x, at.y);
      const L = Math.min(1, at.lift);
      const was = this.lastHead;
      const turn = (at.tilt + (this.splash ? 0.38 : (this.stance || 0) * (Math.PI / 180))) * (0.3 + 0.7 * V.down);
      const put = (t, x, y, a) => {
        const p = V.at(x, y);
        const k = art.half * g.br * p.s * (1 + 0.1 * at.lift * V.down);
        t.put(t.picture('club' + art.key, () => art.pic), p.x, p.y + (bury + drop - at.lift * 1.3) * g.br * p.s * up, { r: k, turn, much: a * edge(p) });
      };
      const bury = lift || this.isPutter ? 0.02 : 0.1; // (its sole's down in the grass)
      // (mown grass is too short to come up over any of it; only the long stuff does, round its near edge)
      const long = /rough|deep|fescue|bunker|waste/.test(lie);
      const near = cy + art.deep * g.br * (!long ? 1.25 : this.club.wood || this.isPutter ? 0.92 : 0.62) + g.br * 1.1 * (long ? V.down * (this.isPutter ? 0.2 : 1) : 1);
      if (art.shows === 'face' && Math.abs(at.y - g.ballY) < g.br * 4) inFront = near + 0.02;
      things.push({
        y: near,
        draw: (t) => {
          if (at.down && was && !this.isPutter) {
            // everywhere it's been since the last picture: a blur, the faster the longer
            const n = clamp(Math.ceil(Math.hypot(at.x - was.x, at.y - was.y) / (g.br * 0.34)), 1, 20);
            for (let i = 0; i < n; i++) put(t, ...spot(was.x + ((at.x - was.x) * i) / n, was.y + ((at.y - was.y) * i) / n), (at.a * (0.1 + (0.5 * i) / n)) / Math.sqrt(n));
          }
          put(t, cx, cy, at.a * (at.down && !this.isPutter ? 0.92 : 1));
        },
      });
      const d = (at.lift * 2.4 - drop * 0.2) * g.br;
      f.shade = { pic: art.shade, key: art.key, x: cx + SUN[0] * d, y: cy + SUN[1] * d, r: art.half * g.br, a: at.a * (0.95 - 0.5 * L) * edge(V.at(cx, cy)) };
      const [vx, vy] = was ? [at.x - was.x, at.y - was.y] : [0, 0];
      const v = Math.hypot(vx, vy);
      f.club = { x: cx, y: cy, hw: art.hw * g.br, deep: art.deep * g.br, push: v > 0.5 && at.lift < 0.25 ? [vx / v, vy / v, clamp(v / g.br, 0, 1) * (1 - at.lift * 4)] : [0, 1, at.lift < 0.05 ? 0.3 : 0] };
      this.lastHead = { x: at.x, y: at.y };
    } else this.lastHead = null;

    // the ball, and what's just happened to it
    const gone = 0.75;
    const dir = ((R ? R.startDeg : 0) * 1.6 * Math.PI) / 180;
    const poor = R && /Topped|Chunked/.test(R.contactLabel);
    const held = this.isPutter || !hit ? 0 : 0.034; // (for that long it's squashed on the face)
    const low = sand ? [0.74, 0.66, 0.52, 1] : lie === 'green' ? [0.66, 0.72, 0.58, 0] : [0.42, 0.5, 0.34, 0];
    things.push({
      y: Math.max(under[1], inFront),
      draw: (t) => {
        if (lift * up > 0.05) this.drawPeg(t, V.at(...under), B, lift, up, hit ? age : -1, dir);
        if (inFront > 0 && !hit) t.put(null, B.x + B.r * 0.2, B.y + B.r * 0.34, { r: B.r * 1.5, kind: 2, much: 0.6, tint: [0, 0, 0, 0.4] });
        if (this.ballGlow) {
          const [c, r1, a] = this.ballGlow;
          t.put(null, B.x, B.y, { r: r1, kind: 2, much: a, tint: [...c.map((v) => v / 255), (B.r * 0.85) / r1] });
        }
        if (!hit) t.ball(B.x, B.y, B.r, { sink, tint: low });
        else if (age < held) t.ball(B.x + Math.sin(dir) * B.r * 0.1, B.y - Math.cos(dir) * B.r * 0.16 * (1 - up * 0.5), B.r * 1.1, { ry: B.r * (0.84 + 0.1 * up), turn: dir, sink: 0, tint: [1, 1, 1, 0] });
        else if (age < gone) {
          const at2 = (u) => {
            // (up and away: climbing by the club's loft, so from above it comes up at you and from behind it goes off into the distance)
            const climb = this.isPutter || poor ? 0 : (clamp((this.club?.loft || 20) * 0.72, 10, 42) * Math.PI) / 180;
            const d = g.br * (this.isPutter ? 9 : poor ? 11 : 74) * u;
            const [far, high] = [d * Math.cos(climb), d * Math.sin(climb)];
            const p = V.at(g.ballX + Math.sin(dir) * far, g.ballY - Math.cos(dir) * far);
            const k = ((p.s / B.s) * (1 + (high / (g.br * 24)) * V.down)) / (1 + (far * up) / (g.br * 34));
            return [p.x, p.y - high * p.s * up, B.r * k];
          };
          const u = age - held;
          const a = (q) => clamp(q[1] / (B.r * 1.2), 0, 1) * clamp((gone - age) * 6, 0, 1);
          // (too fast to see: drawn out along the way it's going)
          if (!this.isPutter && !poor) for (let i = 6; i > 0; i--) {
            const q = at2(Math.max(0, u - i * 0.0035));
            t.ball(...q, { much: a(q) * (0.36 - i * 0.05), tint: [1, 1, 1, 0] });
          }
          const q = at2(u);
          t.ball(...q, { much: a(q), tint: [1, 1, 1, 0] });
        } else t.ball(B.x, B.y, B.r, { sink, tint: low, much: clamp((age - gone) * 4, 0, 1) });
        t.around(under[1] - g.br * 2.2 * (1 - up));
      },
    });
    if (hit) {
      f.ballS = age < 0.05 ? 0.9 : age < gone ? 0 : 0.9 * clamp((age - gone) * 4, 0, 1);
      const a = ((R ? R.fingerAngle : 0) * Math.PI) / 180;
      if (age < 1.6) f.hit = [Math.sin(a), -Math.cos(a), (this.isPutter ? 0.12 : 1.15) * Math.exp(-age * 3.4), Math.cos(age * 21)];
    }
    return f;
  }

  /** The peg it's stood on; when it's hit, sent tumbling after it. p: where it goes into the ground. */
  drawPeg(t, p, B, lift, up, age, dir) {
    const tall = lift * B.r * up + B.r * 0.1;
    const r = B.r * 0.3;
    const pic = t.picture('peg', () => {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 192;
      const x = c.getContext('2d');
      const g = x.createLinearGradient(8, 0, 56, 0);
      for (const [at, v] of [[0, '#b9a98c'], [0.3, '#fffaf0'], [0.55, '#f1e6cf'], [1, '#8f7f63']]) g.addColorStop(at, v);
      x.fillStyle = g;
      x.beginPath();
      x.moveTo(6, 6);
      x.quadraticCurveTo(32, 20, 58, 6);
      x.bezierCurveTo(56, 34, 41, 36, 40, 62);
      x.lineTo(38, 192);
      x.lineTo(26, 192);
      x.lineTo(24, 62);
      x.bezierCurveTo(23, 36, 8, 34, 6, 6);
      x.fill();
      const d = x.createLinearGradient(0, 0, 0, 192);
      d.addColorStop(0, 'rgba(40,30,16,0.55)');
      d.addColorStop(0.16, 'rgba(40,30,16,0)');
      d.addColorStop(0.7, 'rgba(30,40,14,0)');
      d.addColorStop(1, 'rgba(30,40,14,0.6)');
      x.globalCompositeOperation = 'source-atop';
      x.fillStyle = d;
      x.fillRect(0, 0, 64, 192);
      return c;
    });
    if (age < 0 || age > 0.75) return t.put(pic, p.x, p.y - tall / 2, { r, ry: tall / 2, much: age > 0.75 ? clamp((age - 0.75) * 4, 0, 1) : 1 });
    const k = Math.min(1, age / 0.45);
    t.put(pic, p.x + Math.sin(dir) * B.r * k + B.r * 0.9 * k, p.y - tall / 2 - B.r * (1.5 * k + 2.4 * Math.sin(Math.PI * k) * up), { r, ry: tall / 2, turn: age * 17, much: clamp((0.5 - age) * 6, 0, 1) });
  }

  /** The rush of the club through the ball: a streak along the way it came and went, gone in a blink. */
  drawRush(now, g) {
    const tr = this.trace;
    const age = (now - tr.at) / 1000;
    const T = 0.26;
    if (this.isPutter || age > T || !this.outV) return;
    const { ctx } = this;
    const V = this.view(g);
    const a = (1 - age / T) ** 1.6;
    const dir = ((tr.result ? tr.result.fingerAngle : 0) * Math.PI) / 180;
    const s = this.samples;
    const into = s[Math.max(0, s.length - 7)];
    const from = Math.atan2(tr.impact.x - into.x, Math.max(6, into.y - g.ballY));
    const strong = clamp(this.outV / (this.h * 7), 0.25, 1);
    const back = this.h * 0.42 * strong * (1 - age / T);
    const on = g.ballY * 1.2;
    const wide = g.br * 1.15;
    let thick = 1;
    const pt = (d, side) => {
      // (d: along it, − before the ball, + past it)
      const an = d < 0 ? from : dir;
      const w = side * wide * thick * (d < 0 ? 1 - (-d / back) * 0.75 : 1 + (d / on) * 0.2);
      return V.at(tr.impact.x + Math.sin(an) * d + Math.cos(an) * w, g.ballY - Math.cos(an) * d + Math.sin(an) * w);
    };
    const l = ctx.createLinearGradient(0, V.at(0, g.ballY + back).y, 0, V.at(0, g.ballY - on).y);
    l.addColorStop(0, 'rgba(255,255,255,0)');
    l.addColorStop(0.6, `rgba(255,255,255,${0.17 * a * strong})`);
    l.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = l;
    // (one inside another, so it's soft at the sides)
    for (thick of [1, 0.8, 0.6, 0.4, 0.2]) {
      ctx.beginPath();
      [pt(-back, -1), pt(0, -1), pt(on, -1), pt(on, 1), pt(0, 1), pt(-back, 1)].forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p.x, p.y));
      ctx.fill();
    }
  }

  /** What the strike does to the ground, and what flies. */
  strikeGround(g, r) {
    const lie = this.lie?.key || 'tee';
    const sand = lie === 'bunker' || lie === 'waste';
    const wood = !!this.club?.wood;
    this.bits = [];
    this.divot = null;
    if (this.isPutter || !r) return;
    const fat = r.contactLabel === 'Heavy' ? 1 : r.contactLabel === 'Chunked' ? 2 : 0;
    const thin = r.contactLabel === 'Thin' || r.contactLabel === 'Topped';
    const deep = { rough: 1.5, deep: 2.2, firstcut: 1.2 }[lie] || 1;
    const into = r.splash ? (r.entry / 0.84) * g.br : 0; // (how far behind the ball it went in)
    const n = r.splash ? 190 : thin ? 5 : Math.round((sand ? 90 : lie === 'tee' ? (wood ? 8 : 16) : 26) * deep * (1 + 0.8 * fat));
    const cols = debrisOf(lie, this.lie?.land);
    const dir = (r.fingerAngle * Math.PI) / 180;
    const y0 = g.ballY + (r.splash ? into * 0.5 : 0) + g.br * (r.splash ? 0 : fat ? 0.7 + 0.5 * fat : 0.1);
    for (let i = 0; i < n; i++) {
      const a = dir + (Math.random() - 0.5) * (sand ? 1.5 : 1.9);
      const v = g.br * (4 + 17 * Math.random() ** 1.6);
      const c = !sand && (fat || !wood) && Math.random() < 0.14 + 0.16 * fat ? cols[2] : cols[Math.random() < 0.8 ? 0 : 1];
      this.bits.push({ x: this.trace.impact.x + (Math.random() - 0.5) * g.br * 1.3, y: y0 + (Math.random() - 0.5) * g.br * 0.7, vx: Math.sin(a) * v, vy: -Math.cos(a) * v, spin: Math.random() * 6, turn: (Math.random() - 0.5) * 24, s: g.br * (sand ? 0.05 + 0.07 * Math.random() : 0.07 + 0.17 * Math.random()), life: 0.35 + 0.5 * Math.random(), c, sand });
    }
    // (a clean one takes its turf after the ball, a fat one before it; off a tee, or thin, there's none)
    if (r.splash) {
      this.divot = { x: this.trace.impact.x - Math.sin(dir) * into, y: g.ballY + Math.cos(dir) * into, dir, len: into + g.br * 2.6, wide: g.br * 0.98, sand, edge: Array.from({ length: 26 }, () => 0.86 + 0.26 * Math.random()) };
    } else if (!thin && !(wood && !fat) && (lie !== 'tee' || fat) && lie !== 'green') {
      const back = g.br * (fat ? 0.9 + 0.7 * fat : -0.2);
      this.divot = { x: this.trace.impact.x - Math.sin(dir) * back, y: g.ballY + Math.cos(dir) * back, dir, len: g.br * (fat ? 2.5 : 1.9), wide: g.br * (0.5 + 0.08 * fat), sand, edge: Array.from({ length: 26 }, () => 0.84 + 0.3 * Math.random()) };
    }
  }

  drawDivot(g) {
    const v = this.divot;
    // (gone as the next ball comes)
    const a = clamp((0.95 - (performance.now() - this.trace.at) / 1000) * 5, 0, 1);
    if (!v || a <= 0) return;
    const { ctx } = this;
    const V = this.view(g);
    const p = V.at(v.x, v.y);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(p.x, p.y + g.br * p.s * 0.75 * V.up);
    ctx.scale(p.s, p.s * Math.max(0.3, V.down));
    ctx.rotate(v.dir);
    ctx.scale(v.wide, v.len / 2);
    // (a torn edge, pale where the grass is folded back, then the soil, darkest on the side away from the light)
    const ring = (k, dx, dy) => {
      ctx.beginPath();
      v.edge.forEach((e, n) => {
        const a = (n / v.edge.length) * Math.PI * 2;
        ctx[n ? 'lineTo' : 'moveTo'](Math.cos(a) * e * k + dx, -1 + Math.sin(a) * e * k + dy);
      });
      ctx.closePath();
    };
    for (const [k, dx, dy, c] of v.sand ? [[1.1, 0.06, 0.03, 'rgba(255,250,232,0.55)'], [1, 0, 0, 'rgba(150,118,76,0.42)'], [0.72, 0.08, 0.05, 'rgba(196,166,120,0.5)']] : [[1.12, 0.07, 0.03, 'rgba(176,204,110,0.6)'], [1, 0, 0, 'rgba(38,25,14,0.92)'], [0.78, 0.1, 0.05, 'rgba(92,63,38,0.9)'], [0.4, 0.14, 0.1, 'rgba(122,88,56,0.6)']]) {
      ctx.fillStyle = c;
      ring(k, dx, dy);
      ctx.fill();
    }
    ctx.restore();
  }

  drawBits(now, g) {
    const t = (now - this.trace.at) / 1000;
    if (!this.bits.length || t > 0.9) return;
    const { ctx } = this;
    const V = this.view(g);
    ctx.save();
    for (const b of this.bits) {
      const k = t / b.life;
      if (k >= 1) continue;
      const e = (1 - Math.exp(-t * 4.5)) / 4.5;
      const p = V.at(b.x + b.vx * e, b.y + b.vy * e);
      const s = b.s * (1 + 0.7 * Math.sin(Math.PI * k)); // (up towards you, and down again)
      const { x } = p;
      const y = p.y - V.up * Math.sin(Math.PI * k) * b.s * 14;
      ctx.globalAlpha = 1 - k * k;
      ctx.fillStyle = `rgb(${b.c.map(Math.round)})`;
      if (b.sand) ctx.fillRect(x - s / 2, y - s / 2, s, s);
      else {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(b.spin + b.turn * t);
        ctx.fillRect(-s * 0.14, -s, s * 0.28 + 0.6, s * 2);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  /** The spin you've put on it: a plain grey arrow, down for backspin and up for topspin, to where the club will meet the ball. */
  spinMark(x, y, r, held) {
    const { ctx } = this;
    const v = [-(this.shape || 0) * r * 0.62, -(this.spin || 0) * r * 0.62];
    const L = Math.hypot(...v);
    const w = Math.max(1.6, r * 0.06);
    const a = Math.atan2(v[1], v[0]);
    const hd = Math.min(r * 0.24, L * 0.9);
    ctx.save();
    ctx.translate(x, y);
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const [c, lw] of [['rgba(255,255,255,0.75)', w * 2.1], ['rgba(62,70,78,0.92)', w]]) {
      ctx.strokeStyle = c;
      ctx.lineWidth = lw;
      ctx.beginPath();
      if (L > 1) {
        ctx.moveTo(0, 0);
        ctx.lineTo(...v);
        for (const t of [-2.4, 2.4]) {
          ctx.moveTo(...v);
          ctx.lineTo(v[0] + Math.cos(a + t) * hd, v[1] + Math.sin(a + t) * hd);
        }
      } else if (held) ctx.arc(0, 0, r * 0.17, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Tap the ball and it comes up close: drag up or down for topspin or backspin. */
  spinBox() {
    const r = Math.min(this.w * 0.36, this.h * 0.2, 96);
    return { x: this.w / 2, y: this.h * 0.36, r };
  }
  openSpin(on) {
    this.spinOpen = on;
    this.drawnAt = 0;
    this.el.classList.toggle('spinning', on);
    if (on) this.handlers.onSpinOpen?.();
  }
  setSpinAt(p) {
    const b = this.spinBox();
    const v = clamp((b.y - p.y) / (b.r * 0.62), -1, 1);
    const u = clamp((b.x - p.x) / (b.r * 0.62), -1, 1);
    // (to the left, it bends left: a draw)
    this.handlers.onSpin?.(Math.abs(v) < 0.14 ? 0 : v, Math.abs(u) < 0.16 ? 0 : Math.sign(u) * clamp(Math.abs(u), 0.28, 1));
    this.drawnAt = 0;
  }
  drawSpin() {
    const { ctx, w, h } = this;
    const b = this.spinBox();
    const c = this.shape || 0;
    const s = this.spin || 0;
    ctx.fillStyle = 'rgba(8,20,13,0.84)';
    ctx.beginPath();
    ctx.roundRect(4, 4, w - 8, h - 8, Math.min(w / 2 - 4, 90));
    ctx.fill();
    // the way it'll fly: off the top of the ball, bending as it will
    const top = b.y - b.r - 8;
    const high = Math.min(top - 26, b.r * 1.15);
    const at = (u) => [b.x + c * b.r * 0.75 * (Math.sin(u * Math.PI * 0.9) - u * 1.15), top - high * u];
    ctx.save();
    ctx.lineCap = ctx.lineJoin = 'round';
    const l = ctx.createLinearGradient(0, top, 0, top - high);
    l.addColorStop(0, 'rgba(255,255,255,0.15)');
    l.addColorStop(0.6, 'rgba(255,255,255,0.95)');
    ctx.strokeStyle = l;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let i = 0; i <= 20; i++) ctx[i ? 'lineTo' : 'moveTo'](...at(i / 20));
    const [e, q] = [at(1), at(0.9)];
    const a = Math.atan2(e[1] - q[1], e[0] - q[0]);
    for (const t of [-2.5, 2.5]) {
      ctx.moveTo(...e);
      ctx.lineTo(e[0] + Math.cos(a + t) * 9, e[1] + Math.sin(a + t) * 9);
    }
    ctx.stroke();
    ctx.restore();
    drawGolfBall(ctx, b.x, b.y, b.r);
    this.spinMark(b.x, b.y, b.r, true);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fbf6ea';
    ctx.font = `italic 800 25px ${COND}`;
    putText(ctx, callName(c).toUpperCase(), w / 2, b.y + b.r + 28, w - 20);
    ctx.fillStyle = 'rgba(251,246,234,0.8)';
    ctx.font = `600 16px ${COND}`;
    const pct = Math.round(Math.abs(s) * 100);
    putText(ctx, !s ? (c ? 'Normal Spin' : 'Drag on the Ball') : s < 0 ? `Backspin ${pct}%` : `Topspin ${pct}%`, w / 2, b.y + b.r + 52, w - 20);
    const y = Math.min(h - 46, b.y + b.r + 90);
    ctx.fillStyle = '#fbf6ea';
    ctx.beginPath();
    ctx.roundRect(w / 2 - 42, y - 17, 84, 34, 17);
    ctx.fill();
    ctx.fillStyle = '#17231a';
    ctx.font = `700 17px ${COND}`;
    putText(ctx, 'Done', w / 2, y + 0.5);
  }

  /**
   * Swings by itself, for a shot that's simulated: as hard as `power`, and about as well as somebody would. wild: how far from a perfect
   * one, 0 … 1 and more. To show how (see guide.js): rate slows it down to be watched; rush, over and off spoil it. It goes through just as if a finger had drawn it. Gives false if it can't just now.
   */
  auto(power, wild = 0.5, { rate = 1, rush = 1, over = 0, miss: off = 0 } = {}) {
    if (!this.enabled || this.phase !== 'idle' || this.ghost) return false;
    if (this.spinOpen) this.openSpin(false);
    const g = this.geo;
    const T = TUNING;
    const bell = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.2832 * Math.random()) * wild;
    let { samples } = idealSwing(g, power, this.isPutter, 0);
    if (over) for (const s of samples) if (s.y > g.ballY) s.y = g.ballY + (s.y - g.ballY) * over;
    if (rate < 1) samples = samples.flatMap((s, i) => (i && samples[i - 1].y > g.ballY ? [{ x: (s.x + samples[i - 1].x) / 2, y: (s.y + samples[i - 1].y) / 2, t: (s.t + samples[i - 1].t) / 2 }, s] : [s]));
    const line = this.isPutter ? null : this.callPath(g);
    let top = 0;
    samples.forEach((s, i) => s.y > samples[top].y && (top = i));
    const t1 = samples[top].t;
    const pace = Math.exp(bell() * 0.13) / rush;
    const miss = (clamp(bell() * 0.34, -1.1, 1.1) + off) * T.strikeRadius;
    const lean = bell() * 0.045;
    const curl = bell() * 3.5;
    for (const [i, s] of samples.entries()) {
      const d = s.y - g.ballY;
      if (line && this.shape) s.x = line.x(s.y);
      if (i > top) s.t = t1 + (s.t - t1) * pace;
      s.x += miss * (i > top ? 1 : i / top) + lean * d * (i > top ? 1 : 0.5) + curl * Math.sin((clamp(d / (g.lmax * power), 0, 1)) * Math.PI);
    }
    this.pointerId = 'auto';
    this.byItself = true;
    this.onBall = false;
    this.held = { x: 0, y: 0, from: 0, k: 0 };
    this.phase = 'address';
    this.samples = [{ ...samples[0] }];
    this.follow = [];
    this.lastHead = this.trace = this.divot = null;
    this.maxY = samples[0].y;
    this.tilt = 0;
    this.hint = false;
    this.handlers.onAddress?.();
    this.ghost = { samples, i: 1, t: -0.25 * rate, was: performance.now(), rate };
    return true;
  }
  autoTick(now) {
    const G = this.ghost;
    if (!G) return;
    // (slowly only till it's hit: what comes after is over in a flash)
    G.t += ((now - G.was) / 1000) * (this.phase === 'through' ? 1 : G.rate);
    G.was = now;
    const { t } = G;
    while (this.ghost && G.i < G.samples.length && G.samples[G.i].t <= t) {
      if (this.phase === 'idle' || this.pointerId !== 'auto') break; // (called off)
      this.add({ ...G.samples[G.i++] });
    }
    if (G.i < G.samples.length && this.phase !== 'idle' && this.pointerId === 'auto') return;
    this.ghost = null;
    if (this.pointerId !== 'auto') return;
    this.waiting?.();
    this.phase = 'idle';
    this.pointerId = null;
  }

  /** Where the finger is that's swinging it, on the pad. */
  ghostAt() {
    const G = this.ghost;
    const s = G?.samples[Math.max(0, G.i - 1)];
    return s && this.view(this.geo).at(s.x, s.y);
  }

  /** How the ball's lying and what that costs, at the foot of the ground it's on: if there's anything to say about it. */
  drawLieName(ctx) {
    const l = this.lie;
    if (!l) return;
    const { w, h } = this;
    const say = [!l.cost || /^(Tee|Fairway|Green)$/.test(l.name) ? (this.isPutter || l.name === 'Tee' || l.name === 'Fairway' ? '' : l.name) : `${l.name} ${l.cost}`, l.slope].filter(Boolean);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 5;
    say.forEach((t, i) => {
      ctx.font = `${i ? 600 : 700} ${i ? 14 : 15.5}px ${COND}`;
      ctx.fillStyle = !i && l.bad ? '#ffc7b5' : '#fbf6ea';
      putText(ctx, t, w / 2, h - 14 - (say.length - 1 - i) * 17, w - 14);
    });
    ctx.restore();
  }

  draw(now) {
    this.autoTick(now);
    const { ctx, dpr, w, h } = this;
    const active = this.phase !== 'idle' && this.phase !== 'through';
    // (with no finger on it there's little going on: a few times a second is plenty, but for the burst at impact)
    const calm = !active && this.phase === 'idle' && !(this.trace && now - this.trace.at < SAY * 1000 + 100) && !(now - this.flash < 600);
    if (calm && this.wasCalm && now - this.drawnAt < (this.hint ? 16 : 60)) {
      // (the grass never quite stops, though)
      if (this.frame && now - this.turfAt > (!this.enabled ? 120 : this.few < 1 ? 45 : 30)) this.turf.draw(this.frame, (this.turfAt = now));
      return;
    }
    this.wasCalm = calm;
    const popping = !!this.trace && now - this.trace.at < SAY * 1000;
    if (popping !== this.popping) this.el.classList.toggle('struck', (this.popping = popping));
    this.drawnAt = now;
    const g = this.geo;
    const V = this.view(g);
    const B = V.at(g.ballX, g.ballY);
    B.r = g.br * B.s;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // The ground it's lying on, close up, with the ways to swing washed over it, and the words.
    ctx.lineCap = 'round';
    const map = this.softly(g);
    const fan = !!TUNING.fan && !this.isPutter;
    const ticks = this.ticks();
    const flag = this.flag();
    this.layer('ink', JSON.stringify([ticks, flag, this.lie, this.isPutter, this.shape, active, g.br, g.ballY, g.gate, TUNING.gate, TUNING.tight, this.want, HAND.left, V.key, fan && TUNING.fan, popping]), (x) => {
      this.drawTicks(x, g, ticks, flag);
      if (!active && !popping) this.drawLieName(x);
      if (this.splash) this.drawSandLine(x, g);
      if (fan && !popping) this.drawCall(x, g);
    });
    this.demo = null;
    if (this.hint && this.enabled && this.phase === 'idle') this.demo = this.demoAt(now, g);
    if (this.trace) this.drawDivot(g);
    if (this.trace?.result?.splash && !active) this.drawWentIn(ctx, g);
    if (fan) this.drawFan(g, now);
    if (fan) this.drawPassed(ctx, g, now);
    if (fan) this.drawMade(ctx, g, now);

    // too far back: the red at the foot of it comes up bright
    const back = active ? (this.maxY - g.ballY) / g.lmax : 0;
    const over = active && !this.isPutter && back > TUNING.redAt;
    if (over) {
      const y0 = V.at(0, g.ballY + g.lmax * TUNING.redAt).y;
      const l = ctx.createLinearGradient(0, y0, 0, h);
      const k = clamp((back - TUNING.redAt) / 0.08, 0.3, 1);
      l.addColorStop(0, `rgba(255,120,30,${0.34 * k})`);
      l.addColorStop(1, `rgba(190,10,20,${0.3 * k})`);
      ctx.fillStyle = l;
      ctx.beginPath();
      ctx.ellipse(w / 2, y0, w * 0.44, h - y0, 0, 0, Math.PI);
      ctx.fill();
    }

    // Stroke trace (live or last swing)
    const seen = (p) => (V.flat ? p : V.at(p.x, p.y));
    const samples = active ? this.samples : this.trace?.samples;
    const follow = active ? null : this.trace?.follow;
    ctx.save();
    if (active) {
      // (the ball's on top of it)
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.arc(B.x, B.y, B.r, 0, Math.PI * 2, true);
      ctx.clip('evenodd');
    }
    if (samples && samples.length > 1) {
      const fade = active ? 1 : clamp(1 - (now - this.trace.at - 6000) / 3000, 0.35, 1);
      let maxI = 0;
      samples.forEach((s, i) => {
        if (s.y > samples[maxI].y) maxI = i;
      });
      const pts = samples.map(seen);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = `rgba(255,255,255,${0.4 * fade})`;
      if (maxI > 0) {
        through(ctx, pts.slice(0, maxI + 1));
        ctx.stroke();
      }
      // Downswing: white while swinging, then the colour of the strike (green = flush … red = miss).
      const sc = active ? [255, 255, 255] : this.strikeRGB();
      const glow = !active && this.trace && (this.trace.whiff ? 0 : 1 - clamp(this.strikeOff(), 0, 1));
      if (samples.length - 1 > maxI) {
        ctx.save();
        if (glow > 0.6) {
          ctx.shadowColor = `rgba(${sc},${0.9 * fade})`;
          ctx.shadowBlur = 14 * glow;
        }
        ctx.lineWidth = active ? 4 : 5;
        ctx.strokeStyle = `rgba(${sc},${0.95 * fade})`;
        through(ctx, pts, maxI);
        ctx.stroke();
        if (follow && follow.length > 1) {
          ctx.lineWidth = 4;
          ctx.strokeStyle = `rgba(${sc},${0.5 * fade})`;
          through(ctx, follow.map(seen));
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    ctx.restore();
    if (this.trace && !active) this.drawRush(now, g);

    // What the ball has to say glows round it: nothing's ever drawn on the ball itself.
    const flashOn = now - this.flash < 500;
    const br = B.r;
    this.ballGlow = null;
    if (TUNING.zone) this.ballGlow = [[255, 208, 70], br * 1.75, 0.8 + 0.15 * Math.sin(now / 320)];
    if (active && !this.isPutter && this.phase !== 'address') {
      // the sweet spot: green, and as big as this swing leaves it. It shrinks, through yellow to red, as you pull back past 85%
      const left = 1 - riskOf(back);
      const warm = clamp((back - TUNING.warnAt) / 0.08, 0, 1);
      const hot = clamp((back - TUNING.redAt + 0.02) / 0.05, 0, 1);
      this.ballGlow = [[60 + 190 * warm, 226 - 20 * warm - 120 * hot, 120 - 60 * warm - 10 * hot], br * (1.35 + 0.55 * left), 0.9];
    }
    if (flashOn) this.ballGlow = [[255, 110, 90], br + 14, 0.95];
    this.frame = this.turfNow(now, g, V, B, map);
    this.turf.draw(this.frame, (this.turfAt = now));
    if ((this.spin || this.shape) && !this.isPutter && (active || !this.trace || now - this.trace.at > 1000)) this.spinMark(B.x, B.y, br);
    if (this.trace) this.drawBits(now, g);

    // The last swing's line on across the ball, at the angle it really took, and a burst of the strike colour.
    if (!active && this.trace?.impact) {
      const fade = clamp(1 - (now - this.trace.at - 6000) / 3000, 0.35, 1) * (this.trace.whiff ? 1 : clamp((now - this.trace.at - 750) / 250, 0, 1));
      const { samples: s, follow: f, impact } = this.trace;
      const col = this.strikeRGB();
      if (fade > 0.01) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(B.x, B.y, br, 0, Math.PI * 2);
        ctx.clip();
        ctx.lineCap = ctx.lineJoin = 'round';
        through(ctx, [...s.slice(-8), ...f.slice(1, 9)].map(seen));
        ctx.strokeStyle = `rgba(14,34,22,${0.4 * fade})`;
        ctx.lineWidth = 6.5;
        ctx.stroke();
        ctx.strokeStyle = `rgba(${col},${fade})`;
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.restore();
        // (and just where on the ball that was)
        const p = seen({ x: impact.x, y: g.ballY });
        ctx.fillStyle = `rgba(255,255,255,${fade})`;
        ctx.strokeStyle = `rgba(14,34,22,${0.8 * fade})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(3, br * 0.13), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      this.drawBurst(now, B, col);
    }

    // How far that is, by your finger as you swing
    if (active && this.phase !== 'address') {
      const last = seen(this.samples[this.samples.length - 1]);
      const label = this.estimate(back);
      ctx.save();
      ctx.font = `italic 800 ${over ? 25 : 22}px ${COND}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ctx.shadowBlur = 6;
      ctx.fillStyle = '#ffffff';
      const half = ctx.measureText(label).width / 2 + 4;
      if (!over) putText(ctx, label, clamp(last.x, half, w - half), clamp(last.y + 26, 20, h - 14));
      else putText(ctx, 'TOO FAR', w / 2, (V.at(0, g.ballY + g.lmax * TUNING.redAt).y + h) / 2 - 4);
      ctx.restore();
    } else if (this.enabled && this.phase === 'idle' && (!this.trace || now - this.trace.at > SAY * 1000)) this.drawHandle(now, g);
    if (fan) this.drawSteps(ctx, g, now);
    if (this.spinOpen) this.drawSpin();
  }

  /** Where to take hold of it: the top of the club's face, right behind the ball. (A tap on the ball is for the shot; on the club, which one.) */
  gripAt(g) {
    const V = this.view(g);
    const b = V.at(g.ballX, g.ballY);
    const lift = this.teed();
    const edge = (1 + this.behind()) * V.down + (1 + lift - (this.club?.wood >= 1 ? 1.6 : 1.4)) * V.up;
    return { x: b.x, y: b.y + g.br * b.s * (Math.max(1, lift ? edge : 1) + 0.14) };
  }
  /** …and how far behind the middle of the ball that is, on the ground. */
  gripD(g) {
    const p = this.gripAt(g);
    return this.view(g).from(p.x, p.y).y - g.ballY;
  }
  drawHandle(now, g) {
    const { ctx } = this;
    const p = this.gripAt(g);
    let a = 1;
    if (this.demo) {
      p.y += this.view(g).at(0, this.demo.y).y - this.view(g).at(0, g.ballY).y;
      p.x += this.demo.x - g.ballX;
      a = this.demo.a;
    }
    if (a < 0.02 || p.y < -20) return;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 5;
    // the face itself, lit up from heel to toe
    const half = g.br * (this.isPutter ? 1.25 : 1.05);
    const beat = 0.5 + 0.5 * Math.sin(now / 420);
    const l = ctx.createLinearGradient(p.x - half, 0, p.x + half, 0);
    for (const [at, o] of [[0, 0], [0.22, 1], [0.78, 1], [1, 0]]) l.addColorStop(at, `rgba(255,255,255,${o})`);
    ctx.strokeStyle = l;
    for (const [wide, o] of [[13, 0.16 + 0.12 * beat], [3.5, 0.95]]) {
      ctx.globalAlpha = a * o;
      ctx.lineWidth = wide;
      ctx.beginPath();
      ctx.moveTo(p.x - half, p.y);
      ctx.lineTo(p.x + half, p.y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    // (this way)
    for (let i = 0; i < 2; i++) {
      const k = (now / 900 + 1 - i * 0.28) % 1;
      ctx.globalAlpha = a * (this.demo ? 0 : 0.35 + 0.65 * Math.max(0, Math.sin(k * Math.PI * 2)));
      const y = p.y + 13 + i * 8;
      ctx.beginPath();
      ctx.moveTo(p.x - 6, y);
      ctx.lineTo(p.x, y + 5);
      ctx.lineTo(p.x + 6, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** How far back is how many yards (or feet), for the club in his hands: a mark at each down the side, and a little flag for how far the pin is. */
  drawTicks(ctx, g, ticks, flag) {
    const { w, h } = this;
    const V = this.view(g);
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 4;
    // (on the right; a fade comes down that side, so for one they're out of its way on the left)
    const left = !this.isPutter && this.shape < 0;
    const X = (v) => (left ? v : w - v);
    ctx.textAlign = left ? 'left' : 'right';
    ctx.textBaseline = 'middle';
    ctx.lineCap = 'round';
    const at = (p) => g.ballY + g.lmax * (p === 1 && !this.isPutter ? TUNING.redAt : p);
    // (the flag's own number does for any mark it's as good as on top of, and so does the one for where you're aiming)
    const fy = flag && flag.p <= 1.02 ? V.at(0, at(Math.min(1, flag.p))).y : h - (this.lie && (this.lie.cost || this.lie.slope) ? 48 : 20);
    const near = (y) => flag && Math.abs(y - fy) < 15;
    const sure = ticks.filter((t) => t.aim || t.p === 1).map((t) => V.at(0, at(t.p)).y);
    for (const tk of ticks) {
      const full = tk.p === 1;
      const y = at(tk.p);
      const sy = V.at(0, y).y;
      const ax = g.arcX(y);
      if (full || tk.aim) {
        // a full swing; or how far back gets it to where you're aiming
        const half = laneAt(g, y - g.ballY)[tk.aim || this.isPutter ? 'mid' : 'far'] * 1.06;
        const [a, b] = [V.at(ax - half, y), V.at(ax + half, y)];
        const dash = ctx.createLinearGradient(a.x, 0, b.x, 0);
        for (const [q, o] of [[0, 0], [0.14, 1], [0.86, 1], [1, 0]]) dash.addColorStop(q, `rgba(${tk.aim ? '255,255,255' : '255,212,64'},${o})`);
        ctx.strokeStyle = dash;
        ctx.lineWidth = tk.aim ? 2 : 2.5;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      } else if (sure.some((q) => Math.abs(q - sy) < 15)) continue;
      if (near(sy)) continue;
      if (!full && !tk.aim) {
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(X(8), sy);
        ctx.lineTo(X(2), sy);
        ctx.stroke();
      }
      ctx.font = `700 ${full || tk.aim ? 18 : 15}px ${COND}`;
      ctx.fillStyle = full ? '#ffd640' : tk.aim ? '#fff' : 'rgba(255,255,255,0.88)';
      putText(ctx, tk.label, X(full || tk.aim ? 3 : 12), full && !this.isPutter ? sy - 11 : sy);
    }
    if (flag) {
      const out = flag.p > 1.02;
      ctx.font = `700 17px ${COND}`;
      ctx.globalAlpha = out ? 0.8 : 1;
      ctx.fillStyle = '#fff';
      putText(ctx, flag.label, X(left ? 15 : 3), fy);
      const x = left ? 11 : w - 3 - ctx.measureText(flag.label).width - 8;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x, fy + 7);
      ctx.lineTo(x, fy - 8);
      ctx.stroke();
      ctx.fillStyle = '#ff4d3d';
      ctx.beginPath();
      ctx.moveTo(x, fy - 8);
      ctx.lineTo(x - 9, fy - 4.5);
      ctx.lineTo(x, fy - 1);
      ctx.fill();
    }
    ctx.restore();
  }

  /** The club showing how it's done, over and over. */
  demoAt(now, g) {
    const cyc = ((now - this.hintStart) / 2600) % 1;
    const far = g.lmax * 0.8;
    let d = 0;
    let a = 1;
    if (cyc < 0.12) a = cyc / 0.12;
    else if (cyc < 0.55) d = far * ease((cyc - 0.12) / 0.43);
    else if (cyc < 0.62) d = far;
    else if (cyc < 0.74) d = far - (far + g.br * 3) * ((cyc - 0.62) / 0.12) ** 2;
    else {
      a = Math.max(0, 1 - (cyc - 0.74) / 0.08);
      d = a > 0 ? -g.br * 3 : 0;
      if (cyc > 0.93) a = 0;
    }
    return { x: this.isPutter ? g.arcX(g.ballY + d) : this.callPath(g).x(g.ballY + d), y: g.ballY + d, a, back: cyc < 0.62 };
  }
}

const SAY = 2.3; // (how long it's up for, what you did: seconds)
const COND = "'Barlow Condensed','Bahnschrift','Arial Narrow',sans-serif";
/** What a called shot's called. */
export const callName = (c) => (!c ? 'Straight' : `${Math.abs(c) > 0.72 ? 'Big ' : Math.abs(c) < 0.42 ? 'Little ' : ''}${c > 0 ? 'Draw' : 'Fade'}`);
/** How fast a swing was: in words, and −1 much too slow … 0 just right … 1 much too fast. */
export function paceOf(r) {
  const k = r.paceLn / Math.min(TUNING.paceTolerance, 0.4);
  const a = Math.abs(k);
  const way = k > 0 ? 'Fast' : 'Slow';
  return [a < 0.55 ? 'Good Speed' : a < 1.15 ? `A Little ${way}` : `Too ${way}`, clamp(k / 2.05, -1, 1)];
}
/**
 * A splash out of the sand: a good swing puts the club in two inches behind the ball. Rushed, it goes in closer, and then into the ball
 * itself; slow, it goes in further back and the sand soaks it up. The sand's between them, so where on the face hardly matters.
 */
export function splashed(r) {
  if (r.putter || r.shank) return r;
  const label = r.contactLabel;
  const c = r.contact;
  const miss = c >= 0.9 ? (1 - c) * 3.5 : c >= 0.72 ? 0.35 + ((0.9 - c) / 0.18) * 0.5 : c >= 0.45 ? 0.95 + ((0.72 - c) / 0.27) * 0.7 : 1.7 + ((0.45 - c) / 0.45) * 1.9;
  const near = label === 'Thin' || label === 'Topped' ? true : label === 'Heavy' || label === 'Chunked' ? false : r.paceLn > 0;
  r.splash = true;
  // (the speed of it matters most of all)
  const off = Math.max(miss, (Math.abs(r.paceLn) - 0.16) * 1.9);
  r.entry = near ? Math.max(0, 2 - off * 1.1) : 2 + off;
  const e = r.entry;
  r.contactLabel = Math.abs(e - 2) <= 0.4 ? 'Pure' : e < 0.3 ? 'Topped' : e < 0.9 ? 'Thin' : e > 3.6 ? 'Chunked' : e > 2.95 ? 'Heavy' : 'Solid';
  r.contact = { Pure: Math.max(0.9, c), Solid: clamp(c, 0.74, 0.88), Thin: 0.55, Heavy: 0.55, Topped: 0.3, Chunked: 0.3 }[r.contactLabel];
  r.strikeMult = 1;
  r.startDeg *= 0.6;
  r.curveDeg *= 0.3;
  r.shape = shapeName(r);
  return r;
}
/** "2 inches", "half an inch". */
export const inches = (v) => {
  const h = Math.round(v * 2) / 2;
  if (h <= 0) return 'right at';
  if (h === 0.5) return 'half an inch';
  return `${Math.floor(h)}${h % 1 ? '½' : ''} inch${h > 1 ? 'es' : ''}`;
};
const WORD = { Heavy: 'Fat', Chunked: 'Chunked', 'Mis-hit': 'Mis-hit' };
/**
 * What you did, in a few words: how it was struck, and what kind of shot it is. Gives [struck, shot, side (+ a draw's, − a fade's)].
 * A bend you swung for is a draw or a fade, and how big a one; one you didn't is a hook or a slice.
 */
export function verdict(r, loft = 0) {
  const main = WORD[r.contactLabel] || r.contactLabel;
  const at = r.startDeg < -2.5 ? 'Pulled' : r.startDeg > 2.5 ? 'Pushed' : '';
  if (r.putter) return [main, r.startDeg < -1 ? 'Pulled It' : r.startDeg > 1 ? 'Pushed It' : 'On Line', 0];
  if (r.shank) return [main, '', 0];
  if (r.splash) return [{ Topped: 'Bladed', Thin: 'Thin', Heavy: 'Fat' }[r.contactLabel] || main, r.entry < 0.3 ? 'Hit the Ball First' : `${inches(r.entry).replace('half an', 'Half an').replace('inch', 'Inch')} Behind`, 0];
  if (r.contactLabel === 'Topped' || r.contactLabel === 'Chunked') return [main, at ? at + ' It' : '', 0];
  const c = r.curveDeg;
  const size = Math.abs(c);
  const high = loft >= 3 ? 'High' : loft <= -3 ? 'Low' : '';
  if (size < 1.3) return [main, at ? at + ' It' : [high, 'Straight'].filter(Boolean).join(' '), 0];
  const side = c < 0 ? 1 : -1;
  const asked = r.bend * side > 0.02;
  const wild = !asked && size > 4.5;
  const name = wild ? (side > 0 ? 'Hook' : 'Slice') : side > 0 ? 'Draw' : 'Fade';
  const how = asked ? (size > 4.6 ? 'Big' : size < 2.6 ? 'Little' : r.contact >= 0.9 && !high ? 'Great' : '') : '';
  return [main, [asked ? '' : at.replace('ed', ''), how, high, name].filter(Boolean).join(' '), side];
}

const ease = (t) => t * t * (3 - 2 * t);
const easeOut = (t) => 1 - (1 - t) * (1 - t);

// Strike colour: vivid green in the middle of the face → yellow → orange → red at the edge / a miss.
const STRIKE_STOPS = [
  [0, [40, 232, 110]],
  [0.12, [140, 232, 80]],
  [0.32, [250, 214, 55]],
  [0.62, [255, 138, 36]],
  [0.9, [255, 58, 48]],
];
export function strikeColor(off) {
  if (off <= 0) return STRIKE_STOPS[0][1];
  for (let i = 1; i < STRIKE_STOPS.length; i++) {
    const [o1, c1] = STRIKE_STOPS[i];
    if (off <= o1) {
      const [o0, c0] = STRIKE_STOPS[i - 1];
      const k = (off - o0) / (o1 - o0);
      return c0.map((v, j) => Math.round(v + (c1[j] - v) * k));
    }
  }
  return STRIKE_STOPS[STRIKE_STOPS.length - 1][1];
}
