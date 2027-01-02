// The record book: the best anybody's ever done on the Meridian Tour, and who did it. Some of it's written down as it happens (C.bk);
// the rest is worked out from what everybody's done, so a career begun before there was a book has one too.
import { EVENTS, MAJORS, eventAt } from './calendar.js';

const all = (C) => [...C.P, ...C.old];
const big = (e) => e.big === 'major';
/** What's written down as it happens: [name, is less better?]. */
const KEPT = { rnd: 1, tot: 1, gap: 0, young: 1, old: 0, youngmj: 1, oldmj: 0, run: 0, cuts: 0 };

function put(C, k, v, p, y, ev) {
  const was = C.bk[k];
  if (was && (KEPT[k] ? v >= was[0] : v <= was[0])) return false;
  C.bk[k] = [v, p.id, p.n, y, ev];
  // (a run that goes on is the same record, not a new one every week)
  return !!was && !(was[1] === p.id && (k === 'run' || k === 'cuts'));
}
/** A tournament's over: anything for the book? list: everybody, in order. Gives the records that fell: [which, player, how much]. */
export function note(C, e, list, holes) {
  if (e.t !== 'tour') return [];
  C.bk ||= {};
  const fell = [];
  const say = (k, v, p) => put(C, k, v, p, C.year, e.id) && fell.push([k, p, v]);
  for (const q of list) {
    const { p } = q;
    p.cs = q.out ? 0 : (p.cs || 0) + 1;
    p.ws = q.place === 1 && !q.out ? (p.ws || 0) + 1 : 0;
    say('cuts', p.cs, p);
    if (holes === 18) say('rnd', Math.min(...q.rounds), p);
  }
  const w = list[0];
  const age = C.year - w.p.b;
  if (w.p.ws > 1) say('run', w.p.ws, w.p);
  say('young', age, w.p);
  say('old', age, w.p);
  if (big(e)) say('youngmj', age, w.p), say('oldmj', age, w.p);
  if (list[1] && !list[1].out) say('gap', list[1].total - w.total, w.p);
  if (holes === 18 && w.rounds.length === 4) {
    say('tot', w.total, w.p);
    const was = (C.evlo ||= {})[e.id];
    if (!was || w.total < was[0]) C.evlo[e.id] = [w.total, w.p.id, w.p.n, C.year];
  }
  return fell;
}
/** A book for a career that began without one, from the winners it remembers. */
export function begin(C) {
  C.bk = {};
  C.evlo = {};
  for (const e of EVENTS.tour) for (const [y, id, n, total] of (C.champs[e.id] || []).slice().reverse()) {
    const p = all(C).find((q) => q.id === id);
    if (p) for (const k of big(e) ? ['young', 'old', 'youngmj', 'oldmj'] : ['young', 'old']) put(C, k, y - p.b, p, y, e.id);
    if (id || C.holes === 18) {
      put(C, 'tot', total, { id, n }, y, e.id);
      if (!C.evlo[e.id] || total < C.evlo[e.id][0]) C.evlo[e.id] = [total, id, n, y];
    }
  }
}
const NAMES = { rnd: 'Lowest Round', tot: 'Lowest Four Rounds', gap: 'Biggest Winning Margin', young: 'Youngest Winner', old: 'Oldest Winner', youngmj: 'Youngest Major Winner', oldmj: 'Oldest Major Winner', run: 'Most Wins in a Row', cuts: 'Most Cuts Made in a Row' };
export const nameOf = (k) => NAMES[k];

/** The whole of it: [[heading, [{ name, as, v, p: {id, n}, when, you }…]]…]. as: how the figure's written ('par', 'money', 'n', 'avg'). */
export function book(C) {
  const P = all(C);
  const me = P.find((p) => p.id === 0);
  const kept = (k, as, mine) => {
    const b = C.bk?.[k];
    return b && { name: NAMES[k], as, v: b[0], p: { id: b[1], n: b[2] }, when: [b[3], b[4] && eventAt(b[4])?.name].filter(Boolean).join(', '), you: mine };
  };
  const most = (name, as, of) => {
    const t = P.filter((p) => of(p) > 0).sort((a, b) => of(b) - of(a) || a.id - b.id);
    const p = t[0];
    return p && { name, as, v: of(p), p, when: p.gone ? `Retired ${p.gone}` : p.id ? 'Still playing' : '', you: me && (of(me) || null), ties: t.filter((q) => of(q) === of(p)).length - 1 };
  };
  // (every season anybody's had up there, this one too)
  const years = P.flatMap((p) => [...(p.Y || []).filter((y) => y[1] === 'tour').map((y) => [p, y]), ...(p.t === 'tour' && !p.gone && p.S?.st ? [[p, [C.year, 'tour', p.S.st, p.S.w, p.S.t10, p.S.money, 0, 0]]] : [])]);
  const year = (name, as, i, low = false) => {
    const ok = years.filter(([, y]) => y[i] && (!low || y[2] >= 12));
    const best = (L) => L.sort((a, b) => (low ? a[1][i] - b[1][i] : b[1][i] - a[1][i]) || a[1][0] - b[1][0])[0];
    const b = best(ok.slice());
    return b && { name, as, v: b[1][i], p: b[0], when: `${b[1][0]}`, you: best(ok.filter(([p]) => p.id === 0))?.[1][i] ?? null };
  };
  const mine = (f) => (me ? f(me) : null);
  const wins = EVENTS.tour.flatMap((e) => (C.champs[e.id] || []).filter((c) => c[1] === 0).map((c) => [c[0] - (me?.b || 0), e]));
  const edge = (L, f) => (L.length ? f(...L.map((q) => q[0])) : null);
  return [
    ['In a Career', [most('Most Wins', 'n', (p) => p.K.w), most('Most Majors', 'n', (p) => p.K.mj), most('Most Weeks at Number One', 'n', (p) => p.K.no1), most('Player of the Year Awards', 'n', (p) => p.K.poy), most('Most Top 10s', 'n', (p) => p.K.t10), most('Most Meridian Championships', 'n', (p) => p.K.ch), most('Most Prize Money', 'money', (p) => p.K.money)]],
    ['In One Season', [year('Most Wins', 'n', 3), year('Most Top 10s', 'n', 4), year('Lowest Scoring Average', 'avg', 7, true), year('Most Prize Money', 'money', 5)]],
    ['In One Tournament', [kept('rnd', 'par', C.holes === 18 ? mine((p) => p.bl ?? null) : null), kept('tot', 'par', C.holes === 18 ? edge(C.cups.filter((c) => c.t === 'tour').map((c) => [c.d]), Math.min) : null), kept('gap', 'shots', mine((p) => p.bg || null))]],
    ['Young, Old and on a Roll', [kept('young', 'age', edge(wins, Math.min)), kept('old', 'age', edge(wins, Math.max)), kept('youngmj', 'age', edge(wins.filter((w) => big(w[1])), Math.min)), kept('oldmj', 'age', edge(wins.filter((w) => big(w[1])), Math.max)), kept('run', 'n', mine((p) => p.mw || null)), kept('cuts', 'n', mine((p) => p.mc || null))]],
  ].map(([h, L]) => [h, L.filter(Boolean)]).filter(([, L]) => L.length);
}
/** Who's won it most, and how low it's been won. */
export function ofEvent(C, id) {
  const n = {};
  for (const [, who, name] of C.champs[id] || []) (n[who] ||= [0, who, name])[0]++;
  return { most: Object.values(n).sort((a, b) => b[0] - a[0])[0] || null, low: C.evlo?.[id] || null };
}

// ── The year's awards ──
/** Who gets them, when a season's done (and before anything's been wiped). tour: the tour's list, in order. rate: how good a year he's had. */
export function prizes(C, tour, rate) {
  const first = (p) => !p.lp && !(p.Y || []).some((y) => y[1] === 'tour') && ((p.Y || []).length >= p.K.yrs || !p.K.yrs);
  const poy = tour.slice().sort((a, b) => rate(b) - rate(a))[0];
  const roy = tour.filter((p) => p.S.st >= 8 && first(p)).sort((a, b) => rate(b) - rate(a))[0] || tour.filter((p) => p.K.yrs === 0).sort((a, b) => b.S.pts - a.S.pts)[0];
  // (from where he stood in the world a year ago to where he stands now: from 200th to 50th is as far as from 40th to 10th)
  const from = (p) => Math.min(300, p.wl || (p.lp ? p.lp * 1.3 : 0));
  const up = (p) => Math.log((from(p) + 12) / (p.w + 12)) + p.S.w * 0.08 + p.S.mj * 0.1;
  const mip = tour.filter((p) => p !== poy && p !== roy && p.S.st >= 10 && p.w <= 90 && from(p) > p.w).sort((a, b) => up(b) - up(a))[0];
  if (roy) roy.K.roy = (roy.K.roy || 0) + 1;
  if (mip) mip.K.mip = (mip.K.mip || 0) + 1;
  const row = { y: C.year, poy: poy && [poy.id, poy.n, poy.S.w, poy.S.mj], roy: roy && [roy.id, roy.n, roy.S.w, tour.indexOf(roy) + 1], mip: mip && [mip.id, mip.n, Math.round(from(mip)), mip.w] };
  (C.aw ||= []).unshift(row);
  C.aw.splice(60);
  for (const k of ['poy', 'roy', 'mip']) if (row[k]?.[0] === 0) (C.prizes ||= []).push({ k, y: C.year });
  return { ...row, who: { poy, roy, mip } };
}
export { MAJORS };
