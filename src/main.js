import { HOLES, buildHole, buildRange, surfaceAt, LIE_NAMES } from './course.js';
import { Renderer } from './render.js';
import { SwingPad } from './swing.js';
import { CLUBS, createShot, advance, shotLanding, prepareClubs, expectedCarry, powerToCarry, powerToPutt, PUTT_MAX } from './shot.js';
import * as hud from './hud.js';
import * as sfx from './audio.js';
import { clamp, lerp, dist, fwd, headingTo, rad } from './util.js';
import { ShotView } from './view3d.js';
import { Tutorial } from './tutorial.js';

const $ = (id) => document.getElementById(id);
const canvas = $('world');
const renderer = new Renderer(canvas);
const shotView = new ShotView($('view3d'));

const G = {
  state: 'title',
  holeIdx: 0,
  hole: null,
  scores: [],
  strokes: 0,
  ball: { x: 0, y: 0, z: 0 },
  prev: null,
  lie: 'tee',
  aim: 0,
  aimDist: 100,
  club: CLUBS[0],
  clubIdx: 0,
  spin: 0,
  wind: { mph: 0, angle: 0, vx: 0, vy: 0 },
  cam: { x: 0, y: 0, scale: 3 },
  camTarget: { x: 0, y: 0, scale: 3 },
  followBall: false,
  overview: false,
  userZoom: 1,
  trail: [],
  shot: null,
  landMark: null,
  showSlope: false,
  timer: 0,
  after: null,
  sink: 1,
  mode: 'course', // 'course' | 'range'
  view: 'map', // '3d' = behind-the-golfer shot view, 'map' = overhead
  viewChangedAt: 0,
};

function setView(v) {
  if (G.view === v) return;
  G.view = v;
  G.viewChangedAt = performance.now();
  document.body.classList.toggle('mode-3d', v === '3d');
  $('mapBtn').classList.toggle('on', v === 'map' && G.state === 'aim');
}

/** What the golfer should be doing right now, read from the swing pad. */
function swingState(now) {
  const g = pad.geo;
  const lastS = pad.samples[pad.samples.length - 1];
  if (pad.phase === 'address') return { stage: 'address' };
  if (pad.phase === 'back' && lastS) return { stage: 'back', b: clamp((lastS.y - g.ballY) / g.lmax, 0, 1.12) };
  if (pad.phase === 'down' && lastS) {
    const span = Math.max(1, pad.maxY - g.ballY);
    return { stage: 'down', topB: clamp(span / g.lmax, 0, 1.12), d: clamp(1 - (lastS.y - g.ballY) / span, 0, 1) };
  }
  if (pad.impactAt && now - pad.impactAt < 6000) {
    return { stage: 'through', t: (now - pad.impactAt) / 1000, topB: pad.lastTopB, tD: pad.lastResult?.tD };
  }
  return { stage: 'address' };
}

const pad = new SwingPad($('pad'), {
  onSwing: takeShot,
  onWhiff: whiff,
  onMessage: (m) => hud.padHint(m),
  onAddress: () => {
    sfx.initAudio();
    hud.setMulligan(false);
  },
});

const lieMult = () => (G.club.putter ? 1 : expectedCarry(G.club, G.lie) / G.club.carry);
pad.estimate = (p) =>
  G.club.putter
    ? `${Math.round(powerToPutt(Math.min(p, 1)) * 3)} ft`
    : `${Math.round(powerToCarry(G.club, Math.min(p, 1.08)) * lieMult())} y`;
pad.ticks = () =>
  [0.25, 0.5, 0.75, 1].map((p) => ({
    p,
    label: G.club.putter ? `${Math.round(powerToPutt(p) * 3)}ft` : `${Math.round(powerToCarry(G.club, p) * lieMult())}`,
  }));

// ───────────────────────────── Flow ─────────────────────────────

/** Shared set-up for a hole or the range. */
function loadHole(hole, maxWind) {
  G.hole = hole;
  G.after = null;
  G.timer = 0;
  renderer.setHole(hole);
  shotView.setHole(hole, renderer.ground, renderer.noise);
  G.strokes = 0;
  G.ball = { x: hole.tee.x, y: hole.tee.y - 1, z: 0 };
  G.prev = null;
  G.trail = [];
  G.landMark = null;
  G.sink = 1;
  G.overview = false;
  const mph = Math.round(Math.random() * maxWind);
  const angle = Math.random() * Math.PI * 2;
  const f = fwd(angle);
  G.wind = { mph, angle, vx: f.x * mph, vy: f.y * mph };
  hud.setWind(G.wind);
  sfx.ambience(G.wind.mph);
  hud.hideReport();
  hud.hideHoleDone();
  hud.setMulligan(false);
  $('title').classList.add('hidden');
}

function startHole(i) {
  G.mode = 'course';
  G.holeIdx = i;
  const hole = buildHole(i);
  loadHole(hole, 14);
  hud.setHole(hole, HOLES.length);
  prepareShot();
  G.cam = { ...G.camTarget };
  hud.toast(`Hole ${i + 1} · Par ${hole.par}`, 'title', 1600);
}

function startRange() {
  G.mode = 'range';
  loadHole(buildRange(), 9);
  G.rangeSpot = { ...G.ball };
  G.rangeFresh = true;
  G.lastCarry = null;
  G.best = {};
  hud.setRange();
  prepareShot();
  G.cam = { ...G.camTarget };
  hud.toast('Driving range', 'title', 1400);
}

/** Range: tee up the next ball in the same spot. */
function nextBall() {
  G.ball = { ...G.rangeSpot };
  G.landMark = null;
  prepareShot();
}

function prepareShot() {
  G.state = 'aim';
  G.shot = null;
  G.followBall = false;
  G.trail = [];
  G.ball.z = 0;
  G.lie = surfaceAt(G.hole, G.ball.x, G.ball.y);
  if (G.mode === 'range') {
    // Keep whatever club and aim the player was using.
    if (G.rangeFresh) {
      G.rangeFresh = false;
      G.aim = 0;
      setClub(0);
    } else setClub(G.clubIdx);
    G.showSlope = false;
  } else {
    pickClub();
    autoAim();
    G.showSlope = G.lie === 'green' || G.lie === 'fringe' || distToPin() < 30;
  }
  pad.setEnabled(true);
  pad.impactAt = 0;
  sfx.rolling(0);
  updateStatus();
  frameShot();
  shotView.placeBall(G);
  setView(G.overview ? 'map' : '3d');
}

function takeShot(r) {
  if (G.state !== 'aim') return;
  navigator.vibrate?.(r.contact >= 0.9 ? 12 : 35);
  G.prev = { x: G.ball.x, y: G.ball.y, strokes: G.strokes };
  G.strokes++;
  G.shot = createShot({ ball: G.ball, aim: G.aim, club: G.club, lie: G.lie, spin: G.club.putter ? 0 : G.spin, wind: G.wind, swing: r, hole: G.hole });
  sfx.impact(r.contact, G.club, G.shot.launch.ballMph, { lie: G.lie, label: r.contactLabel });
  if (G.shot.phase === 'flight') sfx.flight(G.shot.launch.ballMph, G.shot.T);
  G.shotStart = { x: G.ball.x, y: G.ball.y, aim: G.aim };
  G.carry = null;
  G.state = 'moving';
  G.overview = false;
  G.trail = [{ x: G.ball.x, y: G.ball.y }];
  G.showSlope = G.club.putter;
  pad.setEnabled(false);
  hud.showReport(r, `${G.mode === 'range' ? 'Ball' : 'Shot'} ${G.strokes} · ${G.club.name}`, G.shot.launch);
  hud.setMulligan(G.mode !== 'range');
  updateStatus();
  if (G.shot.phase === 'flight') {
    const end = shotLanding(G.shot);
    fitCamera([[G.ball.x, G.ball.y], [end.x, end.y]], 25);
  }
  G.followBall = true;
  // Watch the start of the flight from behind the golfer, then cut to the map.
  // Putts and short pitches stay in the 3D view the whole way.
  shotView.startShot();
  G.shotClock = 0;
  G.handoff = G.shot.phase === 'flight' && G.shot.T > 2.4 ? 2.1 : Infinity;
  G.cam = { ...G.camTarget, x: G.ball.x, y: G.ball.y };
}

/** The swing missed the ball: it counts (like real golf), but the ball doesn't move. */
function whiff() {
  if (G.state !== 'aim') return;
  sfx.swoosh();
  navigator.vibrate?.([20, 40, 20]);
  G.strokes++;
  updateStatus();
  hud.toast(G.mode === 'range' ? 'Whiff!' : 'Whiff! · +1', 'bad', 1400);
  hud.padHint('Missed the ball — swing back up through the middle of it');
}

function onShotEvent(ev, now) {
  const s = G.shot;
  switch (ev) {
    case 'tree':
      sfx.tree();
      hud.toast('Clipped a tree!', 'warn');
      break;
    case 'land': {
      const surf = surfaceAt(G.hole, s.landX, s.landY);
      sfx.land(surf, s.lastEvent?.speed ?? 10);
      G.landMark = { x: s.landX, y: s.landY, t: now };
      G.carry = dist(G.shotStart.x, G.shotStart.y, s.landX, s.landY);
      break;
    }
    case 'bounce':
      sfx.land(s.lastEvent.surface, s.lastEvent.speed);
      break;
    case 'lip':
      sfx.lip();
      hud.toast('Lipped out!', 'warn');
      break;
    case 'water':
      sfx.splash();
      penalty('Water hazard');
      break;
    case 'ob':
      penalty('Out of bounds');
      break;
    case 'holed': {
      sfx.cup();
      if (G.mode === 'range') {
        setTimeout(sfx.chime, 250);
        hud.toast('In the hole!', 'good', 1800);
        rangeResult({ banner: 'Holed it!' });
        break;
      }
      G.state = 'holed';
      G.followBall = false;
      G.timer = 1.8;
      const name = hud.scoreName(G.strokes, G.hole.par);
      if (G.strokes <= G.hole.par - 1) setTimeout(sfx.chime, 250);
      hud.toast(name, G.strokes < G.hole.par ? 'good' : '', 2200);
      hud.setMulligan(false);
      hud.showResult({
        banner: `In the hole! · ${name}`,
        outcome: [...shotOutcome(), ['Strokes', G.strokes]],
        next: 'Continue',
        delay: 1700,
      });
      G.after = () => {
        G.scores[G.holeIdx] = G.strokes;
        G.state = 'done';
        hud.showHoleDone({ hole: G.hole, strokes: G.strokes, scores: G.scores, holes: HOLES, last: G.holeIdx === HOLES.length - 1 });
      };
      break;
    }
    case 'rest': {
      const surf = surfaceAt(G.hole, G.ball.x, G.ball.y);
      if (G.mode === 'range') {
        rangeResult({});
        break;
      }
      const toPin = distToPin();
      const onGreen = surf === 'green' || surf === 'fringe';
      hud.showResult({
        outcome: [
          ...shotOutcome(),
          ['Lie', LIE_NAMES[surf]],
          ['To pin', onGreen ? Math.round(toPin * 3) : Math.round(toPin), onGreen ? 'ft' : 'y'],
        ],
      });
      G.state = 'settle';
      G.timer = 0.9;
      G.after = prepareShot;
      break;
    }
  }
}

/** Distance tiles for the result card. */
function shotOutcome() {
  const total = dist(G.shotStart.x, G.shotStart.y, G.ball.x, G.ball.y);
  if (G.shot?.putt) return [['Rolled', Math.round(total * 3), 'ft']];
  const rows = [];
  if (G.carry != null) rows.push(['Carry', Math.round(G.carry), 'y']);
  const back = G.carry != null && total < G.carry - 1;
  rows.push(['Total', Math.round(total), back ? 'y ↩' : 'y']);
  return rows;
}

/** Range: record the shot, show the card, then tee up another ball. */
function rangeResult({ banner = '', bad = false }) {
  G.state = 'settle';
  G.followBall = false;
  G.timer = 0.6;
  const carry = G.carry;
  if (carry != null) {
    G.lastCarry = carry;
    G.best[G.club.id] = Math.max(G.best[G.club.id] || 0, carry);
  }
  // How far left/right of the line you aimed down.
  const h = G.shotStart.aim;
  const off = (G.ball.x - G.shotStart.x) * Math.cos(h) + (G.ball.y - G.shotStart.y) * Math.sin(h);
  const outcome = [...shotOutcome()];
  if (!G.shot?.putt) outcome.push(['Offline', Math.abs(off) < 0.5 ? '0' : `${Math.round(Math.abs(off))}`, Math.abs(off) < 0.5 ? 'y' : `y ${off > 0 ? 'R' : 'L'}`]);
  if (G.best[G.club.id]) outcome.push(['Best', Math.round(G.best[G.club.id]), 'y']);
  hud.showResult({ banner, bad, outcome, next: 'Next ball' });
  G.after = nextBall;
  updateStatus();
}

function penalty(title) {
  if (G.mode === 'range') {
    rangeResult({ banner: title, bad: true });
    return;
  }
  G.strokes += 1;
  G.state = 'settle';
  G.followBall = false;
  G.timer = 1.7;
  hud.toast(`${title} · +1`, 'bad', 1700);
  hud.showResult({ banner: `${title} · +1 stroke`, bad: true, outcome: shotOutcome(), next: 'Replay from last spot', delay: 1300 });
  G.after = () => {
    G.ball = { x: G.prev.x, y: G.prev.y, z: 0 };
    prepareShot();
  };
}

function mulligan() {
  if (!G.prev || G.state === 'holed' || G.state === 'done' || G.state === 'title') return;
  G.ball = { x: G.prev.x, y: G.prev.y, z: 0 };
  G.strokes = G.prev.strokes;
  G.prev = null;
  G.landMark = null;
  G.after = null;
  hud.hideReport();
  hud.setMulligan(false);
  hud.toast('Mulligan — take it again');
  prepareShot();
}

// ───────────────────────────── Clubs & aim ─────────────────────────────

const distToPin = () => dist(G.ball.x, G.ball.y, G.hole.pin.x, G.hole.pin.y);

function pickClub() {
  const d = distToPin();
  if (G.lie === 'green' || (G.lie === 'fringe' && d < 15)) return setClub(CLUBS.findIndex((c) => c.putter));
  const usable = CLUBS.map((c, i) => ({ c, i }))
    .filter((o) => !o.c.putter && (o.c.id !== 'DR' || G.lie === 'tee'))
    .sort((a, b) => a.c.carry - b.c.carry);
  let pick = usable[usable.length - 1];
  for (const o of usable) {
    if (expectedCarry(o.c, G.lie) + o.c.roll * 0.5 >= d - 4) {
      pick = o;
      break;
    }
  }
  setClub(pick.i);
}

function setClub(i) {
  G.clubIdx = (i + CLUBS.length) % CLUBS.length;
  G.club = CLUBS[G.clubIdx];
  pad.isPutter = !!G.club.putter;
  shotView.setClub(G.club);
  hud.setClub(G.club, expectedCarry(G.club, G.lie));
  $('spinCtl').classList.toggle('disabled', !!G.club.putter);
  updateAimDist();
}

function updateAimDist() {
  G.aimDist = G.club.putter ? clamp(distToPin(), 2, PUTT_MAX) : expectedCarry(G.club, G.lie);
}

/** Aim at the pin if we can reach it, otherwise at the fairway landing area. */
function autoAim() {
  const { ball, hole } = G;
  const d = distToPin();
  let tx = hole.pin.x;
  let ty = hole.pin.y;
  if (!G.club.putter) {
    const carry = expectedCarry(G.club, G.lie);
    if (carry + G.club.roll * 0.5 < d - 8) {
      const line = densify(hole);
      let closest = 0;
      line.forEach((p, i) => {
        if (dist(p[0], p[1], ball.x, ball.y) < dist(line[closest][0], line[closest][1], ball.x, ball.y)) closest = i;
      });
      for (let i = closest; i < line.length; i++) {
        if (dist(line[i][0], line[i][1], ball.x, ball.y) >= carry) {
          [tx, ty] = line[i];
          break;
        }
      }
    }
  }
  G.aim = headingTo(ball.x, ball.y, tx, ty);
}

function densify(hole) {
  if (hole._dense) return hole._dense;
  const out = [];
  const L = hole.centerline;
  for (let i = 0; i < L.length - 1; i++) {
    const [ax, ay] = L[i];
    const [bx, by] = L[i + 1];
    const n = Math.ceil(dist(ax, ay, bx, by) / 2);
    for (let k = 0; k < n; k++) out.push([lerp(ax, bx, k / n), lerp(ay, by, k / n)]);
  }
  out.push(L[L.length - 1]);
  hole._dense = out;
  return out;
}

function updateStatus() {
  if (G.mode === 'range') {
    hud.setRangeStatus({ ball: G.strokes + (G.state === 'aim' ? 1 : 0), last: G.lastCarry, best: G.best?.[G.club.id] });
    return;
  }
  hud.setStatus({ strokes: G.strokes, toPin: distToPin(), onGreen: G.lie === 'green' || G.lie === 'fringe', lie: G.lie });
}

// ───────────────────────────── Camera ─────────────────────────────

function fitCamera(points, padYd) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of points) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  const W = renderer.W;
  const H = renderer.H;
  const narrow = W < 700;
  const availW = narrow ? renderer.vcx * 2 * 0.86 : W * 0.62;
  const availH = H * (narrow ? 0.46 : 0.6);
  const s = Math.min(availW / (x1 - x0 + padYd * 2), availH / (y1 - y0 + padYd * 2));
  G.camTarget = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, scale: clamp(s * G.userZoom, 0.8, 14) };
}

function frameShot() {
  if (G.overview) {
    const { w, h } = G.hole.bounds;
    fitCamera([[0, 0], [w, h]], 4);
    G.camTarget.scale /= G.userZoom;
    return;
  }
  const b = G.ball;
  const f = fwd(G.aim);
  const pts = [[b.x, b.y], [b.x + f.x * G.aimDist, b.y + f.y * G.aimDist]];
  if (G.club.putter || distToPin() < 70) pts.push([G.hole.pin.x, G.hole.pin.y]);
  fitCamera(pts, G.club.putter ? 8 : 16);
}

function updateCamera(dt) {
  if (G.followBall) {
    G.camTarget.x = G.ball.x;
    G.camTarget.y = G.ball.y;
  }
  const k = 1 - Math.exp(-dt * (G.followBall ? 5 : 3.5));
  G.cam.x = lerp(G.cam.x, G.camTarget.x, k);
  G.cam.y = lerp(G.cam.y, G.camTarget.y, k);
  G.cam.scale = Math.exp(lerp(Math.log(G.cam.scale), Math.log(G.camTarget.scale), k));
}

// ───────────────────────────── Loop ─────────────────────────────

function update(dt, now) {
  if (G.state === 'moving') {
    G.shotClock += dt;
    if (G.view === '3d' && G.shotClock > G.handoff) setView('map');
    // Real time while watching from behind the golfer; quicker once we cut to the map.
    const rate = G.view === 'map' && !G.shot.putt ? 1.6 : 1;
    const px = G.ball.x;
    const py = G.ball.y;
    const ev = advance(G.shot, dt * rate);
    G.ball.x = G.shot.x;
    G.ball.y = G.shot.y;
    G.ball.z = G.shot.z;
    if (G.shot.phase === 'flight') {
      const last = G.trail[G.trail.length - 1];
      if (dist(last.x, last.y, G.ball.x, G.ball.y) > 0.8) G.trail.push({ x: G.ball.x, y: G.ball.y });
    }
    const groundSpeed = G.ball.z < 0.01 && dt > 0 ? dist(px, py, G.ball.x, G.ball.y) / dt : 0;
    sfx.rolling(groundSpeed * 0.9144, surfaceAt(G.hole, G.ball.x, G.ball.y));
    if (ev) onShotEvent(ev, now);
    if (G.state !== 'moving') sfx.rolling(0);
  } else if (G.state === 'settle' || G.state === 'holed') {
    if (G.state === 'holed') G.sink = Math.max(0, G.sink - dt * 2.5);
    G.timer -= dt;
    // Wait for the result card to be closed before moving on.
    if (G.timer <= 0 && G.after && !hud.reportOpen()) {
      const fn = G.after;
      G.after = null;
      fn();
    }
  }
  updateCamera(dt);
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (G.hole) update(dt, now);
  // Only draw the layers that can be seen (the fade between them takes ~0.45s).
  const fading = now - G.viewChangedAt < 600;
  if (G.view === 'map' || fading) renderer.draw({ ...G, ballHidden: G.state === 'done', sink: G.sink }, now);
  if ((G.view === '3d' || fading) && shotView.hole) {
    shotView.update(dt, now, G, swingState(now));
    shotView.render();
  }
  pad.draw(now);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// ───────────────────────────── Input ─────────────────────────────

let aimPointer = null;
function aimAt(e) {
  const w = renderer.toWorld(e.clientX, e.clientY, G.cam);
  if (dist(w.x, w.y, G.ball.x, G.ball.y) < 1) return;
  G.aim = headingTo(G.ball.x, G.ball.y, w.x, w.y);
}
canvas.addEventListener('pointerdown', (e) => {
  if (G.state !== 'aim' || aimPointer != null) return;
  aimPointer = e.pointerId;
  canvas.setPointerCapture(e.pointerId);
  aimAt(e);
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId === aimPointer && G.state === 'aim') aimAt(e);
});
const endAim = (e) => {
  if (e.pointerId !== aimPointer) return;
  aimPointer = null;
  if (G.state === 'aim') frameShot();
};
canvas.addEventListener('pointerup', endAim);
canvas.addEventListener('pointercancel', endAim);

canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    G.userZoom = clamp(G.userZoom * Math.exp(-e.deltaY * 0.0012), 0.4, 3);
    if (G.state === 'aim') frameShot();
  },
  { passive: false }
);

window.addEventListener('keydown', (e) => {
  if (G.state !== 'aim') return;
  if (e.key === 'ArrowLeft') G.aim -= rad(e.shiftKey ? 3 : 0.5);
  else if (e.key === 'ArrowRight') G.aim += rad(e.shiftKey ? 3 : 0.5);
  else if (e.key === 'ArrowUp') changeClub(-1);
  else if (e.key === 'ArrowDown') changeClub(1);
  else return;
  e.preventDefault();
});

function changeClub(d) {
  if (G.state !== 'aim') return;
  setClub(G.clubIdx + d);
  updateStatus();
  frameShot();
}
$('clubPrev').addEventListener('click', () => changeClub(-1));
$('clubNext').addEventListener('click', () => changeClub(1));

$('mapBtn').addEventListener('click', () => {
  if (G.state === 'aim') {
    G.overview = !G.overview;
    frameShot();
    setView(G.overview ? 'map' : '3d');
  } else if (G.state === 'moving' || G.state === 'settle') {
    setView(G.view === '3d' ? 'map' : '3d');
  }
  $('mapBtn').classList.toggle('on', G.view === 'map');
});

// Sound on/off (remembered on this device).
const SOUND_KEY = 'pureSwing.muted';
function applySound(m) {
  sfx.setMuted(m);
  $('soundBtn').classList.toggle('muted', m);
  $('soundBtn').setAttribute('aria-pressed', String(!m));
  $('soundBtn').setAttribute('aria-label', m ? 'Sound off' : 'Sound on');
}
let startMuted = false;
try {
  startMuted = localStorage.getItem(SOUND_KEY) === '1';
} catch {
  /* storage blocked */
}
applySound(startMuted);
$('soundBtn').addEventListener('click', () => {
  sfx.initAudio();
  const m = !sfx.isMuted();
  applySound(m);
  try {
    localStorage.setItem(SOUND_KEY, m ? '1' : '0');
  } catch {
    /* storage blocked */
  }
});

// Aim in the 3D view: drag sideways to turn.
const view3d = $('view3d');
let turnPointer = null;
let turnX = 0;
view3d.addEventListener('pointerdown', (e) => {
  if (G.state !== 'aim') return;
  turnPointer = e.pointerId;
  turnX = e.clientX;
  view3d.setPointerCapture(e.pointerId);
});
view3d.addEventListener('pointermove', (e) => {
  if (e.pointerId !== turnPointer || G.state !== 'aim') return;
  G.aim += (e.clientX - turnX) * 0.0035;
  turnX = e.clientX;
});
const endTurn = (e) => {
  if (e.pointerId !== turnPointer) return;
  turnPointer = null;
  frameShot();
};
view3d.addEventListener('pointerup', endTurn);
view3d.addEventListener('pointercancel', endTurn);
$('mulligan').addEventListener('click', mulligan);

// Spin: drag the dot up for topspin (more roll), down for backspin (stops / spins back).
const spinBall = $('spinBall');
let spinPointer = null;
const setSpinFrom = (e) => {
  const r = spinBall.getBoundingClientRect();
  G.spin = clamp(-(e.clientY - (r.top + r.height / 2)) / (r.height * 0.36), -1, 1);
  if (Math.abs(G.spin) < 0.08) G.spin = 0;
  hud.setSpin(G.spin);
};
spinBall.addEventListener('pointerdown', (e) => {
  spinPointer = e.pointerId;
  spinBall.setPointerCapture(e.pointerId);
  setSpinFrom(e);
});
spinBall.addEventListener('pointermove', (e) => e.pointerId === spinPointer && setSpinFrom(e));
spinBall.addEventListener('pointerup', () => (spinPointer = null));
spinBall.addEventListener('dblclick', () => {
  G.spin = 0;
  hud.setSpin(0);
});
hud.setSpin(0);

$('startBtn').addEventListener('click', () => {
  sfx.initAudio();
  G.scores = [];
  startHole(0);
});
// Quick tutorial: shown the first time the game is opened, and from the title screen.
const TUT_KEY = 'pureSwing.tutorialSeen';
const tutorial = new Tutorial(() => {
  try {
    localStorage.setItem(TUT_KEY, '1');
  } catch {
    /* storage blocked */
  }
});
$('tutorialBtn').addEventListener('click', () => tutorial.show());
let seenTutorial = false;
try {
  seenTutorial = localStorage.getItem(TUT_KEY) === '1';
} catch {
  /* storage blocked */
}
if (!seenTutorial) tutorial.show();

$('rangeBtn').addEventListener('click', () => {
  sfx.initAudio();
  startRange();
});
// Menu: back to the title screen to switch between the course and the range.
$('menuBtn').addEventListener('click', () => {
  $('resumeBtn').classList.toggle('hidden', G.state === 'title' || G.state === 'done');
  $('title').classList.remove('hidden');
});
$('resumeBtn').addEventListener('click', () => $('title').classList.add('hidden'));
$('doneNext').addEventListener('click', () => {
  hud.hideHoleDone();
  if (G.holeIdx === HOLES.length - 1) {
    G.scores = [];
    startHole(0);
  } else startHole(G.holeIdx + 1);
});

/** On narrow (phone) screens, centre the course in the space left of the swing pad. */
function layoutView() {
  renderer.resize();
  pad.resize();
  shotView.resize();
  if (renderer.W < 700) {
    const padLeft = $('pad').getBoundingClientRect().left;
    renderer.vcx = Math.max(renderer.W * 0.36, (padLeft - 4) / 2);
  }
}
layoutView();
window.addEventListener('resize', () => {
  layoutView();
  if (G.hole && G.state === 'aim') frameShot();
});

// Stop iOS from scrolling / zooming the page while swinging.
document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
document.addEventListener('gesturestart', (e) => e.preventDefault());

prepareClubs();

// Show the first hole behind the title screen.
G.hole = buildHole(0);
renderer.setHole(G.hole);
hud.setHole(G.hole, HOLES.length);
G.ball = { x: G.hole.tee.x, y: G.hole.tee.y - 1, z: 0 };
fitCamera([[0, 0], [G.hole.bounds.w, G.hole.bounds.h]], 0);
G.cam = { ...G.camTarget };

// Handy for tuning from the browser console.
window.__golf = { G, pad, startHole, shotView };
