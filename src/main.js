import { HOLES, buildHole, buildRange, forgetHoles, surfaceAt, lieAt, LIE_NAMES, useCourse, currentCourse, COURSES, PLACES, about } from './course.js';
import { offerRecord, holeDone as bestHole, roundDone, bestsHTML, bestsTap, bestOf, clearBests } from './bests.js';
import { setUpAtlas, openAtlas, closeAtlas } from './atlas.js';
import { Renderer } from './render.js';
import { SwingPad, callName, shapeName, setDifficulty, setTouch, TOUCH, realism, mostPower, TUNING, METER, toneOf, TONES } from './swing.js';
import { SKILLS, PRESETS, HOT, padFor, reachFor, spinFor, scatterFor, spinLimit, strainOf, afterStrike, afterShot, practised, finished, grown, READS, shakes } from './skills.js';
import { GEAR, START, geared } from './gear.js';
import { STYLE } from './clubart.js';
import { skillsPanel, openPanel, panelOpen, syncPanel, tenseName } from './skillspanel.js';
import { coach, missed } from './coach.js';
import { PURE, notePure } from './pure.js';
import { showMe, showMeOpen, hideShowMe } from './showme.js';
import { Aimer } from './aim.js';
import { makeBag, openBag, bagOpen, syncBag } from './bag.js';
import { CLUBS, flightName, shapeFlight, createShot, advance, ballAt, shotLanding, prepareClubs, expectedCarry, powerToCarry, powerToPutt, puttRoll, PUTT_MAX, elevationLoss, bestPutt, GOLFER } from './shot.js';
import * as hud from './hud.js';
import * as sfx from './audio.js';
import { LANDS } from './lands.js';
import { GALLERY, REAL } from './crowd.js';
import { CrowdPlay, formOf } from './crowdplay.js';
import { momentOf, cupMoment, stakes } from './moment.js';
import { crowdSound } from './crowdsound.js';
import { clamp, lerp, dist, fwd, right, headingTo, rad } from './util.js';
import { ShotView, CUP_DEPTH, CUP_R, TIMES } from './view3d.js';
import { golferKind, GOLFERS, OUTFIT, outfit, builds, build } from './golfer.js';
import { SETTINGS, LEVELS, onPhone, onTablet } from './quality.js';
import { startMusic, setMusic, musicLevel, flourish } from './music.js';
import { buildTerrain } from './terrain.js';
import { LITE } from './lite.js';
import { visualsPanel, IDS as VIS_IDS } from './visuals.js';
import { PHYS, SURF, GRAV, YD } from './physics.js';
import { Tutorial } from './tutorial.js';
import { Guide } from './guide.js';
import { golfBallURL, playBall, ballColor } from './ballart.js';
import { Show } from './show.js';
import { Partner, layOut } from './partner.js';
import { PLAYERS, CUPS, cupAt, loadCup, saveCup, toPar } from './field.js';
import { setUp, pickOne, goTo, chosen, picked, board, face, standing, simTap, playStyle } from './tourney.js';
import { simHole } from './simulate.js';
import { CADDIES, RANKS, caddieOf, seasoned, advise, calmOf, cushion } from './caddies.js';
import { HAND, acrossOf, handed, sideLetter } from './hand.js';
import { asItFlies, greatOne, wideOne, before, cast, finishFor, onceDone } from './scenes.js';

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
  shape: 0, // the shot you've called: + a draw … 1, − a fade (see swing.js)
  placed: null, // how far off you've put the ring yourself (yards)
  wind: { mph: 0, angle: 0, vx: 0, vy: 0 },
  cam: { x: 0, y: 0, scale: 3 },
  camTarget: { x: 0, y: 0, scale: 3 },
  followBall: false,
  overview: false,
  userZoom: 1,
  mapZoom: 1, // the whole-hole map zoomed in (1 = the whole hole)
  mapCenter: null,
  trail: [],
  shot: null,
  landMark: null,
  timer: 0,
  after: null,
  sink: 1,
  mode: 'course', // 'course' | 'range'
  view: 'map', // '3d' = behind-the-golfer shot view, 'map' = overhead
  viewChangedAt: 0,
};
const show = new Show(shotView, G, CLUBS); // (what goes on behind the start screen)
// (your playing partner in the tournament, when it's his turn)
const partner = new Partner(shotView, G, CLUBS, {
  sfx,
  say: (s, n, club, left) => {
    const yd = left > 25 || s.lie !== 'green' ? `${Math.round(left)} y` : `${Math.max(1, Math.round(left * 3))} ft`;
    $('mateShot').textContent = `${['', '1st', '2nd', '3rd'][n] || n + 'th'} Shot · ${s.lie === 'green' ? 'Putt' : club.name} · ${yd}`;
  },
});

function setView(v) {
  if (G.view === v) return;
  G.view = v;
  document.body.classList.toggle('view-map', v === 'map');
  G.viewChangedAt = performance.now();
  document.body.classList.toggle('mode-3d', v === '3d');
  $('mapBtn').classList.toggle('on', v === 'map' && G.state === 'aim');
}

/** What the golfer should be doing right now, read from the swing pad. */
function swingState(now) {
  // A replay swings again: up to the top, down, and through.
  const R = G.replay;
  if (R) {
    const topB = R.data.topB ?? 1;
    // a good player's rhythm: back in about two and a half times the time it takes to come down
    const back = R.data.club.putter ? 0.8 : 0.85;
    const down = R.data.club.putter ? 0.4 : 0.34;
    if (R.t < -down) {
      const x = clamp((R.t + down + back) / back, 0, 1);
      return { stage: 'back', b: topB * (x * x * (3 - 2 * x)) };
    }
    if (R.t < 0) return { stage: 'down', topB, d: (R.t + down) / down, real: true };
    return { stage: 'through', t: R.t, topB, tD: R.data.tD };
  }
  if (G.tap) {
    // tapping one in: a little stroke of his own (see tapIn)
    const { t } = G.tap;
    const ease = (x) => x * x * (3 - 2 * x);
    if (t < TAP.back) return { stage: 'address' };
    if (t < TAP.down) return { stage: 'back', b: TAP.b * ease((t - TAP.back) / (TAP.down - TAP.back)) };
    if (!G.tap.hit) return { stage: 'down', topB: TAP.b, d: clamp((t - TAP.down) / (TAP.hit - TAP.down), 0, 1) ** 1.5, real: true };
    return { stage: 'through', t: t - TAP.hit, topB: TAP.b, tD: 0.2, tap: true };
  }
  const g = pad.geo;
  const lastS = pad.samples[pad.samples.length - 1];
  if (pad.phase === 'address') return { stage: 'address' };
  const k = strokeBy();
  if (pad.phase === 'back' && lastS) return { stage: 'back', b: clamp((lastS.y - g.ballY) / g.lmax, 0, 1.12) * k };
  if (pad.phase === 'down' && lastS) {
    const span = Math.max(1, pad.maxY - g.ballY);
    return { stage: 'down', topB: clamp(span / g.lmax, 0, 1.12) * k, d: clamp(1 - (lastS.y - g.ballY) / span, 0, 1) };
  }
  if (pad.impactAt && now - pad.impactAt < 6000) {
    return { stage: 'through', t: (now - pad.impactAt) / 1000, topB: pad.lastTopB * k, tD: pad.lastResult?.tD };
  }
  return { stage: 'address' };
}

const pad = new SwingPad($('pad'), {
  onSwing: takeShot,
  onWhiff: whiff,
  onMessage: (m) => hud.padHint(m),
  onSpin: (v, shape = 0) => {
    G.spin = clamp(v, -mostSpin(), mostSpin());
    setShape(shape);
    hud.setSpin(G.spin);
    updateShotBtn();
  },
  onSpinOpen: () => {
    pad.spinTip = false;
    try {
      localStorage.setItem('pureSwing.spinSeen', '1');
    } catch {
      /* private browsing */
    }
  },
  onAddress: () => {
    hud.swingSays(null);
    sfx.initAudio();
    hud.setMulligan(false);
  },
});

/**
 * Swing Tips: how each shot was struck, why it did what it did, and Show Me. On or off, as you like, on any level; till you've
 * said, they're off for a round on the two hardest (but there on the range and for a practice swing). Never in a tournament.
 */
const tipsWanted = () => G.tips ?? !['hard', 'expert', 'realism'].includes(TUNING.level);
const tipsOn = () => (G.tips == null && (G.mode === 'range' || !!G.prac)) || (!G.tourney && tipsWanted());
pad.telling = () => tipsOn();
/** Say how that swing went. shot: what the ball does (for how much it really bends, lie and all). */
function tell(r, shot) {
  G.said = null;
  hud.setWhy(null);
  if (r.tapIn || !tipsOn()) return hud.swingSays(null);
  const axis = shot?.launch?.axisDeg;
  const curve = axis == null || G.club.putter ? undefined : axis / (2.2 * (G.club.curveK || 1));
  const said = coach(r, { curve });
  G.said = { r, said, curve: curve ?? r.curveDeg };
  hud.swingSays(said, { ms: G.prac || G.quickFire || G.quick ? 12000 : 7000 });
  hud.setWhy(said);
}
/**
 * In the Zone: the ball looks huge and the club finds the line. G.zone: 'off'; 'earn' (three pure shots in a row, till you hit one
 * that isn't); 'on' (all the time). Never in a tournament.
 */
/** In a career (career/pages.js, loaded when it's first opened): its skills, clubs and clothes, in place of your own. */
let CR = null;
let myLevel = 'medium';
const inCareer = () => !!G.tourney?.career;
const zoneNow = () => (skillsNow() ? G.hot : !G.tourney && G.mode !== 'title' && (G.zone === 'on' || (G.zone === 'earn' && G.inZone)));
/** Your golfer's skills (skills.js), if you've got them switched on. Never in a tournament. */
const skillsNow = () => (inCareer() || (G.skills.on && !G.tourney)) && G.mode !== 'title';
/** …with what his clubs and ball add. */
const skilledWith = (club = G.club) => (inCareer() ? CR.skillsOf(CR.current(), club) : geared(G.skills.v, G.gear, club));
/** A chip, a pitch or out of the sand by the green (on the range: a wedge in his hands). */
const isShort = () => !!G.club && !G.club.putter && (G.mode === 'range' ? G.club.wedge : !!G.hole && distToPin() < 60);
/** How much of a stretch this set-up is for him: loft and stance each as a share of all there is. */
const strainNow = () => {
  const c = G.club;
  if (!skillsNow() || !c || c.putter) return null;
  return strainOf(skilledWith(), { loft: G.loftAdj / ((G.loftAdj < 0 ? c.minAdj : c.maxAdj) || 1), stance: G.stance / 12 });
};
const mostSpin = () => (skillsNow() ? spinLimit(skilledWith()) : 1);
/** The swing pad as it should be now: the level, whether you're in the zone, and your skills, confidence and set-up if they count. */
function syncZone() {
  if (G.conf >= HOT[0]) G.hot = true;
  else if (G.conf < HOT[1]) G.hot = false;
  const skilled = skillsNow();
  const on = zoneNow();
  const S = skilled && skilledWith();
  const short = isShort();
  const K = skilled ? padFor(S, G.conf, { putter: !!G.club?.putter, short, strain: strainNow()?.all || 0, zone: on }) : null;
  // (a career has its own difficulty)
  const level = inCareer() ? CR.current().level || 'realism' : myLevel;
  const grew = level === 'realism' && realism(CR.overallOf(CR.current()));
  if (grew) G.padKey = null;
  const key = level + on + JSON.stringify(K);
  if (key !== G.padKey) {
    G.padKey = key;
    const was = !!TUNING.zone;
    setDifficulty(level, on, K);
    pad.drawnAt = 0;
    if (on !== was) {
      document.body.classList.toggle('in-zone', on);
      if (on) hud.toast('In the Zone!', 'good', 1600);
    }
  }
  GOLFER.spin = skilled ? spinFor(S) : 1;
  GOLFER.scatter = skilled && short ? scatterFor(S) : 1;
  const reach = skilled ? CLUBS.map((c) => skilledWith(c).power).join() : '';
  if (reach !== G.reachKey) {
    G.reachKey = reach;
    GOLFER.reachFor = skilled ? (c) => reachFor(skilledWith(c)) : null;
    if (G.club && G.hole && G.state === 'aim') setClub(G.clubIdx); // (the distances he hits it, wherever they're shown)
  }
  if (Math.abs(G.spin) > mostSpin()) hud.setSpin((G.spin = Math.sign(G.spin) * mostSpin()));
  syncConf();
}
/** Your confidence, beside the practice swing: how full, and which way it's just gone. */
function syncConf() {
  const b = $('confBtn');
  b.style.setProperty('--at', G.conf + '%');
  b.title = `Confidence: ${Math.round(G.conf)}. Tap for your golfer’s skills`;
  b.dataset.how = G.hot ? 'hot' : G.conf < 35 ? 'low' : G.conf < 60 ? 'mid' : 'high';
  $('confNow').textContent = G.hot ? 'In the Zone' : Math.round(G.conf);
  syncPanel();
}
/** Confidence up or down (it shows on the pad from the next shot on). */
function feel(d) {
  if (!skillsNow() || !d) return;
  if (d < 0) d *= cushion(caddieNow());
  const was = G.conf;
  G.conf = clamp(G.conf + d, 0, 100);
  saveSkills();
  syncConf();
  const by = Math.round(G.conf - was);
  if (!by) return;
  const el = $('confBy');
  el.textContent = by > 0 ? `+${by}` : `−${-by}`;
  el.className = by > 0 ? 'up' : 'down';
  void el.offsetWidth;
  el.classList.add('show');
}
/** Practice makes better: a skill used well goes up a little (it says which, and its number each time that goes up). */
function improve(g) {
  if (!skillsNow() || !G.skills.grow || inCareer()) return; // (in a career they come slowly, from doing well)
  const up = [];
  for (const [id, by] of Object.entries(g)) {
    if (!(by > 0)) continue;
    const was = G.skills.v[id];
    const now = (G.skills.v[id] = grown(was, by * (G.mode === 'range' ? 0.6 : 1.2)));
    if (now > was) up.push([SKILLS.find((s) => s.id === id).name, Math.floor(now + 1e-6), Math.floor(now + 1e-6) > Math.floor(was + 1e-6)]);
  }
  if (!up.length) return;
  saveSkills();
  syncPanel();
  const el = $('grew');
  el.innerHTML = up.map(([n, v, whole]) => `<span${whole ? ' class="whole"' : ''}>▲ ${n}${whole ? ` ${v}` : ''}</span>`).join('');
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
}
/** What came of the shot, and what that does for you. */
function feelResult(what) {
  const s = G.shotStart;
  if (!skillsNow() || !s || G.shot?.tapIn || G.mode === 'range') return;
  const p = G.hole.pin;
  const it = { what, putt: !!G.shot?.putt, from: dist(s.x, s.y, p.x, p.y), left: distToPin(), under: G.hole.par - G.strokes, lie: G.lie, read: !!G.read };
  const d = afterShot(inCareer() ? skilledWith() : G.skills.v, it);
  feel(d);
  caddieWord(d);
  improve(finished({ ...it, short: it.from < 60 }));
}
const saveSkills = () => inCareer() || savePref('pureSwing.skills', JSON.stringify({ ...G.skills, conf: G.conf, gear: G.gear }));
function setZone(v) {
  G.zone = v;
  savePref('pureSwing.zone', v);
  G.streak = 0;
  G.inZone = false;
  syncZone();
}
/** Another shot hit: how the run of pure ones stands. */
function zoneCount(r) {
  if (r.tapIn) return;
  const pure = r.contactLabel === 'Pure';
  G.streak = pure ? (G.streak || 0) + 1 : 0;
  if (G.streak >= 3) G.inZone = true;
  else if (!pure) G.inZone = false;
}
function openShowMe() {
  if (!G.said) return;
  hud.swingSays(null);
  showMe(G.said.r, G.said.said, { curve: G.said.curve });
}
$('saysShow').addEventListener('click', openShowMe);
$('repShow').addEventListener('click', openShowMe);
$('saysClose').addEventListener('click', () => hud.swingSays(null));
$('repHush').addEventListener('click', () => hud.setWhy(null));
window.addEventListener('keydown', (e) => {
  if (!showMeOpen()) return;
  if (e.key === 'Escape') hideShowMe();
  if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') e.stopImmediatePropagation();
}, true);

// How far a full stroke of the putter rolls it: as little as suits the putt, so a short one's as long a stroke on the pad as a long
// one (or as you like: − and + under the pad).
const PUTT_FULL = [5, 10, 15, 25, 40, 60, 90]; // (feet)
const PUTT_MARKS = { 5: [1, 2, 3, 4, 5], 10: [2, 4, 6, 8, 10], 15: [3, 6, 9, 12, 15], 25: [5, 10, 15, 20, 25], 40: [10, 20, 30, 40], 60: [10, 20, 30, 45, 60], 90: [15, 30, 45, 60, 90] };
const puttFull = () => (G.club?.putter ? (G.puttFull || 90) / 3 : PUTT_MAX);
/** …and how big a stroke that is for him to make: a little one still looks it. */
const strokeBy = () => (G.club?.putter ? Math.sqrt(puttFull() / PUTT_MAX) : 1);
function fitPutt() {
  const ft = G.mode === 'range' || !G.hole?.pin ? 40 : Math.max(distToPin(), (shotRead()?.plays || 0) * 0.9) * 3;
  setPuttFull(PUTT_FULL.find((f) => f >= ft * 1.4) || 90);
}
function setPuttFull(ft) {
  G.puttFull = ft;
  $('pfScale').textContent = `${ft} ft`;
  $('pfLess').disabled = ft === PUTT_FULL[0];
  $('pfMore').disabled = ft === PUTT_FULL[PUTT_FULL.length - 1];
  pad.drawnAt = 0;
}
const stepPutt = (d) => setPuttFull(PUTT_FULL[clamp(PUTT_FULL.indexOf(G.puttFull) + d, 0, PUTT_FULL.length - 1)]);
$('pfLess').addEventListener('click', () => stepPutt(-1));
$('pfMore').addEventListener('click', () => stepPutt(1));
const lieMult = () => (G.club.putter ? 1 : expectedCarry(G.club, G.lie) / powerToCarry(G.club, 1));
pad.estimate = (p) =>
  G.club.putter
    ? feet(powerToPutt(Math.min(p, 1), puttFull()) * 3)
    : `${Math.round(powerToCarry(G.club, Math.min(p, mostPower())) * lieMult())} y`;
const feet = (ft) => `${ft < 10 && G.puttFull <= 15 ? ft.toFixed(1) : Math.round(ft)} ft`;
/** Round numbers of yards to mark down the side of the pad, for a club that goes `most`. */
function roundMarks(most) {
  const step = [5, 10, 20, 25, 50].find((s) => most / s <= 5.2) || 50;
  const out = [];
  for (let y = step; y < most - step * 0.3; y += step) out.push(y);
  return out;
}
const powerFor = (yd, most) => Math.pow(clamp(yd / most, 0.001, 9), 1 / 1.08);
/** The pin, on the pad: how hard a swing gets there, up or down hill. Past a full one it waits at the foot of it. */
pad.flag = () => {
  if (G.state !== 'aim') return G.flagWas; // (the ball's away: it stays as it was)
  return (G.flagWas = pinMark());
};
function pinMark() {
  if (!G.hole?.pin || G.mode === 'range') return null;
  const d = distToPin();
  if (G.club.putter) {
    // (how far it is; or once you've read it, how far it plays, up or down the hill)
    const y = G.read?.plays ?? d;
    return { p: Math.pow(y / puttFull(), 1 / 1.4), label: `${y * 3 < 10 ? +(y * 3).toFixed(1) : Math.round(y * 3)}` };
  }
  const most = expectedCarry(G.club, G.lie);
  return { p: powerFor(d + elevationLoss(G.club, pinUp()) * Math.min(1, d / Math.max(30, most)), most), label: `${Math.round(d)}` };
}
/** How much higher the pin is than the ball (yards). */
const pinUp = () => {
  const T = buildTerrain(G.hole);
  return T.heightAt(G.hole.pin.x, G.hole.pin.y) - T.heightAt(G.ball.x, G.ball.y);
};
pad.ticks = () =>
  G.club.putter
    ? PUTT_MARKS[G.puttFull || 90].map((ft) => ({ p: Math.min(1, Math.pow(ft / 3 / puttFull(), 1 / 1.4)), label: `${ft} ft` }))
    : [
        ...roundMarks(powerToCarry(G.club, 1) * lieMult()).map((y) => ({ p: Math.min(0.99, powerFor(y, powerToCarry(G.club, 1) * lieMult())), label: `${y}` })),
        { p: 1, label: `${Math.round(powerToCarry(G.club, 1) * lieMult())}` },
        ...(G.hole && G.aimPower < 0.97 ? [{ p: G.aimPower, label: `${Math.round(G.aimDist)}`, aim: true }] : []),
      ];

// ───────────────────────────── Flow ─────────────────────────────

/** Shared set-up for a hole or the range. */
/** While the scorecard is up, lay out the next hole's ground (the slow part of starting it), a piece at a time. */
function prefetchHole(i) {
  if (i >= HOLES.length) return;
  const course = HOLES[i];
  let h = null;
  const steps = [() => (h = buildHole(i)), () => h.world?.(0, 0), () => buildTerrain(h)];
  const next = () => {
    if (HOLES[i] !== course || (G.state !== 'done' && G.state !== 'holed' && !partner.on)) return; // (off somewhere else already)
    if (partner.on) return setTimeout(next, 500); // (not while he's still playing: it would hold him up)
    steps.shift()();
    if (steps.length) setTimeout(next, 60);
  };
  setTimeout(next, 700);
}

function loadHole(hole, maxWind, calm = 0) {
  show.stop();
  G.hole = hole;
  G.after = null;
  G.timer = 0;
  G.tap = null;
  renderer.setHole(hole);
  shotView.setHole(hole, renderer.ground, renderer.noise);
  G.strokes = 0;
  G.card = [];
  G.ball = { x: hole.tee.x, y: hole.tee.y - 1, z: 0 };
  G.prev = null;
  G.trail = [];
  G.landMark = null;
  G.sink = 1;
  G.cupDrop = 0;
  G.overview = false;
  setPin(false); // each hole starts with the flagstick in
  const mph = Math.round(calm + Math.random() * (maxWind - calm));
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

/** The overhead map becomes a photo of the 3D course (as soon as its trees are in). */
shotView.onForest = (looking = false) => {
  // (not behind the start screen, where nobody sees it: it would hold up everything that is seen)
  if (!looking && !$('title').classList.contains('hidden')) return;
  const gr = renderer.ground;
  const gh = renderer.greenHi;
  if (!gr || shotView.hole !== renderer.hole) return;
  const img = shotView.bakeMap(gr.x, gr.y, gr.w, gr.h, gr.S);
  if (img) renderer.setPhoto(img, shotView.bakeMap(gh.x, gh.y, gh.w, gh.h, gh.S));
};

/** How loud the gallery is. (They come a moment after the hole does.) */
function crowdSize() {
  const { gallery } = shotView;
  crowdSound.set(sfx.forCrowd(), G.state === 'title' || G.mode === 'range' ? 0 : gallery.loud);
}
function startHole(i) {
  if (partner.on) partner.end(true);
  G.rechargeAt = 0;
  G.qfPending = [];
  G.mode = 'course';
  G.holeIdx = i;
  G.autoHole = false;
  if (G.simming !== 'round') G.simming = false;
  forgetHoles(i);
  const hole = buildHole(i);
  G.replayData = null;
  const form = formOf(G.scores.slice(0, i), HOLES);
  G.moment = G.tourney ? cupMoment(G.tourney, HOLES, { won: cup.won, form }) : momentOf({ hole: i, holes: HOLES.length, form });
  // (the sort of day it is: whether the stands are up, and how they carry on here)
  const day = G.tourney?.career ? G.tourney : G.tourney ? cupAt(G.tourney) : {};
  shotView.bigDay = !!day.stands;
  shotView.gallery.tone = { hushed: 0.55, easy: 0.8, loud: 1.3, party: 1.6 }[day.tone] || 1;
  shotView.gallery.buzz = G.moment.size;
  crowd.set(G.moment);
  loadHole(hole, LANDS[hole.land]?.wind ?? 14, LANDS[hole.land]?.calm);
  hud.setHole(hole, HOLES.length);
  prepareShot();
  G.cam = { ...G.camTarget };
  if (G.tourney) mateTees(hole);
  caddieIn();
  hud.toast(`Hole ${hole.number} · Par ${hole.par}${G.tourney?.scores.length ? ` · ${standing(G.tourney, HOLES).text}` : ''}`, 'title', G.tourney ? 2400 : 1600);
  teeUp(i);
}

function startRange() {
  G.tourney = G.mate = null;
  G.mode = 'range';
  loadHole(buildRange(), 9);
  G.rangeSpot = { ...G.ball };
  G.rangeFresh = true;
  G.lastCarry = null;
  G.best = {};
  G.qfLog = [];
  G.qfPending = [];
  G.rechargeAt = 0;
  hud.setRange();
  prepareShot();
  G.cam = { ...G.camTarget };
  hud.toast('Driving range', 'title', 1400);
}

/** Range: tee up the next ball in the same spot. */
function nextBall() {
  hud.sayFar(null);
  G.ball = { ...G.rangeSpot };
  G.landMark = null;
  prepareShot();
}

/** They make room for the shot: where the ball is, the way he's aiming. */
function crowdParts() {
  const f = fwd(G.aim);
  G.parted = G.aim;
  // (not from behind the green: that's where they've come to be)
  // (they're where the golf is: round you, where it's going, and round the green)
  const { gallery } = shotView;
  if (G.hole.pin) {
    const left = distToPin();
    const on = Math.min(left * 0.85, G.club?.carry || 200);
    gallery.gather(left < 60 ? [[G.hole.pin.x, G.hole.pin.y, 0.85], [G.ball.x, G.ball.y, 0.15]] : [[G.ball.x + f.x * 13, G.ball.y + f.y * 13, 0.45], [G.hole.pin.x, G.hole.pin.y, 0.4], [G.ball.x + f.x * on, G.ball.y + f.y * on, 0.15]]);
  }
  gallery.part(G.ball.x, G.ball.y, f.x, f.y, G.hole.pin ? clamp(distToPin() - 6, 2, 60) : 60);
}
function prepareShot() {
  hushCaddie();
  if (G.replay) endReplay();
  endTeeUp();
  endPractice();
  G.tap = null;
  syncZone();
  $('replayBtn').classList.add('hidden');
  G.state = 'aim';
  G.shot = null;
  setFast(false);
  G.cupDrop = 0;
  G.followBall = false;
  G.trail = [];
  G.ball.z = 0;
  G.lie = lieAt(G.hole, G.ball.x, G.ball.y);
  G.placed = G.aimClub = null;
  openBag(false);
  if (G.mode !== 'range') setShape(0); // (each shot's called afresh)
  lessonNext();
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
  } else {
    if (G.lie === 'bunker' && distToPin() <= 38) {
      // by the green: open it up and splash it out
      G.shotChoice = 'splash';
      GOLFER.splash = true;
      setClub(CLUBS.findIndex((c) => c.id === 'SW'));
      applyShot(SHOTS[0]);
    } else pickClub();
    autoAim();
  }
  setRead(null);
  G.more = moreToIt();
  updateSlope();
  fitPutt();
  // (close enough to hole it: the pin's out to begin with. The menu puts it back)
  setPin(G.mode !== 'range' && !!G.club.putter && distToPin() * 3 <= 20);
  syncZone();
  pad.setEnabled(true);
  pad.trace = null; // (a new shot starts with a clean meter, not the last swing's stroke)
  pad.impactAt = 0;
  sfx.rolling(0);
  updateStatus();
  frameShot();
  crowdParts();
  shotView.placeBall(G);
  setView(G.overview ? 'map' : '3d');
}

/**
 * Quick shots: one tap sets loft, stance and spin for a type of shot.
 * loft is a function of the club (its own adjustment range), stance + = closed (draw), spin − = back.
 */
const SHOTS = [
  { id: 'splash', name: 'Splash', note: 'Open Face, Into the Sand', clubs: ['SW', 'LW'], sand: true, loft: (c) => Math.min(8, c.maxAdj), stance: -10, spin: -0.1 },
  { id: 'stock', name: 'Stock', note: 'Normal Shot', loft: () => 0, stance: 0, spin: 0 },
  { id: 'high', name: 'High', note: 'Up and Soft', clubs: ['DR', '2W', '3W', '5I', '6I', '7I', '8I', '9I'], loft: (c) => Math.min(4, c.maxAdj), stance: 0, spin: -0.2 },
  { id: 'stinger', name: 'Stinger', note: 'Low, Runs Out', clubs: ['DR', '2W', '3W', '5I'], loft: (c) => c.minAdj, stance: 0, spin: 0.3 },
  { id: 'punch', name: 'Punch', note: 'Under the Wind', clubs: ['5I', '6I', '7I', '8I', '9I', 'PW'], loft: () => -5, stance: 0, spin: 0 },
  { id: 'flop', name: 'Flop', note: 'Sky High, Stops', clubs: ['PW', 'SW', 'LW'], loft: (c) => c.maxAdj, stance: 0, spin: -0.4 },
  { id: 'check', name: 'Check', note: 'One Hop and Stop', clubs: ['9I', 'PW', 'SW', 'LW'], loft: () => 2, stance: 0, spin: -0.85 },
  { id: 'bump', name: 'Bump & Run', note: 'Low Chip, Rolls', clubs: ['8I', '9I', 'PW', 'SW'], loft: (c) => c.minAdj, stance: 0, spin: 0.5 },
];
const shotsFor = (club) => (club.putter ? [] : SHOTS.filter((p) => (!p.clubs || p.clubs.includes(club.id)) && (G.lie === 'bunker' && club.sand && G.mode !== 'range' ? p.sand || p.id === 'stock' : !p.sand)));
/** Is it a splash out of the sand? Everything that needs to know is told. */
function syncSplash() {
  const on = G.shotChoice === 'splash' && G.lie === 'bunker' && !!G.club?.sand;
  GOLFER.splash = pad.splash = on;
  shotView.golfer.splash = on;
}
const shotLoft = (p, club) => clamp(p.loft(club), club.minAdj ?? 0, club.maxAdj ?? 0);
const shotSpin = (p) => clamp(p.spin, -mostSpin(), mostSpin());
/** The quick shot the current set-up matches, or null (a custom set-up). */
function matchShot() {
  return shotsFor(G.club).find((p) => shotLoft(p, G.club) === G.loftAdj && p.stance === G.stance && Math.abs(shotSpin(p) - G.spin) < 0.01) || null;
}
function applyShot(p) {
  G.loftAdj = shotLoft(p, G.club);
  G.stance = p.stance;
  G.spin = shotSpin(p);
  G.shotChoice = p.id === 'stock' ? null : p.id;
  hud.setSpin(G.spin);
  updateSetup();
  if (p.sand || G.lie === 'bunker') {
    hud.setClub(G.club, expectedCarry(G.club, G.lie));
    updateAimDist();
  }
}

/** Beside the club's name under the pad: what sort of shot it's set up for, if it's not a plain one. */
function syncFoot() {
  const m = matchShot();
  $('pfShot').textContent = G.club?.putter ? '' : [G.shape ? callName(G.shape) : '', !m ? 'Custom' : m.id === 'stock' ? '' : m.name].filter(Boolean).join(' · ');
}
/** Call the shot: + a draw … 1, − a fade, 0 straight. */
function setShape(v) {
  G.shape = pad.shape = v;
  if (G.club) syncFoot();
  pad.drawnAt = 0;
  shotView.golfer.setStance(stanceSeen());
}
/** How his feet are set, as you see them: as you've set them, and turned a bit for the shot you've called. */
const stanceSeen = () => (G.club?.putter ? 0 : clamp(G.stance + G.shape * 7, -15, 15));

/** What the set-up does to a swing: an open stance swings out-to-in (fades), a closed one in-to-out (draws). Its loft, in degrees. */
function setUpFor(r) {
  const loft = G.club.putter ? 0 : G.loftAdj;
  r.loftAdj = loft;
  r.loft = G.club.loft + loft;
  r.flight = flightName(G.club, loft);
  r.stance = G.club.putter ? 0 : G.stance;
  if (r.stance && !r.shank && !r.splash) {
    r.path += r.stancePath = r.stance * 0.5;
    r.curveDeg += r.stanceCurve = -r.stance * 0.4;
    r.startDeg += r.stance * 0.15;
    r.shape = shapeName(r);
  }
  updateSlope();
  return loft;
}
/** The shot as it's been called, if it all goes to plan. */
const asCalled = () => shapeFlight({ club: G.club, shape: G.shape, spin: G.spin, loft: G.loftAdj, stance: G.stance });
// (a called draw or fade sets off to one side of where it's aimed, by as much as it'll bend back)
const struck = (r, loft) => createShot({ ball: G.ball, aim: G.aim + (G.club.putter || r.tapIn || !G.shape ? 0 : asCalled().lead), club: G.club, lie: G.lie, spin: G.club.putter ? 0 : G.spin, wind: G.wind, swing: r, hole: G.hole, loft, slope: G.lie === 'tee' ? null : G.slope, pinIn: !G.pinOut, tapIn: !!r.tapIn });

/** For the sand it throws up: how far behind the ball it went in, and how the ball's going. */
const sandOf = (r, s) => (r.splash ? { entry: r.entry, ball: { mph: s.launch.ballMph, up: s.launch.launchDeg } } : {});

function takeShot(r) {
  if (G.state !== 'aim') return;
  endTeeUp();
  if (r.putter && !r.tapIn) r.full = puttFull();
  if (G.prac && !r.tapIn) return practiceHit(r);
  endPractice();
  navigator.vibrate?.(r.contact >= 0.9 ? 12 : 35);
  G.prev = { x: G.ball.x, y: G.ball.y, strokes: G.strokes, conf: G.conf };
  if (skillsNow()) G.skilled = true;
  (G.card = G.card.filter((q) => q.n < G.strokes)).push({ n: G.strokes, lie: G.lie, putt: !!r.putter || !!r.tapIn, x: G.ball.x, y: G.ball.y }); // (a mulligan takes one back off it)
  G.strokes++;
  G.lastHit = r;
  G.shot = struck(r, setUpFor(r));
  G.shot.tapIn = !!r.tapIn;
  G.shot.tone = toneOf(r);
  if (pad.byItself) G.shot.auto = G.autoHole = G.autoRound = true; // (simulated: it doesn't go on your records)
  if (r.pure && !pad.byItself && !G.guided) {
    r.pure.best = notePure(r.pure.score, G.holeIdx * 100 + G.strokes);
    if (r.pure.score >= 100) setTimeout(() => hud.toast('Perfect Pure Swing!', 'good', 2200), 900);
  }
  paintTracer(G.shot.tone);
  tell(r, G.shot);
  lessonSwing(r);
  zoneCount(r);
  if (!r.tapIn && !G.guided) {
    improve(practised(r, { short: isShort(), strain: strainNow()?.all, spin: G.spin, conf: G.conf }));
    feel(afterStrike(inCareer() ? skilledWith() : G.skills.v, r));
  }
  sfx.impact(r.contact, G.club, G.shot.launch.ballMph, { lie: G.lie, label: r.contactLabel, rollMph: G.shot.launch.rollMph });
  if (G.mode !== 'range') crowdSees(r);
  shotView.impactFx({ x: G.ball.x, y: G.ball.y, aim: G.aim, lie: G.lie, club: G.club, label: r.contactLabel, path: r.path, power: r.power, ...sandOf(r, G.shot) });
  if (G.shot.phase === 'flight') sfx.flight(G.shot.launch.ballMph, G.shot.T);
  if (G.mode === 'range' && G.quickFire && !G.club.putter) return quickShot(r);
  G.shotStart = { x: G.ball.x, y: G.ball.y, aim: G.aim, lie: G.lie };
  G.carry = null;
  G.state = 'moving';
  G.overview = false;
  G.trail = [{ x: G.ball.x, y: G.ball.y }];
  pad.setEnabled(false);
  setOpts(false);
  hud.showReport(r, `${G.mode === 'range' ? 'Ball' : 'Shot'} ${G.strokes} · ${G.club.name}`, G.shot.launch, G.shot, G.club, { lie: G.lie, pin: G.mode === 'range' ? null : G.hole.pin });
  hud.setMulligan(G.mode !== 'range');
  $('replayBtn').classList.remove('hidden');
  updateStatus();
  if (G.shot.phase === 'flight') {
    const end = shotLanding(G.shot);
    fitCamera([[G.ball.x, G.ball.y], [end.x, end.y]], 25);
  }
  G.followBall = true;
  // Watch the start of the flight from behind the golfer, then cut to a camera by the landing spot.
  // Putts and short pitches stay behind the golfer the whole way.
  shotView.startShot(!!G.tap);
  G.shotClock = 0;
  G.camPlan = camPlan(G.shot, G.ballCam, false);
  G.shot.brink = G.tap || G.quick || G.mode === 'range' ? null : brink(G.shot);
  directFlight(r);
  setReading(false);
  if (!r.tapIn) G.replayData = {
    shot: G.shot,
    phase0: G.shot.phase,
    ball: { x: G.ball.x, y: G.ball.y },
    aim: G.aim,
    lie: G.lie,
    club: G.club,
    clubIdx: G.clubIdx,
    contact: r.contact,
    label: r.contactLabel,
    sand: sandOf(r, G.shot),
    path: r.path,
    power: r.power,
    topB: pad.lastTopB * strokeBy(),
    tD: pad.lastResult?.tD,
  };
  setFast(false);
  G.cam = { ...G.camTarget, x: G.ball.x, y: G.ball.y };
}

/** In the hole, and still moving: rattling about down there till it lies still (it's all in the shot's own path: see meetCup in physics.js). */
function dropInCup(dt, c = G.cup) {
  if (!c) return;
  c.t += dt;
  const q = ballAt(c.sim, c.t, c.i);
  c.i = q.i;
  G.ball.x = q.x;
  G.ball.y = q.y;
  G.cupDrop = Math.min(0, q.z);
}
function startCupDrop() {
  const s = G.shot;
  G.cupDrop = Math.min(0, s.z || 0);
  return { sim: s.sim, t: s.t, i: 0 };
}
/**
 * A putt worth getting down on your knees for: a long one that's going to be right at the hole, or any that touches the edge. When it gets there, and
 * for how long (the whole of it's worked out as it's hit). Nothing's given away: a near miss gets the same as one that drops.
 */
function brink(shot) {
  const { t, x, y, rim } = shot.sim;
  const pin = G.hole.pin;
  const from = dist(x[0], y[0], pin.x, pin.y);
  if (!shot.putt || shot.tapIn || from < 1.6) return null;
  let near = 0;
  let d = Infinity;
  for (let i = 0; i < t.length; i++) {
    const q = dist(x[i], y[i], pin.x, pin.y);
    if (q < d - 1e-6) [d, near] = [q, i];
  }
  if (rim) near = Math.max(1, t.findIndex((v) => v >= rim.t));
  if (!(rim ? from >= 2.6 || rim.round > 0.9 || !rim.holed : from >= 3.6 && d < 0.32)) return null;
  // (the way it's going as it gets there)
  let k = near;
  while (k > 0 && dist(x[k], y[k], x[near], y[near]) < 0.4) k--;
  const l = dist(x[k], y[k], x[near], y[near]) || 1;
  return { t: t[near], end: rim ? rim.end : t[near] + 0.25, dir: { x: (x[near] - x[k]) / l, y: (y[near] - y[k]) / l }, side: (x[near] - pin.x) * (y[near] - y[k]) - (y[near] - pin.y) * (x[near] - x[k]) > 0 ? -1 : 1 };
}
/** How fast time goes just now: slower as a big one gets to the hole. */
function slowly(s) {
  const B = s?.brink;
  if (!B || G.fast || G.hurry || G.closeUp === false) return 1;
  const t = s.t;
  const ease = (v) => clamp(v, 0, 1) ** 2 * (3 - 2 * clamp(v, 0, 1));
  return 1 - 0.68 * Math.min(ease((t - B.t + 0.55) / 0.4), ease((B.end + 0.22 - t) / 0.2));
}

/** The swing missed the ball: it counts (like real golf), but the ball doesn't move. */
function whiff(miss) {
  if (G.state !== 'aim') return;
  if (G.prac) return practiceHit(null, miss);
  if (miss) tell(miss);
  G.streak = 0;
  G.lastHit = null;
  G.inZone = false;
  feel(afterStrike(inCareer() ? skilledWith() : G.skills.v, { whiff: true }));
  setTimeout(syncZone, 600);
  sfx.swoosh();
  navigator.vibrate?.([20, 40, 20]);
  G.strokes++;
  updateStatus();
  hud.toast(G.mode === 'range' ? 'Whiff!' : 'Whiff! · +1', 'bad', 1400);
  hud.padHint('Missed the ball — swing back up through the middle of it');
}

/** How often the camera turns to the golfer for a moment (the menu lists these). */
const SCENES = { all: ['Every Shot', 1], lots: ['Often', 0.8], some: ['Sometimes', 0.45], off: ['Off', 0] };

/** The gallery sees it go. */
function crowdSees(r) {
  const { shot, hole } = G;
  const { x, y, events } = shot.sim;
  const n = x.length - 1;
  const lost = events.find((e) => e.type === 'water' || e.type === 'ob');
  crowd.struck({
    putt: !!shot.putt, T: shot.phase === 'flight' ? shot.T : 0, contact: r.contact, tee: G.lie === 'tee', par: hole.par, reach: G.club.carry, at: { x: x[0], y: y[0] },
    from: dist(x[0], y[0], hole.pin.x, hole.pin.y), left: dist(x[n], y[n], hole.pin.x, hole.pin.y), went: dist(x[0], y[0], x[n], y[n]), end: lost ? lost.type : lieAt(hole, x[n], y[n]),
  });
}
/** What this shot came to, for the gallery (missed: it's not gone in). */
const crowdNote = (missed = false) => ({
  ...(G.tourney && stakes(G.tourney, HOLES, G.strokes, missed)),
  putt: !!G.shot.putt, from: dist(G.shotStart.x, G.shotStart.y, G.hole.pin.x, G.hole.pin.y), left: distToPin(), lie: G.lie, strokes: G.strokes, over: G.strokes - G.hole.par, at: { x: G.ball.x, y: G.ball.y },
});

/**
 * As a full shot leaves (its whole flight's worked out already): what he does as he watches it go, and whether the
 * camera stays with him to see it, cutting away in time for the landing.
 */
function directFlight(r) {
  const shot = G.shot;
  G.scene = G.did = null;
  if (!shotView.golfer.shown) return;
  if (shot.tapIn) return; // (his putter stops just past where the ball was, and stays there: see swingState)
  const { x, y, events } = shot.sim;
  const n = x.length - 1;
  // (however else he takes it, he finishes his swing: a putt's, a chip's or a full one)
  if (!r.shank) shotView.golfer.react(finishFor({ putt: shot.putt, back: pad.lastTopB ?? r.power, went: dist(x[0], y[0], x[n], y[n]) }));
  if (G.mode === 'range' || shot.putt || shot.phase !== 'flight' || shot.T < 2 || G.view !== '3d') return;
  const lost = events.find((e) => e.type === 'water' || e.type === 'ob');
  const pin = G.hole.pin;
  const from = dist(x[0], y[0], pin.x, pin.y);
  // (wide of the flag, if that's in reach; if not, of where he was aiming)
  const side = right(from < G.club.carry * 1.25 ? headingTo(x[0], y[0], pin.x, pin.y) : G.aim);
  const how = {
    end: lost ? lost.type : lieAt(G.hole, x[n], y[n]),
    off: (x[n] - x[0]) * side.x + (y[n] - y[0]) * side.y,
    from, left: dist(x[n], y[n], pin.x, pin.y), went: dist(x[0], y[0], x[n], y[n]), reach: G.club.carry, tee: G.lie === 'tee', par: G.hole.par, contact: r.contact,
  };
  const scene = asItFlies({
    ...how,
    great: greatOne(how),
    wide: wideOne(how),
    T: shot.T,
    always: G.scenes === 'all', // (whatever camera's been picked)
    often: ['variety', 'classic', 'golfer'].includes(G.ballCam) ? SCENES[G.scenes][1] * 0.9 : 0,
  });
  if (!scene) return;
  if (shotView.golfer.react(scene.act)) G.did = scene.act; // (he does it all the same, for whatever sees him)
  if (scene.watch) watchHim(scene, 0.42);
}
/** Stay with the golfer from `at` (seconds after impact), then away to see it land. */
function watchHim(scene, at) {
  const T = G.shot.T;
  const pm = G.camPlan.find((c) => c.mode.startsWith('pin'));
  let away = pm || { mode: G.ballCam === 'golfer' ? 'flight' : 'land', at: Math.max(at + 2.5, T - 1.7) };
  if (scene.act === 'pickup') away = { ...away, at: Math.max(away.at, Math.min(T - 0.8, 4.7)) }; // (till he's up again, tee in hand)
  G.scene = scene;
  G.camPlan = [{ mode: 'him', at }, away];
}
/** With the summary off: how far that went, by the ball, for a moment before the next shot. */
function sayFar() {
  const s = G.shot;
  if (!G.quick || s.tapIn || G.hurry === 'hole') return;
  const total = dist(G.shotStart.x, G.shotStart.y, G.ball.x, G.ball.y);
  const at = G.view === '3d' && !shotView.onGolfer ? shotView.onScreen(shotView.ball.position) : null;
  hud.sayFar(Math.round(s.putt ? total * 3 : total), s.putt ? 'ft' : total === 1 ? 'yard' : 'yards', { at, pure: G.lastHit?.pure });
  G.timer = Math.max(G.timer, 1.7);
}
/** How he takes it once it's done, if there's anything to take: a scene, or null. */
function sceneFor(ev) {
  const s = G.shot;
  const r = G.replayData;
  if (!r || s.tapIn || G.quickFire || G.mode === 'range' || G.scenes === 'off') return null;
  const pin = G.hole.pin;
  return onceDone({
    ev,
    putt: !!s.putt,
    from: dist(G.shotStart.x, G.shotStart.y, pin.x, pin.y),
    left: dist(G.ball.x, G.ball.y, pin.x, pin.y),
    went: dist(G.shotStart.x, G.shotStart.y, G.ball.x, G.ball.y),
    lie: G.lie,
    was: r.lie,
    contact: r.contact,
    power: r.power,
    reach: G.club.carry,
    strokes: G.strokes,
    par: G.hole.par,
    over: G.strokes - G.hole.par,
    lip: s.sim.events.some((e) => e.type === 'lip'),
    sour: !!G.scene && ['spin', 'turn', 'despair'].includes(G.did),
    picked: G.did === 'pickup',
    often: SCENES[G.scenes][1],
    always: G.scenes === 'all',
  });
}
/** …shown a beat after the ball's done, with the result card beside him once you've had a look. */
function showScene(ev, after) {
  if (G.quick) after += 900; // (time to read how far it went)
  const scene = G.hurry && ev === 'rest' ? null : sceneFor(ev); // (in a hurry: straight on)
  if (!scene) return;
  const shot = G.shot;
  if (!G.quick) hud.holdResult(after + 1300);
  if (G.quick) G.timer = Math.max(G.timer, after / 1000 + 2.8); // (with no card to wait for, time to see it)
  setTimeout(() => {
    if (G.shot === shot && !G.replay && G.view === '3d' && (G.state === 'settle' || G.state === 'holed')) shotView.cutToGolfer(scene);
  }, after);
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
      if (!G.hurry) sfx.land(surf, s.lastEvent?.speed ?? 10);
      if (surf === 'bunker') shotView.sandLandFx(s.landX, s.landY, s.lastEvent?.speed ?? 10);
      if (surf === 'green' && s.lastEvent?.back != null) G.mark = shotView.pitch({ ...s.lastEvent, x: s.landX, y: s.landY }) && { x: s.landX, y: s.landY, deep: shotView.pitched.M.deep };
      if (G.mode !== 'range') crowd.landed({ x: s.landX, y: s.landY });
      G.landMark = { x: s.landX, y: s.landY, t: now };
      G.carry = dist(G.shotStart.x, G.shotStart.y, s.landX, s.landY);
      break;
    }
    case 'bounce':
      if (!G.hurry) sfx.land(s.lastEvent.surface, s.lastEvent.speed);
      if (s.lastEvent.surface === 'bunker') shotView.sandLandFx(G.ball.x, G.ball.y, s.lastEvent.speed);
      break;
    case 'rock':
      sfx.rock(s.lastEvent.speed);
      break;
    case 'rim':
      // (on its way in, by way of the edge)
      sfx.lip();
      break;
    case 'lip':
      if (G.mode !== 'range') crowd.lip({ ...G.ball });
      hud.toast('Lipped Out!', 'warn');
      break;
    case 'water':
      sfx.splash();
      shotView.waterFx(s.sim);
      penalty('Water Hazard');
      feelResult('lost');
      crowd.lost({ ...G.ball });
      showScene(ev, 1200);
      break;
    case 'ob':
      penalty('Out of Bounds');
      feelResult('lost');
      crowd.lost({ ...G.ball });
      showScene(ev, 1000);
      break;
    case 'holed': {
      sfx.cup();
      if (G.mode === 'range') {
        setTimeout(sfx.chime, 250);
        hud.toast('In the Hole!', 'good', 1800);
        rangeResult({ banner: 'Holed It!' });
        break;
      }
      feelResult('holed');
      G.state = 'holed';
      G.followBall = false;
      G.timer = 1.8;
      G.cup = startCupDrop();
      const name = hud.scoreName(G.strokes, G.hole.par);
      crowd.holed(crowdNote());
      if (G.strokes <= G.hole.par - 1 && !shotView.gallery.on) setTimeout(sfx.chime, 250);
      hud.toast(name, G.strokes < G.hole.par ? 'good' : '', 2200);
      hud.setMulligan(false);
      if (s.tapIn) {
        // (nothing to report: he takes his ball out, and on we go)
        G.timer = 1.1;
        if (G.tap && G.scenes !== 'off' && (G.scenes === 'all' || Math.random() < 0.6)) {
          G.timer = 3.1;
          const { tap } = G;
          setTimeout(() => G.tap === tap && G.state === 'holed' && G.timer > 1.5 && shotView.cutToGolfer({ act: 'fetch', views: ['side', 'quarter', 'front'] }), 750);
        }
      } else {
        noteRecords(true);
        hud.showResult({
        banner: `In the Hole! · ${name}`,
        outcome: [...shotOutcome(), ['Strokes', G.strokes]],
        next: 'Continue',
        delay: 1700,
        });
        showScene(ev, 1000);
      }
      G.after = () => {
        G.scores[G.holeIdx] = G.strokes;
        G.state = 'done';
        if (!G.autoHole && !G.tourney?.career) bestHole(G.strokes, G.hole.par, currentCourse());
        // a whole round played: onto your best rounds, if it's good enough
        if (G.holeIdx === HOLES.length - 1 && HOLES.every((_, i) => G.scores[i] != null)) {
          const score = G.scores.reduce((a, b) => a + b, 0);
          const par = HOLES.reduce((a, h) => a + h.par, 0);
          const place = G.skilled || G.autoRound || G.tourney?.sim?.length ? 0 : roundDone(currentCourse(), score, par); // (not with the skills on: they'd make it another game)
          if (place === 1) setTimeout(() => hud.toast('New Best Round!', 'good', 3000), 600);
          else if (place) setTimeout(() => hud.toast(`Your #${place} best round`, 'good', 2600), 600);
        }
        prefetchHole(G.holeIdx + 1);
        if (G.tourney) return cupHoled();
        hud.showHoleDone({ hole: G.hole, strokes: G.strokes, scores: G.scores, holes: HOLES, last: G.holeIdx === HOLES.length - 1, single: !!G.single });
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
      noteRecords(false);
      feelResult('rest');
      if (!s.tapIn) crowd.rest(crowdNote(true));
      const toPin = distToPin();
      const onGreen = surf === 'green' || surf === 'fringe';
      if (G.hurry && !G.quick) {
        // (skipped to the end: how it came out in a word, and on to the next one)
        hud.setQuickResults(true);
        hud.toast(s.putt ? `${feet(toPin * 3)} Left` : `${Math.round(dist(G.shotStart.x, G.shotStart.y, G.ball.x, G.ball.y))} y · ${LIE_NAMES[G.lie]}`, '', 1900);
      }
      hud.showResult({
        outcome: [
          ...shotOutcome(),
          ['Lie', LIE_NAMES[lieAt(G.hole, G.ball.x, G.ball.y)]],
          ['To Pin', onGreen ? Math.round(toPin * 3) : Math.round(toPin), onGreen ? 'ft' : 'y'],
        ],
      });
      hud.setQuickResults(G.quick);
      G.state = 'settle';
      G.timer = 0.9;
      G.after = nextShot;
      sayFar();
      showScene(ev, 900);
      // stopped inside two feet: tap it in straight from the card
      $('repTap').classList.toggle('hidden', !(G.lie === 'green' && toPin < TAP_IN));
      break;
    }
  }
}

// ───────────────────────────── Ball cam + replays ─────────────────────────────

/** The cameras a shot can be watched from (the menu lists these). */
const CAMS = {
  variety: 'Variety',
  classic: 'Classic',
  golfer: 'Behind the Golfer',
  chase: 'Chase',
  chaseHigh: 'High Chase',
  chaseLow: 'Low Chase',
  pov: 'Ball View (inside the ball)',
  side: 'Side View',
  target: 'From the Target',
  hole: 'Behind the Hole',
  cup: 'From the Cup',
};
const CUT_NAMES = { pinBack: 'At the Flag', pinSide: 'Greenside', golfer: 'Down the Line', flight: 'Down the Line', land: 'Landing Cam', chase: 'Chase Cam', chaseHigh: 'High Chase', chaseLow: 'Low Chase', pov: 'Ball View', side: 'Side View', target: 'From the Target', hole: 'Behind the Hole', cup: 'From the Cup' };

const pick = (a) => a[Math.floor(Math.random() * a.length)];
function shotInfo(shot) {
  const land = shotLanding(shot);
  const carry = dist(shot.sim.x[0], shot.sim.y[0], land.x, land.y);
  return { T: shot.T, near: dist(land.x, land.y, G.hole.pin.x, G.hole.pin.y) < 45, short: carry < 55 || shot.T < 2.4 };
}
/** A camera that doesn't suit this shot gives way to one that does. */
function fitCam(name, info) {
  if ((name === 'hole' || name === 'cup') && !info.near) return 'target';
  if (name === 'pov' && info.T < 1.2) return 'chaseLow';
  return name;
}

/**
 * A shot finishing close to a flag gets its moment: the camera cuts down to the green while the
 * ball is still coming in, and watches it arrive (behind the flag for one that goes in or goes right
 * over it; from beside the green for one that stops close). Null for any other shot.
 * (The whole flight and roll are worked out at impact, so this is known before the ball lands.)
 */
function pinMoment(shot, replay) {
  const { t, x, y, z, events, landT } = shot.sim;
  const n = x.length - 1;
  // the flag it's heading for (on the range, whichever target it comes closest to)
  let pin = null;
  let dmin = Infinity;
  let tMin = 0;
  for (const fl of G.hole.flags || [G.hole.pin]) {
    for (let i = 0; i <= n; i++) {
      if (z[i] > 0.6) continue; // (flying high over a flag doesn't count: on or near the ground)
      const d = dist(x[i], y[i], fl.x, fl.y);
      if (d < dmin) {
        dmin = d;
        tMin = t[i];
        pin = fl;
      }
    }
  }
  if (!pin || dist(x[0], y[0], pin.x, pin.y) < 10) return null; // a little chip: the usual cameras suit it
  const holed = events.some((e) => e.type === 'holed');
  const lip = events.some((e) => e.type === 'lip');
  const dEnd = dist(x[n], y[n], pin.x, pin.y);
  if (!(holed || lip || dEnd < 5 || dmin < 2)) return null;
  shot.pinFocus = pin;
  // cut as the ball starts coming down, so it drops in towards the flag on screen
  const at = Math.max(0.35, Math.min(landT ?? tMin, tMin) - 1.2);
  const mode = holed || dmin < 0.6 ? (replay && Math.random() < 0.4 ? 'cup' : 'pinBack') : 'pinSide';
  return { mode, at };
}

/**
 * Which cameras a shot is watched from, as a list of cuts: { at: seconds after impact, mode }.
 * Variety mixes them up; a replay's second look cuts between several. Any style but Behind the
 * Golfer hands over to the flag when the shot is finishing close to one.
 */
function camPlan(shot, style, replay) {
  const cuts = camPlanBase(shot, style, replay);
  if (shot.putt || style === 'golfer' || !(shot.T > 0.3)) return cuts;
  const pm = pinMoment(shot, replay);
  if (!pm) return cuts;
  return [...cuts.filter((c) => c.at < pm.at - 0.25 && !['hole', 'cup', 'land', 'target'].includes(c.mode)), pm];
}

function camPlanBase(shot, style, replay) {
  const info = shotInfo(shot);
  const T = info.T;
  const plan = (cuts) => cuts.map(([mode, at]) => ({ mode: fitCam(mode, info), at }));
  if (shot.putt) {
    // Live putts keep the putting camera; replays can watch from the hole.
    if (!replay) return [];
    if (style === 'variety') return [{ mode: pick(['cup', 'hole', 'cup']), at: 0 }];
    return ['cup', 'hole', 'side'].includes(style) ? [{ mode: style, at: 0 }] : [];
  }
  if (!(shot.T > 0.3)) return [];
  const landAt = clamp(T * 0.45, 0.7, 2.6);
  const finish = info.near ? pick(['hole', 'land', 'cup']) : pick(['land', 'target']);
  if (style === 'variety') {
    let opts;
    if (info.short) {
      opts = replay
        ? [[['side', 0], ['hole', T * 0.45]], [['chaseLow', 0], ['cup', T * 0.6]], [['hole', 0]], [['side', 0], ['cup', T * 0.7]], [['chase', 0], ['hole', T * 0.5]]]
        : [[['hole', T * 0.35]], [['side', 0.25]], [['cup', T * 0.45]], [['land', T * 0.4]], [['chaseLow', 0.25]]];
    } else {
      opts = replay
        ? [
            [['chase', 0], ['pov', T * 0.25], [finish, T * 0.72]],
            [['chaseLow', 0], ['side', T * 0.3], [finish, T * 0.75]],
            [['chaseHigh', 0], ['pov', T * 0.3], ['side', T * 0.62]],
            [['pov', 0], ['target', T * 0.55]],
            [['side', 0], ['chase', T * 0.35], [finish, T * 0.75]],
          ]
        : [[['land', landAt]], [['chase', 0.6]], [['chaseHigh', 0.6]], [['chaseLow', 0.5], [finish, T * 0.7]], [['pov', 0.45], [finish, T * 0.75]], [['side', 0.4]], [['target', 0.6]]];
    }
    // not the same look twice running
    let i = Math.floor(Math.random() * opts.length);
    if (i === G.lastLook) i = (i + 1) % opts.length;
    G.lastLook = i;
    return plan(opts[i]);
  }
  if (style === 'golfer') return [];
  if (style === 'classic') return T > 1.2 ? [{ mode: 'land', at: landAt }] : [];
  return plan([[style, replay ? 0 : style.startsWith('chase') || style === 'pov' ? 0.15 : 0.35]]);
}
function runCamPlan(t) {
  while (G.camPlan?.length && t >= G.camPlan[0].at) {
    const { mode } = G.camPlan.shift();
    if (mode === 'him') {
      if (!shotView.cutToGolfer(G.scene, true, t)) G.camPlan = camPlan(G.shot, G.ballCam, false).filter((c) => c.at > t); // (no good view: as usual)
    } else shotView.cut(mode, G);
    if (G.replay) $('replayCam').textContent = CUT_NAMES[mode] || '';
  }
}


/**
 * Cinematic replay of the last shot: first the original look from behind the golfer with the
 * tracer, then again from the ball cam (Variety cuts between chase, ball view and the landing).
 */
function startReplay() {
  const d = G.replayData;
  if (!d || G.replay || !['settle', 'holed', 'aim'].includes(G.state)) return;
  setReading(false);
  const cardOpen = hud.reportOpen();
  hud.hideReport();
  G.replay = {
    data: d,
    cardOpen,
    view: G.view,
    saved: { ball: { ...G.ball }, state: G.state, lie: G.lie, shot: G.shot, club: G.club, followBall: G.followBall, cupDrop: G.cupDrop, sink: G.sink, camPlan: G.camPlan },
    pass: 1,
    twoPass: camPlan(d.shot, G.replayCam, true).length > 0,
    t: -2, // time for the camera to get back to him before he starts
    after: 0,
  };
  document.body.classList.add('replaying');
  pad.setEnabled(false);
  if (G.club !== d.club) shotView.setClub(d.club);
  G.club = d.club;
  $('replayBar').classList.remove('hidden');
  setOpts(false);
  setView('3d');
  beginReplayPass();
}
function beginReplayPass() {
  const R = G.replay;
  const d = R.data;
  const o = d.shot;
  R.shot = { ...o, t: 0, idx: 0, evIdx: 0, phase: d.phase0, x: o.sim.x[0], y: o.sim.y[0], z: o.sim.z[0], lastEvent: null };
  R.struck = false;
  R.after = 0;
  R.cup = null;
  if (R.pass === 2) R.t = 0;
  G.state = 'moving';
  G.shot = R.shot;
  G.lie = d.lie;
  G.ball = { x: d.ball.x, y: d.ball.y, z: 0 };
  G.prevBall = { ...G.ball };
  G.cupDrop = 0;
  paintTracer(o.tone);
  shotView.setAddress(d.ball, d.aim);
  shotView.startShot();
  G.camPlan = R.pass === 1 ? [] : camPlan(R.shot, G.replayCam, true);
  $('replayCam').textContent = 'Down the Line';
  if (R.pass === 2) runCamPlan(0);
}
function updateReplay(dt) {
  const R = G.replay;
  const d = R.data;
  R.t += dt;
  if (R.t < 0) return; // the swing before impact
  if (!R.struck) {
    R.struck = true;
    sfx.impact(d.contact, d.club, d.shot.launch.ballMph, { lie: d.lie, label: d.label, rollMph: d.shot.launch.rollMph });
    shotView.impactFx({ x: d.ball.x, y: d.ball.y, aim: d.aim, lie: d.lie, club: d.club, label: d.label, path: d.path, power: d.power, ...d.sand, replay: true });
    if (R.shot.phase === 'flight') sfx.flight(d.shot.launch.ballMph, d.shot.T);
  }
  const s = R.shot;
  if (R.pass === 2) runCamPlan(R.t);
  dt *= slowly(s);
  const ev = s.phase !== 'done' ? advance(s, dt) : null;
  if (s.phase !== 'done' || ev !== 'holed' || !R.cup) Object.assign(G.ball, { x: s.x, y: s.y, z: s.z });
  G.ballSpeed = dt > 0 && G.prevBall ? dist(G.prevBall.x, G.prevBall.y, G.ball.x, G.ball.y) / dt : 0;
  if (ev) replayEvent(ev, s);
  if (R.cup && ev !== 'holed') dropInCup(dt, R.cup);
  const groundSpeed = G.ball.z < 0.01 && dt > 0 && G.prevBall ? dist(G.prevBall.x, G.prevBall.y, G.ball.x, G.ball.y) / dt : 0;
  G.prevBall = { x: G.ball.x, y: G.ball.y };
  sfx.rolling(s.phase === 'done' ? 0 : groundSpeed * 0.9144, surfaceAt(G.hole, G.ball.x, G.ball.y));
  // The first look ends a beat after the ball comes down (putts: when it stops); the second when it stops.
  const firstDone = R.twoPass && !d.club.putter ? s.phase !== 'flight' : s.phase === 'done';
  if ((R.pass === 1 && firstDone) || s.phase === 'done') {
    R.after += dt;
    if (R.after > (R.pass === 1 ? 1.1 : 1.6)) {
      if (R.pass === 1 && R.twoPass) {
        R.pass = 2;
        beginReplayPass();
      } else endReplay();
    }
  }
}
function replayEvent(ev, s) {
  const e = s.lastEvent;
  if (ev === 'land' || ev === 'bounce') {
    const surf = ev === 'land' ? surfaceAt(G.hole, s.landX, s.landY) : e.surface;
    sfx.land(surf, e?.speed ?? 10);
    if (surf === 'bunker') shotView.sandLandFx(G.ball.x, G.ball.y, e?.speed ?? 10, true);
  } else if (ev === 'water') {
    sfx.splash();
    shotView.waterFx(s.sim);
  } else if (ev === 'tree') sfx.tree();
  else if (ev === 'rock') sfx.rock(e.speed);
  else if (ev === 'rim') sfx.lip();
  else if (ev === 'lip') {
    if (G.mode !== 'range') crowd.again('lip');
  } else if (ev === 'holed') {
    sfx.cup();
    if (G.mode !== 'range') crowd.again('holed');
    G.replay.cup = startCupDrop();
  }
}
function endReplay() {
  const R = G.replay;
  if (!R) return;
  G.replay = null;
  sfx.rolling(0);
  Object.assign(G, R.saved);
  if (G.club !== R.data.club) shotView.setClub(G.club);
  document.body.classList.remove('replaying');
  $('replayBar').classList.add('hidden');
  if (G.state === 'aim') {
    // back to lining up the next shot
    shotView.placeBall(G);
    pad.setEnabled(true);
    setView(R.view);
    return;
  }
  // back to where the ball finished, and the result card
  shotView.setAddress(R.data.ball, R.data.aim);
  if (G.shot?.sim && !G.club.putter) shotView.startLanding(G);
  else shotView.setCam('flight');
  if (R.cardOpen) $('report').classList.remove('hidden');
}
$('replayBtn').addEventListener('click', startReplay);
$('replayTop').addEventListener('click', startReplay);
$('replaySkip').addEventListener('click', endReplay);

// Options: ball cam and tracer colour (remembered on this device).
// (by how well it was struck, unless you'd rather have one colour)
const TRACERS = { strike: '', yellow: '#ffd23f', blue: '#4fb3ff', white: '#f6f3ea', red: '#ff3b30' };
function paintTracer(tone = 'good') {
  const c = TRACERS[G.guided ? 'strike' : G.tracer] || `rgb(${TONES[tone].join()})`;
  shotView.setTracerColor(c);
  renderer.trailColor = c;
}
const pref = (k, def, ok) => {
  try {
    const v = localStorage.getItem(k);
    return ok(v) ? v : def;
  } catch {
    return def;
  }
};
const savePref = (k, v) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* storage blocked */
  }
};

// Range quick fire: once a ball lands, the next is teed up at once (no waiting for it to roll out, no card).
const QUICK_KEY = 'pureSwing.quickFire';
G.quickFire = pref(QUICK_KEY, '0', (v) => v === '0' || v === '1') === '1';
function showQuickFire() {
  $('quickBtn').classList.toggle('on', G.quickFire);
  $('quickBtn').setAttribute('aria-pressed', String(G.quickFire));
  $('quickState').textContent = G.quickFire ? 'On' : 'Off';
}
showQuickFire();
$('quickBtn').addEventListener('click', () => {
  G.quickFire = !G.quickFire;
  savePref(QUICK_KEY, G.quickFire ? '1' : '0');
  showQuickFire();
  hud.toast(G.quickFire ? 'Quick Fire On' : 'Quick Fire Off', '', 1800);
  if (!G.quickFire && G.rechargeAt) endRecharge();
  renderQfLog();
});

// ── Range quick fire: stay behind the golfer and hit ball after ball ──
// The ball flies on by itself (with its tracer) while the next is teed up; after a short breather you
// can swing again. Each shot goes into a list: carry, total, how far off line, and the strike.
const QF_RECHARGE = 1.5; // seconds
G.qfLog = [];
G.qfPending = [];
function quickShot(r) {
  const sh = G.shot;
  G.shot = null;
  const sim = sh.sim;
  const s0 = { x: G.ball.x, y: G.ball.y };
  const h = G.aim;
  const n = sim.x.length - 1;
  const end = { x: sim.x[n], y: sim.y[n] };
  const land = sh.landX != null ? { x: sh.landX, y: sh.landY } : end;
  const bad = sim.events.find((e) => e.type === 'water' || e.type === 'ob');
  const row = {
    n: G.strokes,
    club: G.club.id,
    carry: dist(s0.x, s0.y, land.x, land.y),
    total: dist(s0.x, s0.y, end.x, end.y),
    off: (end.x - s0.x) * Math.cos(h) + (end.y - s0.y) * Math.sin(h),
    strike: r.contactLabel,
    shape: r.shape,
    mph: sh.launch.ballMph,
    bad: bad ? (bad.type === 'water' ? 'Water' : 'OB') : '',
    flyer: !!sim.flyer,
  };
  // its numbers go up when it comes down
  G.qfPending.push({ at: G.now + sh.T * 1000, row });
  G.qfPending.sort((a, b) => a.at - b.at);
  shotView.addGhost(sh);
  G.rechargeAt = G.now + QF_RECHARGE * 1000;
  shotView.hideBall = true;
  pad.setEnabled(false);
  $('quickBtn').classList.add('charging');
  updateStatus();
}

function endRecharge() {
  G.rechargeAt = 0;
  shotView.hideBall = false;
  $('quickBtn').classList.remove('charging');
  if (G.state === 'aim' && !G.replay) {
    pad.trace = null;
    syncZone();
    pad.setEnabled(true);
  }
}

function quickFireTick(now) {
  while (G.qfPending.length && G.qfPending[0].at <= now) addQfRow(G.qfPending.shift().row);
  if (G.rechargeAt && now >= G.rechargeAt) endRecharge();
  const bar = $('quickCharge');
  if (bar) bar.style.transform = `scaleX(${G.rechargeAt ? 1 - Math.max(0, G.rechargeAt - now) / (QF_RECHARGE * 1000) : 1})`;
}

function addQfRow(row) {
  G.lastCarry = row.carry;
  if (!row.bad) G.best[row.club] = Math.max(G.best[row.club] || 0, row.carry);
  G.qfLog.unshift(row);
  if (G.qfLog.length > 60) G.qfLog.pop();
  renderQfLog();
  updateStatus();
}

const STRIKE_CLASS = { Pure: 'good', Solid: 'good' };
function renderQfLog() {
  const box = $('qfLog');
  const on = G.mode === 'range' && G.quickFire && G.qfLog.length > 0;
  box.classList.toggle('hidden', !on);
  if (!on) return;
  // the session so far: balls hit, and the average carry with the club in hand
  const mine = G.qfLog.filter((r) => r.club === G.club.id && !r.bad);
  const avg = mine.length ? Math.round(mine.reduce((a, r) => a + r.carry, 0) / mine.length) : null;
  $('qfHead').textContent = `${G.qfLog.length} ball${G.qfLog.length === 1 ? '' : 's'}${avg != null ? ` · ${G.club.id} avg ${avg} y` : ''}`;
  const rows = G.qfLog.slice(0, 8).map((r, i) => {
    const off = Math.abs(r.off) < 0.5 ? '—' : `${Math.round(Math.abs(r.off))}${sideLetter(r.off)}`;
    const strike = r.bad || (r.flyer ? 'Flyer' : r.strike);
    const cls = r.bad ? 'bad' : STRIKE_CLASS[r.strike] ? 'good' : r.strike === 'Shank' || r.strike === 'Topped' ? 'bad' : 'meh';
    return `<tr class="${i === 0 ? 'new' : ''}"><td>${r.club}</td><td><b>${Math.round(r.carry)}</b></td><td>${Math.round(r.total)}</td><td>${off}</td><td class="${cls}">${strike}</td></tr>`;
  });
  $('qfRows').innerHTML = rows.join('');
}
$('qfClear').addEventListener('click', () => {
  G.qfLog = [];
  renderQfLog();
});
G.closeUp = pref('pureSwing.closeUp', '1', (v) => v === '0' || v === '1') === '1';
$('optClose').value = G.closeUp ? '1' : '0';
$('optClose').addEventListener('change', (e) => savePref('pureSwing.closeUp', (G.closeUp = e.target.value === '1') ? '1' : '0'));
G.ballCam = pref('pureSwing.ballCam', 'variety', (v) => v in CAMS);
G.scenes = pref('pureSwing.scenes', 'some', (v) => v in SCENES);
G.replayCam = pref('pureSwing.replayCam', 'variety', (v) => v in CAMS);
G.tracer = pref('pureSwing.tracerColor', 'strike', (v) => v in TRACERS);
G.zone = pref('pureSwing.zone', 'off', (v) => ['off', 'earn', 'on'].includes(v));
G.skills = { on: false, grow: true, v: { ...PRESETS.club[1] } };
G.gear = structuredClone(START);
G.conf = 50;
try {
  const { on, v, conf, grow, gear } = JSON.parse(localStorage.getItem('pureSwing.skills')) || {};
  G.skills.on = !!on;
  G.skills.grow = grow !== false;
  for (const g of GEAR) if (g.kinds[gear?.[g.id]?.kind] && gear[g.id].tier in [0, 0, 0]) G.gear[g.id] = { tier: +gear[g.id].tier, kind: gear[g.id].kind };
  for (const { id } of SKILLS) if (v?.[id] >= 0 && v[id] <= 100) G.skills.v[id] = v[id];
  if (conf >= 0 && conf <= 100) G.conf = conf;
} catch {
  /* none kept, or storage blocked */
}
G.nerves = pref('pureSwing.nerves', '1', (v) => v === '0' || v === '1') === '1';
G.quick = pref('pureSwing.quickNext', '0', (v) => v === '1') === '1';
{
  const t = pref('pureSwing.tips', '', (v) => v === '0' || v === '1'); // (never chosen: as the difficulty has it)
  G.tips = t ? t === '1' : null;
}
G.timeOfDay = pref('pureSwing.timeOfDay', 'midday', (v) => v in TIMES);
$('optTime').innerHTML = Object.entries(TIMES)
  .map(([k, v]) => `<option value="${k}">${v.label}</option>`)
  .join('');
shotView.setTime(G.timeOfDay);
// the gallery: how many come to watch
G.gallery = pref('pureSwing.gallery', 'grow', (v) => v in GALLERY || v === 'big');
if (G.gallery === 'big') G.gallery = 'large'; // (as it used to be called)
shotView.gallery.size = G.gallery;
const crowd = new CrowdPlay(shotView.gallery, () => ({ x: shotView.camera.position.x, y: shotView.camera.position.z }));
partner.onHoled = (s) => {
  const { pin, par } = G.hole;
  if (G.mate) crowd.holed({ over: G.mate.score - par, strokes: G.mate.score, putt: s.lie === 'green', from: dist(s.from.x, s.from.y, pin.x, pin.y), at: pin });
};
shotView.gallery.onReady = () => {
  if (G.state === 'title') return;
  crowdParts();
  crowdSize();
};
const showGallery = () => {
  $('optGallery').value = G.gallery;
};
function setGallery(v) {
  G.gallery = shotView.gallery.size = v;
  savePref('pureSwing.gallery', v);
  showGallery();
  const { gallery } = shotView;
  if (v === 'off' || !gallery.people) gallery.setHole(G.hole, shotView.hAt);
  else gallery.resize();
  if (v !== 'off') sfx.initAudio();
  crowdSize();
}
$('optGallery').innerHTML = Object.entries(GALLERY)
  .map(([k, v]) => `<option value="${k}">${v}</option>`)
  .join('');
$('optGallery').addEventListener('change', (e) => setGallery(e.target.value));
showGallery();
// …how excitable
const showWild = () => ($('optWildNote').textContent = shotView.gallery.wild);
shotView.gallery.wild = +pref('pureSwing.galleryWild', 50, (v) => v != null && +v >= 0 && +v <= 100);
$('optWild').value = shotView.gallery.wild;
$('optWild').addEventListener('input', (e) => {
  shotView.gallery.wild = +e.target.value;
  savePref('pureSwing.galleryWild', e.target.value);
  showWild();
});
showWild();
// …and how real they are
// (and everything else that takes time to draw: see visuals.js. What the old Gallery Realism setting was goes in with them)
G.vis = {};
try {
  const kept = JSON.parse(pref('pureSwing.visuals', 'null', () => true));
  const was = { light: 0, good: 33, better: 66, best: 100 }[pref('pureSwing.galleryReal', 'auto', (v) => v in REAL)];
  if (kept) for (const id of VIS_IDS) Number.isFinite(kept[id]) && (G.vis[id] = clamp(kept[id], 0, 100));
  else if (was != null) G.vis.people = was;
} catch {
  /* not ours */
}
const visuals = visualsPanel({
  el: $('optVis'), level: () => shotView.level || 'high', get: () => G.vis,
  set: (vis, now) => {
    G.vis = vis;
    if (!now) return;
    savePref('pureSwing.visuals', JSON.stringify(vis));
    shotView.tune(vis);
  },
});
$('optTime').addEventListener('change', (e) => {
  G.timeOfDay = e.target.value;
  savePref('pureSwing.timeOfDay', G.timeOfDay);
  shotView.setTime(G.timeOfDay);
});
// the speed meter: frames a second, and what they're being drawn with
const speed = { on: false, n: 0, at: 0, worst: 0, last: 0 };
const setSpeed = (on) => {
  Object.assign(speed, { on, n: 0, at: performance.now(), worst: 0, last: 0 });
  $('fps').classList.toggle('hidden', !on);
  $('optFps').setAttribute('aria-checked', String(on));
  $('optFps').querySelector('span').textContent = `Speed Meter: ${on ? 'On' : 'Off'}`;
};
setSpeed(pref('pureSwing.fps', '0', (v) => v === '1') === '1' || /[?&]fps/.test(location.search));
$('optFps').addEventListener('click', () => {
  setSpeed(!speed.on);
  savePref('pureSwing.fps', speed.on ? '1' : '0');
});
// graphics: Auto (suits the device, then follows the frame rate) or a fixed level
G.graphics = pref('pureSwing.graphics', onPhone() ? 'phone' : 'auto', (v) => v in SETTINGS);
// (a phone that chose before there was a setting made for it: put on that once, to see how it goes)
if (onPhone() && pref('pureSwing.gfxAsked', '', (v) => v === '1') !== '1') {
  G.graphics = 'phone';
  savePref('pureSwing.gfxAsked', '1');
}
const showGraphics = () => {
  const auto = $('optGraphics').querySelector('option[value="auto"]');
  if (auto) auto.textContent = `Auto (now ${LEVELS[shotView.level]?.label || '…'})`;
};
$('optGraphics').innerHTML = Object.entries(SETTINGS)
  .map(([k, v]) => `<option value="${k}">${v}</option>`)
  .join('');
/** How much grass there is on the swing pad: by what the graphics chip can manage. */
function padGrass() {
  const few = { high: 1, medium: 1, low: 0.65 }[shotView.level] || 0.5;
  if (pad.few === few) return;
  pad.few = few;
  pad.resize();
}
shotView.onLevel = () => {
  showGraphics();
  visuals.show();
  padGrass();
};
padGrass();
shotView.vis = G.vis;
shotView.setGraphics(G.graphics);
const setGraphics = (v) => {
  G.graphics = v;
  savePref('pureSwing.graphics', v);
  $('optGraphics').value = v;
  shotView.setGraphics(v);
  showGraphics();
};
$('optGraphics').addEventListener('change', (e) => setGraphics(e.target.value));
// How I'm playing: on a phone, a tablet or a computer. It sets how the course is drawn, how big the swing pad is and how the swing's measured.
const DEVICES = {
  phone: 'A thumb’s swing, and a simpler picture that runs fast.',
  tablet: 'A bigger swing pad, and a swing measured for your whole arm.',
  computer: 'The full picture, and a swing for a mouse or trackpad.',
};
const ownDevice = onTablet() ? 'tablet' : onPhone() ? 'phone' : 'computer';
G.device = pref('pureSwing.device', ownDevice, (v) => v in DEVICES);
function showDevice() {
  for (const b of document.querySelectorAll('[data-dev]')) {
    const on = b.dataset.dev === G.device;
    b.classList.toggle('on', on);
    b.setAttribute('aria-checked', String(on));
    b.setAttribute('aria-pressed', String(on));
  }
  $('devNote').textContent = DEVICES[G.device] + (G.device === ownDevice ? '' : ` (This looks like a ${ownDevice}.)`);
}
showDevice();
for (const b of document.querySelectorAll('[data-dev]'))
  b.addEventListener('click', () => {
    if (b.dataset.dev === G.device) return;
    G.device = b.dataset.dev;
    savePref('pureSwing.device', G.device);
    setGraphics(G.device === 'phone' ? 'phone' : 'auto');
    showDevice();
    applyTouch();
    pad.resize();
  });
for (const id of ['optCam', 'optReplayCam']) {
  $(id).innerHTML = Object.entries(CAMS)
    .map(([k, v]) => `<option value="${k}">${v}</option>`)
    .join('');
}
$('optScenes').innerHTML = Object.entries(SCENES)
  .map(([k, [v]]) => `<option value="${k}">${v}</option>`)
  .join('');
$('optScenes').addEventListener('change', (e) => {
  G.scenes = e.target.value;
  savePref('pureSwing.scenes', G.scenes);
});
function applyPrefs() {
  $('optScenes').value = G.scenes;
  $('optCam').value = G.ballCam;
  $('optReplayCam').value = G.replayCam;
  $('optTime').value = G.timeOfDay;
  $('optGraphics').value = G.graphics;
  for (const b of $('optTracer').children) b.setAttribute('aria-pressed', String(b.dataset.v === G.tracer));
  paintTracer(G.shot?.tone);
  const tips = !G.tourney && (G.mode === 'range' ? tipsOn() : tipsWanted());
  syncNerves();
  showTense();
  $('optZone').value = G.zone;
  $('optZone').disabled = !!G.tourney;
  $('optTips').setAttribute('aria-checked', String(tips));
  $('optTips').disabled = !!G.tourney;
  $('optTips').querySelector('span').textContent = G.tourney ? 'Swing Tips: Off in Tournaments' : `Swing Tips: ${tips ? 'On' : 'Off'}`;
  $('optSummary').setAttribute('aria-checked', String(!G.quick));
  $('optSummary').querySelector('span').textContent = `Shot Summary: ${G.quick ? 'Off' : 'On'}`;
  hud.setQuickResults(G.quick);
}
$('optCam').addEventListener('change', (e) => {
  G.ballCam = e.target.value;
  savePref('pureSwing.ballCam', G.ballCam);
  applyPrefs();
});
$('optReplayCam').addEventListener('change', (e) => {
  G.replayCam = e.target.value;
  savePref('pureSwing.replayCam', G.replayCam);
  applyPrefs();
});
const setTips = (on) => {
  G.tips = on;
  savePref('pureSwing.tips', on ? '1' : '0');
};
// How touchy the swing is (remembered on this device), and a pad that suits a tablet.
function applyTouch(feel = TOUCH.feel) {
  document.documentElement.classList.toggle('tablet', G.device === 'tablet');
  setTouch(feel, G.device === 'tablet');
  G.padKey = null;
  $('optFeel').value = TOUCH.feel;
  $('optFeelNote').textContent = TOUCH.feel === 50 ? '50 · Normal' : `${TOUCH.feel} · ${TOUCH.feel < 25 ? 'Very Calm' : TOUCH.feel < 50 ? 'Calm' : TOUCH.feel > 75 ? 'Very Sharp' : 'Sharp'}`;
}
document.documentElement.classList.toggle('tablet', G.device === 'tablet');
$('optFeel').addEventListener('input', (e) => {
  applyTouch(+e.target.value);
  savePref('pureSwing.feel', e.target.value);
});
// (as it was picked before there was a slider: gentle or sharp)
setTimeout(() => applyTouch(+pref('pureSwing.feel', { gentle: 25, sharp: 75 }[pref('pureSwing.touch', '', (v) => !!v)] ?? 50, (v) => v != null && +v >= 0 && +v <= 100)));
$('optTips').addEventListener('click', () => {
  setTips(!(G.mode === 'range' ? tipsOn() : tipsWanted()));
  if (!G.tips) hud.swingSays(null), hud.setWhy(null);
  applyPrefs();
});
/** The swing meter: straight up and down, or curved. */
function setMeter(v) {
  METER.straight = v !== 'curved';
  savePref('pureSwing.meter', v);
  showMeter();
}
function showMeter() {
  document.body.classList.toggle('straight', METER.straight);
  const now = METER.straight ? 'straight' : 'curved';
  $('optMeter').value = now;
  pad.trace = null;
  pad.resize();
}
METER.straight = pref('pureSwing.meter', 'straight', (v) => v === 'straight' || v === 'curved') !== 'curved';
showMeter();
$('optMeter').addEventListener('change', (e) => setMeter(e.target.value));
/** Swing View: straight down on the ball, or tipped back to be behind it. */
function setTilt(v) {
  pad.tip = v;
  pad.trace = null;
  pad.drawnAt = 0;
  $('optTilt').value = v;
  $('optTiltNote').textContent = v === 45 ? '45° · Recommended' : v < 5 ? 'From Above' : v < 65 ? `Tilted ${v}°` : `Behind the Ball ${v}°`;
}
setTilt(+pref('pureSwing.tilt', '45', (v) => v != null && +v >= 0 && +v <= 90));
$('optTilt').addEventListener('input', (e) => {
  setTilt(+e.target.value);
  savePref('pureSwing.tilt', e.target.value);
});
// The picture: how dark, how much contrast, how rich, how warm, and its greens and blues, each 0 to 100 (the course and the swing pad alike).
const PICTURE = {
  dark: ['optDark', 50, (v) => (v === 50 ? 'Normal' : v < 50 ? 'Lighter' : 'Darker')],
  contrast: ['optContrast', 50, (v) => (v === 50 ? 'Normal' : v < 50 ? 'Softer' : 'Stronger')],
  rich: ['optRich', 55, (v) => (v < 25 ? 'Muted' : v < 50 ? 'Soft' : v < 70 ? 'Natural' : v < 90 ? 'Rich' : 'Vivid')],
  warm: ['optWarm', 50, (v) => (v === 50 ? 'Normal' : v < 50 ? 'Cooler' : 'Warmer')],
  green: ['optGreen', 50, (v) => (v === 50 ? 'Normal' : v < 50 ? 'Dry and Golden' : 'Deep and Cool')],
  blue: ['optBlue', 50, (v) => (v === 50 ? 'Normal' : v < 50 ? 'Hazy' : 'Deep Blue')],
};
const LOOKS = {
  Natural: [50, 50, 55, 50, 50, 50],
  Muted: [55, 45, 20, 50, 40, 40],
  Vivid: [45, 60, 95, 50, 55, 65],
  Moody: [75, 60, 35, 40, 60, 45],
  Golden: [50, 55, 55, 80, 30, 50],
  'TV Sunday': [45, 65, 80, 60, 55, 60],
};
const picture = {};
function setPicture(to = {}, keep = true) {
  Object.assign(picture, to);
  const q = (k) => (picture[k] - 50) / 50;
  const { uMute, uTone, uHue } = shotView.stage.look;
  uMute.value = (85 - picture.rich) / 85;
  uTone.value.set(1.06 * 2 ** (q('dark') * 0.75), 1 + q('contrast') * (q('contrast') > 0 ? 0.35 : 0.3), q('warm'));
  uHue.value.set(q('green'), q('blue'));
  shotView.stage.stillFor = 0;
  $('pad').style.setProperty('--mute', String(1 - uMute.value * 0.42));
  $('pad').style.setProperty('--light', String(0.98 - q('dark') * 0.22));
  $('pad').style.setProperty('--contrast', String(uTone.value.y));
  for (const [k, [id, , say]] of Object.entries(PICTURE)) {
    $(id).value = picture[k];
    $(id + 'Note').textContent = `${picture[k]} · ${say(picture[k])}`;
  }
  const now = Object.keys(PICTURE).map((k) => picture[k]).join();
  for (const b of $('optLook').children) b.setAttribute('aria-pressed', String(LOOKS[b.dataset.look].join() === now));
  if (keep) savePref('pureSwing.picture', now);
}
$('optLook').innerHTML = Object.keys(LOOKS).map((k) => `<button type="button" data-look="${k}">${k}</button>`).join('');
const asPicture = (l) => Object.fromEntries(Object.keys(PICTURE).map((k, i) => [k, +l[i]]));
setPicture(asPicture(pref('pureSwing.picture', LOOKS.Natural.join(), (v) => /^(\d{1,3},){5}\d{1,3}$/.test(v || '')).split(',')), false);
for (const [k, [id]] of Object.entries(PICTURE)) $(id).addEventListener('input', (e) => setPicture({ [k]: +e.target.value }));
$('optLook').addEventListener('click', (e) => e.target.dataset.look && setPicture(asPicture(LOOKS[e.target.dataset.look])));
$('optLookReset').addEventListener('click', () => setPicture(asPicture(LOOKS.Natural)));
$('optZone').addEventListener('change', (e) => {
  setZone(e.target.value);
});
$('optSummary').addEventListener('click', () => {
  G.quick = !G.quick;
  savePref('pureSwing.quickNext', G.quick ? '1' : '0');
  applyPrefs();
});

/** How well you read a green (0 to 100): your golfer's skill if they count, or else by the difficulty. In the zone you see a lot more. */
const readWell = () => Math.min(100, (skillsNow() ? skilledWith().read : READS[TUNING.level] ?? 60) + (zoneNow() ? 30 : 0));
function setRead(read) {
  G.read = read;
  shotView.setRead(read);
  pad.drawnAt = 0;
}
/** What you make of this putt: worked out once, the first time you look. */
function readPutt() {
  const ball = { x: G.ball.x, y: G.ball.y };
  const { pin } = G.hole;
  if (G.read?.ball.x === ball.x && G.read.ball.y === ball.y) return;
  const skill = readWell();
  const best = bestPutt(G.hole, ball);
  // (no good at it and there's nowhere in particular he'd aim; not bad, and he sees most of the break but not all of it)
  const to = headingTo(ball.x, ball.y, pin.x, pin.y);
  const sure = clamp(0.72 + (skill - 50) * 0.008, 0, 1) + (Math.random() - 0.5) * clamp((90 - skill) / 100, 0, 0.5);
  const d = distToPin();
  setRead({ ball, skill, best, plays: best ? d + (best.d - d) * Math.min(1, sure) : d, aim: best && skill >= 50 ? to + (best.heading - to) * sure : null });
}
/** The eye asks to be used till you've got the idea. */
let eyed = +pref('pureSwing.eyed', '0', (v) => +v >= 0);
// Read the green: crouch down behind the ball (drag to walk round the putt).
function setReading(on) {
  if (on === !!G.reading) return;
  G.reading = on;
  if (on) {
    readPutt();
    if (eyed < 3) savePref('pureSwing.eyed', String(++eyed));
  }
  if (on) shotView.startRead();
  else {
    shotView.endRead();
    if (eyed <= 2 && G.state === 'aim') hud.toast('Now Aim Where You’d Start It', '', 2200);
  }
  document.body.classList.toggle('reading', on);
  $('readBtn').classList.toggle('on', on);
  $('readBtn').setAttribute('aria-pressed', String(on));
  $('readBtn').querySelector('span').textContent = on ? 'Done' : 'Read Green';
}
$('readBtn').addEventListener('click', () => setReading(!G.reading));
// Flagstick in or out (for putts and chips from close by). Only the look changes: like the real rules,
// you can hole out either way.
function setPin(out) {
  G.pinOut = out;
  $('pinBtn').classList.toggle('on', out);
  $('pinBtn').setAttribute('aria-pressed', String(out));
  $('pinBtn').querySelector('span').textContent = out ? 'Replace Pin' : 'Pull Pin';
}
$('pinBtn').addEventListener('click', () => setPin(!G.pinOut));

// ── Tap in: inside two feet on the green, knock it in with one touch: he steps up and does it, no card after ──
const TAP = { back: 0.45, down: 0.85, hit: 1.08, b: 0.15 }; // (seconds: when he starts back, starts down, and hits it; b: how far back)
const TAP_IN = 2 / 3; // yards
function canTapIn() {
  return G.state === 'aim' && !G.tap && !G.prac && G.mode !== 'range' && !G.replay && !G.flyby && G.hole && G.lie === 'green' && dist(G.ball.x, G.ball.y, G.hole.pin.x, G.hole.pin.y) < TAP_IN;
}
function tapIn() {
  if (!canTapIn()) return;
  const p = G.hole.pin;
  const b = G.ball;
  if (!G.club.putter) setClub(CLUBS.findIndex((c) => c.putter));
  G.aim = headingTo(b.x, b.y, p.x, p.y);
  // a firm little stroke straight at the middle of the cup (a foot past, so nothing turns it away)
  const d = dist(b.x, b.y, p.x, p.y) + 0.3;
  const power = Math.pow(d / PUTT_MAX, 1 / 1.4);
  const r = {
    tapIn: true, putter: true, power, rawPower: power, overswing: 0, tB: 0.3, tD: 0.15, pause: 0, tempo: 2, idealTempo: 2, tempoScore: 1, paceLn: 0, paceScore: 1,
    straightErr: 0, straightScore: 1, fingerAngle: 0, path: 0, face: 0, startDeg: 0, curveDeg: 0, contact: 1, contactLabel: 'Pure', contactMult: 1, paceMult: 1,
    strikePx: 0, strikeOff: 0, strikeSide: 'Toe', strikeMult: 1, shank: false, shape: 'Straight', tip: 'Tapped in',
  };
  endTeeUp();
  setReading(false);
  if (G.view !== '3d' || !shotView.golfer.shown || !shotView.stepUp(G, { act: null, views: pick([['side', 'front', 'quarter'], ['front', 'side', 'quarter'], ['quarter', 'side', 'front']]) })) return takeShot(r);
  G.tap = { t: 0, r, hit: false };
  pad.setEnabled(false);
}
function tapTick(dt) {
  if (!G.tap) return;
  G.tap.t += dt;
  if (G.tap.hit || G.tap.t < TAP.hit) return;
  G.tap.hit = true;
  if (G.state === 'aim') takeShot(G.tap.r);
  else G.tap = null;
}
// (seen enough: on to the next hole)
window.addEventListener('pointerdown', () => {
  if (G.tap?.hit && G.state === 'holed') G.timer = Math.min(G.timer, 0.05);
});
$('tapBtn').addEventListener('click', tapIn);
// …and from the shot card: close it, line up, and knock it in
$('repTap').addEventListener('click', () => {
  $('repTap').classList.add('hidden');
  hud.hideReport();
  if (G.state === 'settle' && G.after) {
    G.after = null;
    prepareShot();
  }
  tapIn();
});
$('pad').addEventListener('pointerdown', () => setReading(false));
/**
 * A practice swing: he steps away from the ball, you swing just as you would for real (no ball, no stroke), you're told how it
 * went, and he steps back up to the ball. G.prac: 'out' (stepping away), 'ready' (your swing), 'hit', then 'in' again.
 */
let practiceWait = 0;
function practiceSwing(tries = 0) {
  clearTimeout(practiceWait);
  if (G.state !== 'aim' || G.replay || G.flyby || G.teeing || G.tap) return;
  if (G.prac) {
    // (changed your mind)
    if (G.prac === 'ready') stepIn();
    return;
  }
  if (!shotView.golfer.startPractice()) {
    // (still settling over the ball: as soon as he's ready)
    if (tries < 12) practiceWait = setTimeout(() => practiceSwing(tries + 1), 150);
    return;
  }
  G.prac = 'out';
  sfx.initAudio();
  hud.hideReport();
  pad.setEnabled(false);
  document.body.classList.add('practising');
  practiceNote(G.club.putter ? 'Practice Stroke' : 'Practice Swing', 'Swing when you’re ready. It won’t count.');
}
function practiceNote(title, text) {
  $('pracTitle').textContent = title;
  $('pracText').textContent = text;
  $('pracNote').classList.add('show');
}
/** Swung, away from the ball (r: how; null: it would have missed): what it would have done. */
function practiceHit(r, miss = null) {
  if (G.prac !== 'ready') return;
  G.prac = 'hit';
  pad.setEnabled(false);
  sfx.swoosh();
  if (!r) {
    if (miss) tell(miss);
    return practiceNote('Missed It', 'That one would have gone past the ball.');
  }
  navigator.vibrate?.(12);
  const would = struck(r, setUpFor(r));
  const { sim } = would;
  tell(r, would);
  const n = sim.x.length - 1;
  const far = dist(sim.x[0], sim.y[0], sim.x[n], sim.y[n]);
  const lost = sim.events.find((e) => e.type === 'water' || e.type === 'ob');
  const pace = r.tB && r.tD ? ` · Tempo ${r.tempo.toFixed(1)} to 1` : '';
  const where = r.putter ? (sim.events.some((e) => e.type === 'holed') ? 'It would have gone in!' : `It would have rolled ${Math.round(far * 3)} ft`) : lost ? `It would have gone ${lost.type === 'water' ? 'in the water' : 'out of bounds'}` : `It would have gone ${Math.round(far)} yards`;
  practiceNote([...new Set([r.contactLabel, r.shape])].join(' · '), where + pace);
}
/** Back up to the ball, from the finish of a swing if he's made one. */
function stepIn() {
  const swung = G.prac === 'hit';
  G.prac = 'in';
  shotView.golfer.finishPractice(swung ? { t: (performance.now() - pad.impactAt) / 1000, topB: pad.lastTopB ?? 1, tD: pad.lastResult?.tD } : null);
  pad.setEnabled(false);
  pad.impactAt = 0;
  if (!swung) $('pracNote').classList.remove('show');
}
function endPractice() {
  clearTimeout(practiceWait);
  if (!G.prac) return;
  G.prac = null;
  shotView.golfer.prac = null;
  pad.impactAt = 0;
  pad.trace = null;
  // (how it went stays up a moment longer)
  setTimeout(() => {
    if (G.prac) return;
    document.body.classList.remove('practising');
    $('pracNote').classList.remove('show');
  }, 1500);
}
function practiceTick(now) {
  if (!G.prac) return;
  const phase = shotView.golfer.prac?.phase;
  if (!phase) {
    endPractice();
    pad.setEnabled(G.state === 'aim');
  } else if (G.prac === 'out' && phase === 'ready') {
    G.prac = 'ready';
    pad.trace = null;
    pad.impactAt = 0;
    pad.setEnabled(true);
  } else if (G.prac === 'hit' && now - pad.impactAt > (G.club.putter ? 1100 : 1700)) stepIn();
}

/** The start of a hole: he walks in and tees his ball up. A tap, a key or a swing goes straight to the shot. */
function teeUp(i) {
  const often = { all: 1, lots: 1, some: i ? 0.5 : 1, off: 0 }[G.scenes];
  if (Math.random() < often) walkIn(cast(['teeup', 'teeup2'], Math.random, true));
}
/** The next shot; now and then you see him walk up to it first, or read his putt. */
function nextShot() {
  hud.sayFar(null);
  if (mateTurn(nextShot)) return;
  prepareShot();
  const mark = G.mark;
  G.mark = null;
  if (G.scenes === 'off' || G.mode === 'range' || G.quick) return void shotView.pitched?.mend(1);
  const scene = before({ mark: mark && G.view === '3d' ? mark : null, putt: !!G.club.putter, from: distToPin(), lie: G.lie, often: SCENES[G.scenes][1], always: G.scenes === 'all' });
  if (scene?.act !== 'mend') shotView.pitched?.mend(1); // (or it's been seen to while you weren't looking)
  walkIn(scene, scene?.act === 'mend' ? { ball: mark, aim: headingTo(mark.x, mark.y, G.ball.x, G.ball.y) } : G);
}
function walkIn(scene, at = G) {
  if (!scene || G.view !== '3d' || !shotView.golfer.shown || !shotView.teeUp(at, scene)) return void shotView.pitched?.mend(1);
  G.teeing = true;
  pad.setEnabled(false);
  document.body.classList.add('teeing');
}
function endTeeUp() {
  if (!G.teeing) return;
  G.teeing = false;
  document.body.classList.remove('teeing');
  shotView.pitched?.mend(1);
  shotView.placeBall(G);
  pad.setEnabled(G.state === 'aim');
}
function teeUpTick() {
  if (!G.teeing) return;
  const M = shotView.golfer.mood;
  if (!M || !M.A.pre || M.t > M.A.len || !shotView.onGolfer || G.view !== '3d') endTeeUp();
}
window.addEventListener('pointerdown', endTeeUp, true);
$('pracBtn').addEventListener('click', () => practiceSwing());
$('backBtn').addEventListener('click', () => practiceSwing());
/** What this one shot adds to how tense it is: a putt (or a chip) to win it, or to stay in it. */
function moreToIt() {
  if (!G.tourney || !G.hole || distToPin() > 40) return 0;
  const s = stakes(G.tourney, HOLES, G.strokes + 1);
  return s.win ? 0.4 : s.lead ? 0.2 : G.club?.putter && G.strokes + 1 <= G.hole.par ? 0.08 : 0;
}
/** How much your hands are shaking over this one, 0 to 1. */
const nervesNow = () =>
  G.state !== 'aim' || (!G.tense && (!G.nerves || G.mode === 'range' || G.prac || !G.hole))
    ? 0
    : G.tense ? G.tense : calmOf(caddieNow()) * shakes({ heat: G.moment?.heat, more: G.more, putt: !!G.club?.putter, level: TUNING.level, S: skillsNow() ? skilledWith() : null, conf: G.conf, zone: zoneNow() });
function setNerves(on) {
  G.nerves = on;
  savePref('pureSwing.nerves', on ? '1' : '0');
  syncNerves();
}
function syncNerves() {
  $('optNerves').setAttribute('aria-checked', String(G.nerves));
  $('optNerves').querySelector('span').textContent = `Nerves: ${G.nerves ? 'On' : 'Off'}`;
}
$('optNerves').addEventListener('click', () => setNerves(!G.nerves));
/** To try: how tense it is, whatever's going on (0: what it really is). Never kept. */
G.tense = 0;
function showTense() {
  $('optTense').value = Math.round(G.tense * 100);
  $('optTenseNote').textContent = tenseName(G.tense);
}
$('optTense').addEventListener('input', (e) => {
  G.tense = +e.target.value / 100;
  showTense();
  syncPanel();
});

// ── Simulated shots: he swings by himself, at where it's aimed, about as well as a golfer of his sort would ──
/** How far from a perfect swing his are: by his skills if they count, or else by the difficulty (the pad forgives less the harder it is). */
const wildness = () => (skillsNow() ? clamp(0.75 - skilledWith()[G.club.putter ? 'putt' : isShort() ? 'short' : 'strike'] * 0.004, 0.3, 0.75) : 0.5);
function simShot() {
  if (G.state !== 'aim' || G.replay || G.flyby || G.tap || partner.on || pad.ghost || pad.phase !== 'idle') return false;
  endTeeUp();
  endPractice();
  setReading(false);
  if (aimer.on) aimer.open(false);
  if (G.view !== '3d') {
    G.overview = false;
    setView('3d');
  }
  if (canTapIn()) return tapIn(), true;
  const { club } = G;
  let power = G.aimPower || 1;
  if (club.putter && G.mode !== 'range' && G.hole.pin) {
    // (he sees some of the break, as you would)
    const best = bestPutt(G.hole, { ...G.ball });
    const to = headingTo(G.ball.x, G.ball.y, G.hole.pin.x, G.hole.pin.y);
    const sees = clamp(0.55 + readWell() * 0.005 + (Math.random() - 0.5) * 0.35, 0, 1.1);
    if (best) G.aim = to + (best.heading - to) * sees;
    fitPutt();
    power = Math.pow(clamp((best?.d ?? distToPin() + 0.4) / puttFull(), 0.02, 1), 1 / 1.4);
  } else if (!club.putter && G.hole && G.mode !== 'range') {
    // (and plays for the wind: one look at where a good one would finish)
    const f = fwd(G.aim);
    const want = { x: G.ball.x + f.x * G.aimDist, y: G.ball.y + f.y * G.aimDist };
    const perfect = { putter: false, power, rawPower: power, contact: 1, contactMult: 1, paceMult: 1, strikeMult: 1, startDeg: 0, curveDeg: 0, path: 0, face: 0, strikeOff: 0, contactLabel: 'Pure' };
    if (GOLFER.splash) Object.assign(perfect, { splash: true, entry: 2 });
    const end = shotLanding(createShot({ ball: G.ball, aim: G.aim, club, lie: G.lie, spin: G.spin, wind: G.wind, swing: perfect, hole: G.hole, loft: G.loftAdj, slope: G.lie === 'tee' ? null : G.slope }));
    const off = headingTo(G.ball.x, G.ball.y, want.x, want.y) - headingTo(G.ball.x, G.ball.y, end.x, end.y);
    G.aim += Math.atan2(Math.sin(off), Math.cos(off)) * 0.8;
    const got = dist(G.ball.x, G.ball.y, end.x, end.y);
    if (got > 5) power = clamp(power * (G.aimDist / got) ** 0.75, 0.05, 1);
  }
  return pad.auto(power, wildness());
}
/** The rest of the hole that way, each shot hurried along. */
function simHoleNow(all) {
  G.simming = all ? 'round' : 'hole';
  hud.toast(all ? 'Simulating the Round' : 'Simulating the Hole', '', 1200);
}
function simTick(now) {
  if (!G.simming) return;
  if (G.state === 'title' || G.mode === 'range' || G.replay) return void (G.simming = false);
  if (G.state === 'done') {
    // (the whole round: on to the next one, after a look at how that went)
    if (G.simming !== 'round' || G.tourney || G.single || G.holeIdx >= HOLES.length - 1) return void (G.simming = false);
    if (!G.doneAt) G.doneAt = now;
    else if (now - G.doneAt > 1500) {
      G.doneAt = 0;
      hud.hideHoleDone();
      startHole(G.holeIdx + 1);
    }
    return;
  }
  if (partner.on) return partner.end();
  if (G.state === 'moving') {
    if (now - pad.impactAt > (G.shot?.putt ? 700 : 1500)) toTheEnd();
  } else if (G.state === 'settle') {
    hud.hideReport();
    G.timer = Math.min(G.timer, 0.25);
  } else if (G.state === 'holed') {
    hud.hideReport();
    G.timer = Math.min(G.timer, 0.5);
  } else if (G.state === 'aim' && !pad.ghost && pad.phase === 'idle' && now - (G.simAt || 0) > 500) {
    G.simAt = now;
    simShot();
  }
}
const simMenu = (open) => {
  $('simPick').classList.toggle('hidden', !open);
  $('simBtn').setAttribute('aria-expanded', String(open));
};
$('simBtn').addEventListener('click', () => {
  const open = $('simPick').classList.contains('hidden');
  $('simPick').querySelector('[data-sim=more]').classList.toggle('hidden', !G.tourney);
  $('simPick').querySelector('[data-sim=hole]').classList.toggle('hidden', G.mode === 'range');
  $('simPick').querySelector('[data-sim=round]').classList.toggle('hidden', G.mode === 'range' || !!G.tourney);
  simMenu(open);
});
$('optSim').addEventListener('click', () => {
  setOptsMenu(false);
  $('simBtn').click();
});
$('simPick').addEventListener('click', (e) => {
  const what = e.target.closest('button')?.dataset.sim;
  if (!what) return;
  simMenu(false);
  sfx.initAudio();
  if (what === 'shot') simShot();
  else if (what === 'more') inCareer() ? CR.open(career, 'event') : openCup(); // (the leaderboard: whole holes skipped from there)
  else simHoleNow(what === 'round');
});
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest?.('#simPick, #simBtn')) simMenu(false);
  if (G.simming && e.isTrusted) {
    G.simming = false; // (a touch gives it back to you)
    hud.toast('Over to You', '', 1200);
  }
}, true);
$('mullBtn').addEventListener('click', mulligan);

// ── The caddie: who it is, what he has on, and asking him ──
G.caddie = pref('pureSwing.caddie', 'wally', (v) => v === 'none' || CADDIES.some((c) => c.id === v));
/** Whoever's carrying your bag just now (null: you are). In a career, whoever you've hired. */
function caddieNow() {
  if (!G.hole || G.mode === 'range' || G.mode === 'title') return null;
  return inCareer() ? seasoned(caddieOf(CR.current().cad), CR.current().cadw?.[CR.current().cad]) : G.caddie === 'none' ? null : caddieOf(G.caddie);
}
$('optCaddie').innerHTML = CADDIES.map((c) => `<option value="${c.id}">${c.name}, ${RANKS[c.rank]}</option>`).join('') + '<option value="none">No Caddie</option>';
$('optCaddie').value = G.caddie;
$('optCaddie').addEventListener('change', (e) => {
  savePref('pureSwing.caddie', (G.caddie = e.target.value));
  caddieIn();
});
/** Out he comes, dressed for the place, with your bag in your colors. */
function caddieIn() {
  const c = caddieNow();
  const on = !!c && G.seeCaddie !== false;
  shotView.caddie.wanted = on;
  if (!on) return;
  const land = G.hole.land || 'coast';
  const W = outfit();
  const col = (id) => OUTFIT.find((p) => p.id === id)?.colors[W[id]] || (W[id]?.[0] === '#' ? W[id] : '#ececec');
  const place = PLACES[land]?.name || '';
  // (what's on the front of it: the place's own name, not the 'Old' or 'Royal' it starts with)
  const word = place.split(' ').find((w) => !/^(The|Old|New|Royal|Port|Los|Las|La|Le|Mount|Mt\.?|St\.?)$/.test(w)) || 'Golf';
  const mine = inCareer() ? CR.current().P[0].n.split(' ').pop() : '';
  const [shirt, cap] = [col('shirt'), col('cap')];
  const light = (q) => parseInt(q.slice(1, 3), 16) * 0.3 + parseInt(q.slice(3, 5), 16) * 0.59 + parseInt(q.slice(5, 7), 16) * 0.11 > 170;
  const panel = light(shirt) ? (light(cap) ? '#2a3140' : cap) : shirt;
  shotView.caddie.dress(c, land, { back: mine || word, front: word, number: String(11 + ((c.id.charCodeAt(0) * 7 + land.length * 13) % 80)) }, { main: panel === '#2a3140' ? '#e9e8e3' : '#f2f1ec', panel, trim: light(cap) ? '#c9a552' : cap, cover: panel });
  shotView.caddie.come();
}
/** "What do you think?" */
function askCaddie() {
  const who = caddieNow();
  if (!who || G.state !== 'aim' || pad.phase !== 'idle') return;
  if (!$('cadSays').classList.contains('hidden')) return hushCaddie();
  endPractice();
  simMenu(false);
  let a = null;
  try {
    a = advise(who, { G, clubs: usableClubs(), T: buildTerrain(G.hole) });
  } catch (e) {
    console.warn('The caddie is lost for words.', e);
  }
  if (!a) return;
  G.advice = a;
  $('cadName').textContent = who.name;
  const said = (s) => s.replace(/[&<>]/g, '');
  $('cadText').innerHTML = `${a.hi ? `<i>${said(a.hi)}</i> ` : ''}${said(handed(a.text))} <i>${said(a.bye)}</i>`;
  $('cadSays').classList.remove('hidden');
  // (you go over to him, and the camera with you: once a hole the whole of it, after that just the end)
  if (G.scenes !== 'off' && G.view === '3d') {
    const far = a.putt ? distToPin() : a.yards;
    const at = a.putt ? G.hole.pin : { x: G.ball.x + Math.sin(a.aim) * far, y: G.ball.y - Math.cos(a.aim) * far };
    const was = G.aim;
    if (shotView.startConfab({ ...G, aim: a.aim }, at, G.talked === G.hole || a.putt)) document.body.classList.add('confab');
    G.aim = was;
  }
  // (talking it over settles you, once a hole)
  if (G.talked !== G.hole) {
    G.talked = G.hole;
    feel(who.lift * 0.8);
  }
}
function hushCaddie() {
  shotView.endConfab();
  document.body.classList.remove('confab');
  $('cadSays').classList.add('hidden');
  G.advice = null;
}
function takeAdvice() {
  const a = G.advice;
  hushCaddie();
  if (!a || G.state !== 'aim') return;
  G.aimClub ??= G.clubIdx;
  if (!a.putt) {
    setClub(a.club);
    G.placed = a.yards;
  }
  G.aim = a.aim;
  updateAimDist();
  updateSlope();
  frameShot();
}
window.addEventListener('pointerdown', (e) => shotView.confab && !e.target.closest?.('#cadSays, #cadBtn') && hushCaddie(), true); // (a tap anywhere: on with it)
$('cadBtn').addEventListener('click', askCaddie);
$('cadShut').addEventListener('click', hushCaddie);
$('cadTake').addEventListener('click', takeAdvice);
/** A word from him as you walk off: only when it was something, one way or the other. */
function caddieWord(d) {
  const c = caddieNow();
  if (!c || G.simming || Math.abs(d) < 4.5 || Math.random() > 0.6) return;
  const a = d > 0 ? c.good : c.bad;
  setTimeout(() => hud.toast(`${c.name.split(' ')[0]}: “${a[Math.floor(Math.random() * a.length)]}”`, '', 2200), 700);
}
/** Buttons that come and go: read the green (lining up a putt), replay (until the next swing). */
function updateButtons() {
  const putting = G.state === 'aim' && G.club?.putter && G.mode !== 'range' && !G.replay && G.view === '3d';
  $('readBtn').classList.toggle('hidden', !putting);
  $('readBtn').classList.toggle('ask', !!putting && eyed < 3 && !G.read && !G.reading && distToPin() > 1.6);
  $('pracBtn').classList.toggle('hidden', !(G.state === 'aim' && G.club && !G.replay && !G.flyby && !G.teeing && G.view === '3d' && shotView.golfer.shown));
  $('pracName').textContent = G.prac === 'ready' ? 'Back to the Ball' : G.club?.putter ? 'Practice Stroke' : 'Practice Swing';
  $('backBtn').classList.toggle('hidden', G.prac !== 'ready');
  $('confBtn').classList.toggle('hidden', !(skillsNow() && !G.replay && !G.flyby && G.mode === 'range')); // (out on the course it's the brain in the corner)
  $('pracBtn').classList.toggle('busy', !!G.prac && G.prac !== 'ready');
  const nearPin = G.state === 'aim' && G.mode !== 'range' && !G.replay && G.view === '3d' && G.hole && (G.club?.putter || dist(G.ball.x, G.ball.y, G.hole.pin.x, G.hole.pin.y) < 25);
  $('pinBtn').classList.toggle('hidden', !nearPin);
  // (your last shot again: there till you've hit the next, whether or not you have the shot summary on)
  $('mullBtn').classList.toggle('hidden', !(G.prev && G.state === 'aim' && G.mode !== 'range' && !G.replay && !G.reading && !G.prac && !G.teeing && !partner.on));
  $('tapBtn').classList.toggle('hidden', !canTapIn());
  if (!putting && G.reading) setReading(false);
  $('replayTop').classList.toggle('hidden', !(G.replayData && !G.replay && (G.state === 'aim' || G.state === 'settle')));
  // face the target again: shown once you've turned away from where the game lined you up
  const turned = G.autoAimAt != null && (G.placed != null || Math.abs(Math.atan2(Math.sin(G.aim - G.autoAimAt), Math.cos(G.aim - G.autoAimAt))) > rad(G.club?.putter ? 0.03 : 0.3));
  $('reaimBtn').classList.toggle('hidden', !(G.state === 'aim' && !G.replay && !G.reading && turned));
  $('aimReset').classList.toggle('hidden', !turned);
  const ask = G.state === 'aim' && !G.replay && !G.reading && !G.flyby && !G.prac && !G.teeing && !pad.ghost && !G.simming && G.view === '3d' && pad.phase === 'idle' && !!caddieNow();
  $('cadBtn').classList.toggle('hidden', !ask);
  if (!ask && G.advice) hushCaddie();
  $('simBtn').classList.toggle('hidden', !(G.state === 'aim' && !G.replay && !G.reading && !G.flyby && !G.prac && !G.teeing && !pad.ghost && !G.simming && G.view === '3d'));
  // the hole preview: only before the hole's first shot
  const preview = G.state === 'aim' && G.mode === 'course' && G.strokes === 0 && !G.replay && !G.reading && !G.flyby;
  $('flyBtn').classList.toggle('hidden', !preview);
  $('quickBtn').classList.toggle('hidden', !(G.mode === 'range' && !G.replay && !G.flyby && ['aim', 'moving', 'settle'].includes(G.state)));
  $('qfLog').classList.toggle('hidden', !(G.mode === 'range' && G.quickFire && G.qfLog?.length && !G.replay));
  // zooming the whole-hole map
  const zoomable = G.overview && G.view === 'map' && G.state === 'aim' && !G.replay;
  $('mapZoom').classList.toggle('hidden', !zoomable);
  if (zoomable) {
    $('zoomIn').disabled = G.mapZoom >= MAP_ZOOM_MAX - 0.01;
    $('zoomOut').disabled = G.mapZoom <= 1.01;
  }
}

// ───────────────────────────── Flyover ─────────────────────────────

/**
 * What to know about a hole, in the order you come to it: water across the line, bunkers and ponds in
 * play beside it (left or right as you look down the hole, and how far from the tee), then the green.
 */
function flybyNotes(hole) {
  const line = hole.centerline;
  const tee = hole.tee;
  const segs = [];
  let total = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, ay] = line[i];
    const [bx, by] = line[i + 1];
    const l = Math.hypot(bx - ax, by - ay);
    segs.push({ ax, ay, dx: (bx - ax) / l, dy: (by - ay) / l, s0: total, l });
    total += l;
  }
  const project = (x, y) => {
    let best = null;
    for (const g of segs) {
      const t = clamp((x - g.ax) * g.dx + (y - g.ay) * g.dy, 0, g.l);
      const px = g.ax + g.dx * t;
      const py = g.ay + g.dy * t;
      const d = Math.hypot(x - px, y - py);
      if (!best || d < best.d) best = { d, s: g.s0 + t, side: g.dx * (y - py) - g.dy * (x - px) > 0 ? 'right' : 'left' };
    }
    return best;
  };
  const from = (x, y) => Math.round(dist(tee.x, tee.y, x, y));
  const notes = [];
  // water across the line of play
  let wet = null;
  for (let d = 0; d <= total; d += 2) {
    const g = segs.find((q) => d <= q.s0 + q.l) || segs[segs.length - 1];
    const x = g.ax + g.dx * (d - g.s0);
    const y = g.ay + g.dy * (d - g.s0);
    const w = surfaceAt(hole, x, y) === 'water';
    if (w && wet == null) wet = { d, x, y };
    if (!w && wet != null) {
      notes.push({ s: wet.d, e: d, html: `Water crosses · <b>${from(x, y)} y</b> to carry` });
      wet = null;
    }
  }
  // ponds beside it
  (hole.water || []).forEach((wd) => {
    if (wd.river) return;
    const p = project(wd.cx, wd.cy);
    if (p.d - Math.max(wd.rx, wd.ry) > hole.clear + 12 || p.d < Math.min(wd.rx, wd.ry)) return;
    notes.push({ s: p.s, html: `Water ${handed(p.side)} · <b>${from(wd.cx, wd.cy)} y</b>` });
  });
  // bunkers in play (the ones round the green are told with the green)
  let guard = 0;
  for (const b of hole.bunkers || []) {
    if (dist(b.cx, b.cy, hole.pin.x, hole.pin.y) < 32) {
      guard++;
      continue;
    }
    const p = project(b.cx, b.cy);
    if (p.d > hole.clear + 16) continue;
    notes.push({ s: p.s, html: `Bunker ${handed(p.side)} · <b>${from(b.cx, b.cy)} y</b>` });
  }
  notes.sort((a, b) => a.s - b.s);
  // (two things close together are told as one)
  const merged = [];
  for (const n of notes) {
    const last = merged[merged.length - 1];
    if (last && n.s - last.s < 22) last.html += ` &nbsp;·&nbsp; ${n.html}`;
    else merged.push({ ...n });
  }
  const g = hole.green;
  const deep = Math.round(Math.max(g.rx, g.ry) * 2);
  const green = { s: total, html: `The green · <b>${hole.length} y</b>${guard ? ` · ${guard} bunker${guard > 1 ? 's' : ''} guarding it` : ''} · ${deep} y deep` };
  return { notes: merged, green };
}

function startFlyby() {
  if (G.state !== 'aim' || G.flyby || G.replay || G.mode !== 'course' || G.strokes > 0 || !shotView.hole) return;
  endTeeUp();
  endPractice();
  const hole = G.hole;
  G.flyby = { t: 0, prevView: G.view, note: null, ...flybyNotes(hole) };
  $('flyEyebrow').textContent = `Hole ${hole.number} · Par ${hole.par}`;
  $('flyName').textContent = hole.name;
  $('flyYards').textContent = `${hole.length} yards`;
  $('flyNote').classList.remove('show');
  $('flyTitle').classList.remove('show');
  setView('3d');
  shotView.startFlyby();
  pad.setEnabled(false);
  document.body.classList.add('flyby');
  requestAnimationFrame(() => document.body.classList.add('fly-in'));
}

function endFlyby() {
  const F = G.flyby;
  if (!F) return;
  G.flyby = null;
  shotView.stopFlyby();
  document.body.classList.remove('flyby', 'fly-in');
  setView(F.prevView);
  pad.setEnabled(true);
  if (G.looking) doneLooking();
}

function updateFlyby(dt) {
  const F = G.flyby;
  const fb = shotView.flyby;
  if (!fb) return endFlyby();
  F.t += dt;
  $('flyTitle').classList.toggle('show', F.t > 0.3 && F.t < 2.9);
  // then what's coming up as the camera flies on towards it
  let note = null;
  if (F.t > 3.1) {
    const a = fb.alongNow ?? 0;
    // (water stays told until the camera is over its far bank)
    note = F.notes.find((n) => (n.e ?? n.s) > a + 12 && n.s < a + 160) || (a > fb.total - 90 ? F.green : null);
  }
  if (note !== F.note) {
    F.note = note;
    const el = $('flyNote');
    el.classList.remove('show');
    clearTimeout(F.swap);
    if (note)
      F.swap = setTimeout(() => {
        el.innerHTML = note.html;
        el.classList.add('show');
      }, 300);
  }
  if (fb.done) {
    F.hold = (F.hold || 0) + dt;
    if (F.hold > 1.6) endFlyby();
  }
}
$('flyBtn').addEventListener('click', startFlyby);
$('flyby').addEventListener('click', endFlyby);
/** The target back to where the game would have it, and the club it had for that. */
function reaim() {
  if (G.state !== 'aim') return;
  if (G.aimClub != null && G.mode !== 'range') setClub(G.aimClub);
  G.aimClub = null;
  if (G.mode === 'range') {
    G.aim = 0;
    G.placed = null;
  } else autoAim();
  updateAimDist();
  updateSlope();
  frameShot();
  if (aimer.on) Object.assign(shotView.plan, { yaw: G.aim, d: G.aimDist, turn: 0, tilt: 0 });
}
$('reaimBtn').addEventListener('click', reaim);
$('aimReset').addEventListener('click', reaim);
$('optTracer').addEventListener('click', (e) => {
  const v = e.target.closest('button')?.dataset.v;
  if (!v) return;
  G.tracer = v;
  savePref('pureSwing.tracerColor', v);
  applyPrefs();
});
applyPrefs();

/** Distance tiles for the result card. */
/** Your bests: a shot that's come to rest (or gone in) may be one. A new best gets a word. */
function noteRecords(holed) {
  if (G.mode === 'range' || G.replay || !G.shotStart || !G.hole || (skillsNow() && !inCareer()) || G.shot?.auto || G.guided) return;
  const s = G.shotStart;
  const p = G.hole.pin;
  const info = { club: G.club.name, hole: G.hole.name, course: currentCourse() };
  const news = [];
  const offer = (kind, v, label) => {
    if (inCareer() ? CR.record(kind, v, kind === 'approach') : offerRecord(kind, v, info) === 'new') news.push(label);
  };
  if (G.shot?.putt) {
    const ft = dist(s.x, s.y, p.x, p.y) * 3;
    if (holed && ft >= 3) offer('putt', ft, `Longest Putt Made · ${Math.round(ft)} ft`);
  } else {
    const total = dist(s.x, s.y, G.ball.x, G.ball.y);
    if (s.lie === 'tee' && G.hole.par >= 4) offer('drive', total, `Longest Drive · ${Math.round(total)} y`);
    if (G.carry != null) offer('carry', G.carry, `Longest Carry · ${Math.round(G.carry)} y`);
    // (an approach from 100 yd or more that finishes on the green)
    if (dist(s.x, s.y, p.x, p.y) >= 100 && (holed || G.lie === 'green')) {
      const ft = holed ? 0 : dist(G.ball.x, G.ball.y, p.x, p.y) * 3;
      offer('approach', ft, holed ? 'Closest Approach · Holed!' : `Closest Approach · ${ft < 10 ? ft.toFixed(1) : Math.round(ft)} ft`);
    }
  }
  if (news.length) setTimeout(() => hud.toast(`New Best! ${news[0]}`, 'good', 2800), 1100);
}

function shotOutcome() {
  const total = dist(G.shotStart.x, G.shotStart.y, G.ball.x, G.ball.y);
  if (G.shot?.putt) return [['Rolled', Math.round(total * 3), 'ft']];
  const rows = [];
  if (G.carry != null) rows.push(['Carry', Math.round(G.carry), 'y']);
  const back = G.carry != null && total < G.carry - 1;
  rows.push(['Total', Math.round(total), back ? 'y ↩' : 'y']);
  return rows;
}

/** Range quick fire: skip the roll-out (where the ball stops is already worked out) and score it. */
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
  if (!G.shot?.putt) outcome.push(['Offline', Math.abs(off) < 0.5 ? '0' : `${Math.round(Math.abs(off))}`, Math.abs(off) < 0.5 ? 'y' : `y ${sideLetter(off)}`]);
  if (G.best[G.club.id]) outcome.push(['Best', Math.round(G.best[G.club.id]), 'y']);
  hud.showResult({ banner, bad, outcome, next: 'Next Ball' });
  G.after = nextBall;
  if (!bad) sayFar();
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
  if (G.prev.conf != null) G.conf = G.prev.conf;
  G.prev = null;
  G.landMark = null;
  G.after = null;
  G.replayData = null;
  hud.hideReport();
  hud.setMulligan(false);
  hud.toast('Mulligan — Take It Again');
  prepareShot();
}

// ───────────────────────────── Clubs & aim ─────────────────────────────

const distToPin = () => dist(G.ball.x, G.ball.y, G.hole.pin.x, G.hole.pin.y);

/**
 * How the ground slopes under the ball, in degrees, for the way we're aiming:
 * along + = uphill towards the target; across + = ball above the feet (ground rising from the golfer to the ball).
 */
function updateSlope() {
  const H = buildTerrain(G.hole).heightAt;
  const b = G.ball;
  const f = fwd(G.aim);
  const r = right(G.aim);
  const d = 1.2;
  const deg = (a, c) => clamp(Math.atan2(H(b.x + a.x * d, b.y + a.y * d) - H(b.x - a.x * d, b.y - a.y * d), 2 * d) * c, -14, 14);
  const flat = G.lie === 'tee' || G.club.putter;
  G.slope = flat ? { along: 0, across: 0 } : { along: deg(f, 180 / Math.PI), across: deg(r, 180 / Math.PI) };
  tellLie();
}

/**
 * Reading a putt: how far the hole is above or below the ball (rise, yards; + uphill), and how long it
 * plays: how far the same stroke would send it on the level, from the slope the ball feels all along the line
 * (as the physics pulls it: downhill helps it on, uphill holds it back). Fringe in the way is already in the stroke.
 */
/**
 * Off the green: how far the hole is above or below the ball (rise, yards) and the distance the shot
 * plays (yards): going uphill the ball comes down sooner, so it plays longer; downhill, shorter.
 */
function shotRead() {
  if (G.club?.putter) return greenRead();
  if (!G.hole || G.mode === 'range') return null;
  const T = buildTerrain(G.hole);
  const b = G.ball;
  const p = G.hole.pin;
  const d = dist(b.x, b.y, p.x, p.y);
  if (d < 2) return null;
  const rise = T.heightAt(p.x, p.y) - T.heightAt(b.x, b.y);
  // (for a chip the full shot's figure is scaled down with the distance)
  const loss = elevationLoss(G.club, rise) * Math.min(1, d / Math.max(30, expectedCarry(G.club, G.lie)));
  return { rise, plays: Math.max(1, d + loss), yards: true };
}

function greenRead() {
  if (!G.club?.putter || !G.hole) return null;
  const T = buildTerrain(G.hole);
  const b = G.ball;
  const p = G.hole.pin;
  const d = dist(b.x, b.y, p.x, p.y);
  if (d < 0.5) return null;
  const rise = T.heightAt(p.x, p.y) - T.heightAt(b.x, b.y);
  const ux = (p.x - b.x) / d;
  const uy = (p.y - b.y) / d;
  const GK = (YD * PHYS.slopeScale) / 0.06;
  const N = Math.max(8, Math.ceil(d));
  let work = 0;
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N;
    const x = b.x + (p.x - b.x) * t;
    const y = b.y + (p.y - b.y) * t;
    const surf = surfaceAt(G.hole, x, y);
    let help; // m/s² along the line towards the hole
    if (surf === 'green') {
      const g = T.greenGrad(x, y);
      const m = Math.hypot(g.x, g.y);
      help = -GK * (g.x * ux + g.y * uy) * (m > 0.05 ? 0.05 / m : 1);
    } else {
      const g = T.groundGrad(x, y);
      const m = Math.hypot(g.x, g.y);
      help = m < 0.004 ? 0 : -(5 / 7) * GRAV * (g.x * ux + g.y * uy) * (m > 0.5 ? 0.5 / m : 1);
    }
    const roll = (SURF[surf] || SURF.rough).roll;
    work += Math.max(roll * 0.1, roll - help) * (d / N);
  }
  return { rise, plays: Math.max(d * 0.15, puttRoll(G.hole, b, Math.atan2(ux, -uy), Math.sqrt(2 * work * YD))) };
}

function pickClub() {
  const d = distToPin();
  if (G.lie === 'green' || G.lie === 'fringe') return setClub(CLUBS.findIndex((c) => c.putter));
  const usable = CLUBS.map((c, i) => ({ c, i }))
    // No driver off the deck, and no fairway wood out of deep rough or sand.
    .filter((o) => !o.c.putter && (o.c.id !== 'DR' || G.lie === 'tee') && (o.c.id !== '2W' || G.lie === 'tee' || G.lie === 'fairway') && (o.c.id !== '3W' || (G.lie !== 'deep' && G.lie !== 'bunker')))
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
  if (G.club.putter && G.shape) setShape(0);
  shotView.setClub(G.club);
  hud.setClub(G.club, expectedCarry(G.club, G.lie));
  document.body.classList.toggle('putting', !!G.club.putter);
  if (changed && G.club.putter && G.hole) fitPutt();
  syncBag();
  tellLie();
  $('spinCtl').classList.toggle('disabled', !!G.club.putter);
  updateAimDist();
}

/** How the ball's lying: on the swing pad, and in the shot's settings. */
function tellLie() {
  {
    // (the grass on the pad leans with the wind out there, as it is from where you're facing)
    const f = fwd(G.aim);
    const [vx, vy] = [G.wind?.vx || 0, G.wind?.vy || 0];
    const k = (0.05 + 0.011 * Math.min(18, Math.hypot(vx, vy))) / Math.max(1, Math.hypot(vx, vy));
    pad.breeze = [(vx * -f.y + vy * f.x) * k, -(vx * f.x + vy * f.y) * k];
  }
  pad.lie = { ...hud.setLie(G.lie, G.club, G.slope, shotRead()), key: G.lie, land: G.hole?.land || '' };
  pad.drawnAt = 0;
}

/** How far off the ring is: where you've put it, or the flag if that's in reach, or as far as this club goes. And how hard a swing that is. */
function updateAimDist() {
  G.aimPower = 1;
  if (G.club.putter) return void (G.aimDist = clamp(distToPin(), 2, PUTT_MAX));
  const most = expectedCarry(G.club, G.lie);
  const straight = G.mode !== 'range' && G.hole?.pin && Math.abs(Math.sin((headingTo(G.ball.x, G.ball.y, G.hole.pin.x, G.hole.pin.y) - G.aim) / 2)) < 0.05;
  G.aimDist = Math.min(most, G.placed ?? (straight ? distToPin() : most));
  // (uphill it takes more, downhill less)
  let plays = G.aimDist;
  if (G.mode !== 'range' && G.hole?.pin) {
    const T = buildTerrain(G.hole);
    const f = fwd(G.aim);
    plays += elevationLoss(G.club, T.heightAt(G.ball.x + f.x * G.aimDist, G.ball.y + f.y * G.aimDist) - T.heightAt(G.ball.x, G.ball.y)) * Math.min(1, G.aimDist / Math.max(30, most));
  }
  G.aimPower = Math.pow(clamp(plays / most, 0.02, 1), 1 / 1.08);
  pad.drawnAt = 0;
}
const usableClubs = () => CLUBS.map((c, i) => ({ c, i })).filter((o) => !o.c.putter && (o.c.id !== 'DR' || G.lie === 'tee' || G.mode === 'range') && (o.c.id !== '2W' || ['tee', 'fairway'].includes(G.lie) || G.mode === 'range') && (o.c.id !== '3W' || !['deep', 'bunker'].includes(G.lie)));
const aimer = new Aimer(shotView, G, {
  ready: () => G.state === 'aim' && G.view === '3d' && !G.replay && !G.flyby && !G.teeing && !G.prac && !G.reading && pad.phase === 'idle' && !!shotView.hole,
  flight: asCalled,
  shape: (by) => setShape(clamp(Math.round((G.shape + by) * 2) / 2, -1, 1)),
  called: callName,
  hasLooked: pref('pureSwing.looked', '0', (v) => v === '1') === '1',
  looked: () => savePref('pureSwing.looked', '1'),
  most: () => (G.club.putter ? PUTT_MAX : Math.max(...usableClubs().map((o) => expectedCarry(o.c, G.lie)))),
  opened: (on) => {
    openBag(false);
    if (!on) return updateSlope();
    endPractice();
    if (pad.spinOpen) pad.openSpin(false);
  },
  turn: (dx, t) => turnAim(dx, t),
  turned() {
    updateAimDist();
    frameShot();
    updateSlope();
  },
  set(heading, yards, done) {
    G.aim = heading;
    if (G.club.putter) return;
    G.placed = yards;
    G.aimClub ??= G.clubIdx;
    if (done && G.mode !== 'range') {
      // (let go: the club that's made for that far comes out of the bag)
      const fit = usableClubs().filter((o) => expectedCarry(o.c, G.lie) >= yards - 1.5).sort((a, b) => a.c.carry - b.c.carry)[0];
      if (fit && fit.i !== G.clubIdx) setClub(fit.i);
    } else if (yards > expectedCarry(G.club, G.lie) + 1) {
      const fit = usableClubs().filter((o) => expectedCarry(o.c, G.lie) >= yards - 1.5).sort((a, b) => a.c.carry - b.c.carry)[0];
      if (fit) setClub(fit.i);
    }
    updateAimDist();
  },
});
makeBag({
  clubs: CLUBS,
  now: () => G.clubIdx,
  pick: (i) => changeClub(i - G.clubIdx),
  yards: (c) => (c.putter ? '' : `${Math.round(expectedCarry(c, G.lie))} y`),
  ready: () => G.state === 'aim' && !G.replay && !G.flyby && !aimer.on,
});
$('pfClub').addEventListener('click', () => openBag(!bagOpen()));
{
  const how = matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click';
  $('pfChange').textContent = `${how} to Change`;
  $('pfTip').textContent = `${how} Ball to Shape Shot`;
}
// (a mouse's wheel over the pad: through the bag, or the putter's scale; a notch at a time)
let wheeled = 0;
$('pad').addEventListener('wheel', (e) => {
  e.preventDefault();
  if (G.state !== 'aim' || pad.phase !== 'idle' || pad.spinOpen || performance.now() - wheeled < 130 || Math.abs(e.deltaY) < 4) return;
  wheeled = performance.now();
  if (G.club.putter) stepPutt(Math.sign(e.deltaY));
  else changeClub(Math.sign(e.deltaY));
}, { passive: false });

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
      // at the point on the line where the ball should finish (carry and some roll), so a straight shot
      // stays on the fairway round a bend instead of running through it
      const reach = Math.min(d - 8, carry + G.club.roll * 0.6);
      for (let i = closest; i < line.length; i++) {
        if (dist(line[i][0], line[i][1], ball.x, ball.y) >= reach) {
          [tx, ty] = line[i];
          break;
        }
      }
    }
  }
  G.aim = headingTo(ball.x, ball.y, tx, ty);
  G.autoAimAt = G.aim;
  G.placed = null;
  updateAimDist();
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
  hud.setStatus({ strokes: G.strokes, toPin: distToPin(), onGreen: G.lie === 'green' || G.lie === 'fringe', lie: G.lie, up: pinUp() * 3 });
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
    G.mapFit = { ...G.camTarget };
    if (G.mapZoom > 1.01 && G.mapCenter) G.camTarget = { ...G.mapCenter, scale: G.mapFit.scale * G.mapZoom };
    return;
  }
  const b = G.ball;
  const f = fwd(G.aim);
  const pts = [[b.x, b.y], [b.x + f.x * G.aimDist, b.y + f.y * G.aimDist]];
  if (G.club.putter || distToPin() < 70) pts.push([G.hole.pin.x, G.hole.pin.y]);
  fitCamera(pts, G.club.putter ? 8 : 16);
}

// ── Zooming and panning the whole-hole map ──
const MAP_ZOOM_MAX = 5;
function resetMapZoom() {
  G.mapZoom = 1;
  G.mapCenter = null;
}
/** Keep the zoomed map over the hole. */
function clampMapCenter(c) {
  const { w, h } = G.hole.bounds;
  return { x: clamp(c.x, 0, w), y: clamp(c.y, 0, h) };
}
/** Zoom the map by f, keeping the course under screen point (sx, sy) where it is. */
function zoomMapAt(f, sx, sy, instant) {
  if (!G.overview || !G.mapFit) return;
  const fit = G.mapFit;
  const z = clamp(G.mapZoom * f, 1, MAP_ZOOM_MAX);
  const from = instant ? G.cam : G.camTarget;
  const w = renderer.toWorld(sx, sy, from);
  const s = fit.scale * z;
  G.mapZoom = z;
  G.mapCenter = z <= 1.01 ? null : clampMapCenter({ x: w.x - (sx - renderer.vcx) / s, y: w.y - (sy - renderer.vcy) / s });
  G.camTarget = G.mapCenter ? { ...G.mapCenter, scale: s } : { ...fit };
  if (instant) G.cam = { ...G.camTarget };
}
/** Slide the zoomed map by a drag of (dx, dy) screen pixels. */
function panMap(dx, dy) {
  if (!G.overview || !G.mapCenter) return;
  const s = G.camTarget.scale;
  G.mapCenter = clampMapCenter({ x: G.mapCenter.x - dx / s, y: G.mapCenter.y - dy / s });
  G.camTarget = { ...G.mapCenter, scale: s };
  G.cam = { ...G.camTarget };
}
// (the buttons zoom in on where the shot is aimed, while it's on screen)
const zoomCentre = () => {
  const f = fwd(G.aim);
  const c = G.camTarget;
  const sx = renderer.vcx + (G.ball.x + f.x * G.aimDist - c.x) * c.scale;
  const sy = renderer.vcy + (G.ball.y + f.y * G.aimDist - c.y) * c.scale;
  return sx > 0 && sx < renderer.W && sy > 0 && sy < renderer.H ? [sx, sy] : [renderer.vcx, renderer.vcy];
};
$('zoomIn').addEventListener('click', () => zoomMapAt(1.6, ...zoomCentre()));
$('zoomOut').addEventListener('click', () => zoomMapAt(1 / 1.6, ...zoomCentre()));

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
  G.now = now;
  crowd.hush(G.state === 'aim' && (pad.phase === 'back' || pad.phase === 'down' || pad.phase === 'address'), G.state !== 'aim' || pad.phase !== 'idle', G.state === 'aim' && !!G.club?.putter);
  // (once it's well on its way, the swing pad and the club make way for the picture on a phone)
  const away = G.view === '3d' && !G.replay && (G.state === 'moving' ? now - pad.impactAt > (G.shot?.tapIn ? 0 : G.shot?.putt ? 1300 : 1700) : !!shotView.away && !['aim', 'title'].includes(G.state));
  if (away !== !!shotView.away) {
    document.body.classList.toggle('away', away);
    G.awayAt = now;
    shotView.setAway(away);
  }
  const inAir = away && G.state === 'moving';
  if (inAir !== G.inAir) document.body.classList.toggle('in-air', (G.inAir = inAir));
  // (and everything else with them, till it's time for the next one)
  const bare = away && (G.state === 'moving' || G.state === 'settle');
  if (bare !== G.bare) document.body.classList.toggle('bare', (G.bare = bare));
  showTick(dt);
  practiceTick(now);
  teeUpTick();
  tapTick(dt);
  simTick(now);
  updateButtons();
  if (G.mode === 'range') quickFireTick(now);
  if (G.sitting && shotView.golfer.shown && !partner.on && !show.on && G.view === '3d') {
    // (his picture, for the leaderboard: drawn over straight afterwards)
    G.sitting = false;
    cup.face = shotView.faceShot()?.toDataURL('image/jpeg', 0.85) || '';
    if (cup.now) saveCup(cup);
  }
  if (partner.on) {
    partner.tick(dt);
    return updateCamera(dt);
  }
  if (G.flyby) return updateFlyby(dt);
  if (G.replay) {
    updateReplay(dt);
    updateCamera(dt);
    return;
  }
  if (G.state === 'moving') {
    // Real time in 3D; quicker on the map; fast-forward on top.
    const rate = (G.view === 'map' && !G.shot.putt ? 1.6 : 1) * (G.fast ? 4 : 1) * slowly(G.shot);
    G.shotClock += dt * rate;
    runCamPlan(G.shotClock);
    const px = G.ball.x;
    const py = G.ball.y;
    G.prevBall = { x: px, y: py };
    const ev = advance(G.shot, dt * rate);
    G.ball.x = G.shot.x;
    G.ball.y = G.shot.y;
    G.ball.z = G.shot.z;
    G.ballSpeed = dt > 0 ? dist(px, py, G.ball.x, G.ball.y) / (dt * rate) : 0;
    if (G.shot.phase === 'flight') {
      const last = G.trail[G.trail.length - 1];
      if (dist(last.x, last.y, G.ball.x, G.ball.y) > 0.8) G.trail.push({ x: G.ball.x, y: G.ball.y });
    }
    const groundSpeed = G.ball.z < 0.01 && dt > 0 ? dist(px, py, G.ball.x, G.ball.y) / dt : 0;
    sfx.rolling(groundSpeed * 0.9144, surfaceAt(G.hole, G.ball.x, G.ball.y));
    if (ev) onShotEvent(ev, now);
    // quick fire: a moment to see it land, then on to the next ball
    if (G.state !== 'moving') {
      sfx.rolling(0);
      setFast(false);
    }
  } else if (G.state === 'settle' || G.state === 'holed') {
    if (G.state === 'holed') {
      G.sink = Math.max(0, G.sink - dt * 2.5);
      dropInCup(dt);
    }
    G.timer -= dt;
    // Wait for the result card to be closed before moving on.
    if (G.timer <= 0 && G.after && !hud.reportOpen() && !G.guided) {
      const fn = G.after;
      G.after = null;
      fn();
    }
  }
  updateCamera(dt);
}

function showSpeed(now) {
  speed.n++;
  if (speed.last) speed.worst = Math.max(speed.worst, now - speed.last);
  speed.last = now;
  const t = now - speed.at;
  if (t < 500) return;
  // (counted all the time, and shown with the meter on or the sliders open)
  if (!speed.on && !$('optVis').offsetParent) return void Object.assign(speed, { n: 0, at: now, worst: 0 });
  const fps = Math.round((speed.n * 1000) / t);
  const S = shotView.stage;
  visuals.fps(fps);
  $('fpsNum').textContent = fps;
  $('fps').dataset.how = fps >= 50 ? 'good' : fps >= 30 ? 'ok' : 'bad';
  $('fpsMore').innerHTML = `slowest ${Math.round(speed.worst)} ms<br>${LEVELS[shotView.level]?.label} · ${Math.round((S.mode === 'kept' ? 1 : S.moving) * 100)}% sharp<br>${shotView.chip.name.replace(/[<&]/g, '')}`;
  Object.assign(speed, { n: 0, at: now, worst: 0 });
}

let last = performance.now();
function loop(now) {
  // (behind the start screen a phone draws every other frame: half the work, and half the battery)
  if (show.on && LITE.on && now - last < 26) return void requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  dressFor();
  // (the career's pages cover everything: nothing to draw behind them)
  if (document.body.classList.contains('in-career')) return void requestAnimationFrame(loop);
  if (G.hole) update(dt, now);
  // Only draw the layers that can be seen (the fade between them takes ~0.45s).
  const fading = now - G.viewChangedAt < 600;
  if (G.view === 'map' || fading) renderer.draw({ ...G, ballHidden: G.state === 'done', sink: G.sink }, now);
  if ((G.view === '3d' || fading) && shotView.hole) {
    const by = partner.on ? partner : show.on ? show : null;
    if (by) shotView.update(dt * (by.rate || 1), now, by.G, by.swing());
    else if (fitting) shotView.update(dt, now, fitting, { stage: 'address' });
    else shotView.update(dt, now, G, swingState(now));
    shotView.render();
  }
  showSpeed(now);
  hud.setWindView(G.view === '3d' && shotView.hole ? shotView.viewHeading() : 0);
  // (what it's lying on, and what's in his hands)
  Object.assign(pad, { spin: G.spin, club: G.club, loftAdj: G.loftAdj, stance: G.club?.putter ? 0 : G.stance });
  aimer.draw(G.state === 'aim' && G.view === '3d' && !G.replay && !G.flyby && !G.teeing && !G.prac && !G.reading && !G.tap && !partner.on && !show.on && !!shotView.hole && pad.phase === 'idle' && !shotView.snapCamera);
  if (G.state === 'aim') pad.want = G.club?.putter || !G.hole || G.mode === 'range' ? 1 : G.aimPower;
  {
    const k = nervesNow();
    pad.tremble(k, now, (n) => {
      sfx.heartbeat(n);
      if (n > 0.6) navigator.vibrate?.(Math.round(14 * n));
    });
    shotView.golfer.tense = k;
    body.beat(k, pad.shaking ? pad.thump || 0 : 0);
    if (k > 0.3 && !G.toldNerves) {
      G.toldNerves = true;
      hud.toast('Big Moment. Steady Hands!', 'warn', 2200);
    }
  }
  if (!shotView.away || now - G.awayAt < 700) pad.draw(now); // (once it's faded there's nothing to draw)
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// ───────────────────────────── Input ─────────────────────────────

let aimPointer = null;
let aimBefore = 0;
const touches = new Map();
let pinch = null;
let drag = null; // one finger on the zoomed-in map: a drag slides it, a tap aims
const pinchNow = () => {
  const [a, b] = [...touches.values()];
  return { d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
};
function aimAt(e) {
  const w = renderer.toWorld(acrossOf(e), e.clientY, G.cam);
  if (dist(w.x, w.y, G.ball.x, G.ball.y) < 1) return;
  G.aim = headingTo(G.ball.x, G.ball.y, w.x, w.y);
}
canvas.addEventListener('pointerdown', (e) => {
  touches.set(e.pointerId, { x: acrossOf(e), y: e.clientY });
  if (touches.size === 2 && G.overview && G.state === 'aim') {
    // a second finger: pinch to zoom the map (and leave the aim as it was)
    if (aimPointer != null) G.aim = aimBefore;
    aimPointer = null;
    pinch = pinchNow();
    drag = null;
    return;
  }
  if (G.state !== 'aim' || aimPointer != null || pinch) return;
  if (G.overview && G.mapZoom > 1.01) {
    drag = { id: e.pointerId, x: acrossOf(e), y: e.clientY, moved: false };
    canvas.setPointerCapture(e.pointerId);
    return;
  }
  aimPointer = e.pointerId;
  aimBefore = G.aim;
  canvas.setPointerCapture(e.pointerId);
  aimAt(e);
});
canvas.addEventListener('pointermove', (e) => {
  if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: acrossOf(e), y: e.clientY });
  if (pinch && touches.size >= 2) {
    const p = pinchNow();
    zoomMapAt(p.d / pinch.d, p.x, p.y, true);
    panMap(p.x - pinch.x, p.y - pinch.y);
    pinch = p;
    return;
  }
  if (drag && e.pointerId === drag.id) {
    if (!drag.moved && Math.hypot(acrossOf(e) - drag.x, e.clientY - drag.y) < 8) return;
    if (drag.moved) panMap(acrossOf(e) - drag.x, e.clientY - drag.y);
    drag.moved = true;
    drag.x = acrossOf(e);
    drag.y = e.clientY;
    return;
  }
  if (e.pointerId === aimPointer && G.state === 'aim') aimAt(e);
});
const endAim = (e) => {
  touches.delete(e.pointerId);
  if (pinch && touches.size < 2) pinch = null;
  if (drag && e.pointerId === drag.id) {
    const tap = !drag.moved && e.type === 'pointerup';
    drag = null;
    if (tap && G.state === 'aim') {
      aimAt(e);
      frameShot();
    }
    return;
  }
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
    if (G.overview && G.state === 'aim') return zoomMapAt(Math.exp(-e.deltaY * 0.0015), acrossOf(e), e.clientY, false);
    G.userZoom = clamp(G.userZoom * Math.exp(-e.deltaY * 0.0012), 0.4, 3);
    if (G.state === 'aim') frameShot();
  },
  { passive: false }
);

window.addEventListener('keydown', (e) => {
  if (partner.on && (e.key === 'Escape' || e.key === ' ')) {
    e.preventDefault();
    return partner.end();
  }
  if (G.flyby && (e.key === 'Escape' || e.key === ' ')) {
    e.preventDefault();
    return endFlyby();
  }
  if (G.state !== 'aim') return;
  if (G.teeing && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    return endTeeUp();
  }
  const back = HAND.left ? 'ArrowRight' : 'ArrowLeft';
  const by = rad((e.shiftKey ? 2 : 0.25) * (G.club?.putter ? 0.2 : 1));
  if (e.key === back) G.aim -= by;
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') G.aim += by;
  else if (e.key === 'ArrowUp') changeClub(-1);
  else if (e.key === 'ArrowDown') changeClub(1);
  else if ((e.key === 'p' || e.key === 'P') && !e.ctrlKey && !e.metaKey) practiceSwing();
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
  if (!renderer.photo) shotView.onForest(true);
  if (G.state === 'aim' && G.view === '3d' && !G.overview) aimer.open(!aimer.on);
  else if (G.state === 'aim') {
    G.overview = !G.overview;
    resetMapZoom();
    frameShot();
    setView(G.overview ? 'map' : '3d');
  } else if (G.state === 'moving' || G.state === 'settle') {
    setView(G.view === '3d' ? 'map' : '3d');
  }
  $('mapBtn').classList.toggle('on', G.view === 'map' || aimer.on);
});

// Difficulty (remembered on this device): how forgiving the swing is.
const LEVEL_KEY = 'pureSwing.level';
function applyLevel(level) {
  setDifficulty(level === 'realism' ? 'expert' : level, !!TUNING.zone);
  myLevel = TUNING.level;
  G.padKey = null;
  syncZone();
  for (const b of document.querySelectorAll('#levelPick button')) {
    const on = b.dataset.level === TUNING.level;
    b.classList.toggle('on', on);
    b.setAttribute('aria-checked', String(on));
  }
  const note = { beginner: 'Huge Ball, Almost Anything Works', easy: 'Close Is Good Enough', medium: 'Some Help on Mis-hits', hard: 'A Little Help', expert: 'Every Fault Counts' };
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
      localStorage.setItem(LEVEL_KEY, myLevel);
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
  $('optSound').classList.toggle('muted', m);
  $('optSound').querySelector('span').textContent = m ? 'Sound Off' : 'Sound On';
}
let startMuted = false;
try {
  startMuted = localStorage.getItem(SOUND_KEY) === '1';
} catch {
  /* storage blocked */
}
applySound(startMuted);
$('optSound').addEventListener('click', () => $('soundToggle').click());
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
  document.body.classList.toggle('fast', on);
}

// A touch anywhere while the ball's on its way hurries it along; another takes you straight to where it finishes, and the next one on.
let tapped = null;
document.body.classList.toggle('tell-fast', pref('pureSwing.skipped', '0', (v) => v === '1') !== '1'); // (how, till you've done it)
window.addEventListener('pointerdown', (e) => {
  tapped = e.target.closest?.('#view3d, #world, #pad') ? { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId } : null;
}, true);
window.addEventListener('pointerup', (e) => {
  const a = tapped;
  tapped = null;
  if (!a || a.id !== e.pointerId || e.timeStamp - a.t > 400 || Math.hypot(e.clientX - a.x, e.clientY - a.y) > 9 || G.replay || G.flyby || partner.on) return;
  if (G.state === 'moving') {
    if (!G.fast) setFast(true);
    else {
      toTheEnd();
      savePref('pureSwing.skipped', '1');
      document.body.classList.remove('tell-fast');
    }
  } else if (G.state === 'settle' && G.quick && !shotView.onGolfer) G.timer = Math.min(G.timer, 0.05);
}, true);
/** The rest of the shot at once. */
function toTheEnd() {
  const s = G.shot;
  G.hurry = true;
  for (let i = 0; i < 6000 && G.state === 'moving' && G.shot === s; i++) {
    G.shotClock += 1 / 60;
    const ev = advance(s, 1 / 60);
    Object.assign(G.ball, { x: s.x, y: s.y, z: s.z });
    if (ev) onShotEvent(ev, performance.now());
  }
  G.hurry = false;
  runCamPlan(G.shotClock);
  sfx.rolling(0);
  setFast(false);
}

/** Turn where it's aimed by a drag of so many px: slowly, so it can be put just there (a putt's finer still); a quick flick goes further. */
let turnAt = 0;
function turnAim(dx, t) {
  const speed = Math.abs(dx) / Math.max(4, t - turnAt); // (px a millisecond)
  turnAt = t;
  const flick = 1 + 2.2 * clamp((speed - 0.35) / 1.2, 0, 1);
  G.aim += dx * (G.club?.putter ? 0.00028 : 0.00085) * flick;
}
// 3D view: while aiming, drag sideways to turn; while watching the landing, drag to swivel the camera.
const view3d = $('view3d');
let turnPointer = null;
let turnX = 0;
let turnY = 0;
let swiveling = false;
view3d.addEventListener('wheel', (e) => {
  if (!aimer.on) return;
  e.preventDefault();
  aimer.zoom(shotView.plan.zoom * Math.exp(e.deltaY * 0.0012));
}, { passive: false });
view3d.addEventListener('pointerdown', (e) => {
  if (aimer.on) {
    try {
      view3d.setPointerCapture(e.pointerId);
    } catch {
      /* (let go already) */
    }
    return aimer.down(e);
  }
  swiveling = shotView.canSwivel() && (G.state !== 'aim' || shotView.mode === 'read');
  if (G.state !== 'aim' && !swiveling) return;
  turnPointer = e.pointerId;
  turnX = acrossOf(e);
  turnY = e.clientY;
  view3d.setPointerCapture(e.pointerId);
});
view3d.addEventListener('pointermove', (e) => {
  if (aimer.on) return aimer.move(e);
  if (e.pointerId !== turnPointer) return;
  if (swiveling) shotView.swivel(acrossOf(e) - turnX, e.clientY - turnY);
  else if (G.state === 'aim') turnAim(acrossOf(e) - turnX, e.timeStamp);
  turnX = acrossOf(e);
  turnY = e.clientY;
});
const endTurn = (e) => {
  if (aimer.on) return aimer.up(e);
  if (e.pointerId !== turnPointer) return;
  turnPointer = null;
  if (!swiveling) {
    updateAimDist();
    frameShot();
    updateSlope();
  }
  swiveling = false;
};
view3d.addEventListener('pointerup', endTurn);
view3d.addEventListener('pointercancel', endTurn);
$('mulligan').addEventListener('click', mulligan);

// Set-up: drag the club face for loft, the feet for stance. Double-tap either to reset.
function updateSetup() {
  syncSplash();
  hud.setSetup(G.club, G.loftAdj, G.stance, strainNow());
  updateShotBtn();
  if (pad.phase === 'idle') syncZone();
  shotView.golfer.setStance(stanceSeen());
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
    x0 = acrossOf(e);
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
    if (onMove(acrossOf(e) - x0, e.clientY - y0)) {
      x0 = acrossOf(e);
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
let spinPointer = null;
const setSpinFrom = (e) => {
  const r = spinBall.getBoundingClientRect();
  G.spin = clamp(-(e.clientY - (r.top + r.height / 2)) / (r.height * 0.36), -mostSpin(), mostSpin());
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
  syncFoot();
  $('shotName').textContent = G.club.putter ? 'Putt' : m ? m.name : 'Custom';
  $('shotBtn').classList.toggle('disabled', !!G.club.putter);
  const list = shotsFor(G.club);
  const key = list.map((p) => p.id).join() + '|' + (m?.id || '');
  if (key !== G.bagKey) {
    G.bagKey = key;
    $('bagShots').innerHTML = list.length > 1 ? list.map((p) => `<button data-shot="${p.id}" title="${p.note}"${p.id === m?.id ? ' class="on"' : ''}>${p.name}</button>`).join('') : '';
  }
  $('shotBtn').classList.toggle('stock', !!G.club.putter || m?.id === 'stock' || m?.name === 'Stock');
  // the open options panel follows the club (a putter has no quick shots)
  if (document.body.classList.contains('opts-open')) {
    if (G.club.putter) setOpts(false);
    else openShotMenu();
  }
}

$('bagShots').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  const p = b && SHOTS.find((q) => q.id === b.dataset.shot);
  if (p) applyShot(p);
});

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
    b.innerHTML = `<b>${p.name}</b><small>${handed(p.note)}</small>`;
    b.addEventListener('click', () => {
      applyShot(p);
      setOpts(false);
    });
    menu.append(b);
  }
  menu.classList.remove('hidden');
  $('shotBtn').setAttribute('aria-expanded', 'true');
}
$('shotBtn').addEventListener('click', () => {
  if (G.state !== 'aim') return;
  if (!G.club.putter) setOpts(!document.body.classList.contains('opts-open'));
});
document.addEventListener('pointerdown', (e) => {
  if (document.body.classList.contains('opts-open') && !e.target.closest('#bottomLeft')) setOpts(false);
});
applyCompact();
hud.setSpin(0);
try {
  pad.spinTip = !localStorage.getItem('pureSwing.spinSeen'); // (till you've tried it)
} catch {
  /* private browsing */
}

/** Start a round once the course and the golfer are ready to be seen (at most a few seconds more). */
async function whenReady(btn, go) {
  if (btn.classList.contains('waiting')) return;
  const b = btn.querySelector('b') || btn;
  const name = b.textContent;
  btn.classList.add('waiting');
  b.textContent = 'Getting Ready…';
  if (!document.body.classList.contains('course-ready')) await Promise.race([shotView.whenReady, new Promise((ok) => setTimeout(ok, 90000))]);
  // (a moment for it to be seen: laying out a hole takes a second or so, the first time)
  await new Promise((ok) => setTimeout(ok, 40));
  try {
    await go();
  } finally {
    btn.classList.remove('waiting');
    // (unless it says something else by now)
    if (b.textContent === 'Getting Ready…') b.textContent = name;
  }
}
/** A new round: level-headed again. */
function freshRound() {
  PURE.round = [];
  G.skilled = G.autoRound = false;
  G.conf = 50;
  G.hot = false;
}
// Golfer Skills, on trial: straight to the range with the sliders beside the pad (or from the menu, wherever you are)
for (const [id, tab] of [['skillsBtn', 'skills'], ['gearBtn', 'gear']])
  $(id).addEventListener('click', () => {
    sfx.initAudio();
    whenReady($(id), () => {
      G.skills.on = true;
      saveSkills();
      startRangeNow();
      openPanel(true, tab);
    });
  });
// The front page's own pages: home, the ways to play, your golfer, and the options
const menuPage = (to) => {
  for (const p of document.querySelectorAll('.menu-page')) p.classList.toggle('hidden', p.dataset.page !== to);
  $('title').dataset.page = to;
  // (the settings are the very ones in the menu while you play: they move over here to be seen)
  if (to === 'options') {
    $('frontOpts').append($('setBody'));
    $('frontOpts').scrollTop = 0;
    applyPrefs();
  }
  document.querySelector('.menu-main').scrollTop = 0;
};
for (const b of document.querySelectorAll('[data-to]')) b.addEventListener('click', () => menuPage(b.dataset.to));
menuPage('home');
window.addEventListener('keydown', (e) => e.key === 'Escape' && !document.querySelector('.overlay:not(#title):not(.hidden)') && !document.body.classList.contains('dressing') && menuPage('home'));
$('optSkills').addEventListener('click', () => {
  setOptsMenu(false);
  openPanel(true);
});
/**
 * Mind and body, in the corner: a brain that's as green as he's sure of himself, and a heart monitor that runs as fast as his heart does.
 */
const body = {
  was: '',
  rate: 0,
  glow: 0,
  energy: () => (inCareer() ? Math.round(G.tourney.career.energy ?? 100) : 100),
  mind: () => Math.round(skillsNow() ? G.conf : clamp(78 - 66 * (pad.nerves || 0), 0, 100)),
  beat(k, thump) {
    const show = G.state !== 'title' && !G.replay && !G.flyby && !!G.hole && G.mode !== 'range';
    const mind = this.mind();
    const rate = Math.round((62 + 76 * k + (100 - this.energy()) * 0.14) / 2) * 2;
    const key = [show, mind, rate, G.hot, this.energy()].join();
    if (key !== this.was) {
      this.was = key;
      this.rate = rate;
      $('mindBody').classList.toggle('hidden', !show);
      const tone = (v) => (v < 35 ? '#ff7d5c' : v < 60 ? '#ffd640' : '#62e08c');
      $('mbMind').style.cssText = `--c:${G.hot ? '#3dff8f' : tone(mind)};--at:${mind}%`;
      $('mbMind').querySelector('b').textContent = mind;
      $('mbBody').style.cssText = `--c:${rate > 112 ? '#ff6a4d' : rate > 88 ? '#ffd640' : '#62e08c'};--beat:${(60 / rate).toFixed(2)}s`;
      $('mbBody').querySelector('b').textContent = rate;
    }
    // (when it's really going, the edges of everything go dark with it)
    const glow = k > 0.35 ? Math.round(thump * k * 50) / 50 : 0;
    if (glow !== this.glow) $('beat').style.opacity = this.glow = glow;
  },
};
$('mbMind').addEventListener('click', () => hud.toast(skillsNow() ? `Mind: Confidence ${body.mind()}. ${G.hot ? 'In the Zone!' : 'Good Shots Raise It, Bad Ones Drop It'}` : `Mind: ${body.mind() > 60 ? 'Calm and Clear' : body.mind() > 35 ? 'A Little Tense' : 'Racing'}`, '', 2600));
$('mbBody').addEventListener('click', () => hud.toast(`Body: Heart ${body.rate} bpm${inCareer() ? `, Energy ${body.energy()}` : ''}. ${body.rate > 100 ? 'Your Hands Are Shaking' : 'Steady Hands'}`, '', 2600));
$('confBtn').addEventListener('click', () => (inCareer() ? hud.toast(`Confidence ${Math.round(G.conf)}`, '', 1500) : openPanel(!panelOpen())));
/** What he's wearing and playing with: the career's while you're in it, and your own again after. */
/** Another sort of ball in play (see playBall). */
function newBall(look) {
  if (!playBall(look)) return;
  shotView.ball.material.color.set(ballColor());
  spinBall.style.backgroundImage = `url(${golfBallURL(96)})`;
}
let dressedAs = '';
function dressFor() {
  const C = CR?.current();
  const on = C && (inCareer() || document.body.classList.contains('in-career'));
  const as = on ? JSON.stringify([C.on, C.spon?.id, C.zip, C.wear, C.build]) : '';
  if (as === dressedAs) return;
  dressedAs = as;
  if (on) {
    Object.assign(STYLE, { driver: null, wood: null, iron: null, putt: null, putter: 'blade' }, CR.clubLook(C));
    newBall(STYLE.ball);
    shotView.golfer.lend(CR.dressed(C), C.build);
  } else {
    Object.assign(STYLE, { driver: null, wood: null, iron: null, putt: null });
    newBall(null);
    STYLE.putter = '';
    shotView.golfer.lend(null);
    pickPutter();
  }
  $('optSkills').classList.toggle('hidden', !!on);
  if (G.club) shotView.setClub(G.club);
}
/** The putter you've picked, everywhere it's drawn. */
function pickPutter() {
  if (dressedAs) return;
  if (STYLE.putter === G.gear.putter.kind || (STYLE.putter === 'blade' && G.gear.putter.kind === 'putt')) return;
  STYLE.putter = G.gear.putter.kind === 'putt' ? 'blade' : G.gear.putter.kind;
  if (G.club?.putter) shotView.setClub(G.club);
}
pickPutter();
skillsPanel(G, () => {
  saveSkills();
  // (reading greens better or worse: what you've read is read again)
  if (G.read && G.state === 'aim' && G.read.skill !== readWell()) {
    setRead(null);
    if (G.reading) readPutt();
  }
  syncZone();
  pickPutter();
  if (G.club) updateSetup();
});
// your bests (this browser only)
async function showBests() {
  const mine = localStorage.getItem('pureSwing.careerNow') ? (await loadCareer()).summary() : null;
  $('bestsBody').innerHTML = bestsHTML(Object.fromEntries(Object.entries(CUPS).map(([k, c]) => [k, { name: c.name, ...cup.by[k] }])), mine);
  $('bests').classList.remove('hidden');
}
$('bestsBtn').addEventListener('click', showBests);
$('bestsBody').addEventListener('click', (e) => bestsTap(e) && showBests());
$('bestsClose').addEventListener('click', () => $('bests').classList.add('hidden'));
$('bestsClear').addEventListener('click', () => {
  if (!confirm('Clear all your bests in this browser?')) return;
  clearBests();
  showBests();
});
// The courses to play: looked through, and picked from, on their own pages (atlas.js)
setUpAtlas({
  play: (key, b) => {
    sfx.initAudio();
    getSet(true);
    whenReady(b, () => {
      closeAtlas();
      startCoast(key);
    });
  },
  // (a look at a hole from the air, and back to the page it was asked for on)
  look: (place, n, b) =>
    whenReady(b, () => {
      closeAtlas();
      G.looking = place;
      startCoast(PLACES[place].full, n - 1);
      endTeeUp();
      startFlyby();
    }),
  // (just the one hole, and back here)
  one: (place, n, b) => {
    sfx.initAudio();
    getSet(true);
    whenReady(b, () => {
      closeAtlas();
      startCoast(PLACES[place].full, n - 1);
      G.single = place;
    });
  },
  round: () => !$('resumeBtn').classList.contains('hidden'),
  best: (place) => bestOf(Object.values(PLACES[place])),
});
$('coursesNote').textContent = `${Object.keys(PLACES).length} to Play · Photos and Maps`;
$('coursesBtn').addEventListener('click', () => openAtlas());
/** Done looking: back where you were. */
function doneLooking() {
  const place = G.looking;
  G.looking = null;
  G.state = 'title';
  $('resumeBtn').classList.add('hidden');
  $('title').classList.remove('hidden');
  openAtlas(place);
}
function startCoast(key = 'coast', hole = 0) {
  G.tourney = G.mate = G.single = null;
  useCourse(key);
  G.scores = [];
  freshRound();
  startHole(hole);
}
// ───────────────────────────── The tournament ─────────────────────────────
// (its field and scores: field.js; its pages: tourney.js; the man you're with: partner.js)
const cup = loadCup();
const careerLine = () => {
  const now = localStorage.getItem('pureSwing.careerNow');
  $('careerNow').textContent = now || 'Start at 18. Turn pro. Chase the greatest ever';
  $('careerBtn').querySelector('em').textContent = now ? 'Carry On' : 'New';
};
careerLine();
// (begun when there were three levels: the hardest of those is Expert now)
if (cup.now?.level === 'hard' && !cup.now.five) cup.now.level = 'expert';
const cupAtPlace = (place) => ((cup.now?.place || 'coast') === place && cup.now) || cup.kept[place] || null;
/** Over to the one at this place: whatever's under way anywhere else waits there. */
function goCup(place) {
  const T = cupAtPlace(place);
  if (T !== cup.now || !T) {
    if (cup.now) cup.kept[cup.now.place || 'coast'] = cup.now;
    delete cup.kept[place];
    // (you were in the middle of a hole of the other one: that's given up, and played again when you go back)
    if (G.tourney && G.tourney !== T) {
      G.tourney = G.mate = null;
      $('resumeBtn').classList.add('hidden');
    }
    cup.now = T;
    saveCup(cup);
    showCupNow();
  }
  goTo(place);
  openCup();
}
const cupCourse = () => (cup.now ? cup.now.course || 'coast' : picked().course);
const cupOver = () => !!cup.now && cup.now.scores.length >= COURSES[cupCourse()].holes.length;
/** What the start screen's button says. */
function showCupNow() {
  if (!cup.now) return void ($('tourneyNow').textContent = 'One on Every Course');
  const was = currentCourse();
  useCourse(cupCourse());
  $('tourneyNow').textContent = `${standing(cup.now, HOLES).text} · ${cupOver() ? 'Final' : `Thru ${cup.now.scores.length}`}`;
  useCourse(was);
}
showCupNow();
/** The leaderboard, or setting a new one up. after: { news, go } straight after a hole. */
function openCup(after) {
  const was = currentCourse();
  useCourse(cupCourse());
  if (cup.now) {
    const n = cup.now.scores.length;
    board(cup.now, HOLES, { mine: cup.face, go: `Play Hole ${n + 1}`, ...after });
    $('cup').dataset.page = 'board';
  } else {
    setUp(cup, myLevel, HOLES);
    $('cup').dataset.page = 'new';
  }
  $('cupGo').classList.remove('hidden');
  $('cupBack').textContent = $('title').classList.contains('hidden') ? 'Main Menu' : 'Tournaments';
  if (!after) useCourse(was); // (the start screen's going round some hole or other)
  $('cup').classList.remove('hidden');
}
/** All of them, to pick from. */
function openCups() {
  pickOne(cup, cupAtPlace);
  $('cup').dataset.page = 'pick';
  $('cupGo').classList.add('hidden');
  $('cupBack').textContent = 'Main Menu';
  $('cup').classList.remove('hidden');
}
$('tourneyBtn').addEventListener('click', openCups);
$('cupBody').addEventListener('click', (e) => {
  const to = e.target.closest('[data-cup]');
  if (to) return goCup(to.dataset.cup);
  if ($('cup').dataset.page === 'board') {
    const n = simTap(e);
    if (n) simulate(n);
    return;
  }
  if (e.target.closest('#cupSim')) {
    newCup();
    return openCup();
  }
  if ($('cup').dataset.page !== 'new' || !chosen(e)) return;
  openCup();
  // (whoever you've picked is on his way while you're still choosing)
  if (picked().partner != null && picked().see !== 'scores') setTimeout(() => shotView.golfer.invite(), 60);
});
$('cupNew').addEventListener('click', () => {
  if (!confirm('Give up this tournament and start a new one?')) return;
  cup.now = G.tourney = G.mate = G.single = null;
  if (G.state !== 'title') $('resumeBtn').classList.add('hidden');
  G.state = 'title';
  saveCup(cup);
  showCupNow();
  openCup();
});
$('cupBack').addEventListener('click', () => {
  if (simulate.on) return;
  if ($('cup').dataset.page !== 'pick' && !$('title').classList.contains('hidden')) return openCups();
  $('cup').classList.add('hidden');
  if (!$('title').classList.contains('hidden')) return;
  G.state = 'title';
  G.tap = null;
  $('resumeBtn').classList.add('hidden');
  $('title').classList.remove('hidden');
});
$('cupGo').addEventListener('click', () => {
  sfx.initAudio();
  goFullscreen();
  if ($('cup').dataset.page === 'board' && cupOver()) {
    cup.now = null;
    return openCup();
  }
  // (in the middle of a hole of it already: back to that)
  if (G.tourney && G.tourney === cup.now && !['title', 'done'].includes(G.state)) {
    $('cup').classList.add('hidden');
    return $('title').classList.add('hidden');
  }
  whenReady($('cupGo'), playCup);
});
function newCup() {
  cup.now = { five: 1, seed: 1 + Math.floor(Math.random() * 2e9), level: myLevel, ...picked(), scores: [] };
  saveCup(cup);
}
/** The next n holes, without playing them: each comes up on the leaderboard in turn. */
async function simulate(n) {
  const T = cup.now;
  if (!T || simulate.on) return;
  simulate.on = true;
  // (one you were in the middle of is given up: it's played for you from the tee)
  G.tourney = G.mate = null;
  if (G.state !== 'title') $('resumeBtn').classList.add('hidden');
  G.state = 'title';
  G.tap = null;
  pad.setEnabled(false);
  const was = currentCourse();
  useCourse(cupCourse());
  if (!cup.face) {
    // (your picture for the board, if you've not played a hole of it yet)
    try {
      cup.face = shotView.faceShot()?.toDataURL('image/jpeg', 0.85) || '';
    } catch {
      /* no picture, then */
    }
  }
  const sims = [];
  const first = T.scores.length;
  for (let k = 0; k < n && T.scores.length < HOLES.length; k++) {
    const i = T.scores.length;
    const { score, how } = simHole(T, HOLES, i, playStyle()); // (the skills don't count in a tournament, played or not)
    T.scores.push(score);
    (T.sim ||= []).push(i);
    sims.push({ n: i + 1, score, d: score - HOLES[i].par, how });
    const more = k < n - 1 && T.scores.length < HOLES.length;
    board(T, HOLES, { mine: cup.face, news: more ? `Playing Hole ${i + 2}…` : `Hole${sims.length > 1 ? `s ${first + 1} to ${i + 1}` : ` ${i + 1}`} Simulated`, go: `Play Hole ${i + 2}`, sims, busy: more });
    const row = $('cupBody').querySelector('.sim-out');
    row.scrollLeft = row.scrollWidth;
    if (more) await new Promise((ok) => setTimeout(ok, Math.max(170, 2600 / n)));
  }
  if (cupOver()) {
    cupDone();
    if (standing(T, HOLES).me.place === 1) sfx.chime();
  }
  saveCup(cup);
  showCupNow();
  useCourse(was);
  simulate.on = false;
}
/** It's all over: onto your record. */
function cupDone() {
  const { me } = standing(cup.now, HOLES);
  for (const r of [cup, (cup.by[cup.now.place || 'coast'] ||= { played: 0, won: 0, best: 0 })]) {
    r.played++;
    if (me.place === 1) r.won++;
    r.best = r.best ? Math.min(r.best, me.place) : me.place;
  }
}
async function playCup() {
  if (!cup.now) newCup();
  const T = cup.now;
  // (whoever you're with is got ready before you start: he can't turn up half way down the hole)
  if (T.partner != null && T.see !== 'scores') await Promise.race([shotView.golfer.invite(), new Promise((ok) => setTimeout(ok, 15000))]);
  useCourse(cupCourse());
  G.scores = T.scores.slice();
  G.tourney = T;
  G.sitting = true;
  $('cup').classList.add('hidden');
  startHole(T.scores.length);
}
// ── The career: what it needs of the game ──
// Music: the front page's, very quiet; a career's own; and none at all once you're out on the course.
const music = pref('pureSwing.music', 'low', (v) => ['off', 'low', 'medium'].includes(v));
startMusic(sfx.forCrowd, () => {
  const C = $('career');
  if (C && !C.classList.contains('hidden')) return CR?.current()?.T || !CR?.bigWeek() ? 'career' : 'big';
  return $('title').classList.contains('hidden') ? null : 'title';
}, music);
function playMusic(v) {
  savePref('pureSwing.music', v);
  setMusic(v);
  $('optMusic').value = v;
  if (v !== 'off') sfx.initAudio();
}
$('optMusic').value = music;
$('optMusic').addEventListener('change', (e) => playMusic(e.target.value));
// (a browser makes no sound till the page has been touched)
window.addEventListener('pointerup', () => musicLevel() !== 'off' && !sfx.isMuted() && sfx.initAudio(), { once: true });
const career = {
  music(on) {
    if (on == null) return musicLevel() !== 'off' && !sfx.isMuted();
    if (on && sfx.isMuted()) $('soundToggle').click();
    playMusic(on ? 'low' : 'off');
  },
  flourish,
  looks: () => ({ wear: outfit(), build: build() }),
  level: () => myLevel,
  /** Him in what he's wearing: 'full', 'top', 'hat', … (see studio in view3d.js) */
  figure(w, h) {
    try {
      return shotView.studio('full', w, h);
    } catch {
      return null;
    }
  },
  /** His face as it'd be with all this (nothing's kept). */
  portrait({ wear, build: b }) {
    try {
      shotView.golfer.lend({ ...wear, hat: 'None' }, b);
      return shotView.studio('hat', 280, 280, 0x33443b)?.toDataURL('image/jpeg', 0.9) || '';
    } catch {
      return '';
    } finally {
      dressedAs = null;
      dressFor();
    }
  },
  /** Him, or anybody, cut out of his background, to stand in front of a picture. wear null: as you are. */
  cutout(what, w, h, wear = null, b = null) {
    try {
      if (wear) shotView.golfer.lend(wear, b);
      const [dark, light] = [0x000000, 0xffffff].map((c) => shotView.studio(what, w, h, c)?.getContext('2d').getImageData(0, 0, w, h));
      if (!light) return null;
      // (the same picture on black and on white: wherever the two differ, you can see through him)
      const [a, c] = [dark.data, light.data];
      const full = Math.max(1, c[1] - a[1]);
      for (let i = 0; i < a.length; i += 4) {
        const on = Math.max(0, Math.min(1, 1 - (c[i] - a[i] + c[i + 1] - a[i + 1] + c[i + 2] - a[i + 2]) / 3 / full));
        if (on > 0.004) for (let k = 0; k < 3; k++) a[i + k] = Math.min(255, a[i + k] / on);
        a[i + 3] = on * 255;
      }
      const out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      out.getContext('2d').putImageData(dark, 0, 0);
      return out;
    } catch {
      return null;
    } finally {
      if (wear) {
        dressedAs = null;
        dressFor();
      }
    }
  },
  looksLike: () => ({ pieces: OUTFIT.filter((p) => ['skin', 'face', 'nose', 'eyes', 'hair', 'hairColor', 'beard'].includes(p.id)), builds: Object.keys(builds()) }),
  toast: (s) => hud.toast(s, 'warn', 2600),
  cheer: () => sfx.chime(),
  sound: () => sfx.initAudio(),
  dress: dressFor,
  picture() {
    try {
      return shotView.faceShot()?.toDataURL('image/jpeg', 0.85) || '';
    } catch {
      return '';
    }
  },
  /** Whatever hole of it you were in the middle of is given up. */
  leave() {
    if (!inCareer()) return;
    G.tourney = G.mate = null;
    G.state = 'title';
    G.tap = null;
    G.simming = false;
    pad.setEnabled(false);
    $('resumeBtn').classList.add('hidden');
    syncZone(); // (and back to your own difficulty)
  },
  out() {
    careerLine();
    dressFor();
    if (!$('title').classList.contains('hidden')) return;
    G.state = 'title';
    G.tap = null;
    $('resumeBtn').classList.add('hidden');
    $('title').classList.remove('hidden');
  },
  play(btn, T) {
    goFullscreen();
    if (G.tourney === T && !['title', 'done'].includes(G.state)) {
      CR.close();
      return $('title').classList.add('hidden');
    }
    getSet(true);
    whenReady(btn, async () => {
      if (T.partner != null && T.see !== 'scores') await Promise.race([shotView.golfer.invite(), new Promise((ok) => setTimeout(ok, 15000))]);
      useCourse(T.course);
      G.scores = T.scores.slice();
      G.tourney = T;
      G.sitting = true;
      CR.close();
      $('title').classList.add('hidden');
      startHole(T.scores.length);
    });
  },
};
const loadCareer = async () => (CR ||= await import('./career/pages.js'));
$('careerBtn').addEventListener('click', () =>
  whenReady($('careerBtn'), async () => {
    await loadCareer();
    CR.open(career);
    dressFor();
  })
);
/** A hole's begun: where you stand, and what he'll do at it. */
function mateTees(hole) {
  const T = G.tourney;
  const { text } = standing(T, HOLES);
  hud.setPlace(T.scores.length || T.round > 1 ? text : 'E');
  G.mate = null;
  if (T.partner == null || T.see === 'scores') return;
  const score = T.field[T.partner].card[hole.index];
  const shots = layOut(hole, score, (x, y) => shotView.hAt(x, y));
  shots.forEach((s, i) => Object.assign(s, { n: i + 1, under: s.holed && score < hole.par }));
  // (the one worth seeing, if it's only the highlights: the last, if that's any length, or the one that got him on the green)
  const last = shots[shots.length - 1];
  const best = dist(last.from.x, last.from.y, last.to.x, last.to.y) > 2.2 ? last : shots.find((s) => s.on === 'green' && s.lie !== 'green') || last;
  G.mate = { shots, k: 0, score, who: (T.who || PLAYERS)[T.partner], best };
}
/** Is it him to play? You tee off first; after that it's whoever's farther from the hole. */
function mateAway() {
  const M = G.mate;
  if (!M || M.k >= M.shots.length || !G.tourney || !G.strokes) return false;
  if (!M.k) return true;
  const { from } = M.shots[M.k];
  const { pin } = G.hole;
  return dist(from.x, from.y, pin.x, pin.y) > dist(G.ball.x, G.ball.y, pin.x, pin.y);
}
/** His turn, if it is: he plays, then on with then(). all: he finishes the hole. */
function mateTurn(then, all = false) {
  const M = G.mate;
  if (!M || !G.tourney) return false;
  const next = all ? M.shots.slice(M.k) : [];
  if (all) M.k = M.shots.length;
  else while (mateAway()) next.push(M.shots[M.k++]);
  const seen = G.tourney.see === 'quick' ? next.filter((s) => s.n === 1 || s === M.best) : next;
  if (!seen.length || !shotView.golfer.shown || shotView.chip.kind === 'none') return false;
  const was = { state: G.state, view: G.view };
  G.state = 'mate';
  pad.setEnabled(false);
  hud.hideReport();
  setView('3d');
  $('mateFace').innerHTML = M.who.p ? CR.faceOf(M.who.p) : face(G.tourney.partner, '');
  $('mateName').textContent = M.who.name;
  $('mateFast').setAttribute('aria-pressed', 'false');
  const over = () => {
    G.state = was.state;
    document.body.classList.remove('mating');
    $('mateBar').classList.add('hidden');
    setView(was.view);
    then();
  };
  if (!partner.run(M.who, seen, G.hole.par, over)) {
    G.state = was.state;
    setView(was.view);
    return false;
  }
  document.body.classList.add('mating');
  $('mateBar').classList.remove('hidden');
  return true;
}
$('mateSkip').addEventListener('click', () => partner.end());
$('mateFast').addEventListener('click', () => {
  partner.rate = partner.rate > 1 ? 1 : 2.5;
  $('mateFast').setAttribute('aria-pressed', String(partner.rate > 1));
});
/** How you played the hole, for your figures (see oneHole in career/stats.js). */
function holeCard() {
  const { par, pin, tee } = G.hole;
  const L = G.card;
  if (!L.length) return null;
  const on = L.find((q) => q.lie === 'green');
  const two = L[1]?.n === 1 ? L[1] : null; // (where his tee shot finished, if it finished anywhere)
  const sand = L.findLast((q) => q.lie === 'bunker' && dist(q.x, q.y, pin.x, pin.y) < 60);
  return {
    f: par > 3 ? (two ? ['fairway', 'fringe', 'green'].includes(two.lie) : L.length === 1) : null, g: on ? on.n <= par - 2 : G.strokes <= par - 2,
    p: L.filter((q) => q.putt && q.lie === 'green').length, d: par > 3 && two ? dist(tee.x, tee.y - 1, two.x, two.y) : 0, s: sand ? (G.strokes - sand.n <= 2 ? 2 : 1) : 0,
  };
}
/** You've holed out: he finishes, then how it stands. */
function cupHoled() {
  const T = G.tourney;
  if (T.career) {
    const show = CR.holed(G.strokes, hud.scoreName(G.strokes, G.hole.par), G.autoHole ? null : holeCard());
    if (!mateTurn(show, true)) show();
    return;
  }
  T.scores[G.holeIdx] = G.strokes;
  const news = hud.scoreName(G.strokes, G.hole.par);
  if (T.scores.length >= HOLES.length) cupDone();
  saveCup(cup);
  showCupNow();
  const show = () => {
    const his = G.mate && ` · ${G.mate.who.short} ${hud.scoreName(G.mate.score, G.hole.par)}`;
    openCup({ news: news.replace('!', '') + (his || '').replace('!', ''), go: 'Next Hole' });
    if (cupOver() && standing(T, HOLES).me.place === 1) sfx.chime();
  };
  if (!mateTurn(show, true)) show();
}
// Your Golfer: which of them it is, his build, and what he wears: a row of colours for each piece, tried on straight away
const showWho = () => {
  $('golferNow').textContent = `${GOLFERS[golferKind()]} · Outfit`;
  $('whoPick').innerHTML = Object.entries(GOLFERS)
    .map(([k, name]) => `<button role="radio" aria-checked="${k === golferKind()}" data-who="${k}"><b>${name}</b></button>`)
    .join('');
};
showWho();
// (a colour only matters for what he has on)
const dimRows = () => {
  const on = outfit();
  const over = on.top && on.top !== 'Polo' && golferKind() === 'brian';
  const off = { Stripes: over, 'Polo Underneath': !over || on.top === 'Quarter Zip', 'Stripe Color': over || on.stripes === 'Plain', 'Shoe Accent': !on.cut || on.cut === 'Plain', 'Hat Color': on.hat === 'None', 'Hair Color': on.hair === 'Bald' && on.beard === 'None' };
  for (const [n, x] of Object.entries(off)) $('outfitRows').querySelector(`[aria-label="${n}"]`)?.classList.toggle('off', x);
};
const showOutfit = () => {
  // (the robot comes as he is)
  if (!Object.keys(builds()).length) return void ($('outfitRows').innerHTML = `<p class="fit-note">${GOLFERS[golferKind()]} comes as he is. Pick Version 3 or 4 to choose his build, skin, hair, hat and clothes.</p>`);
  const on = outfit();
  const all = builds();
  const shapes = Object.entries(all)
    .map(([n, b]) => `<button class="choice" role="radio" aria-checked="${n === build()}" data-build="${n}" data-note="About ${b.lb} lb">${n}</button>`)
    .join('');
  $('outfitRows').innerHTML = `<div class="fit-row" role="radiogroup" aria-label="Build"><span><b>Build</b><small>About ${all[build()].lb} lb</small></span><div>${shapes}</div></div>` + OUTFIT.filter((p) => !p.only || p.only === golferKind()).map((p) => `<div class="fit-row" role="radiogroup" aria-label="${p.name}"><span><b>${p.name}</b><small>${on[p.id]}</small></span><div>${(p.choices ? p.choices.map((n) => [n]) : Object.entries(p.colors))
    .map(([n, c]) => `<button role="radio" aria-checked="${n === on[p.id]}" data-piece="${p.id}" data-color="${n}" ${c ? `aria-label="${n}" style="--c:${c}"></button>` : `class="choice">${n}</button>`}`)
    .join('')}</div></div>`).join('');
  dimRows();
};
let fitting = null; // (where he stands to be dressed, in place of the game's own ball)
const setDressing = (on) => {
  if (on) showOutfit();
  $('outfit').classList.toggle('hidden', !on);
  document.body.classList.toggle('dressing', on);
  if (on) show.stop();
  shotView.dressing = on;
  // (up on the tee, well away from the flag, wherever the ball had got to)
  const { hole } = shotView;
  fitting = null;
  if (on && hole) {
    const ball = { x: hole.tee.x, y: hole.tee.y - 1, z: 0 };
    const [x, y] = hole.centerline?.[1] || [hole.pin.x, hole.pin.y];
    fitting = Object.assign(Object.create(G), { ball, aim: headingTo(ball.x, ball.y, x, y), club: CLUBS[0], lie: 'tee', state: 'title' });
  }
  const as = fitting || G;
  if (as.club && shotView.club !== as.club) shotView.setClub(as.club);
  if (hole) shotView.placeBall(as);
};
$('golferBtn').addEventListener('click', () => setDressing(true));
$('whoPick').addEventListener('click', async (e) => {
  const k = e.target.closest('button[data-who]')?.dataset.who;
  if (!k || k === golferKind()) return;
  const ready = shotView.golfer.setKind(k);
  showWho();
  showOutfit();
  shotView.applyOffset(); // (the panel's a different height)
  $('whoPick').classList.add('busy'); // (till he's loaded)
  await ready;
  if (golferKind() === k) $('whoPick').classList.remove('busy');
});
$('outfitDone').addEventListener('click', () => setDressing(false));
$('outfitRows').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-piece], button[data-build]');
  if (!b) return;
  shotView.closeUp = ['skin', 'face', 'nose', 'eyes', 'hair', 'beard', 'hairColor', 'hat', 'cap', 'logo'].includes(b.dataset.piece);
  if (b.dataset.build) shotView.golfer.setBuild(b.dataset.build);
  else shotView.golfer.wear(b.dataset.piece, b.dataset.color);
  const row = b.closest('.fit-row');
  for (const o of row.querySelectorAll('button')) o.setAttribute('aria-checked', String(o === b));
  row.querySelector('small').textContent = b.dataset.color || b.dataset.note;
  dimRows();
});
// Quick tutorial: shown the first time the game is opened, and from the title screen.
const TUT_KEY = 'pureSwing.tutorialSeen';
const tutorial = new Tutorial(
  () => {
    try {
      localStorage.setItem(TUT_KEY, '1');
    } catch {
      /* storage blocked */
    }
  },
  () => watchIt($('tutTry'))
);
// Watch It Played: the game plays a few shots on a real hole and says how (see guide.js). None of it counts.
const guide = new Guide({
  G,
  pad,
  get aimer() {
    return aimer;
  },
  begin() {
    endLesson();
    G.guided = { scenes: G.scenes, skills: G.skills.on };
    G.scenes = 'off';
    G.skills.on = false;
    startCoast('coast', 0);
    // (a still day, so what the ball does is what you did)
    G.wind = { mph: 2, angle: 0, vx: 0, vy: -2 };
    hud.setWind(G.wind);
  },
  tidy() {
    G.tense = 0;
    if (pad.ghost) pad.ghost = null;
    if (pad.phase !== 'idle') pad.phase = 'idle';
    pad.pointerId = null;
    if (pad.spinOpen) pad.openSpin(false);
    if (aimer.on) aimer.open(false);
    setReading(false);
    setOptsMenu(false);
    if (G.guided) G.scenes = 'off';
  },
  /** at: 'tee', or [yards from the pin, yards to the right of the way in]. */
  place(at, id) {
    const { hole } = G;
    const { pin } = hole;
    hud.hideReport();
    hud.swingSays(null);
    G.after = G.prev = null;
    G.strokes = at === 'tee' ? 0 : id === 'PT' ? 2 : 1;
    G.sink = 1;
    G.landMark = null;
    if (at === 'tee') G.ball = { x: hole.tee.x, y: hole.tee.y - 1, z: 0 };
    else {
      const [far, side] = at;
      const p = densify(hole).reduce((b, q) => (Math.abs(dist(q[0], q[1], pin.x, pin.y) - Math.max(far, 25)) < Math.abs(dist(b[0], b[1], pin.x, pin.y) - Math.max(far, 25)) ? q : b));
      const d = dist(p[0], p[1], pin.x, pin.y);
      const [ux, uy] = [(p[0] - pin.x) / d, (p[1] - pin.y) / d];
      G.ball = { x: pin.x + ux * far - uy * side, y: pin.y + uy * far + ux * side, z: 0 };
    }
    prepareShot();
    guideClub(id);
    G.cam = { ...G.camTarget };
  },
  club: (id) => guideClub(id),
  call(shape, spin) {
    G.spin = spin;
    hud.setSpin(spin);
    setShape(shape);
    updateShotBtn();
  },
  called: () => ({ shape: G.shape, spin: G.spin }),
  turn(to) {
    G.aim = to;
    updateAimDist();
    frameShot();
  },
  read: setReading,
  menu(on) {
    G.scenes = G.guided.scenes;
    setOptsMenu(on);
  },
  tense: (v) => (G.tense = v),
  toPin: () => distToPin(),
  puttFull,
  hurry: () => G.state === 'moving' && !G.shot.putt && performance.now() - pad.impactAt > 800 && setFast(true),
  /** The next swing that's made: how it was, or null if it missed. */
  async struck(till) {
    const n = G.strokes;
    await till(() => G.strokes !== n, 1e9);
    return G.lastHit;
  },
  verdict(r) {
    const said = coach(r, {});
    return G.state === 'holed' ? '<b>In the hole!</b>' : `<b>${r.contactLabel}.</b> ${said?.why || ''} ${said?.fix || ''}`;
  },
  end() {
    G.scenes = G.guided.scenes;
    G.skills.on = G.guided.skills;
    G.guided = null;
    hud.hideReport();
    G.after = null;
    G.state = 'title';
    $('resumeBtn').classList.add('hidden');
    $('title').classList.remove('hidden');
    menuPage('home');
  },
});
function guideClub(id) {
  setClub(CLUBS.findIndex((c) => c.id === id));
  if (!G.club.putter) autoAim();
  frameShot();
}
const watchIt = (btn) => {
  sfx.initAudio();
  whenReady(btn, () => {
    tutorial.close();
    guide.open();
  });
};
$('watchBtn').addEventListener('click', () => watchIt($('watchBtn')));
$('lessonBtn').addEventListener('click', () => whenReady($('lessonBtn'), () => startLesson(1)));
// The draw and fade lesson: on the range, with the shot called for you, telling you what you missed till you've hit two of each.
const LESSON = 2;
function startLesson(side) {
  sfx.initAudio();
  startRangeNow();
  G.lesson = { side, hits: 0, done: 0 };
  setClub(CLUBS.findIndex((c) => c.id === '7I'));
  lessonShot();
}
function lessonShot(say) {
  const L = G.lesson;
  const draw = L.side > 0;
  setShape(L.side * 0.5);
  pad.spinTip = false;
  document.body.classList.add('lesson-on');
  $('lesson').classList.remove('hidden', 'good');
  $('lesName').textContent = draw ? 'Hit a Draw' : 'Hit a Fade';
  $('lesText').textContent = say || handed(`Follow the dots: down through the gate on the ${draw ? 'left' : 'right'}, through the ball, and out by the mark on the ${draw ? 'right' : 'left'}.`);
  lessonPips();
}
const lessonPips = () => ($('lesPips').innerHTML = Array.from({ length: LESSON }, (_, i) => `<i class="${i < G.lesson.hits ? 'on' : ''}"></i>`).join(''));
function endLesson() {
  if (!G.lesson) return;
  G.lesson = null;
  document.body.classList.remove('lesson-on');
  $('lesson').classList.add('hidden');
}
$('lesEnd').addEventListener('click', () => {
  endLesson();
  setShape(0);
});
/** A swing in the lesson: what was right about it, and what wasn't. */
function lessonSwing(r) {
  const L = G.lesson;
  if (!L) return;
  if (G.mode !== 'range' || !r.call) return endLesson();
  const ok = r.did && !r.shank && r.contact > 0.5;
  let say;
  if (ok) {
    L.hits++;
    say = 'That’s it! Watch it bend.';
  } else if (r.did) say = 'The right way, but you didn’t hit it cleanly. Smooth and steady.';
  else say = missed(r);
  $('lesText').textContent = handed(say);
  $('lesson').classList.toggle('good', ok);
  lessonPips();
  if (L.hits < LESSON) return;
  L.hits = 0;
  L.done++;
  if (L.done < 2) {
    L.side = -L.side;
    L.next = `Now a ${L.side > 0 ? 'draw' : 'fade'}: the other way round. Down through the gate on the ${L.side > 0 ? 'left' : 'right'}.`;
  } else L.over = true;
}
/** …and the next ball in it. */
function lessonNext() {
  const L = G.lesson;
  if (!L) return;
  if (G.mode !== 'range') return endLesson();
  if (L.over) {
    endLesson();
    setShape(0);
    return hud.toast('You’ve Got Both!', 'good', 2200);
  }
  if (!L.next) return;
  lessonShot(handed(L.next));
  L.next = null;
}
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
  whenReady($('rangeBtn'), startRangeNow);
});
function startRangeNow() {
  startRange();
}
// Menu: back to the title screen to switch between the course and the range.
// Go to Hole: jump straight to any hole of the course being played (to try a hole without playing the
// ones before it). A round with holes skipped isn't counted among your best rounds.
function fillHolePicker() {
  const on = G.mode === 'course' && G.state !== 'title' && !G.tourney;
  $('optHoleGroup').classList.toggle('hidden', !on);
  if (!on) return;
  $('optHole').innerHTML = HOLES.map((h, i) => `<option value="${i}">${h.number} · ${h.name} · Par ${h.par}</option>`).join('');
  $('optHole').value = String(G.holeIdx);
  const h = HOLES[G.holeIdx];
  $('holesBtn').innerHTML = `<b class="hn">${h.number}</b><span>${h.name}<small>Par ${h.par} · ${lengthOf(h)} Yds</small></span>`;
}
const lengthOf = (h) => Math.round(h.centerline.reduce((a, p, i, l) => a + (i ? dist(p[0], p[1], l[i - 1][0], l[i - 1][1]) : 0), 0));
/** All the holes there are to go to, with room to read them. */
$('holesBtn').addEventListener('click', () => {
  setOptsMenu(false);
  $('holesName').textContent = COURSES[currentCourse()].name;
  $('holesList').innerHTML = HOLES.map((h, i) => {
    const s = G.scores[i];
    return `<button data-i="${i}"${i === G.holeIdx ? ' class="on" aria-current="true"' : ''}><b class="hn">${h.number}</b><span>${h.name}<small>Par ${h.par} · ${lengthOf(h)} Yds</small></span>${s != null ? `<i>${s}</i>` : ''}</button>`;
  }).join('');
  $('holes').classList.remove('hidden');
  $('holesList').querySelector('.on')?.scrollIntoView({ block: 'center' });
});
$('holes').addEventListener('click', (e) => {
  const b = e.target.closest('#holesList button');
  if (b) {
    $('optHole').value = b.dataset.i;
    $('optHole').dispatchEvent(new Event('change'));
  }
  if (b || e.target === $('holes') || e.target.closest('#holesClose')) $('holes').classList.add('hidden');
});
$('optHole').addEventListener('change', (e) => {
  const i = +e.target.value;
  setOptsMenu(false);
  if (i === G.holeIdx && G.strokes === 0) return;
  sfx.initAudio();
  if (G.replay) endReplay();
  startHole(i);
});
const setOptsMenu = (open) => {
  if (open) $('optMenu').before($('setBody'));
  $('optsMenu').classList.toggle('hidden', !open);
  if (open) {
    applyPrefs(); // (what they say can hang on where you are: the range, a tournament, how hard it is)
    fillHolePicker();
    $('optsMenu').scrollTop = 0;
    // beside the burger when the buttons stack, below it when they sit in a row
    const b = $('menuBtn');
    const row = getComputedStyle($('topRight')).flexDirection !== 'column';
    const at = b.getBoundingClientRect();
    const toLeft = at.left < window.innerWidth / 2; // (which side of the screen they're on)
    const m = $('optsMenu').style;
    m.top = (row ? b.offsetTop + b.offsetHeight + 6 : b.offsetTop) + 'px';
    m.right = toLeft ? 'auto' : row ? '0px' : '52px';
    m.left = toLeft ? (row ? Math.min(b.offsetLeft, window.innerWidth - at.left + b.offsetLeft - Math.min(316, window.innerWidth - 24) - 12) : 52) + 'px' : 'auto';
  }
  $('menuBtn').setAttribute('aria-expanded', String(open));
};
$('menuBtn').addEventListener('click', () => applyPrefs()); // (what's on offer depends on where you are)
$('menuBtn').addEventListener('click', () => setOptsMenu($('optsMenu').classList.contains('hidden')));
$('shotActs').addEventListener('click', (e) => e.target.closest('button') && setOptsMenu(false));
$('optMenu').addEventListener('click', () => {
  setOptsMenu(false);
  $('resumeBtn').classList.toggle('hidden', G.state === 'title' || G.state === 'done');
  $('title').classList.remove('hidden');
});
document.addEventListener('pointerdown', (e) => {
  if (!$('optsMenu').classList.contains('hidden') && !e.target.closest('#optsMenu, #menuBtn')) setOptsMenu(false);
});
// Phones and tablets: play full screen where the browser allows it (Android; on an iPhone, add the
// game to the home screen and it opens full screen from there).
const goFullscreen = async () => {
  const el = document.documentElement;
  if (document.fullscreenElement || !el.requestFullscreen || !matchMedia('(pointer: coarse)').matches) return;
  if (window.matchMedia('(display-mode: fullscreen)').matches) return; // opened from the home screen
  await el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
};
// Full screen goes when the phone's Back is pressed: a button brings it back, and so does the
// next tap on Next Shot or Next Hole.
const fsOK = () => !!(document.fullscreenEnabled && document.documentElement.requestFullscreen) && matchMedia('(pointer: coarse)').matches;
// Phones are played on their side unless you'd rather not: the picture's wider, and there's room for everything. Android can
// turn itself; an iPhone has to be turned by hand, so it's asked for as you start.
const canTurn = () => fsOK() && !!screen.orientation?.lock;
let sideways = pref('pureSwing.sideways', '1', (v) => v === '0' || v === '1') === '1';
const isUpright = () => window.innerHeight > window.innerWidth;
async function getSet(ask) {
  await goFullscreen();
  if (!onPhone() || !sideways) return;
  if (canTurn()) {
    try {
      await screen.orientation.lock('landscape');
      return;
    } catch {
      /* it won't be turned: ask, then */
    }
  }
  if (ask && isUpright()) $('turn').classList.remove('hidden');
}
for (const id of ['rangeBtn', 'skillsBtn', 'gearBtn', 'resumeBtn', 'cupGo']) $(id).addEventListener('click', () => getSet(true));
for (const id of ['repNext', 'doneNext', 'fsBtn']) $(id).addEventListener('click', () => getSet(false));
function setSideways(on) {
  sideways = on;
  savePref('pureSwing.sideways', on ? '1' : '0');
  $('turn').classList.add('hidden');
  if (on) getSet(true);
  else screen.orientation?.unlock?.();
  syncSide();
}
$('turnNo').addEventListener('click', () => setSideways(false));
const syncSide = () => {
  if (!isUpright()) $('turn').classList.add('hidden');
  const b = $('sideBtn');
  b.classList.toggle('hidden', !onPhone() || (!isUpright() && !canTurn()));
  b.querySelector('span').textContent = sideways ? 'Play Upright' : 'Play Sideways';
};
$('sideBtn').addEventListener('click', () => setSideways(!sideways));

// Left-handed: everything's turned round, as in a mirror (see hand.js).
function setLefty(on) {
  HAND.left = on;
  document.documentElement.classList.toggle('lefty', on);
  for (const b of document.querySelectorAll('.handPick button')) {
    const it = (b.dataset.hand === 'left') === on;
    b.classList.toggle('on', it);
    b.setAttribute('aria-checked', String(it));
    b.setAttribute('aria-pressed', String(it));
  }
  $('stanceCtl').title = handed('Stance: drag left to open (fade), right to close (draw). Double-tap to reset.');
}
setLefty(HAND.left);
for (const b of document.querySelectorAll('.handPick button'))
  b.addEventListener('click', () => {
    const on = b.dataset.hand === 'left';
    if (on === HAND.left) return;
    setLefty(on);
    savePref('pureSwing.left', on ? '1' : '0');
    // (what's been painted with words on it, or placed to one side)
    if (G.hole) renderer.setHole(G.hole);
    shotView.turnRound();
    hud.setWindView(0);
    relayout();
  });
const syncFs = () => $('fsBtn').classList.toggle('hidden', !fsOK() || !!document.fullscreenElement);
document.addEventListener('fullscreenchange', () => {
  syncFs();
  setTimeout(layoutView, 120); // the screen changed size
});
syncFs();
$('resumeBtn').addEventListener('click', () => $('title').classList.add('hidden'));
/**
 * Behind the start screen there's always something going on (see show.js): unless he's being dressed, or a shot's still
 * on its way. The game's left as it was.
 */
function showTick(dt) {
  if (!shotView.titleCam || show.off) return;
  if (!show.on) {
    if (!document.body.classList.contains('course-ready') || document.body.classList.contains('dressing') || !['title', 'aim', 'done'].includes(G.state)) return;
    if (G.flyby || G.replay || G.prac || G.tap) return;
    endTeeUp();
    show.was = G.view;
    if (shotView.chip.kind !== 'none') setView('3d');
    show.start();
    if (!show.on) return;
  }
  try {
    show.tick(dt);
  } catch (e) {
    // (it's only for show: never mind it, then)
    console.warn('start screen:', e);
    endShow();
    show.off = true;
  }
}
function endShow() {
  if (!show.on) return;
  show.stop();
  setView(show.was);
}
// While the title is up: hide the HUD and let the camera drift around the golfer on the tee.
const syncTitle = () => {
  const on = !$('title').classList.contains('hidden');
  if (on && !document.body.classList.contains('at-title')) menuPage('home');
  document.body.classList.toggle('at-title', on);
  if (!on) endShow();
  shotView.titleCam = on;
};
new MutationObserver(syncTitle).observe($('title'), { attributes: true, attributeFilter: ['class'] });
syncTitle();
$('doneNext').addEventListener('click', () => {
  hud.hideHoleDone();
  if (G.single) {
    // (that one again)
    G.scores = [];
    startHole(G.holeIdx);
  } else if (G.holeIdx === HOLES.length - 1) {
    G.scores = [];
    startHole(0);
  } else startHole(G.holeIdx + 1);
});

$('doneMenu').addEventListener('click', () => {
  hud.hideHoleDone();
  G.state = 'title'; // (that round's over: the start screen can go where it likes)
  G.tap = null;
  $('resumeBtn').classList.add('hidden');
  $('title').classList.remove('hidden');
  if (G.single) openAtlas(G.single);
  G.single = null;
});

/** On narrow (phone) screens, centre the course in the space left of the swing pad. */
function layoutView() {
  renderer.resize();
  pad.resize();
  shotView.resize();
  if (renderer.W < 700) {
    const box = $('pad').getBoundingClientRect();
    const padLeft = HAND.left ? renderer.W - box.right : box.left;
    renderer.vcx = Math.max(renderer.W * 0.36, (padLeft - 4) / 2);
  }
}
layoutView();
const relayout = () => {
  layoutView();
  syncSide();
  if (G.hole && G.state === 'aim') frameShot();
};
window.addEventListener('resize', relayout);
// (some phones say they've been turned before the page has its new size, and some change it again as their bars come and go)
let laid = '';
const settleLayout = () => {
  const now = `${window.innerWidth}x${window.innerHeight}`;
  if (now !== laid) relayout();
  laid = now;
};
window.addEventListener('orientationchange', () => [60, 250, 600, 1200].forEach((ms) => setTimeout(settleLayout, ms)));
window.visualViewport?.addEventListener('resize', settleLayout);
syncSide();

// Stop iOS from scrolling / zooming the page while swinging.
document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
document.addEventListener('gesturestart', (e) => e.preventDefault());

prepareClubs();

// Show the first hole behind the title screen.
function atTee(hole) {
  G.hole = hole;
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
}
atTee(buildHole(0));
$('noChip').classList.toggle('hidden', shotView.chip.kind !== 'none');
shotView.prepare().then(() => {
  document.body.classList.add('course-ready');
  setTimeout(() => (spinBall.style.backgroundImage = `url(${golfBallURL(96)})`), 1200);
});

// Handy for tuning from the browser console.
window.__golf = { G, pad, brink, playCourse: (k) => startCoast(k), renderer, startHole, startRange, shotView, prepareShot, nextShot, takeShot, startReplay, endReplay, show, step: (dt, now) => { update(dt, now); shotView.update(dt, now, show.G || G, show.on ? show.swing() : swingState(now)); } };

// The title framing depends on the menu height, which settles once the fonts arrive.
document.fonts?.ready.then(() => shotView.applyOffset());

// Always run the newest published version. Phones keep the page cached for a while and keep open tabs
// alive in the background, so they can show an old game. tools/stamp.mjs writes version.json on every
// publish; if it names a newer version than this one, reload onto it — but only when no round is under
// way (at start-up, or back on the title or final screens), so nobody loses a round in progress.
const RUNNING = new URL(import.meta.url).searchParams.get('v');
async function useNewest() {
  if (!RUNNING || location.protocol === 'file:') return;
  if (G.state !== 'title' && G.state !== 'done') return;
  try {
    const r = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return;
    const { v } = await r.json();
    if (!v || v === RUNNING || sessionStorage.getItem('pureSwing.reloadedFor') === v) return;
    sessionStorage.setItem('pureSwing.reloadedFor', v); // only ever try once per version
    if (G.state !== 'title' && G.state !== 'done') return;
    // a new address, so the phone can't hand back its cached copy of the old page
    location.replace(`${location.pathname}?v=${v}${location.hash}`);
  } catch {
    // offline or blocked: keep playing what's loaded
  }
}
useNewest();
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && useNewest());
window.addEventListener('pageshow', (e) => e.persisted && useNewest());
