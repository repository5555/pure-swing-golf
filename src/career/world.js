// The career: everybody in it, a season's weeks going by, who's ranked where and how they all get older. It knows nothing of the screen;
// the pages are in pages.js, and the playing of a round in main.js.
import { SKILLS } from '../skills.js';
import { somebody, TYPES } from './people.js';
import { TOURS, EVENTS, ALL, AWARDS, WEEKS, OLD_WEEKS, newWeek, MAJORS, eventAt, inWeek, purseOf, rankOf, seasonPts, moneyShare, ptsShare, sizeOf, standsAt } from './calendar.js';
import { FEATS, MILES, feat } from './feats.js';
import { note, begin, prizes } from './book.js';
import { addsUp } from './shop.js';
import { caddieOf, seasoned, TOGETHER } from '../caddies.js';
import { count, makeUp, oneHole, endRound, none } from './stats.js';
import { approach, tidy, pays, SPONSORS } from './sponsors.js';
import { told, STYLES } from '../simulate.js';
import { mulberry32, clamp } from '../util.js';
import { afterEvent, turnPage } from './stories.js';

export const IDS = [...SKILLS.map((s) => s.id), 'stamina'];
export const FIRST_YEAR = 2027;
export const AGE0 = 18;
const WEIGH = { power: 14, strike: 20, steady: 12, shape: 6, spin: 6, craft: 8, short: 11, putt: 14, read: 5, nerve: 4 };
// (what each place asks for, over and above)
const SEA = { shape: 5, craft: 5, nerve: 4, short: 3 };
const TIGHT = { steady: 8, strike: 4 };
const QUICK = { putt: 5, read: 7, short: 3 };
const LONG = { power: 9, spin: 4 };
const SUITS = {
  coast: { strike: 8, steady: 4 }, desert: LONG, links: SEA, skellan: SEA, prairie: { ...SEA, power: 3 }, cormorant: { strike: 5, nerve: 5, spin: 4 }, tern: { power: 5, craft: 5 }, conch: { strike: 6, craft: 5 },
  heron: { strike: 6, nerve: 8 }, thunder: { power: 7, nerve: 5 }, ever: { ...QUICK, power: 4 }, wex: { ...TIGHT, putt: 4 }, heath: { shape: 7, steady: 4, craft: 3 }, whistle: { strike: 5, short: 8 }, sands: { short: 6, spin: 5, read: 3 },
  alpine: LONG, cider: TIGHT, moss: { ...TIGHT, nerve: 3 }, gorge: { steady: 6, strike: 5, stamina: 4 }, kitsune: QUICK, olivar: { shape: 6, read: 5 }, loon: { strike: 7, nerve: 3 },
  pecan: TIGHT, raven: { strike: 6, nerve: 5 }, luna: { putt: 8, strike: 4 }, kloof: { power: 5, strike: 5 }, valcigale: QUICK, longcloud: { ...SEA, nerve: 7 }, limpkin: { strike: 7, steady: 5 }, bluecut: { strike: 6, spin: 5 }, millrace: { ...QUICK, strike: 5 },
  bellecygne: { ...QUICK, strike: 3 }, fogmantle: TIGHT, sombra: { shape: 5, strike: 5, read: 4 }, jade: { strike: 7, nerve: 6 }, corrie: { craft: 6, shape: 5 }, fetlock: { power: 7, putt: 4 }, quailvine: { read: 8, putt: 4 }, ironwharf: { nerve: 7, strike: 5 },
  tarn: { power: 6, strike: 5 },
};
/** The skills a place asks for most, for telling people. */
export const asksFor = (place) => Object.entries(SUITS[place] || {}).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => k);
const sumOf = (o) => Object.values(o).reduce((a, b) => a + b, 0);
/** How good somebody is, all told, 0–99. place: at a course of that sort. s: his skills, in the order of IDS. */
export function overall(s, place) {
  const extra = SUITS[place] || {};
  let t = 0;
  for (let i = 0; i < 10; i++) t += s[i] * ((WEIGH[IDS[i]] || 0) + (extra[IDS[i]] || 0));
  return t / (100 + (place ? sumOf(extra) : 0));
}
/** Strokes a round for each point better he is. */
const WORTH = 0.13;
/** The harder you've set the game, the better everybody else plays it: strokes over eighteen. */
const LEVEL = { beginner: 5, easy: 3.2, medium: 1.6, hard: 0.5, expert: -0.4, realism: 0.3 };

// ── Chance: one run of it for each career, kept with it ──
const roll = (C) => {
  C.rs = (C.rs + 0x6d2b79f5) | 0;
  let t = Math.imul(C.rs ^ (C.rs >>> 15), 1 | C.rs);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const bell = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.2832 * r());
const from = (r, a) => a[Math.floor(r() * a.length)];

const blankS = () => ({ st: 0, w: 0, mj: 0, t10: 0, cut: 0, money: 0, pts: 0, best: 0, rd: 0, sc: 0 });
const blankK = () => ({ ...blankS(), mw: 0, aw: 0, ch: 0, poy: 0, roy: 0, mip: 0, no1: 0, hi: 0, yrs: 0 });
const ageOf = (C, p) => C.year - p.b;
export { ageOf };
export const you = (C) => C.P[0];
export const byId = (C, id) => C.P.find((p) => p.id === id) || C.old.find((p) => p.id === id);

/** Somebody new to it all. ovr: how good he is now; pot: how good he might get. */
function newcomer(C, r, { age, t, ovr, pot }) {
  const type = from(r, [...Object.keys(TYPES), 'allround']);
  const tilt = TYPES[type].s;
  const base = IDS.map((id) => (tilt[id] || 0) * (0.7 + 0.6 * r()) + bell(r) * 4);
  const k = ovr - overall(base);
  const p = { id: C.next++, ...somebody(r, C.taken, age), b: C.year - age, type, s: base.map((v) => Math.round(clamp(v + k, 5, 99) * 10) / 10), pot, t, ex: 0, f: bell(r) * 0.4, ev: [], S: blankS(), K: blankK(), since: C.year };
  p.s[10] = Math.round(55 + bell(r) * 10 + (tilt.stamina || 0));
  C.P.push(p);
  return p;
}
const potential = (r) => clamp(69 + bell(r) * 9.5, 48, 97);

/** A year older: he learns while he's young, and it goes, first from his legs and his power, when he's not. */
function age(C, p, r) {
  const a = ageOf(C, p);
  const now = overall(p.s);
  const learn = p.id === 0 ? (a < 22 ? 2.2 : a < 25 ? 1.2 : a < 28 ? 0.5 : 0) : a < 36 ? Math.max(0, p.pot - now) * (a < 24 ? 0.3 : a < 30 ? 0.24 : 0.08) * (0.5 + r()) : 0;
  const lose = (from, k) => -Math.max(0, a - from) * k * (0.7 + 0.6 * r());
  const by = {
    power: lose(33, 0.36), strike: lose(36, 0.24), steady: lose(37, 0.2), shape: lose(40, 0.2), spin: lose(36, 0.2), craft: lose(42, 0.18),
    short: lose(41, 0.2), putt: lose(40, 0.22), read: a < 45 ? 0.35 : 0, nerve: a < 42 ? 0.45 : lose(42, 0.15), stamina: a < 27 ? 1.6 : lose(31, 0.22),
  };
  IDS.forEach((id, i) => (p.s[i] = Math.round(clamp(p.s[i] + by[id] + (id === 'stamina' ? 0 : learn * (0.6 + 0.8 * r())), 5, 99) * 10) / 10));
}

// ── A new career ──
/** opts: { name, home, look (what he wears), type, level, holes: 9 or 18, seed } */
export function newCareer({ name, home, type = 'allround', level = 'realism', holes = 9, seed = 1 + Math.floor(Math.random() * 2e9), wear = null, build = 'Athletic' }) {
  const C = {
    v: 1, seed, rs: seed | 0, year: FIRST_YEAR - 14, week: 1, next: 1, P: [], old: [], news: [], h2h: {}, ap: 4, apAll: 4, feats: {}, miles: {}, bank: 150, own: [], on: {}, energy: 100,
    cal: 2, inv: {}, hist: [], cups: [], prizes: [], bk: {}, evlo: {}, aw: [], T: null, level, holes, wear, build, mean: 74, rec: {}, champs: {}, log: [], months: 0,
  };
  C.taken = { names: new Set([name]), looks: new Set() };
  const r = () => roll(C);
  for (let i = 0; i < 150; i++) newcomer(C, r, { age: Math.round(clamp(29 + bell(r) * 5, 20, 46)), t: 'tour', ovr: clamp(73 + bell(r) * 5, 62, 93), pot: clamp(75 + bell(r) * 7, 60, 97) });
  for (let i = 0; i < TOURS.minor.size; i++) newcomer(C, r, { age: Math.round(clamp(26 + bell(r) * 4, 19, 42)), t: 'minor', ovr: clamp(64 + bell(r) * 4, 52, 78), pot: clamp(69 + bell(r) * 7, 55, 96) });
  fillAmateurs(C, r);
  // (the years before you turned up: so there are legends, and records to go after)
  for (let y = 0; y < 14; y++) {
    while (C.week <= WEEKS) passWeek(C, true);
    endSeason(C, true);
  }
  C.news = C.news.filter((n) => n.big).slice(0, 6);
  // (and you)
  const tilt = TYPES[type].s;
  const s = IDS.map((id) => (tilt[id] || 0) * 0.9);
  const k = 46 - overall(s);
  const me = { id: 0, n: name, h: home, look: null, b: C.year - AGE0, type, s: s.map((v) => Math.round(clamp(v + k, 8, 90))), pot: 99, t: 'am', ex: 0, f: 0, ev: [], S: blankS(), K: blankK(), since: C.year };
  me.s[10] = 48 + Math.round(tilt.stamina || 0);
  C.P.unshift(me);
  // somebody your age, and about as good as he's likely to be: you'll be seeing a lot of him
  const kid = newcomer(C, r, { age: AGE0, t: 'am', ovr: 50, pot: 91 });
  C.h2h[kid.id] = { w: 3, l: 4, heat: 9 };
  C.news.unshift({ y: C.year, w: 0, s: `${name} of ${home} enters the ${TOURS.am.name} at ${AGE0}.`, me: 1 }, { y: C.year, w: 0, s: `${kid.n}, also ${AGE0}, beat you in your last junior final. You’ll meet again.`, me: 1 });
  rank(C);
  turnPage(C, () => {});
  return C;
}
function fillAmateurs(C, r) {
  const n = C.P.filter((p) => p.t === 'am' && p.id).length;
  for (let i = n; i < TOURS.am.size - 1; i++) {
    const pot = potential(r);
    const a = 17 + Math.floor(r() * 5);
    newcomer(C, r, { age: a, t: 'am', pot, ovr: clamp(pot - 25 + (a - 17) * 1.8 + bell(r) * 3, 32, 62) });
  }
}

// ── Who's ranked where ──
const weekNo = (C) => (C.year - FIRST_YEAR) * WEEKS + C.week;
/** Everybody's place in the world: what they've won over the last two years, the older the less it counts, for each time they've played. */
export function rank(C) {
  const now = weekNo(C);
  for (const p of C.P) {
    p.ev = p.ev.filter((e) => now - e[0] < 84);
    let t = 0;
    for (const [w, pts] of p.ev) t += pts * clamp((84 - (now - w)) / 67, 0, 1);
    p.wr = t / Math.max(28, p.ev.length);
  }
  C.P.slice().sort((a, b) => b.wr - a.wr || a.id - b.id).forEach((p, i) => (p.w = p.wr > 0 ? i + 1 : 999));
}
export const tableOf = (C, t, by = 'pts') => C.P.filter((p) => p.t === t).sort((a, b) => b.S[by] - a.S[by] || b.K.money - a.K.money || a.id - b.id);
export const placeIn = (C, p, t = p.t) => tableOf(C, t).indexOf(p) + 1;
/** What he comes to, for the list of the greatest ever. */
export const legacy = (p) => Math.round(p.K.mj * 30 + p.K.w * 7 + p.K.ch * 15 + p.K.poy * 12 + p.K.t10 * 0.6 + p.K.no1 * 0.18 + p.K.mw * 1 + p.K.aw * 0.5);
export const greatest = (C) => [...C.P, ...C.old].filter((p) => legacy(p) > 0 || p.id === 0).sort((a, b) => legacy(b) - legacy(a) || b.K.money - a.K.money);
export const hot = (p) => (p.f < -1.05 ? 'hot' : p.f > 1.05 ? 'cold' : '');

// ── You ──
/** Your skills as they are for a shot with this club: what you've learned, what you're carrying, and how tired you are. base: without the gear. */
export function skillsOf(C, club, base = false) {
  const me = you(C);
  const add = base ? {} : addsUp(C, club);
  const tired = tiredness(C);
  const cad = base ? null : bagman(C);
  if (cad) (add.read = (add.read || 0) + (cad.read - 1) * 1.5), (add.nerve = (add.nerve || 0) + (cad.calm - 1) * 1.5);
  return Object.fromEntries(IDS.map((id, i) => [id, clamp((me.s[i] + (add[id] || 0)) * (id === 'nerve' || id === 'read' ? 1 : 1 - tired), 0, 100)]));
}
export const tiredness = (C) => clamp((45 - C.energy) / 45, 0, 1) * 0.16;
const meanGear = (C) => {
  // (a bag's worth of it, as it comes up over a round)
  const [d, w, i, p] = [{ id: 'DR', wood: 1 }, { wood: 1 }, {}, { putter: true }].map((c) => addsUp(C, c));
  return Object.fromEntries(IDS.map((id) => [id, id === 'putt' || id === 'read' ? p[id] || 0 : (d[id] || 0) * 0.33 + (w[id] || 0) * 0.12 + (i[id] || 0) * 0.55]));
};
/** { base, gear: how much your things add, all }. place: at a course of that sort. */
export function rating(C, place) {
  const s = you(C).s;
  const g = meanGear(C);
  const base = overall(s, place);
  const all = overall(s.map((v, i) => clamp(v + g[IDS[i]], 0, 99)), place);
  return { base, gear: all - base, all };
}
/** Whoever's on your bag, and as good as he's got with you. */
export const bagman = (C) => seasoned(caddieOf(C.cad), C.cadw?.[C.cad]);
/** '' if he'd carry for you, or what you've to do first. */
export function caddieShut(C, c) {
  const me = you(C);
  if (c.fee && me.t === 'am') return 'Works for professionals';
  if (c.needs?.wins && me.K.w < c.needs.wins) return `Win ${c.needs.wins} times on the Meridian Tour`;
  if (c.needs?.rep && prestige(me) < c.needs.rep) return `Needs ${c.needs.rep} prestige`;
  return c.fee > C.bank ? 'Not enough in the bank' : '';
}
/** What the next point of a skill costs. */
export const costOf = (v, age = 20) => Math.round((v < 50 ? 1 : v < 60 ? 2 : v < 70 ? 3 : v < 78 ? 4 : v < 85 ? 6 : v < 91 ? 9 : 14) * (1 + Math.max(0, age - 32) * 0.1));
export function learn(C, i) {
  const me = you(C);
  const c = costOf(me.s[i], ageOf(C, me));
  if (C.ap < c || me.s[i] >= 99) return false;
  C.ap -= c;
  me.s[i] = Math.min(99, me.s[i] + 1);
  return true;
}
function award(C, id, got, times = 1) {
  const f = feat(id);
  if (!f) return;
  if (f.once) {
    if (C.miles[id]) return;
    C.miles[id] = { y: C.year, w: C.week };
  }
  C.feats[id] = (C.feats[id] || 0) + times;
  C.ap += f.ap * times;
  C.apAll += f.ap * times;
  got.push({ id, name: f.name, ap: f.ap * times });
}

// ── Rivals: whoever you keep running into ──
export const rivals = (C) =>
  Object.entries(C.h2h)
    .map(([id, h]) => ({ ...h, p: C.P.find((p) => p.id === +id) }))
    .filter((h) => h.p && h.heat >= 5)
    .sort((a, b) => b.heat - a.heat)
    .slice(0, 4);

// ── Weeks ──
const isIn = (C, e) => (e.t === 'tour' && e.big === 'final' ? tableOf(C, 'tour').slice(0, 30) : null);
/** Prestige: what your name's worth, which money can't do anything about. It fades a little every year. */
export const prestige = (p) => Math.round(p.pg || 0);
export const STANDING = [[0, 'Unknown'], [10, 'Promising'], [40, 'Known'], [100, 'Respected'], [220, 'Celebrated'], [450, 'Revered'], [900, 'Immortal']];
export const standingOf = (v) => STANDING.filter(([n]) => v >= n).at(-1)[1];
/** The ways into one you can't just enter, and whether he has each: [[what it is, has he], …]. Any one of them will do. */
export function waysIn(C, p, e) {
  if (!['major', 'invite', 'best'].includes(e.keep)) return [];
  const won = (n) => p.lastWin && +p.lastWin.slice(0, 4) >= C.year - n && p.lastWin.includes(':tour');
  const past = (C.champs[e.id] || []).some((c) => c[1] === p.id);
  const mj = p.mjY != null && p.mjY >= C.year - 5;
  const top = (n) => p.w <= n;
  const out = {
    major: [['Top 60 in the world', top(60)], ['Won on the Meridian Tour this year or last', won(1)], ['Top 30 on last year’s points list', p.lp && p.lp <= 30], ['Won a major in the last five years', mj], ['Won this one before', past], ['Prestige of 120', prestige(p) >= 120]],
    best: [['Top 90 in the world', top(90)], ['Won on the Meridian Tour this year or last', won(1)], ['Top 60 on last year’s points list', p.lp && p.lp <= 60], ['Won this one before', past], ['Prestige of 80', prestige(p) >= 80]],
    invite: [['Prestige of 150', prestige(p) >= 150], ['Top 25 in the world', top(25)], ['Won a major in the last five years', mj], ['Won this one before', past]],
  }[e.keep];
  if (!p.id) out.push(['A letter with your name on it', invited(C, e)]);
  return out;
}
const letIn = (C, p, e) => waysIn(C, p, e).some((w) => w[1]);
/** Can you play in it? '' if so, or why not. */
export function barred(C, e) {
  const me = you(C);
  if (C.inv[`${C.year}:${e.id}`]) return '';
  if (e.big === 'final') return isIn(C, e).includes(me) ? '' : 'Top 30 on the points list only';
  if (e.keep) return letIn(C, me, e) ? '' : e.keep === 'invite' ? 'You haven’t been asked' : me.t === 'tour' ? 'You haven’t qualified' : 'Out of reach, for now';
  if (e.t === me.t) return '';
  return e.t === 'tour' ? 'Card or invitation needed' : e.t === 'minor' ? (me.t === 'am' ? 'Invitation needed' : 'You have a Meridian card') : 'Amateurs only';
}
export const invited = (C, e) => !!C.inv[`${C.year}:${e.id}`];
/** Everything you could play this week. */
export const thisWeek = (C) => ['tour', 'minor', 'am'].map((t) => inWeek(C.week, t)).filter(Boolean);
/** What playing in it takes out of you. */
export function toll(C, e) {
  const st = you(C).s[10];
  return Math.round(TOURS[e.t].rounds * (C.holes === 18 ? 7.5 : 6.5) * (1.3 - st / 150) * (1 + 0.35 * (e.temp || 0)));
}

/** Who turns up. */
function fieldFor(C, e, r, mine) {
  let list;
  if (e.big === 'final') list = tableOf(C, 'tour').slice(0, 30).filter((p) => p.id);
  else {
    // (the week before a major the best of them stay at home, whatever's on offer)
    // (and nobody with any choice plays forty weeks a year)
    const keen = (p) => (e.keep ? 0.99 : e.t !== 'tour' ? 0.74 : p.w <= 60 ? (e.big ? 0.8 : 0.48) : 0.8);
    list = C.P.filter((p) => p.id && p.t === e.t && r() < (e.kind === 'payday' && p.w <= 30 ? 0.35 : keen(p)));
    if (e.keep) {
      const asked = list.filter((p) => letIn(C, p, e));
      // (not enough with a way in: the next best make up the numbers)
      const least = e.keep === 'invite' ? 50 : 84;
      if (asked.length < least) asked.push(...list.filter((p) => !asked.includes(p)).sort((a, b) => a.w - b.w || overall(b.s) - overall(a.s)).slice(0, least - asked.length));
      list = asked;
    }
    if (e.t === 'tour') {
      // a few who've been asked along, and whoever's ranked high enough without a card
      const more = C.P.filter((p) => p.id && p.t !== 'tour' && ((e.keep && p.w < 999 && letIn(C, p, e)) || p.askd === `${C.year}:${e.id}`));
      list.push(...more);
    }
    const most = (e.field || TOURS[e.t].field) - (mine ? 1 : 0);
    if (list.length > most) {
      const key = new Map(list.map((p) => [p, (p.t === e.t ? 0 : -900) + Math.min(p.w, 400) * (0.5 + r())]));
      list = list.sort((a, b) => key.get(a) - key.get(b)).slice(0, most);
    }
  }
  return list;
}
/** Ten under's been done. Every shot past that is twice as hard to find. */
const low = (v) => (v < -9 ? -9 + (v + 9) * 0.5 : v);
/** What he'd shoot over eighteen on average, to par. */
function usual(C, p, e) {
  return (C.mean - overall(p.s, e.place)) * WORTH + (e.hard || 0) - (e.t === 'tour' ? 1.2 : 0.4) + p.f * 0.7;
}
/** The places, once it's over: [[player, total, place, tied], …] in order. Ties for first are played off. */
function settle(list, r) {
  list.sort((a, b) => a.out - b.out || a.total - b.total);
  const top = list.filter((q) => !q.out && q.total === list[0].total);
  let playoff = null;
  if (top.length > 1) {
    const w = top.map((q) => ({ q, v: r() + overall(q.p.s) * 0.012 + q.p.s[9] * 0.006 })).sort((a, b) => b.v - a.v)[0].q;
    playoff = top.map((q) => q.p.id);
    list.splice(list.indexOf(w), 1);
    list.unshift(w);
  }
  list.forEach((q, k) => {
    const up = list[k - 1];
    q.place = !k ? 1 : k < top.length ? 2 : !up.out && up.total === q.total && k > top.length ? up.place : k + 1;
  });
  list.forEach((q, k) => (q.tied = !q.out && k > 0 && (list[k - 1].place === q.place || list[k + 1]?.place === q.place)));
  return playoff;
}
/** Money, points and a line in everybody's record. */
function pay(C, e, list, holes = 18, r = () => roll(C)) {
  const purse = purseOf(e);
  const now = weekNo(C);
  for (const q of list) {
    const { p } = q;
    const same = list.filter((o) => !o.out && o.place === q.place).length;
    const share = (fn) => {
      let t = 0;
      for (let k = 0; k < same; k++) t += fn(q.place + k);
      return t / same;
    };
    const S = { st: 1, rd: q.rounds.length, sc: q.total, cut: q.out ? 0 : 1 };
    if (!q.out) {
      q.pts = Math.round(seasonPts(e) * share(ptsShare));
      q.money = p.t === 'am' ? 0 : Math.round((purse * share(moneyShare)) / 10) * 10;
      // (an amateur, or somebody asked along, earns no points on a list he isn't on)
      if (p.t === e.t) S.pts = q.pts;
      S.money = q.money;
      if (q.place <= 10) S.t10 = 1;
      if (q.place === 1 && e.t === 'tour') S.w = 1;
      if (q.place === 1 && e.big === 'major') S.mj = 1;
      q.pg = e.prs * share(ptsShare) * (q.place > 30 ? 0.3 : 1);
      p.pg = (p.pg || 0) + q.pg;
    }
    const x = q.x || makeUp(p.s, q.rounds, holes, r);
    for (const o of [p.S, p.K]) {
      count(o, x);
      for (const [k, v] of Object.entries(S)) o[k] = (o[k] || 0) + v;
      if (!q.out && e.t === p.t) o.best = o.best ? Math.min(o.best, q.place) : q.place;
    }
    if (q.place === 1 && !q.out) {
      if (e.t === 'minor') p.K.mw++;
      if (e.t === 'am') p.K.aw++;
      if (e.big === 'final') p.K.ch++;
      if (e.big === 'major') p.mjY = C.year;
      p.lastWin = `${C.year}:${e.id}`;
    }
    p.ev.push([now, q.out ? 0 : Math.round(rankOf(e) * share(ptsShare) * 10) / 10]);
  }
  afterEvent(C, e, list);
  const w = list[0].p;
  const fell = note(C, e, list, holes);
  for (const { p, rounds, out } of list.filter((q) => q.p.id === 0 && e.t === 'tour')) {
    // (and the best of your own, to go next to them)
    if (holes === 18) p.bl = Math.min(p.bl ?? 99, ...rounds);
    if (w === p && !out) p.bg = Math.max(p.bg || 0, (list[1]?.total ?? list[0].total) - list[0].total), p.mw = Math.max(p.mw || 0, p.ws || 0);
    p.mc = Math.max(p.mc || 0, p.cs || 0);
  }
  (C.champs[e.id] ||= []).unshift([C.year, w.id, w.n, list[0].total]);
  C.champs[e.id].splice(25);
  // (winning one up there gets you a card there, whoever you are)
  if (e.t === 'tour') w.ex = Math.max(w.ex, C.year + (e.big === 'major' ? 5 : 2));
  return fell;
}
/** A record's gone: it's news, if it's one people talk about. */
function record(C, e, fell) {
  for (const [k, p, v] of fell) if (['rnd', 'tot', 'youngmj', 'oldmj', 'run'].includes(k)) say(C, { rnd: `${p.n} shoots ${v < 0 ? `${-v} under` : v} at ${theName(e)}. Nobody’s ever gone lower up here.`, tot: `${p.n} finishes ${-v} under at ${theName(e)}, the lowest four rounds in the record book.`, youngmj: `${p.n} is the youngest major winner there’s ever been, at ${v}.`, oldmj: `${p.n}, ${v}, is the oldest major winner there’s ever been.`, run: `${p.n} has won ${v} in a row. Nobody’s done that before.` }[k], { who: p.id, big: true });
}
const theName = (e) => (/^The /.test(e.name) ? e.name : `the ${e.name}`);
/** One that you're not in. */
function playOut(C, e, r, quiet) {
  const list = fieldFor(C, e, r, false).map((p) => ({ p, rounds: [], total: 0, out: 0 }));
  const R = TOURS[e.t].rounds;
  for (let k = 0; k < R; k++) {
    for (const q of list) if (!q.out) q.total += q.rounds[q.rounds.push(Math.round(low(usual(C, q.p, e) + bell(r) * 2.95))) - 1];
    if (k === 1 && R === 4 && e.big !== 'final') cutAt(list, 65);
  }
  const off = settle(list, r);
  const fell = pay(C, e, list);
  if (!quiet) {
    report(C, e, list, off);
    record(C, e, fell);
  }
  return list;
}
function cutAt(list, n) {
  const live = list.filter((q) => !q.out).sort((a, b) => a.total - b.total);
  if (live.length <= n) return null;
  const line = live[n - 1].total;
  for (const q of live) if (q.total > line) q.out = 1;
  return line;
}
const par = (d) => (d === 0 ? 'even par' : `${Math.abs(d)} ${d < 0 ? 'under' : 'over'}`);
const ord = (n) => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th');
export { ord };
function say(C, s, more = {}) {
  C.news.unshift({ y: C.year, w: C.week, s, ...more });
  C.news.splice(70);
}
/** What the papers make of it. */
function report(C, e, list, off) {
  const w = list[0];
  const { p } = w;
  const n = e.t === 'tour' ? p.K.w : e.t === 'minor' ? p.K.mw : p.K.aw;
  const a = ageOf(C, p);
  const by = list[1] ? list[1].total - w.total : 0;
  const how = off ? 'in a playoff' : by >= 5 ? `by ${by}. Nobody got near him` : `at ${par(w.total)}`;
  const which = n === 1 ? ', his first' : e.t === 'tour' && n % 5 === 0 ? `, his ${ord(n)}` : '';
  const extra = e.big === 'major' ? (p.K.mj > 1 ? ` That’s ${p.K.mj} majors.` : ' His first major.') : a <= 21 && e.t === 'tour' ? ` He’s ${a}.` : a >= 44 && e.t === 'tour' ? ` At ${a}!` : '';
  say(C, `${p.n} wins ${/^The /.test(e.name) ? e.name : `the ${e.name}`}${which}, ${how}.${extra}`, { who: p.id, big: e.big === 'major', t: e.t });
}

/** The week goes by without you. */
export function passWeek(C, quiet = false, busy = null) {
  const r = () => roll(C);
  for (const t of ['tour', 'minor', 'am']) {
    const e = inWeek(C.week, t);
    if (e && e !== busy) playOut(C, e, r, quiet);
  }
  for (const p of C.P) {
    if (!p.id) continue;
    // (form comes and goes; now and then somebody catches fire)
    p.f = clamp(p.f * 0.86 + bell(r) * 0.36 + (r() < 0.01 ? (r() < 0.6 ? -1.6 : 1.6) : 0), -2.6, 2.6);
  }
  if (!quiet) {
    for (const p of C.P) {
      const h = hot(p);
      if (h && h !== p.was && p.t === 'tour' && p.w <= 50 && r() < 0.16) say(C, h === 'hot' ? `${p.n} can’t miss just now: he’s the man nobody wants to be paired with.` : `What’s happened to ${p.n}? ${from(r, ['He’s lost his swing.', 'The putts won’t drop.', 'He’s changed coaches again.'])}`, { who: p.id });
      p.was = h;
    }
    for (const [id, h] of Object.entries(C.h2h)) {
      h.heat *= 0.987;
      if (h.heat < 0.5) delete C.h2h[id];
    }
    if (!busy) {
      C.energy = Math.min(100, C.energy + 24 + you(C).s[10] * 0.12);
      you(C).f *= 0.85;
    }
    ask(C, r);
  }
  C.week++;
  if (!quiet) tidy(C);
  if (!quiet || C.week % 10 === 0) rank(C);
  const one = C.P.find((p) => p.w === 1);
  if (one) {
    one.K.no1++;
    if (!quiet && C.one !== one.id) {
      if (C.one != null) say(C, `${one.n} ${one.id ? 'is' : 'are'} the new number one in the world.`.replace(/^.*? are/, `${one.n} is`), { who: one.id, big: true });
      C.one = one.id;
    }
  }
  for (const p of C.P) if (p.w < 999) p.K.hi = p.K.hi ? Math.min(p.K.hi, p.w) : p.w;
  // (where you stood, every week of it: see timeline.js)
  if (!quiet && you(C).w < 999) (C.rk ||= []).push([C.year, C.week - 1, you(C).w]);
  if (!quiet) turnPage(C, (s, more) => say(C, s, more));
  if (!quiet) post(C);
}
/** The post: who's asked you, and who's sorry to say they haven't, a fortnight or so before. */
function post(C) {
  const me = you(C);
  C.mail ||= [];
  for (const e of EVENTS.tour) {
    const at = `${C.year}:${e.id}`;
    if (!['major', 'invite', 'best'].includes(e.keep) || e.w - C.week > 3 || e.w <= C.week || C.mail.some((m) => m.at === at)) continue;
    const yes = !barred(C, e);
    // (nobody writes to tell an amateur he's not in it)
    if (!yes && me.t !== 'tour') continue;
    C.mail.unshift({ at, ev: e.id, yes, y: C.year, w: C.week, fresh: 1 });
    if (yes) say(C, `You’re in the field for ${/^The /.test(e.name) ? e.name : `the ${e.name}`}, week ${e.w}.`, { me: 1, big: true });
  }
  C.mail.splice(12);
}
/** Invitations: somebody running one of the big ones has noticed you (or one of the others). */
function ask(C, r) {
  const me = you(C);
  const soon = (t, n) => EVENTS[t].filter((e) => e.w > C.week && !e.keep && !C.inv[`${C.year}:${e.id}`]).slice(0, n);
  for (const p of C.P) if (p.id && p.t === 'minor' && p.S.pts > 900 && r() < 0.05) p.askd = `${C.year}:${soon('tour', 3)[0]?.id}`;
  const last = C.log[0];
  if (!last || last.y !== C.year || last.w !== C.week || last.out) return;
  const list = [];
  const won = last.place === 1;
  // (the two that come with a promise: a major, next year)
  const bid = won && { am6: 'tour5', minor13: 'tour12' }[last.ev];
  if (bid) {
    C.inv[`${C.year + 1}:${bid}`] = 1;
    say(C, `Winning ${eventAt(last.ev).name} puts you in ${eventAt(bid).name} next year.`, { me: 1, big: true });
  }
  if (me.t === 'am') {
    if (last.big && won) list.push(...MAJORS.filter((e) => e.w > C.week).slice(0, 2), ...soon('minor', 2).slice(0, 1));
    else if (last.place === 1 || (last.place <= 3 && r() < 0.6)) list.push(from(r, soon('minor', 2)));
  } else if (me.t === 'minor') {
    if (last.place === 1 || (last.place <= 4 && r() < 0.45)) list.push(from(r, soon('tour', 3)));
  }
  for (const e of list) if (e) {
    C.inv[`${C.year}:${e.id}`] = 1;
    say(C, `You’ve been invited to ${/^The /.test(e.name) ? e.name : `the ${e.name}`} in week ${e.w}.`, { me: 1, big: true });
  }
}

// ── Your own tournaments ──
/** You're in: the field's drawn. (T is what main.js plays: see standings in field.js for the rest of what it asks of it.) */
export function enter(C, e) {
  const r = () => roll(C);
  const ids = fieldFor(C, e, r, true).map((p) => p.id);
  C.energy = clamp(C.energy - toll(C, e), 0, 100);
  // (his week's wages, if you can find them)
  const cad = caddieOf(C.cad);
  if (cad.fee > C.bank) {
    C.cad = 'kit';
    say(C, `You can’t pay ${cad.name} this week, so Kit Dunwell is back on your bag.`, { me: 1 });
  } else C.bank -= cad.fee;
  // (another week together)
  const weeks = ((C.cadw ||= {})[C.cad] = (C.cadw[C.cad] || 0) + 1);
  const step = TOGETHER.findIndex(([w]) => w && w === weeks);
  if (step > 0) say(C, `${weeks} weeks with ${caddieOf(C.cad).name} on the bag. He knows your game better now, and it shows.`, { me: 1 });
  C.T = { career: 1, five: 1, ev: e.id, name: e.name, event: sizeOf(e), place: e.place, tone: e.tone, stands: standsAt(e), ids, seed: 1 + Math.floor(r() * 2e9), round: 1, rounds: TOURS[e.t].rounds, rs: ids.map(() => []), out: ids.map(() => 0), mine: [], cards: [], scores: [], sim: [], partner: null, see: C.see || 'quick', course: '', level: C.level, got: [] };
  nextRound(C);
  return C.T;
}
// (the front nine, the back and all of it, as they're called in course.js)
const keysOf = (place) => (place === 'coast' ? ['coast', 'back', 'full'] : [place, `${place}Back`, `${place}Full`]);
function nextRound(C) {
  const { T } = C;
  // (nine holes: the front one day and the back the next)
  T.course = keysOf(T.place)[C.holes === 18 ? 2 : (T.round - 1) % 2];
  T.scores = [];
  T.hs = [];
  T.sim = [];
  T.field = T.who = null;
  // who you're out with: somebody level with you, as they'd send you off, and your rival if he's close enough
  const mine = sum(T.mine);
  const live = T.ids.map((id, k) => ({ id, k, total: sum(T.rs[k]) })).filter((q) => !T.out[q.k]);
  const riv = rivals(C).map((h) => h.p.id);
  const near = live.map((q) => ({ ...q, far: Math.abs(q.total - mine) * 10 - (riv.includes(q.id) ? 25 - riv.indexOf(q.id) * 4 : 0) + ((q.id * 31 + T.round * 17) % 10) })).sort((a, b) => a.far - b.far);
  T.partner = near[0]?.k ?? null;
}
const sum = (a) => a.reduce((x, y) => x + y, 0);
/** Everybody's card for the round, hole by hole: the same each time it's asked for. */
export function cardsFor(C, T, holes) {
  const e = eventAt(T.ev);
  const r = mulberry32(T.seed + T.round * 7907);
  for (let k = 0; k < 3; k++) r();
  const n = holes.length;
  const tough = holes.map(() => (r() - 0.5) * 0.3);
  const riv = rivals(C).map((h) => h.p.id);
  const mine = sum(T.mine);
  return T.ids.map((id, k) => {
    const p = byId(C, id);
    let day = usual(C, p, e) + LEVEL[C.level] + bell(r) * 1.4;
    // (a rival who's in it with you at the end finds something extra)
    if (riv.includes(id) && T.round === T.rounds && Math.abs(sum(T.rs[k]) - mine) <= 4) day -= 0.7;
    const card = holes.map((h, i) => {
      if (h.par === 3 && r() < 0.0006) return 1;
      const d = Math.round(day / 18 + tough[i] + bell(r) * 0.66);
      return h.par + Math.min(3, Math.max(h.par === 5 && r() < 0.16 ? -2 : -1, d));
    });
    return { card, ahead: r() * 7.6 - 3.6, base: sum(T.rs[k]), gone: !!T.out[k] };
  });
}
/** A hole of yours, played for you: { score, how }. */
export function simYours(C, T, holes, i, style) {
  const e = eventAt(T.ev);
  const S = STYLES[style] || STYLES.normal;
  const h = holes[i];
  const r = mulberry32((T.seed ^ ((T.round * 41 + i + 1) * 7919)) + style.length * 104729);
  for (let k = 0; k < 3; k++) r();
  const day = mulberry32(T.seed + 77 * T.round)() - 0.5;
  const mean = (C.mean - rating(C, e.place).all * (1 - tiredness(C))) * WORTH + (e.hard || 0) - (e.t === 'tour' ? 1.2 : 0.4) + LEVEL[C.level] + you(C).f * 0.7 + day * 4;
  const over = mean / 18 + S.mean * 0.5 + bell(r) * S.wild * 0.9;
  let d = Math.min(3, Math.max(h.par === 5 && r() < 0.16 + (style === 'attack' ? 0.12 : 0) ? -2 : -1, Math.round(over)));
  if (h.par === 3 && r() < 0.0008) d = -2;
  return { score: h.par + d, how: told(r, h.par, d) };
}

/** Your round's in. Gives { got: what you earned for it, cut: 'made' | 'missed' | '', over, res: how it all finished }. */
export function roundIn(C, holes) {
  const { T } = C;
  const e = eventAt(T.ev);
  const pars = holes.map((h) => h.par);
  const field = T.field || cardsFor(C, T, holes);
  field.forEach((f, k) => !T.out[k] && T.rs[k].push(sum(f.card) - sum(pars)));
  const mine = sum(T.scores) - sum(pars);
  const was = { mine: T.mine.slice(), best: Math.min(...T.rs.filter((_, k) => !T.out[k]).map((a) => sum(a.slice(0, -1)))) };
  T.mine.push(mine);
  T.cards.push({ s: T.scores.slice(), p: pars, sim: T.sim.length });
  // (greens, fairways and putts: as they were on the holes you played, and made up for the ones played for you)
  const made = mulberry32(T.seed + T.round * 131);
  T.x ||= none();
  T.scores.forEach((s, i) => oneHole(s, pars[i], T.hs?.[i], you(C).s, made).forEach((v, k) => k < T.x.length - 1 && (T.x[k] += v)));
  endRound(T.x, mine, holes.length);
  const got = [];
  const ctx = { card: T.scores, pars, d: mine, prev: was.mine.at(-1), nine: holes.length < 12, low: mine <= Math.min(...T.rs.filter((_, k) => !T.out[k]).map((a) => a.at(-1))) };
  for (const f of FEATS) if (f.round?.(ctx) && !(f.week && T.did?.includes(f.id))) {
    award(C, f.id, got);
    (T.did ||= []).push(f.id);
  }
  // (your best ever, against par, over this many holes)
  const pb = `pb${ctx.nine ? 9 : 18}`;
  if (C.rec[pb] != null && mine < C.rec[pb]) award(C, 'pb', got);
  C.rec[pb] = Math.min(C.rec[pb] ?? 99, mine);
  T.behind = T.round === T.rounds ? sum(was.mine) - was.best : 0;
  T.led = (T.led ?? true) && sum(T.mine) <= Math.min(...T.rs.filter((_, k) => !T.out[k]).map(sum));
  let cut = '';
  if (T.round === 2 && T.rounds === 4 && e.big !== 'final') {
    const list = T.ids.map((id, k) => ({ k, total: sum(T.rs[k]), out: 0 })).concat({ k: -1, total: sum(T.mine), out: 0 });
    T.line = cutAt(list, 65);
    for (const q of list) if (q.k >= 0) T.out[q.k] = q.out;
    cut = list.at(-1).k === -1 && list.find((q) => q.k === -1).out ? 'missed' : 'made';
    if (list.find((q) => q.k === -1).out) cut = 'missed';
    if (cut === 'made') award(C, 'cut', got);
  }
  const over = cut === 'missed' || T.round >= T.rounds;
  const out = { got, cut, over, mine, round: T.round, event: e };
  if (over) out.res = finish(C, e, cut === 'missed', got);
  else {
    T.round++;
    nextRound(C);
  }
  return out;
}
function finish(C, e, missed, got) {
  const { T } = C;
  const me = you(C);
  const r = () => roll(C);
  // (if you've gone home, the others play the weekend without you)
  if (missed) for (let k = T.round; k < T.rounds; k++) T.rs.forEach((a, i) => !T.out[i] && a.push(Math.round(low(usual(C, byId(C, T.ids[i]), e) + LEVEL[C.level] + bell(r) * 2.95))));
  const list = T.ids.map((id, k) => ({ p: byId(C, id), rounds: T.rs[k], total: sum(T.rs[k]), out: T.out[k] })).filter((q) => q.p);
  const mine = { p: me, rounds: T.mine, total: sum(T.mine), out: missed ? 1 : 0, x: T.x || none() };
  list.push(mine);
  const off = settle(list, r);
  const before = { ap: C.ap, t: me.t };
  const firstCard = me.t !== 'tour' && e.t === 'tour' && mine.place === 1;
  const fell = pay(C, e, list, C.holes);
  report(C, e, list, off);
  const won = !missed && mine.place === 1;
  // what you take home
  let cash = mine.money || 0;
  if (me.t === 'am' && !missed && mine.place <= 15) mine.credit = cash = Math.round((e.big ? 1000 : 700) * Math.max(0.12, ptsShare(mine.place)) / 10) * 10;
  const cut = you(C).t === 'am' ? 0 : Math.round(cash * caddieOf(C.cad).cut) / 100; // (your caddie's share)
  C.bank += Math.round(cash - cut);
  const spon = pays(C, won);
  C.bank += spon;
  // what you've learned
  const P = mine.place;
  if (!missed) {
    const best = won ? (e.big === 'major' ? 'winmj' : e.big === 'final' ? 'winfin' : `win${e.t}`) : P === 2 ? 'second' : P <= 5 ? 'top5' : P <= 10 ? 'top10' : P <= 25 ? 'top25' : '';
    if (best) award(C, best, got);
    if (me.K.best && P < (C.rec[`best${e.t}`] ?? 99) && !won) award(C, 'finish', got);
    C.rec[`best${e.t}`] = Math.min(C.rec[`best${e.t}`] ?? 99, P);
    if (!best && P <= list.length / 2) award(C, 'half', got);
    if (T.mine.every((v) => v < 0)) award(C, 'allred', got);
    if (won && T.led) award(C, 'wire', got);
    if (won && T.behind >= 4) award(C, 'charge', got);
    if (off?.includes(0) && won) award(C, 'playoff', got);
  }
  // them and you
  const riv = rivals(C);
  const clash = [];
  for (const q of list) {
    if (!q.p.id || q.out !== mine.out) continue;
    const gap = Math.abs(q.total - mine.total);
    const big = !missed && P <= 12 && q.place <= 12;
    if (gap > 4 && !C.h2h[q.p.id] && !(big && gap <= 6)) continue;
    const ahead = q.total < mine.total || (q.total === mine.total && q.place < P);
    const peer = Math.max(0, 1 - Math.abs(ageOf(C, q.p) - ageOf(C, me)) / 12);
    const h = C.h2h[q.p.id];
    const heat = (big ? 2.2 : 0.25) * (0.5 + peer) * (P <= 3 && q.place <= 3 ? 1.9 : 1);
    if (!h && heat < 1) continue;
    const H = (C.h2h[q.p.id] ||= { w: 0, l: 0, heat: 0 });
    if (ahead) H.l++;
    else H.w++;
    H.heat = Math.min(40, H.heat + heat);
    if (riv.find((x) => x.p === q.p)) clash.push({ p: q.p, place: q.place, out: q.out, ahead });
  }
  if (!missed && riv[0] && P <= 25 && clash.find((c) => c.p === riv[0].p && !c.ahead)) award(C, 'rival', got);
  // firsts and big round numbers
  for (const m of MILES) if (!C.miles[m.id] && m.when?.({ C, me, e, place: P, won, missed })) award(C, m.id, got);
  me.f = clamp(me.f * 0.6 + (missed ? 0.5 : P <= 5 ? -0.6 : P <= 15 ? -0.25 : 0.1), -1.6, 1.6);
  if (won) C.cups.push({ ev: e.id, y: C.year, d: mine.total, t: e.t });
  if (firstCard) {
    me.t = 'tour';
    say(C, `${me.n} wins on the ${TOURS.tour.name} and walks straight into a card.`, { me: 1, big: true });
  }
  const res = { spon, by: spon ? SPONSORS[C.spon.id].name : '', ev: e.id, name: e.name, t: e.t, y: C.year, w: C.week, place: P, tied: mine.tied, out: mine.out, total: mine.total, rounds: T.mine, money: mine.money || 0, credit: mine.credit || 0, pts: me.t === e.t ? mine.pts || 0 : 0, pg: Math.round((mine.pg || 0) * 10) / 10, big: !!e.big, off: !!off?.includes(0), won, field: list.length, top: list.slice(0, 5).map((q) => [q.p.id, q.p.n, q.total]), clash: clash.map((c) => [c.p.id, c.p.n, c.place, c.out, c.ahead]), ap: C.ap - before.ap, card: firstCard, recs: fell.filter(([, p]) => p === me).map(([k, , v]) => [k, v]) };
  record(C, e, fell);
  C.log.unshift(res);
  C.log.splice(60);
  C.T = null;
  // (play well and the phone rings)
  if (me.t !== 'am' && !missed && (won || (P <= 5 && r() < 0.45) || (!C.spon && r() < 0.2))) approach(C, r, me.t, fame(C), won ? 2 : 1);
  const w0 = C.week;
  passWeek(C, false, e);
  res.w = w0;
  return res;
}
/** How well you're known, 0–1. */
export const fame = (C) => clamp(legacy(you(C)) / 260 + clamp((120 - you(C).w) / 120, 0, 1) * 0.3 + (you(C).lastWin ? 0.05 : 0), 0, 1);
/** Pulling out part way: it counts as a start, and that's all. */
export function withdraw(C) {
  const e = eventAt(C.T.ev);
  const { T } = C;
  const r = () => roll(C);
  T.rs.forEach((a) => {
    while (a.length < T.rounds) a.push(Math.round(bell(r) * 2.95));
  });
  return finish(C, e, true, []);
}

// ── The end of a season ──
/** Cards won and lost, prizes, everybody a year older, some gone and some new. Gives what you'd want to be told. */
export function endSeason(C, quiet = false) {
  const r = () => roll(C);
  const me = C.P[0]?.id === 0 ? C.P[0] : null;
  rank(C);
  const out = { year: C.year, was: me?.t, notes: [] };
  const tour = tableOf(C, 'tour');
  const minor = tableOf(C, 'minor');
  const am = tableOf(C, 'am');
  const rate = (p) => p.S.w * 3 + p.S.mj * 5 + p.S.pts / 700 + p.S.money / 4e6;
  const aw = prizes(C, tour, rate);
  const { poy: best, roy: fresh, mip: rose } = aw.who;
  if (best) best.K.poy++;
  for (const p of C.P) p.wl = p.w < 999 ? p.w : 400;
  if (!quiet) for (const [k, p] of [['poy', best], ['roy', fresh], ['mip', rose]]) if (p) say(C, `${p.n} is the ${AWARDS.find((a) => a.id === k).name}.`, { who: p.id, big: k === 'poy' });
  Object.assign(out, { aw: { y: aw.y, poy: aw.poy, roy: aw.roy, mip: aw.mip }, best: best && [best.id, best.n], fresh: fresh && [fresh.id, fresh.n], first: tour[0] && [tour[0].id, tour[0].n] });
  if (me) {
    const list = { tour, minor, am }[me.t];
    out.place = list.indexOf(me) + 1;
    out.S = { ...me.S };
    C.hist.push({ y: C.year, a: ageOf(C, me), t: me.t, place: out.place, S: { ...me.S }, w: me.w, o: Math.round(rating(C).all) });
    const got = [];
    if (me.t === 'tour' && out.place <= 100) award(C, 'keep', got);
    if (best === me) award(C, 'poy', got);
    if (fresh === me) award(C, 'roy', got);
    if (rose === me) award(C, 'mip', got);
    if (me.S.rd >= 12 && me.S.sc / me.S.rd < 0) award(C, 'avg', got);
    if (me.S.st >= 8 && me.S.cut === me.S.st && me.t !== 'am') award(C, 'nomiss', got);
    out.got = got;
  }
  // cards
  const y = C.year;
  const keep = tour.filter((p, k) => k < 100 || p.ex > y);
  const up = minor.slice(0, 20);
  const room = TOURS.tour.size - keep.length - up.length;
  const rest = [...tour.filter((p) => !keep.includes(p)).slice(0, Math.max(0, Math.ceil(room * 0.6))), ...minor.slice(20, 20 + Math.max(0, Math.floor(room * 0.4)))];
  const on = new Set([...keep, ...up, ...(room > 0 ? rest : [])]);
  for (const p of tour) if (!on.has(p)) p.t = 'minor';
  for (const p of minor) if (on.has(p)) p.t = 'tour';
  const pro = am.filter((p, k) => p.id && (k < 9 || (ageOf(C, p) >= 21 && k < 30)));
  for (const p of pro) p.t = 'minor';
  if (me) {
    if (out.was === 'am' && (out.place <= 10 || C.log.some((l) => l.y === y && l.ev === 'am6' && l.won))) out.turn = true;
    out.now = me.t;
    if (out.was !== me.t) say(C, me.t === 'tour' ? `${me.n} earns a ${TOURS.tour.name} card.` : `${me.n} loses his card.`.replace('his ', 'the '), { me: 1, big: true });
  }
  // everybody a year on
  C.P.forEach((p) => (p.lp = 0));
  tour.forEach((p, i) => (p.lp = i + 1));
  for (const [t, list] of [['tour', tour], ['minor', minor], ['am', am]]) list.forEach((p, i) => p.S.st && (p.Y ||= []).push([C.year, t, p.S.st, p.S.w || (t === 'tour' ? 0 : EVENTS[t].filter((e) => C.champs[e.id]?.[0]?.[0] === C.year && C.champs[e.id][0][1] === p.id).length), p.S.t10, p.S.money, i + 1, p.S.x?.[1] ? Math.round(7200 + (1800 * p.S.x[2]) / p.S.x[1]) / 100 : 0]));
  for (const p of C.P) {
    if (p.t === 'tour' || p.t === 'minor') p.K.yrs++;
    p.S = blankS();
    p.pg = Math.round((p.pg || 0) * 8.6) / 10; // (people forget)
    p.g0 = legacy(p); // (so it can be said how far he's climbed this year)
  }
  C.year++;
  C.week = 1;
  const gone = [];
  const quit = (p) => {
    const a = ageOf(C, p);
    if (!p.id) return false;
    if (p.t === 'am') return a >= 24 || (a >= 21 && r() < 0.3);
    if (p.t === 'minor') return a > 42 ? r() < 0.6 : a > 31 ? r() < 0.2 + (a - 31) * 0.03 : a > 27 && overall(p.s) < 60 && r() < 0.35;
    return a >= 53 || (a >= 41 && r() < (a - 39) * 0.05 + (p.w > 100 ? 0.18 : 0));
  };
  for (const p of C.P) age(C, p, r);
  C.P = C.P.filter((p) => {
    if (!quit(p)) return true;
    p.gone = C.year - 1;
    gone.push(p);
    return false;
  });
  // (too many in the minors: the last of them go home)
  const min = C.P.filter((p) => p.t === 'minor' && p.id).sort((a, b) => overall(b.s) + Math.max(0, 28 - ageOf(C, b)) - overall(a.s) - Math.max(0, 28 - ageOf(C, a)));
  for (const p of min.slice(TOURS.minor.size)) {
    p.gone = C.year - 1;
    gone.push(p);
    C.P.splice(C.P.indexOf(p), 1);
  }
  for (let k = min.length; k < TOURS.minor.size; k++) {
    const pot = potential(r);
    newcomer(C, r, { age: 20 + Math.floor(r() * 5), t: 'minor', pot, ovr: clamp(pot - 8 + bell(r) * 3, 50, 74) });
  }
  for (const p of gone) {
    C.taken.looks.delete(p.look);
    if (legacy(p) >= 7) C.old.push({ ...p, ev: [], s: p.s.map(Math.round) });
  }
  C.old.sort((a, b) => legacy(b) - legacy(a));
  C.old.splice(150);
  const stars = gone.filter((p) => p.K.w >= 3 || p.K.mj).sort((a, b) => legacy(b) - legacy(a)).slice(0, 4);
  out.gone = stars.map((p) => [p.id, p.n, p.K.w, p.K.mj]);
  if (!quiet) for (const p of stars) say(C, `${p.n} retires at ${ageOf(C, p) - 1} with ${p.K.w} win${p.K.w === 1 ? '' : 's'}${p.K.mj ? ` and ${p.K.mj} major${p.K.mj === 1 ? '' : 's'}` : ''}.`, { who: p.id, big: true });
  fillAmateurs(C, r);
  // now and then, one who's going to be something else altogether
  if (r() < 0.16) {
    const p = newcomer(C, r, { age: 18 + Math.floor(r() * 2), t: r() < 0.5 ? 'am' : 'minor', ovr: 71, pot: 97 });
    p.wonder = 1;
    out.wonder = [p.id, p.n];
    if (!quiet) say(C, `Remember the name: ${p.n}, ${ageOf(C, p)}, from ${p.h}. They’re saying he could be the best there’s ever been.`, { who: p.id, big: true });
  }
  C.mean = C.P.filter((p) => p.t === 'tour').reduce((a, p) => a + overall(p.s), 0) / Math.max(1, C.P.filter((p) => p.t === 'tour').length);
  C.taken.names = new Set([...C.P, ...C.old].map((p) => p.n));
  C.inv = Object.fromEntries(Object.entries(C.inv).filter(([k]) => +k.slice(0, 4) >= C.year));
  C.energy = 100;
  if (me && !quiet) {
    out.age = ageOf(C, me);
    if (me.t === 'minor') {
      // (a card or not, somebody always asks you to one of the big ones)
      const e = from(r, EVENTS.tour.filter((q) => !q.keep));
      if (out.was === 'tour' || out.place <= 50) C.inv[`${C.year}:${e.id}`] = 1;
    }
  }
  rank(C);
  if (me && !quiet) {
    out.ended = tidy(C);
    if (me.t !== 'am') approach(C, r, me.t, fame(C), C.spon ? 1 : 2);
  }
  return out;
}
export function turnPro(C) {
  const me = you(C);
  me.t = 'minor';
  award(C, 'pro', []);
  approach(C, () => roll(C), 'minor', fame(C), 2);
  say(C, `${me.n} turns professional and joins the ${TOURS.minor.name}.`, { me: 1, big: true });
}
/** Somebody typed it wrong: a new name or hometown, everywhere the old one was written down. */
export function rename(C, name, home) {
  const me = you(C);
  const was = me.n;
  if (name !== was) {
    for (const n of C.news) n.s = n.s.split(was).join(name);
    for (const list of Object.values(C.champs)) for (const c of list) if (c[1] === 0) c[2] = name;
    C.taken.names?.add?.(name);
  }
  if (home !== me.h) for (const n of C.news) if (n.me) n.s = n.s.split(`of ${me.h} `).join(`of ${home} `);
  me.n = name;
  me.h = home;
}
export function retire(C) {
  const me = you(C);
  me.gone = C.year;
  C.done = true;
  say(C, `${me.n} calls it a career at ${ageOf(C, me)}.`, { me: 1, big: true });
}

// ── Kept in this browser ──
const KEY = 'pureSwing.career';
const IDLE = ['field', 'who', 'draw', 'out2'];
export const pack = (C) => JSON.stringify(C, (k, v) => (IDLE.includes(k) ? undefined : v instanceof Set ? undefined : typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 100) / 100 : v));
export function unpack(s) {
  const C = JSON.parse(s);
  if (C?.v !== 1) return null;
  C.taken = { names: new Set([...C.P, ...C.old].map((p) => p.n)), looks: new Set(C.P.map((p) => p.look)) };
  if (C.cal !== 2) longer(C);
  // (from before there was prestige, or a list of who's won what major)
  for (const p of C.P) {
    p.pg ??= Math.round(legacy(p) * 0.9);
    p.mjY ??= Math.max(0, ...MAJORS.flatMap((e) => (C.champs[e.id] || []).filter((c) => c[1] === p.id).map((c) => c[0]))) || undefined;
  }
  // (from before there was a record book)
  if (!C.bk) begin(C);
  if (!C.prizes) {
    const good = (h) => h.S.w * 3 + h.S.mj * 5 + h.S.pts / 700 + h.S.money / 4e6;
    C.prizes = C.hist.filter((h) => h.t === 'tour').sort((a, b) => good(b) - good(a)).slice(0, you(C)?.K.poy || 0).map((h) => ({ k: 'poy', y: h.y }));
  }
  return C;
}
/** A career from when there were thirty weeks in a season: everything that's dated moves to where its week is now. */
function longer(C) {
  const abs = (n) => {
    const y = Math.floor((n - 1) / OLD_WEEKS);
    return y * WEEKS + newWeek(n - y * OLD_WEEKS);
  };
  for (const p of C.P) {
    p.ev = p.ev.map(([n, v]) => [abs(n), v]);
    p.K.no1 = Math.round((p.K.no1 * WEEKS) / OLD_WEEKS);
  }
  for (const p of C.old) p.K.no1 = Math.round((p.K.no1 * WEEKS) / OLD_WEEKS);
  for (const r of C.rk || []) r[1] = newWeek(r[1]);
  for (const l of [C.log, C.news, C.mail || [], Object.values(C.miles)]) for (const q of l) if (q?.w) q.w = newWeek(q.w);
  for (const S of C.sagas || []) {
    S.at = abs(S.at);
    S.wk = newWeek(S.wk);
    for (const q of S.log || []) q[1] = newWeek(q[1]);
  }
  for (const k in C.told || {}) C.told[k] = abs(C.told[k]);
  for (const o of C.offers || []) o.till = Math.floor(o.till / 100) * 100 + newWeek(Math.min(31, o.till % 100));
  // (half way through one? then it's that one's week)
  C.week = C.T ? eventAt(C.T.ev).w : newWeek(C.week);
  C.cal = 2;
}
export function loadCareer() {
  try {
    return unpack(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}
export function saveCareer(C) {
  try {
    if (C) localStorage.setItem(KEY, pack(C));
    else localStorage.removeItem(KEY);
    return true;
  } catch {
    return false;
  }
}
export { ALL };
