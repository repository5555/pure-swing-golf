// DOM overlay: hole card, wind, club picker, spin, shot report, toasts, overlays.
import { LIE_NAMES } from './course.js';
import { drawLie } from './ballart.js';
import { lieEffect, flightName } from './shot.js';
import { TUNING, strikeColor } from './swing.js';
import { renderClub, BALL_R } from './clubart.js';
import { HAND, putText, sideLetter } from './hand.js';

const condFont = () => getComputedStyle(document.body).getPropertyValue('--cond');
/** A soft studio backdrop: lighter behind the subject, falling off to the panel colour. */
function studio(ctx, w, h, x = w / 2, y = h * 0.45) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(w, h) * 0.75);
  g.addColorStop(0, '#22332b');
  g.addColorStop(0.55, '#121d18');
  g.addColorStop(1, '#0a1310');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}
function arrowHead(ctx, x, y, ang, size) {
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(ang) * size, y + Math.sin(ang) * size);
  ctx.lineTo(x + Math.cos(ang + 2.5) * size, y + Math.sin(ang + 2.5) * size);
  ctx.lineTo(x + Math.cos(ang - 2.5) * size, y + Math.sin(ang - 2.5) * size);
  ctx.closePath();
  ctx.fill();
}

const $ = (id) => document.getElementById(id);

export function setHole(hole, holeCount) {
  $('holeEyebrow').textContent = 'Hole';
  $('holeNum').textContent = hole.number;
  $('holeName').textContent = hole.name;
  $('holePar').textContent = `Par ${hole.par}`;
  $('holeYards').textContent = `${hole.length} Yds`;
  setLabels('Shot', 'To Pin', '');
  $('chHole').textContent = `Hole ${hole.number}`;
  $('chPar').textContent = `Par ${hole.par}`;
  $('padPinLabel').textContent = 'to pin';
  $('padPinLabel').classList.remove('read');
  document.body.classList.remove('on-range');
}

/** In the tournament: where you stand, beside the shot you're on. */
export function setPlace(text) {
  setLabels('Shot', 'To Pin', text ? 'Place' : '');
  $('lie').textContent = text;
}

/** Hole card for the driving range. */
export function setRange() {
  $('holeEyebrow').textContent = 'Range';
  $('holeNum').textContent = '∞';
  $('holeName').textContent = '';
  $('holePar').textContent = 'Driving Range';
  $('holeYards').textContent = 'Flags Every 50 Yds';
  setLabels('Ball', 'Last', 'Best');
  $('chHole').textContent = 'Range';
  $('chPar').textContent = 'Practice';
  document.body.classList.add('on-range'); // (there's no pin to be so far from: nothing on the swing pad)
}

function setLabels(a, b, c) {
  $('statA').textContent = a;
  $('statB').textContent = b;
  $('statC').textContent = c;
  $('statCWrap').classList.toggle('hidden', !c);
}

export function setRangeStatus({ ball, last, best }) {
  $('stroke').textContent = ball;
  $('toPin').textContent = last == null ? '—' : `${Math.round(last)} y`;
  $('chShot').textContent = `Ball ${ball}`;
  $('lie').textContent = best == null ? '—' : `${Math.round(best)} y`;
}

export function setStatus({ strokes, toPin, onGreen, lie }) {
  $('stroke').textContent = strokes + 1;
  $('toPin').textContent = onGreen ? `${Math.round(toPin * 3)} ft` : `${Math.round(toPin)} y`;
  $('chShot').textContent = `Shot ${strokes + 1}`;
  $('padPinVal').textContent = $('toPin').textContent;
}

// The wind arrow points where the wind blows as you see it: straight down is into your face. On the
// map (north up) it's the compass direction; in 3D it turns with the camera.
let windAngle = 0;
let windView = 0;
let windShown = null;
function turnWindArrow() {
  let r = windAngle - windView;
  if (windShown !== null) r = windShown + Math.atan2(Math.sin(r - windShown), Math.cos(r - windShown)); // the short way round
  if (windShown !== null && Math.abs(r - windShown) < 0.05) return; // (about 3°: no restyling every frame as the camera drifts)
  windShown = r;
  $('windArrow').style.transform = `rotate(${HAND.left ? -r : r}rad)`;
}
export function setWind(w) {
  $('windMph').textContent = Math.round(w.mph);
  windAngle = w.angle;
  turnWindArrow();
}
/** Which way the view faces (a map heading: 0 = up the map). */
export function setWindView(heading) {
  windView = heading;
  turnWindArrow();
}

export function setClub(club, carry) {
  $('clubName').textContent = club.name;
  $('clubCarry').textContent = club.putter ? `up to ${Math.round(30 * 3)} ft` : `${Math.round(carry)} y carry`;
}

function prepCanvas(c) {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const w = c.clientWidth || 42;
  const h = c.clientHeight || 40;
  if (c.width !== Math.round(w * dpr)) {
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
  }
  const ctx = c.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

/** The club head seen from the toe, face leaning back by its loft, with the ball and its launch line. */
function drawLoft(c, club, loftDeg, adj) {
  const col = Math.abs(adj) < 1 ? '#f4f1ea' : adj > 0 ? '#7fc8ff' : '#ff9b5c';
  const la = ((club.launch + adj * 0.8) * Math.PI) / 180;
  const { ctx, project, face } = renderClub(c, {
    club, view: 'toe', loft: loftDeg, pad: 0.04,
    include: [[face0(club), 0.06, 0.038], [face0(club), 0, 0.038]],
    under: (ctx, project, w) => {
      const [, gy] = project(0, 0, 0);
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, gy + 0.5);
      ctx.lineTo(w, gy + 0.5);
      ctx.stroke();
    },
  });
  // the face line, coloured when the loft has been changed
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(...project(face.x, 0.001, 0.001));
  ctx.lineTo(...project(face.x, face.y + face.hh * 1.1, 0.001));
  ctx.stroke();
  // launch direction off the face
  const [bx, by] = project(face.x, 0.006, 0.004, true);
  const [ex, ey] = project(face.x, 0.006 + Math.sin(la) * 0.03, 0.004 + Math.cos(la) * 0.03, true);
  ctx.strokeStyle = 'rgba(242,194,48,0.95)';
  ctx.fillStyle = 'rgba(242,194,48,0.95)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(ex, ey);
  ctx.stroke();
  arrowHead(ctx, ex, ey, Math.atan2(ey - by, ex - bx), 3.5);
}
const face0 = (club) => (club?.id === 'DR' || club?.id === '3W' ? 0 : 0.003);

/** Feet from above with the target straight up: the toe line swings open (left) or closed (right). */
function drawStance(c, deg) {
  const { ctx, w, h } = prepCanvas(c);
  const bx = w * 0.74;
  const cy = h / 2;
  // target line through the ball
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.setLineDash([2, 2]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(bx, h - 2);
  ctx.lineTo(bx, 4);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath();
  ctx.moveTo(bx, 1);
  ctx.lineTo(bx - 3, 6);
  ctx.lineTo(bx + 3, 6);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(bx, cy, 2.6, 0, Math.PI * 2);
  ctx.fill();
  // the feet, turned about a point between them (drawn a bit exaggerated so it reads)
  const th = (deg * 1.6 * Math.PI) / 180;
  const fx = w * 0.4;
  const rot = (x, y) => [fx + x * Math.cos(th) - y * Math.sin(th), cy + x * Math.sin(th) + y * Math.cos(th)];
  const col = Math.abs(deg) < 1 ? '#f4f1ea' : deg > 0 ? '#7fc8ff' : '#ff9b5c';
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.4;
  const [ax, ay] = rot(3, -18);
  const [zx, zy] = rot(3, 18);
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(zx, zy);
  ctx.stroke();
  for (const [y, flare] of [[-10, -0.35], [10, 0.15]]) {
    const [x0, y0] = rot(-2, y);
    ctx.save();
    ctx.translate(x0, y0);
    ctx.rotate(th + Math.PI / 2 + flare);
    ctx.fillStyle = '#f4f1ea';
    ctx.beginPath();
    ctx.ellipse(0, 0, 6.5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/** The loft and stance set-up controls. */
export function setSetup(club, adj, stance, strain = null) {
  // (a stretch for him, with skills on: yellow, then red)
  const how = (v) => (v > 0.45 ? 'red' : v > 0.02 ? 'yellow' : '');
  $('loftVal').dataset.strain = how(strain?.loft ?? 0);
  $('stanceVal').dataset.strain = how(strain?.stance ?? 0);
  $('shotName').dataset.strain = how(strain?.all ?? 0);
  const loft = club.loft + adj;
  if ($('title').classList.contains('hidden')) drawLoft($('loftArt'), club, loft, adj); // (not seen till you're playing)
  drawStance($('stanceArt'), club.putter ? 0 : stance);
  $('loftVal').textContent = `${loft % 1 ? loft.toFixed(1) : loft}°`;
  $('loftNote').textContent = flightName(club, adj);
  const st = Math.round(stance);
  $('stanceVal').textContent = st === 0 ? 'Square' : st < 0 ? `Open ${-st}°` : `Closed ${st}°`;
  $('stanceNote').textContent = st === 0 ? 'Straight' : st < 0 ? (st <= -6 ? 'Big Fade' : 'Fade') : st >= 6 ? 'Big Draw' : 'Draw';
}

let shownLie = null;
/** The lie under the spin ball: a picture of how the ball sits, and what it costs. */
/** "▼ 4 in Downhill" — how far the hole is above or below the ball (rise in yards). */
export function riseText(rise, feet = false) {
  const inches = Math.abs(rise) * 36;
  if (feet ? inches < 18 : inches < 1) return 'Level';
  const amt = feet ? `${Math.round(inches / 12)} ft` : inches < 24 ? `${Math.round(inches)} in` : `${(inches / 12).toFixed(1)} ft`;
  return rise > 0 ? `▲ ${amt} Uphill` : `▼ ${amt} Downhill`;
}

/**
 * The hole above or below, and the distance it plays: "▲ Pin 12 ft above · Plays 168 y" (off the green: said
 * of the pin, so it isn't mixed up with an uphill or downhill lie), or "▼ 5 in Downhill · Plays 25 ft" (putts).
 */
export function readText(read, short = false) {
  const len = read.yards ? `${Math.round(read.plays)} y` : `${Math.round(read.plays * 3)} ft`;
  let rise = riseText(read.rise, read.yards);
  if (read.yards && rise !== 'Level') rise = rise.replace(/^(.) (.+) (Uphill|Downhill)$/, (m, a, amt, w) => `${a} ${short ? '' : 'Pin '}${amt} ${w === 'Uphill' ? 'above' : 'below'}`);
  else if (short) rise = rise.replace(/ (Uphill|Downhill)$/, '');
  if (short) return `<span>${rise}</span> <span>plays ${len}</span>`;
  return `${rise} · Plays ${len}`;
}

export function setLie(lie, club, slope, read = null) {
  if (lie !== shownLie) {
    shownLie = lie;
    drawLie($('lieBack'), $('lieFront'), lie, { cx: 42, cy: 40, r: 32 });
  }
  $('lieLabel').textContent = LIE_NAMES[lie] || lie;
  // A sloping lie: tilt the picture (seen from behind, the golfer on the left) and say which way.
  const sl = !club.putter && slope ? slope : { across: 0, along: 0 };
  const tilt = Math.max(-17, Math.min(17, -sl.across * 1.5)) * (HAND.left ? -1 : 1);
  for (const id of ['lieBack', 'lieFront']) $(id).style.transform = `rotate(${tilt.toFixed(1)}deg)`;
  $('lieSlope').textContent = slopeText(sl);
  // the hole above or below, and the distance it plays (putting: the flat-green length to pull the meter to)
  $('lieElev').textContent = read ? readText(read) : '';
  const cost = $('lieCost');
  const pinLabel = $('padPinLabel');
  const say = read ? readText(read, true) : 'to pin';
  if (pinLabel.innerHTML !== say) pinLabel.innerHTML = say;
  pinLabel.classList.toggle('read', !!read);
  if (club.putter) {
    cost.textContent = lie === 'green' ? 'Putting' : '';
    cost.classList.remove('bad');
    return;
  }
  const pct = Math.round((1 - lieEffect(club, lie).carry) * 100);
  cost.textContent = pct <= 0 ? 'Full Distance' : `−${pct}% Distance`;
  cost.classList.toggle('bad', pct >= 15);
}

/** "Ball Above Feet · Downhill" — or nothing for a flat lie. */
export function slopeText(sl) {
  const out = [];
  if (sl.across > 2.5) out.push(`Ball Above Feet`);
  else if (sl.across < -2.5) out.push(`Ball Below Feet`);
  if (sl.along > 2.5) out.push('Uphill');
  else if (sl.along < -2.5) out.push('Downhill');
  return out.join(' · ');
}

let lieTimer = 0;
/** Pop up the lie for a moment (compact layout, where the lie card is tucked away). */
export function flashLie() {
  const t = $('lieToast');
  $('lieToastName').textContent = $('lieLabel').textContent;
  const cost = $('lieCost');
  $('lieToastCost').textContent = cost.textContent;
  $('lieToastCost').classList.toggle('bad', cost.classList.contains('bad'));
  $('lieToastSlope').textContent = [$('lieSlope').textContent, $('lieElev').textContent].filter(Boolean).join(' · ');
  t.classList.add('show');
  clearTimeout(lieTimer);
  lieTimer = setTimeout(() => t.classList.remove('show'), 2800);
}

export function setSpin(s) {
  const dot = $('spinDot');
  dot.style.transform = `translate(-50%, -50%) translateY(${-s * 23}px)`;
  const pct = Math.round(Math.abs(s) * 100);
  $('spinLabel').textContent = pct < 8 ? 'Normal' : s < 0 ? `Back ${pct}%` : `Top ${pct}%`;
}

const grade = (v) => (v >= 0.85 ? 'good' : v >= 0.55 ? 'ok' : 'bad');
const C_PATH = '#4fb3ff';
const C_FACE = '#ff8a3d';

/** Fill in the result card at impact (it opens once the ball stops). */
export function showReport(r, clubName, launch, shot, club) {
  const el = $('report');
  const shapeTxt = r.putter || r.shank ? r.shape : `${r.contactLabel === 'Pure' || r.contactLabel === 'Solid' ? '' : r.contactLabel + ' '}${r.shape}`;
  $('repShape').textContent = shapeTxt;
  const c = $('repContact');
  c.textContent = r.contactLabel;
  c.className = `pill ${grade(r.contact)}`;
  $('repFlight').textContent = r.flight && r.flight !== 'Stock' ? r.flight : '';
  $('repEyebrow').textContent = clubName;
  el.classList.add('hidden');
  el.classList.remove('pop');

  // Pictures first: where it hit the face, the path and face, and the flight.
  $('repFaceTxt').textContent = strikeTxt(r, club);
  const pathTxt = Math.abs(r.path) < 0.5 ? 'Square' : `${Math.abs(r.path).toFixed(1)}° ${r.path > 0 ? 'In-Out' : 'Out-In'}`;
  $('repPathTxt').innerHTML = r.putter ? '' : `<span style="color:${C_PATH}">${pathTxt}</span>`;
  // Draw once the card has its size (it's laid out even while hidden).
  redrawVis = () => {
    drawImpact($('repFace'), r, club);
    drawPathFace($('repPath'), r, club);
    const flight = launch && launch.ballMph > 0 && shot && !r.putter;
    $('repTrajWrap').style.display = flight ? '' : 'none';
    if (flight) drawTrajectory($('repTraj'), shot, launch);
  };
  requestAnimationFrame(redrawVis);

  // Launch monitor numbers.
  const lm = $('repLaunch');
  if (launch && launch.ballMph > 0) {
    const axis = Math.abs(launch.axisDeg) < 1 ? ['0', '°'] : [Math.round(Math.abs(launch.axisDeg)), `° ${sideLetter(launch.axisDeg)}`];
    const f2p = r.face - r.path;
    const tiles = [
      ['Ball Speed', Math.round(launch.ballMph), 'mph'],
      ['Launch', launch.launchDeg.toFixed(1), '°'],
      ['Spin Rate', Math.round(launch.spinRpm / 10) * 10, 'rpm'],
      ['Spin Axis', ...axis],
      ['Height', Math.round(launch.apexYd), 'y'],
      ['Land Angle', Math.round(launch.descentDeg), '°'],
      ['Loft', r.loft != null ? (r.loft % 1 ? r.loft.toFixed(1) : r.loft) : '—', '°'],
      ['Face–Path', (f2p > 0 ? '+' : '') + f2p.toFixed(1), '°'],
    ];
    lm.innerHTML = tiles.map(([k, v, u]) => `<div><span>${k}</span><b>${v}</b><small>${u}</small></div>`).join('');
    lm.style.display = '';
  } else lm.style.display = 'none';

  // The swing itself, as meters against the ideal.
  const tempoPos = (t) => clamp01((Math.log(t) - Math.log(1)) / (Math.log(6) - Math.log(1)));
  const tol = Math.exp(0.4);
  const meters = [
    meter('Power', `${Math.round(r.rawPower * 100)}%`, r.overswing > 0.03 ? 'bad' : 'good', clamp01(r.rawPower / 1.2), [(r.warnAt ?? 0.85) / 1.2, (r.redAt ?? 1) / 1.2], ['0%', '', 'Over']),
    meter('Tempo', `${r.tempo.toFixed(1)} : 1`, grade(r.tempoScore), tempoPos(r.tempo), [tempoPos(r.idealTempo / tol), tempoPos(r.idealTempo * tol)], ['Quick', `${r.idealTempo}:1`, 'Slow']),
    meter('Pace', `${Math.round(r.tD * 1000)} ms`, grade(r.paceScore), clamp01(0.5 + r.paceLn * 0.6), [0.5 - 0.25 * 0.6, 0.5 + 0.25 * 0.6], ['Slow', 'Smooth', 'Rushed']),
    meter('Line', r.straightScore >= 0.85 ? 'Straight' : 'Wobbly', grade(r.straightScore), clamp01(r.straightScore), [0.85, 1], ['Wobbly', '', 'Straight']),
  ];
  $('repSwing').innerHTML = meters.join('');
}

/** What happened and what to do about it, on the result card (said: from coach.js; null: not telling). */
export function setWhy(said) {
  $('repWhy').classList.toggle('hidden', !said);
  if (!said) return;
  $('repWhyTxt').textContent = said.why;
  $('repFixTxt').textContent = said.fix;
}

let saysTimer = 0;
/** The same by the swing pad, the moment it's hit: strike, speed, path and what the ball's doing. */
export function swingSays(said, { ms = 7000, show = true } = {}) {
  clearTimeout(saysTimer);
  const el = $('swingSays');
  if (!said) return el.classList.remove('show');
  $('saysRows').innerHTML = said.rows.map(([k, v, g]) => `<div class="${g}"><span>${k}</span><b>${v}</b></div>`).join('');
  $('saysWhy').textContent = said.why;
  $('saysFix').textContent = said.fix;
  $('saysShow').classList.toggle('hidden', !show);
  el.classList.add('show');
  saysTimer = setTimeout(() => el.classList.remove('show'), ms);
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));
function meter(label, value, g, pos, zone, ends) {
  return `<div class="meter ${g}"><span>${label}</span><div class="track"><i class="zone" style="left:${zone[0] * 100}%;width:${(zone[1] - zone[0]) * 100}%"></i><i class="mark" style="left:${pos * 100}%"></i><div class="ends"><i>${ends[0]}</i><i>${ends[1]}</i><i>${ends[2]}</i></div></div><b>${value}</b></div>`;
}

function faceMm(club) {
  return club?.putter ? 30 : club?.id === 'DR' ? 48 : club?.id === '3W' ? 40 : 32; // half the hitting area, mm
}
// Up/down on the face from the kind of strike: thin and topped catch it low, heavy and fat catch it high.
const strikeHeight = (r) => ({ Thin: 0.5, Topped: 0.85, Heavy: -0.25, Chunked: -0.45 })[r.contactLabel] ?? 0;
function strikeTxt(r, club) {
  if (r.shank) return 'Shank';
  if (r.strikeOff < 0.05) return 'Center';
  const mm = Math.round((Math.abs(r.strikePx) / (r.reach || TUNING.strikeRadius)) * faceMm(club));
  if (mm === 0) return 'Center';
  return `${mm} mm ${r.strikeSide}`;
}

function prep(c) {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const w = c.clientWidth || 160;
  const h = c.clientHeight || 120;
  c.width = Math.round(w * dpr);
  c.height = Math.round(h * dpr);
  const ctx = c.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

/** The club face front-on (heel left, toe right) with an impact-tape mark where the ball was struck. */
function drawImpact(c, r, club) {
  const { ctx, project, w, h, face: fc, pxPerM } = renderClub(c, {
    club, view: 'face', loft: 0, pad: 0.12,
    include: club?.putter ? [] : [[-0.07, 0.06, 0], [0.05, 0, 0]],
    under: (ctx, project, w, h) => {
      studio(ctx, w, h);
      // contact shadow under the sole
      const [sx, sy] = project(0, 0, -0.01);
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, w * 0.42);
      g.addColorStop(0, 'rgba(0,0,0,0.55)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(1, 0.14);
      ctx.translate(-sx, -sy);
      ctx.fillRect(0, sy - w * 0.42, w, w * 0.84);
      ctx.restore();
    },
  });
  // sweet spot
  const [cx, cy] = project(fc.x, fc.y, 0.002);
  const sw = ((r.sweet || TUNING.sweetSpot) / (r.reach || TUNING.strikeRadius)) * fc.hw * pxPerM;
  ctx.strokeStyle = 'rgba(127,216,143,0.8)';
  ctx.setLineDash([3, 3]);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(cx, cy, sw, sw * 0.85, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  // the strike, in head space: toe is +x, thin is low on the face
  let sx = fc.x + Math.max(-1.05, Math.min(1.05, -r.strikePx / (r.reach || TUNING.strikeRadius))) * fc.hw;
  let sy = fc.y - strikeHeight(r) * fc.hh;
  if (r.shank) {
    sx = fc.x - fc.hw * 1.15;
    sy = fc.y + fc.hh * 0.1;
  }
  const [px, py] = project(sx, sy, 0.003);
  const br = Math.max(6, 0.0085 * pxPerM); // the patch the ball squashes onto the face
  const col = strikeColor(r.shank ? 1 : r.strikeOff).join(',');
  const g = ctx.createRadialGradient(px, py, 0, px, py, br * 1.6);
  g.addColorStop(0, `rgba(${col},0.95)`);
  g.addColorStop(0.45, `rgba(${col},0.75)`);
  g.addColorStop(0.7, `rgba(${col},0.25)`);
  g.addColorStop(1, `rgba(${col},0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(px, py, br * 1.6, 0, Math.PI * 2);
  ctx.fill();
  // dimple pattern stamped in the mark
  ctx.fillStyle = 'rgba(10,19,16,0.35)';
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4;
    const d = br * 0.75 * Math.sqrt(i / 14);
    ctx.beginPath();
    ctx.arc(px + Math.cos(a) * d, py + Math.sin(a) * d * 0.9, Math.max(0.8, br * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(px - br - 4, py);
  ctx.lineTo(px - br + 1, py);
  ctx.moveTo(px + br - 1, py);
  ctx.lineTo(px + br + 4, py);
  ctx.stroke();
  ctx.fillStyle = 'rgba(244,241,234,0.5)';
  ctx.font = '600 11px ' + condFont();
  ctx.textBaseline = 'bottom';
  ctx.textAlign = 'left';
  putText(ctx, 'Heel', 6, h - 4);
  ctx.textAlign = 'right';
  putText(ctx, 'Toe', w - 6, h - 4);
}

/** From above, target straight up: the head turned to its face angle, the club path through the ball. */
function drawPathFace(c, r, club) {
  const K = 2; // exaggerate the angles so a couple of degrees can be seen
  const rad = (deg) => (deg * K * Math.PI) / 180;
  const fx = face0(club);
  const bz = BALL_R + 0.0025;
  const back = 0.1;
  const ahead = 0.13;
  const pa = rad(r.path);
  const { ctx, project, w } = renderClub(c, {
    club, view: 'top', loft: r.loft ?? club?.loft ?? 0, face: r.face * K, ball: true, pad: 0.04,
    include: [[fx - 0.04, 0, bz + ahead * 1.2], [fx + 0.04, 0, bz + ahead * 1.2]],
    under: (ctx, project, w, h) => {
      studio(ctx, w, h, w / 2, h * 0.6);
      // target line
      const [t0x, t0y] = project(fx, 0, bz - back * 1.2, true);
      const [t1x, t1y] = project(fx, 0, bz + ahead * 1.2, true);
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.setLineDash([3, 4]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(t0x, t0y);
      ctx.lineTo(t1x, t1y);
      ctx.stroke();
      ctx.setLineDash([]);
      // club path: a fading swoosh through the ball
      const [p0x, p0y] = project(fx - Math.sin(pa) * back, 0, bz - Math.cos(pa) * back, true);
      const [p1x, p1y] = project(fx + Math.sin(pa) * ahead * 0.8, 0, bz + Math.cos(pa) * ahead * 0.8, true);
      const g = ctx.createLinearGradient(p0x, p0y, p1x, p1y);
      g.addColorStop(0, 'rgba(79,179,255,0)');
      g.addColorStop(0.5, 'rgba(79,179,255,0.55)');
      g.addColorStop(1, 'rgba(79,179,255,1)');
      ctx.strokeStyle = g;
      ctx.lineCap = 'round';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(p0x, p0y);
      ctx.lineTo(p1x, p1y);
      ctx.stroke();
      ctx.lineCap = 'butt';
      ctx.fillStyle = C_PATH;
      arrowHead(ctx, p1x, p1y, Math.atan2(p1y - p0y, p1x - p0x), 9);
    },
  });
  // face direction out of the ball
  const fa = rad(r.face);
  const [b0x, b0y] = project(fx, BALL_R, bz, true);
  const [f1x, f1y] = project(fx + Math.sin(fa) * ahead * 0.85, 0, bz + Math.cos(fa) * ahead * 0.85, true);
  ctx.strokeStyle = C_FACE;
  ctx.fillStyle = C_FACE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(b0x, b0y);
  ctx.lineTo(f1x, f1y);
  ctx.stroke();
  arrowHead(ctx, f1x, f1y, Math.atan2(f1y - b0y, f1x - b0x), 6);
  ctx.font = '700 12px ' + condFont();
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  const faceTxt = Math.abs(r.face) < 0.5 ? 'Face Square' : `Face ${Math.abs(r.face).toFixed(1)}° ${r.face > 0 ? 'Open' : 'Closed'}`;
  ctx.fillStyle = C_FACE;
  putText(ctx, faceTxt, 6, 5);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(244,241,234,0.5)';
  putText(ctx, 'Target ↑', w - 6, 5);
}

/** Side-on and overhead views of the flight, launch-monitor style. */
function drawTrajectory(c, shot, launch) {
  const { ctx, w, h } = prep(c);
  const sim = shot.sim;
  const hd = shot.heading;
  const fx = Math.sin(hd);
  const fy = -Math.cos(hd);
  const along = [];
  const side = [];
  const up = [];
  let landI = sim.x.length - 1;
  for (let i = 0; i < sim.x.length; i++) {
    const dx = sim.x[i] - shot.sx;
    const dy = sim.y[i] - shot.sy;
    along.push(dx * fx + dy * fy);
    side.push((dx * -fy + dy * fx) * (HAND.left ? -1 : 1));
    up.push(sim.z[i]);
  }
  for (let i = 1; i < up.length; i++)
    if (up[i] <= 0.001 && up[i - 1] > 0.001) {
      landI = i;
      break;
    }
  const total = Math.max(...along, 10);
  const span = Math.ceil((total * 1.08) / 50) * 50;
  const padL = 8;
  const padR = 10;
  const sideH = h * 0.62;
  const topY = sideH + 4;
  const topH = h - topY - 4;
  const X = (d) => padL + (d / span) * (w - padL - padR);
  const apex = Math.max(...up, 5);
  const hScale = Math.min((sideH - 22) / apex, ((w - padL - padR) / span) * 2.2);
  const Y = (z) => sideH - 6 - z * hScale;
  const maxSide = Math.max(10, ...side.map(Math.abs));
  const S = (s) => topY + topH / 2 + (s / maxSide) * (topH / 2 - 4);
  const font = getComputedStyle(document.body).getPropertyValue('--cond');
  // grid
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.fillStyle = 'rgba(244,241,234,0.4)';
  ctx.font = '600 10.5px ' + font;
  ctx.lineWidth = 1;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  for (let d = 50; d < span; d += 50) {
    ctx.beginPath();
    ctx.moveTo(X(d), 14);
    ctx.lineTo(X(d), h - 4);
    ctx.stroke();
    ctx.fillText(d, X(d), sideH - 7 + 12);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.moveTo(padL, sideH - 6);
  ctx.lineTo(w - padR, sideH - 6);
  ctx.moveTo(padL, S(0));
  ctx.lineTo(w - padR, S(0));
  ctx.stroke();
  // the flight: in the air bright, on the ground dimmer
  const line = (ys, from, to, color, width) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let i = from; i <= to; i++) i === from ? ctx.moveTo(X(along[i]), ys(i)) : ctx.lineTo(X(along[i]), ys(i));
    ctx.stroke();
  };
  const last = along.length - 1;
  ctx.shadowColor = 'rgba(242,194,48,0.6)';
  ctx.shadowBlur = 6;
  line((i) => Y(up[i]), 0, landI, '#f2c230', 2.5);
  line((i) => S(side[i]), 0, landI, '#f2c230', 2.5);
  ctx.shadowBlur = 0;
  line((i) => Y(up[i]), landI, last, 'rgba(244,241,234,0.5)', 1.5);
  line((i) => S(side[i]), landI, last, 'rgba(244,241,234,0.5)', 1.5);
  // apex + landing + finish
  const ai = up.indexOf(Math.max(...up));
  const dot = (x, y, col) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(x, y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  };
  dot(X(along[ai]), Y(up[ai]), '#fff');
  dot(X(along[landI]), Y(0), '#f2c230');
  dot(X(along[last]), S(side[last]), '#fff');
  ctx.fillStyle = '#f4f1ea';
  ctx.font = '700 12px ' + font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(`Height ${Math.round(launch.apexYd)} y`, Math.min(w - 40, Math.max(40, X(along[ai]))), Y(up[ai]) - 5);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(244,241,234,0.55)';
  ctx.fillText('Side', padL, 4);
  const off = side[last];
  ctx.fillText('Top ·', padL, topY + 1);
  ctx.fillStyle = '#f4f1ea';
  ctx.fillText(Math.abs(off) < 0.5 ? 'On Line' : `${Math.round(Math.abs(off))} y ${off > 0 ? 'Right' : 'Left'}`, padL + ctx.measureText('Top · ').width, topY + 1);
}

let resultPending = 0;
let resultShow = null;
/** Keep the result card back for ms from now (if it's still to come). */
export function holdResult(ms) {
  if (!resultPending || !resultShow) return;
  clearTimeout(resultPending);
  resultPending = setTimeout(resultShow, ms);
}
/**
 * Open the full result card once the ball has stopped.
 * { banner, bad, eyebrow, outcome: [[label, value, unit]], next } — closed with ✕ / Next / Esc.
 */
let quickResults = false;
/** Skip the result card and go straight on to the next shot. */
export function setQuickResults(on) {
  quickResults = on;
}

export function showResult({ banner = '', bad = false, eyebrow, outcome = [], next = 'Next Shot', delay = 650 }) {
  $('repTap').classList.add('hidden'); // (main shows it when the ball stops inside two feet)
  const b = $('repBanner');
  b.textContent = banner;
  b.classList.toggle('bad', bad);
  if (eyebrow) $('repEyebrow').textContent = eyebrow;
  $('repOutcome').innerHTML = outcome
    .map(([k, v, u]) => `<div${/[a-z]/i.test(String(v)) ? ' class="word"' : ''}><span>${k}</span><b>${v}${u ? `<small>${u}</small>` : ''}</b></div>`)
    .join('');
  $('repNext').textContent = next;
  clearTimeout(resultPending);
  resultShow = null;
  if (quickResults) {
    // a beat to watch the ball settle, then on (penalties still get a word)
    resultPending = setTimeout(() => {
      resultPending = 0;
      if (bad && banner) toast(banner, '', 2200);
    }, delay + 500);
    return;
  }
  // A short beat so you see the ball settle first.
  resultShow = () => {
    resultPending = 0;
    const el = $('report');
    el.classList.remove('hidden', 'pop');
    void el.offsetWidth;
    el.classList.add('pop');
    $('repNext').focus({ preventScroll: true });
  };
  resultPending = setTimeout(resultShow, delay);
}

/** True while the result card is showing (or about to). */
export const reportOpen = () => !!resultPending || !$('report').classList.contains('hidden');

export function hideReport() {
  clearTimeout(resultPending);
  resultPending = 0;
  $('report').classList.add('hidden');
}

// The details (pictures, launch numbers, swing meters, tip) start tucked away so the card fits one
// screen; opening them is remembered on this device.
const STATS_KEY = 'pureSwing.showDetails';
let redrawVis = null;
function applyStats(hidden) {
  $('repCard').classList.toggle('brief', hidden);
  $('repToggle').innerHTML = hidden ? 'Show Details <span>▾</span>' : 'Hide Details <span>▴</span>';
  $('repToggle').setAttribute('aria-expanded', String(!hidden));
  if (!hidden && redrawVis) requestAnimationFrame(redrawVis); // the pictures need their real size
}
let statsHidden = true;
try {
  statsHidden = localStorage.getItem(STATS_KEY) !== '1';
} catch {
  /* storage blocked */
}
applyStats(statsHidden);
$('repToggle').addEventListener('click', () => {
  statsHidden = !statsHidden;
  applyStats(statsHidden);
  try {
    if (statsHidden) localStorage.removeItem(STATS_KEY);
    else localStorage.setItem(STATS_KEY, '1');
  } catch {
    /* storage blocked */
  }
});

$('repClose').addEventListener('click', hideReport);
$('repNext').addEventListener('click', hideReport);
$('report').addEventListener('click', (e) => {
  if (e.target === $('report')) hideReport(); // tap the dimmed background
});
window.addEventListener('keydown', (e) => {
  if (!reportOpen() || resultPending) return;
  if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    hideReport();
  }
});

export function setMulligan(on) {
  $('mulligan').classList.toggle('hidden', !on);
}

let toastTimer = 0;
export function toast(text, kind = '', ms = 1800) {
  const el = $('toast');
  el.textContent = text;
  el.className = `toast show ${kind}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.className = `toast ${kind}`), ms);
}

let hintTimer = 0;
export function padHint(text) {
  const el = $('padMsg');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => el.classList.remove('show'), 1800);
}

export function scoreName(strokes, par) {
  if (strokes === 1) return 'Hole in One!';
  const d = strokes - par;
  return { '-3': 'Albatross!', '-2': 'Eagle!', '-1': 'Birdie!', 0: 'Par', 1: 'Bogey', 2: 'Double Bogey', 3: 'Triple Bogey' }[d] ?? `+${d}`;
}

export function showHoleDone({ hole, strokes, scores, holes, last }) {
  $('doneTitle').textContent = scoreName(strokes, hole.par);
  $('doneSub').textContent = `${strokes} stroke${strokes === 1 ? '' : 's'} on a par ${hole.par}`;
  const rows = holes
    .map((h, i) => {
      const s = scores[i];
      const cls = s == null ? '' : s < h.par ? 'under' : s > h.par ? 'over' : 'even';
      return `<tr${h === holes[hole.index] ? ' class="now"' : ''}><td>${h.number}</td><td>${h.name}</td><td>${h.par}</td><td class="${cls}">${s ?? '–'}</td></tr>`;
    })
    .join('');
  const played = scores.filter((s) => s != null);
  const parPlayed = holes.reduce((a, h, i) => a + (scores[i] != null ? h.par : 0), 0);
  const total = played.reduce((a, b) => a + b, 0);
  const diff = total - parPlayed;
  $('doneCard').innerHTML = `<table><thead><tr><th>#</th><th>Hole</th><th>Par</th><th>Score</th></tr></thead><tbody>${rows}</tbody>
    <tfoot><tr><td></td><td>Total</td><td>${parPlayed}</td><td>${total} <small>(${diff === 0 ? 'E' : diff > 0 ? '+' + diff : diff})</small></td></tr></tfoot></table>`;
  $('doneNext').textContent = last ? 'Play Again' : 'Next Hole';
  $('doneMenu').classList.toggle('hidden', !last);
  $('holeDone').classList.remove('hidden');
  $('doneCard').querySelector('.now')?.scrollIntoView({ block: 'center' }); // (eighteen of them don't all fit)
}

export function hideHoleDone() {
  $('holeDone').classList.add('hidden');
}
