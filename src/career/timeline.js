// Where you are in the season, and how the whole career has gone: a strip of the season's weeks, and a chart of your place in the
// world to slide along and zoom in on.
import * as W from './world.js';
import { TOURS, EVENTS, WEEKS, eventAt, inWeek } from './calendar.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const FLAG = '<svg viewBox="0 0 12 16" aria-hidden="true"><path d="M2 15V1l9 3.500L2 8" fill="currentColor" stroke="currentColor" stroke-width="1.400" stroke-linejoin="round"/></svg>';
const CUP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10v2h3c0 4-1.500 6-4 6.300-.6 1.500-1.500 2.400-2.800 2.900V18H16v3H8v-3h2.800v-3.800C9.500 13.700 8.600 12.800 8 11.300 5.500 11 4 9 4 5h3z" fill="currentColor"/></svg>';

/** What there is for you in a week: the tournament you can play, what you did in the one you've played, or nothing. */
function weekOf(C, w) {
  const r = C.log.find((l) => l.y === C.year && l.w === w);
  if (r) return { r, e: eventAt(r.ev) };
  const list = ['tour', 'minor', 'am'].map((t) => inWeek(w, t)).filter(Boolean);
  const e = list.find((q) => !W.barred(C, q) || (w < C.week && q.t === W.you(C).t));
  return { e };
}
const how = (r) => (r.won || r.place === 1 ? 'won' : r.out ? 'cut' : r.place <= 10 ? 'ten' : 'did');
const said = (r) => (r.won || r.place === 1 ? 'You won' : r.out ? 'Missed the cut' : `You were ${r.tied ? 'tied ' : ''}${W.ord(r.place)}`);

/** The season, week by week: what you've done, where you are, and what's coming. to: the week you're on your way to. */
export function season(C, { to = null, big = false } = {}) {
  const cells = [];
  for (let w = 1; w <= WEEKS; w++) {
    const { r, e } = weekOf(C, w);
    const past = w < C.week;
    const kind = r ? how(r) : past ? 'off' : e ? 'next' : 'none';
    const on = w === (to ?? C.week);
    const t = r ? `Week ${w}: ${r.name}. ${said(r)}` : past ? `Week ${w}: you rested` : e ? `Week ${w}: ${e.name}` : `Week ${w}: nothing to play`;
    cells.push(`<div class="${kind} ${on ? 'here' : ''} ${e?.big === 'major' ? 'major' : ''} ${to && w >= C.week && w < to ? 'going' : ''}" ${e ? `data-ev="${e.id}"` : ''} title="${esc(t)}"><i>${kind === 'won' ? CUP : r && !r.out ? r.place : ''}</i>${on ? `<u>${FLAG}</u>` : ''}<small>${w === 1 || w % 5 === 0 ? w : ''}</small></div>`);
  }
  return `<div class="tl ${big ? 'big' : ''}"><div class="tl-row" style="--done:${(((to ?? C.week) - 0.5) / WEEKS) * 100}%">${cells.join('')}</div>${big ? '<div class="tl-key"><span class="won"><i></i>Won</span><span class="ten"><i></i>Top 10</span><span class="did"><i></i>Made the cut</span><span class="cut"><i></i>Missed it</span><span class="next"><i></i>You can play</span><span class="next major"><i></i>Major</span></div>' : ''}</div>`;
}

// ── Your place in the world, over the years ──
/** The weeks it's kept for: [week since the start, place in the world]. An older save only has each year's end. */
function points(C) {
  const from = W.you(C).since;
  const at = (y, w) => (y - from) * WEEKS + w;
  const kept = (C.rk || []).map(([y, w, p]) => [at(y, w), p]);
  const first = kept[0]?.[0] ?? 1e9;
  return [...C.hist.map((h) => [at(h.y, WEEKS), h.w]).filter(([x, p]) => x < first && p < 999), ...kept];
}
const SPANS = [['1', 'This Season'], ['3', 'Three Years'], ['all', 'Whole Career']];
const TINT = { am: '#5fae7a', minor: '#d98a4b', tour: '#4f9ad0' };
/** The chart. span: '1', '3' or 'all'. */
export function climb(C, span = 'all') {
  const me = W.you(C);
  const now = (C.year - me.since) * WEEKS + Math.min(C.week, WEEKS);
  const x0 = span === 'all' ? 0 : Math.max(0, (C.year - me.since - (+span - 1)) * WEEKS);
  const x1 = span === 'all' ? Math.max(now, WEEKS) : Math.max(x0 + WEEKS * +span, now);
  const P = points(C).filter(([x]) => x >= x0);
  const seg = `<div class="cr-seg small">${SPANS.map(([k, n]) => `<button data-sub="span:${k}" aria-pressed="${k === span}">${n}</button>`).join('')}</div>`;
  const B = [44, 14, 12, 30]; // left, top, right, bottom
  const [w, h] = [680, 300];
  const worst = Math.max(60, ...P.map((p) => p[1]));
  const lg = (r) => Math.log(r + 1);
  const X = (x) => B[0] + ((x - x0) / (x1 - x0)) * (w - B[0] - B[2]);
  const Y = (r) => B[1] + ((lg(r) - lg(1)) / (lg(worst * 1.15) - lg(1))) * (h - B[1] - B[3]);
  // which tour you were on, behind it all
  const years = [...C.hist.map((q) => [q.y, q.t]), ...(C.done ? [] : [[C.year, me.t]])];
  const bands = years.map(([y, t]) => [(y - me.since) * WEEKS, (y - me.since + 1) * WEEKS, t, y]).filter(([, b]) => b > x0);
  const won = C.cups.map((c) => {
    const e = eventAt(c.ev);
    const x = (c.y - me.since) * WEEKS + e.w;
    const at = P.length ? P.reduce((b, p) => (Math.abs(p[0] - x) < Math.abs(b[0] - x) ? p : b)) : [x, worst];
    return { x, r: at[1], e, y: c.y };
  }).filter((q) => q.x >= x0);
  const marks = [1, 10, 50, 100, 200, 300].filter((r) => r <= worst * 1.1);
  const best = P.reduce((b, p) => (!b || p[1] < b[1] ? p : b), null);
  const line = P.map(([x, r], i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(r).toFixed(1)}`).join('');
  const end = P[P.length - 1];
  const every = Math.max(1, Math.ceil(bands.length / 10));
  const svg = `<svg class="tl-chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Your place in the world${best ? `. Best: ${W.ord(best[1])}` : ''}">
    ${bands.map(([a, b, t]) => `<rect x="${X(Math.max(a, x0))}" y="${B[1]}" width="${Math.max(0, X(Math.min(b, x1)) - X(Math.max(a, x0)))}" height="${h - B[1] - B[3]}" fill="${TINT[t]}" opacity="0.13"/>`).join('')}
    ${marks.map((r) => `<path d="M${B[0]} ${Y(r)}H${w - B[2]}" stroke="#fff" opacity="0.1"/><text x="${B[0] - 8}" y="${Y(r) + 4}" text-anchor="end">${r === 1 ? 'No. 1' : r}</text>`).join('')}
    ${bands.map(([a, , , y], i) => (i % every ? '' : `<text x="${X(Math.max(a, x0)) + 4}" y="${h - 10}">${y}${bands.length <= 4 ? ` · Age ${y - me.b}` : ''}</text>`)).join('')}
    ${P.length ? `<path d="${line}L${X(end[0])} ${h - B[3]}L${X(P[0][0])} ${h - B[3]}Z" fill="url(#tlg)"/><path d="${line}" fill="none" stroke="#ffd23f" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
    <defs><linearGradient id="tlg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd23f" stop-opacity="0.3"/><stop offset="1" stop-color="#ffd23f" stop-opacity="0"/></linearGradient></defs>
    ${won.map((q) => `<g data-ev="${q.e.id}" class="win ${q.e.big === 'major' ? 'major' : ''}" transform="translate(${X(q.x)} ${Y(q.r)})"><title>${esc(q.e.name)}, ${q.y}</title><circle r="${q.e.big === 'major' ? 11 : 8}"/><path transform="scale(${q.e.big === 'major' ? 0.6 : 0.43}) translate(-12 -12)" d="M7 3h10v2h3c0 4-1.500 6-4 6.300-.6 1.500-1.500 2.400-2.800 2.900V18H16v3H8v-3h2.800v-3.800C9.500 13.700 8.600 12.800 8 11.300 5.500 11 4 9 4 5h3z"/></g>`).join('')}
    ${end ? `<circle cx="${X(end[0])}" cy="${Y(end[1])}" r="6" fill="#fff" stroke="#0c1611" stroke-width="2"/>` : ''}
    <g class="tl-at" visibility="hidden"><path stroke="#fff" opacity="0.5"/><circle r="5" fill="#ffd23f"/></g></svg>`;
  const key = [...new Set(bands.map((b) => b[2]))].map((t) => `<span><i style="background:${TINT[t]}"></i>${TOURS[t].name}</span>`).join('');
  chart = { P, X, Y, x0, x1, w, since: me.since, b: me.b, bot: h - B[3], top: B[1] };
  return `<div class="tl-climb">${seg}${svg}<p class="tl-say">${P.length > 1 ? (best ? `Best so far: ${W.ord(best[1])} in the world. Slide along the line to look back.` : '') : 'Your line starts here. Every week adds to it.'}</p><div class="tl-key">${key}</div></div>`;
}
let chart = null;
/** Sliding along the chart says where you stood then. */
export function wire(root) {
  const svg = root.querySelector('.tl-chart');
  if (!svg || !chart?.P.length) return;
  const g = svg.querySelector('.tl-at');
  const out = root.querySelector('.tl-say');
  const move = (e) => {
    const r = svg.getBoundingClientRect();
    const vx = ((e.clientX - r.left) / r.width) * chart.w;
    const p = chart.P.reduce((b, q) => (Math.abs(chart.X(q[0]) - vx) < Math.abs(chart.X(b[0]) - vx) ? q : b));
    const y = chart.since + Math.floor((p[0] - 1) / WEEKS);
    g.setAttribute('visibility', 'visible');
    g.querySelector('path').setAttribute('d', `M${chart.X(p[0])} ${chart.top}V${chart.bot}`);
    g.querySelector('circle').setAttribute('transform', `translate(${chart.X(p[0])} ${chart.Y(p[1])})`);
    out.textContent = `${y}, week ${((p[0] - 1) % WEEKS) + 1}, age ${y - chart.b}: ${W.ord(p[1])} in the world`;
  };
  svg.addEventListener('pointerdown', move);
  svg.addEventListener('pointermove', move);
}

/** What going on to week `to` means: [the tournaments you could have played]. */
export function missed(C, to) {
  const list = [];
  for (let w = C.week; w < Math.min(to, WEEKS + 1); w++) for (const t of ['tour', 'minor', 'am']) {
    const e = inWeek(w, t);
    if (e && !W.barred(C, e)) list.push(e);
  }
  return list;
}

export const CSS = `
.tl { margin: 2px 0 18px; } .tl-row { position: relative; display: grid; grid-template-columns: repeat(${WEEKS}, minmax(0, 1fr)); padding-top: 24px; }
.tl-row::before, .tl-row::after { content: ''; position: absolute; left: 0; top: 33px; height: 4px; border-radius: 2px; width: 100%; background: rgba(255,255,255,0.12); } .tl-row::after { width: var(--done); background: var(--flag); transition: width 1.1s cubic-bezier(.3,.7,.2,1); }
.tl-row > div { position: relative; z-index: 1; display: flex; flex-direction: column; align-items: center; cursor: default; } .tl-row > div[data-ev] { cursor: pointer; }
.tl i { display: grid; place-items: center; width: 6px; height: 6px; margin: 8px 0; border-radius: 50%; background: #5d6d63; font: 700 10px/1 var(--cond); font-style: normal; color: #0c1611; box-sizing: border-box; }
.tl :is(.won, .ten, .did, .cut, .next) i { width: 18px; height: 18px; margin: 2px 0; max-width: calc(100% - 1px); } @media (max-width: 560px) { .tl :is(.won, .ten, .did, .cut, .next) i { height: 11px; width: 11px; margin: 5.5px 0; font-size: 0; } .tl-key i { flex: none; } }
.tl .won i { background: var(--flag); } .tl .won i svg { width: 12px; height: 12px; } .tl .ten i { background: #63cf8f; } .tl .did i { background: #c8d0c6; } .tl .cut i { background: #e5654f; } .tl .next i { background: #0c1611; border: 2px solid #c8d0c6; } .tl .next.major i { border-color: var(--flag); background: #4a3c12; }
.tl .going i { opacity: 0.5; } .tl .here i { box-shadow: 0 0 0 3px rgba(255,210,63,0.45); } .tl u { position: absolute; top: -23px; left: calc(50% - 3px); color: var(--flag); text-decoration: none; animation: tlflag 0.5s cubic-bezier(.2,.9,.3,1.3); } .tl u svg { width: 15px; height: 20px; display: block; } @keyframes tlflag { from { transform: translateY(-10px); opacity: 0; } }
#career .tl small { font: 600 12px/1 var(--cond); height: 12px; margin-top: 2px; } .tl-key { display: flex; flex-wrap: wrap; gap: 5px 16px; margin-top: 12px; font-size: 13px; color: var(--muted); } .tl-key span { display: flex; align-items: center; gap: 6px; } .tl-key i { width: 12px !important; height: 12px !important; margin: 0 !important; border-radius: 50%; display: inline-block; }
.tl-chart { display: block; width: 100%; height: auto; touch-action: pan-y; } .tl-chart text { fill: #9fb0a5; font: 600 13px var(--cond); } .tl-chart .win circle { fill: var(--flag); stroke: #0c1611; stroke-width: 2; } .tl-chart .win path { fill: #1a1406; } .tl-chart .win { cursor: pointer; } .tl-chart .major circle { fill: #fff3c4; stroke: var(--flag); stroke-width: 3; } .tl-say { min-height: 20px; margin: 8px 0 0; color: #cfd6cc; font-size: 14px; }
@media (max-width: 560px) { .tl-chart text { font-size: 19px; } }
.cr-go2 { text-align: center; } .cr-go2 h2 { font-size: 30px; } .cr-go2 .from { display: flex; justify-content: center; align-items: center; gap: 18px; margin: 14px 0 16px; } .cr-go2 .from b { font: 800 46px/1 var(--cond); display: block; } .cr-go2 .from span:last-child b { color: var(--flag); } .cr-go2 .from svg { width: 34px; height: 34px; color: var(--muted); } .cr-go2 .pass { padding: 12px 14px; border-radius: 12px; background: rgba(239,90,69,0.16); text-align: left; margin-bottom: 12px; } .cr-go2 .pass > b { display: block; font: 700 18px/1.2 var(--cond); color: #ffb0a2; } .cr-go2 .pass div { padding-top: 7px; } .cr-go2 .cr-acts { justify-content: center; } #career .cr-go2 .cr-acts button { min-height: 48px; }
.cr-turn { position: fixed; inset: 0; z-index: 3; display: grid; place-content: center; justify-items: center; gap: 6px; padding: 24px; text-align: center; background: rgba(8,16,12,0.95); animation: trin 0.2s; cursor: pointer; } .cr-turn > * { max-width: min(760px, 90vw); } .cr-turn h1 { font-size: clamp(54px, 15vw, 112px) !important; color: var(--flag); } .cr-turn .tl { width: min(760px, 90vw); margin-top: 20px; } .cr-turn p { margin: 4px 0; color: #cfd6cc; font-size: 16px; } .cr-turn.out { opacity: 0; transition: opacity 0.25s; } @keyframes trin { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .tl-row::after { transition: none; } .tl u, .cr-turn { animation: none; } }
`;
