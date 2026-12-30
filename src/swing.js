// The swing pad: touch the ball, pull down (backswing), swing up through it.
// Everything about the shot comes from how that finger/mouse stroke was made.
import { clamp, gauss, deg } from './util.js';
import { drawGolfBall } from './ballart.js';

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
  faceFromPace: 14, // degrees of face rotation per unit of pace error
  // Where the downswing crosses the ball = where on the club face you hit it.
  sweetSpot: 7.5, // px either side of the ball's centre that still counts as a centre strike
  strikeRadius: 26, // px: pass further from the centre than this and you miss the ball completely
  gearEffect: 3.5, // degrees of curve from a toe/heel strike (toe draws, heel fades)
  // Set by setDifficulty() — Hard is the values above with these all at 1.
  level: 'hard',
  spanScale: 1, // how gently scores fall away once outside tolerance
  aim: 1, // how much swing faults turn into a crooked path / face
  luck: 1, // random face scatter
  shankAt: 0.6, // strike offset (0 middle … 1 edge) that shanks
  missPenalty: 1, // distance lost from poor contact, off-centre strikes and a slow downswing
  overswingPenalty: 1,
};

/**
 * Difficulty: Easy and Medium widen every tolerance and soften every penalty, so a swing that is
 * close to right still produces the shot you meant. Hard is the game as originally tuned.
 * The ball on the pad is bigger on Easy and smaller on Hard, and the strike zone (sweet spot and
 * how far off-centre still makes contact) grows and shrinks with it: you have to swing through the ball.
 */
export const LEVELS = {
  easy: { ball: 28, tol: 2.6, sweet: 1.65, reach: 1.73, aim: 0.28, luck: 0.25, shank: 2, miss: 0.4, over: 0.3 },
  medium: { ball: 23, tol: 1.6, sweet: 1.37, reach: 1.23, aim: 0.62, luck: 0.55, shank: 0.8, miss: 0.7, over: 0.65 },
  hard: { ball: 18, tol: 1, sweet: 1, reach: 1, aim: 1, luck: 1, shank: 0.6, miss: 1, over: 1 },
};
const BASE = { ...TUNING };
export function setDifficulty(level) {
  const L = LEVELS[level] ? LEVELS[level] : LEVELS.medium;
  const size = L.ball / BASE.ballR; // strike zones scale with the ball you can see
  Object.assign(TUNING, BASE, {
    level: LEVELS[level] ? level : 'medium',
    ballR: L.ball,
    tempoTolerance: BASE.tempoTolerance * L.tol,
    paceTolerance: BASE.paceTolerance * L.tol,
    straightTolerance: BASE.straightTolerance * L.tol,
    spanScale: L.tol,
    sweetSpot: BASE.sweetSpot * L.sweet * size,
    strikeRadius: BASE.strikeRadius * L.reach * size,
    aim: L.aim,
    luck: L.luck,
    shankAt: L.shank,
    missPenalty: L.miss,
    overswingPenalty: L.over,
  });
}

const score = (err, tol, span) => clamp(1 - Math.max(0, err - tol) / span, 0, 1);

/**
 * Turn the recorded stroke into swing numbers.
 * samples: [{x, y, t}] in pad pixels / seconds, from address to just before impact.
 */
export function analyzeSwing(samples, impact, geo, putter) {
  const { ballX, ballY, lmax } = geo;
  let maxY = -Infinity;
  for (const s of samples) maxY = Math.max(maxY, s.y);
  const L = Math.max(1, maxY - ballY);
  const rawPower = L / lmax;
  const overswing = putter ? 0 : Math.max(0, rawPower - 1);
  const power = Math.min(rawPower, putter ? 1 : 1.08);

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
  for (let i = iTopLeave; i < samples.length; i++) {
    const s = samples[i];
    const k = clamp((A.y - s.y) / spanY, 0, 1);
    maxDev = Math.max(maxDev, Math.abs(s.x - arcX(s.y) - (resA + (resB - resA) * k)));
  }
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
  const fingerAngle = deg(Math.atan2(B.x - P.x - arcDx, P.y - B.y));
  let path = clamp(fingerAngle * T.pathScale * T.aim, -T.maxPath, T.maxPath);

  // Face: rushing the downswing shuts the face, decelerating leaves it open.
  const paceErr = Math.sign(paceLn) * Math.max(0, Math.abs(paceLn) - 0.08 * T.spanScale);
  let face = clamp(-paceErr * T.faceFromPace * T.aim, -12, 12);
  const sigma = (0.5 + (1 - tempoScore) * 3 + (1 - straightScore) * 4 + overswing * 30 * T.overswingPenalty) * T.luck;
  face += gauss() * sigma;
  if (putter) {
    face *= 0.3;
    path *= 0.3;
  }
  // Strike point: passing left of the ball's centre hits it out of the toe, right = heel.
  const strikePx = impact.x - ballX; // − toe, + heel
  const strikeOff = Math.max(0, Math.abs(strikePx) - TUNING.sweetSpot) / (TUNING.strikeRadius - TUNING.sweetSpot); // 0 centre … 1 edge
  const strikeSide = strikeOff < 0.05 ? 'Center' : strikePx < 0 ? 'Toe' : 'Heel';
  const strikeSign = strikePx < 0 ? -1 : 1;
  // Off-centre hits twist the face (toe opens it, heel shuts it) and put gear-effect curve on (toe draws, heel fades).
  const twist = -strikeSign * strikeOff * (putter ? 3 : 2.5) * T.aim;
  const gear = putter ? 0 : strikeSign * strikeOff * T.gearEffect * T.aim;
  // Ball speed kept: the further from the middle, the more the strike costs (edge ≈ half speed).
  let strikeMult = 1 - 0.55 * T.missPenalty * Math.pow(strikeOff, 1.3);
  // Either edge of the face is a shank: off the hosel (heel) or the very tip of the toe it shoots off right, low and weak.
  const shank = !putter && strikeOff > T.shankAt;

  let startDeg = 0.8 * face + 0.2 * path + twist;
  let curveDeg = putter ? 0 : face - path + gear;
  if (shank) {
    const k = (strikeOff - T.shankAt) / (1 - T.shankAt);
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

  let contact = clamp(tempoScore * 0.38 + straightScore * 0.32 + paceScore * 0.3 - overswing * 3 * T.overswingPenalty, 0, 1);
  contact *= 1 - 0.38 * T.missPenalty * strikeOff * strikeOff;
  const quick = paceLn > 0.12 || tempoLn < -0.5;
  let contactLabel;
  if (contact >= 0.9) contactLabel = 'Pure';
  else if (contact >= 0.72) contactLabel = 'Solid';
  else if (contact >= 0.45) contactLabel = quick ? 'Thin' : 'Heavy';
  else contactLabel = quick ? 'Topped' : 'Chunked';
  if (contactLabel === 'Pure' && strikeOff >= 0.15) contactLabel = 'Solid'; // pure needs the middle of the face
  if (strikeOff > Math.min(0.55, T.shankAt - 0.05) && contact >= 0.45) contactLabel = strikeSide; // 'Toe' / 'Heel'
  if (shank) contactLabel = 'Shank';
  if (putter && contact < 0.72) contactLabel = strikeOff > 0.55 ? strikeSide : 'Mis-hit';
  const contactMult = contact >= 0.9 ? 1 : 1 - (0.3 - 0.3 * (contact / 0.9)) * T.missPenalty;
  const paceMult = paceLn < 0 ? clamp(1 + paceLn * 0.35 * T.missPenalty, 0.7, 1) : 1 + Math.min(0.04, paceLn * 0.08);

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
    fingerAngle,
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
  result.tip = tipFor(result);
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

function tipFor(r) {
  if (r.shank)
    return r.strikeSide === 'Toe'
      ? 'Shank off the toe! You came through on the very tip of the club — the face whips open and it squirts off right. Swing back up through the middle of the ball.'
      : 'Shank! You came through the heel of the club (the hosel) — it shoots off to the right. Swing back up through the middle of the ball.';
  if (r.overswing > 0.03) return 'Overswing — the extra length cost you control. Stop at the 100% line.';
  if (r.tempoScore < 0.8 && Math.log(r.tempo / r.idealTempo) < 0)
    return `Backswing was rushed (${r.tempo.toFixed(1)}:1). Take it back slower — aim for about ${r.idealTempo}:1.`;
  if (r.paceScore < 0.85 && r.paceLn > 0)
    return r.putter
      ? 'Jabbed it — a quick stroke pulls putts left. Let it swing.'
      : 'Rushed the downswing — the face shut, so it started left. Smooth it out.';
  if (r.paceScore < 0.85 && r.paceLn < 0)
    return r.putter
      ? 'Decelerated — the face stayed open. Accelerate through the ball.'
      : 'Decelerated through the ball — the face stayed open (push/slice) and lost distance.';
  if (r.strikeOff > 0.5)
    return `Caught it off the ${r.strikeSide.toLowerCase()} — bring the swing back up straight through the middle of the ball.`;
  if (r.tempoScore < 0.8) return `Very slow takeaway (${r.tempo.toFixed(1)}:1) — keep the swing flowing.`;
  if (r.straightScore < 0.85) return 'Wobbly stroke — swing on one smooth line through the ball.';
  if (r.putter) return 'Smooth stroke.';
  if (r.path > 3 && r.curveDeg <= -5) return 'Big in-to-out path — the face was well closed to it, so it hooked. Lean less for a gentle draw.';
  if (r.path < -3 && r.curveDeg >= 5) return 'Big out-to-in path — the face was well open to it, so it sliced. Lean less for a gentle fade.';
  if (r.path > 2 && r.curveDeg < -1.5) return 'In-to-out path with the face closed to it — that’s a draw.';
  if (r.path < -2 && r.curveDeg > 1.5) return 'Out-to-in path with the face open to it — that’s a fade.';
  if (r.contactLabel === 'Pure') return 'Pure. Great tempo and pace.';
  return 'Solid swing.';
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
    const ballX = this.w * TUNING.ballXFrac;
    const ballY = this.h * TUNING.ballYFrac;
    const lmax = this.h * TUNING.backswingFrac;
    const depth = this.isPutter ? 0 : TUNING.arcDepth * this.w;
    const R = depth > 0 ? (lmax * lmax + depth * depth) / (2 * depth) : Infinity;
    const arcX = (y) => {
      if (!isFinite(R)) return ballX;
      const d = Math.min(Math.abs(y - ballY), R);
      return ballX - (R - Math.sqrt(R * R - d * d));
    };
    return { ballX, ballY, lmax, arcX, br: TUNING.ballR };
  }

  local(e) {
    return { x: e.clientX - this.rect.left, y: e.clientY - this.rect.top, t: e.timeStamp / 1000 };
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
    if (this.phase === 'through') {
      this.follow.push(p);
      return;
    }
    const prev = this.samples[this.samples.length - 1];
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
      } else if (p.y <= g.ballY) {
        // Impact! Interpolate the exact crossing moment.
        const f = (prev.y - g.ballY) / Math.max(0.001, prev.y - p.y);
        const impact = { x: prev.x + (p.x - prev.x) * f, y: g.ballY, t: prev.t + (p.t - prev.t) * f };
        this.samples.pop();
        if (this.maxY - g.ballY < 6) return this.cancel('');
        if (Math.abs(impact.x - g.ballX) > TUNING.strikeRadius) {
          // Whiff: the club went past the ball without touching it.
          this.samples.push(impact);
          this.phase = 'through';
          this.follow = [impact, p];
          this.trace = { samples: this.samples, follow: this.follow, result: null, impact, whiff: true, at: performance.now() };
          this.impactAt = performance.now();
          this.lastTopB = (this.maxY - g.ballY) / g.lmax;
          this.lastResult = { tD: Math.max(0.05, impact.t - this.samples[0].t) * 0.25 };
          this.handlers.onWhiff?.();
          return;
        }
        const result = analyzeSwing(this.samples, impact, g, this.isPutter);
        this.samples.push(impact);
        this.phase = 'through';
        this.follow = [impact, p];
        this.trace = { samples: this.samples, follow: this.follow, result, impact, at: performance.now() };
        this.impactAt = performance.now();
        this.lastTopB = (this.maxY - g.ballY) / g.lmax;
        this.lastResult = result;
        this.handlers.onSwing?.(result);
      }
    }
  }

  up(e, cancelled) {
    if (e.pointerId !== this.pointerId) return;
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
    const pure = this.trace.result?.contactLabel === 'Pure';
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
      const k3 = clamp(age / 1.5, 0, 1);
      const a3 = k3 < 0.15 ? k3 / 0.15 : 1 - Math.max(0, (k3 - 0.6) / 0.4);
      const sz = 15 + 7 * easeOut(clamp(age / 0.25, 0, 1));
      ctx.font = `800 ${sz}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const ty = Math.max(16, g.ballY - br - 22 - k3 * 8);
      const tw = ctx.measureText('PURE!').width + 18;
      const tx = clamp(g.ballX + 6, tw / 2 + 3, this.w - tw / 2 - 3);
      ctx.fillStyle = `rgba(8,22,14,${0.85 * a3})`;
      ctx.beginPath();
      ctx.roundRect(tx - tw / 2, ty - sz * 0.72, tw, sz * 1.44, sz * 0.72);
      ctx.fill();
      ctx.shadowColor = `rgba(${col},0.9)`;
      ctx.shadowBlur = 12;
      ctx.fillStyle = `rgba(${col},${a3})`;
      ctx.fillText('PURE!', tx, ty + 1);
    }
    ctx.restore();
  }

  draw(now) {
    const { ctx, dpr, w, h } = this;
    const active = this.phase !== 'idle' && this.phase !== 'through';
    // (with no finger on it there's little going on: a few times a second is plenty, but for the burst at impact)
    const calm = !active && this.phase === 'idle' && !(this.trace && now - this.trace.at < 1700) && !(now - this.flash < 600);
    if (calm && this.wasCalm && now - this.drawnAt < (this.hint ? 30 : 60)) return;
    this.wasCalm = calm;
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
      for (let y = 6; y <= h - 6; y += 4) (y === 6 ? ctx.moveTo : ctx.lineTo).call(ctx, g.arcX(y) + dx, y);
    };
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 2 * g.br + 6;
    arc(0);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(243,236,219,0.2)';
    ctx.lineWidth = 2 * g.br;
    arc(0);
    ctx.stroke();
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 3;
    ctx.strokeStyle = 'rgba(243,236,219,0.7)';
    ctx.lineWidth = 1.6;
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

    // Shape hints in the top corners
    ctx.font = '700 12.5px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillStyle = 'rgba(243,236,219,0.92)';
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 4;
    ctx.textBaseline = 'top';
    if (this.isPutter) {
      ctx.textAlign = 'center';
      ctx.fillText('PUTT', w / 2, 10);
    } else {
      ctx.textAlign = 'left';
      ctx.fillText('↖ FADE', 10, 10);
      ctx.textAlign = 'right';
      ctx.fillText('DRAW ↗', w - 10, 10);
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
      const half = full ? w * 0.27 : w * 0.14;
      const ax = g.arcX(y);
      ctx.beginPath();
      ctx.moveTo(ax - half, y);
      ctx.lineTo(ax + half, y);
      ctx.stroke();
      ctx.fillStyle = full ? '#f2c14e' : '#fbf6ea';
      ctx.textAlign = 'left';
      ctx.fillText(tk.label, Math.min(ax + half + 4, w - ctx.measureText(tk.label).width - 4), y);
    }
    if (!this.isPutter) {
      const y100 = g.ballY + g.lmax;
      const grd = ctx.createLinearGradient(0, y100, 0, h);
      grd.addColorStop(0, 'rgba(255,110,90,0.0)');
      grd.addColorStop(1, 'rgba(255,110,90,0.18)');
      ctx.fillStyle = grd;
      ctx.shadowBlur = 0;
      ctx.fillRect(0, y100, w, h - y100);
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
      ctx.beginPath();
      ctx.moveTo(samples[0].x, samples[0].y);
      for (let i = 1; i <= maxI; i++) ctx.lineTo(samples[i].x, samples[i].y);
      ctx.stroke();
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
        ctx.beginPath();
        ctx.moveTo(samples[maxI].x, samples[maxI].y);
        for (let i = maxI + 1; i < samples.length; i++) ctx.lineTo(samples[i].x, samples[i].y);
        ctx.stroke();
        if (follow && follow.length > 1) {
          ctx.lineWidth = 4;
          ctx.strokeStyle = `rgba(${sc},${0.5 * fade})`;
          ctx.beginPath();
          ctx.moveTo(follow[0].x, follow[0].y);
          for (const p of follow) ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // The ball
    const flashOn = now - this.flash < 500;
    const br = g.br;
    drawGolfBall(ctx, g.ballX, g.ballY, br);
    if (this.enabled && this.phase === 'idle') {
      const pulse = (now / 1100) % 1;
      ctx.strokeStyle = flashOn ? 'rgba(255,120,100,0.9)' : `rgba(242,193,78,${0.8 * (1 - pulse)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(g.ballX, g.ballY, br + 4 + pulse * 14, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Where the last swing crossed the ball, and a burst of the strike colour.
    if (!active && this.trace?.impact) {
      const fade = clamp(1 - (now - this.trace.at - 6000) / 3000, 0.35, 1);
      const ix = this.trace.impact.x;
      const col = this.strikeRGB();
      ctx.strokeStyle = `rgba(${col},${0.95 * fade})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ix, g.ballY - br - 3);
      ctx.lineTo(ix, g.ballY + br + 3);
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
      const over = !this.isPutter && p > 1.0;
      const ly = clamp(last.y + 30, 20, h - 14);
      const tw = ctx.measureText(label).width + 14;
      ctx.fillStyle = over ? 'rgba(200,60,45,0.9)' : 'rgba(10,25,16,0.85)';
      ctx.beginPath();
      ctx.roundRect(clamp(last.x, tw / 2 + 2, w - tw / 2 - 2) - tw / 2, ly - 11, tw, 22, 11);
      ctx.fill();
      ctx.fillStyle = over ? '#fff' : '#f2c14e';
      ctx.fillText(label, clamp(last.x, tw / 2 + 2, w - tw / 2 - 2), ly + 0.5);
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
