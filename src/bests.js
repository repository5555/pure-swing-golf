// Your bests, kept in this browser only (nothing leaves it): your best rounds on each course, and records
// (longest drive, longest carry, longest putt holed, closest approach) plus how many aces, eagles and
// birdies you've made.

import { PLACES } from './course.js';

const KEY = 'pureSwing.bests';
const ROUNDS_KEPT = 5;

const blank = () => ({ v: 1, rounds: { demo: [], coast: [], back: [], full: [] }, rec: {}, count: { ace: 0, eagle: 0, birdie: 0, rounds: 0 } });

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    // (rounds from when those two had only three holes: not to be set beside rounds of nine)
    if (d?.v === 1 && d.rounds)
      for (const k of ['desert', 'links']) {
        const was = (d.rounds[k] || []).filter((r) => r.par < 20);
        if (!was.length) continue;
        d.rounds[k + '3'] = [...(d.rounds[k + '3'] || []), ...was];
        d.rounds[k] = d.rounds[k].filter((r) => r.par >= 20);
      }
    if (d && d.v === 1) return { ...blank(), ...d, rounds: { ...blank().rounds, ...d.rounds }, count: { ...blank().count, ...d.count } };
  } catch {
    /* none yet, or storage blocked */
  }
  return blank();
}
let data = load();
setTimeout(() => placeStats('coast'));
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* storage blocked: bests last for this visit only */
  }
}
const today = () => new Date().toISOString().slice(0, 10);

/**
 * A record set if it beats the old one. kind: 'drive' | 'carry' | 'putt' (bigger is better) or
 * 'approach' (smaller is better). Returns 'new' when it beats your old best, 'first' for the first one
 * of its kind, or false.
 */
export function offerRecord(kind, value, info) {
  // (and the best of it on that course)
  const here = placeStats(info.course).rec;
  const was = here[kind];
  if (!was || (kind === 'approach' ? value < was.value : value > was.value)) {
    here[kind] = { value, ...info, date: today() };
    save();
  }
  const old = data.rec[kind];
  const better = kind === 'approach' ? !old || value < old.value : !old || value > old.value;
  if (!better) return false;
  data.rec[kind] = { value, ...info, date: today() };
  save();
  return old ? 'new' : 'first';
}

/** A hole finished: count aces, eagles and birdies. */
export function holeDone(strokes, par, course) {
  const what = strokes === 1 ? 'ace' : strokes <= par - 2 ? 'eagle' : strokes === par - 1 ? 'birdie' : '';
  if (!what) return;
  for (const c of [data.count, placeStats(course).count]) c[what] = (c[what] || 0) + 1;
  save();
}
/** How you've done at one place. (The very first saves only had everything together: the records in those know where they were set.) */
function placeStats(course) {
  const p = placeOf(course);
  if (!data.by) {
    data.by = {};
    for (const [k, v] of Object.entries(data.rec)) if (v.course) ((data.by[placeOf(v.course)] ||= { rec: {}, count: {} }).rec[k] = v);
  }
  return (data.by[p] ||= { rec: {}, count: {} });
}

/** A whole round finished. Returns its place among your best rounds on that course (1 = best), or 0. */
export function roundDone(course, score, par) {
  data.count.rounds++;
  const here = placeStats(course).count;
  here.rounds = (here.rounds || 0) + 1;
  const list = data.rounds[course] || (data.rounds[course] = []);
  const entry = { score, par, date: today() };
  list.push(entry);
  list.sort((a, b) => a.score - a.par - (b.score - b.par) || a.date.localeCompare(b.date));
  const place = list.indexOf(entry) + 1;
  list.splice(ROUNDS_KEPT);
  save();
  return place <= ROUNDS_KEPT ? place : 0;
}

export function clearBests() {
  data = blank();
  save();
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const toPar = (d) => (d === 0 ? 'E' : d > 0 ? `+${d}` : `${d}`);
const nice = (iso) => {
  const d = new Date(iso + 'T12:00:00');
  return isNaN(d) ? iso : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

const PLACE = Object.fromEntries(Object.entries(PLACES).map(([k, p]) => [k, p.name]));
const WHERE = Object.fromEntries(Object.entries(PLACES).map(([k, { front, back, full }]) => [k, { front, back, full }]));
/** Those you've played. */
const been = () => Object.keys(WHERE).filter((p) => data.by?.[p]?.count?.rounds || [...Object.values(WHERE[p]), ...(p === 'coast' ? ['demo'] : [])].some((c) => data.rounds[c]?.length));
/** Your best round on any of these, as "69 (−3)". */
export function bestOf(courses) {
  const r = courses.map((c) => data.rounds[c]?.[0]).filter((r) => r && r.par > 60)[0] || courses.map((c) => data.rounds[c]?.[0]).filter(Boolean).sort((a, b) => a.score - a.par - b.score + b.par)[0];
  return r ? `${r.score} (${toPar(r.score - r.par)})` : '';
}
const LONG = { front: 'Front Nine', back: 'Back Nine', full: 'All 18' };
const placeOf = (course) => Object.keys(WHERE).find((p) => course === 'demo' ? p === 'coast' : Object.values(WHERE[p]).includes(course)) || 'coast';

let page = 'all';
const nth = (n) => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th');
/** The bests sheet's contents: everything together, or one of the courses. cups: how the tournaments have gone ({ coast: { played, won, best }, … }), with their names. */
export function bestsHTML(cups = {}, career = null) {
  if (page === 'career' && !career) page = 'all';
  const tabs = `<div class="b-tabs" role="tablist">${[['all', 'All'], ...been().map((p) => [p, PLACE[p]]), ...(career ? [['career', 'Career']] : [])].map(([k, n]) => `<button role="tab" aria-selected="${k === page}" data-bests="${k}">${n}</button>`).join('')}</div>`;
  return tabs + (page === 'career' ? careers(career) : page === 'all' ? all(cups) : one(page, cups));
}
/** A tap on one of its tabs: true if it was. */
export function bestsTap(e) {
  const to = e.target.closest('[data-bests]')?.dataset.bests;
  if (to) page = to;
  return !!to;
}
function recs(R, course) {
  const where = (r) => (r ? `<small>${esc(r.club || '')}${r.hole ? ` · ${esc(r.hole)}` : ''}${!course && r.course ? ` · ${PLACE[placeOf(r.course)]}` : ''}${r.date ? ` · ${nice(r.date)}` : ''}</small>` : '');
  const tile = (label, r, fmt) => `<div class="b-rec"><span>${label}</span><b>${r ? fmt(r.value) : '–'}</b>${where(r)}</div>`;
  return `<h4>Records</h4><div class="b-recs">${[
    tile('Longest Drive', R.drive, (v) => `${Math.round(v)}<small>y</small>`),
    tile('Longest Carry', R.carry, (v) => `${Math.round(v)}<small>y</small>`),
    tile('Longest Putt Made', R.putt, (v) => `${Math.round(v)}<small>ft</small>`),
    tile('Closest Approach', R.approach, (v) => (v < 0.5 ? 'Holed!' : `${v < 10 ? v.toFixed(1) : Math.round(v)}<small>ft</small>`)),
  ].join('')}</div>`;
}
/** Your career's own (career/pages.js gives it). */
function careers({ name, K, rec, cups, legacy }) {
  const r = (v) => (v == null ? null : { value: v });
  const n = (k, v) => `<div><b>${v}</b><span>${k}</span></div>`;
  return `<h4>${esc(name)}</h4><div class="b-counts">${n('Trophies', cups)}${n('Majors', K.mj)}${n('Top 10s', K.t10)}${n('Best World Rank', K.hi || '–')}</div><div class="b-counts">${n('Best 9', rec.pb9 == null ? '–' : toPar(rec.pb9))}${n('Best 18', rec.pb18 == null ? '–' : toPar(rec.pb18))}${n('Prize Money', `$${K.money >= 1e6 ? `${(K.money / 1e6).toFixed(1)}M` : Math.round(K.money).toLocaleString('en-US')}`)}${n('Greatness', legacy)}</div>${recs({ drive: r(rec.drive), carry: r(rec.carry), putt: r(rec.putt), approach: r(rec.approach) })}`;
}
function counted(c) {
  return `<div class="b-counts">${[['ace', 'Holes in One'], ['eagle', 'Eagles'], ['birdie', 'Birdies'], ['rounds', 'Rounds']].map(([k, n]) => `<div><b>${c[k] || 0}</b><span>${n}</span></div>`).join('')}</div>`;
}
const cupLine = (c) => `<div class="b-cup"><b>${esc(c.name)}</b><span>${c.played ? `${c.won ? `Won ${c.won} · ` : ''}Best ${nth(c.best)} · Played ${c.played}` : 'Not played yet'}</span></div>`;
function all(cups) {
  const best = (k) => {
    const r = data.rounds[k]?.[0];
    return `<td>${r ? `<b>${r.score}</b> <small>${toPar(r.score - r.par)}</small>` : '<small>–</small>'}</td>`;
  };
  return `<h4>Best Rounds</h4><table class="b-grid"><thead><tr><th></th>${Object.values(LONG).map((n) => `<th>${n}</th>`).join('')}</tr></thead><tbody>${Object.entries(WHERE)
    .filter(([p]) => been().includes(p) || p === 'coast')
    .map(([p, w]) => `<tr><th>${PLACE[p]}</th>${Object.values(w).map(best).join('')}</tr>`)
    .join('')}</tbody></table>${recs(data.rec)}${counted(data.count)}<h4>Tournaments</h4>${Object.values(cups).filter((c) => c.played).map(cupLine).join('') || '<p class="cup-past">None Played Yet</p>'}`;
}
function one(p, cups) {
  const mine = data.by?.[p] || { rec: {}, count: {} };
  const keys = [...Object.entries(WHERE[p]), ...(p === 'coast' ? [['demo', 'demo']] : [])].filter(([k, c]) => k !== 'demo' || data.rounds[c]?.length);
  const list = keys
    .map(([k, c]) => `<div class="b-course"><h3>${LONG[k] || 'Three Holes'}</h3><table>${(data.rounds[c] || []).map((r, i) => `<tr><td>${i + 1}</td><td><b>${r.score}</b> <small>${toPar(r.score - r.par)}</small></td><td>${nice(r.date)}</td></tr>`).join('') || '<tr><td class="none" colspan="3">Not played yet</td></tr>'}</table></div>`)
    .join('');
  return `<h4>Best Rounds</h4><div class="b-rounds">${list}</div>${recs(mine.rec, true)}${counted(mine.count)}${cups[p] ? `<h4>Tournament</h4>${cupLine(cups[p])}` : ''}`;
}
