// "Show Me": your last swing on a big swing pad, next to a better one, both moving, at half speed. The better one can be a
// straight shot, a draw or a fade.
import { TUNING, idealSwing, drawRoutes } from './swing.js';
import { drawGolfBall } from './ballart.js';
import { handed } from './hand.js';

const $ = (id) => document.getElementById(id);
const YOU = '#ff9a3d';
const GOOD = '#5fe08a';
const SLOW = 0.5;
let run = 0;

/** Where a stroke has got to, t seconds in. */
function at(samples, t) {
  const n = samples.length;
  if (t <= samples[0].t) return { ...samples[0], i: 0 };
  let i = 0;
  while (i < n - 1 && samples[i + 1].t <= t) i++;
  if (i >= n - 1) return { ...samples[n - 1], i: n - 1 };
  const a = samples[i];
  const b = samples[i + 1];
  const k = (t - a.t) / Math.max(1e-4, b.t - a.t);
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, i };
}

const HOW = {
  '-1': 'To hit a draw: come down a little to the left of the dots, then swing up to the right, through the middle of the ball.',
  0: '',
  1: 'To hit a fade: come down a little to the right of the dots, then swing up to the left, through the middle of the ball.',
};

/** r: the swing (with the stroke it was made with); said: coach()'s words on it; curve: how it bent (that's the one shown first). */
export function showMe(r, said, { curve = 0 } = {}) {
  let shape = r.putter || r.whiff || Math.abs(curve) < 1.5 || Math.abs(r.fingerAngle || 0) < 6 ? 0 : Math.sign(curve);
  const { samples: raw, geo } = r.stroke;
  const el = $('showMe');
  const t0 = raw[0].t;
  const mine = raw.map((s) => ({ x: s.x, y: s.y, t: s.t - t0 }));
  const end = mine[mine.length - 1];
  mine.push({ x: end.x + (end.x - mine[Math.max(0, mine.length - 4)].x) * 0.8, y: end.y - geo.h * 0.12, t: end.t + 0.08 });
  let good = null;
  const pick = (s) => {
    shape = s;
    good = idealSwing(geo, r.rawPower, !!r.putter, s).samples;
    for (const b of $('smShape').children) {
      b.classList.toggle('on', +b.dataset.s === s);
      b.setAttribute('aria-checked', String(+b.dataset.s === s));
    }
    $('smFix').textContent = handed(HOW[s]) || said.fix || 'Nothing to fix. Do it again!';
    start = performance.now();
  };
  const { tB, tD } = idealSwing(geo, r.rawPower, !!r.putter);
  let start = 0;
  $('smShape').classList.toggle('hidden', !!r.putter);
  for (const b of $('smShape').children) b.onclick = () => pick(+b.dataset.s);
  pick(shape);
  // (both come down together, so the difference in speed is plain to see)
  const topOf = (s) => s.reduce((m, p, i) => (p.y >= s[m].y - 1 ? i : m), 0);
  const topMine = mine[topOf(mine)].t;
  const lead = Math.max(topMine, tB);
  const off = [lead - topMine, lead - tB];
  const total = lead + Math.max(end.t - topMine, tD) + 0.12;

  $('smWhy').textContent = said.why;
  const row = (k, a, b) => `<tr><th>${k}</th><td>${a}</td><td>${b}</td></tr>`;
  const pull = (p) => `${Math.round(p * 100)}%`;
  $('smTable').innerHTML =
    `<tr><th></th><td class="you">You</td><td class="good">Better</td></tr>` +
    (r.whiff ? '' : row('Pull back', `${r.tB.toFixed(2)} s`, `${tB.toFixed(2)} s`) + row('Come down', `${r.tD.toFixed(2)} s`, `${tD.toFixed(2)} s`)) +
    (r.putter ? '' : row('How far back', pull(r.rawPower), pull(Math.min(1, r.rawPower)))) +
    row('Crossed the ball', Math.abs(r.strikePx) <= (r.sweet ?? TUNING.sweetSpot) ? 'Middle' : handed(r.strikePx < 0 ? 'Left side' : 'Right side'), 'Middle');
  el.classList.remove('hidden');
  $('smClose').focus({ preventScroll: true });

  const c = $('smCanvas');
  const ctx = c.getContext('2d');
  const me = ++run;
  const draw = (now) => {
    if (me !== run) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) (c.width = Math.round(w * dpr)), (c.height = Math.round(h * dpr));
    const k = Math.min(w / geo.w, h / geo.h);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.translate((w - geo.w * k) / 2, (h - geo.h * k) / 2);
    ctx.scale(k, k);
    ctx.lineCap = ctx.lineJoin = 'round';
    const lane = (width, style, dash = []) => {
      ctx.setLineDash(dash);
      ctx.lineWidth = width;
      ctx.strokeStyle = style;
      ctx.beginPath();
      for (let y = 6; y <= geo.h - 6; y += 4) (y === 6 ? ctx.moveTo : ctx.lineTo).call(ctx, geo.arcX(y), y);
      ctx.stroke();
    };
    lane(2 * geo.br, 'rgba(243,236,219,0.1)');
    lane(1.4, 'rgba(243,236,219,0.55)', [4, 6]);
    ctx.setLineDash([]);
    if (TUNING.fan && !r.putter && shape) drawRoutes(ctx, geo, { r1: geo.br + 34, L: geo.lmax * Math.min(1, r.rawPower), only: -shape });
    drawGolfBall(ctx, geo.ballX, geo.ballY, geo.br);
    // round and round, with a rest at the end of each
    const t = Math.min(total, (((now - start) / 1000) * SLOW) % (total + 0.7));
    for (const [s, o, col] of [[good, off[1], GOOD], [mine, off[0], YOU]]) {
      const p = at(s, t - o);
      const top = topOf(s);
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(s[0].x, s[0].y);
      for (let i = 1; i <= Math.min(p.i, top); i++) ctx.lineTo(s[i].x, s[i].y);
      if (p.i < top) ctx.lineTo(p.x, p.y);
      ctx.stroke();
      if (p.i >= top) {
        ctx.globalAlpha = 1;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(s[top].x, s[top].y);
        for (let i = top + 1; i <= p.i; i++) ctx.lineTo(s[i].x, s[i].y);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = col;
      ctx.strokeStyle = 'rgba(8,18,12,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
  $('smAgain').onclick = () => (start = performance.now());
  $('smClose').onclick = hideShowMe;
}

export const showMeOpen = () => !$('showMe').classList.contains('hidden');
export function hideShowMe() {
  run++;
  $('showMe').classList.add('hidden');
}
