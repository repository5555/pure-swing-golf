// The swing pad: touch the ball, pull down (backswing), swing up through it.
// Everything about the shot comes from how that finger/mouse stroke was made.
import { clamp, gauss, deg } from './util.js';
import { drawGolfBall } from './ballart.js';
import { HAND, putText } from './hand.js';

/** Which way the swing meter runs: straight up and down, or round the club's own arc. */
export const METER = { straight: true };

/** Knobs for the feel of the swing. Tweak these to make it easier or harder. */
export const TUNING = {
  ballYFrac: 0.235, // where the ball sits in the pad (fraction of pad height)
  ballXFrac: 0.56, // a little right of centre, so the arc has room on the golfer's side
  ballR: 21, // ball radius on the pad (px)
  // The club swings on an arc around the golfer (a right-hander stands to the left of the ball):
  // back and inside, square at the ball, then inside again on the follow-through.
  arcDepth: 0.21, // how far inside the arc is at a full backswing (fraction of pad width)
  backswingFrac: 0.62, // pull this far below the ball (fraction of pad height) = 100% power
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
  // With skills on, a draw or a fade is a route: down through its gate on one side of the dotted line, through the ball, and out
  // through its zone on the other side. fan: [from, to], degrees either side of straight on, for the zones past the ball.
  fan: null,
  strain: 0, // …and how much of a stretch the set-up is, 0–1
};

/**
 * Difficulty: all but Expert widen every tolerance and soften every penalty, so a swing that is
 * close to right still produces the shot you meant. Expert is the game as originally tuned.
 * The ball on the pad is biggest on Beginner and smallest on Expert, and the strike zone (sweet spot and
 * how far off-centre still makes contact) grows and shrinks with it: you have to swing through the ball.
 */
export const LEVELS = {
  beginner: { ball: 35, tol: 3.2, sweet: 1.75, reach: 1.73, aim: 0.2, luck: 0.15, shank: 2, miss: 0.25, over: 0.2, risk: 0.3 },
  easy: { ball: 28, tol: 2.6, sweet: 1.65, reach: 1.73, aim: 0.28, luck: 0.25, shank: 2, miss: 0.4, over: 0.3, risk: 0.4 },
  medium: { ball: 23, tol: 1.6, sweet: 1.37, reach: 1.23, aim: 0.62, luck: 0.55, shank: 0.8, miss: 0.7, over: 0.65, risk: 0.75 },
  hard: { ball: 20.5, tol: 1.3, sweet: 1.2, reach: 1.12, aim: 0.8, luck: 0.77, shank: 0.7, miss: 0.85, over: 0.82, risk: 0.88 },
  expert: { ball: 18, tol: 1, sweet: 1, reach: 1, aim: 1, luck: 1, shank: 0.6, miss: 1, over: 1, risk: 1 },
};
const BASE = { ...TUNING };
/**
 * zone: in the zone, where the ball looks huge, the club finds the line by itself and little goes wrong.
 * K: what your golfer's skills do to it (padFor in skills.js), if they're on.
 */
export function setDifficulty(level, zone = false, K = null) {
  const L = LEVELS[level] ? LEVELS[level] : LEVELS.medium;
  const ball = clamp(L.ball * (zone ? 1.5 : 1) * (K?.ball ?? 1), 9, zone ? 44 : 40);
  const tol = L.tol * (K?.tol ?? 1);
  const size = ball / BASE.ballR; // strike zones scale with the ball you can see
  Object.assign(TUNING, BASE, {
    level: LEVELS[level] ? level : 'medium',
    zone,
    pull: zone ? 0.5 : 0,
    ballR: ball,
    tempoTolerance: BASE.tempoTolerance * tol,
    paceTolerance: BASE.paceTolerance * tol,
    straightTolerance: BASE.straightTolerance * tol,
    spanScale: tol,
    sweetSpot: BASE.sweetSpot * L.sweet * size,
    strikeRadius: BASE.strikeRadius * L.reach * size,
    aim: L.aim,
    luck: L.luck * (zone ? 0.5 : 1) * (K?.luck ?? 1),
    shankAt: L.shank,
    missPenalty: L.miss,
    overswingPenalty: L.over,
    bendFrom: BASE.bendFrom * tol,
    risk: L.risk * (zone ? 0.5 : 1),
    ...(K && { warnAt: K.warnAt, redAt: K.redAt, fan: K.fan, strain: K.strain }),
  });
}

/** The furthest a backswing counts for. */
export const mostPower = () => TUNING.redAt + 0.08;
/** How much of the sweet spot a swing gives up: from 85% power on, more past 100%, and with a quick downswing. */
export const riskOf = (power, paceLn = 0) => TUNING.risk * (clamp((power - TUNING.warnAt) / 0.15, 0, 1) * 0.2 + clamp((power - TUNING.redAt) / 0.12, 0, 1) * 0.3 + clamp((paceLn - 0.08) / 0.5, 0, 1) * 0.2);

/** The gates on the way down: how far below the ball, and [from, to] in degrees off the dotted line. side: 1 a draw's, -1 a fade's. */
export const gateAt = (lmax, L = lmax) => Math.min(0.36 * lmax, 0.7 * L);
// (a fade's starts nearer the dots: coming down outside the line goes against the grain)
export const gateOf = (side) => [TUNING.fan[0] * (side > 0 ? 0.55 : 0.4), TUNING.fan[1] + 4];
/** Degrees off the dotted line at a point on the way down: + inside it (a draw), − outside it (a fade). */
const offLine = (g, x, y) => deg(Math.atan2(g.arcX(y) - x, y - g.ballY));

const score = (err, tol, span) => clamp(1 - Math.max(0, err - tol) / span, 0, 1);

/**
 * Turn the recorded stroke into swing numbers.
 * samples: [{x, y, t}] in pad pixels / seconds, from address to just before impact.
 * out: which way it went on past the ball, degrees right of straight up (for the draw and fade zones).
 */
export function analyzeSwing(samples, impact, geo, putter, out = null) {
  const { ballX, ballY, lmax } = geo;
  let maxY = -Infinity;
  for (const s of samples) maxY = Math.max(maxY, s.y);
  const L = Math.max(1, maxY - ballY);
  const rawPower = L / lmax;
  const overswing = putter ? 0 : Math.max(0, rawPower - TUNING.redAt);
  const power = Math.min(rawPower, putter ? 1 : mostPower());

  const iStart = Math.max(0, samples.findIndex((s) => s.y - ballY > 5));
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
  for (let i = iTopLeave; i < samples.length; i++) {
    const s = samples[i];
    const k = clamp((A.y - s.y) / spanY, 0, 1);
    const dev = Math.abs(s.x - arcX(s.y) - (resA + (resB - resA) * k));
    maxDev = Math.max(maxDev, dev);
    // (by how far it's come, not how long it took: the slow start of it would count for too much)
    const held = Math.abs(s.x - arcX(s.y) - (resB + (resA - resB) * (Math.tanh(2 * (1 - k)) / Math.tanh(2))));
    maxHeld = Math.max(maxHeld, held);
    if (i > iTopLeave) {
      const far = Math.max(0, samples[i - 1].y - s.y);
      sumDev += dev * far;
      sumHeld += held * far;
    }
  }
  maxDev = Math.min(maxDev, maxHeld);
  sumDev = Math.min(sumDev, sumHeld);
  // How closely it kept to the dotted line, 0 … 1 (a draw or a fade leans steadily away from it: that's not held against it).
  const lineScore = clamp(1 - (sumDev / spanY / T.ballR - 0.07) / 0.25, 0, 1);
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
  let came = 0; // (which gate it came down through, 1 a draw's, -1 a fade's, and how far off the line it was there)
  let cameAt = 0;
  let route = 0;
  if (T.fan && out != null && !putter) {
    // With skills on it's the zone you swing out through, past the ball, that shapes it: straight on between them, a clean draw or
    // fade through one (gentle at the near edge, more at the far one), and too far round it's a hook or a slice, and struck worse.
    const [z0, z1] = T.fan;
    const a = Math.abs(out);
    const past = Math.max(0, a - z1);
    const yG = ballY + gateAt(lmax, L);
    let i = iTopLeave;
    while (i < samples.length - 1 && samples[i].y > yG) i++;
    const b = samples[i];
    const p = samples[Math.max(iTopLeave, i - 1)];
    const f = p.y > b.y ? clamp((p.y - yG) / (p.y - b.y), 0, 1) : 1;
    cameAt = offLine(geo, p.x + (b.x - p.x) * f, yG);
    const [g0, g1] = gateOf(Math.sign(cameAt) || 1);
    if (Math.abs(cameAt) >= g0) came = Math.sign(cameAt);
    // (how much of the route it kept to: flicked out to one side at the last moment, it hardly bends)
    const m = cameAt * Math.sign(out);
    route = clamp((m - g0 * 0.3) / (g0 * 0.7), 0, 1);
    const wide = Math.max(0, m - g1);
    path = Math.sign(out) * (a <= z0 ? 0.9 * (a / z0) ** 2 : a <= z1 ? (2.4 + (2.3 * (a - z0)) / (z1 - z0)) * (0.35 + 0.65 * route) + wide * 0.15 : Math.min(T.maxPath, 5.6 + past * 0.42));
    fingerAngle = out;
    meant = a > z0 && a <= z1 ? route : 0;
    wild = clamp(past / 16 + wide / 40, 0, 1);
  }

  // Face: rushing the downswing shuts the face, decelerating leaves it open.
  const paceErr = Math.sign(paceLn) * Math.max(0, Math.abs(paceLn) - (putter ? 0.08 * T.spanScale : T.bendFrom));
  let face = clamp(-paceErr * (putter ? T.faceFromPace : T.bendRate) * T.aim, -12, 12);
  const faceSpeed = face; // (the part of it the speed did: see coach.js)
  const risk = putter ? 0 : riskOf(rawPower, paceLn);
  const sigma = (0.5 + (1 - tempoScore) * 3 + (1 - straightScore) * 4 + overswing * 30 * T.overswingPenalty) * T.luck * (1 + risk) * (putter ? 1 : 1.15 - 0.4 * lineScore);
  face += gauss() * sigma;
  if (putter) {
    face *= 0.3;
    path *= 0.3;
  }
  // Strike point: passing left of the ball's centre hits it out of the toe, right = heel.
  const strikePx = impact.x - ballX; // − toe, + heel
  // (staying on the line makes the sweet spot bigger, swinging hard makes it smaller)
  // Coming across the ball for a draw or a fade it's harder to find the middle, so there's more of it to find.
  const sweet = putter ? T.sweetSpot : T.sweetSpot * (1 - risk) * (1 + 0.25 * lineScore) * (1 + 0.35 * meant);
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

  let startDeg = 0.8 * face + 0.2 * path + twist;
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

  // Past 100%: got away with if everything else is just so; if not, it's fat or thin.
  const fault = clamp(Math.max(Math.abs(paceLn) / 0.4, 1 - lineScore, Math.abs(strikePx) / (sweet * 1.5)), 0, 1);
  const overCost = overswing * 4.5 * T.overswingPenalty * (0.3 + 0.7 * fault);
  let contact = clamp(tempoScore * 0.38 + straightScore * 0.32 + paceScore * 0.3 - overCost - 0.3 * wild, 0, 1);
  contact *= 1 - 0.38 * T.missPenalty * strikeOff * strikeOff;
  const quick = paceLn > 0.12 || (tempoLn < -0.5 && paceLn > -0.2); // (rushed catches it thin; slow, or reaching too far back, catches it fat)
  let contactLabel;
  if (contact >= 0.9) contactLabel = 'Pure';
  else if (contact >= 0.72) contactLabel = 'Solid';
  else if (contact >= 0.45) contactLabel = quick ? 'Thin' : 'Heavy';
  else contactLabel = quick ? 'Topped' : 'Chunked';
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
    faceSpeed,
    faceLuck: face - faceSpeed * (putter ? 0.3 : 1),
    gear,
    risk,
    sweet,
    reach,
    idealD,
    losses: { tempo: 0.38 * (1 - tempoScore), wobble: 0.32 * (1 - straightScore), pace: 0.3 * (1 - paceScore), over: overCost },
    fingerAngle,
    zone: T.fan && !putter && out != null ? (Math.abs(out) <= T.fan[0] ? 'line' : Math.abs(out) <= T.fan[1] ? (route >= 0.5 ? 'in' : 'late') : 'past') : null,
    came,
    cameAt,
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
  const lean = TUNING.fan && !putter ? (TUNING.fan[0] + TUNING.fan[1]) / 2 : 17;
  const off = (y) => (shape * Math.tan((lean * Math.PI) / 180) * L * 0.5 * Math.tanh((y - geo.ballY) / (L * 0.5)));
  const samples = [];
  for (let i = 0; i <= 40; i++) {
    const y = geo.ballY + L * ease(i / 40);
    samples.push({ x: geo.arcX(y) + off(y), y, t: (tB * i) / 40 });
  }
  for (let i = 1; i <= 30; i++) {
    const y = geo.ballY + L * (1 - (i / 24) ** 1.6);
    if (y < 8) break;
    samples.push({ x: geo.arcX(y) + off(y), y, t: tB + (tD * i) / 24 });
  }
  return { samples, tB, tD };
}

/** A line through the points a stroke was made of, rounded off between them. */
function through(ctx, pts, from = 0) {
  ctx.beginPath();
  ctx.moveTo(pts[from].x, pts[from].y);
  for (let i = from + 1; i < pts.length - 1; i++) ctx.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2);
  const e = pts[pts.length - 1];
  ctx.lineTo(e.x, e.y);
}

export const ROUTE = { 1: '92,190,255', '-1': '214,150,255' }; // a draw's colour, and a fade's
/** How the routes are drawn (the player's choice, see skillspanel.js). */
export const LOOKS = { ribbon: 'Ribbon', gates: 'Gates', simple: 'Simple' };
export const LOOK = { now: 'ribbon' };
/**
 * The routes for a draw and a fade. Both leave the dots at the top of the swing, swing out through a gate on the way down, come
 * together again at the ball and go on out through the zone across from the gate.
 * came: the side it came down through (null: not there yet); out: the side it went out through, if it kept to the route.
 */
export function drawRoutes(ctx, g, { came = null, out = 0, r1, L = g.lmax, only = 0 }) {
  const [z0, z1] = TUNING.fan;
  const r0 = g.br + 5;
  r1 = Math.max(r0 + 14, r1);
  L = Math.max(L, g.lmax * 0.15);
  const dG = gateAt(g.lmax, L);
  const tan = (a) => Math.tan((a * Math.PI) / 180);
  const kind = LOOK.now;
  // how far out from the dots a line is, d below the ball: none at the top, a degrees' worth at the gate, then in through the
  // ball at the angle it leaves by (z), all one smooth curve
  const wide = (a, z, d) => {
    const oG = tan(a) * dG;
    const h = (t, p0, m0, p1, m1) => (2 * t ** 3 - 3 * t * t + 1) * p0 + (t ** 3 - 2 * t * t + t) * m0 + (3 * t * t - 2 * t ** 3) * p1 + (t ** 3 - t * t) * m1;
    const mG = oG * 0.08;
    if (d <= dG) return h(d / dG, 0, tan(z) * dG, oG, mG);
    return h((d - dG) / Math.max(1, L - dG), oG, (mG * (L - dG)) / dG, 0, 0);
  };
  const edge = (sd, a, z, from, to) => {
    const pts = [];
    for (let i = 0; i <= 22; i++) {
      const d = from + ((to - from) * i) / 22;
      pts.push([g.arcX(g.ballY + d) - sd * wide(a, z, d), g.ballY + d]);
    }
    return pts;
  };
  const trace = (pts, go = true) => pts.forEach(([x, y], i) => ctx[i || !go ? 'lineTo' : 'moveTo'](x, y));
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.lineJoin = ctx.lineCap = 'round';
  for (const sd of [-1, 1]) {
    if (only && only !== sd) continue;
    const [g0, g1] = gateOf(sd);
    const far = Math.min(g1, 25);
    const col = ROUTE[sd];
    const on = came === sd;
    // (once you've come down through one, the other's out of it)
    const dim = came != null && !on ? 0.14 : 1;
    const hue = on ? '95,224,138' : col;
    const mid = (g0 + far) / 2;
    const zm = (z0 + z1) / 2;
    const arc = (r) => ctx.arc(g.ballX, g.ballY, r, ((sd * z0 - 90) * Math.PI) / 180, ((sd * z1 - 90) * Math.PI) / 180, sd < 0);
    const zoneShape = () => {
      ctx.beginPath();
      arc(r1);
      ctx.arc(g.ballX, g.ballY, r0, ((sd * z1 - 90) * Math.PI) / 180, ((sd * z0 - 90) * Math.PI) / 180, sd > 0);
      ctx.closePath();
    };
    const bar = (width, alpha, c = hue) => {
      // the gate: a line across the way down, following the swing round
      const inn = g.arcX(g.ballY + dG) - sd * wide(g0, zm, dG);
      const outer = g.arcX(g.ballY + dG) - sd * wide(far, zm, dG);
      ctx.strokeStyle = `rgba(${c},${alpha * dim})`;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(inn, g.ballY + dG);
      ctx.lineTo(outer, g.ballY + dG);
      ctx.stroke();
    };
    if (kind === 'ribbon') {
      // one band from the top of the swing to the ball and out: narrow, wide at the gate, narrow, wide at the zone
      const shade = ctx.createLinearGradient(0, g.ballY, 0, g.ballY + L);
      const k = dG / L;
      shade.addColorStop(0, `rgba(${hue},${0.12 * dim})`);
      shade.addColorStop(k * 0.8, `rgba(${hue},${(on ? 0.5 : 0.34) * dim})`);
      shade.addColorStop(Math.min(1, k * 1.3), `rgba(${hue},${(on ? 0.4 : 0.26) * dim})`);
      shade.addColorStop(1, `rgba(${hue},${(on ? 0.34 : 0.2) * dim})`);
      ctx.fillStyle = shade;
      ctx.beginPath();
      trace(edge(sd, g0, z0, 0, L));
      trace(edge(sd, far, z1, L, 0), false);
      ctx.fill();
      ctx.strokeStyle = `rgba(${hue},${(on ? 0.85 : 0.6) * dim})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      trace(edge(sd, far, z1, L, 0));
      ctx.stroke();
      bar(3, on ? 1 : 0.9);
      const hit = out === sd;
      const lit = ctx.createRadialGradient(g.ballX, g.ballY, r0, g.ballX, g.ballY, r1);
      const c = hit ? '95,224,138' : col;
      const wants = on && !hit ? 1.5 : 1;
      lit.addColorStop(0, `rgba(${c},${0.1 * dim})`);
      lit.addColorStop(1, `rgba(${c},${(hit ? 0.75 : 0.42 * wants) * dim})`);
      ctx.fillStyle = lit;
      zoneShape();
      ctx.fill();
      ctx.strokeStyle = `rgba(${c},${0.95 * dim})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      arc(r1);
      ctx.stroke();
      continue;
    }
    // the way through it all: dots that leave the middle line at the top and come back to it at the ball
    if (kind === 'gates') {
      ctx.strokeStyle = `rgba(${hue},${0.85 * dim})`;
      ctx.lineWidth = 3.4;
      ctx.setLineDash([0.1, 8]);
      ctx.beginPath();
      trace(edge(sd, mid, zm, L, r0));
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(g.ballX + sd * Math.sin((zm * Math.PI) / 180) * r0, g.ballY - Math.cos((zm * Math.PI) / 180) * r0);
      ctx.lineTo(g.ballX + sd * Math.sin((zm * Math.PI) / 180) * r1, g.ballY - Math.cos((zm * Math.PI) / 180) * r1);
      ctx.stroke();
      ctx.setLineDash([]);
      bar(11, on ? 0.6 : 0.32);
      bar(1.6, 1);
      ctx.fillStyle = `rgba(${out === sd ? '95,224,138' : col},${(out === sd ? 0.7 : 0.32) * dim})`;
      ctx.strokeStyle = `rgba(${out === sd ? '95,224,138' : col},${0.95 * dim})`;
      ctx.lineWidth = 1.6;
      zoneShape();
      ctx.fill();
      ctx.beginPath();
      arc(r1);
      ctx.stroke();
      continue;
    }
    // simple: two marks to swing across, and no more
    bar(4, on ? 1 : 0.8);
    ctx.strokeStyle = `rgba(${out === sd ? '95,224,138' : col},${0.85 * dim})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    arc(r1 - 4);
    ctx.stroke();
  }
  ctx.restore();
}

export class SwingPad {
  constructor(el, handlers) {
    this.el = el;
    this.canvas = el.querySelector('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.handlers = handlers;
    this.enabled = false;
    this.phase = 'idle';
    this.samples = [];
    this.follow = [];
    this.trace = null; // last swing's stroke, kept on screen until the next one
    this.estimate = () => '';
    this.telling = () => false; // (true: say how each shot was struck, by the ball)
    this.ticks = () => [];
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
    this.canvas.width = Math.round(r.width * this.dpr);
    this.canvas.height = Math.round(r.height * this.dpr);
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
    return { ballX, ballY, lmax, arcX, br: TUNING.ballR };
  }

  local(e) {
    return { x: HAND.left ? this.rect.right - e.clientX : e.clientX - this.rect.left, y: e.clientY - this.rect.top, t: e.timeStamp / 1000 };
  }

  setEnabled(on) {
    this.enabled = on;
    this.el.classList.toggle('disabled', !on);
    if (!on && this.phase !== 'through' && this.phase !== 'idle') this.phase = 'idle';
  }

  down(e) {
    if (!this.enabled || this.phase !== 'idle') return;
    e.preventDefault();
    this.rect = this.el.getBoundingClientRect();
    const p = this.local(e);
    const g = this.geo;
    if (Math.hypot(p.x - g.ballX, p.y - g.ballY) > TUNING.addressRadius) {
      this.flash = performance.now();
      this.handlers.onMessage?.('Start your swing on the ball');
      return;
    }
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic or already-released pointer */
    }
    this.pointerId = e.pointerId;
    this.phase = 'address';
    this.samples = [p];
    this.follow = [];
    this.came = null;
    this.maxY = p.y;
    this.trace = null;
    this.hint = false;
    this.handlers.onAddress?.();
  }

  move(e) {
    if (e.pointerId !== this.pointerId) return;
    if (this.phase === 'idle' || this.phase === 'done') return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of evs.length ? evs : [e]) this.add(this.local(ev));
  }

  add(p) {
    const g = this.geo;
    if (TUNING.pull && !(TUNING.fan && p.y < g.ballY)) {
      // in the zone: drawn in toward the line, the more so the nearer it is (out to one side for a draw or a fade, it's left alone)
      const d = p.x - g.arcX(p.y);
      p.x -= d * TUNING.pull * Math.exp(-((d / ((TUNING.fan ? 0.45 : 1.1) * g.br)) ** 2)); // (not out of a gate)
    }
    if (this.phase === 'through') {
      this.follow.push(p);
      if (this.waiting && g.ballY - p.y >= this.outAt(g)) this.waiting();
      return;
    }
    const prev = this.samples[this.samples.length - 1];
    if (TUNING.fan && !this.isPutter && this.phase === 'down' && this.came == null) {
      const y = g.ballY + gateAt(g.lmax, this.maxY - g.ballY);
      if (p.y <= y) {
        const a = offLine(g, prev.x + ((p.x - prev.x) * (prev.y - y)) / Math.max(0.5, prev.y - p.y), y);
        const sd = Math.sign(a) || 1;
        const [g0, g1] = gateOf(sd);
        this.came = Math.abs(a) >= g0 && Math.abs(a) <= g1 ? sd : 0;
      }
    }
    if (p.t <= prev.t) p.t = prev.t + 0.001;
    this.samples.push(p);
    if (this.phase === 'address') {
      if (p.y - g.ballY > 5) this.phase = 'back';
      else if (g.ballY - p.y > 16) return this.cancel('Pull down first — that’s your backswing');
    }
    if (this.phase === 'back') {
      if (p.y > this.maxY) this.maxY = p.y;
      else if (p.y < this.maxY - TUNING.reverseThreshold) this.phase = 'down';
    } else if (this.phase === 'down') {
      if (p.y > this.maxY) {
        this.maxY = p.y;
        this.phase = 'back';
        this.came = null;
      } else if (p.y <= g.ballY) {
        // Impact! Interpolate the exact crossing moment.
        const f = (prev.y - g.ballY) / Math.max(0.001, prev.y - p.y);
        const impact = { x: prev.x + (p.x - prev.x) * f, y: g.ballY, t: prev.t + (p.t - prev.t) * f };
        this.samples.pop();
        if (this.maxY - g.ballY < 6) return this.cancel('');
        let result = analyzeSwing(this.samples, impact, g, this.isPutter);
        // (with zones to swing out through, a wider pass at the ball counts as one meant for them)
        if (Math.abs(impact.x - g.ballX) > (TUNING.fan && !this.isPutter ? TUNING.strikeRadius * 1.3 : result.reach)) {
          // Whiff: the club went past the ball without touching it.
          this.samples.push(impact);
          this.phase = 'through';
          this.follow = [impact, p];
          this.trace = { samples: this.samples, follow: this.follow, result: null, impact, whiff: true, at: performance.now() };
          this.impactAt = performance.now();
          this.lastTopB = (this.maxY - g.ballY) / g.lmax;
          this.lastResult = { tD: Math.max(0.05, impact.t - this.samples[0].t) * 0.25 };
          this.handlers.onWhiff?.({ whiff: true, putter: !!this.isPutter, strikePx: impact.x - g.ballX, rawPower: this.lastTopB, stroke: { samples: this.samples, geo: { ...g, w: this.w, h: this.h } } });
          return;
        }
        this.samples.push(impact);
        this.phase = 'through';
        this.follow = [impact, p];
        this.trace = { samples: this.samples, follow: this.follow, result, impact, at: performance.now() };
        this.impactAt = performance.now();
        this.lastTopB = (this.maxY - g.ballY) / g.lmax;
        const hit = () => {
          const stroke = { samples: this.trace.samples, geo: { ...g, w: this.w, h: this.h } }; // (for Show Me)
          result.stroke = stroke;
          this.trace.result = this.lastResult = result;
          this.handlers.onSwing?.(result);
        };
        if (!TUNING.fan || this.isPutter) return hit();
        // which zone it goes out through: a couple of hundredths of a second more, or wherever it was headed if you let go first
        this.lastResult = result;
        const { samples, follow } = this;
        const first = result.fingerAngle;
        const late = setTimeout(() => this.waiting?.(), 90);
        this.waiting = () => {
          clearTimeout(late);
          this.waiting = null;
          result = analyzeSwing(samples, impact, g, false, this.outOf(g, follow, first));
          hit();
        };
        if (g.ballY - p.y >= this.outAt(g)) this.waiting();
      }
    }
  }

  /** How far above the middle of the ball the zones are judged. */
  outAt(g) {
    return Math.min(g.ballY - 14, g.br + 24);
  }
  /** Which way it left the ball: degrees right of straight up, where it reached that height (or would have). */
  outOf(g, follow, came) {
    const y = g.ballY - this.outAt(g);
    let i = 1;
    while (i < follow.length - 1 && follow[i].y > y) i++;
    const b = follow[i];
    // (let go right at the ball: on the way it came)
    if (follow[0].y - b.y < 6) return clamp(came, -70, 70);
    const a = follow[i - 1];
    const x = a.x + ((b.x - a.x) * (a.y - y)) / Math.max(0.5, a.y - b.y);
    return clamp(deg(Math.atan2(x - g.ballX, g.ballY - y)), -70, 70);
  }

  up(e, cancelled) {
    if (e.pointerId !== this.pointerId) return;
    this.waiting?.();
    if (this.phase === 'back' || this.phase === 'down') {
      const big = this.maxY - this.geo.ballY > 15;
      this.cancel(big && !cancelled ? 'Swing up through the ball to hit it' : '');
    } else if (this.phase === 'address') {
      this.phase = 'idle';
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

  strikeRGB() {
    return strikeColor(this.trace?.whiff ? 1.2 : this.strikeOff()).join(',');
  }

  /** Impact burst: a ring in the strike colour; a flush, pure strike gets sparks and a "PURE!" pop. */
  drawBurst(now, g, col) {
    const { ctx } = this;
    const age = (now - this.trace.at) / 1000;
    if (age > 1.6) return;
    const br = g.br;
    const R = this.trace.result;
    const pure = R?.contactLabel === 'Pure';
    // (a pure one that's bending says so: hit well isn't the same as hit straight)
    const bend = R && !R.shank && !R.putter && /Hook|Draw|Slice|Fade/.exec(R.shape)?.[0];
    const tell = this.telling();
    const says = !tell ? (pure ? 'PURE!' : '') : this.trace.whiff ? 'MISSED' : bend ? `${WORD[R.contactLabel] || R.contactLabel} · ${bend}`.toUpperCase() : pure ? 'PURE!' : (WORD[R.contactLabel] || R.contactLabel).toUpperCase();
    const flush = !this.trace.whiff && this.strikeOff() < 0.05;
    ctx.save();
    const k = clamp(age / 0.55, 0, 1);
    if (k < 1) {
      ctx.strokeStyle = `rgba(${col},${(1 - k) * 0.95})`;
      ctx.lineWidth = 4 * (1 - k) + 1;
      ctx.beginPath();
      ctx.arc(g.ballX, g.ballY, br + 4 + k * (flush ? 46 : 26), 0, Math.PI * 2);
      ctx.stroke();
    }
    if (pure) {
      const k2 = clamp(age / 0.8, 0, 1);
      if (k2 < 1) {
        ctx.strokeStyle = `rgba(255,255,255,${(1 - k2) * 0.8})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(g.ballX, g.ballY, br + 2 + k2 * 70, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = `rgba(${col},${1 - k2})`;
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2 + 0.2;
          const d = br + 6 + easeOut(k2) * 52;
          ctx.beginPath();
          ctx.arc(g.ballX + Math.cos(a) * d, g.ballY + Math.sin(a) * d, 3 * (1 - k2) + 0.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    if (says) {
      const k3 = clamp(age / 1.5, 0, 1);
      const a3 = k3 < 0.15 ? k3 / 0.15 : 1 - Math.max(0, (k3 - 0.6) / 0.4);
      let sz = (says.length > 6 ? 11 : 15) + (says.length > 6 ? 5 : 7) * easeOut(clamp(age / 0.25, 0, 1));
      const face = 'px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.font = `800 ${sz}${face}`;
      const room = this.w - 24;
      if (ctx.measureText(says).width > room) ctx.font = `800 ${(sz *= room / ctx.measureText(says).width)}${face}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const ty = Math.max(16, g.ballY - br - 22 - k3 * 8);
      const tw = ctx.measureText(says).width + 18;
      const tx = clamp(g.ballX + 6, tw / 2 + 3, this.w - tw / 2 - 3);
      ctx.fillStyle = `rgba(8,22,14,${0.85 * a3})`;
      ctx.beginPath();
      ctx.roundRect(tx - tw / 2, ty - sz * 0.72, tw, sz * 1.44, sz * 0.72);
      ctx.fill();
      ctx.shadowColor = `rgba(${col},0.9)`;
      ctx.shadowBlur = 12;
      ctx.fillStyle = `rgba(${col},${a3})`;
      putText(ctx, says, tx, ty + 1);
    }
    ctx.restore();
  }

  drawFan(g) {
    const done = this.phase === 'through' || (this.phase === 'idle' && this.trace);
    const took = done ? this.trace?.result : null;
    const down = this.phase === 'down' || this.phase === 'through';
    drawRoutes(this.ctx, g, {
      came: took ? took.came : down ? this.came : null,
      out: took?.zone === 'in' ? Math.sign(took.fingerAngle) : 0,
      r1: this.outAt(g) + 10,
      L: down ? this.maxY - g.ballY : g.lmax,
    });
  }

  draw(now) {
    const { ctx, dpr, w, h } = this;
    const active = this.phase !== 'idle' && this.phase !== 'through';
    // (with no finger on it there's little going on: a few times a second is plenty, but for the burst at impact)
    const calm = !active && this.phase === 'idle' && !(this.trace && now - this.trace.at < 1700) && !(now - this.flash < 600);
    if (calm && this.wasCalm && now - this.drawnAt < (this.hint ? 30 : 60)) return;
    this.wasCalm = calm;
    const popping = !!this.trace && now - this.trace.at < 1600;
    if (popping !== this.popping) this.el.classList.toggle('struck', (this.popping = popping)); // (the distance makes way for how it was struck)
    this.drawnAt = now;
    const g = this.geo;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // The swing arc: back and inside, square at the ball, inside again after it.
    ctx.lineCap = 'round';
    // (no panel behind it any more, so it's drawn as a clear lane: a soft dark bed, a light fill,
    // solid edges and a dashed centre line)
    const arc = (dx) => {
      ctx.beginPath();
      for (let y = 6; y <= h + 24; y += 4) (y === 6 ? ctx.moveTo : ctx.lineTo).call(ctx, g.arcX(y) + dx, y); // (on past the bottom, so it ends flat along it)
    };
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 2 * g.br + 6;
    arc(0);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(243,236,219,0.2)';
    ctx.lineWidth = 2 * g.br;
    arc(0);
    ctx.stroke();
    if (!this.isPutter) {
      // the lane turns yellow as the sweet spot starts to shrink, and red past a full swing
      const y0 = g.ballY + g.lmax * (TUNING.warnAt - 0.03);
      const y1 = g.ballY + g.lmax * TUNING.redAt;
      const yE = Math.max(y1 + 8, Math.min(h, y1 + g.lmax * 0.14));
      const heat = ctx.createLinearGradient(0, y0, 0, yE);
      const at = (y) => clamp((y - y0) / (yE - y0), 0, 1);
      heat.addColorStop(0, 'rgba(250,205,60,0)');
      heat.addColorStop(at(y1) * 0.98, 'rgba(250,205,60,0.3)');
      heat.addColorStop(Math.min(1, at(y1) + 0.04), 'rgba(255,92,66,0.3)');
      heat.addColorStop(1, 'rgba(255,60,44,0.4)');
      ctx.save();
      ctx.lineCap = 'butt';
      ctx.strokeStyle = heat;
      ctx.lineWidth = 2 * g.br;
      ctx.beginPath();
      for (let y = y0; y <= h + 24; y += 4) (y === y0 ? ctx.moveTo : ctx.lineTo).call(ctx, g.arcX(y), y);
      ctx.stroke();
      ctx.restore();
    }
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 3;
    // (a set-up that's a stretch for him: the lane's edges say so, as it narrows)
    ctx.strokeStyle = TUNING.strain > 0.45 ? 'rgba(255,92,66,0.95)' : TUNING.strain > 0.02 ? 'rgba(250,205,60,0.95)' : TUNING.zone ? 'rgba(255,214,80,0.95)' : 'rgba(243,236,219,0.7)';
    ctx.lineWidth = TUNING.zone ? 2.4 : 1.6;
    arc(-g.br);
    ctx.stroke();
    arc(g.br);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(243,236,219,0.8)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([4, 6]);
    arc(0);
    ctx.stroke();
    ctx.setLineDash([]);

    if (TUNING.fan && !this.isPutter) this.drawFan(g);

    // Shape hints in the top corners
    ctx.font = '700 12.5px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillStyle = 'rgba(243,236,219,0.92)';
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 4;
    ctx.textBaseline = 'top';
    if (this.isPutter) {
      ctx.textAlign = 'center';
      putText(ctx, 'PUTT', w / 2, 10);
    } else {
      // (the same way out from the line, one each side, the arrow under the word)
      const mid = g.arcX(18);
      const out = Math.min(g.br + 9 + 17, w - mid - 19);
      ctx.textAlign = 'center';
      ctx.font = `700 ${w < 170 ? 11.5 : 12.5}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      for (const [say, sd, arrow] of [['FADE', -1, '↖'], ['DRAW', 1, '↗']]) {
        if (TUNING.fan) ctx.fillStyle = sd > 0 ? '#b9e2ff' : '#ecd2ff';
        putText(ctx, say, mid + sd * out, 8);
        if (!TUNING.fan) putText(ctx, HAND.left ? (sd < 0 ? '↗' : '↖') : arrow, mid + sd * out, 22);
      }
    }

    // Power ticks with distances for the selected club
    const ticks = this.ticks();
    ctx.font = '800 16px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.textBaseline = 'middle';
    for (const tk of ticks) {
      const y = g.ballY + g.lmax * tk.p;
      const full = tk.p === 1;
      ctx.strokeStyle = full ? 'rgba(226,180,86,0.95)' : 'rgba(243,236,219,0.6)';
      ctx.lineWidth = full ? 1.5 : 1;
      const half = Math.max(full ? w * 0.27 : w * 0.14, Math.min(g.br + 4, w * 0.24));
      const ax = g.arcX(y);
      ctx.beginPath();
      ctx.moveTo(ax - half, y);
      ctx.lineTo(ax + half, y);
      ctx.stroke();
      ctx.fillStyle = full ? '#f2c14e' : '#fbf6ea';
      ctx.textAlign = 'left';
      putText(ctx, tk.label, Math.min(ax + half + 4, w - ctx.measureText(tk.label).width - 4), y);
    }
    ctx.shadowBlur = 0;

    // Stroke trace (live or last swing)
    const samples = active ? this.samples : this.trace?.samples;
    const follow = active ? null : this.trace?.follow;
    if (samples && samples.length > 1) {
      const fade = active ? 1 : clamp(1 - (now - this.trace.at - 6000) / 3000, 0.35, 1);
      let maxI = 0;
      samples.forEach((s, i) => {
        if (s.y > samples[maxI].y) maxI = i;
      });
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 3;
      ctx.strokeStyle = `rgba(243,236,219,${0.45 * fade})`;
      if (maxI > 0) {
        through(ctx, samples.slice(0, maxI + 1));
        ctx.stroke();
      }
      // Downswing: gold while swinging, then the colour of the strike (green = flush … red = miss).
      const sc = active ? [242, 193, 78] : this.strikeRGB();
      const glow = !active && this.trace && (this.trace.whiff ? 0 : 1 - clamp(this.strikeOff(), 0, 1));
      if (samples.length - 1 > maxI) {
        ctx.save();
        if (glow > 0.6) {
          ctx.shadowColor = `rgba(${sc},${0.9 * fade})`;
          ctx.shadowBlur = 14 * glow;
        }
        ctx.lineWidth = active ? 4 : 5.5;
        ctx.strokeStyle = `rgba(${sc},${0.98 * fade})`;
        through(ctx, samples, maxI);
        ctx.stroke();
        if (follow && follow.length > 1) {
          ctx.lineWidth = 4;
          ctx.strokeStyle = `rgba(${sc},${0.5 * fade})`;
          through(ctx, follow);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // The ball
    const flashOn = now - this.flash < 500;
    const br = g.br;
    if (TUNING.zone) {
      const k = 0.5 + 0.5 * Math.sin(now / 320);
      const glow = ctx.createRadialGradient(g.ballX, g.ballY, br * 0.8, g.ballX, g.ballY, br * 1.7);
      glow.addColorStop(0, `rgba(255,214,80,${0.6 + 0.3 * k})`);
      glow.addColorStop(1, 'rgba(255,200,60,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(g.ballX, g.ballY, br * 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
    drawGolfBall(ctx, g.ballX, g.ballY, br);
    if (active && !this.isPutter && this.phase !== 'address') {
      // the sweet spot, as big as this swing leaves it: it shrinks as you pull back past 85%
      const p = (this.maxY - g.ballY) / g.lmax;
      const sweet = TUNING.sweetSpot * (1 - riskOf(p)) * 1.1;
      ctx.fillStyle = p > TUNING.redAt ? 'rgba(255,92,66,0.42)' : p > TUNING.warnAt + 0.01 ? 'rgba(245,190,40,0.45)' : 'rgba(40,200,100,0.38)';
      ctx.strokeStyle = p > TUNING.redAt ? 'rgba(214,50,30,0.95)' : p > TUNING.warnAt + 0.01 ? 'rgba(190,130,0,0.95)' : 'rgba(10,130,60,0.95)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(g.ballX, g.ballY, sweet, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    if (this.enabled && this.phase === 'idle') {
      const pulse = (now / 1100) % 1;
      ctx.strokeStyle = flashOn ? 'rgba(255,120,100,0.9)' : `rgba(242,193,78,${0.8 * (1 - pulse)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(g.ballX, g.ballY, br + 4 + pulse * 14, 0, Math.PI * 2);
      ctx.stroke();
    }

    // The last swing's line on across the ball, at the angle it really took, and a burst of the strike colour.
    if (!active && this.trace?.impact) {
      const fade = clamp(1 - (now - this.trace.at - 6000) / 3000, 0.35, 1);
      const { samples: s, follow: f, impact } = this.trace;
      const col = this.strikeRGB();
      const line = [...s.slice(-8), ...f.slice(1, 9)];
      ctx.save();
      ctx.beginPath();
      ctx.arc(g.ballX, g.ballY, br, 0, Math.PI * 2);
      ctx.clip();
      ctx.lineCap = ctx.lineJoin = 'round';
      through(ctx, line);
      ctx.strokeStyle = `rgba(14,34,22,${0.55 * fade})`;
      ctx.lineWidth = 7.5;
      ctx.stroke();
      ctx.strokeStyle = `rgba(${col},${fade})`;
      ctx.lineWidth = 4.5;
      ctx.stroke();
      ctx.restore();
      // (and just where on the ball that was)
      ctx.fillStyle = `rgba(255,255,255,${fade})`;
      ctx.strokeStyle = `rgba(14,34,22,${0.8 * fade})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(impact.x, g.ballY, Math.max(3, br * 0.13), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      this.drawBurst(now, g, col);
    }

    // Live power read-out while swinging
    if (active && this.phase !== 'address') {
      const p = (this.maxY - g.ballY) / g.lmax;
      const last = this.samples[this.samples.length - 1];
      const label = this.estimate(p);
      ctx.font = '700 13px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const over = !this.isPutter && p > TUNING.redAt;
      const ly = clamp(last.y + 30, 20, h - 14);
      const tw = ctx.measureText(label).width + 14;
      ctx.fillStyle = over ? 'rgba(200,60,45,0.9)' : 'rgba(10,25,16,0.85)';
      ctx.beginPath();
      ctx.roundRect(clamp(last.x, tw / 2 + 2, w - tw / 2 - 2) - tw / 2, ly - 11, tw, 22, 11);
      ctx.fill();
      ctx.fillStyle = over ? '#fff' : '#f2c14e';
      putText(ctx, label, clamp(last.x, tw / 2 + 2, w - tw / 2 - 2), ly + 0.5);
    }

    // Ghost finger demo until the first swing
    if (this.hint && this.enabled && this.phase === 'idle') {
      const cyc = ((now - this.hintStart) / 2600) % 1;
      let y = g.ballY;
      let x = g.ballX;
      let a = 0;
      if (cyc < 0.12) a = cyc / 0.12;
      else if (cyc < 0.55) {
        a = 1;
        y = g.ballY + g.lmax * 0.8 * ease((cyc - 0.12) / 0.43);
        x = g.arcX(y);
      } else if (cyc < 0.62) {
        a = 1;
        y = g.ballY + g.lmax * 0.8;
        x = g.arcX(y);
      } else if (cyc < 0.78) {
        a = 1;
        const k = (cyc - 0.62) / 0.16;
        y = g.ballY + g.lmax * 0.8 - (g.lmax * 0.8 + 50) * k * k;
        x = g.arcX(y);
      } else {
        a = Math.max(0, 1 - (cyc - 0.78) / 0.1);
        y = g.ballY - 50;
        x = g.arcX(y);
      }
      ctx.fillStyle = `rgba(255,255,255,${0.28 * a})`;
      ctx.strokeStyle = `rgba(255,255,255,${0.6 * a})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
}

const WORD = { Heavy: 'Fat', Chunked: 'Chunk' };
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
