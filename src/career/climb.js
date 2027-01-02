// The climb: a mountain with five ways up it, and everything you might do in a career is a camp on one of them. They can be done in
// any order, a bit of this one and a bit of that, and there's always a next camp in sight. The others are up there too: whoever you
// keep running into, whoever's first in the world, and the best there's ever been, near the top.
import { you, rivals, greatest, legacy, overall, STANDING } from './world.js';
import { MAJORS, WEEKS, eventAt } from './calendar.js';
import { caddieOf } from '../caddies.js';
import { PLACES } from '../course.js';
import { WAYS } from './trails.js';

const TOP = 14000; // (feet)
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const up = (v, n) => [Math.min(v, n), n];
const all = (p) => p.K.w + p.K.mw + p.K.aw;
const hi = (p, n) => [p.K.hi && p.K.hi <= n ? 1 : 0, 1, p.w < 999 ? `World No. ${p.w} now` : 'Unranked now'];
const places = (C) => Object.keys(C.climb?.seen || {}).length;
// each camp: [id, name, what it takes, how far along (C, p) => [so far, of, what to say of it]]
const W = (id, name, say, far) => ({ id, name, say, far });
export const TRAILS = [
  { id: 'win', name: 'Winning', tint: '#f2c43d', camps: [
    W('w1', 'In the Hunt', 'Finish in the top ten', (C, p) => up(p.K.t10 + all(p), 1)), W('w2', 'First Win', 'Win a tournament on any tour', (C, p) => up(all(p), 1)), W('w3', 'Winning for a Living', 'Win as a professional', (C, p) => up(p.K.w + p.K.mw, 1)),
    W('w4', 'Meridian Winner', 'Win on the Meridian Tour', (C, p) => up(p.K.w, 1)), W('w5', 'Five Wins', 'Win five times on the Meridian Tour', (C, p) => up(p.K.w, 5)), W('w6', 'Fifteen Wins', 'Win fifteen times on the Meridian Tour', (C, p) => up(p.K.w, 15)), W('w7', 'Thirty Wins', 'Win thirty times on the Meridian Tour', (C, p) => up(p.K.w, 30))] },
  { id: 'major', name: 'The Majors', tint: '#ef9a62', camps: [
    W('m1', 'The First Tee', 'Play in a major', (C, p) => up(p.K.mj || p.id ? 1 : C.climb?.mj || 0, 1)), W('m2', 'Sunday at a Major', 'Make the cut in a major', (C, p) => up(p.K.mj || (p.id ? 0 : C.climb?.mj === 2 || C.climb?.mj === 3 ? 1 : 0), 1)), W('m3', 'In Contention', 'Finish in the top ten of a major', (C, p) => up(p.K.mj || (p.id ? 0 : C.climb?.mj === 3 ? 1 : 0), 1)),
    W('m4', 'Major Champion', 'Win a major', (C, p) => up(p.K.mj, 1)), W('m5', 'Three Majors', 'Win three majors', (C, p) => up(p.K.mj, 3)), W('m6', 'All Four', 'Win each of the four majors', (C, p) => up(p.id ? new Set(p.mjs || []).size : new Set(C.cups.filter((c) => eventAt(c.ev)?.big === 'major').map((c) => c.ev)).size, MAJORS.length))] },
  { id: 'rank', name: 'The Rankings', tint: '#f4f1e6', camps: [
    W('r1', 'Turn Professional', 'Join the Foundry Tour', (C, p) => up(p.t !== 'am' || p.gone ? 1 : 0, 1)), W('r2', 'The Meridian Card', 'Earn a place on the Meridian Tour', (C, p) => up(p.t === 'tour' || p.K.w || p.gone || p.Y?.some((y) => y[1] === 'tour') ? 1 : 0, 1)), W('r3', 'Top 100', 'Reach the world’s top 100', (C, p) => hi(p, 100)),
    W('r4', 'Top 50', 'Reach the world’s top 50', (C, p) => hi(p, 50)), W('r5', 'Top Ten', 'Reach the world’s top ten', (C, p) => hi(p, 10)), W('r6', 'Number One', 'Be the best in the world', (C, p) => hi(p, 1)), W('r7', 'A Year at the Top', `Spend ${WEEKS} weeks at number one`, (C, p) => up(p.K.no1, WEEKS))] },
  { id: 'name', name: 'Your Name', tint: '#8ecbee', camps: [
    ...[2, 3, 4, 5, 6].map((i) => W(`n${i - 1}`, STANDING[i][1], `Reach ${STANDING[i][0]} prestige`, (C, p) => up(Math.round(Math.max(p.pg || 0, p.id ? 0 : C.climb?.pg || 0)), STANDING[i][0]))),
    W('n6', 'Among the Greats', 'Be one of the ten greatest of all time', (C, p) => { const at = greatest(C).indexOf(p) + 1; return [at && at <= 10 && legacy(p) > 20 ? 1 : 0, 1, at && legacy(p) > 20 ? `${at} on the list now` : 'Not on the list yet']; })] },
  { id: 'road', name: 'The Journey', tint: '#a6dd8f', camps: [
    W('j1', 'Ten Courses', 'Play ten different courses', (C) => up(places(C), 10)), W('j2', 'In Step', 'Spend 18 weeks with one caddie', (C) => up(Math.max(0, ...Object.values(C.cadw || {})), 18)), W('j3', 'Getting the Better of Him', 'Finish ahead of a rival ten times', (C) => up(Math.max(0, ...rivals(C).map((r) => r.w)), 10)),
    W('j4', 'The Complete Player', 'Reach 80 overall', (C, p) => up(Math.round(overall(p.s)), 80)), W('j5', 'A Full Shelf', 'Win ten trophies', (C) => up(C.cups.length + (C.prizes?.length || 0), 10)), W('j6', 'Everywhere Golf Is Played', 'Play all forty courses', (C) => up(places(C), Object.keys(PLACES).length))] },
];
const CAMPS = TRAILS.flatMap((T, t) => T.camps.map((c, i) => ({ ...c, t, i, T })));
export const campAt = (id) => CAMPS.find((c) => c.id === id);
const there = (C, p, c) => ((f) => f[0] >= f[1])(c.far(C, p));
/** Which ones somebody's been to. Nearly all of them lie one beyond another: get to one, and you've been by those below it. */
function been(C, p) {
  const got = new Set(p.id ? [] : Object.keys(C.climb?.got || {}));
  for (const [t, T] of TRAILS.entries()) {
    if (p.id && t === 4) continue;
    let far = false;
    for (const c of T.camps.slice().reverse()) {
      if (got.has(c.id) || there(C, p, c) || (far && t < 4)) got.add(c.id), (far = true);
    }
  }
  return got;
}
/** How high somebody is, in feet. */
export function height(C, p) {
  const got = been(C, p);
  const part = (t) => TRAILS[t].camps.filter((c) => got.has(c.id)).length / TRAILS[t].camps.length;
  return Math.round((500 + (TOP - 500) * (0.23 * (part(0) + part(1) + part(2) + part(3)) + 0.08 * (p.id ? 0.5 : part(4)))) / 10) * 10;
}
/** A week's gone by: what you've come to since last time. (A career begun before there was a mountain is put where it would have been.) */
export function reached(C) {
  const me = you(C);
  const old = !C.climb && (C.log.length > 0 || me.K.st > 0 || me.K.w > 0 || me.K.yrs > 0); // (a career from before there was a mountain: no fuss)
  const K = (C.climb ||= { got: {}, seen: {} });
  K.pg = Math.max(K.pg || 0, me.pg || 0);
  for (const r of C.log) {
    const e = eventAt(r.ev);
    if (!e) continue;
    K.seen[e.place] = 1;
    if (e.big === 'major') K.mj = Math.max(K.mj || 0, r.out ? 1 : r.place <= 10 ? 3 : 2);
  }
  // (the furthest up comes last, and whatever you were going for last of all)
  const fresh = [...been(C, me)].filter((id) => !K.got[id]).sort((a, b) => (a === K.goal) - (b === K.goal) || share(campAt(a)) - share(campAt(b)) || campAt(a).t - campAt(b).t);
  for (const id of fresh) K.got[id] = [C.year, C.week];
  if (!fresh.length || old) return [];
  K.last = fresh.at(-1);
  const made = fresh.includes(K.goal);
  if (made) (C.ap += 3), (C.apAll += 3), (K.goal = null);
  return fresh.map(campAt).map((c) => ({ ...c, goal: made }));
}
/** The next one on each of the ways up that isn't done. */
export function ahead(C) {
  const got = C.climb?.got || {};
  return TRAILS.map((T, t) => CAMPS.find((c) => c.t === t && !got[c.id])).filter(Boolean).map((c) => ({ ...c, at: c.far(C, you(C)) }));
}
export const goalOf = (C) => (C.climb?.goal && !C.climb.got[C.climb.goal] ? { ...campAt(C.climb.goal), at: campAt(C.climb.goal).far(C, you(C)) } : null);
export const aimFor = (C, id) => ((C.climb ||= { got: {}, seen: {} }).goal = C.climb.goal === id ? null : id);

// ── The picture ──
const tall = () => innerWidth < 760 && innerHeight > innerWidth;
const time = (C) => ['dawn', 'day', 'dusk'][Math.min(2, Math.floor((C.week - 1) / (WEEKS / 3)))];
/** Where a share of a way is, by how long it is. */
function along(way, k) {
  const len = [0];
  for (let i = 1; i < way.length; i++) len.push(len[i - 1] + Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]));
  const want = k * len.at(-1);
  const i = Math.max(1, len.findIndex((l) => l >= want));
  const f = (want - len[i - 1]) / (len[i] - len[i - 1] || 1);
  return { p: [0, 1].map((a) => way[i - 1][a] + (way[i][a] - way[i - 1][a]) * f), way: [...way.slice(0, i), [0, 1].map((a) => way[i - 1][a] + (way[i][a] - way[i - 1][a]) * f)] };
}
const share = (c) => 0.07 + (0.85 * c.i) / (c.T.camps.length - 1);
const line = (w) => w.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
/** face(p): a little picture of somebody. show: { fresh: [camps] to be walked up to, quiet: nothing to tap } */
export function mountain(C, face, { fresh = [], quiet = false } = {}) {
  const kind = tall() ? 't' : 'w';
  const { trails, top } = WAYS[kind];
  const me = you(C);
  const got = new Set(Object.keys(C.climb?.got || {}));
  const news = new Set(fresh.map((c) => c.id));
  const goal = C.climb?.goal;
  const next = new Set(ahead(C).map((c) => c.id));
  const ways = TRAILS.map((T, t) => {
    const done = T.camps.filter((c) => got.has(c.id) && !news.has(c.id)).length;
    const last = CAMPS.filter((c) => c.t === t && got.has(c.id) && !news.has(c.id)).at(-1);
    return `<polyline class="way" points="${line(trails[t])}"/>${last && done ? `<polyline class="gone" style="--t:${T.tint}" points="${line(along(trails[t], share(last)).way)}"/>` : ''}<polyline class="new" data-way="${t}" style="--t:${T.tint}" points=""/>`;
  }).join('');
  const dots = CAMPS.map((c) => {
    const [x, y] = along(trails[c.t], share(c)).p;
    return `<button class="camp${got.has(c.id) ? ' got' : ''}${news.has(c.id) ? ' fresh' : ''}${next.has(c.id) ? ' next' : ''}${goal === c.id ? ' goal' : ''}" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;--t:${c.T.tint}" ${quiet ? 'tabindex="-1"' : `data-camp="${c.id}"`} aria-label="${esc(c.name)}"></button>`;
  }).join('');
  // (and the others: each on a way of his own, as high as he's got)
  const at = (p, t) => {
    const want = trails[t][0][1] + (top[1] - trails[t][0][1]) * Math.min(0.97, height(C, p) / TOP);
    return along(trails[t], 0.02).way && trails[t].reduce((a, q) => (Math.abs(q[1] - want) < Math.abs(a[1] - want) ? q : a));
  };
  const great = greatest(C).find((p) => p.id);
  const one = C.P.find((p) => p.w === 1);
  const riv = rivals(C)[0]?.p;
  const seen = new Set([0]);
  const flags = [[great, 0, 'The greatest ever'], [one, 4, 'World No. 1'], [riv, 1, 'Your rival']].map(([p, t, what]) => {
    if (!p || seen.has(p.id)) return '';
    seen.add(p.id);
    const [x, y] = at(p, t);
    return `<span class="who" style="left:${x}%;top:${y}%" ${quiet ? '' : `data-who="${p.id}"`}>${face(p)}<b>${esc(p.n.split(' ').pop())}</b></span>`;
  }).join('');
  const mine = C.climb?.last && got.has(C.climb.last) && !news.has(C.climb.last) ? campAt(C.climb.last) : CAMPS.filter((c) => got.has(c.id) && !news.has(c.id)).sort((a, b) => share(b) - share(a))[0];
  const [x, y] = mine ? along(trails[mine.t], share(mine)).p : along(trails[2], 0).p;
  return `<div class="cr-mt ${kind}" style="--mt:url(assets/career/mt-${time(C)}-${kind}.webp)"><div class="pic"></div><i class="mist"></i><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${ways}</svg>${dots}${flags}<span class="who me" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%">${face(me)}<b>You</b></span></div>`;
}
/** Walk him up to wherever he's just got to. */
export function walk(el, fresh, done) {
  const kind = el.querySelector('.cr-mt').classList.contains('t') ? 't' : 'w';
  const pin = el.querySelector('.who.me');
  const list = fresh.slice(-3);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let i = 0;
  const go = () => {
    const c = list[i];
    if (!c || !el.isConnected) return done?.();
    const way = WAYS[kind].trails[c.t];
    const [a, b] = [c.i ? share({ ...c, i: c.i - 1 }) : 0, share(c)];
    const ln = el.querySelector(`[data-way="${c.t}"]`);
    const t0 = performance.now();
    const step = (t) => {
      if (!el.isConnected) return;
      const k = still ? 1 : Math.min(1, (t - t0) / 1500);
      const e = k * k * (3 - 2 * k);
      const here = along(way, Math.max(0.005, a + (b - a) * e));
      ln.setAttribute('points', line(here.way));
      pin.style.left = `${here.p[0]}%`;
      pin.style.top = `${here.p[1]}%`;
      if (k < 1) return requestAnimationFrame(step);
      el.querySelectorAll('.camp.fresh')[[...fresh].sort((q, r) => q.t - r.t || q.i - r.i).findIndex((q) => q.id === c.id)]?.classList.add('lit');
      i++;
      setTimeout(go, still ? 0 : 260);
    };
    requestAnimationFrame(step);
  };
  setTimeout(go, still ? 0 : 900);
}
const bar = ([v, n], tint) => `<span class="far"><i style="width:${Math.min(100, (100 * v) / n).toFixed(0)}%;background:${tint}"></i></span>`;
const tells = (at) => at[2] || (at[1] > 1 ? `${at[0]} of ${at[1]}` : '');
/** The mountain on the front page, and what's next on each way up it. */
export function climb(C, face) {
  const me = you(C);
  const list = ahead(C);
  const g = goalOf(C);
  const h = rivals(C)[0]?.p;
  const gap = h ? height(C, h) - height(C, me) : 0;
  return `<section class="cr-climbs"><div class="head"><h2>The Climb</h2><p><b>${height(C, me).toLocaleString('en-US')}</b> of ${TOP.toLocaleString('en-US')} feet${h ? ` · ${gap > 0 ? `${esc(h.n)} is ${gap.toLocaleString('en-US')} above you` : gap < 0 ? `${(-gap).toLocaleString('en-US')} above ${esc(h.n)}` : `level with ${esc(h.n)}`}` : ''}</p></div>
    ${mountain(C, face)}
    <p class="cr-note">Five ways up, in any order you like. ${g ? `You’re going for <b>${g.name}</b>.` : 'Tap one to make it your goal, and it’s worth 3 extra skill points when you get there.'}</p>
    <div class="nexts">${list.map((c) => `<button data-camp="${c.id}" class="${g?.id === c.id ? 'on' : ''}" style="--t:${c.T.tint}"><small>${c.T.name}</small><b>${c.name}</b><span>${c.say}</span>${bar(c.at, c.T.tint)}<em>${g?.id === c.id ? 'Your Goal' : ''}${g?.id === c.id && tells(c.at) ? ' · ' : ''}${tells(c.at)}</em></button>`).join('')}</div></section>`;
}
/** One camp, up close. */
export function aboutCamp(C, id) {
  const c = campAt(id);
  const got = C.climb?.got[id];
  const at = c.far(C, you(C));
  return `<div class="cr-camp" style="--t:${c.T.tint}"><small>${c.T.name}</small><h2>${c.name}</h2><p class="big">${c.say}.</p>${got ? `<p>You got here in week ${got[1]}, ${got[0]}.</p>` : `${bar(at, c.T.tint)}<p>${tells(at) || 'Still to come'}</p>`}</div>${got ? '<button class="cr-go" data-do="shut">Good</button>' : `<button class="cr-go" data-aim="${id}">${C.climb?.goal === id ? 'Stop Going for This' : 'Make This My Goal'}</button>`}`;
}
export const CSS = `
.cr-mt { position: relative; aspect-ratio: 1.6; overflow: hidden; border-radius: 14px; background: #24323c; isolation: isolate; } .cr-mt.t { aspect-ratio: .8; }
.cr-mt .pic { position: absolute; inset: 0; background: var(--mt) center/100% 100%; } .cr-mt::after { content: ''; position: absolute; inset: 0; pointer-events: none; background: radial-gradient(120% 90% at 50% 40%, transparent 55%, rgba(4,9,7,0.5)); }
.cr-mt .mist { position: absolute; left: -30%; right: -30%; top: 46%; height: 22%; pointer-events: none; opacity: .34; background: radial-gradient(closest-side at 26% 50%, rgba(255,255,255,.55), transparent), radial-gradient(closest-side at 58% 40%, rgba(255,255,255,.4), transparent), radial-gradient(closest-side at 84% 60%, rgba(255,255,255,.5), transparent); animation: crmist 70s ease-in-out infinite alternate; } @keyframes crmist { from { transform: translateX(-9%); } to { transform: translateX(9%); } }
.cr-mt svg { position: absolute; inset: 0; width: 100%; height: 100%; } .cr-mt polyline { fill: none; vector-effect: non-scaling-stroke; stroke-linejoin: round; stroke-linecap: round; } .cr-mt .way { stroke: rgba(255,255,255,.5); stroke-width: 1.5; stroke-dasharray: 1 5; } .cr-mt .gone, .cr-mt .new { stroke: var(--t); stroke-width: 3; filter: drop-shadow(0 1px 2px rgba(0,0,0,.7)); }
#career .cr-mt .camp { position: absolute; z-index: 1; width: 30px; height: 30px; margin: -15px; padding: 0; border-radius: 50%; background: none; display: grid; place-items: center; } .cr-mt .camp::before { content: ''; width: 8px; height: 8px; border-radius: 50%; background: rgba(12,20,16,.75); border: 1.5px solid rgba(255,255,255,.75); } .cr-mt .camp.next::before { width: 11px; height: 11px; border: 2px solid var(--t); } .cr-mt .camp.got:not(.fresh)::before, .cr-mt .camp.lit::before { width: 11px; height: 11px; background: var(--t); border: 2px solid rgba(20,24,18,.85); box-shadow: 0 0 10px var(--t); } .cr-mt .camp.goal::after { content: ''; position: absolute; inset: 3px; border-radius: 50%; border: 2px solid #fff; animation: crgoal 2.4s ease-in-out infinite; } @keyframes crgoal { 50% { transform: scale(1.25); opacity: .45; } } .cr-mt .camp.lit::before { animation: crlit .7s ease-out; } @keyframes crlit { 40% { transform: scale(2.1); } }
.cr-mt .who { position: absolute; z-index: 2; transform: translate(-50%, calc(-100% - 7px)); text-align: center; cursor: pointer; } .cr-mt .who .cf { display: block; width: 32px !important; height: 32px !important; margin: 0 auto; border-radius: 50%; border: 2px solid rgba(255,255,255,.9); background-color: #2c3b33; box-shadow: 0 3px 10px rgba(0,0,0,.6); } .cr-mt .who b { display: block; margin-top: 2px; font: 600 12.5px/1 var(--cond); text-shadow: 0 1px 4px #000, 0 0 3px #000; } .cr-mt .who.me { z-index: 3; } .cr-mt .who.me .cf { width: 42px !important; height: 42px !important; border-color: var(--flag); } .cr-mt .who.me b { font-size: 14px; color: var(--flag); }
.cr-climbs { margin: 18px auto 26px; } .cr-climbs .head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 16px; margin-bottom: 10px; } .cr-climbs .head p { margin: 0; color: var(--muted); } .cr-climbs .head p b { color: var(--flag); font: 700 22px/1 var(--cond); } .cr-climbs > .cr-note { margin: 12px 0; }
.cr-climbs .nexts { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 10px; } #career .cr-climbs .nexts button { text-align: left; display: grid; align-content: start; gap: 4px; padding: 12px 14px; border-radius: 12px; background: #14221b; color: inherit; border: 1.5px solid transparent; } #career .cr-climbs .nexts button.on { border-color: var(--t); } .cr-climbs .nexts small { color: var(--t) !important; font: 600 13.5px/1 var(--cond) !important; } .cr-climbs .nexts b { font: 700 21px/1.05 var(--cond); } .cr-climbs .nexts span:not(.far) { color: var(--muted); font-size: 14px; line-height: 1.3; } .cr-climbs .nexts em { font-style: normal; font-size: 13px; color: var(--muted); min-height: 1.2em; }
#career .far { display: block; height: 5px; border-radius: 3px; background: rgba(255,255,255,.13); overflow: hidden; margin-top: 4px; } .far i { display: block; height: 100%; border-radius: 3px; }
.cr-camp { text-align: center; padding: 10px 8px 4px; } .cr-camp small { color: var(--t) !important; font: 600 17px/1 var(--cond) !important; } #career .cr-camp h2 { font-size: 34px; margin: 6px 0 4px; } .cr-camp .far { max-width: 260px; margin: 12px auto; }
.cr-vista { position: absolute; inset: 0; z-index: 7; background: #060b09; display: grid; place-items: center; overflow: hidden; cursor: pointer; animation: crfade .6s both; transition: opacity .5s; } .cr-vista.out { opacity: 0; } .cr-vista .cr-mt { border-radius: 0; position: absolute; width: max(100vw, 160dvh); left: calc(50% - max(50vw, 80dvh)); animation: crpush 9s ease-out both; } .cr-vista .cr-mt.t { width: max(100vw, 80dvh); left: calc(50% - max(50vw, 40dvh)); } @keyframes crpush { from { transform: scale(1.09); } to { transform: none; } }
.cr-vista .tell { position: absolute; z-index: 4; left: 0; right: 0; bottom: 0; text-align: center; padding: 90px 20px max(28px, calc(env(safe-area-inset-bottom) + 20px)); background: linear-gradient(transparent, rgba(4,9,7,.72) 45%, rgba(4,9,7,.92)); animation: crrise .9s .5s both; } @keyframes crrise { from { opacity: 0; transform: translateY(16px); } } .cr-vista .tell small { display: block; font: 600 18px/1 var(--cond) !important; color: var(--flag) !important; } #career .cr-vista h1 { font: 800 italic clamp(34px, 6vw, 72px)/.95 var(--cond); text-transform: uppercase; margin: 8px 0 8px; text-shadow: 0 2px 20px rgba(0,0,0,.6); } .cr-vista .tell p { margin: 0 auto; max-width: 52ch; font-size: 17px; line-height: 1.4; } .cr-vista .tell > b { display: block; margin-top: 14px; font: 600 15px/1 var(--cond); color: rgba(255,255,255,.75); }
@media (prefers-reduced-motion: reduce) { .cr-vista .cr-mt, .cr-mt .mist, .cr-mt .camp::after, .cr-vista .tell { animation: none !important; } }
@media (max-width: 760px) { .cr-climbs .cr-mt { margin-inline: calc(0px - 16px); border-radius: 0; } .cr-climbs .nexts { grid-template-columns: 1fr 1fr; } }`;
export { TOP, time as timeOf };
