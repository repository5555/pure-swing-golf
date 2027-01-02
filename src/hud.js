// DOM overlay: hole card, wind, club picker, spin, shot report, toasts, overlays.
import { LIE_NAMES } from './course.js';
import { lieEffect, flightName, GOLFER } from './shot.js';
import { TUNING } from './swing.js';
import { renderClub, BALL_R } from './clubart.js';
import { HAND, putText, sideLetter } from './hand.js';
import { PURE, pureAverage, toneOfScore, wordOf } from './pure.js';
import { StrikeFilm, FlightFilm, PATH, FACE } from './strike.js';

const $ = (id) => document.getElementById(id);
const condFont = () => getComputedStyle(document.body).getPropertyValue('--cond');
function arrowHead(ctx, x, y, ang, size) {
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(ang) * size, y + Math.sin(ang) * size);
  ctx.lineTo(x + Math.cos(ang + 2.5) * size, y + Math.sin(ang + 2.5) * size);
  ctx.lineTo(x + Math.cos(ang - 2.5) * size, y + Math.sin(ang - 2.5) * size);
  ctx.closePath();
  ctx.fill();
}


export function setHole(hole, holeCount) {
  $('holeEyebrow').textContent = 'Hole';
  $('holeNum').textContent = hole.number;
  $('holeName').textContent = hole.name;
  $('holePar').textContent = `Par ${hole.par}`;
  $('holeYards').textContent = `${hole.length} Yds`;
  setLabels('Shot', 'To Pin', '');
  $('chHole').textContent = `Hole ${hole.number}`;
  $('chPar').textContent = `Par ${hole.par}`;
  document.body.classList.remove('on-range');
}

/** The one line of words up in the corner: where you are. */
function setLine() {
  const range = document.body.classList.contains('on-range');
  const t = (id) => $(id).textContent;
  const last = range ? [t('toPin') !== '—' && `Last ${t('toPin')}`, t('lie') !== '—' && `Best ${t('lie')}`] : [!$('statCWrap').classList.contains('hidden') && t('lie')];
  $('tpLine').textContent = [...(range ? [] : [`Hole ${t('holeNum')}`]), t('holePar'), `${t('statA')} ${t('stroke')}`, ...last].filter(Boolean).join(' · ');
  $('tpPin').classList.toggle('hidden', range);
  $('tpUp').classList.toggle('hidden', range);
  $('tpPinAt').textContent = t('toPin');
}

/** In the tournament: where you stand, beside the shot you're on. */
export function setPlace(text) {
  setLabels('Shot', 'To Pin', text ? 'Place' : '');
  $('lie').textContent = text;
  setLine();
}

/** Hole card for the driving range. */
export function setRange() {
  $('holeEyebrow').textContent = 'Range';
  $('holeNum').textContent = '∞';
  $('holeName').textContent = '';
  $('holePar').textContent = 'Range';
  $('holeYards').textContent = 'Flags Every 50 Yds';
  setLabels('Ball', 'Last', 'Best');
  $('chHole').textContent = 'Range';
  $('chPar').textContent = 'Practice';
  document.body.classList.add('on-range'); // (there's no pin to be so far from)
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
  setLine();
}

/** up: how much higher the pin is than the ball, in feet (− lower). */
export function setStatus({ strokes, toPin, onGreen, lie, up = 0 }) {
  $('stroke').textContent = strokes + 1;
  $('toPin').textContent = onGreen ? `${Math.round(toPin * 3)} ft` : `${Math.round(toPin)} y`;
  $('chShot').textContent = `Shot ${strokes + 1}`;
  $('chPin').textContent = $('toPin').textContent;
  const ft = onGreen ? Math.round(up * 12) : Math.round(up);
  $('tpUp').innerHTML = ft ? `<i>${ft > 0 ? '▲' : '▼'}</i>${Math.abs(ft)}<small>${onGreen ? 'in' : 'ft'}</small>` : '<i>—</i><small>level</small>';
  $('tpUp').title = ft ? `The pin is ${ft > 0 ? 'above' : 'below'} you` : 'The pin is level with you';
  setLine();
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
  $('pfName').textContent = club.name;
  $('clubCarry').textContent = club.putter ? `up to ${Math.round(30 * 3)} ft` : `${Math.round(carry)} y`;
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
const face0 = (club) => (club?.wood ? 0 : 0.003);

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
export function readText(read) {
  const len = read.yards ? `${Math.round(read.plays)} y` : `${Math.round(read.plays * 3)} ft`;
  let rise = riseText(read.rise, read.yards);
  if (read.yards && rise !== 'Level') rise = rise.replace(/^(.) (.+) (Uphill|Downhill)$/, (m, a, amt, w) => `${a} Pin ${amt} ${w === 'Uphill' ? 'above' : 'below'}`);
  return `${rise} · Plays ${len}`;
}

/** How the ball's lying and what that costs, in words (the swing pad shows it: see swing.js). */
export function setLie(lie, club, slope, read = null) {
  $('lieLabel').textContent = LIE_NAMES[lie] || lie;
  const sl = !club.putter && slope ? slope : { across: 0, along: 0 };
  $('lieSlope').textContent = slopeText(sl);
  // the hole above or below, and the distance it plays (putting: the flat-green length to pull the meter to)
  $('lieElev').textContent = read ? readText(read) : '';
  const cost = $('lieCost');
  if (club.putter) $('clubCarry').textContent = read ? `plays ${Math.round(read.plays * 3)} ft` : `up to ${Math.round(30 * 3)} ft`; // (what to pull the meter back to)
  if (club.putter) {
    cost.textContent = lie === 'green' ? 'Putting' : '';
    cost.classList.remove('bad');
    return { name: LIE_NAMES[lie] || lie, cost: '', bad: false, slope: '' };
  }
  if (GOLFER.splash && club.sand && lie === 'bunker') {
    cost.textContent = 'Splash It Out';
    cost.classList.remove('bad');
    return { name: 'Hit the Line, Not the Ball', cost: '', bad: false, slope: slopeText(sl) };
  }
  const pct = Math.round((1 - lieEffect(club, lie).carry) * 100);
  cost.textContent = pct <= 0 ? 'Full Distance' : `−${pct}% Distance`;
  cost.classList.toggle('bad', pct >= 15);
  return { name: LIE_NAMES[lie] || lie, cost: pct <= 0 ? '' : `−${pct}%`, bad: pct >= 15, slope: slopeText(sl) };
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

export function setSpin(s) {
  const dot = $('spinDot');
  dot.style.transform = `translate(-50%, -50%) translateY(${-s * 23}px)`;
  const pct = Math.round(Math.abs(s) * 100);
  $('spinLabel').textContent = pct < 8 ? 'Normal' : s < 0 ? `Back ${pct}%` : `Top ${pct}%`;
}

const grade = (v) => (v >= 0.85 ? 'good' : v >= 0.55 ? 'ok' : 'bad');
const film = new StrikeFilm($('repFilm'));
const flight = new FlightFilm($('repTraj'));

/** Fill in the result card at impact (it opens once the ball stops). */
export function showReport(r, clubName, launch, shot, club, { lie, pin } = {}) {
  const el = $('report');
  const shapeTxt = r.putter || r.shank ? r.shape : `${r.contactLabel === 'Pure' || r.contactLabel === 'Solid' ? '' : r.contactLabel + ' '}${r.shape}`;
  $('repShape').textContent = shapeTxt;
  const c = $('repContact');
  c.textContent = r.contactLabel;
  c.className = `pill ${grade(r.contact)}`;
  $('repFlight').textContent = r.splash ? 'Splash' : r.flight && r.flight !== 'Stock' ? r.flight : '';
  $('repEyebrow').textContent = clubName;
  el.classList.add('hidden');
  el.classList.remove('pop');

  // The film of it, and under that in words what it shows.
  const turned = (v, a, b) => (Math.abs(v) < 0.5 ? 'Square' : `${Math.abs(v).toFixed(1)}° ${v > 0 ? a : b}`);
  const how = (v, ok, bad) => (Math.abs(v) < ok ? 'good' : Math.abs(v) < bad ? 'ok' : 'bad');
  $('repFacts').innerHTML = [
    r.splash ? ['Into the Sand', r.entry < 0.3 ? 'Ball First' : `${(Math.round(r.entry * 2) / 2).toString().replace('.5', '½').replace(/^0/, '')} in Behind`, how(r.entry - 2, 0.6, 1.15), ''] : ['Strike', strikeTxt(r, club), r.shank ? 'bad' : how(r.strikeOff, 0.3, 0.7), ''],
    ['Path', turned(r.path, 'In-Out', 'Out-In'), how(r.path, 3, 6), PATH],
    ['Face', turned(r.face, 'Open', 'Closed'), how(r.face, 2, 4.5), FACE],
  ].map(([k, v, g, dot]) => `<div><span>${dot ? `<i style="background:${dot}"></i>` : ''}${k}</span><b class="${g}">${v}</b></div>`).join('');
  film.load(r, club, launch, lie);
  const flew = launch && launch.ballMph > 0 && shot && !r.putter;
  $('repTrajWrap').style.display = flew ? '' : 'none';
  if (flew) flight.load(shot, launch, pin, r);
  redrawVis = () => flew && flight.play();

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

  // the Pure Swing Score, in a ring: and what made it up, a bar for each part
  const P = r.pure;
  $('repPure').classList.toggle('hidden', !P);
  if (P) {
    $('repPure').className = P.tone;
    $('repPure').style.setProperty('--k', P.score / 100);
    $('repPureN').textContent = P.score;
    $('repPureW').textContent = wordOf(P.score);
    $('repPureAvg').textContent = P.best ? 'Your Best Yet' : PURE.round.length > 1 ? `Round ${pureAverage()} · Best ${PURE.best}` : `Best ${PURE.best}`;
  }
  $('repParts').innerHTML = P ? P.parts.map(([k, v, of]) => `<div class="${toneOfScore((v / of) * 100)}"><span>${k}</span><i style="--k:${(v / of).toFixed(3)}"></i><b>${Math.round(v)}<small>/${of}</small></b></div>`).join('') : '';

  // The swing itself, as meters against the ideal.
  const tempoPos = (t) => clamp01((Math.log(t) - Math.log(1)) / (Math.log(6) - Math.log(1)));
  const tol = Math.exp(0.4);
  const meters = [
    meter('Power', `${Math.round(r.rawPower * 100)}%`, r.overswing > 0.03 ? 'bad' : 'good', clamp01(r.rawPower / 1.2), [(r.warnAt ?? 0.85) / 1.2, (r.redAt ?? 1) / 1.2], ['0%', '', 'Over']),
    meter('Tempo', `${r.tempo.toFixed(1)} : 1`, grade(r.tempoScore), tempoPos(r.tempo), [tempoPos(r.idealTempo / tol), tempoPos(r.idealTempo * tol)], ['Quick', `${r.idealTempo}:1`, 'Slow']),
    meter('Pace', `${Math.round(r.tD * 1000)} ms`, grade(r.paceScore), clamp01(0.5 + r.paceLn * 0.6), [0.5 - 0.25 * 0.6, 0.5 + 0.25 * 0.6], ['Slow', 'Smooth', 'Rushed']),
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
  return club?.putter ? 30 : club?.id === 'DR' ? 48 : club?.wood ? 40 : 32; // half the hitting area, mm
}
function strikeTxt(r, club) {
  if (r.shank) return 'Shank';
  if (r.strikeOff < 0.05) return 'Center';
  const mm = Math.round((Math.abs(r.strikePx) / (r.reach || TUNING.strikeRadius)) * faceMm(club));
  if (mm === 0) return 'Center';
  return `${mm} mm ${r.strikeSide}`;
}

/** Its numbers run up to what they are. */
function countUp(el) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const all = [...el.querySelectorAll('b')].map((b) => [b.firstChild, +b.firstChild?.data]).filter(([n, v]) => n && v > 4);
  const t0 = performance.now();
  const tick = (now) => {
    const k = Math.min(1, Math.max(0, now - t0) / 750);
    for (const [n, v] of all) n.data = k < 1 ? Math.round(v * (1 - (1 - k) ** 3)) : v;
    if (k < 1) requestAnimationFrame(tick);
  };
  tick(t0);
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
    film.play();
    if (!statsHidden) redrawVis?.();
    countUp($('repOutcome'));
    countUp($('repPure'));
    $('repNext').focus({ preventScroll: true });
  };
  resultPending = setTimeout(resultShow, delay);
}

/** True while the result card is showing (or about to). */
export const reportOpen = () => !!resultPending || !$('report').classList.contains('hidden');

export function hideReport() {
  clearTimeout(resultPending);
  resultPending = 0;
  film.stop();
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

let farTimer = 0;
/** How far that went, by the ball, when there's no card to say so. at: where on the screen, or null (low in the middle). pure: its Pure Swing Score. */
export function sayFar(far, unit, { at = null, pure = null, ms = 2300 } = {}) {
  const el = $('farTag');
  clearTimeout(farTimer);
  if (far == null) return el.classList.remove('show');
  el.innerHTML = `<b>${far}<small>${unit}</small></b>${pure ? `<span class="${pure.tone}">Pure Swing <i>${pure.score}</i></span>` : ''}`;
  const [w, h] = [window.innerWidth, window.innerHeight];
  el.style.left = `${Math.max(90, Math.min(w - 90, at ? at.x : w / 2))}px`;
  el.style.top = `${Math.min(h * 0.86, !at ? h * 0.8 : at.y < 150 ? at.y + 122 : at.y - 26)}px`;
  el.classList.add('show');
  farTimer = setTimeout(() => el.classList.remove('show'), ms);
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

export function showHoleDone({ hole, strokes, scores, holes, last, single }) {
  $('doneTitle').textContent = scoreName(strokes, hole.par);
  $('doneSub').textContent = `${strokes} stroke${strokes === 1 ? '' : 's'} on a par ${hole.par}${PURE.round.length ? ` · Pure Swing Average ${pureAverage()}` : ''}`;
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
  if (single) $('doneCard').innerHTML = `<p class="done-one">Hole ${hole.number}, ${hole.name}</p>`;
  $('doneNext').textContent = single ? 'Play It Again' : last ? 'Play Again' : 'Next Hole';
  $('doneMenu').textContent = single ? 'Pick Another Hole' : 'Main Menu';
  $('doneMenu').classList.toggle('hidden', !last && !single);
  $('holeDone').classList.remove('hidden');
  $('doneCard').querySelector('.now')?.scrollIntoView({ block: 'center' }); // (eighteen of them don't all fit)
}

export function hideHoleDone() {
  $('holeDone').classList.add('hidden');
}
