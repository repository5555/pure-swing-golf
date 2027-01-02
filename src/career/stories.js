// What everybody's talking about. It looks through the whole game for a good story (two men after the same thing, a young one coming
// for an old one, somebody chasing the best there's ever been) and follows it from week to week, whether you're in it or not.
import { ageOf, legacy, greatest, hot, rivals, you, byId, tableOf, overall, IDS, ord } from './world.js';
import { MAJORS, EVENTS, WEEKS, TOURS, eventAt, inWeek } from './calendar.js';
import { SKILLS } from '../skills.js';
import { mulberry32 } from '../util.js';

const last = (p) => p.n.split(' ').pop();
const the = (n) => (/^The /.test(n) ? n : `the ${n}`);
const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const num = (n) => NUM[n] || String(n);
const s = (n, w) => `${num(n)} ${w}${n === 1 ? '' : 's'}`;
const Cap = (t) => t[0].toUpperCase() + t.slice(1);
const now = (C) => C.year * WEEKS + C.week;
/** The same all week, and something else the next. */
const pick = (C, list, salt = 0) => list[Math.floor(mulberry32((C.seed ^ (now(C) * 2654435761)) + salt * 7919)() * list.length)];

/** Majors and wins since a year. */
const majorsSince = (C, p, y) => MAJORS.reduce((t, e) => t + (C.champs[e.id] || []).filter((c) => c[1] === p.id && c[0] >= y).length, 0);
const winsSince = (C, p, y) => (C.year >= y ? p.S.w : 0) + (p.Y || []).filter((q) => q[0] >= y && q[1] === 'tour').reduce((t, q) => t + q[3], 0);
/** Which of the four he's still to win. */
const missing = (C, p) => MAJORS.filter((e) => !(p.mjs || []).includes(e.id));
/** What he does best, next to everybody else out there. */
export function bestAt(C, p) {
  const all = C.P.filter((q) => q.t === p.t);
  const k = IDS.slice(0, 10).map((id, i) => [id, p.s[i] - all.reduce((t, q) => t + q.s[i], 0) / all.length, all.filter((q) => q.s[i] > p.s[i]).length + 1]).sort((a, b) => b[1] - a[1])[0];
  return { name: SKILLS.find((q) => q.id === k[0]).name.toLowerCase(), rank: k[2] };
}

// ── The climb to greatness ──
/** From how much, what they'd call him, and its colour. */
export const TIERS = [[0, 'Unproven', '#7e8b84'], [12, 'Winner', '#6fb7c9'], [50, 'Star', '#67c587'], [120, 'Great', '#f2c43d'], [240, 'Legend', '#f08c3a'], [420, 'Immortal', '#ff5f6d']];
export const tierOf = (v) => TIERS.findLast((t) => v >= t[0]);
/** The next one up the list of the greatest ever, and how far off he is. */
export function chasing(C, p) {
  const L = greatest(C);
  const i = L.indexOf(p);
  return i > 0 ? { p: L[i - 1], gap: legacy(L[i - 1]) - legacy(p) + 1, at: i + 1 } : null;
}
/** What'd do it: a gap in greatness, in trophies. */
const inCups = (gap) => (gap <= 7 ? 'One more win would do it.' : gap <= 30 ? 'One more major would do it.' : gap <= 60 ? 'Two more majors would do it.' : 'It’ll take a few good years yet.');

// ── Number one, and why ──
export function whyOne(C) {
  const list = C.P.filter((p) => p.w < 999).sort((a, b) => a.w - b.w);
  const [p, q] = list;
  if (!p) return null;
  const wins = winsSince(C, p, C.year - 1);
  const mj = majorsSince(C, p, C.year - 1);
  const t10 = p.S.t10 + (p.Y || []).filter((y) => y[0] === C.year - 1).reduce((t, y) => t + y[4], 0);
  const b = bestAt(C, p);
  const lead = q ? p.wr / q.wr - 1 : 1;
  const me = p.id === 0;
  const [He, his, has] = me ? ['You', 'your', 'have'] : ['He', 'his', 'has'];
  const why = [];
  if (wins) why.push([`${Cap(s(wins, 'win'))} since the start of last year`, mj ? `${mj === 1 ? 'One of them' : `${Cap(num(mj))} of them`} a major.` : 'No major among them, and people will mention it.']);
  else why.push(['Always there', 'No wins since the start of last year, but never far away. The rankings like that.']);
  if (t10) why.push([`${Cap(s(t10, 'top ten'))} in that time`, `Out of ${p.S.st + (p.Y || []).filter((y) => y[0] === C.year - 1).reduce((t, y) => t + y[2], 0)} starts.`]);
  why.push([b.rank === 1 ? `The best ${b.name} on tour` : `${Cap(ord(b.rank))} on tour for ${b.name}`, `It’s what ${me ? 'your' : 'his'} game’s built on.`]);
  why.push(q ? [lead > 0.3 ? 'A long way clear' : lead > 0.1 ? 'Clear, for now' : 'Only just', `${q.id ? q.n : 'You'} ${q.id ? 'is' : 'are'} second, ${lead > 0.3 ? 'and it’d take a big year to change that' : lead > 0.1 ? 'a big win or two behind' : 'and one good week could change it'}.`] : ['Nobody else', '']);
  return { p, why, weeks: p.K.no1, line: `${He} ${has} spent ${s(p.K.no1, 'week')} there over ${his} career.` };
}

// ── The long stories ──
// Each: who it could be about (with how good a story it'd make), what it's called, how it's told, and when it's over.
const TALES = {
  upstart: {
    find: (C) => {
      const old = C.P.filter((p) => p.id && p.t === 'tour' && p.w <= 12 && ageOf(C, p) >= 31 && legacy(p) >= 40);
      const kids = C.P.filter((p) => p.id && p.t === 'tour' && p.w <= 45 && ageOf(C, p) <= 25);
      return old.flatMap((a) => kids.map((b) => ({ a: a.id, b: b.id, v: 30 + Math.min(40, legacy(a) / 7) + (12 - a.w) + (45 - b.w) * 0.5 + (b.wonder ? 18 : 0) + b.S.w * 8 + (ageOf(C, a) - ageOf(C, b)) * 0.6 }))).sort((x, y) => y.v - x.v)[0];
    },
    title: (C, a) => (ageOf(C, a) >= 37 ? 'The Old Lion and the Kid' : 'The Champion and the Kid'),
    tell: (C, a, b) => `${a.n} has ${s(a.K.w, 'win')}${a.K.mj ? `, ${s(a.K.mj, 'major')}` : ''} and ${ageOf(C, a)} years on the clock. ${b.n} is ${ageOf(C, b)}, ranked ${ord(b.w)} in the world, and isn’t waiting his turn.`,
    over: (C, a, b) => (b.w + 6 < a.w && b.w <= 10 ? `The torch has been passed: ${b.n} has gone by ${a.n}, and it doesn’t look like he’s giving it back.` : b.w > 75 ? `${b.n} has dropped away. ${a.n} has seen off another one.` : ''),
  },
  top: {
    find: (C) => {
      const [a, b] = C.P.filter((p) => p.w <= 2).sort((x, y) => x.w - y.w);
      return a?.id && b?.id && b.wr / a.wr > 0.84 ? { a: a.id, b: b.id, v: 42 + 60 * (b.wr / a.wr - 0.84) * 3 + Math.min(18, (legacy(a) + legacy(b)) / 22) } : null;
    },
    title: () => 'The Fight for Number One',
    tell: (C, a, b) => { const [x, y] = a.w <= b.w ? [a, b] : [b, a]; return `${x.n} has it. ${y.n} wants it, and he’s ${y.w === 2 ? 'the next man in line' : `down to ${ord(y.w)} and has to start again`}. ${x.K.no1 < 10 ? 'He’s barely had time to get comfortable.' : `${Cap(s(x.K.no1, 'week'))} at the top so far.`}`; },
    over: (C, a, b) => { const [x, y] = a.w <= b.w ? [a, b] : [b, a]; const top = C.P.find((p) => p.w === 1); return x.w > 2 && top ? `While ${last(x)} and ${last(y)} were busy with each other, ${top.id ? `${top.n} has` : 'you’ve'} gone by the pair of them.` : y.w > 7 ? `That’s that: ${x.n} is well clear, and ${y.n} is ${ord(y.w)} and falling.` : ''; },
  },
  goat: {
    find: (C) => greatest(C).slice(0, 9).map((p, i) => [p, i]).filter(([p, i]) => i && p.id && !p.gone && p.w <= 40).map(([p]) => { const c = chasing(C, p); return { a: p.id, b: c.p.id, v: 74 - c.at * 4 - c.gap * 0.28 }; }).sort((x, y) => y.v - x.v)[0],
    title: (C, a, b) => (greatest(C)[0] === b ? 'Chasing the Greatest Ever' : 'Chasing History'),
    tell: (C, a, b) => { const g = legacy(b) - legacy(a) + 1; return `${b.n} ${b.gone ? `retired in ${b.gone} with` : 'has'} ${s(b.K.mj, 'major')} and ${s(b.K.w, 'win')}. ${a.n} is ${ageOf(C, a)}, and ${g} short of him on the greatness list. ${inCups(g)}`; },
    over: (C, a, b) => (legacy(a) > legacy(b) ? `${a.n} has passed ${b.n}. He’s now ${ord(greatest(C).indexOf(a) + 1)} on the list of the greatest ever.` : a.w > 90 ? `The chase looks over: ${a.n} is ${ageOf(C, a)}, ranked ${ord(a.w)}, and ${legacy(b) - legacy(a) + 1} short of ${b.n}.` : ''),
  },
  nearly: {
    find: (C) => C.P.filter((p) => p.id && p.t === 'tour' && p.w <= 20 && !p.K.mj && p.K.w >= 5).map((p) => ({ a: p.id, v: 26 + p.K.w * 2.2 + (20 - p.w) + Math.max(0, ageOf(C, p) - 30) * 1.5 })).sort((x, y) => y.v - x.v)[0],
    title: () => 'The Best Never to Win a Major',
    tell: (C, a) => { const e = MAJORS.find((q) => q.w >= C.week); return `${a.n} has won ${s(a.K.w, 'time')} on the Meridian Tour. He’s ${ord(a.w)} in the world. He has never won a major, and at ${ageOf(C, a)} he’s asked about it every week. ${e ? `The next chance is ${the(e.name)}, week ${e.w}.` : 'He’ll have to wait for next year now.'}`; },
    over: (C, a) => (a.K.mj ? `At last. ${a.n} has his major, and nobody can ask him that question again.` : a.w > 60 ? `${a.n} is down to ${ord(a.w)} in the world. That major may never come.` : ''),
  },
  ride: {
    find: (C) => C.P.filter((p) => p.id && p.t === 'tour' && ageOf(C, p) >= 41 && p.w <= 60 && legacy(p) >= 60).map((p) => ({ a: p.id, v: 24 + Math.min(34, legacy(p) / 9) + (60 - p.w) * 0.35 })).sort((x, y) => y.v - x.v)[0],
    title: () => 'One Last Ride',
    tell: (C, a) => `${a.n} is ${ageOf(C, a)}. ${Cap(s(a.K.w, 'win'))}${a.K.mj ? `, ${s(a.K.mj, 'major')}` : ''}, and every crowd he plays to wants one more. He’s still ${ord(a.w)} in the world.`,
    over: (C, a, b, S) => (a.K.w > S.w0 ? `He did it. ${a.n} wins again at ${ageOf(C, a)}, and the whole eighteenth stood for him.` : a.w > 110 ? `It looks like goodbye: ${a.n} is out of the top hundred in the world.` : ''),
  },
  yours: {
    find: (C) => { const r = rivals(C)[0]; return r && r.w + r.l >= 8 ? { a: 0, b: r.p.id, v: 30 + r.heat * 1.1 + (r.p.t === you(C).t ? 12 : 0) + (you(C).t === 'tour' ? 12 : 0) } : null; },
    title: (C, a, b) => `You and ${last(b)}`,
    tell: (C, a, b) => { const h = C.h2h[b.id] || { w: 0, l: 0 }; return `You’ve finished ahead of ${b.n} ${s(h.w, 'time')}, and behind him ${s(h.l, 'time')}. ${h.w > h.l ? 'He says it doesn’t bother him. It bothers him.' : h.w < h.l ? 'He’s had the better of it so far, and he’s started to mention it.' : 'Nobody can split you.'} ${b.w < you(C).w ? `He’s ${b.w < 999 ? `${ord(b.w)} in the world` : 'unranked, like you'}.` : 'You’re ranked higher.'}`; },
    over: (C, a, b) => (!C.h2h[b.id] || (b.t !== a.t && C.h2h[b.id].heat < 6) ? `You and ${b.n} have gone your separate ways, for now.` : ''),
  },
};
const open = (C, S) => ({ S, T: TALES[S.k], a: byId(C, S.a), b: S.b == null ? null : byId(C, S.b) });
/** What's being followed just now, best first: { title, text, a, b, score: [his, his] or null, beats } */
export function bigStories(C) {
  return (C.sagas || []).map((S) => {
    const { T, a, b } = open(C, S);
    if (!a || (S.b != null && !b)) return null;
    const h = S.k === 'yours' && C.h2h[S.b];
    return { k: S.k, title: T.title(C, a, b), text: T.tell(C, a, b), a, b, since: [S.y, S.wk], score: h ? [h.w, h.l] : b && !b.gone && S.aw + S.bw ? [S.aw, S.bw] : null, goat: S.k === 'goat' ? [legacy(a), legacy(b)] : null, beats: S.log };
  }).filter(Boolean);
}
/** A tournament's over: what it did for the stories being followed, and for anybody who'd said who'd win it. */
export function afterEvent(C, e, list) {
  if (e.t === 'tour' && list[0].p) {
    const w = list[0].p;
    if (e.big === 'major') (w.mjs ||= []).includes(e.id) || w.mjs.push(e.id);
  }
  if (C.picks?.ev === e.id && C.picks.y === C.year) {
    C.calls ||= PUNDITS.map(() => [0, 0]);
    C.picks.ids.forEach((id, i) => {
      C.calls[i][1]++;
      if (list[0].p.id === id) C.calls[i][0]++;
    });
    C.picks.won = list[0].p.id;
  }
  for (const S of C.sagas || []) {
    const A = list.find((q) => q.p.id === S.a);
    const B = S.b != null && list.find((q) => q.p.id === S.b);
    const note = (t) => (S.log.unshift([C.year, C.week, t]), S.log.splice(6));
    if (A && B && S.k !== 'yours') {
      const up = A.out !== B.out ? !A.out : A.out ? null : list.indexOf(A) < list.indexOf(B);
      if (up != null) S[up ? 'aw' : 'bw']++;
      const [x, y] = up ? [A, B] : [B, A];
      if (up != null && !x.out && x.place <= 12) note(x.place === 1 ? `${last(x.p)} wins ${the(e.name)}${y.place <= 5 && !y.out ? `, with ${last(y.p)} ${y.place === 2 ? 'second' : ord(y.place)}` : ''}.` : `${last(x.p)} ${ord(x.place)}, ${last(y.p)} ${y.out ? 'misses the cut' : ord(y.place)} at ${the(e.name)}.`);
    } else for (const q of [A, B]) if (q && q.p.id && !q.out && q.place <= 5 && e.t === 'tour') note(q.place === 1 ? `${last(q.p)} wins ${the(e.name)}${e.big === 'major' ? ', a major' : ''}.` : `${last(q.p)} ${ord(q.place)} at ${the(e.name)}.`);
  }
}
/** A week's gone by. Stories end, and others start. say(text, more) puts it in the papers. */
export function turnPage(C, say) {
  C.sagas ||= [];
  C.sagas = C.sagas.filter((S) => {
    const { T, a, b } = open(C, S);
    const age = now(C) - S.at;
    if (!a || (S.b != null && !b)) return false;
    const end = a.gone ? `${a.n} has retired, and that’s the end of that.` : b?.gone && S.k !== 'goat' ? `${b.n} has retired, and that’s the end of that.` : age > 3 && T.over(C, a, b, S);
    if (end) say(end, { who: S.a, big: true, tale: 1 });
    return !end && age < WEEKS * (S.k === 'goat' || S.k === 'yours' ? 4 : 1.6);
  });
  C.told ||= {};
  while (C.sagas.length < 3) {
    const used = new Set(C.sagas.flatMap((S) => [S.a, S.b]).filter((v) => v));
    const next = Object.entries(TALES).filter(([k]) => !C.sagas.some((S) => S.k === k) && (C.told[k] || 0) < now(C)).map(([k, T]) => ({ k, ...T.find(C) })).filter((q) => q.v > 38 && !(used.has(q.a) || used.has(q.b))).sort((x, y) => y.v - x.v)[0];
    if (!next) break;
    const S = { k: next.k, a: next.a, b: next.b ?? null, v: Math.round(next.v), at: now(C), y: C.year, wk: C.week, aw: 0, bw: 0, w0: byId(C, next.a).K.w, log: [] };
    C.told[next.k] = now(C) + 24; // (and not the same sort again straight after)
    C.sagas.push(S);
  }
  C.sagas.sort((x, y) => y.v - x.v);
  tip(C);
}

// ── The talking heads ──
export const PUNDITS = [
  { n: 'Dell Farraway', r: 'Won twice on tour, a long time ago', c: '#b9784a' },
  { n: 'Nora Quillfeather', r: 'The numbers', c: '#5f9ec4' },
  { n: 'Hutch Barlow', r: 'The morning show', c: '#b5533f' },
];
/** Who each of them fancies for the next big one: Dell somebody who's been there, Nora the best on paper, Hutch whoever's hot. */
function tip(C) {
  const e = EVENTS.tour.find((q) => q.w >= C.week);
  if (!e || (C.picks?.ev === e.id && C.picks.y === C.year)) return;
  const L = C.P.filter((p) => p.t === 'tour' && p.w <= 80);
  if (L.length < 9) return;
  const best = (f, not) => L.filter((p) => !not.includes(p.id)).sort((a, b) => f(b) - f(a))[0].id;
  const on = (p) => overall(p.s, e.place);
  const ids = [];
  ids.push(best((p) => on(p) * 0.55 + Math.min(30, legacy(p) / 10) + (C.champs[e.id] || []).filter((c) => c[1] === p.id).length * 9, ids));
  ids.push(best((p) => on(p) - p.f * 4, ids));
  ids.push(best((p) => on(p) * 0.85 - p.f * 7 - Math.max(0, ageOf(C, p) - 26) * 0.5, ids));
  C.picks = { ev: e.id, y: C.year, ids };
}
/** What's worth talking about, the best first: { v, h: the headline, s: what there is to say, who, says: [Dell, Nora, Hutch] } */
export function buzz(C) {
  const out = [];
  const add = (v, h, text, who, says = [], k = h) => out.push({ v, h, s: text, who, says, k });
  const me = you(C);
  const tour = tableOf(C, 'tour');
  const great = greatest(C);
  const one = C.P.find((p) => p.w === 1);
  if (one) {
    const wins = winsSince(C, one, C.year - 1);
    add(40, one.id ? `Why ${one.n} Is Number One` : 'You’re the Best in the World', `${Cap(s(wins, 'win'))} and ${s(majorsSince(C, one, C.year - 1), 'major')} since the start of last year, and ${s(one.K.no1, 'week')} at the top so far.`, one.id, [
      `I’ve stood on a tee next to men like ${last(one)}. You have to play your very best just to stay close.`, `${last(one)}’s lead at the top isn’t luck. He’s ${ord(bestAt(C, one).rank)} on tour for ${bestAt(C, one).name}, and that travels to any course.`, `${last(one)} is the standard right now. Everybody else is measuring themselves against him.`]);
  }
  for (const p of great.slice(0, 12)) {
    if (!p.id || p.gone) continue;
    const c = chasing(C, p);
    if (!c) { add(52, `Is ${p.n} the Greatest Ever?`, `Nobody’s ahead of him. ${Cap(s(p.K.mj, 'major'))}, ${s(p.K.w, 'win')}, and at ${ageOf(C, p)} he isn’t finished.`, p.id, [`I don’t like saying “greatest ever” about a man who’s still playing. I’m saying it about ${last(p)}.`, `I’ve tried to build a case against ${last(p)}. The numbers won’t let me.`, `We may look back and say we watched the best of them all.`]); continue; }
    if (c.gap <= 45) add(46 - c.at * 2 - c.gap * 0.3, `${p.n} Closes In on ${c.p.n}`, `${c.gap} more and he’s ${ord(c.at - 1)} on the greatness list. ${inCups(c.gap)}`, p.id, [`${last(c.p)} did it with worse clubs and worse greens. Remember that before you move ${last(p)} past him.`, `At this rate ${last(p)} passes ${last(c.p)} inside ${c.gap < 20 ? 'the year' : 'two years'}.`, `${last(p)} or ${last(c.p)}? It’s the best argument in golf this year.`], 'goat');
  }
  for (const p of tour.slice(0, 80)) {
    const a = ageOf(C, p);
    const n = p.id ? p.n : 'You';
    if (p.id && hot(p) === 'hot' && p.w <= 40) add(30 + (40 - p.w) * 0.3 - p.f * 3, `${p.n} Can’t Miss`, `${p.S.w ? `${Cap(s(p.S.w, 'win'))} this season and` : 'No win yet this season, but'} he’s playing as well as anybody alive.`, p.id, [`When it feels this easy, don’t think. Just keep walking to the next shot.`, `${last(p)} is gaining more than a shot a round on his own average. It won’t last. Enjoy it.`, `I watched ${last(p)} on the range this morning. He hardly missed the center of the face.`], 'hot');
    if (p.id && hot(p) === 'cold' && p.w <= 20) add(31 + (20 - p.w) * 0.5, `What’s Wrong With ${p.n}?`, `The world’s ${ord(p.w)} ranked player can’t find a fairway or a putt.`, p.id, [`${last(p)} has too many swing thoughts. He needs one.`, `His ${bestAt(C, p).name} is still there. Give ${last(p)} a month.`, `You can see it in his walk. He needs one good round to turn it around.`], 'cold');
    if (p.S.w >= 3) add(38 + p.S.w * 6, `${Cap(num(p.S.w))} Wins for ${p.id ? p.n : 'You'} in ${C.year}`, `Nobody’s had a better season${p.S.mj ? `, and ${p.S.mj === 1 ? 'one of them was a major' : `${num(p.S.mj)} of them were majors`}` : ''}.`, p.id, [`Three in a year used to be a career for most men. ${last(p)} makes it look routine.`, `${last(p)} has won ${Math.round((100 * p.S.w) / p.S.st)}% of his starts. The usual number is about one.`, `This is the kind of season people will compare others to.`]);
    if (p.S.mj >= 2 && p.S.mj + MAJORS.filter((e) => e.w >= C.week).length >= 4) add(70 + p.S.mj * 10, `${p.id ? p.n : 'You'} and the Grand Slam`, `${p.S.mj === 4 ? 'All four majors in one year. They’ll be talking about this in a hundred years.' : `${Cap(num(p.S.mj))} played, ${num(p.S.mj)} won. All four in a year is the hardest thing in golf.`}`, p.id, [`All four? In one year? No. But I’ll be watching, same as you.`, `The model says about one in forty for ${last(p)} from here. That’s the best it’s ever been.`, `${last(p)}! All four! I wouldn’t miss it for anything.`]);
    else if (p.K.mj >= 3 && missing(C, p).length === 1 && (p.mjs || []).length === 3) { const e = missing(C, p)[0]; add(44 + (e.w >= C.week && e.w - C.week < 5 ? 16 : 0), `One Missing for ${n}`, `He’s won the other three. Only ${the(e.name)} is left.`, p.id, [`The one you haven’t won gets louder every year.`, `${last(p)}’s game suits three of them. The fourth is the one that asks the wrong question.`, `If ${last(p)} wins ${the(e.name)}, it will be the story of the decade.`], 'three'); }
    if (p.id && a <= 22 && p.w <= 70) add(36 + (70 - p.w) * 0.35 + (p.wonder ? 14 : 0), `${p.n} Is Only ${a}`, `From ${p.h}, and already ${ord(p.w)} in the world.${p.K.w ? ` ${Cap(s(p.K.w, 'win'))} already.` : ''}`, p.id, [`I’ve seen ten young players like this. Two made it. ${last(p)} might be a third.`, `Players ranked this high at ${a} go on to win a major more often than not. ${last(p)} is on the curve.`, `${last(p)} plays like he’s been out here ten years. He’s a joy to watch.`], 'kid');
    if (p.id && a >= 43 && p.w <= 60) add(34 + (a - 43) * 4 + (60 - p.w) * 0.2, `${p.n}, ${a}, Won’t Go Away`, `Still ${ord(p.w)} in the world, against men who had his poster on the wall.`, p.id, [`Experience still counts out here. Good on ${last(p)}.`, `${last(p)} gives up thirty yards off the tee and gets it all back by the hole.`, `The galleries love ${last(p)}, and they should. You don’t see this often.`], 'old');
  }
  if (C.week >= 28 && C.week < WEEKS) {
    const edge = tour.slice(96, 104);
    const mine = me.t === 'tour' ? tour.indexOf(me) + 1 : 0;
    const on = mine > 85 && mine < 125;
    const p = on ? me : edge.slice().sort((a, b) => legacy(b) - legacy(a))[0];
    if (p) add(on ? 80 : 33 + (C.week - 28) * 0.7, on ? 'You’re Playing for Your Card' : `${p.n} Is Playing for His Job`, `${ord(tour.indexOf(p) + 1)} on the points list with ${s(WEEKS - C.week, 'week')} to go. The top 100 keep their cards.`, p.id, ['Nobody sleeps in October. Top 100, or you start again. That’s the real pressure.', `The line’s moving about ${num(3)} places a week. Nobody between 90 and 110 is safe.`, 'Forget the trophies for a moment. This is the hardest golf played all year.']);
  }
  const e = inWeek(C.week, 'tour');
  if (e?.big === 'major') { const f = C.P.filter((p) => p.t === 'tour').sort((a, b) => overall(b.s, e.place) - b.f * 3 - overall(a.s, e.place) + a.f * 3)[0]; add(66, `It’s ${e.name} Week`, `One of the four that count. ${f.id ? `${f.n} is the favorite` : 'You’re the favorite'}, and he knows what that’s usually worth.`.replace('You’re the favorite, and he knows', 'You’re the favorite, and you know'), f.id, [`At ${the(e.name)} you don’t win it on Thursday. Plenty have lost it then.`, `${last(f)} is the right favorite. He still loses five times out of six.`, `There’s nothing like the first morning of ${the(e.name)}.`]); }
  if (C.week >= 34 && tour[1]?.S.pts) { const [a, b] = tour; add(34 + 20 * (b.S.pts / a.S.pts), `${a.id ? a.n : 'You'} Lead${a.id ? 's' : ''} the Points Race`, `${b.id ? b.n : 'You'} ${b.id ? 'is' : 'are'} ${(a.S.pts - b.S.pts).toLocaleString('en-US')} behind, with the Meridian Championship to come.`, a.id, [`I’d rather be ${last(b)}. Nobody’s watching him, and that helps.`, `There are 1,000 points for winning the last one. ${last(a)} isn’t home yet.`, `One tournament to settle it. You couldn’t ask for more.`]); }
  const fn = tableOf(C, 'minor')[0];
  if (fn?.S.pts && fn.id) add(22 + fn.S.pts / 250, `${fn.n} Leads the Foundry Tour`, `Top of the list at ${ageOf(C, fn)}. He’ll have a Meridian card next year.`, fn.id, [`The Foundry’s where you find out if you like golf or only like winning. ${last(fn)} likes both.`, `${last(fn)}’s scoring would make the cut on the big tour most weeks.`, `${last(fn)} is ready. I think everybody can see it.`]);
  // (and you, if you've done anything to talk about)
  const L = C.log[0];
  if (L && L.y === C.year && C.week - L.w <= 2) {
    if (L.won) add(L.t === 'tour' ? 90 : L.t === 'minor' ? 62 : 44, `You Won ${the(L.name).replace(/^the /, 'the ')}`, `${me.K.w + me.K.mw + me.K.aw === 1 ? 'Your first. You’ll remember it.' : `That’s ${me.K.w + me.K.mw + me.K.aw} now, all told.`}`, 0, [`${last(me)} has a swing that’ll last. I don’t say that often.`, `${last(me)} is ${ageOf(C, me)} and winning. That’s a very good sign.`, `Remember the name ${last(me)}. I think we’ll be saying it a lot.`]);
    else if (!L.out && L.place <= 5 && L.t !== 'am') add(L.t === 'tour' ? 58 : 36, `You Were ${ord(L.place)} at ${the(L.name)}`, 'Close enough for people to look up your name.', 0, [`${last(me)} had a chance and learned something. That’s a good week.`, `If ${last(me)} keeps finishing like that, a win’s about eight starts away.`, `So close for ${last(me)}. The next one might be his.`]);
    else if (L.out && me.t === 'tour' && C.log.slice(0, 3).every((q) => q.out)) add(48, 'Three Missed Cuts in a Row for You', 'It happens to everybody. It doesn’t make it easier.', 0, [`${last(me)} should go home, rest, and hit nothing for a week.`, `${last(me)}’s numbers say bad luck as much as bad golf.`, `Everybody out here has had a month like this. ${last(me)} will be back.`]);
  }
  // (no more than two about anybody)
  const many = {};
  const most = (k, n) => (many[k] = (many[k] || 0) + 1) <= n;
  return out.sort((a, b) => b.v - a.v).filter((q) => most(`k${q.k}`, q.k === 'hot' || q.k === 'goat' ? 2 : 1) && most(q.who, 2));
}
/** What each of them has to say this week, each about something different, and who he fancies. */
export function heads(C) {
  const list = buzz(C).filter((q) => q.says.length);
  const from = pick(C, [0, 1, 2]);
  const ev = C.picks && eventAt(C.picks.ev);
  return PUNDITS.map((P, i) => {
    const q = list[(i + from) % Math.min(3, list.length || 1)];
    const call = C.calls?.[i];
    return { ...P, say: q?.says[i] || '', on: q?.h || '', who: q?.who, pick: ev && byId(C, C.picks.ids[i]), ev, right: call?.[0] || 0, of: call?.[1] || 0 };
  });
}
