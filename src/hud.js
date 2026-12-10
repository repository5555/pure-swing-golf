// DOM overlay: hole card, wind, club picker, spin, shot report, toasts, overlays.
import { LIE_NAMES } from './course.js';
import { drawLie } from './ballart.js';
import { lieEffect } from './shot.js';
import { TUNING, strikeColor } from './swing.js';

const $ = (id) => document.getElementById(id);

export function setHole(hole, holeCount) {
  $('holeEyebrow').textContent = `Hole ${hole.index + 1} of ${holeCount}`;
  $('holeName').textContent = hole.name;
  $('holePar').textContent = `Par ${hole.par}`;
  $('holeYards').textContent = `${hole.length} yds`;
  setLabels('Shot', 'To pin', 'Lie');
}

/** Hole card for the driving range. */
export function setRange() {
  $('holeEyebrow').textContent = 'Practice';
  $('holeName').textContent = 'Driving Range';
  $('holePar').textContent = 'Any club';
  $('holeYards').textContent = 'flags every 50 y';
  setLabels('Ball', 'Last carry', 'Best');
}

function setLabels(a, b, c) {
  $('statA').textContent = a;
  $('statB').textContent = b;
  $('statC').textContent = c;
}

export function setRangeStatus({ ball, last, best }) {
  $('stroke').textContent = ball;
  $('toPin').textContent = last == null ? '—' : `${Math.round(last)} y`;
  $('lie').textContent = best == null ? '—' : `${Math.round(best)} y`;
}

export function setStatus({ strokes, toPin, onGreen, lie }) {
  $('stroke').textContent = strokes + 1;
  $('toPin').textContent = onGreen ? `${Math.round(toPin * 3)} ft` : `${Math.round(toPin)} y`;
  $('lie').textContent = LIE_NAMES[lie] || lie;
}

export function setWind(w) {
  $('windMph').textContent = Math.round(w.mph);
  $('windArrow').style.transform = `rotate(${w.angle}rad)`;
}

export function setClub(club, carry) {
  $('clubName').textContent = club.name;
  $('clubCarry').textContent = club.putter ? `up to ${Math.round(30 * 3)} ft` : `${Math.round(carry)} y carry`;
}

let shownLie = null;
/** The lie under the spin ball: a picture of how the ball sits, and what it costs. */
export function setLie(lie, club) {
  if (lie !== shownLie) {
    shownLie = lie;
    drawLie($('lieBack'), $('lieFront'), lie, { cx: 42, cy: 40, r: 32 });
  }
  $('lieLabel').textContent = LIE_NAMES[lie] || lie;
  const cost = $('lieCost');
  if (club.putter) {
    cost.textContent = lie === 'green' ? 'Putting' : '';
    cost.classList.remove('bad');
    return;
  }
  const pct = Math.round((1 - lieEffect(club, lie).carry) * 100);
  cost.textContent = pct <= 0 ? 'Full distance' : `−${pct}% distance`;
  cost.classList.toggle('bad', pct >= 15);
}

export function setSpin(s) {
  const dot = $('spinDot');
  dot.style.transform = `translate(-50%, -50%) translateY(${-s * 23}px)`;
  const pct = Math.round(Math.abs(s) * 100);
  $('spinLabel').textContent = pct < 8 ? 'Normal' : s < 0 ? `Back ${pct}%` : `Top ${pct}%`;
}

const grade = (v) => (v >= 0.85 ? 'good' : v >= 0.55 ? 'ok' : 'bad');

export function showReport(r, clubName, launch) {
  const el = $('report');
  const pathTxt = Math.abs(r.path) < 0.8 ? 'Square' : `${Math.abs(r.path).toFixed(1)}° ${r.path > 0 ? 'in-out' : 'out-in'}`;
  const faceTxt = Math.abs(r.face) < 0.8 ? 'Square' : `${Math.abs(r.face).toFixed(1)}° ${r.face < 0 ? 'closed' : 'open'}`;
  const paceTxt = r.paceScore >= 0.85 && Math.abs(r.paceLn) < 0.25 ? 'Smooth' : r.paceLn > 0 ? 'Rushed' : 'Slow';
  const shapeTxt = r.putter || r.shank ? r.shape : `${r.contactLabel === 'Pure' || r.contactLabel === 'Solid' ? '' : r.contactLabel + ' '}${r.shape}`;
  $('repShape').textContent = shapeTxt;
  const c = $('repContact');
  c.textContent = r.contactLabel;
  c.className = `pill ${grade(r.contact)}`;
  const metrics = [
    ['Power', `${Math.round(r.rawPower * 100)}%`, r.overswing > 0.03 ? 'bad' : 'good'],
    ['Tempo', `${r.tempo.toFixed(1)}:1`, grade(r.tempoScore)],
    ['Pace', `${paceTxt} · ${Math.round(r.tD * 1000)}ms`, grade(r.paceScore)],
    ['Line', r.straightScore >= 0.85 ? 'Straight' : 'Wobbly', grade(r.straightScore)],
    ['Path', pathTxt, 'neutral'],
    ['Face', faceTxt, 'neutral'],
    ['Strike', strikeTxt(r), r.strikeOff < 0.05 ? 'good' : r.strikeOff < 0.55 ? 'ok' : 'bad', strikeMeter(r)],
  ];
  $('repMetrics').innerHTML = metrics
    .map(([k, v, g, extra = '']) => `<div class="metric ${g}"><span>${k}</span><b>${v}</b>${extra}</div>`)
    .join('');
  // Launch-monitor numbers for full shots.
  const lm = $('repLaunch');
  if (launch && launch.ballMph > 0) {
    const axis = Math.abs(launch.axisDeg) < 1 ? 'Straight' : `${Math.round(Math.abs(launch.axisDeg))}° ${launch.axisDeg > 0 ? 'R' : 'L'}`;
    const rows = [
      ['Ball speed', `${Math.round(launch.ballMph)} mph`],
      ['Launch', `${launch.launchDeg.toFixed(1)}°`],
      ['Spin', `${Math.round(launch.spinRpm / 10) * 10} rpm`],
      ['Spin axis', axis],
      ['Apex', `${Math.round(launch.apexYd)} y`],
      ['Descent', `${Math.round(launch.descentDeg)}°`],
    ];
    lm.innerHTML = rows.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
    lm.style.display = '';
  } else lm.style.display = 'none';
  $('repLaunchTitle').style.display = lm.style.display;
  $('repTip').textContent = r.tip;
  $('repEyebrow').textContent = clubName;
  // Filled in now, but kept off screen while the ball is in the air: showResult() opens it.
  el.classList.add('hidden');
  el.classList.remove('pop');
}

const strikeTxt = (r) => (r.strikeOff < 0.05 ? 'Center of the face' : `${r.strikeOff < 0.55 ? 'Slightly off the' : 'Off the'} ${r.strikeSide.toLowerCase()}`);

/** A little club face with a dot where the ball was struck (toe on the left, heel on the right). */
function strikeMeter(r) {
  const pct = 50 + Math.max(-1, Math.min(1, r.strikePx / TUNING.strikeRadius)) * 42;
  const sw = (TUNING.sweetSpot / TUNING.strikeRadius) * 84;
  const col = strikeColor(r.strikeOff).join(',');
  return `<div class="strike"><i class="face"></i><i class="sweet" style="left:${50 - sw / 2}%;width:${sw}%"></i><i class="dot" style="left:${pct}%;background:rgb(${col});box-shadow:0 0 0 2px rgba(0,0,0,0.35),0 0 10px rgba(${col},0.8)"></i><small>toe</small><small>heel</small></div>`;
}

let resultPending = 0;
/**
 * Open the full result card once the ball has stopped.
 * { banner, bad, eyebrow, outcome: [[label, value, unit]], next } — closed with ✕ / Next / Esc.
 */
export function showResult({ banner = '', bad = false, eyebrow, outcome = [], next = 'Next shot', delay = 650 }) {
  const b = $('repBanner');
  b.textContent = banner;
  b.classList.toggle('bad', bad);
  if (eyebrow) $('repEyebrow').textContent = eyebrow;
  $('repOutcome').innerHTML = outcome.map(([k, v, u]) => `<div><span>${k}</span><b>${v}${u ? `<small>${u}</small>` : ''}</b></div>`).join('');
  $('repNext').textContent = next;
  clearTimeout(resultPending);
  // A short beat so you see the ball settle first.
  resultPending = setTimeout(() => {
    resultPending = 0;
    const el = $('report');
    el.classList.remove('hidden', 'pop');
    void el.offsetWidth;
    el.classList.add('pop');
    $('repNext').focus({ preventScroll: true });
  }, delay);
}

/** True while the result card is showing (or about to). */
export const reportOpen = () => !!resultPending || !$('report').classList.contains('hidden');

export function hideReport() {
  clearTimeout(resultPending);
  resultPending = 0;
  $('report').classList.add('hidden');
}

// Swing stats can be tucked away; the choice is remembered on this device.
const STATS_KEY = 'pureSwing.hideStats';
function applyStats(hidden) {
  $('repCard').classList.toggle('brief', hidden);
  $('repToggle').innerHTML = hidden ? 'Show swing stats <span>▾</span>' : 'Hide swing stats <span>▴</span>';
  $('repToggle').setAttribute('aria-expanded', String(!hidden));
}
let statsHidden = false;
try {
  statsHidden = localStorage.getItem(STATS_KEY) === '1';
} catch {
  /* storage blocked */
}
applyStats(statsHidden);
$('repToggle').addEventListener('click', () => {
  statsHidden = !statsHidden;
  applyStats(statsHidden);
  try {
    localStorage.setItem(STATS_KEY, statsHidden ? '1' : '0');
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
  if (strokes === 1) return 'Hole in one!';
  const d = strokes - par;
  return { '-3': 'Albatross!', '-2': 'Eagle!', '-1': 'Birdie!', 0: 'Par', 1: 'Bogey', 2: 'Double bogey', 3: 'Triple bogey' }[d] ?? `+${d}`;
}

export function showHoleDone({ hole, strokes, scores, holes, last }) {
  $('doneTitle').textContent = scoreName(strokes, hole.par);
  $('doneSub').textContent = `${strokes} stroke${strokes === 1 ? '' : 's'} on a par ${hole.par}`;
  const rows = holes
    .map((h, i) => {
      const s = scores[i];
      const cls = s == null ? '' : s < h.par ? 'under' : s > h.par ? 'over' : 'even';
      return `<tr><td>${i + 1}</td><td>${h.name}</td><td>${h.par}</td><td class="${cls}">${s ?? '–'}</td></tr>`;
    })
    .join('');
  const played = scores.filter((s) => s != null);
  const parPlayed = holes.slice(0, played.length).reduce((a, h) => a + h.par, 0);
  const total = played.reduce((a, b) => a + b, 0);
  const diff = total - parPlayed;
  $('doneCard').innerHTML = `<table><thead><tr><th>#</th><th>Hole</th><th>Par</th><th>Score</th></tr></thead><tbody>${rows}</tbody>
    <tfoot><tr><td></td><td>Total</td><td>${parPlayed}</td><td>${total} <small>(${diff === 0 ? 'E' : diff > 0 ? '+' + diff : diff})</small></td></tr></tfoot></table>`;
  $('doneNext').textContent = last ? 'Play again' : 'Next hole';
  $('holeDone').classList.remove('hidden');
}

export function hideHoleDone() {
  $('holeDone').classList.add('hidden');
}
