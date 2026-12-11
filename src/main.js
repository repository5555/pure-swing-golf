import { HOLES, buildHole, buildRange, surfaceAt, lieAt, LIE_NAMES } from './course.js';
import { Renderer } from './render.js';
import { SwingPad, shapeName, setDifficulty, TUNING } from './swing.js';
import { CLUBS, flightName, createShot, advance, shotLanding, prepareClubs, expectedCarry, powerToCarry, powerToPutt, PUTT_MAX } from './shot.js';
import * as hud from './hud.js';
import * as sfx from './audio.js';
import { clamp, lerp, dist, fwd, headingTo, rad } from './util.js';
import { ShotView, CUP_DEPTH } from './view3d.js';
import { Tutorial } from './tutorial.js';
import { golfBallURL } from './ballart.js';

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
  loftAdj: 0, // degrees of loft added (+) or taken off (−) at address
  stance: 0, // degrees: + closed, − open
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
  G.cupDrop = 0;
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
  setFast(false);
  $('ffBtn').classList.add('hidden');
  G.cupDrop = 0;
  G.followBall = false;
  G.trail = [];
  G.ball.z = 0;
  G.lie = lieAt(G.hole, G.ball.x, G.ball.y);
  if (G.shotChoice) {
    G.shotChoice = null;
    G.loftAdj = 0;
    G.stance = 0;
    G.spin = 0;
    hud.setSpin(0);
  }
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
  if (isCompact()) hud.flashLie();
}

/**
 * Quick shots: one tap sets loft, stance and spin for a type of shot.
 * loft is a function of the club (its own adjustment range), stance + = closed (draw), spin − = back.
 */
const SHOTS = [
  { id: 'stock', name: 'Stock', note: 'Normal Shot', loft: () => 0, stance: 0, spin: 0 },
  { id: 'draw', name: 'Draw', note: 'Curves Left', loft: () => 0, stance: 6, spin: 0 },
  { id: 'fade', name: 'Fade', note: 'Curves Right', loft: () => 0, stance: -6, spin: 0 },
  { id: 'high', name: 'High', note: 'Up and Soft', clubs: ['DR', '3W', '5I', '7I', '9I'], loft: (c) => Math.min(4, c.maxAdj), stance: 0, spin: -0.2 },
  { id: 'stinger', name: 'Stinger', note: 'Low, Runs Out', clubs: ['DR', '3W', '5I'], loft: (c) => c.minAdj, stance: 0, spin: 0.3 },
  { id: 'punch', name: 'Punch', note: 'Under the Wind', clubs: ['5I', '7I', '9I', 'PW'], loft: () => -5, stance: 0, spin: 0 },
  { id: 'flop', name: 'Flop', note: 'Sky High, Stops', clubs: ['PW', 'SW'], loft: (c) => c.maxAdj, stance: 0, spin: -0.4 },
  { id: 'check', name: 'Check', note: 'One Hop and Stop', clubs: ['9I', 'PW', 'SW'], loft: () => 2, stance: 0, spin: -0.85 },
  { id: 'bump', name: 'Bump & Run', note: 'Low Chip, Rolls', clubs: ['9I', 'PW', 'SW'], loft: (c) => c.minAdj, stance: 0, spin: 0.5 },
];
const shotsFor = (club) => (club.putter ? [] : SHOTS.filter((p) => !p.clubs || p.clubs.includes(club.id)));
const shotLoft = (p, club) => clamp(p.loft(club), club.minAdj ?? 0, club.maxAdj ?? 0);
/** The quick shot the current set-up matches, or null (a custom set-up). */
function matchShot() {
  return shotsFor(G.club).find((p) => shotLoft(p, G.club) === G.loftAdj && p.stance === G.stance && Math.abs(p.spin - G.spin) < 0.01) || null;
}
function applyShot(p) {
  G.loftAdj = shotLoft(p, G.club);
  G.stance = p.stance;
  G.spin = p.spin;
  G.shotChoice = p.id === 'stock' ? null : p.id;
  hud.setSpin(G.spin);
  updateSetup();
}

function takeShot(r) {
  if (G.state !== 'aim') return;
  navigator.vibrate?.(r.contact >= 0.9 ? 12 : 35);
  G.prev = { x: G.ball.x, y: G.ball.y, strokes: G.strokes };
  G.strokes++;
  // Set-up: an open stance swings out-to-in (fades), a closed one in-to-out (draws).
  const loft = G.club.putter ? 0 : G.loftAdj;
  r.loftAdj = loft;
  r.loft = G.club.loft + loft;
  r.flight = flightName(G.club, loft);
  r.stance = G.club.putter ? 0 : G.stance;
  if (r.stance && !r.shank) {
    r.path += r.stance * 0.5;
    r.curveDeg -= r.stance * 0.4;
    r.startDeg += r.stance * 0.15;
    r.shape = shapeName(r);
  }
  G.shot = createShot({ ball: G.ball, aim: G.aim, club: G.club, lie: G.lie, spin: G.club.putter ? 0 : G.spin, wind: G.wind, swing: r, hole: G.hole, loft });
  sfx.impact(r.contact, G.club, G.shot.launch.ballMph, { lie: G.lie, label: r.contactLabel });
  G.shouted = false;
  galleryShout(r);
  shotView.impactFx({ x: G.ball.x, y: G.ball.y, aim: G.aim, lie: G.lie, club: G.club, label: r.contactLabel });
  if (G.shot.phase === 'flight') sfx.flight(G.shot.launch.ballMph, G.shot.T);
  G.shotStart = { x: G.ball.x, y: G.ball.y, aim: G.aim };
  G.carry = null;
  G.state = 'moving';
  G.overview = false;
  G.trail = [{ x: G.ball.x, y: G.ball.y }];
  G.showSlope = G.club.putter;
  pad.setEnabled(false);
  setOpts(false);
  hud.showReport(r, `${G.mode === 'range' ? 'Ball' : 'Shot'} ${G.strokes} · ${G.club.name}`, G.shot.launch, G.shot, G.club);
  hud.setMulligan(G.mode !== 'range');
  updateStatus();
  if (G.shot.phase === 'flight') {
    const end = shotLanding(G.shot);
    fitCamera([[G.ball.x, G.ball.y], [end.x, end.y]], 25);
  }
  G.followBall = true;
  // Watch the start of the flight from behind the golfer, then cut to a camera by the landing spot.
  // Putts and short pitches stay behind the golfer the whole way.
  shotView.startShot();
  G.shotClock = 0;
  G.handoff = G.shot.phase === 'flight' && G.shot.T > 2.4 ? clamp(G.shot.T * 0.45, 1.5, 2.6) : Infinity;
  G.landCam = false;
  setFast(false);
  $('ffBtn').classList.remove('hidden');
  G.cam = { ...G.camTarget, x: G.ball.x, y: G.ball.y };
}

/** Ball drops into the cup: slides to the middle, falls, a little rattle on the bottom. */
function dropInCup(dt) {
  const from = G.cupFrom;
  if (!from) return;
  G.cupT += dt;
  // Ends up resting against the far side of the cup, beside the flagstick.
  const p0 = G.hole.pin;
  const dd = Math.max(1e-6, dist(from.x, from.y, p0.x, p0.y));
  const pin = { x: p0.x + ((p0.x - from.x) / dd) * 0.04, y: p0.y + ((p0.y - from.y) / dd) * 0.04 };
  const k = clamp(G.cupT / 0.12, 0, 1);
  const e = 1 - (1 - k) * (1 - k);
  G.ball.x = lerp(from.x, pin.x, e);
  G.ball.y = lerp(from.y, pin.y, e);
  const g = 10.7; // yd/s²
  const D = CUP_DEPTH;
  const tf = Math.sqrt((2 * D) / g);
  const td = G.cupT - 0.04;
  if (td <= 0) G.cupDrop = 0;
  else if (td < tf) G.cupDrop = -0.5 * g * td * td;
  else {
    const h = 0.012;
    const v0 = Math.sqrt(2 * g * h);
    const tb = td - tf;
    G.cupDrop = tb < (2 * v0) / g ? -D + v0 * tb - 0.5 * g * tb * tb : -D;
  }
}

// The read: which way the green slopes along this putt, shown as a chip while putting.
let readKey = '';
function updateRead() {
  const el = $('readChip');
  const sl = G.hole?.slope;
  const show = !!(G.club?.putter && G.mode === 'course' && sl && Math.hypot(sl.x, sl.y) > 0 && (G.state === 'aim' || G.state === 'moving'));
  if (!show) {
    el.classList.add('hidden');
    readKey = '';
    return;
  }
  if (G.state === 'aim') {
    const d = Math.max(0.1, distToPin());
    const f = { x: (G.hole.pin.x - G.ball.x) / d, y: (G.hole.pin.y - G.ball.y) / d };
    const along = sl.x * f.x + sl.y * f.y; // + = falls towards the hole (downhill putt)
    const cross = sl.x * -f.y + sl.y * f.x; // + = falls to the right (breaks right)
    const size = (v) => (Math.abs(v) < 0.05 ? 0 : Math.abs(v) < 0.15 ? 1 : Math.abs(v) < 0.27 ? 2 : 3);
    const pace = size(along) === 0 ? 'Level' : along > 0 ? (size(along) > 1 ? 'Fast downhill' : 'Downhill') : size(along) > 1 ? 'Steep uphill' : 'Uphill';
    const bs = size(cross);
    const brk = bs === 0 ? 'straight' : ['', 'slight', 'breaks', 'big break'][bs] + ' ' + (cross > 0 ? 'right' : 'left');
    const ang = Math.atan2(cross, along);
    const key = `${pace}|${brk}|${ang.toFixed(2)}`;
    if (key !== readKey) {
      readKey = key;
      $('readArrow').style.transform = `rotate(${ang}rad)`;
      $('readText').innerHTML = `<b>${pace}</b> · ${brk}`;
    }
  }
  el.classList.remove('hidden');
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

/**
 * The gallery: now and then, after a flushed tee shot, somebody yells. Big drives get the classics;
 * a good iron off a par-3 tee gets told to go in; anything landing on the green close to the pin may too.
 */
const SHOUTS = {
  drive: ['Mashed potatoes!', 'Baba Booey!', 'You da man!', 'Get in the hole!', 'Mashed potatoes!', 'Baba Booey!', 'Grip it and rip it!', 'Bombs away!'],
  par3: ['Get in the hole!', 'Get in the hole!', 'Be the right club!', 'Sit! Sit!', 'Go in!'],
  close: ['Get in the hole!', 'Bite! Bite!', 'Get in!', 'Go in!'],
};
function shoutNow(list, delay) {
  if (G.shouted) return;
  G.shouted = true;
  const line = list[Math.floor(Math.random() * list.length)];
  setTimeout(() => sfx.shout(line), delay);
}
function galleryShout(r) {
  if (G.club.putter || G.lie !== 'tee' || !['Pure', 'Solid'].includes(r.contactLabel)) return;
  const chance = (G.mode === 'range' ? 0.25 : 0.55) * (r.contactLabel === 'Pure' ? 1 : 0.6);
  if (Math.random() > chance) return;
  const wood = G.club.id === 'DR' || G.club.id === '3W';
  if (wood) shoutNow(SHOUTS.drive, 650 + Math.random() * 500);
  else if (G.mode !== 'range' && G.hole.par === 3) shoutNow(SHOUTS.par3, 500 + Math.random() * 400);
}

function onShotEvent(ev, now) {
  const s = G.shot;
  switch (ev) {
    case 'tree':
      sfx.tree();
      hud.toast('Clipped a Tree!', 'warn');
      break;
    case 'land': {
      const surf = surfaceAt(G.hole, s.landX, s.landY);
      sfx.land(surf, s.lastEvent?.speed ?? 10);
      if (surf === 'bunker') shotView.sandLandFx(s.landX, s.landY, s.lastEvent?.speed ?? 10);
      G.landMark = { x: s.landX, y: s.landY, t: now };
      G.carry = dist(G.shotStart.x, G.shotStart.y, s.landX, s.landY);
      if (!G.club.putter && surf === 'green' && dist(s.landX, s.landY, G.hole.pin.x, G.hole.pin.y) < 7 && Math.random() < 0.45) shoutNow(SHOUTS.close, 80);
      break;
    }
    case 'bounce':
      sfx.land(s.lastEvent.surface, s.lastEvent.speed);
      if (s.lastEvent.surface === 'bunker') shotView.sandLandFx(G.ball.x, G.ball.y, s.lastEvent.speed);
      break;
    case 'lip':
      sfx.lip();
      hud.toast('Lipped Out!', 'warn');
      break;
    case 'water':
      sfx.splash();
      shotView.waterFx(s.sim);
      penalty('Water Hazard');
      break;
    case 'ob':
      penalty('Out of Bounds');
      break;
    case 'holed': {
      sfx.cup();
      if (G.mode === 'range') {
        setTimeout(sfx.chime, 250);
        hud.toast('In the Hole!', 'good', 1800);
        rangeResult({ banner: 'Holed It!' });
        break;
      }
      G.state = 'holed';
      G.followBall = false;
      G.timer = 1.8;
      G.cupFrom = G.prevBall || { x: G.ball.x, y: G.ball.y };
      G.cupT = 0;
      const name = hud.scoreName(G.strokes, G.hole.par);
      if (G.strokes <= G.hole.par - 1) setTimeout(sfx.chime, 250);
      hud.toast(name, G.strokes < G.hole.par ? 'good' : '', 2200);
      hud.setMulligan(false);
      hud.showResult({
        banner: `In the Hole! · ${name}`,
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
      G.lie = lieAt(G.hole, G.ball.x, G.ball.y); // so the 3D ball settles into its new lie
      if (G.mode === 'range') {
        rangeResult({});
        break;
      }
      const toPin = distToPin();
      const onGreen = surf === 'green' || surf === 'fringe';
      hud.showResult({
        outcome: [
          ...shotOutcome(),
          ['Lie', LIE_NAMES[lieAt(G.hole, G.ball.x, G.ball.y)]],
          ['To Pin', onGreen ? Math.round(toPin * 3) : Math.round(toPin), onGreen ? 'ft' : 'y'],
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
  hud.showResult({ banner, bad, outcome, next: 'Next Ball' });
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
  hud.showResult({ banner: `${title} · +1 Stroke`, bad: true, outcome: shotOutcome(), next: 'Replay From Last Spot', delay: 1300 });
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
  hud.toast('Mulligan — Take It Again');
  prepareShot();
}

// ───────────────────────────── Clubs & aim ─────────────────────────────

const distToPin = () => dist(G.ball.x, G.ball.y, G.hole.pin.x, G.hole.pin.y);

function pickClub() {
  const d = distToPin();
  if (G.lie === 'green' || (G.lie === 'fringe' && d < 15)) return setClub(CLUBS.findIndex((c) => c.putter));
  const usable = CLUBS.map((c, i) => ({ c, i }))
    // No driver off the deck, and no fairway wood out of deep rough or sand.
    .filter((o) => !o.c.putter && (o.c.id !== 'DR' || G.lie === 'tee') && (o.c.id !== '3W' || (G.lie !== 'deep' && G.lie !== 'bunker')))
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
  const idx = (i + CLUBS.length) % CLUBS.length;
  const changed = G.club !== CLUBS[idx];
  if (changed) G.loftAdj = 0; // each club starts at its own loft
  G.clubIdx = idx;
  G.club = CLUBS[G.clubIdx];
  if (changed && G.shotChoice) {
    const p = shotsFor(G.club).find((q) => q.id === G.shotChoice);
    if (p) G.loftAdj = shotLoft(p, G.club);
    else {
      G.shotChoice = null;
      G.stance = 0;
      G.spin = 0;
      hud.setSpin(0);
    }
  }
  updateSetup();
  pad.isPutter = !!G.club.putter;
  shotView.setClub(G.club);
  hud.setClub(G.club, expectedCarry(G.club, G.lie));
  hud.setLie(G.lie, G.club);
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
    if (!G.landCam && G.shotClock > G.handoff) {
      G.landCam = true;
      shotView.startLanding(G);
    }
    // Real time in 3D; quicker on the map; fast-forward on top.
    const rate = (G.view === 'map' && !G.shot.putt ? 1.6 : 1) * (G.fast ? 4 : 1);
    const px = G.ball.x;
    const py = G.ball.y;
    G.prevBall = { x: px, y: py };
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
    if (G.state !== 'moving') {
      sfx.rolling(0);
      setFast(false);
      $('ffBtn').classList.add('hidden');
    }
  } else if (G.state === 'settle' || G.state === 'holed') {
    if (G.state === 'holed') {
      G.sink = Math.max(0, G.sink - dt * 2.5);
      dropInCup(dt);
    }
    G.timer -= dt;
    // Wait for the result card to be closed before moving on.
    if (G.timer <= 0 && G.after && !hud.reportOpen()) {
      const fn = G.after;
      G.after = null;
      fn();
    }
  }
  updateCamera(dt);
  updateRead();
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

// Difficulty (remembered on this device): how forgiving the swing is.
const LEVEL_KEY = 'pureSwing.level';
function applyLevel(level) {
  setDifficulty(level);
  for (const b of document.querySelectorAll('#levelPick button')) {
    const on = b.dataset.level === TUNING.level;
    b.classList.toggle('on', on);
    b.setAttribute('aria-checked', String(on));
  }
  const note = { easy: 'Very Forgiving — Close Is Good Enough', medium: 'Some Help on Mis-hits', hard: 'Every Fault Counts' };
  $('levelNote').textContent = note[TUNING.level];

}
let startLevel = 'medium';
try {
  startLevel = localStorage.getItem(LEVEL_KEY) || 'medium';
} catch {
  /* storage blocked */
}
applyLevel(startLevel);
for (const b of document.querySelectorAll('#levelPick button')) {
  b.addEventListener('click', () => {
    applyLevel(b.dataset.level);
    try {
      localStorage.setItem(LEVEL_KEY, TUNING.level);
    } catch {
      /* storage blocked */
    }
  });
}

// Sound on/off (remembered on this device).
const SOUND_KEY = 'pureSwing.muted';
function applySound(m) {
  sfx.setMuted(m);
  $('soundToggle').classList.toggle('muted', m);
  $('soundToggle').setAttribute('aria-pressed', String(!m));
  $('soundToggle').querySelector('span').textContent = m ? 'Sound Off' : 'Sound On';
}
let startMuted = false;
try {
  startMuted = localStorage.getItem(SOUND_KEY) === '1';
} catch {
  /* storage blocked */
}
applySound(startMuted);
$('soundToggle').addEventListener('click', () => {
  sfx.initAudio();
  const m = !sfx.isMuted();
  applySound(m);
  try {
    localStorage.setItem(SOUND_KEY, m ? '1' : '0');
  } catch {
    /* storage blocked */
  }
});

// Fast-forward the rest of a shot.
function setFast(on) {
  G.fast = on;
  $('ffBtn').classList.toggle('on', on);
  $('ffBtn').setAttribute('aria-pressed', String(on));
}
$('ffBtn').addEventListener('click', () => G.state === 'moving' && setFast(!G.fast));

// 3D view: while aiming, drag sideways to turn; while watching the landing, drag to swivel the camera.
const view3d = $('view3d');
let turnPointer = null;
let turnX = 0;
let turnY = 0;
let swiveling = false;
view3d.addEventListener('pointerdown', (e) => {
  swiveling = shotView.mode === 'land' && G.state !== 'aim';
  if (G.state !== 'aim' && !swiveling) return;
  turnPointer = e.pointerId;
  turnX = e.clientX;
  turnY = e.clientY;
  view3d.setPointerCapture(e.pointerId);
});
view3d.addEventListener('pointermove', (e) => {
  if (e.pointerId !== turnPointer) return;
  if (swiveling) shotView.swivel(e.clientX - turnX, e.clientY - turnY);
  else if (G.state === 'aim') G.aim += (e.clientX - turnX) * 0.0035;
  turnX = e.clientX;
  turnY = e.clientY;
});
const endTurn = (e) => {
  if (e.pointerId !== turnPointer) return;
  turnPointer = null;
  if (!swiveling) frameShot();
  swiveling = false;
};
view3d.addEventListener('pointerup', endTurn);
view3d.addEventListener('pointercancel', endTurn);
$('mulligan').addEventListener('click', mulligan);

// Set-up: drag the club face for loft, the feet for stance. Double-tap either to reset.
function updateSetup() {
  hud.setSetup(G.club, G.loftAdj, G.stance);
  updateShotBtn();
  shotView.golfer.setStance(G.club.putter ? 0 : G.stance);
  $('setup').classList.toggle('disabled', !!G.club.putter);
}
function dragControl(el, onMove, onReset) {
  let id = null;
  let x0 = 0;
  let y0 = 0;
  let lastTap = 0;
  el.addEventListener('pointerdown', (e) => {
    if (G.state !== 'aim') return;
    id = e.pointerId;
    x0 = e.clientX;
    y0 = e.clientY;
    el.setPointerCapture(id);
    const now = performance.now();
    if (now - lastTap < 320) {
      onReset();
      updateSetup();
    }
    lastTap = now;
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    if (onMove(e.clientX - x0, e.clientY - y0)) {
      x0 = e.clientX;
      y0 = e.clientY;
      updateSetup();
    }
  });
  const end = (e) => e.pointerId === id && (id = null);
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}
// Loft: every 7 px of drag is half a degree (up adds loft).
dragControl(
  $('loftCtl'),
  (dx, dy) => {
    const steps = Math.trunc(-dy / 7);
    if (!steps) return false;
    G.loftAdj = clamp(G.loftAdj + steps * 0.5, G.club.minAdj ?? 0, G.club.maxAdj ?? 0);
    return true;
  },
  () => (G.loftAdj = 0)
);
// Stance: every 6 px of drag is a degree (right closes, left opens), up to 12°.
dragControl(
  $('stanceCtl'),
  (dx) => {
    const steps = Math.trunc(dx / 6);
    if (!steps) return false;
    G.stance = clamp(G.stance + steps, -12, 12);
    return true;
  },
  () => (G.stance = 0)
);

// Spin: drag the dot up for topspin (more roll), down for backspin (stops / spins back).
const spinBall = $('spinBall');
spinBall.style.backgroundImage = `url(${golfBallURL(160)})`;
let spinPointer = null;
const setSpinFrom = (e) => {
  const r = spinBall.getBoundingClientRect();
  G.spin = clamp(-(e.clientY - (r.top + r.height / 2)) / (r.height * 0.36), -1, 1);
  if (Math.abs(G.spin) < 0.08) G.spin = 0;
  hud.setSpin(G.spin);
  updateShotBtn();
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
  updateShotBtn();
});

// Quick shot menu.
function updateShotBtn() {
  const m = matchShot();
  if (!m || m.id !== G.shotChoice) G.shotChoice = null; // edited by hand: no longer a one-shot preset
  $('shotName').textContent = G.club.putter ? 'Putt' : m ? m.name : 'Custom';
  $('shotBtn').classList.toggle('disabled', !!G.club.putter && !isCompact());
  // the open options panel follows the club (a putter has no quick shots)
  if (isCompact() && document.body.classList.contains('opts-open')) {
    if (G.club.putter) closeShotMenu();
    else openShotMenu();
  }
}

// Compact layout (phones): the shot options live in a panel that opens from the Shot button.
const compactMQ = matchMedia('(max-width: 700px), (max-height: 520px)');
function isCompact() {
  return compactMQ.matches;
}
function setOpts(open) {
  document.body.classList.toggle('opts-open', open);
  if (open && !G.club.putter) openShotMenu();
  else closeShotMenu();
  $('shotBtn').setAttribute('aria-expanded', String(open));
}
function applyCompact() {
  document.body.classList.toggle('compact', isCompact());
  setOpts(false);
  if (G.club) updateShotBtn();
}
compactMQ.addEventListener('change', applyCompact);
function closeShotMenu() {
  $('shotMenu').classList.add('hidden');
  $('shotBtn').setAttribute('aria-expanded', 'false');
}
function openShotMenu() {
  const menu = $('shotMenu');
  const cur = matchShot();
  menu.innerHTML = '';
  for (const p of shotsFor(G.club)) {
    const b = document.createElement('button');
    b.className = 'shot-opt' + (cur === p ? ' on' : '');
    b.setAttribute('role', 'menuitemradio');
    b.setAttribute('aria-checked', String(cur === p));
    b.innerHTML = `<b>${p.name}</b><small>${p.note}</small>`;
    b.addEventListener('click', () => {
      applyShot(p);
      if (isCompact()) setOpts(false);
      else closeShotMenu();
    });
    menu.append(b);
  }
  menu.classList.remove('hidden');
  $('shotBtn').setAttribute('aria-expanded', 'true');
}
$('shotBtn').addEventListener('click', () => {
  if (G.state !== 'aim') return;
  if (isCompact()) return setOpts(!document.body.classList.contains('opts-open'));
  if (G.club.putter) return;
  if ($('shotMenu').classList.contains('hidden')) openShotMenu();
  else closeShotMenu();
});
document.addEventListener('pointerdown', (e) => {
  if (isCompact()) {
    if (document.body.classList.contains('opts-open') && !e.target.closest('#bottomLeft')) setOpts(false);
  } else if (!$('shotMenu').classList.contains('hidden') && !e.target.closest('#shotMenu, #shotBtn')) closeShotMenu();
});
applyCompact();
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
// While the title is up: hide the HUD and let the camera drift around the golfer on the tee.
const syncTitle = () => {
  const on = !$('title').classList.contains('hidden');
  document.body.classList.toggle('at-title', on);
  shotView.titleCam = on;
};
new MutationObserver(syncTitle).observe($('title'), { attributes: true, attributeFilter: ['class'] });
syncTitle();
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
// …and the golfer standing on its tee in 3D, for the title screen's backdrop.
shotView.setHole(G.hole, renderer.ground, renderer.noise);
G.lie = 'tee';
pickClub();
autoAim();
shotView.placeBall(G);
setView('3d');

// Handy for tuning from the browser console.
window.__golf = { G, pad, startHole, shotView, prepareShot, takeShot };

// The title framing depends on the menu height, which settles once the fonts arrive.
document.fonts?.ready.then(() => shotView.applyOffset());
