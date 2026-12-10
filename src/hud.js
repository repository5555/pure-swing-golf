// DOM overlay: hole card, wind, club picker, spin, shot report, toasts, overlays.
import { LIE_NAMES } from './course.js';

const $ = (id) => document.getElementById(id);

export function setHole(hole, holeCount) {
  $('holeNum').textContent = hole.index + 1;
  $('holeCount').textContent = holeCount;
  $('holeName').textContent = hole.name;
  $('holePar').textContent = `Par ${hole.par}`;
  $('holeYards').textContent = `${hole.length} yds`;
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

export function setSpin(s) {
  const dot = $('spinDot');
  dot.style.transform = `translate(-50%, -50%) translateY(${-s * 17}px)`;
  const pct = Math.round(Math.abs(s) * 100);
  $('spinLabel').textContent = pct < 8 ? 'Normal' : s < 0 ? `Back ${pct}%` : `Top ${pct}%`;
}

const grade = (v) => (v >= 0.85 ? 'good' : v >= 0.55 ? 'ok' : 'bad');

export function showReport(r, clubName, launch) {
  const el = $('report');
  const pathTxt = Math.abs(r.path) < 0.8 ? 'Square' : `${Math.abs(r.path).toFixed(1)}° ${r.path > 0 ? 'in-out' : 'out-in'}`;
  const faceTxt = Math.abs(r.face) < 0.8 ? 'Square' : `${Math.abs(r.face).toFixed(1)}° ${r.face < 0 ? 'closed' : 'open'}`;
  const paceTxt = r.paceScore >= 0.85 && Math.abs(r.paceLn) < 0.25 ? 'Smooth' : r.paceLn > 0 ? 'Rushed' : 'Slow';
  const shapeTxt = r.putter ? r.shape : `${r.contactLabel === 'Pure' || r.contactLabel === 'Solid' ? '' : r.contactLabel + ' '}${r.shape}`;
  $('repShape').textContent = shapeTxt;
  $('repClub').textContent = clubName;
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
  ];
  $('repMetrics').innerHTML = metrics
    .map(([k, v, g]) => `<div class="metric ${g}"><span>${k}</span><b>${v}</b></div>`)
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
  $('repTip').textContent = r.tip;
  $('repResult').textContent = 'Ball in flight…';
  // Filled in now but kept off screen while the ball is in the air; revealReport() shows it.
  el.classList.add('hidden', 'compact');
  el.classList.remove('pop');
}

/** Show the (one-line) report once the ball has stopped. Tap it for the full breakdown. */
export function revealReport() {
  const el = $('report');
  if (!el.classList.contains('hidden')) return;
  el.classList.add('compact');
  el.classList.remove('hidden', 'pop');
  void el.offsetWidth;
  el.classList.add('pop');
}

export function setReportResult(text) {
  $('repResult').textContent = text;
}

/** Shrink the report to one line so it doesn't cover the course while aiming. */
export function compactReport() {
  $('report').classList.add('compact');
}

$('report').addEventListener('click', (e) => {
  if (e.target.closest('#mulligan')) return;
  $('report').classList.toggle('compact');
});

export function hideReport() {
  $('report').classList.add('hidden');
}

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
