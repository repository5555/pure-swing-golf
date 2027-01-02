// The career's pages: this week, the season, the rankings, your golfer, the store and the trophy room, and the board during a
// tournament. What's true is all in world.js; playing the holes is main.js's (see api).
import * as W from './world.js';
import { TOURS, EVENTS, WEEKS, MAJORS, ALL, AWARDS, cupAt, eventAt, purseOf, moneyShare } from './calendar.js';
import { chapter, scene, taunt, letter, nextLetter } from './plot.js';
import * as Climb from './climb.js';
import { photo } from '../atlas.js';
import { FEATS, MILES } from './feats.js';
import { TYPES, lookOf, facePos, story } from './people.js';
import { ITEMS, WORN, eliteOf, ACROSS, SLOTS, BRANDS, inBag, owns, locked, buy, priceOf, addsUp, dressed as wearing, clubLook } from './shop.js';
import { bigStories, buzz, heads, whyOne, tierOf, TIERS, chasing } from './stories.js';
import { STATS, COUNTS, plain, leaders } from './stats.js';
import { SPONSORS, sponsorOf, sign } from './sponsors.js';
import { LOGOS, logoSVG } from '../logos.js';
import { mark, trophy as drawn, hasDrawing } from './art.js';
import { paintCups } from './cups.js';
import { book, ofEvent, nameOf } from './book.js';
import * as Line from './timeline.js';
import { SKILLS } from '../skills.js';
import { CADDIES, RANKS, TOGETHER, caddieOf } from '../caddies.js';
import { STYLES } from '../simulate.js';
import { standings, placeOf, toPar } from '../field.js';
import { PLACES, COURSES } from '../course.js';
import { STYLE, renderClub, finish } from '../clubart.js';
import { photoOf } from '../ballart.js';

export { clubLook };
export const dressed = (c) => wearing(c, sponsorOf(c)?.logo);
export const skillsOf = W.skillsOf;
export const overallOf = (c) => W.overall(W.you(c).s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const $ = (id) => document.getElementById(id);
const money = (n) => (n >= 1e6 ? `$${(n / 1e6).toFixed(n >= 1e7 ? 1 : 2)}M` : n >= 1e4 ? `$${Math.round(n / 1000)}K` : `$${Math.round(n).toLocaleString('en-US')}`);
const cls = (d) => (d < 0 ? 'under' : d > 0 ? 'over' : 'even');
const par = (d) => `<b class="${cls(d)}">${toPar(d)}</b>`;
const nth = W.ord;
const the = (n) => (/^The /.test(n) ? n : `the ${n}`);
const ico = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const TABS = {
  home: ['This Week', ico('<path d="M6 21V4l11 4-11 4"/>')], season: ['Season', ico('<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/>')], ranks: ['Rankings', ico('<path d="M5 20v-7M12 20V5M19 20v-10"/>')],
  golfer: ['Golfer', ico('<circle cx="12" cy="8" r="4"/><path d="M4.500 20c1-4 4-6 7.500-6s6.500 2 7.500 6"/>')], gear: ['Gear', ico('<path d="M8 10h8l-1 11H9zM8.400 14.500h7.200M10 10V6.500M14 10V6.500M10 6.500c-2.500.3-3-.6-3-3l3-.5zM14 6.500V2.500h2.600c.9 0 1.400.8 1.400 2s-.6 2-1.400 2z"/>')], store: ['Store', ico('<path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2"/>')], trophies: ['Trophies', ico('<path d="M8 4h8c0 6-1 9-4 10-3-1-4-4-4-10zM8 6H5c0 3 1 5 4 5M16 6h3c0 3-1 5-4 5M12 14v4M8.500 20h7"/>')],
};
let C = null;
let api = null;
let page = 'home';
let sub = {};
let say = null; // (what's just happened, to be shown before anything else: a round's end, a tournament's, a season's)
let style = 'normal';
let busy = false;

export const current = () => C;
/** Is it the week of something that matters, and you're in it? */
export const bigWeek = () => !!C && !C.done && W.thisWeek(C).some((e) => ['major', 'final'].includes(e.big) && !W.barred(C, e));
/** What the menu says about it. */
export function inShort(c = C || W.loadCareer()) {
  if (!c) return 'Start at 18, Retire a Legend';
  const me = W.you(c);
  return c.done ? `${me.n} · Retired` : `${TOURS[me.t].short} · ${c.year} · Age ${W.ageOf(c, me)}`;
}
const face = (p, size = '') => (p.id === 0 ? (C.face ? `<i class="cf me ${size}" style="background-image:url(${C.face})"></i>` : `<i class="cf me none ${size}">${esc(p.n.split(' ').map((w) => w[0]).join('').slice(0, 2))}</i>`) : `<i class="cf ${size}" style="background-position:${facePos(p.look)}"></i>`);
export const faceOf = face;

/** Make a tournament of it that the rest of the game can play: who's in it, and what they shoot. */
function ready() {
  const { T } = C;
  if (!T || T.who) return T;
  const riv = W.rivals(C);
  T.who = T.ids.map((id) => {
    const p = W.byId(C, id);
    const L = lookOf(p.look);
    return { id, name: p.n, short: p.n.split(' ').pop(), wear: L.wear, build: L.build, face: L.face, p };
  });
  T.draw = (holes) => W.cardsFor(C, T, holes);
  const h = riv.findIndex((q) => q.p.id === T.ids[T.partner]);
  T.rival = h < 0 ? 0 : h === 0 ? 1 : 0.7;
  T.fame = Math.min(0.9, W.legacy(W.you(C)) / 160 + (W.you(C).w < 30 ? 0.2 : 0));
  return T;
}
const save = () => {
  if (!W.saveCareer(C)) api.toast('This browser is out of room to save');
  try {
    localStorage.setItem('pureSwing.careerNow', inShort()); // (for the menu, which needn't load any of this to say it)
  } catch {
    /* it says so above */
  }
};

// ── Opening and closing ──
export function open(a, at) {
  api = a;
  C ||= W.loadCareer();
  build();
  if (at) page = at;
  else if (C?.T) page = 'event';
  else if (page === 'event') page = 'home';
  $('career').classList.remove('hidden');
  document.body.classList.add('in-career');
  draw();
}
export function close() {
  $('career')?.classList.add('hidden');
  document.body.classList.remove('in-career');
}
function build() {
  if ($('career')) return;
  const st = document.createElement('style');
  st.textContent = CSS + Line.CSS + Climb.CSS;
  document.head.append(st);
  const el = document.createElement('div');
  el.id = 'career';
  el.className = 'hidden';
  el.innerHTML = '<header id="crTop"></header><main id="crBody"></main><nav id="crTabs" role="tablist"></nav><div id="crCard" class="hidden"></div>';
  document.body.append(el);
  el.addEventListener('click', tap);
  el.addEventListener('change', (e) => {
    if (e.target.dataset.set === 'see') C.see = e.target.value;
    if (e.target.dataset.set === 'level') C.level = e.target.value;
    if (e.target.dataset.set === 'holes') C.holes = +e.target.value;
    if (C) {
      if (C.T && e.target.dataset.set === 'see') C.T.see = C.see;
      save();
    }
  });
  window.addEventListener('keydown', (e) => e.key === 'Escape' && !$('crCard').classList.contains('hidden') && card(null));
}
function draw(keep) {
  const body = $('crBody');
  const at = body.scrollTop;
  const shown = !C ? (sub.told ? 'new' : 'how') : page === 'how' ? 'how' : say ? say.kind : C.T && page === 'event' ? 'event' : page === 'event' ? 'home' : page;
  $('career').dataset.page = shown;
  top();
  best = 0;
  body.innerHTML = PAGES[shown]();
  body.scrollTop = keep ? at : 0;
  AFTER[shown]?.();
  paintCups(body, cupAt);
}
function top() {
  const me = C && W.you(C);
  $('crTop').innerHTML = `<button class="cr-x" data-do="out" aria-label="Main Menu">${ico('<path d="m15 6-6 6 6 6"/>')}</button>${
    me ? `${mark(TOURS[me.t].mark, 38)}<button class="cr-id" data-do="name" title="Change your name"><b>${esc(me.n)}</b><small>${TOURS[me.t].name} · ${C.year}, Week ${Math.min(C.week, WEEKS)} · Age ${W.ageOf(C, me)}</small></button><div class="cr-sum"><span><small>Bank</small><b>${money(C.bank)}</b></span><span class="${C.ap ? 'lit' : ''}"><small>Skill Points</small><b>${C.ap}</b></span></div>` : '<div class="cr-id"><b>Career</b></div>'
  }<button class="cr-x cr-note-on" data-do="music" aria-pressed="${!!api.music?.()}" aria-label="Music" title="Music">${ico('<path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.500"/><circle cx="17.500" cy="16" r="2.500"/><path class="off" d="M3 3l18 18"/>')}</button>${''
  }`;
  const on = C && !say;
  $('crTabs').innerHTML = on ? Object.entries(TABS).map(([k, [n, i]]) => `<button role="tab" data-tab="${k}" aria-selected="${k === page || (k === 'home' && page === 'event') || (page === 'stats' && k === (sub.from || 'golfer'))}">${i}<span>${n}</span>${k === 'golfer' && C.ap >= 5 ? '<i></i>' : ''}</button>`).join('') : '';
}
const bar = (v, more = 0, c = '') => `<span class="cr-bar ${c}"><i style="width:${Math.min(100, v)}%"></i>${more > 0 ? `<i class="more" style="left:${Math.min(100, v)}%;width:${Math.min(100 - v, more)}%"></i>` : ''}</span>`;
const row = (p, cells, more = '') => `<tr data-who="${p.id}" class="${p.id === 0 ? 'you' : ''}">${cells.map((c) => `<td>${c}</td>`).join('')}</tr>${more}`;
const heat = (p) => ({ hot: '<em class="hot" title="On a hot streak">Hot</em>', cold: '<em class="cold" title="On a cold streak">Cold</em>' })[W.hot(p)] || '';
/** How far up he's got: the number, a bar of it next to the best there's ever been, and what he's gained this year. */
const great = (p) => {
  const v = W.legacy(p);
  const [, name, c] = tierOf(v);
  const up = p.gone ? 0 : v - (p.g0 || 0);
  return `<span class="cr-climb" style="--t:${c};--k:${Math.min(100, (100 * v) / (best ||= Math.max(1, W.legacy(W.greatest(C)[0])))).toFixed(1)}%" title="${name}"><b>${v}</b>${up > 0 ? `<i>+${up}</i>` : ''}<u></u></span>`;
};
let best = 0; // (the best there's ever been's: worked out once a page)
const tiers = () => `<div class="cr-tiers">${TIERS.map(([v, n, c]) => `<span style="--t:${c}"><b>${n}</b>${v}+</span>`).join('')}</div>`;
/** One of the long stories: who it's about, how it stands between them, and how it's gone. */
const tale = (b, big = false) => `<div class="cr-tale ${big ? 'big' : ''}"><div class="vs"><span data-who="${b.a.id}">${face(b.a, big ? 'big' : 'mid')}<b>${b.a.id ? esc(b.a.n) : 'You'}</b><small>${W.ageOf(C, b.a)} · ${b.a.w < 999 ? `World No. ${b.a.w}` : 'Unranked'}</small></span>${b.b ? `<em>${b.goat ? `${b.goat[0]}<i>of</i>${b.goat[1]}<small>Greatness</small>` : b.score ? `${b.score[0]}–${b.score[1]}<small>Finished ahead</small>` : 'v'}</em><span data-who="${b.b.id}">${face(b.b, big ? 'big' : 'mid')}<b>${esc(b.b.n)}</b><small>${b.b.gone ? `Retired ${b.b.gone}` : `${W.ageOf(C, b.b)} · ${b.b.w < 999 ? `World No. ${b.b.w}` : 'Unranked'}`}</small></span>` : ''}</div>
  <div class="say"><h3>${esc(b.title)}</h3><p>${esc(b.text)}</p>${b.beats.length && big ? `<ul>${b.beats.slice(0, 4).map(([y, w, t]) => `<li><small>Week ${w}${y !== C.year ? `, ${y}` : ''}</small>${esc(t)}</li>`).join('')}</ul>` : ''}</div></div>`;
const talker = (h) => `<div class="cr-head"${h.who != null ? ` data-who="${h.who}"` : ''}><i style="--c:${h.c}">${h.n.split(' ').map((q) => q[0]).join('')}</i><div><p>“${esc(h.say)}”</p><small><b>${h.n}</b> · ${h.r}</small></div></div>`;
const news = (n) => `<li class="${n.me ? 'me' : ''}"${n.who != null ? ` data-who="${n.who}"` : ''}><small>${n.w ? `Week ${n.w}` : 'Before'}${n.y !== C.year ? `, ${n.y}` : ''}</small>${esc(n.s)}</li>`;
const places = (e) => PLACES[e.place].name;

/** Who wants to sponsor you. */
const deal = (o) => `${money(o.start)} a start · ${money(o.win)} a win`;
const offers = () => (C.offers?.length ? `<h4>Sponsors Calling</h4>${C.spon ? `<p class="cr-note">You wear ${SPONSORS[C.spon.id].name} now (${deal(C.spon)}). Signing with somebody else ends that.</p>` : ''}${C.offers.map((o) => {
  const S = SPONSORS[o.id];
  return `<div class="cr-spon">${logoSVG(S.logo, 46, '#f2f2ee')}<span><b>${S.name}</b><small>${S.says}</small><small>${deal(o)} · ${o.years} year${o.years > 1 ? 's' : ''}${S.brand ? ' · 25% off their gear' : ''}</small></span><button data-sign="${o.id}">Sign</button></div>`;
}).join('')}` : '');

/** Somebody's figures, all of them: this season or his whole career, and each year of it. */
function figures(p) {
  const me = p.id === 0;
  const k = sub.stats === 'K' || p.gone || (!p.S.x && p.K.x) ? 'K' : 'S';
  const o = p[k];
  const list = C.P.filter((q) => q.t === p.t);
  const say = (v) => (v == null ? '–' : v);
  return `<div class="cr-me">${face(p, 'big')}<div><h2>${esc(p.n)} ${p.gone || me ? '' : heat(p)}</h2><small>${esc(p.h)}</small><small>${p.gone ? `Retired ${p.gone}` : `Age ${W.ageOf(C, p)} · ${TOURS[p.t].name}${p.w < 999 ? ` · World No. ${p.w}` : ''}`}</small><small>${TYPES[p.type].name} · Overall ${Math.round(W.overall(p.s))}${p.t === 'am' ? '' : me ? (C.spon ? ` · Wears ${SPONSORS[C.spon.id].name}` : '') : ` · Wears ${wears(p)}`}</small></div></div>
    ${p.gone ? '' : `<div class="cr-seg">${[['S', 'This Season'], ['K', 'Career']].map(([v, n]) => `<button data-sub="stats:${v}" aria-pressed="${k === v}">${n}</button>`).join('')}</div>`}
    <div class="cr-cols"><section><h4>${k === 'S' ? 'This Season' : 'Career'}</h4>
    ${o.x ? `<div class="cr-figs">${STATS.map((st) => {
      const v = st.of(o.x);
      const L = p.gone ? [] : leaders(list, st, k);
      const at = L.findIndex((q) => q[0] === p);
      return `<div><span>${st.name}</span><b>${v == null ? '–' : st.as(v)}</b>${p.gone ? '' : `<small>${at < 0 || L.length < 5 ? '' : nth(at + 1)}</small>`}${bar(at < 0 ? 0 : 100 - (100 * at) / Math.max(1, L.length - 1), 0, at < 0 ? '' : at < L.length * 0.25 ? 'high' : at < L.length * 0.7 ? 'mid' : 'low')}</div>`;
    }).join('')}</div>${p.gone ? '' : `<p class="cr-note">Places are among everybody on the ${TOURS[p.t].name} who’s played enough${k === 'K' ? ', over their whole careers' : ''}.</p>`}` : '<p class="cr-note">Nothing yet: he hasn’t played a round.</p>'.replace('he hasn’t', me ? 'you haven’t' : 'he hasn’t')}</section>
    <section><h4>The Count</h4><div class="cr-grid">${[...COUNTS.map(([n, c]) => [n, plain(o.x, c)]), ['Starts', o.st], ['Cuts Made', o.cut], ['Top 10s', o.t10], ['Meridian Wins', o.w], ['Majors', o.mj], ['Prize Money', money(o.money)], ...(k === 'K' ? [['Foundry Wins', p.K.mw], ['Best World Rank', say(p.K.hi || null)], ['Weeks at No. 1', p.K.no1], ['Greatness', W.legacy(p)]] : [])].map(([n, v]) => `<div><small>${n}</small><b>${v}</b></div>`).join('')}</div>
    ${p.Y?.length ? `<h4>Season by Season</h4><div class="cr-wide"><table class="cr-table"><thead><tr>${['Year', 'Tour', 'Starts', 'Wins', 'Top 10s', 'Average', 'List', 'Money'].map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${p.Y.slice().reverse().map(([y, t, st, w, t10, m, at, avg]) => `<tr><td>${y}</td><td>${TOURS[t].short}</td><td>${st}</td><td>${w}</td><td>${t10}</td><td>${avg ? avg.toFixed(2) : '–'}</td><td>${nth(at)}</td><td>${m ? money(m) : '–'}</td></tr>`).join('')}</tbody></table></div>` : ''}</section></div>`;
}
/** Whose name is on his hat. */
const wears = (p) => (Object.values(SPONSORS).find((S) => S.logo === lookOf(p.look).wear.logo) || BRANDS.plain).name;

// ── The pages ──
/** How hard the golf is. */
const HARD = { realism: ['Realism', 'Very hard at 18, and meant to be. The swing gets easier as your golfer gets better.'], expert: ['Expert', 'Every fault counts, all career long.'], hard: ['Hard', 'A little help.'], medium: ['Medium', 'Some help on mis-hits.'], easy: ['Easy', 'Close is good enough.'], beginner: ['Beginner', 'Almost anything works.'] };
const skillName = (k) => (SKILLS.find((s) => s.id === k) || { name: 'Stamina' }).name;
const addsOf = (i) => Object.entries(i.add).map(([k, v]) => `<span>${skillName(k)} <b>+${v}</b></span>`).join('') || '<span>Nothing but looks</span>';
/** A tournament's trophy: in real metal (see cups.js), or a plain drawing of it where it's small. spin: turning, to be held. */
const PLACE_OFF = ['cider', 'skellan', 'kitsune', 'alpine', 'tern', 'loon'];
/** What winning it's worth to your name: out of five. */
const stars = (e) => `<span class="cr-stars" title="Prestige: ${e.stars} of 5"><small>Prestige</small><i>${Array.from({ length: 5 }, (_, i) => `<u class="${i < e.stars ? 'on' : ''}"></u>`).join('')}</i></span>`;
/** You and him, stood in front of it all. (Each is cut out once, and kept till he changes his shirt.) */
const cuts = new Map();
function cutOf(p, size) {
  const c = p ? null : [C.on, C.spon?.id, C.zip, C.wear, C.build];
  const key = p ? `${p.look}/${size}` : JSON.stringify([c, size]);
  if (!cuts.has(key)) {
    if (cuts.size > 6) cuts.clear();
    const L = p && lookOf(p.look);
    const o = api.cutout?.('bust', size, Math.round(size * 1.15), L?.wear, L?.build);
    if (!o) return null;
    cuts.set(key, o);
  }
  return cuts.get(key);
}
const trophy = (e, size = 90, dim = false, spin = false) => (size < 56 && hasDrawing(e) ? drawn(e, size, dim) : `<canvas class="trophy${dim ? ' dim' : ''}" data-cup="${e.id}" data-px="${size}" ${spin ? 'data-spin="1"' : ''} style="width:${size}px;height:${size}px" aria-hidden="true"></canvas>`);
/** A picture of something from the store: clubs and balls are drawn (see paintItems), what's worn was photographed. */
const picOf = (i) => {
  const k = WORN.indexOf(i);
  return `<div class="pic">${k < 0 ? `<canvas data-item="${i.id}"></canvas>` : `<i style="background-position:${((k % ACROSS) / (ACROSS - 1)) * 100}% ${(Math.floor(k / ACROSS) / (Math.ceil(WORN.length / ACROSS) - 1)) * 100}%"></i>`}</div>`;
};
const makerOf = (i) => `<em style="--b:${BRANDS[i.brand].tint}">${i.brand !== 'plain' ? logoSVG(BRANDS[i.brand].logo, 15, 'currentColor', '#16271e') : ''}${BRANDS[i.brand].name}</em>`;
const SLOT1 = { driver: 'driver', woods: 'set of woods', irons: 'set of irons', putter: 'putter', ball: 'ball', glove: 'glove', shoes: 'pair of shoes', top: 'top', hat: 'hat', slacks: 'pair of slacks' };
/** Are you sure? What it costs, and what it does for you next to what you've got. */
function askBuy(i) {
  const now = inBag(C, i.slot);
  const cost = priceOf(C, i);
  const keys = [...new Set([...Object.keys(i.add), ...Object.keys(now.add)])];
  card(`<div class="cr-ask">${picOf(i)}${makerOf(i)}<h2>Buy the ${esc(i.name)}?</h2>
    <div class="cr-vs">${keys.map((k) => {
      const d = (i.add[k] || 0) - (now.add[k] || 0);
      return `<div><span>${skillName(k)}</span><b class="${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d) || 'Same'}</b></div>`;
    }).join('') || '<p class="cr-note">It won’t change your game, only how you look.</p>'}</div>
    ${keys.length ? `<p class="cr-note">That’s next to what you use now: ${esc(now.name)}. It stays in your locker.</p>` : ''}
    <div class="cr-sums"><div><small>In the Bank</small><b>${money(C.bank)}</b></div><div><small>Price</small><b>${money(cost)}</b></div><div><small>Left</small><b>${money(C.bank - cost)}</b></div></div>
    <div class="cr-acts"><button class="main" data-buy="${i.id}">Buy It</button><button data-do="shut">Not Now</button></div></div>`);
  paintItems($('crCard'));
}
/** What you own for one part of your outfit, to choose from. */
function locker(slot) {
  card(`<h2>${SLOTS[slot]}</h2><p class="cr-note">Pick the ${SLOT1[slot]} to use.</p><div class="cr-pick">${ITEMS.filter((i) => i.slot === slot && owns(C, i)).map((i) => `<button data-use="${i.id}" aria-pressed="${inBag(C, slot) === i}">${picOf(i)}<span>${makerOf(i)}<b>${esc(i.name)}</b><small class="adds">${addsOf(i)}</small></span></button>`).join('')}</div>
    ${slot === 'top' && inBag(C, slot).look.wear?.top === 'Quarter Zip' ? `<div class="cr-acts"><button data-zip="1">${C.zip === 'open' ? 'Zip It Up' : 'Wear It Open, Over a Polo'}</button></div>` : ''}<button class="cr-full" data-sub="store:${slot}">Shop for More</button>`);
  paintItems($('crCard'));
}
let pick = { type: 'allround', level: 'realism', holes: 9, first: '', last: '', home: '' };
const nameBoxes = (first, last, home) => `<label>First Name<input id="crName" maxlength="16" autocomplete="off" value="${esc(first)}"></label><label>Last Name<input id="crLast" maxlength="18" autocomplete="off" value="${esc(last)}"></label><label class="wide">Hometown<input id="crHome" maxlength="30" autocomplete="off" placeholder="City, State" value="${esc(home)}"></label>`;
/** Choosing your face. L: { wear, build }, changed as you tap. */
let L = null;
const SHORT = { face: 'Face', nose: 'Nose' };
/** What you look like now (starting out: as your golfer does outside the career). */
const asIs = () => (C?.wear ? C : (L.from ||= { ...api.looks(), ...(C?.build ? { build: C.build } : {}) }));
const nowOf = (id) => (id === 'build' ? asIs().build : asIs().wear[id]);
const triedOf = (id) => (id === 'build' ? L.build : L.wear[id]);
const lookParts = () => {
  const { pieces, builds } = api.looksLike();
  return [...pieces.map((p) => ({ id: p.id, name: SHORT[p.id] || p.name, list: p.choices ? p.choices.map((n) => [n]) : Object.entries(p.colors) })), { id: 'build', name: 'Build', list: builds.map((n) => [n]) }];
};
const changedLook = () => lookParts().filter((p) => (triedOf(p.id) ?? p.list[0][0]) !== (nowOf(p.id) ?? p.list[0][0]));
const facesPair = () => !C ? `<div class="cr-pair one"><figure class="new"><img id="crFace" alt="Your golfer" src="${L.pic ||= api.portrait(L)}"></figure></div>` : `<div class="cr-pair"><figure><img alt="You now" src="${L.was ||= api.portrait({ wear: asIs().wear, build: asIs().build })}"><figcaption>Current</figcaption></figure><figure class="${changedLook().length ? 'new' : 'same'}"><img id="crFace" alt="What you're trying" src="${L.pic ||= api.portrait(L)}"><figcaption>${changedLook().length ? 'Trying' : 'No Changes Yet'}</figcaption></figure></div>`;
const lookRows = () => {
  const n = changedLook().length;
  return `<div class="cr-looks"><div>${facesPair()}<div class="cr-try"><button data-look="any">Surprise Me</button><button data-look="back" ${n ? '' : 'disabled'}>${C ? 'Back to Current' : 'Start Again'}</button></div></div><div class="cr-rows">${lookParts().map((p) => {
    const was = nowOf(p.id) ?? p.list[0][0];
    const on = triedOf(p.id) ?? p.list[0][0];
    return `<div class="cr-lk"><small>${p.name} <b>${on}</b>${on === was ? '<i>' + (C ? 'Current' : '') + '</i>' : `<button data-look="${p.id}:${was}" class="undo">Back to ${was}</button>`}</small><div role="radiogroup" aria-label="${p.name}">${p.list.map(([v, c]) => `<button data-look="${p.id}:${v}" role="radio" aria-checked="${v === on}" class="${c ? 'dot' : ''} ${C && v === was ? 'was' : ''}" ${c ? `style="--c:${c}" aria-label="${v}"` : ''} title="${v}${v === was ? ' (current)' : ''}">${c ? '' : v}</button>`).join('')}</div></div>`;
  }).join('')}</div></div>`;
};
const lookActs = () => `<button class="main" data-do="looksure" ${changedLook().length ? '' : 'disabled'}>Save</button><button data-do="shut">Cancel</button>`;
function lookTap(d) {
  const set = (id, v) => (id === 'build' ? (L.build = v) : (L.wear[id] = v));
  if (d.look === 'any') for (const p of lookParts()) set(p.id, p.list[Math.floor(Math.random() * p.list.length)][0]);
  else if (d.look === 'back') Object.assign(L, { wear: { ...asIs().wear }, build: asIs().build });
  else set(...d.look.split(':'));
  L.pic = '';
  const box = document.querySelector('#career .cr-looks');
  const at = box.parentElement.scrollTop;
  const next = document.createElement('div');
  next.innerHTML = lookRows();
  box.replaceWith(next.firstElementChild);
  if (C) document.querySelector('#career .cr-lookacts').innerHTML = lookActs();
  document.querySelector('#career .cr-looks').parentElement.scrollTop = at;
}
function askLook(again) {
  if (again !== true || !L) {
    L = {};
    Object.assign(L, { wear: { ...asIs().wear }, build: asIs().build });
  }
  L.was = '';
  card(`<div class="cr-facepage"><h2>Your Face</h2><p class="cr-note">Try anything. Nothing changes until you save it, and a dotted ring marks what you have now.</p>${lookRows()}<div class="cr-acts cr-lookacts">${lookActs()}</div></div>`);
}
/** Are you sure? Him as he is, and as he'd be. */
function askLooked() {
  const list = changedLook();
  if (!list.length) return card(null);
  card(`<div class="cr-facepage sure"><h2>Save This New Look?</h2>${facesPair()}<ul>${list.map((p) => `<li>${p.name}: ${nowOf(p.id) ?? p.list[0][0]} to <b>${triedOf(p.id)}</b></li>`).join('')}</ul><p class="cr-note">It’s how you’ll look everywhere from now on. You can change it again any time.</p>
    <div class="cr-acts"><button class="main" data-do="looked">Yes, Save It</button><button data-do="lookmore">Keep Trying</button><button data-do="shut">Cancel, Keep My Current Look</button></div></div>`);
}
const typed = (id) => ($(id)?.value || '').trim().replace(/\s+/g, ' ');
/** Your name and hometown, to put right. */
function askName() {
  const me = W.you(C);
  const [first, ...rest] = me.n.split(' ');
  card(`<h2>Your Name</h2><div class="cr-two" style="margin-top:14px">${nameBoxes(first, rest.join(' '), me.h)}</div><p class="cr-note">It changes everywhere: leaderboards, trophies, the record books and old news.</p><div class="cr-acts"><button class="main" data-do="named">Save</button><button data-do="shut">Cancel</button></div>`);
}
/** Are you sure you want to go on? Said with what you'd be passing up. */
const DART = ico('<path d="M5 12h14M13 6l6 6-6 6"/>');
function askWeek(to) {
  const pass = Line.missed(C, to);
  const end = to > WEEKS;
  const n = to - C.week;
  const rested = Math.min(100, Math.round(C.energy + n * (24 + W.you(C).s[10] * 0.12)));
  card(`<div class="cr-go2"><h2>${end ? `Finish the ${C.year} Season?` : n > 1 ? `Skip ${n} Weeks?` : 'Move On a Week?'}</h2>
    <div class="from"><span><small>Now</small><b>Week ${C.week}</b></span>${DART}<span><small>Next</small><b>${end ? C.year + 1 : `Week ${to}`}</b></span></div>
    ${Line.season(C, { to: Math.min(to, WEEKS) })}
    ${pass.length ? `<div class="pass"><b>You’ll miss ${pass.length === 1 ? 'a tournament you could play' : `${pass.length} tournaments you could play`}</b>${pass.map((e) => `<div>${esc(e.name)} <small>Week ${e.w}${e.big === 'major' ? ' · Major' : ''}</small></div>`).join('')}</div>` : '<p>There’s nothing for you to play before then.</p>'}
    <p class="cr-note">${end ? 'Cards are handed out, and everybody’s a year older.' : `You rest: energy ${Math.round(C.energy)} to ${rested}.`} You can’t go back.</p>
    <div class="cr-acts"><button ${pass.length ? '' : 'class="main"'} data-do="go" data-to="${to}">${end ? 'Yes, Finish the Season' : `Yes, Go to Week ${to}`}</button><button ${pass.length ? 'class="main"' : ''} data-do="shut">Stay in Week ${C.week}</button></div></div>`);
}
/** Have it all played for you? */
function askAuto(e, n) {
  card(`<div class="cr-go2"><h2>${e ? `Simulate All of ${esc(the(e.name))}?` : 'Simulate the Rest of It?'}</h2><p>${e ? 'Every round is played for you' : 'Every hole that’s left is played for you'}, and then it’s on to week ${C.week + 1}. You can’t go back and play it.</p>
    <div class="cr-acts"><button data-do="auto" data-to="${e ? e.id : n}">Yes, Simulate It</button><button class="main" data-do="shut">${e ? 'Not Now' : 'Keep Playing'}</button></div></div>`);
}
/** The week turning over, for all to see: from, to, and what went on. A tap moves it along. */
async function turnWeek(from, year) {
  if (C.week > WEEKS || C.done) return;
  const el = document.createElement('div');
  el.className = 'cr-turn';
  const won = C.news.filter((q) => q.y === year && q.w === C.week - 1 && q.big)[0];
  const e = W.thisWeek(C).find((q) => !W.barred(C, q));
  el.innerHTML = `<p>${C.year} Season</p><h1>Week ${from}</h1>${Line.season(C, { to: from })}<p>${won ? esc(won.s) : ''}</p><p><b>${e ? `This week: ${esc(e.name)}` : 'Nothing for you to play this week'}</b></p>`;
  $('career').append(el);
  let hurry;
  const tapped = new Promise((ok) => (hurry = ok));
  el.addEventListener('click', (q) => (q.stopPropagation(), hurry()));
  const wait = (ms) => Promise.race([tapped, new Promise((ok) => setTimeout(ok, ms))]);
  await wait(500);
  const there = document.createElement('div');
  there.innerHTML = Line.season(C);
  el.querySelector('h1').textContent = `Week ${C.week}`;
  el.querySelector('.tl-row').style.setProperty('--done', `${((C.week - 0.5) / WEEKS) * 100}%`);
  const now = el.querySelectorAll('.tl-row > div');
  there.querySelectorAll('.tl-row > div').forEach((d, i) => now[i].replaceWith(d));
  await wait(1700);
  el.classList.add('out');
  setTimeout(() => {
    el.remove();
    if ($('career').dataset.page === 'home') greet();
  }, 260);
}
const HOW = [
  ['<path d="M6 21V4l11 4-11 4"/>', 'Start at 18', `You’re an amateur with a borrowed bag. A season is ${WEEKS} weeks: each week, play a tournament, simulate it, or rest.`],
  ['<path d="M4 20h4v-5h4v-5h4V5h4"/>', 'Climb Three Tours', 'Amateur Circuit, then the Foundry Tour, then one of 150 cards on the Meridian Tour. Finish low and you can lose your card.'],
  ['<path d="M12 3l2.700 5.700 6.300.9-4.600 4.400 1.100 6.200L12 17.300 6.500 20.200l1.100-6.200L3 9.600l6.300-.9z"/>', 'Earn Your Skills', 'Good golf earns skill points: rounds under par, high finishes, wins. They come slowly, so choose well.'],
  ['<path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2"/>', 'Buy Better Gear', 'Prize money and sponsors pay for clubs, balls and clothes. You’ll see them on your golfer and in your swing.'],
  ['<circle cx="8" cy="9" r="3.500"/><circle cx="17" cy="9" r="3"/><path d="M2 20c.5-4 3-6 6-6s5.500 2 6 6M15.500 14.200c3.500-.6 6 1.800 6.500 5.800"/>', 'Beat Your Rivals', 'About 300 golfers live through their own careers around you. Some you’ll keep meeting on Sunday.'],
  ['<path d="M8 4h8c0 6-1 9-4 10-3-1-4-4-4-10zM8 6H5c0 3 1 5 4 5M16 6h3c0 3-1 5-4 5M12 14v4M8.500 20h7"/>', 'Chase the Greatest', 'Four majors, a trophy room and a list of the best ever. Your body slows in your thirties, so get going.'],
];
const PAGES = {
  how: () => `<div class="cr-new"><div class="cr-hero">${mark('am', 56)}${mark('foundry', 56)}${mark('meridian', 56)}<h1>A Career in Golf</h1><p>One golfer, from first tournament to last. Here’s how it works.</p></div>
    <div class="cr-how">${HOW.map(([d, n, s]) => `<div>${ico(d)}<b>${n}</b><p>${s}</p></div>`).join('')}</div>
    <p class="cr-note">Short on time? You can simulate any hole, round or tournament, and everything saves by itself.</p>
    <button class="cr-go" data-do="told">${C ? 'Got It' : 'Create Your Golfer'}</button></div>`,
  new: () => `<div class="cr-new"><div class="cr-hero">${mark('am', 56)}${mark('foundry', 56)}${mark('meridian', 56)}<h1>Who Are You?</h1><p>You’re 18, with a borrowed bag and a name nobody knows.</p></div>
    <div class="cr-two">${nameBoxes(pick.first, pick.last, pick.home)}</div>
    <h4>What Do You Look Like?</h4>${((L ||= { ...api.looks(), wear: { ...api.looks().wear } }), lookRows())}
    <h4>What Are You Good At?</h4><div class="cr-types">${Object.entries(TYPES).map(([k, t]) => `<button data-type="${k}" aria-pressed="${pick.type === k}"><b>${t.name}</b><small>${t.says.replace('If he’s on the green, he’s holing it', 'On the green, it’s going in').replace(/his/g, 'your')}</small></button>`).join('')}</div>
    <h4>How Hard?</h4><div class="cr-types cr-hard">${Object.entries(HARD).map(([k, [n, s]]) => `<button data-hard="${k}" aria-pressed="${pick.level === k}" class="${k}"><b>${n}${k === 'realism' ? ' <em>Recommended</em>' : ''}</b><small>${s}</small></button>`).join('')}</div>
    <h4>A Round Is</h4><div class="cr-seg">${[9, 18].map((n) => `<button data-holes="${n}" aria-pressed="${pick.holes === n}">${n} Holes</button>`).join('')}</div>
    <p class="cr-note">You can simulate any hole, round or tournament. You start in the clothes an 18-year-old can afford.</p>
    <button class="cr-go" data-do="start">Start the Career</button></div>`,

  home: () => {
    const me = W.you(C);
    if (C.done) return done();
    const now = W.thisWeek(C);
    const mine = now.filter((e) => !W.barred(C, e));
    const rest = now.filter((e) => W.barred(C, e));
    const R = W.rating(C);
    const last = C.log[0];
    const stories = bigStories(C);
    const wait = Object.values(EVENTS).flat().filter((e) => e.w > C.week && !W.barred(C, e)).sort((a, b) => a.w - b.w)[0];
    const S = scene(C);
    const ch = chapter(C);
    const h = S.riv;
    const main = mine[0];
    const at = main?.place || S.shut?.place || PLACE_OFF[C.week % PLACE_OFF.length];
    return `<div class="cr-cover ${main?.tone || ''}" style="--pic:url(${photo(at, main?.big ? 1 : 1 + (C.week % 3))})"><div class="duel${h ? '' : ' alone'}" id="crDuel">${h ? `<div class="tag you"><b>${esc(me.n.split(' ').pop())}</b><small>${me.w < 999 ? `World No. ${me.w}` : 'Unranked'}</small></div><div class="tag him" data-who="${h.p.id}"><b>${esc(h.p.n.split(' ').pop())}</b><small>${h.p.w < 999 ? `World No. ${h.p.w}` : 'Unranked'} · ${h.w}–${h.l}</small></div>` : ''}</div>
      <div class="say"><p class="ch">Your Story<b>${ch.name}</b></p><h1>${esc(S.head)}</h1><p class="tell">${esc(S.text)}</p>${h ? `<p class="jab" data-who="${h.p.id}">${esc(taunt(C, h))} <small>${esc(h.p.n)}</small></p>` : ''}
      ${main ? `<div class="bill" data-ev="${main.id}">${trophy(main, 62)}<span><em>${main.label}${W.invited(C, main) ? ' · Invited' : ''} · Week ${C.week}</em><b>${esc(main.name)}</b><small>${places(main)} · ${TOURS[main.t].rounds} rounds${purseOf(main) ? ` · ${money(purseOf(main) * moneyShare(1))} to win` : ''}</small></span>${stars(main)}</div>
      <div class="cr-acts"><button class="main" data-enter="${main.id}">Play</button><button data-auto="${main.id}">Simulate It</button><button data-do="rest">Rest This Week</button></div>` : `<div class="cr-acts"><button class="main" data-do="rest">${C.week >= WEEKS ? 'Finish the Season' : `On to Week ${C.week + 1}`}</button>${wait && wait.w > C.week + 1 ? `<button data-do="skip">Skip to Week ${wait.w}: ${esc(wait.name)}</button>` : !wait && C.week < WEEKS ? '<button data-do="skip">Finish the Season</button>' : ''}</div>`}
      </div></div>
      ${Line.season(C)}${Climb.climb(C, face)}<div class="cr-cols"><section>
      <div class="cr-stats five"><div><small>Overall</small><b>${Math.round(R.base)}${R.gear >= 0.5 ? `<i>+${Math.round(R.gear)}</i>` : ''}</b></div><div><small>World</small><b>${me.w < 999 ? nth(me.w) : '–'}</b></div><div data-sub="ranks:pg" data-go="ranks"><small>Prestige</small><b>${W.prestige(me)}</b></div><div><small>${TOURS[me.t].short} List</small><b>${me.S.pts || me.S.st ? nth(W.placeIn(C, me)) : '–'}</b></div><div><small>Wins</small><b>${me.K.w + me.K.mw + me.K.aw}</b></div></div>
      <div class="cr-week"><h2>Week ${C.week} <small>of ${WEEKS}, ${C.year}</small></h2><div class="cr-en"><small>Energy</small>${bar(C.energy, 0, C.energy < 35 ? 'low' : C.energy < 60 ? 'mid' : 'high')}<b>${Math.round(C.energy)}</b></div></div>
      ${main ? `<p class="cr-note${C.energy < 45 ? ' warn' : ''}">${esc(main.name)} takes ${W.toll(C, main)} energy.${C.energy < 45 ? ' You’re tired, and your skills drop until you rest.' : ''} This place asks for ${W.asksFor(main.place).map(skillName).join(' and ')}.</p>` : ''}
      ${mine.slice(1).map((e) => ticket(e)).join('')}
      ${rest.length ? `<h4>Also This Week</h4>${rest.map((e) => `<div class="cr-also" data-ev="${e.id}">${trophy(e, 34)}<span><b>${esc(e.name)}</b><small>${TOURS[e.t].name}${e.t === 'tour' ? ` · ${e.label}` : ''}</small></span><small>${W.barred(C, e)}</small></div>`).join('')}` : ''}
      <h4>Your Story</h4><p class="cr-line"><b>${ch.name}</b> ${ch.line}</p>
      </section><section>
      ${(C.mail || []).some((m) => m.y === C.year) ? `<h4>Your Mail</h4>${C.mail.filter((m) => m.y === C.year).slice(0, 4).map((m) => `<div class="cr-also" data-mail="${m.at}">${trophy(eventAt(m.ev), 34, !m.yes)}<span><b>${esc(eventAt(m.ev).name)}</b><small>Week ${eventAt(m.ev).w}</small></span><small class="${m.yes ? 'won' : ''}">${m.yes ? 'You’re in' : 'Sorry'}</small></div>`).join('')}` : ''}
      ${stories[0] ? `<h4>The Big Story</h4>${tale(stories[0])}${talker(heads(C)[C.week % 3])}<button class="cr-full" data-tab="news">All the News and Talk</button>` : ''}
      ${last ? `<h4>Last Time Out</h4><div class="cr-also" data-ev="${last.ev}">${trophy(eventAt(last.ev), 34)}<span><b>${esc(last.name)}</b><small>${last.out ? 'Missed the cut' : `${last.tied ? 'T' : ''}${nth(last.place)} · ${toPar(last.total)}`}</small></span><small>${last.money ? money(last.money) : last.credit ? `${money(last.credit)} store credit` : ''}</small></div>` : ''}
      ${offers()}
      <h4>News</h4><ul class="cr-news">${C.news.slice(0, 5).map(news).join('')}</ul></section></div>`;
  },

  news: () => {
    const [first, ...more] = bigStories(C);
    const talk = heads(C);
    const list = C.news.filter((n) => (sub.news === 'me' ? n.me || n.who === 0 : sub.news === 'big' ? n.big : true)).slice(0, 40);
    return `<button class="cr-back" data-tab="home">${ico('<path d="m15 6-6 6 6 6"/>')}This Week</button><div class="cr-cols"><section>
      ${first ? `<h4>The Big Story</h4>${tale(first, true)}` : ''}
      ${more.length ? `<h4>Also Worth Following</h4>${more.map((b) => tale(b)).join('')}` : ''}
      ${oneCard()}
      </section><section>
      <h4>What They’re Saying</h4>${talk.map(talker).join('')}
      ${talk[0].ev ? `<h4>Who They Fancy for ${esc(the(talk[0].ev.name))}</h4><div class="cr-tips">${talk.map((h) => `<div${h.pick ? ` data-who="${h.pick.id}"` : ''}><small>${h.n.split(' ')[0]}</small>${h.pick ? face(h.pick, 'mid') : ''}<b>${h.pick ? (h.pick.id ? esc(h.pick.n) : 'You') : '–'}</b><small>${h.of ? `${h.right} right of ${h.of}` : 'First go'}</small></div>`).join('')}</div>` : ''}
      <h4>Talking Points</h4><div class="cr-talk">${buzz(C).slice(0, 7).map((q) => `<div data-who="${q.who}">${face(W.byId(C, q.who))}<span><b>${esc(q.h)}</b>${esc(q.s)}</span></div>`).join('')}</div>
      <h4>Headlines</h4><div class="cr-seg small">${[['all', 'Everything'], ['big', 'Big News'], ['me', 'You']].map(([v, n]) => `<button data-sub="news:${v}" aria-pressed="${(sub.news || 'all') === v}">${n}</button>`).join('')}</div><ul class="cr-news">${list.map(news).join('') || '<li>Nothing yet. Go and make some.</li>'}</ul></section></div>`;
  },

  // (what's in the post is over in card(), and the turning of a chapter in turnChapter)
  season: () => {
    const me = W.you(C);
    const t = sub.season || me.t;
    const list = EVENTS[t];
    return `<div class="cr-week"><h2>${C.year} Season <small>Week ${C.week} of ${WEEKS}</small></h2></div>${Line.season(C, { big: true })}<div class="cr-seg">${['tour', 'minor', 'am'].map((k) => `<button data-sub="season:${k}" aria-pressed="${k === t}">${TOURS[k].name}</button>`).join('')}</div>
      <p class="cr-note">${{ tour: `The top 100 at the end of the season keep their cards, and 20 come up from the Foundry Tour. Win and you’re safe for two more years; win a major and it’s five. The top 30 play for the Meridian Championship. Some weeks pay a fortune and some make your name; not many do both, and the ones that matter most you can’t just enter.`, minor: 'The top 20 at the end of the season get Meridian cards. Play well and you might be asked to a Meridian event before then: win that, and you’ve a card on the spot.', am: 'The top 10 at the end of the season can turn professional. Win the National Amateur and you’re asked to play in majors. No prize money, but the store gives you credit for a good week.' }[t]}</p>
      <div class="cr-cal">${list.map((e) => {
        const r = C.log.find((l) => l.ev === e.id && l.y === C.year);
        const past = e.w < C.week;
        const ch = C.champs[e.id]?.[0];
        return `<div data-ev="${e.id}" class="${e.w === C.week ? 'now' : past ? 'past' : ''} ${e.big ? 'big' : ''}"><em>${e.w}</em>${trophy(e, 40)}<span><b>${esc(e.name)}</b><small>${places(e)}${purseOf(e) ? ` · ${money(purseOf(e))}` : ''}</small>${e.stars > 1 ? stars(e) : ''}</span><small>${r ? (r.out ? 'Missed cut' : `<b class="${r.place === 1 ? 'won' : ''}">${r.place === 1 ? 'Won' : `${r.tied ? 'T' : ''}${nth(r.place)}`}</b>`) : past && ch?.[0] === C.year ? esc(ch[2]) : W.invited(C, e) ? '<b class="won">Invited</b>' : e.keep && e.keep !== 'final' && !W.barred(C, e) ? `<b class="won">You’re in</b><br>${e.label}` : e.kind !== t ? e.label : ''}</small></div>`;
      }).join('')}</div>`;
  },

  ranks: () => {
    const k = sub.ranks || 'pts';
    const me = W.you(C);
    const t = sub.tour || me.t;
    let head;
    let rows;
    const who = (p) => `${face(p)}${esc(p.n)} ${heat(p)}`;
    if (k === 'book') return `${seg(k)}${theBook()}`;
    if (k === 'pts' || k === 'money') {
      const list = W.tableOf(C, t, k);
      head = ['', 'Player', 'Starts', 'Wins', k === 'pts' ? 'Points' : 'Money', 'Greatness'];
      rows = list.map((p, i) => row(p, [i + 1, who(p), p.S.st, p.S.w || (t !== 'tour' ? wonHere(p, t) : 0), k === 'pts' ? p.S.pts.toLocaleString('en-US') : money(p.S.money), great(p)], t === 'tour' && k === 'pts' && i === 99 ? '<tr class="line"><td colspan="6">Cards are kept above this line</td></tr>' : t === 'minor' && k === 'pts' && i === 19 ? '<tr class="line"><td colspan="6">Above this line earns a Meridian card</td></tr>' : t === 'am' && k === 'pts' && i === 9 ? '<tr class="line"><td colspan="6">Above this line can turn professional</td></tr>' : ''));
    } else if (k === 'stats') {
      const st = STATS.find((q) => q.id === sub.stat) || STATS[0];
      const L = leaders(C.P.filter((p) => p.t === t), st, 'S');
      const at = L.findIndex((q) => q[0] === me);
      const some = L.slice(0, 50);
      head = ['', 'Player', 'Starts', st.name];
      rows = some.map(([p, v], i) => row(p, [i + 1, who(p), p.S.st, st.as(v)]));
      if (at >= 50) rows.push(row(me, [at + 1, who(me), me.S.st, st.as(L[at][1])]));
      if (!rows.length) rows = ['<tr><td colspan="4">Nobody’s played yet this season</td></tr>'];
    } else if (k === 'pg') {
      const list = C.P.filter((p) => W.prestige(p) > 0).sort((a, b) => b.pg - a.pg);
      head = ['', 'Player', 'Age', 'Standing', 'Prestige'];
      const some = list.slice(0, 100);
      if (!some.includes(me)) some.push(me);
      rows = some.map((p) => row(p, [list.indexOf(p) + 1 || '–', who(p), W.ageOf(C, p), W.standingOf(p.pg || 0), W.prestige(p)]));
    } else if (k === 'world') {
      const list = C.P.filter((p) => p.w < 999).sort((a, b) => a.w - b.w);
      head = ['', 'Player', 'Age', 'Average', 'Greatness'];
      const some = list.slice(0, 100);
      if (!some.includes(me) && me.w < 999) some.push(me);
      rows = some.map((p) => row(p, [p.w, who(p), W.ageOf(C, p), p.wr.toFixed(2), great(p)]));
    } else {
      const by = { ever: W.legacy, wins: (p) => p.K.w, majors: (p) => p.K.mj, cash: (p) => p.K.money }[k];
      const list = [...C.P, ...C.old].filter((p) => by(p) > 0).sort((a, b) => by(b) - by(a) || b.K.money - a.K.money).slice(0, 100);
      if (!list.includes(me)) list.push(me);
      head = ['', 'Player', 'Majors', 'Wins', k === 'cash' ? 'Money' : 'Greatness'];
      rows = list.map((p, i) => row(p, [p === me && i === list.length - 1 && by(me) === 0 ? '–' : i + 1, `${face(p)}${esc(p.n)} <small>${p.gone ? `Retired ${p.gone}` : p.id ? `Active, ${W.ageOf(C, p)}` : 'You'}${k === 'ever' && !p.gone && i && i < 30 ? ` · ${by(list[i - 1]) - by(p) + 1} to pass ${esc(list[i - 1].n.split(' ').pop())}` : ''}</small>`, p.K.mj, p.K.w, k === 'cash' ? money(p.K.money) : great(p)], k === 'ever' && list[i + 1] && by(list[i + 1]) > 0 && tierOf(by(p)) !== tierOf(by(list[i + 1])) ? `<tr class="tier" style="--t:${tierOf(by(list[i + 1]))[2]}"><td colspan="5">${tierOf(by(list[i + 1]))[1]}</td></tr>` : ''));
      if (k === 'ever' && list[0]) rows.unshift(`<tr class="tier" style="--t:${tierOf(by(list[0]))[2]}"><td colspan="5">${tierOf(by(list[0]))[1]}</td></tr>`);
    }
    return `${seg(k)}
      ${k === 'pts' || k === 'money' || k === 'stats' ? `<div class="cr-seg small">${['tour', 'minor', ...(k !== 'money' ? ['am'] : [])].map((v) => `<button data-sub="tour:${v}" aria-pressed="${t === v}">${TOURS[v].short}</button>`).join('')}</div>` : ''}
      ${k === 'stats' ? `<div class="cr-seg small">${STATS.map((st) => `<button data-sub="stat:${st.id}" aria-pressed="${(sub.stat || 'avg') === st.id}">${st.name}</button>`).join('')}</div>` : ''}
      ${k === 'pg' ? `<p class="cr-note">What your name’s worth. It comes from doing well where it matters, not from money, and it fades a little each year. ${W.STANDING.slice(1).map(([n, w]) => `<b>${w}</b> ${n}`).join(' · ')}</p>` : ''}${k === 'world' ? oneCard() : ''}${['pts', 'world', 'ever'].includes(k) ? tiers() : ''}
      <table class="cr-table"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
  },

  stats: () => `<button class="cr-back" data-do="back">${ico('<path d="m15 6-6 6 6 6"/>')}Back</button>${figures(W.byId(C, +sub.who || 0) || W.you(C))}`,

  golfer: () => {
    const me = W.you(C);
    const R = W.rating(C);
    const add = [{ id: 'DR', wood: 1 }, { wood: 1 }, {}, { putter: true }].map((c) => addsUp(C, c));
    const K = me.K;
    const got = (f) => C.feats[f.id] || 0;
    return `<section class="tl-top"><h4>Your Climb</h4>${Line.climb(C, sub.span)}</section><div class="cr-cols"><section>
      <div class="cr-me">${face(me, 'big')}<div><h2>${esc(me.n)} <button class="cr-pen" data-do="name">Edit Name</button><button class="cr-pen" data-do="look">Edit Face</button></h2><small>${esc(me.h)} · ${W.ageOf(C, me)} · ${TYPES[me.type].name}</small><div class="cr-ovr"><b>${Math.round(R.all)}</b><small>Overall<br>${Math.round(R.base)} you, ${Math.round(R.gear)} gear</small></div></div></div>
      <div class="cr-ap"><b>${C.ap}</b><span>skill points to spend<small>${C.apAll} earned so far</small></span></div>
      <div class="cr-skills">${W.IDS.map((id, i) => {
        const s = SKILLS.find((q) => q.id === id) || { name: 'Stamina', does: 'Play more weeks before you’re worn out. Goes first as you age' };
        const more = Math.max(...add.map((a) => a[id] || 0));
        const cost = W.costOf(me.s[i], W.ageOf(C, me));
        return `<div><span><b>${s.name}</b><small>${s.does}</small></span>${bar(me.s[i], more)}<output>${Math.round(me.s[i])}${more ? `<i>+${more}</i>` : ''}</output><button data-learn="${i}" ${C.ap < cost || me.s[i] >= 99 ? 'disabled' : ''} aria-label="Raise ${s.name}">+1<small>${cost} pt${cost > 1 ? 's' : ''}</small></button></div>`;
      }).join('')}</div>
      <p class="cr-note">Young golfers learn a little every season by themselves. From about 33 it starts to go: power first, then the irons, then the putter.</p>
      </section><section>
      <h4>On Your Bag</h4><button class="cr-cad on" data-tab="caddie"><i data-cad="${caddieOf(C.cad).id}"></i><span><b>${caddieOf(C.cad).name}</b><small>${RANKS[caddieOf(C.cad).rank]} · ${caddieOf(C.cad).fee ? `${money(caddieOf(C.cad).fee)} a week, ${caddieOf(C.cad).cut}% of winnings` : 'Works for lunch'}</small></span><em>Change</em></button>
      <button class="cr-full" data-stats="0">See Your Full Stats</button><button class="cr-full" data-tab="gear">Your Gear</button>
      ${C.spon ? `<h4>Your Sponsor</h4><div class="cr-spon">${logoSVG(sponsorOf(C).logo, 46, '#f2f2ee')}<span><b>${sponsorOf(C).name}</b><small>${deal(C.spon)} · until the end of ${C.spon.until}</small><small>${money(C.spon.paid || 0)} paid so far${sponsorOf(C).brand ? ' · 25% off their gear' : ''}</small></span></div>` : me.t === 'am' ? '' : '<h4>Your Sponsor</h4><p class="cr-note">Nobody yet. Finish well and they’ll call.</p>'}
      <h4>Your Record</h4><div class="cr-grid">${[['Starts', K.st], ['Cuts Made', K.cut], ['Top 10s', K.t10], ['Amateur Wins', K.aw], ['Foundry Wins', K.mw], ['Meridian Wins', K.w], ['Majors', K.mj], ['Prize Money', money(K.money)], ['Best World Rank', K.hi ? nth(K.hi) : '–'], ['Weeks at No. 1', K.no1], ['Prestige', W.prestige(me)], ['Standing', W.standingOf(W.prestige(me))], ['Scoring Average', K.rd ? `${K.sc / K.rd > 0 ? '+' : K.sc < 0 ? '−' : ''}${Math.abs(K.sc / K.rd).toFixed(1)}` : '–'], ['Greatness', great(me)]].map(([n, v]) => `<div><small>${n}</small><b>${v}</b></div>`).join('')}</div>
      ${C.hist.length ? `<h4>Season by Season</h4><table class="cr-table tight"><thead><tr><th>Year</th><th>Age</th><th>Tour</th><th>Finish</th><th>Wins</th><th>World</th></tr></thead><tbody>${C.hist.slice().reverse().map((h) => `<tr><td>${h.y}</td><td>${h.a}</td><td>${TOURS[h.t].short}</td><td>${nth(h.place)}</td><td>${C.cups.filter((c) => c.y === h.y).length}</td><td>${h.w < 999 ? h.w : '–'}</td></tr>`).join('')}</tbody></table>` : ''}
      <h4>How to Earn Skill Points</h4><div class="cr-feats">${[...FEATS, ...MILES].map((f) => `<div class="${f.once && C.miles[f.id] ? 'done' : ''}"><span>${f.name}${f.once ? '<small>Once only</small>' : ''}</span><small>${f.once ? (C.miles[f.id] ? `${C.miles[f.id].y}` : '') : got(f) ? `×${got(f)}` : ''}</small><b>+${f.ap}</b></div>`).join('')}</div>
      <h4>Settings</h4><div class="cr-set"><label>Difficulty<select data-set="level" ${C.T ? 'disabled' : ''}>${Object.entries(HARD).map(([k, [n]]) => `<option value="${k}" ${C.level === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label>Rounds<select data-set="holes" ${C.T ? 'disabled' : ''}>${[9, 18].map((n) => `<option value="${n}" ${C.holes === n ? 'selected' : ''}>${n} holes</option>`).join('')}</select></label><label>Playing Partner<select data-set="see">${[['watch', 'Watch every shot'], ['quick', 'Just the highlights'], ['scores', 'Only the scores']].map(([v, n]) => `<option value="${v}" ${(C.see || 'quick') === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      ${C.T ? '' : `<button data-do="retire">Retire</button>`}<button data-do="how">How a Career Works</button><button data-do="wipe" class="bad">Start a New Career</button></div></section></div>`;
  },

  caddie: () => `<button class="cr-back" data-tab="golfer">${ico('<path d="m15 6-6 6 6 6"/>')}Golfer</button><h4>Caddies</h4>
      <p class="cr-note">Your caddie carries the bag, works out the shot when you ask, and keeps you steady. As you earn a name, better caddies will work for you. Keep one, and he gets better too: he learns your game after 6, 18 and 40 weeks together.</p>
      <div class="cr-cads">${CADDIES.map((c0) => {
        const on = caddieOf(C.cad) === c0;
        const c = on ? W.bagman(C) : c0;
        const weeks = C.cadw?.[c.id] || 0;
        const [now, then] = [TOGETHER.filter(([w]) => weeks >= w).at(-1), TOGETHER.find(([w]) => w > weeks)];
        const head = c0.rank !== CADDIES[CADDIES.indexOf(c0) - 1]?.rank ? `<h5>${RANKS[c0.rank]}s</h5>`.replace('Classs', 'Class') : '';
        const no = on ? '' : W.caddieShut(C, c0);
        return `${head}<div class="cr-cad${on ? ' on' : ''}${no ? ' shut' : ''}"><i data-cad="${c.id}"></i><span><b>${c.name}</b><small>${c.kind}</small><p>${c.says}</p><span class="pips">${[['Yardages', 'yards'], ['Greens', 'read'], ['Calm', 'calm'], ['Lift', 'lift']].map(([n, id]) => [n, c[id], c.more?.[id] || 0]).map(([n, v, up]) => `<span><small>${n}</small><u>${'<s></s>'.repeat(v - up)}${'<s class="up"></s>'.repeat(up)}${'<s class="no"></s>'.repeat(5 - v)}</u></span>`).join('')}</span>${weeks ? `<small class="cr-with">${weeks} week${weeks > 1 ? 's' : ''} together · ${now[1]}${on && then ? ` · better at ${then[0]}` : ''}</small>` : ''}</span>
          <div><small>${c.fee ? `${money(c.fee)} a week<br>${c.cut}% of winnings` : 'Free<br>'}</small>${on ? '<em>On Your Bag</em>' : no ? `<em class="no">${no}</em>` : `<button data-hire="${c.id}">Hire</button>`}</div></div>`;
      }).join('')}</div>`,

  gear: () => {
    const R = W.rating(C);
    const all = {};
    for (const s of Object.keys(SLOTS)) for (const [k, v] of Object.entries(inBag(C, s).add)) (all[k] ||= []).push([s, v]);
    return `<div class="cr-gear"><section class="cr-him"><div id="crFig"></div><div class="cr-ovr"><b>${Math.round(R.all)}</b><small>Overall<br>${Math.round(R.base)} you, ${Math.round(R.gear)} gear</small></div></section><section>
      ${[['In the Bag', ['driver', 'woods', 'irons', 'putter', 'ball']], ['What You’re Wearing', ['hat', 'top', 'glove', 'slacks', 'shoes']]].map(([n, list]) => `<h4>${n}</h4><div class="cr-slots">${list.map((s) => {
        const i = inBag(C, s);
        const n = ITEMS.filter((q) => q.slot === s && owns(C, q)).length;
        return `<button data-slot="${s}"><small>${SLOTS[s]}</small>${picOf(i)}<b>${esc(i.name)}</b><span class="adds">${addsOf(i)}</span><i>${n > 1 ? `${n} to choose from` : 'Change'}</i></button>`;
      }).join('')}</div>`).join('')}
      <h4>What It All Adds</h4><div class="cr-grid">${Object.entries(all).map(([k, L]) => `<div><small>${skillName(k)}</small><b class="plus">+${Math.max(...['driver', 'woods', 'irons', 'putter'].map((c) => L.filter(([s]) => s === c || !['driver', 'woods', 'irons', 'putter'].includes(s)).reduce((a, [, v]) => a + v, 0)))}</b></div>`).join('') || '<p class="cr-note">Nothing yet. It’s all hand-me-downs.</p>'}</div>
      <p class="cr-note">A club’s points only count while it’s in your hands.</p></section></div>`;
  },

  store: () => {
    const slot = sub.store || 'driver';
    return `<div class="cr-seg">${Object.entries(SLOTS).map(([k, n]) => `<button data-sub="store:${k}" aria-pressed="${k === slot}">${n}</button>`).join('')}</div>
      <div class="cr-shop">${ITEMS.filter((i) => i.slot === slot).sort((a, b) => !!eliteOf(a) - !!eliteOf(b) || (eliteOf(a) ? a.price - b.price : 0)).map((i) => {
        const on = inBag(C, slot) === i;
        const no = locked(C, i);
        return `<article class="${on ? 'on' : ''} ${eliteOf(i) ? 'elite' : ''}">${eliteOf(i) ? `<span class="rare">${eliteOf(i)}</span>` : ''}${picOf(i)}${makerOf(i)}<b>${esc(i.name)}</b><div class="adds">${addsOf(i)}</div>${
          on && i.look.wear?.top === 'Quarter Zip' ? `<button data-zip="1">${C.zip === 'open' ? 'Zip It Up' : 'Wear It Open, Over a Polo'}</button>` : on ? '<button disabled>In Use</button>' : owns(C, i) ? `<button data-use="${i.id}">Use This</button>` : no ? `<button disabled class="no">${no}<small>${money(priceOf(C, i))}</small></button>` : `<button data-ask="${i.id}" ${C.bank < priceOf(C, i) ? 'disabled' : ''}>${money(priceOf(C, i))}</button>`
        }</article>`;
      }).join('')}</div><p class="cr-note">${W.you(C).t === 'am' ? 'Amateurs can’t take prize money, but a good finish earns you credit here. ' : ''}What you buy shows on your golfer and on the swing pad.${C.spon && slot === 'hat' ? ` ${SPONSORS[C.spon.id].name}’s mark goes on the front of any hat while they’re paying you.` : ''}</p>`;
  },

  trophies: () => {
    const won = (e) => (e.t === 'year' ? (C.prizes || []).filter((c) => c.k === e.id) : C.cups.filter((c) => c.ev === e.id));
    const rank = (c) => { const e = eventAt(c.ev); return (e.big === 'major' ? 40 : e.big ? 6 : 0) + { tour: 20, minor: 10, am: 0 }[e.t]; };
    const pride = C.cups.slice().sort((a, b) => rank(b) - rank(a) || b.y - a.y)[0];
    const shelf = (name, list, size, grand = '') => `<section class="shelf ${grand}" style="--w:${size + 8}px"><h4>${name} <small>${list.filter((e) => won(e).length).length} of ${list.length}</small></h4><div>${list.map((e) => {
      const w = won(e);
      return `<button ${e.t === 'year' ? `data-prize="${e.id}"` : `data-ev="${e.id}"`} class="${w.length ? 'won' : ''}">${trophy(e, size, !w.length)}<b>${esc(e.name)}</b><small>${w.length ? w.map((c) => c.y).join(', ') : 'Not yet'}</small></button>`;
    }).join('')}</div></section>`;
    return `<div class="cr-room">${C.cups.length ? `<div class="cr-pride">${trophy(eventAt(pride.ev), wide(360), false, true)}<div><small>Pride of the Room</small><h1>${esc(eventAt(pride.ev).name)}</h1><p>${C.cups.filter((c) => c.ev === pride.ev).map((c) => c.y).join(', ')}</p><dl><div><dt>Trophies</dt><dd>${C.cups.length}</dd></div><div><dt>Majors</dt><dd>${C.cups.filter((c) => eventAt(c.ev).big === 'major').length}</dd></div><div><dt>Different Ones</dt><dd>${new Set(C.cups.map((c) => c.ev)).size} of ${ALL.length}</dd></div></dl></div></div>` : '<h1>The Trophy Room</h1><p>Empty shelves, for now. Every one of these is out there to be won.</p>'}
      ${shelf('The Majors', MAJORS, wide(250, 2), 'grand')}${shelf('The Season’s End, and Its Awards', [EVENTS.tour.find((e) => e.big === 'final'), ...AWARDS], wide(220, 2), 'grand')}${shelf('Meridian Tour', EVENTS.tour.filter((e) => e.big !== 'major' && e.big !== 'final'), wide(150, 2))}${shelf('Foundry Tour', EVENTS.minor, wide(132, 2))}${shelf('Amateur Circuit', EVENTS.am, wide(132, 2))}<button class="cr-full" data-sub="ranks:book" data-go="ranks">Open the Record Book</button></div>`;
  },

  event: () => {
    const T = ready();
    const e = eventAt(T.ev);
    const holes = COURSES[T.course].holes;
    const rows = standings(T, holes, W.you(C).n);
    const me = rows.find((q) => q.i === null);
    const n = T.scores.length;
    const thru = (q) => (q.thru >= holes.length ? 'F' : q.thru || '–');
    const mid = T.mine.length + n > 0;
    const left = holes.length - n;
    const mate = T.partner != null && T.who[T.partner];
    const riv = W.rivals(C).map((h) => h.p.id);
    const opts = [[1, n ? `Hole ${n + 1}` : 'First Hole'], ...(left > 3 ? [[3, 'Next 3']] : []), ...(left > 1 ? [[left, n ? 'Rest of Round' : 'This Round']] : []), ...(T.rounds > T.round ? [[999, 'The Rest of It']] : [])];
    return `<div class="cr-event"><div class="cr-evtop">${trophy(e, 64)}<div><h2>${esc(e.name)}</h2><small>Round ${T.round} of ${T.rounds} · ${places(e)}, ${{ front: 'Front Nine', back: 'Back Nine', full: '18 Holes' }[Object.entries(PLACES[T.place]).find(([, v]) => v === T.course)?.[0]] || ''}</small><p>${T.news ? `<b>${esc(T.news)}</b> ` : ''}${mid ? `You’re ${me.place === 1 ? (me.tied ? 'tied for the lead' : 'leading') : `${placeOf(me)}`} at ${toPar(me.score)}${n ? ` through ${n}` : ''}.` : 'You haven’t teed off yet.'}${mate ? ` Playing with ${esc(mate.name)}${riv.includes(mate.id) ? ', <b class="hot">your rival</b>' : ''}.` : ''}</p></div></div>
      <div class="cr-cols"><section class="cr-board"><table class="cr-table"><thead><tr><th>Pos</th><th>Player</th><th>To Par</th><th>Thru</th></tr></thead><tbody>${rows.map((q) => {
        const w = q.i === null ? W.you(C) : T.who[q.i].p;
        return `<tr data-who="${w.id}" class="${q.i === null ? 'you' : q.i === T.partner ? 'pal' : ''}"><td>${placeOf(q)}</td><td>${face(w)}${esc(q.name)}${q.i !== null && riv.includes(w.id) ? ' <em class="hot">Rival</em>' : q.i === T.partner ? ' <small>with you</small>' : ''}</td><td>${q.place == null ? '–' : par(q.score)}</td><td>${thru(q)}</td></tr>`;
      }).join('')}</tbody></table></section><section>
      ${T.out2 ? `<div class="sim-out">${T.out2.map((q) => `<div><i>${q.n}</i><b class="${cls(q.d)}">${q.score}</b><span>${q.how}</span></div>`).join('')}</div>` : ''}
      <button class="cr-go" data-do="play" ${busy ? 'disabled' : ''}>${busy ? 'Simulating…' : n ? `Play Hole ${n + 1}` : `Play Round ${T.round}`}</button>
      <div class="cr-sim"><h4>Simulate</h4><div class="cr-seg small">${Object.entries(STYLES).map(([k, s]) => `<button data-style="${k}" aria-pressed="${k === style}">${s.name}</button>`).join('')}</div><div class="cr-acts">${opts.map(([k, name]) => `<button data-sim="${k}" ${busy ? 'disabled' : ''}>${name}</button>`).join('')}</div><small>${STYLES[style].note}</small></div>
      ${T.mine.length ? `<h4>Your Rounds</h4><div class="cr-rounds">${T.mine.map((d, i) => `<div><small>Round ${i + 1}</small>${par(d)}</div>`).join('')}</div>` : ''}
      <button class="cr-quiet" data-do="quit" ${busy ? 'disabled' : ''}>Withdraw</button></section></div></div>`;
  },

  round: () => {
    const o = say.o;
    const e = o.event;
    return `<div class="cr-say">${trophy(e, 90)}<h1>${o.cut === 'made' ? 'You Made the Cut' : `Round ${o.round} ${toPar(o.mine)}`}</h1><p>${o.cut === 'made' ? `A ${toPar(o.mine)} today. Two rounds to go in ${esc(the(e.name))}.` : `${o.mine < 0 ? 'A good day’s work.' : o.mine === 0 ? 'Steady enough.' : 'There’s work to do tomorrow.'}`}</p>${earned(o.got)}<button class="cr-go" data-do="next">On to Round ${C.T?.round}</button></div>`;
  },
  result: () => {
    const { o } = say;
    const R = o.res;
    const e = o.event;
    return `<div class="cr-say ${R.won ? 'won' : ''}">${trophy(e, R.won ? 270 : 100, !R.won, R.won)}<h1>${R.won ? 'You Won!' : R.out ? 'Missed the Cut' : `${R.tied ? 'Tied for ' : ''}${nth(R.place)}`}</h1><p>${esc(R.name)} · ${toPar(R.total)}${R.off ? (R.won ? ', in a playoff' : ', beaten in a playoff') : ''}</p>
      ${R.card ? '<p class="big">That’s a Meridian Tour card, won on the spot.</p>' : ''}
      <div class="cr-stats">${[['Prize', R.money ? money(R.money) : R.credit ? `${money(R.credit)}<i>credit</i>` : '–'], ['Points', R.pts || '–'], ['World', W.you(C).w < 999 ? nth(W.you(C).w) : '–'], ['Prestige', R.pg >= 0.5 ? `<i>+${Math.round(R.pg)}</i>` : '–']].map(([n, v]) => `<div><small>${n}</small><b>${v}</b></div>`).join('')}</div>
      ${R.spon ? `<p>${esc(R.by)} paid you ${money(R.spon)}${R.won ? ', with the bonus for winning' : ''}.</p>` : ''}
      ${R.clash.length ? `<h4>Your Rivals</h4>${R.clash.map(([id, n, pl, out, ahead]) => `<div class="cr-also" data-who="${id}">${face(W.byId(C, id) || { look: 0 })}<span><b>${esc(n)}</b><small>${out ? 'Missed the cut' : `Finished ${nth(pl)}`}</small></span><small>${ahead ? 'He got you' : 'You got him'}</small></div>`).join('')}` : ''}
      ${R.recs?.length ? `<h4>In the Record Book</h4><div class="cr-feats got">${R.recs.map(([k, v]) => `<div><span>${nameOf(k)}</span><b>${k === 'rnd' || k === 'tot' ? toPar(v) : v}</b></div>`).join('')}</div>` : ''}
      ${earned(o.got)}
      <h4>How It Finished</h4><table class="cr-table tight"><tbody>${R.top.map(([id, n, t], i) => `<tr class="${id === 0 ? 'you' : ''}" data-who="${id}"><td>${i + 1}</td><td>${esc(n)}</td><td>${par(t)}</td></tr>`).join('')}</tbody></table>
      <button class="cr-go" data-do="next">Continue</button></div>`;
  },
  year: () => {
    const { o } = say;
    const me = W.you(C);
    const moved = o.was !== o.now;
    return `<div class="cr-say">${mark(TOURS[me.t].mark, 84)}<h1>${o.year} Is Done</h1><p class="big">${o.turn ? `${nth(o.place)} on the Amateur list. The Foundry Tour will have you, if you want it.` : moved ? (me.t === 'tour' ? 'You’ve earned a Meridian Tour card.' : 'You’ve lost your card. It’s back to the Foundry Tour.') : `${nth(o.place)} on the ${TOURS[o.was].name} list. ${o.was === 'tour' ? 'You keep your card.' : o.was === 'minor' ? 'The top 20 went up.' : 'The top 10 can turn professional.'}`}</p>
      <div class="cr-stats"><div><small>Starts</small><b>${o.S.st}</b></div><div><small>Top 10s</small><b>${o.S.t10}</b></div><div><small>Wins</small><b>${C.cups.filter((c) => c.y === o.year).length}</b></div><div><small>Prize Money</small><b>${money(o.S.money)}</b></div></div>
      ${o.aw ? awards(o.aw) : ''}${earned(o.got)}${bigStories(C)[0] ? `<h4>The Story Going Into ${C.year}</h4>${tale(bigStories(C)[0])}` : ''}<h4>Around the Tours</h4><ul class="cr-news">${[o.first && `Top of the Meridian points list: ${o.first[1]}`, ...o.gone.map((g) => `${g[1]} retires: ${g[2]} win${g[2] === 1 ? '' : 's'}${g[3] ? `, ${g[3]} major${g[3] === 1 ? '' : 's'}` : ''}`), o.wonder && `One to watch: ${o.wonder[1]}, still a teenager`].filter(Boolean).map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
      ${o.ended ? `<p class="cr-note">Your deal with ${esc(o.ended)} is up.</p>` : ''}<p class="cr-note">You’re ${o.age} now.${o.age >= 40 ? ' The young ones are hitting it past you.' : ''}</p>
      ${o.turn ? '<button class="cr-go" data-do="pro">Turn Professional</button><button class="cr-quiet" data-do="next">Stay an Amateur</button>' : o.age >= 60 ? '<button class="cr-go" data-do="retire">Time to Call It a Career</button>' : `<button class="cr-go" data-do="next">Start ${C.year}</button>`}</div>`;
  },
};
const seg = (k) => `<div class="cr-seg">${[['pts', 'Season'], ['money', 'Money'], ['stats', 'Stats'], ['world', 'World'], ['pg', 'Prestige'], ['ever', 'Greatest Ever'], ['book', 'Record Book'], ['wins', 'Most Wins'], ['majors', 'Majors'], ['cash', 'Career Money']].map(([v, n]) => `<button data-sub="ranks:${v}" aria-pressed="${k === v}">${n}</button>`).join('')}</div>`;
/** The record book: every record, who has it, and how near you are. */
function theBook() {
  const as = { n: (v) => v.toLocaleString('en-US'), money, par: toPar, avg: (v) => v.toFixed(2), age: (v) => `${v}`, shots: (v) => `${v}` };
  const who = (p) => `${face(W.byId(C, p.id) || { look: 0 })}<span><b>${p.id ? esc(p.n) : 'You'}</b>`;
  const row = (r) => `<div class="${r.p.id ? '' : 'mine'}" data-who="${r.p.id}"><h5>${r.name}</h5><strong>${as[r.as](r.v)}${{ shots: '<i>shots</i>', age: '<i>years old</i>' }[r.as] || ''}</strong><p>${who(r.p)}<small>${esc([r.ties ? `and ${r.ties} other${r.ties === 1 ? '' : 's'}` : '', r.when].filter(Boolean).join(' · '))}</small></span></p><em>${r.p.id ? (r.you == null ? 'You: not yet' : `You: ${as[r.as](r.you)}`) : 'Yours'}</em></div>`;
  const won = (w, more) => (w ? `<td data-who="${w[0]}" class="${w[0] ? '' : 'you'}">${w[0] ? esc(w[1]) : 'You'}<small>${more(w)}</small></td>` : '<td>–</td>');
  const s = (n, t) => `${n} ${t}${n === 1 ? '' : 's'}`;
  const AW = C.aw || [];
  return `<div class="cr-book">${book(C).map(([h, L]) => `<h4>${h}</h4><div class="recs">${L.map(row).join('')}</div>`).join('')}
    <h4>The Awards</h4>${AW.length ? `<table class="cr-table tight awards"><thead><tr><th>Year</th>${AWARDS.map((a) => `<th>${a.name}</th>`).join('')}</tr></thead><tbody>${AW.slice(0, 25).map((a) => `<tr><td>${a.y}</td>${won(a.poy, (w) => `${s(w[2], 'win')}${w[3] ? `, ${s(w[3], 'major')}` : ''}`)}${won(a.roy, (w) => (w[2] ? s(w[2], 'win') : `${nth(w[3])} on the list`))}${won(a.mip, (w) => `${nth(w[2])} to ${nth(w[3])}`)}</tr>`).join('')}</tbody></table>` : '<p class="cr-note">The first ones are given out when this season’s done.</p>'}
    <h4>Every Tournament</h4><table class="cr-table tight evs"><thead><tr><th></th><th>Tournament</th><th>Most Wins</th><th>Lowest Winner</th></tr></thead><tbody>${EVENTS.tour.slice().sort((a, b) => (b.big === 'major') - (a.big === 'major') || a.w - b.w).map((e) => {
      const o = ofEvent(C, e.id);
      return `<tr data-ev="${e.id}"><td>${trophy(e, 44)}</td><td>${esc(e.name)}<small>${places(e)}</small></td><td>${o.most ? `${o.most[1] ? esc(o.most[2]) : 'You'}<small>${s(o.most[0], 'win')}</small>` : '–'}</td><td>${o.low ? `${par(o.low[0])}<small>${o.low[1] ? esc(o.low[2]) : 'You'}, ${o.low[3]}</small>` : '–'}</td></tr>`;
    }).join('')}</tbody></table></div>`;
}
/** The year's three awards, and who got them. */
function awards(a) {
  const why = { poy: (w) => `${w[2]} win${w[2] === 1 ? '' : 's'}${w[3] ? `, ${w[3]} major${w[3] === 1 ? '' : 's'}` : ''}`, roy: (w) => `${nth(w[3])} on the points list in his first season`, mip: (w) => `${nth(w[2])} in the world to ${nth(w[3])}` };
  const got = AWARDS.filter((q) => a[q.id]?.[0] === 0);
  return `${got.map((q) => `<div class="cr-prize">${trophy(q, wide(300), false, true)}<h2>${q.name}</h2><p>That’s you. ${why[q.id](a[q.id]).replace('his first', 'your first')}.</p></div>`).join('')}<h4>The ${a.y} Awards</h4><div class="cr-awards">${AWARDS.map((q) => (a[q.id] ? `<div data-who="${a[q.id][0]}" class="${a[q.id][0] ? '' : 'mine'}">${trophy(q, 120)}<small>${q.name}</small>${face(W.byId(C, a[q.id][0]) || { look: 0 }, 'big')}<b>${a[q.id][0] ? esc(a[q.id][1]) : 'You'}</b><small>${why[q.id](a[q.id]).replace('his first', a[q.id][0] ? 'his first' : 'your first')}</small></div>` : '')).join('')}</div>`;
}
/** As big as this, if there's the room. */
const wide = (px, across = 1) => Math.round(Math.min(px, (innerWidth - 44) / across));
/** Who's the best in the world, and why. */
function oneCard() {
  const o = whyOne(C);
  if (!o) return '';
  const n = o.p.id ? esc(o.p.n) : 'You';
  return `<h4>Why ${n} ${o.p.id ? 'Is' : 'Are'} Number One</h4><div class="cr-one"><div data-who="${o.p.id}">${face(o.p, 'big')}${great(o.p)}<small>${tierOf(W.legacy(o.p))[1]}</small></div><ol>${o.why.map(([h, t]) => `<li><b>${esc(h)}</b>${esc(t)}</li>`).join('')}</ol></div>`;
}
const wonHere = (p, t) => EVENTS[t].filter((e) => C.champs[e.id]?.some((c) => c[0] === C.year && c[1] === p.id)).length;
const earned = (got) => (got?.length ? `<h4>Skill Points <b class="plus">+${got.reduce((a, g) => a + g.ap, 0)}</b></h4><div class="cr-feats got">${got.map((g) => `<div><span>${g.name}</span><b>+${g.ap}</b></div>`).join('')}</div>` : '');
function done() {
  const me = W.you(C);
  const at = W.greatest(C).indexOf(me) + 1;
  return `<div class="cr-say"><h1>${esc(me.n)}</h1><p class="big">Retired at ${W.ageOf(C, me)}. ${at ? `${nth(at)} on the list of the greatest ever.` : ''}</p><div class="cr-stats"><div><small>Meridian Wins</small><b>${me.K.w}</b></div><div><small>Majors</small><b>${me.K.mj}</b></div><div><small>Prize Money</small><b>${money(me.K.money)}</b></div><div><small>Weeks at No. 1</small><b>${me.K.no1}</b></div></div><button class="cr-go" data-do="wipe">Start a New Career</button></div>`;
}
/** One you can play this week. */
function ticket(e) {
  const t = W.toll(C, e);
  const champ = C.champs[e.id]?.[0];
  const won = C.cups.filter((c) => c.ev === e.id).length;
  const top = W.tableOf(C, e.t).slice(0, 60);
  const riv = W.rivals(C).filter((h) => h.p.t === e.t && top.length)[0];
  return `<div class="cr-tick ${e.big ? 'big' : ''}"><div class="t">${trophy(e, 92)}<div><em>${mark(TOURS[e.t].mark, 20)}${TOURS[e.t].name}${e.kind !== e.t ? ` · ${e.label}` : ''}${W.invited(C, e) ? ' · Invited' : ''}</em><h3>${esc(e.name)}</h3><small>${places(e)} · ${TOURS[e.t].rounds} rounds · ${C.holes} holes each</small><small>${purseOf(e) ? `${money(purseOf(e))} purse · ${money(purseOf(e) * 0.18)} to win` : 'For the title, and a name'}</small><small>${won ? `You’ve won it ${won === 1 ? 'once' : `${won} times`}` : champ ? `Last won by ${esc(champ[2])}` : ''}${riv ? ` · ${esc(riv.p.n)} is likely to play` : ''}</small></div></div>
    <div class="cr-acts"><button class="main" data-enter="${e.id}">Play</button><button data-auto="${e.id}">Simulate It All</button><span>Uses ${t} energy</span></div></div>`;
}

/** A ball on its shelf: the front of it, and another behind, turned away. */
function shelfBall(c, look) {
  const d = Math.min(devicePixelRatio || 1, 2.5);
  c.width = c.clientWidth * d;
  c.height = c.clientHeight * d;
  const x = c.getContext('2d');
  const r = Math.min(c.height * 0.38, c.width * 0.3);
  const at = [c.width / 2, c.height * 0.48];
  const s = x.createRadialGradient(0, 0, r * 0.2, 0, 0, r);
  s.addColorStop(0, 'rgba(0,0,0,0.5)');
  s.addColorStop(1, 'rgba(0,0,0,0)');
  x.save();
  x.translate(at[0] + r * 0.12, at[1] + r * 0.98);
  x.scale(1, 0.16);
  x.fillStyle = s;
  x.fillRect(-r, -r, r * 2, r * 2);
  x.restore();
  x.imageSmoothingQuality = 'high';
  x.drawImage(photoOf(look), at[0] - r, at[1] - r, r * 2, r * 2);
}
/** Draw the clubs and balls in a page: as they'll be on the swing pad. */
function paintItems(root) {
  const was = { ...STYLE };
  for (const c of root.querySelectorAll('canvas[data-item]')) {
    const i = ITEMS.find((q) => q.id === c.dataset.item);
    if (i.slot === 'ball') {
      shelfBall(c, i.look.ball);
      continue;
    }
    Object.assign(STYLE, { driver: null, wood: null, iron: null, putt: null, putter: 'blade' }, i.look);
    const club = { driver: { id: 'DR', wood: 1 }, woods: { id: '3W', wood: 1 }, irons: { id: '7I' }, putter: { id: 'PT', putter: true } }[i.slot];
    try {
      const { ctx, w, h } = renderClub(c, { club, view: { irons: 'back', putter: 'top' }[i.slot] || 'shelf', loft: { irons: 0, driver: 11, woods: 15 }[i.slot] ?? 3, pad: 0.1 });
      if (i.slot === 'putter') finish(ctx, w, h);
    } catch {
      /* no picture of it, then */
    }
  }
  Object.assign(STYLE, { driver: null, wood: null, iron: null, putt: null }, was);
}

/** A letter, held up. */
function post(m) {
  m.fresh = 0;
  save();
  const q = letter(C, m);
  const e = eventAt(m.ev);
  card(`<div class="cr-letter ${q.paper} ${m.yes ? '' : 'no'}">${trophy(e, 74, !m.yes)}<h2>${esc(q.top)}</h2>${q.body.map((p) => `<p>${esc(p)}</p>`).join('')}<p class="sign">${esc(q.sign)}</p></div><button class="cr-go" data-do="shut">${m.yes ? 'I’ll Be There' : 'Fine'}</button>`);
}
/** Whatever's waiting for you when you get home. */
function greet() {
  if (!C || C.done || say || $('career').dataset.page !== 'home' || $('career').classList.contains('hidden') || document.querySelector('.cr-chapter, .cr-vista')) return;
  const fresh = Climb.reached(C);
  if (fresh.length) {
    save();
    arrived = true;
    return vista(fresh);
  }
  if (!arrived) return (arrived = true), vista([]);
  if (turnChapter()) return;
  const m = nextLetter(C);
  if (m) post(m);
}
let arrived = false; // (once a visit)
/** The mountain, and nothing else: how high you are as you come in, or where you've just got to. */
function vista(fresh) {
  const me = W.you(C);
  const c = fresh.at(-1);
  const g = Climb.goalOf(C);
  const next = g || Climb.ahead(C).sort((a, b) => b.at[0] / b.at[1] - a.at[0] / a.at[1])[0];
  const el = document.createElement('div');
  el.className = 'cr-vista';
  const feet = Climb.height(C, me).toLocaleString('en-US');
  el.innerHTML = `${Climb.mountain(C, face, { fresh, quiet: true })}<div class="tell"><small>${c ? `${c.T.name}${c.goal ? ' · Goal Reached, 3 Skill Points' : ''}` : `Week ${Math.min(C.week, WEEKS)}, ${C.year}`}</small><h1>${esc(c ? c.name : me.n)}</h1><p>${c ? (fresh.length > 1 ? `And ${fresh.slice(-4, -1).reverse().map((q) => q.name).join(', ')}${fresh.length > 4 ? ` and ${fresh.length - 4} more` : ''}. ` : '') + `You’re at ${feet} feet.` : `${feet} feet up. ${next ? `Next: ${next.name}. ${next.say}.` : 'There’s nothing above you now.'}`}</p><b>Tap to Carry On</b></div>`;
  $('career').append(el);
  let over = false;
  const end = () => {
    if (over) return;
    over = true;
    el.classList.add('out');
    setTimeout(() => (el.remove(), draw(true)), 500);
  };
  el.addEventListener('click', (q) => (q.stopPropagation(), end()));
  if (c) {
    Climb.walk(el, fresh);
    setTimeout(() => api.flourish?.(['w4', 'w5', 'w6', 'w7', 'm4', 'm5', 'm6', 'r5', 'r6', 'r7', 'n5', 'n6'].includes(c.id)), 900);
  } else setTimeout(end, 6500);
}
/** A new chapter: its name, up big, over the place you're off to. */
function turnChapter() {
  const ch = chapter(C);
  const id = ch.side || ch.id;
  if (C.ch === id) return false;
  const fresh = C.ch != null || (C.week === 1 && !C.log.length);
  C.ch = id;
  save();
  if (!fresh) return false;
  const e = W.thisWeek(C).find((q) => !W.barred(C, q));
  const el = document.createElement('div');
  el.className = 'cr-chapter';
  el.style.setProperty('--pic', `url(${photo(e?.place || PLACE_OFF[ch.n % PLACE_OFF.length], 2)})`);
  el.innerHTML = `<div><small>Your Story</small><h1>${ch.name}</h1><p>${ch.line}</p><b>Tap to Begin</b></div>`;
  $('career').append(el);
  el.addEventListener('click', (q) => {
    q.stopPropagation();
    el.classList.add('out');
    setTimeout(() => el.remove(), 420);
    const m = nextLetter(C);
    if (m) post(m);
  });
  return true;
}

const AFTER = {
  home: () => {
    if (C.done) return;
    const box = $('crDuel');
    const h = scene(C).riv;
    // (once the page is up: cutting them out takes a moment)
    requestAnimationFrame(() => setTimeout(() => {
      if (!box?.isConnected) return;
      const size = innerWidth < 760 ? 420 : 620;
      for (const [who, p] of [['him', h?.p], ['you', null]]) {
        if (who === 'him' && !p) continue;
        const o = cutOf(p, size);
        if (!o) continue;
        const c = document.createElement('canvas');
        c.width = o.width;
        c.height = o.height;
        c.getContext('2d').drawImage(o, 0, 0);
        c.className = who;
        box.prepend(c);
      }
    }, 40));
    setTimeout(() => !document.querySelector('.cr-turn') && greet(), 0);
  },
  event: () => {
    const b = document.querySelector('.cr-board');
    const y = b?.querySelector('.you');
    if (y) b.scrollTop = Math.max(0, y.offsetTop - b.clientHeight / 2);
    const s = document.querySelector('#career .sim-out');
    if (s) s.scrollLeft = s.scrollWidth;
  },
  ranks: () => {
    const y = document.querySelector('#crBody .you');
    if (y && ['pts', 'world', undefined].includes(sub.ranks)) requestAnimationFrame(() => y.offsetTop > $('crBody').clientHeight && ($('crBody').scrollTop = y.offsetTop - $('crBody').clientHeight / 2));
  },
  store: () => paintItems($('crBody')),
  gear: () => {
    paintItems($('crBody'));
    // (him, as he is now: once there's been a frame for the clothes to change)
    requestAnimationFrame(() => setTimeout(() => {
      const f = $('crFig') && api.figure(330, 560);
      if (f) $('crFig').replaceChildren(f);
    }, 30));
  },
  golfer: () => (Line.wire($('crBody')), cadFaces()),
  caddie: cadFaces,
  new: () => {
    $('crName').addEventListener('input', (e) => (pick.first = e.target.value));
    $('crLast').addEventListener('input', (e) => (pick.last = e.target.value));
    $('crHome').addEventListener('input', (e) => (pick.home = e.target.value));
  },
};

/** The caddies' faces: pictures of them as they are, taken one at a time the first time they're wanted. */
const cadPics = {};
async function cadFaces() {
  for (const el of document.querySelectorAll('#crBody [data-cad]')) {
    const c = caddieOf(el.dataset.cad);
    if (!cadPics[c.id]) {
      await new Promise((ok) => setTimeout(ok, 30));
      if (!el.isConnected) return;
      cadPics[c.id] = api.portrait(c.look);
    }
    el.style.backgroundImage = `url(${cadPics[c.id]})`;
  }
}

// ── Somebody, or a tournament, close up ──
function card(html) {
  $('crCard').innerHTML = html ? `<div class="in" role="dialog"><button class="cr-x" data-do="shut" aria-label="Close">${ico('<path d="M6 6l12 12M18 6 6 18"/>')}</button>${html}</div>` : '';
  $('crCard').classList.toggle('hidden', !html);
  if (html) paintCups($('crCard'), cupAt);
}
function about(id) {
  const p = W.byId(C, id);
  if (!p) return;
  const me = W.you(C);
  const h = C.h2h[id];
  const K = p.K;
  const ovr = Math.round(W.overall(p.s));
  const won = ALL.flatMap((e) => (C.champs[e.id] || []).filter((c) => c[1] === id).map((c) => [c[0], e])).sort((a, b) => b[0] - a[0]).slice(0, 8);
  card(`<div class="cr-me">${face(p, 'big')}<div><h2>${esc(p.n)} ${p.gone ? '' : heat(p)}</h2><small>${esc(p.h)} · ${p.gone ? `Retired ${p.gone}` : `Age ${W.ageOf(C, p)} · ${TOURS[p.t].name}`}</small><div class="cr-ovr"><b>${ovr}</b><small>Overall<br>${TYPES[p.type].name}</small></div></div></div>
    <button class="cr-full" data-stats="${id}">Full Stats</button>
    <p>${id ? `${TYPES[p.type].says}. ${story(p)}${p.wonder ? ' People have been talking about him since he was twelve.' : ''}` : 'That’s you.'}</p>
    ${h && id ? `<div class="cr-h2h"><span><small>You</small><b>${h.w}</b></span><em>${W.rivals(C)[0]?.p === p ? 'Main rival' : h.heat >= 5 ? 'Rival' : 'Head to head'}</em><span><small>Him</small><b>${h.l}</b></span></div>` : ''}
    <div class="cr-grid">${[['World Rank', p.gone ? '–' : p.w < 999 ? p.w : '–'], ['Best Rank', K.hi || '–'], ['Meridian Wins', K.w], ['Majors', K.mj], ['Foundry Wins', K.mw], ['Top 10s', K.t10], ['Starts', K.st], ['Prize Money', money(K.money)], ['This Season', p.gone ? '–' : `${p.S.st} starts`], ['Season Best', p.S.best ? nth(p.S.best) : '–'], ['Player of the Year', K.poy], ...(K.roy ? [['Rookie of the Year', K.roy]] : []), ...(K.mip ? [['Most Improved', K.mip]] : []), ['Greatness', W.legacy(p)]].map(([n, v]) => `<div><small>${n}</small><b>${v}</b></div>`).join('')}</div>
    <div class="cr-skills small">${W.IDS.map((k, i) => `<div><b>${(SKILLS.find((s) => s.id === k) || { name: 'Stamina' }).name}</b>${bar(p.s[i])}<output>${Math.round(p.s[i])}</output>${id && !p.gone ? `<small class="${p.s[i] > me.s[i] ? 'over' : 'even'}">${p.s[i] > me.s[i] ? '▲' : '▼'}</small>` : ''}</div>`).join('')}</div>
    ${won.length ? `<h4>Trophies</h4><div class="cr-won">${won.map(([y, e]) => `<div>${trophy(e, 46)}<small>${esc(e.name)}<br>${y}</small></div>`).join('')}</div>` : ''}`);
}
/** One of the year's awards, close up, and who's had it. */
function aboutPrize(k) {
  const a = AWARDS.find((q) => q.id === k);
  const mine = (C.prizes || []).filter((c) => c.k === k).map((c) => c.y);
  card(`<div class="cr-say">${trophy(a, wide(320), false, true)}<h1>${a.name}</h1><p class="big">${a.says}</p>${mine.length ? `<p>Yours in ${mine.join(', ')}</p>` : ''}</div><h4>Who’s Had It</h4><table class="cr-table tight"><tbody>${(C.aw || []).filter((w) => w[k]).map((w) => `<tr data-who="${w[k][0]}" class="${w[k][0] ? '' : 'you'}"><td>${w.y}</td><td>${esc(w[k][1])}</td></tr>`).join('') || '<tr><td>Nobody yet</td></tr>'}</tbody></table>`);
}
function aboutEvent(id) {
  const e = eventAt(id);
  const mine = C.cups.filter((c) => c.ev === id);
  card(`<div class="cr-say">${trophy(e, wide(320), false, true)}<h1>${esc(e.name)}</h1><p>${TOURS[e.t].name}${e.kind !== e.t ? ` · ${e.label}` : ''} · Week ${e.w}</p><p class="big">${esc(e.says)}</p>${mine.length ? `<p>Yours in ${mine.map((c) => c.y).join(', ')}</p>` : ''}</div>
    <img class="cr-pic" src="${photo(e.place)}" alt="${esc(places(e))}">
    <div class="cr-grid">${[['Where', places(e)], ['Purse', purseOf(e) ? money(purseOf(e)) : 'The title'], ...(purseOf(e) ? [['To the Winner', money(purseOf(e) * moneyShare(1))]] : []), ['Asks For', W.asksFor(e.place).map(skillName).join(', ')]].map(([n, v]) => `<div><small>${n}</small><b>${esc(v)}</b></div>`).join('')}${stars(e)}</div>
    ${W.waysIn(C, W.you(C), e).length ? `<h4>${W.barred(C, e) ? 'How to Get In' : 'You’re In'}</h4><ul class="cr-ways">${W.waysIn(C, W.you(C), e).map(([s, on]) => `<li class="${on ? 'on' : ''}">${s}</li>`).join('')}</ul><p class="cr-note">Any one of these will do.</p>` : ''}
    ${ofEvent(C, id).low ? `<p class="cr-note">Lowest winner: ${toPar(ofEvent(C, id).low[0])}, by ${ofEvent(C, id).low[1] ? esc(ofEvent(C, id).low[2]) : 'you'} in ${ofEvent(C, id).low[3]}.</p>` : ''}<h4>Past Winners</h4><table class="cr-table tight"><tbody>${(C.champs[id] || []).map(([y, pid, n, d]) => `<tr data-who="${pid}" class="${pid === 0 ? 'you' : ''}"><td>${y}</td><td>${esc(n)}</td><td>${par(d)}</td></tr>`).join('') || '<tr><td>Nobody yet</td></tr>'}</tbody></table>`);
}

// ── What a tap does ──
async function tap(e) {
  const b = e.target.closest('button, [data-who], [data-ev], [data-mail], [data-go]');

  if (!b) return e.target.id === 'crCard' && card(null);
  const d = b.dataset;
  api.sound?.();
  if (d.do === 'shut') return card(null);
  if (d.do === 'music') return void (api.music?.(!api.music()), top());
  if (busy && d.do !== 'out') return;
  if (d.tab) {
    page = d.tab === 'home' && C.T ? 'event' : d.tab;
    return draw();
  }
  if (d.sub) {
    const [k, v] = d.sub.split(':');
    sub[k] = v;
    if (k === 'store') (page = 'store'), card(null);
    if (d.go) page = d.go;
    return draw();
  }
  if (d.prize) return aboutPrize(d.prize);
  if (d.mail) return post(C.mail.find((m) => m.at === d.mail));
  if (d.hire) {
    const c = caddieOf(d.hire);
    if (W.caddieShut(C, c)) return;
    C.cad = c.id;
    save();
    api.cheer?.();
    return draw(true);
  }
  if (d.camp) return card(Climb.aboutCamp(C, d.camp));
  if (d.aim) {
    Climb.aimFor(C, d.aim);
    save();
    card(null);
    return draw(true);
  }
  if (d.look) return lookTap(d);
  if (d.type || d.holes) {
    if (d.type) pick.type = d.type;
    else pick.holes = +d.holes;
    return draw(true);
  }
  if (d.style) {
    style = d.style;
    return draw(true);
  }
  if (d.stats != null) {
    card(null);
    if (page !== 'stats') sub.from = page;
    sub.who = d.stats;
    page = 'stats';
    return draw();
  }
  if (d.sign) {
    if (sign(C, d.sign)) {
      save();
      api.dress();
      api.toast(`You’re wearing ${SPONSORS[d.sign].name} now`, 'good', 2600);
    }
    return draw(true);
  }
  if (d.zip) {
    card(null);
    C.zip = C.zip === 'open' ? '' : 'open';
    save();
    api.dress();
    return draw(true);
  }
  if (d.learn != null) {
    if (W.learn(C, +d.learn)) save();
    return draw(true);
  }
  if (d.hard) {
    pick.level = d.hard;
    return draw(true);
  }
  if (d.slot) return locker(d.slot);
  if (d.ask) return askBuy(ITEMS.find((q) => q.id === d.ask));
  if (d.buy || d.use) {
    const i = ITEMS.find((q) => q.id === (d.buy || d.use));
    card(null);
    if (d.buy ? buy(C, i) : owns(C, i) && (C.on[i.slot] = i.id)) {
      save();
      api.dress();
      if (d.buy) api.toast(`${i.name}: yours`, 'good', 2200);
    }
    return draw(true);
  }
  if (d.enter) return enter(eventAt(d.enter), false);
  if (d.auto) return askAuto(eventAt(d.auto));
  if (d.sim) return +d.sim > 99 ? askAuto(null, +d.sim) : simulate(+d.sim);
  if (d.who != null) return about(+d.who);
  if (d.ev) return aboutEvent(d.ev);
  const DO = {
    told: () => {
      sub.told = 1;
      if (page === 'how') page = 'golfer';
      draw();
    },
    how: () => {
      page = 'how';
      draw();
    },
    back: () => {
      page = sub.from || 'golfer';
      draw();
    },
    out: () => (close(), api.out()),
    start: () => {
      const name = [typed('crName'), typed('crLast')].filter(Boolean).join(' ') || 'Sam Fairley';
      const home = ($('crHome').value || '').trim() || 'Parts Unknown';
      b.textContent = 'Making 300 Golfers…';
      b.disabled = true;
      setTimeout(() => {
        C = W.newCareer({ name, home, type: pick.type, holes: pick.holes, level: pick.level, wear: L.wear, build: L.build });
        api.dress();
        C.face = api.picture();
        save();
        page = 'home';
        draw();
      }, 60);
    },
    name: askName,
    look: askLook,
    looksure: askLooked,
    lookmore: () => askLook(true),
    looked: () => {
      Object.assign(C, { wear: L.wear, build: L.build });
      api.dress();
      C.face = api.picture() || C.face;
      save();
      card(null);
      draw(true);
    },
    named: () => {
      const name = [typed('crName'), typed('crLast')].filter(Boolean).join(' ');
      if (!name) return api.toast('A name needs something in it');
      W.rename(C, name, typed('crHome') || W.you(C).h);
      save();
      card(null);
      draw(true);
      api.toast(`You’re ${name}`, 'good', 2000);
    },
    rest: () => askWeek(C.week + 1),
    go: () => (card(null), week(+d.to - C.week)),
    auto: () => (card(null), +d.to ? simulate(+d.to) : enter(eventAt(d.to), true)),
    skip: () => {
      const w = Object.values(EVENTS).flat().filter((q) => q.w > C.week && !W.barred(C, q)).sort((x, y) => x.w - y.w)[0];
      askWeek(w ? w.w : WEEKS + 1);
    },
    play: () => api.play(b, ready()),
    next: () => {
      const ended = say?.kind === 'result';
      say = null;
      page = C.T ? 'event' : 'home';
      if (!C.T && C.week > WEEKS) return endYear();
      draw();
      if (ended) turnWeek(C.week - 1, C.year);
    },
    pro: () => {
      W.turnPro(C);
      save();
      DO.next();
    },
    quit: () => {
      if (!confirm('Withdraw from this tournament? It counts as a start, and you get nothing for it.')) return;
      const event = eventAt(C.T.ev);
      const res = W.withdraw(C);
      api.leave();
      save();
      say = { kind: 'result', o: { event, res, got: [] } };
      draw();
    },
    retire: () => {
      if (!confirm('Retire for good? Your record stays in the books.')) return;
      say = null;
      W.retire(C);
      save();
      page = 'home';
      draw();
    },
    wipe: () => {
      if (!confirm('Start again? This career, its trophies and its records are deleted for good.')) return;
      say = null;
      C = null;
      W.saveCareer(null);
      localStorage.removeItem('pureSwing.careerNow');
      api.leave();
      page = 'home';
      draw();
    },
  };
  DO[d.do]?.();
}
function week(n) {
  const from = C.week;
  const { year } = C;
  for (let k = 0; k < n && C.week <= WEEKS; k++) W.passWeek(C);
  save();
  if (C.week > WEEKS) return endYear();
  draw();
  turnWeek(from, year);
}
function endYear() {
  const o = W.endSeason(C);
  save();
  say = { kind: 'year', o };
  draw();
}
function enter(e, auto) {
  C.face = api.picture() || C.face;
  W.enter(C, e);
  save();
  page = 'event';
  draw();
  if (auto) simulate(999);
}
/** The next n holes played for you (999: all there is left of it), each coming up in turn. */
async function simulate(n) {
  const T = ready();
  api.leave(); // (a hole you were in the middle of is played for you from the tee)
  busy = true;
  const all = n > 99;
  let list = [];
  let got = [];
  let o = null;
  const first = T.round;
  while (C.T && n-- > 0) {
    const holes = COURSES[T.course].holes;
    const i = T.scores.length;
    standings(T, holes); // (makes the field's cards, if they're not made yet)
    const r = W.simYours(C, T, holes, i, style);
    T.scores.push(r.score);
    T.sim.push(i);
    list.push({ n: i + 1, score: r.score, d: r.score - holes[i].par, how: r.how });
    T.out2 = list;
    T.news = `Hole ${i + 1}: ${r.how}.`;
    const end = T.scores.length >= holes.length;
    if (!all || end) {
      draw();
      await new Promise((ok) => setTimeout(ok, all ? 420 : 190));
    }
    if (end) {
      o = finishRound(holes);
      got = got.concat(o.got);
      list = [];
      if (!all) break;
      if (C.T) ready();
    }
  }
  busy = false;
  if (C.T) C.T.out2 = list.length ? list : null;
  save();
  if (o) return tell({ ...o, got });
  draw();
}
function finishRound(holes) {
  const { T } = C;
  const o = W.roundIn(C, holes);
  T.who = null;
  T.news = '';
  T.out2 = null;
  return o;
}
/** What came of a round, or of the whole thing. */
function tell(o) {
  say = { kind: o.over ? 'result' : 'round', o };
  page = C.T ? 'event' : 'home';
  if (o.res?.won) api.cheer();
  draw();
}

/** You've holed out (main.js says so): on the card, and up with the board. Gives true if that was the last of the round. */
export function holed(score, name, how = null) {
  const { T } = C;
  const holes = COURSES[T.course].holes;
  (T.hs ||= [])[T.scores.length] = how;
  T.scores.push(score);
  T.news = `${name.replace('!', '')}.`;
  T.out2 = null;
  const end = T.scores.length >= holes.length;
  if (end) {
    const o = finishRound(holes);
    save();
    return () => (api.leave(), open(api, 'event'), tell(o));
  }
  save();
  return () => open(api, 'event');
}
/** A record of yours, in the career: kind, how far, and which way's better. Gives true if it's a new one. */
export function record(kind, v, low = false) {
  const was = C.rec[kind];
  if (was != null && (low ? v >= was : v <= was)) return false;
  C.rec[kind] = v;
  return was != null;
}
/** For Your Bests. */
export function summary() {
  const c = C || W.loadCareer();
  if (!c) return null;
  const me = W.you(c);
  return { name: me.n, K: me.K, cups: c.cups.length, rec: c.rec, legacy: W.legacy(me) };
}

const CSS = `
#career { position: fixed; inset: 0; z-index: 45; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto 1fr auto; background: #0c1611; color: var(--cream); font-size: 14.5px; line-height: 1.35; }
#career.hidden { display: none; }
#career * { box-sizing: border-box; }
#career :is(h1, h2, h3, h4) { font-family: var(--cond); font-weight: 700; line-height: 1.05; margin: 0; text-wrap: balance; }
#career small { color: var(--muted); font-size: 12.5px; }
#career button { font-family: var(--cond); }
#career button:focus-visible, #career [data-who]:focus-visible { outline: 2px solid var(--flag); outline-offset: 2px; }
#crTop { display: flex; align-items: center; gap: 10px; padding: calc(var(--safe-t, 0px) + 8px) calc(var(--safe-r) + 14px) 8px calc(var(--safe-l) + 8px); background: #101d16; border-bottom: 1px solid rgba(255,255,255,0.08); }
.cr-x { width: 40px; height: 40px; flex: none; display: grid; place-items: center; color: var(--cream); border-radius: 50%; }
.cr-x svg { width: 24px; height: 24px; }
.cr-id { flex: 1; min-width: 0; } .cr-id b { display: block; font: 700 20px/1.05 var(--cond); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .cr-id small { white-space: nowrap; display: block; overflow: hidden; text-overflow: ellipsis; } button.cr-id { text-align: left; padding: 0; color: inherit; } .cr-pen { padding: 6px 10px; border-radius: 8px; background: rgba(255,255,255,0.12); color: var(--cream); font-weight: 600; font-size: 14px; vertical-align: 5px; } .cr-two .wide { grid-column: 1 / -1; }
.cr-sum { display: flex; gap: 16px; text-align: right; } .cr-sum span { display: flex; flex-direction: column; } .cr-sum small { font-size: 11.5px !important; white-space: nowrap; } .cr-sum b { font: 700 19px/1.1 var(--cond); font-variant-numeric: tabular-nums; } .cr-sum .lit b { color: var(--flag); }
#crBody { overflow-y: auto; padding: 16px calc(var(--safe-r) + 16px) 28px calc(var(--safe-l) + 16px); scrollbar-width: thin; scrollbar-color: rgba(255,255,255,0.2) transparent; }
#crBody > * { max-width: 1080px; margin-inline: auto; }
#career[data-page="home"] #crBody { padding-top: 0; }
#crBody > .cr-cover { max-width: none; margin: 0 calc(0px - var(--safe-r) - 16px) 14px calc(0px - var(--safe-l) - 16px); position: relative; overflow: hidden; min-height: min(640px, calc(100dvh - 190px)); display: grid; align-items: end; background: linear-gradient(90deg, rgba(6,12,9,0.93) 0, rgba(6,12,9,0.72) 36%, rgba(6,12,9,0.1) 68%), linear-gradient(0deg, #0c1611 0, transparent 34%), var(--pic) center/cover; }
.cr-cover .say { position: relative; z-index: 2; width: min(620px, 56%); padding: 34px 0 30px max(calc(var(--safe-l) + 24px), calc(50% - 540px)); box-sizing: content-box !important; }
#career .cr-cover h1 { font: 800 italic clamp(38px, 5.4vw, 74px)/0.92 var(--cond); text-transform: uppercase; letter-spacing: -0.01em; text-wrap: balance; text-shadow: 0 2px 24px rgba(0,0,0,0.5); }
.cr-cover .ch { margin: 0 0 12px; font: 600 16px/1.1 var(--cond); color: var(--flag); } .cr-cover .ch b { color: var(--cream); margin-left: 10px; font-weight: 600; }
.cr-cover .tell { margin: 14px 0 0; font-size: 17px; line-height: 1.45; max-width: 54ch; text-shadow: 0 1px 8px rgba(0,0,0,0.6); }
.cr-cover .jab { margin: 14px 0 0; font: italic 600 21px/1.2 var(--cond); color: #ffd9a0; cursor: pointer; max-width: 46ch; } .cr-cover .jab small { font: 500 13px/1 var(--sans, inherit); white-space: nowrap; margin-left: 4px; color: rgba(255,255,255,0.7) !important; }
.cr-cover .bill { display: flex; align-items: center; gap: 12px; margin: 18px 0 0; padding: 10px 14px 10px 8px; border-radius: 12px; background: rgba(5,11,8,0.66); cursor: pointer; } .cr-cover .bill > span:not(.cr-stars) { flex: 1; min-width: 0; } .cr-cover .bill em { font: 600 14px/1 var(--cond); font-style: normal; color: var(--flag); } .cr-cover .bill b { display: block; font: 700 25px/1.05 var(--cond); margin: 3px 0; } .cr-cover .bill small { display: block; color: rgba(255,255,255,0.75); }
.cr-stars { flex: none; text-align: center; } .cr-stars small { display: block; } .cr-stars i { display: flex; gap: 3px; margin-top: 4px; } .cr-stars u { width: 11px; height: 14px; background: rgba(255,255,255,0.18); clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 72%, 0 100%); } .cr-stars u.on { background: var(--flag); } .cr-cal .cr-stars small { display: none; } .cr-cal .cr-stars { display: block; } .cr-cal .cr-stars u { width: 8px; height: 10px; } .cr-grid .cr-stars { text-align: left; }
.duel { position: absolute; inset: 0; z-index: 1; pointer-events: none; } .duel canvas { position: absolute; bottom: 0; height: 88%; width: auto; filter: drop-shadow(0 10px 26px rgba(0,0,0,0.55)); -webkit-mask-image: linear-gradient(#000 82%, transparent 99%); mask-image: linear-gradient(#000 82%, transparent 99%); animation: crin 0.55s cubic-bezier(.2,.8,.2,1) both; }
.duel canvas.you { right: 19%; z-index: 2; height: 94%; } .duel canvas.him { right: -7%; --flip: -1; animation-delay: 0.12s; } .duel.alone canvas.you { right: 4%; } @keyframes crin { from { opacity: 0; transform: translateX(calc(40px * var(--flip, 1))) scaleX(var(--flip, 1)); } to { transform: scaleX(var(--flip, 1)); } }
.duel .tag { position: absolute; bottom: 20px; z-index: 3; text-align: center; pointer-events: auto; cursor: pointer; text-shadow: 0 2px 10px #000; } .duel .tag b { display: block; font: 800 italic 30px/1 var(--cond); text-transform: uppercase; } .duel .tag small { color: rgba(255,255,255,0.85) !important; } .duel .tag.you { right: 31%; } .duel .tag.him { right: 6%; }
.cr-stats.five { grid-template-columns: repeat(5, 1fr); margin-bottom: 16px; } .cr-stats [data-go] { cursor: pointer; }
.cr-line { margin: 0; color: var(--muted); font-size: 16px; line-height: 1.45; } .cr-line b { display: block; color: var(--cream); font: 700 24px/1.1 var(--cond); margin-bottom: 4px; }
.cr-path > div { display: grid; grid-template-columns: 30px 1fr; gap: 12px; align-items: start; position: relative; padding: 5px 0; color: var(--muted); } .cr-path i { width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; font: 700 15px/1 var(--cond); font-style: normal; background: #1b2d23; position: relative; z-index: 1; } .cr-path > div:not(:last-child)::before { content: ''; position: absolute; left: 13px; top: 20px; bottom: -14px; width: 2px; background: #1b2d23; } .cr-path .done i { background: #7c6a2c; color: #fff; } .cr-path .done::before { background: #7c6a2c !important; } .cr-path b { font: 600 17px/28px var(--cond); } .cr-path .done b { color: var(--cream); } .cr-path .here { color: var(--cream); } .cr-path .here i { background: var(--flag); color: #1a1406; } .cr-path .here b { font-size: 23px; } .cr-path small { display: block; font-size: 14px !important; line-height: 1.4; } .cr-path .next { color: var(--flag) !important; margin-top: 4px; }
.cr-pic { display: block; width: 100%; aspect-ratio: 16/8; object-fit: cover; border-radius: 10px; margin: 14px 0; } .cr-ways { list-style: none; margin: 0; padding: 0; } .cr-ways li { padding: 7px 0 7px 26px; position: relative; color: var(--muted); border-top: 1px solid rgba(255,255,255,0.08); } .cr-ways li::before { content: ''; position: absolute; left: 4px; top: 12px; width: 11px; height: 11px; border-radius: 50%; border: 2px solid var(--muted); box-sizing: border-box; } .cr-ways .on { color: var(--cream); } .cr-ways .on::before { background: var(--flag); border-color: var(--flag); }
.cr-letter { padding: 26px 24px 20px; border-radius: 4px; text-align: center; background: #efe7d3; color: #2b2619; font: 17px/1.5 Georgia, 'Times New Roman', serif; box-shadow: 0 18px 40px rgba(0,0,0,0.5); } .cr-letter .trophy { margin: 0 auto 8px; } #career .cr-letter h2 { font: 600 24px/1.2 Georgia, serif; margin-bottom: 14px; } .cr-letter p { text-align: left; } .cr-letter .sign { text-align: right !important; font-style: italic; } .cr-letter.grand { background: #f6f4ec; border: 6px double #b99a4a; } .cr-letter.no { filter: saturate(0.5); } .cr-letter.loud { background: linear-gradient(160deg, #1446a0, #0a2a66); color: #fff; font: 600 20px/1.35 var(--cond); } #career .cr-letter.loud h2 { font: 800 italic 34px/1 var(--cond); text-transform: uppercase; }
#crCard > .in:has(.cr-letter) .cr-go { margin: 16px auto 0; } #crCard > .in:has(.cr-letter) .cr-x { color: #6b6250; z-index: 1; top: 24px; right: 24px; }
.cr-chapter { position: absolute; inset: 0; z-index: 6; display: grid; place-items: center; text-align: center; padding: 24px; cursor: pointer; background: linear-gradient(rgba(4,9,7,0.62), rgba(4,9,7,0.86)), var(--pic) center/cover; animation: crfade 0.5s both; transition: opacity 0.4s; } .cr-chapter.out { opacity: 0; } .cr-chapter small { display: block; font: 600 20px/1 var(--cond) !important; color: var(--flag) !important; animation: crup 0.7s 0.25s both; } #career .cr-chapter h1 { font: 800 italic clamp(44px, 9vw, 112px)/0.9 var(--cond); text-transform: uppercase; margin: 14px 0 18px; animation: crup 0.8s 0.4s both; } .cr-chapter p { font-size: 19px; line-height: 1.45; max-width: 44ch; margin: 0 auto; animation: crup 0.8s 0.9s both; } .cr-chapter b { display: inline-block; margin-top: 34px; font: 600 16px/1 var(--cond); color: rgba(255,255,255,0.7); animation: crfade 0.6s 1.7s both; } @keyframes crfade { from { opacity: 0; } }
.cr-note-on[aria-pressed="true"] .off { display: none; } .cr-note-on[aria-pressed="false"] { opacity: .55; }
@media (prefers-reduced-motion: reduce) { .duel canvas, .cr-chapter, .cr-chapter * { animation-duration: 0.01s !important; animation-delay: 0s !important; } }
@media (max-width: 760px) { #crBody > .cr-cover { min-height: 0; padding-top: min(74vw, 42dvh); background: linear-gradient(0deg, #0c1611 0 34%, rgba(12,22,17,0.72) 56%, rgba(12,22,17,0) 78%), var(--pic) center top/auto 62% no-repeat #0c1611; } .cr-cover .say { width: auto; padding: 0 16px 12px; } .duel { bottom: auto; height: min(88vw, 50dvh); } .duel canvas, .duel canvas.you { height: 100%; } .duel canvas.you { right: auto; left: -14%; } .duel canvas.him { right: -14%; } .duel.alone canvas.you { left: 12%; } .duel .tag b { font-size: 22px; } .duel .tag { bottom: auto; top: 12px; } .duel .tag.you { right: auto; left: 14px; text-align: left; } .duel .tag.him { right: 14px; text-align: right; } .cr-cover .tell { font-size: 16px; } .cr-cover .bill b { font-size: 21px; } .cr-stats.five b { font-size: 21px; } .cr-stats.five small { font-size: 11.5px; } }
@media (max-height: 460px) { #crBody > .cr-cover { min-height: calc(100dvh - 96px); } .cr-cover .say { padding-block: 12px; } #career .cr-cover h1 { font-size: 32px; } .cr-cover .tell { font-size: 14.5px; margin-top: 8px; } .cr-cover .jab { display: none; } .cr-cover .bill { margin-top: 10px; padding-block: 4px; } .cr-cover .bill .trophy { width: 40px !important; height: 40px !important; } }
#crTabs { display: flex; background: #101d16; border-top: 1px solid rgba(255,255,255,0.08); padding-bottom: var(--safe-b); } #crTabs:empty { display: none; }
#crTabs button { position: relative; flex: 1; display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 8px 2px 7px; color: var(--muted); font: 600 13px/1 var(--cond); }
#crTabs svg { width: 22px; height: 22px; } @media (max-width: 430px) { #crTabs button { flex: 1 1 auto; min-width: 0; padding-inline: 0; font-size: 12px; } } #crTabs [aria-selected="true"] { color: var(--flag); } #crTabs i { position: absolute; top: 7px; left: calc(50% + 11px); width: 8px; height: 8px; border-radius: 50%; background: var(--flag); }
.cf { display: inline-block; flex: none; width: 30px; height: 30px; margin-right: 9px; border-radius: 50%; vertical-align: middle; background: #22362c url(models/faces.jpg) 0 0 / 1600% 2000%; }
.cf.me.none { background: #2c4a3c; display: inline-flex; align-items: center; justify-content: center; font: italic 700 12px/1 var(--head, inherit); color: #fff; } .cr-mt .who .cf.none { display: flex; } .cf.me { background-size: cover; box-shadow: 0 0 0 2px var(--flag); } .cf.mid { width: 52px; height: 52px; } .cf.big { width: 92px; height: 92px; margin-right: 16px; }
.cr-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 32px; align-items: start; } .cr-cols > section { min-width: 0; }
#career h4 { font-size: 16px; margin: 20px 0 8px; } #career .cr-cols > section > h4:first-child { margin-top: 0; }
.cr-note { color: var(--muted); font-size: 13.5px; max-width: 68ch; margin: 10px 0; } .cr-note.warn { color: #ffb35c; }
.cr-week { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 12px; } .cr-week h2 { font-size: 30px; } .cr-week h2 small { font-size: 16px; }
.cr-en { display: flex; align-items: center; gap: 8px; flex: 0 1 200px; } .cr-en b { font: 700 17px/1 var(--cond); min-width: 26px; text-align: right; }
.cr-bar { position: relative; flex: 1; display: block; height: 8px; border-radius: 4px; background: rgba(255,255,255,0.12); overflow: hidden; } .cr-bar i { position: absolute; left: 0; top: 0; bottom: 0; background: #e9e4d4; } .cr-bar i.more { background: var(--flag); } .cr-bar.high i { background: #59c585; } .cr-bar.mid i { background: #f0b93c; } .cr-bar.low i { background: #ef5a45; }
.cr-tick { padding: 16px; border-radius: 14px; background: #16271e; margin-bottom: 10px; } .cr-tick.big { background: linear-gradient(135deg, #2b2a17, #16271e 70%); }
.cr-tick .t { display: flex; gap: 14px; align-items: center; } .cr-tick .t > div { min-width: 0; } .cr-tick .t small { display: block; } .cr-tick h3 { font-size: 27px; margin: 4px 0 5px; } .cr-tick em { display: flex; align-items: center; gap: 6px; font: 600 14px/1 var(--cond); font-style: normal; color: var(--muted); } .trophy { flex: none; }
.cr-acts { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 12px; } .cr-acts span { color: var(--muted); font-size: 13px; }
.cr-acts button, .cr-set button { padding: 12px 16px; border-radius: 10px; background: rgba(255,255,255,0.1); color: var(--cream); font-weight: 600; font-size: 16.5px; line-height: 1; } .cr-acts button:hover { background: rgba(255,255,255,0.17); } .cr-acts button.main { background: var(--flag); color: #1a1406; font-weight: 700; padding-inline: 30px; } .cr-acts button:disabled { opacity: 0.45; }
.cr-go { display: block; width: 100%; max-width: 440px; padding: 15px; border-radius: 12px; background: var(--flag); color: #1a1406; font-weight: 700; font-size: 20px; line-height: 1; margin: 18px 0 10px; } .cr-go:disabled { opacity: 0.5; }
.cr-quiet { padding: 12px 4px; color: var(--muted); font-weight: 600; font-size: 15px; text-decoration: underline; text-underline-offset: 3px; }
.cr-none { padding: 20px 16px; border-radius: 14px; background: #16271e; } .cr-none b { display: block; font: 700 21px/1.1 var(--cond); margin-bottom: 4px; }
.cr-also, .cr-riv { display: flex; align-items: center; gap: 10px; padding: 9px 0; border-top: 1px solid rgba(255,255,255,0.08); cursor: pointer; } .cr-also > span, .cr-riv > span:nth-of-type(1) { flex: 1; min-width: 0; } .cr-also b, .cr-riv b { display: block; font: 600 17px/1.15 var(--cond); } .cr-also > small { text-align: right; }
.cr-riv .h2h { text-align: right; } .cr-riv .h2h b { font-size: 24px; font-variant-numeric: tabular-nums; }
#career em.hot, #career em.cold { font: 600 12.5px/1 var(--cond); font-style: normal; padding: 2px 6px; border-radius: 5px; background: rgba(255,106,61,0.2); color: #ff9a6b; } #career em.cold { background: rgba(95,160,220,0.2); color: #9ccdf3; } #career b.hot { color: #ff9a6b; }
.cr-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1px; border-radius: 12px; overflow: hidden; } .cr-stats div { background: #16271e; padding: 11px 6px; text-align: center; } .cr-stats small { display: block; } .cr-stats b { font: 700 25px/1.1 var(--cond); font-variant-numeric: tabular-nums; } .cr-stats i { font-style: normal; font-size: 16px; color: var(--flag); margin-left: 4px; }
.cr-climb { --k: 0%; display: inline-grid; grid-template-columns: 1fr auto; align-items: baseline; gap: 3px 6px; min-width: 62px; text-align: left; } .cr-climb b { color: var(--t); font-variant-numeric: tabular-nums; } .cr-climb i { font: 600 12px/1 var(--cond); color: #7fd49a; } .cr-climb u { grid-column: 1 / -1; height: 4px; border-radius: 2px; background: linear-gradient(90deg, var(--t) var(--k), rgba(255,255,255,0.12) var(--k)); }
.cr-tiers { display: flex; flex-wrap: wrap; gap: 4px 16px; margin: 10px 0 12px; font-size: 13px; color: var(--muted); } .cr-tiers b { color: var(--t); margin-right: 5px; font-weight: 600; } .cr-table .tier td:first-child { padding: 14px 6px 5px; text-align: left; font: 700 17px/1 var(--cond); color: var(--t) !important; border-bottom: 2px solid var(--t); }
.cr-tale { padding: 14px; border-radius: 12px; background: linear-gradient(160deg, #22382d, #15251d); margin-bottom: 10px; } .cr-tale .vs { display: flex; align-items: flex-start; justify-content: center; gap: 16px; text-align: center; } .cr-tale .vs > span { flex: 1 1 0; max-width: 190px; cursor: pointer; } .cr-tale .vs .cf { margin: 0 auto 6px; display: block; } .cr-tale .vs b { display: block; font: 700 18px/1.1 var(--cond); } .cr-tale .vs small { display: block; margin-top: 2px; } .cr-tale .vs em { align-self: center; font: 800 30px/1 var(--cond); font-style: normal; color: var(--flag); white-space: nowrap; } .cr-tale .vs em i { font: 500 14px/1 var(--sans); color: var(--muted); margin: 0 5px; } .cr-tale .say h3 { font: 700 22px/1.1 var(--cond); margin: 14px 0 7px; } .cr-tale p { margin: 0; line-height: 1.45; color: #d5dcd2; } .cr-tale.big .say h3 { font-size: 30px; } .cr-tale ul { list-style: none; margin: 12px 0 0; padding: 0; } .cr-tale li { display: grid; grid-template-columns: 76px 1fr; align-items: baseline; padding: 7px 0; border-top: 1px solid rgba(255,255,255,0.09); } 
.cr-head { display: flex; gap: 12px; padding: 11px 0; border-top: 1px solid rgba(255,255,255,0.08); cursor: pointer; } h4 + .cr-head { border-top: 0; } .cr-head > i { flex: none; width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; background: var(--c); font: 700 17px/1 var(--cond); font-style: normal; color: #fff; } .cr-head p { margin: 0 0 4px; line-height: 1.4; } .cr-head small b { color: var(--cream); font-weight: 600; }
.cr-tips { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; text-align: center; } .cr-tips > div { padding: 10px 6px; border-radius: 10px; background: #1a2b23; cursor: pointer; } .cr-tips .cf { margin: 6px auto; display: block; } .cr-tips b { display: block; font: 600 16px/1.1 var(--cond); min-height: 2.2em; } .cr-talk > div { display: flex; gap: 11px; padding: 10px 0; border-top: 1px solid rgba(255,255,255,0.08); cursor: pointer; align-items: flex-start; } .cr-talk .cf { flex: none; } .cr-talk span { color: #cbd3c9; line-height: 1.4; } .cr-talk b { display: block; font: 700 18px/1.15 var(--cond); color: var(--cream); }
.cr-one { display: flex; gap: 20px; align-items: center; } .cr-one > div { flex: none; text-align: center; cursor: pointer; } .cr-one .cf { display: block; margin: 0 auto 8px; } .cr-one > div > small { display: block; margin-top: 3px; } .cr-one ol { margin: 0; padding: 0; list-style: none; flex: 1; min-width: 0; } .cr-one li { padding: 7px 0; border-top: 1px solid rgba(255,255,255,0.09); color: #cbd3c9; } .cr-one li:first-child { border: 0; } .cr-one li b { display: block; font: 700 18px/1.15 var(--cond); color: var(--cream); }
@media (max-width: 560px) { .cr-table:not(.tight) tr > :nth-child(3):nth-last-child(4) { display: none; } .cr-table:not(.tight) td:nth-child(2) .cf { float: left; margin-bottom: 4px; } }
.cr-news { list-style: none; margin: 0; padding: 0; } .cr-news li { padding: 8px 0; border-top: 1px solid rgba(255,255,255,0.08); } .cr-news li[data-who] { cursor: pointer; } .cr-news small { display: block; } .cr-news .me { color: #ffe3a1; }
.cr-seg { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; } .cr-seg button { padding: 10px 14px; border-radius: 9px; background: rgba(255,255,255,0.07); color: var(--muted); font-weight: 600; font-size: 16px; line-height: 1; } .cr-seg button[aria-pressed="true"] { background: var(--cream); color: #14201a; } .cr-seg.small button { padding: 8px 12px; font-size: 15px; }
.cr-cal { display: grid; grid-template-columns: repeat(auto-fill, minmax(310px, 1fr)); gap: 0 28px; } .cr-cal > div { display: flex; align-items: center; gap: 10px; padding: 8px; border-top: 1px solid rgba(255,255,255,0.08); cursor: pointer; } .cr-cal em { width: 20px; font: 600 15px/1 var(--cond); font-style: normal; color: var(--muted); text-align: right; } .cr-cal span { flex: 1; min-width: 0; } .cr-cal b { display: block; font: 600 17px/1.1 var(--cond); } .cr-cal > div > small { text-align: right; } .cr-cal .past:not(:hover) span { opacity: 0.6; } .cr-cal .now { background: rgba(255,200,60,0.12); border-radius: 8px; } .cr-cal .big b { color: #ffdf8e; } #career .won { color: var(--flag); }
.cr-table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; } .cr-table th { position: sticky; top: -16px; z-index: 1; background: #0c1611; text-align: right; font: 600 13px/1 var(--cond); color: var(--muted); padding: 9px 6px; } .cr-table td { text-align: right; padding: 6px; border-top: 1px solid rgba(255,255,255,0.07); } .cr-table :is(td, th):nth-child(-n+2) { text-align: left; } .cr-table :is(td, th):first-child { width: 42px; color: var(--muted); } .cr-table.tight :is(td, th) { text-align: left; width: auto; } .cr-table tr[data-who] { cursor: pointer; } .cr-table tr[data-who]:hover td { background: rgba(255,255,255,0.04); } .cr-table .you td { background: rgba(255,200,60,0.15); font-weight: 700; } .cr-table .pal td { background: rgba(255,255,255,0.05); } .cr-table .line td { text-align: center; color: #ffdf8e; font: 600 13px/1 var(--cond); padding: 7px; border-top: 1px dashed #ffdf8e; }
#career .under { color: #7fe39a; } #career .even { color: var(--cream); } #career .over { color: #ffab9c; }
.cr-me { display: flex; align-items: center; } .cr-me small { display: block; } .cr-me h2 { font-size: 28px; } .cr-ovr { display: flex; align-items: center; gap: 10px; margin-top: 8px; } .cr-ovr b { font: 700 42px/0.9 var(--cond); color: var(--flag); }
.cr-ap { display: flex; align-items: center; gap: 12px; margin: 16px 0 6px; } .cr-ap > b { font: 700 38px/1 var(--cond); color: var(--flag); } .cr-ap small { display: block; }
.cr-skills > div { display: grid; grid-template-columns: minmax(118px, 1.1fr) 1fr 58px 58px; gap: 10px; align-items: center; padding: 8px 0; border-top: 1px solid rgba(255,255,255,0.08); } .cr-skills b { font: 600 17px/1.1 var(--cond); display: block; } .cr-skills span > small { display: block; line-height: 1.2; } .cr-skills output { font: 700 19px/1 var(--cond); text-align: right; } .cr-skills output i { font-style: normal; font-size: 14px; color: var(--flag); margin-left: 3px; } .cr-skills button { padding: 7px 4px; border-radius: 9px; background: rgba(255,200,60,0.2); color: #ffdf8e; font-weight: 700; font-size: 17px; line-height: 1; } .cr-skills button small { display: block; font-size: 12px; margin-top: 2px; color: inherit; } .cr-skills button:disabled { background: rgba(255,255,255,0.06); color: var(--muted); }
.cr-skills.small > div { grid-template-columns: 110px 1fr 28px 14px; padding: 4px 0; border: 0; } .cr-skills.small b { font-size: 15px; } .cr-skills.small output { font-size: 16px; }
.cr-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 12px 10px; } .cr-grid small { display: block; } .cr-grid b { font: 700 20px/1.1 var(--cond); }
.cr-feats div { display: flex; align-items: center; gap: 10px; padding: 6px 0; border-top: 1px solid rgba(255,255,255,0.07); } .cr-feats span { flex: 1; } .cr-feats span small { margin-left: 8px; } .cr-feats b { font: 700 17px/1 var(--cond); color: #ffdf8e; min-width: 28px; text-align: right; } .cr-feats .done { opacity: 0.55; } .cr-feats.got b, #career .plus { color: var(--flag); }
.cr-set { display: flex; flex-wrap: wrap; gap: 10px; align-items: end; } .cr-set label { display: flex; flex-direction: column; gap: 5px; font-size: 13px; color: var(--muted); } .cr-set select { padding: 10px; border-radius: 9px; background: #1b2d23; color: var(--cream); border: 1px solid rgba(255,255,255,0.15); font: 600 15px var(--cond); } .cr-set .bad { color: #ff9c8e; }
.cr-shop { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 12px; } .cr-shop article { display: flex; flex-direction: column; gap: 4px; padding: 10px; border-radius: 14px; background: #16271e; } .cr-shop .on { box-shadow: inset 0 0 0 2px var(--flag); } .cr-shop .pic { height: 112px; display: grid; place-items: center; margin-bottom: 4px; border-radius: 9px; background: radial-gradient(circle at 50% 35%, #93a59a, #4d5f55); } .cr-shop .no .pic { filter: grayscale(0.8) brightness(0.6); } .cr-shop .pic svg { width: 96px; height: 96px; } .cr-shop canvas { width: 92%; height: 100px; } .cr-shop em { font: 600 13px/1 var(--cond); font-style: normal; color: var(--b); filter: brightness(1.25); } .cr-shop article > b { font: 700 19px/1.1 var(--cond); } .adds { flex: 1; display: flex; flex-direction: column; font-size: 13px; color: var(--muted); } .adds b { color: var(--cream); } .cr-shop button { margin-top: 6px; min-height: 42px; padding: 8px 6px; border-radius: 9px; background: var(--flag); color: #1a1406; font-weight: 700; font-size: 16px; line-height: 1.05; } .cr-shop button[data-use] { background: rgba(255,255,255,0.16); color: var(--cream); } .cr-shop button:disabled { background: rgba(255,255,255,0.07); color: var(--muted); }
#career[data-page="trophies"] #crBody { background: radial-gradient(120% 60% at 50% 0, #3a2618, transparent 70%), repeating-linear-gradient(90deg, #1d130c 0 118px, #140d08 118px 120px) #17100b; }
canvas.trophy { opacity: 0; transition: opacity 0.35s; } canvas.trophy.in { opacity: 1; } canvas[data-spin] { cursor: grab; }
.cr-pride { display: flex; align-items: center; gap: 22px; } .cr-pride > div { min-width: 0; } .cr-pride small { color: #bfa98a; } .cr-pride dl { display: flex; gap: 26px; margin: 18px 0 0; } .cr-pride dt { color: #bfa98a; font-size: 13px; } .cr-pride dd { margin: 2px 0 0; font: 700 26px/1 var(--cond); color: #ffe3ab; } @media (max-width: 560px) { .cr-pride { flex-direction: column; text-align: center; gap: 4px; } .cr-pride dl { justify-content: center; } } .cr-room h1 { font-size: 38px; color: #ffe3ab; } .cr-room p { color: #bfa98a; margin: 4px 0 0; }
.shelf > div { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(var(--w, 124px), 50%), 1fr)); gap: 26px 0; padding: 14px 0 0; } .shelf button { background: radial-gradient(closest-side at 50% 42%, rgba(255,205,130,0.11), transparent); display: flex; flex-direction: column; align-items: center; justify-content: end; color: #a8937a; padding: 0; text-align: center; } .shelf button::after { content: none; } .shelf .trophy { display: block; } .shelf .trophy { margin-bottom: -3px; } .shelf .won { background: radial-gradient(closest-side at 50% 42%, rgba(255,205,130,0.34), transparent); } .shelf b { width: 100%; border-top: 9px solid #4a3321; box-shadow: 0 -2px 0 #6d4c31; padding: 8px 5px 0; font: 600 15.5px/1.1 var(--cond); height: 54px; box-sizing: border-box; flex: none; } .shelf .won b { color: #ffe3ab; } .shelf h4 small { margin-left: 8px; }
.shelf.grand > div { padding-top: 26px; gap: 34px 0; } .shelf.grand button { position: relative; background: none; } .shelf.grand button::before { content: ''; position: absolute; inset: -26px 6% 70px; background: linear-gradient(rgba(255,226,170,0.2), rgba(255,214,150,0.05) 80%, transparent); clip-path: polygon(42% 0, 58% 0, 100% 100%, 0 100%); opacity: 0.45; } .shelf.grand .won::before { opacity: 1; } .shelf.grand .trophy { position: relative; } .shelf.grand b { font-size: 18px; }
.recs { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 10px; } .recs > div { display: grid; grid-template-columns: 1fr auto; gap: 8px 12px; align-items: center; padding: 12px 14px; border-radius: 12px; background: rgba(255,255,255,0.055); cursor: pointer; } .recs h5 { margin: 0; font: 600 16px/1.1 var(--cond); color: var(--muted); } .recs strong { font: 700 30px/0.9 var(--cond); text-align: right; } .recs strong i { font: 500 13px/1 var(--sans); color: var(--muted); margin-left: 4px; } .recs p { margin: 0; display: flex; align-items: center; gap: 9px; min-width: 0; } .recs p b { display: block; font: 600 17px/1.1 var(--cond); } .recs p small { display: block; font-size: 12.5px; line-height: 1.2; } .recs em { font: 500 13px/1 var(--sans); color: var(--muted); text-align: right; } .recs .mine { background: rgba(255,200,60,0.14); } .recs .mine em, .recs .mine strong { color: var(--flag); }
.cr-book td small { display: block; } .evs td:first-child { width: 48px; padding: 2px 0; } .evs .trophy { display: block; } .awards td, .evs td { vertical-align: middle; }
.cr-awards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; } .cr-awards > div { display: flex; flex-direction: column; align-items: center; gap: 5px; text-align: center; cursor: pointer; } .cr-awards b { font: 700 18px/1.1 var(--cond); } .cr-awards .mine b { color: var(--flag); } .cr-awards canvas { max-width: 100%; height: auto !important; aspect-ratio: 1; } .cr-prize h2 { margin: 4px 0 2px; font: 700 30px/1 var(--cond); color: #ffe3ab; } .cr-prize p { margin: 0 0 10px; }
.cr-shop .elite { position: relative; background: linear-gradient(170deg, #2b2716, #17211a 46%); box-shadow: inset 0 0 0 1px rgba(216,184,92,0.5); } .cr-shop .elite.on { box-shadow: inset 0 0 0 2px var(--flag); } .cr-shop .rare { position: absolute; left: 10px; top: 10px; z-index: 1; padding: 3px 7px 4px; border-radius: 4px; background: #d8b85c; color: #17130a; font: 700 12.5px/1 var(--cond); } .cr-shop button.no small { display: block; margin-top: 3px; font: 500 12.5px/1 var(--sans); opacity: 0.85; }
.cr-shop em, .cr-ask em, .cr-pick em { display: flex; align-items: center; gap: 4px; font: 600 13px/1 var(--cond); font-style: normal; color: color-mix(in srgb, var(--b) 70%, #fff); }
#crCard > .in:has(.cr-facepage) { width: min(880px, 100%); } #crCard > .in:has(.cr-facepage.sure) { width: min(520px, 100%); }
.cr-looks { display: grid; gap: 16px 24px; grid-template-columns: minmax(0, 1fr); margin-bottom: 12px; } @media (min-width: 700px) { .cr-looks { grid-template-columns: 300px minmax(0, 1fr); } .cr-looks > div:first-child { position: sticky; top: 0; align-self: start; } }
.cr-pair { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; max-width: 420px; margin: 0 auto 10px; } .cr-pair figure { margin: 0; text-align: center; } .cr-pair img { width: 100%; border-radius: 10px; display: block; border: 2px solid transparent; } .cr-pair .new img { border-color: var(--flag); } .cr-pair .same img { opacity: 0.55; } .cr-pair figcaption { margin-top: 5px; font: 600 15px/1 var(--cond); color: var(--muted); } .cr-pair .new figcaption { color: var(--flag); }
.cr-pair.one { grid-template-columns: minmax(0, 230px); justify-content: center; } .cr-try { display: flex; gap: 8px; justify-content: center; } .cr-try button { flex: 1; max-width: 200px; min-height: 40px; padding: 8px 10px; border-radius: 8px; background: rgba(255,255,255,0.1); color: inherit; font: 600 16px/1 var(--cond); } .cr-try button:disabled, .cr-lookacts button:disabled { opacity: 0.4; }
.cr-lk { margin-bottom: 11px; } .cr-lk small { display: flex; align-items: center; gap: 7px; min-height: 22px; color: var(--muted); font-size: 13px; margin-bottom: 4px; } .cr-lk small b { color: var(--cream); font-weight: 600; } .cr-lk small i { font-style: normal; font-size: 12px; opacity: 0.8; } .cr-lk .undo { min-height: 0; padding: 2px 6px; background: none; border: 0; color: var(--flag); font: 600 13.5px/1.2 var(--cond); text-decoration: underline; }
.cr-lk > div { display: flex; flex-wrap: wrap; gap: 7px; padding: 2px; } .cr-lk > div button { min-height: 36px; padding: 6px 11px; border-radius: 7px; background: rgba(255,255,255,0.07); border: 1.5px solid transparent; color: var(--cream); font: 600 15px/1 var(--cond); }
.cr-lk > div button.dot { width: 36px; padding: 0; border-radius: 50%; background: var(--c); } .cr-lk > div button.was { outline: 1.5px dashed rgba(255,255,255,0.55); outline-offset: 2px; } .cr-lk > div button[aria-checked="true"] { border-color: var(--flag); box-shadow: 0 0 0 1.5px var(--flag); }
.cr-lookacts { position: sticky; bottom: -20px; margin: 0 -20px -20px; padding: 12px 20px 16px; background: #14231b; border-top: 1px solid rgba(255,255,255,0.1); } .cr-facepage ul { margin: 12px 0 0; padding: 0; list-style: none; display: grid; gap: 4px; font-size: 16px; }
.pic { position: relative; } .pic i { display: block; width: 100%; aspect-ratio: 5 / 4; border-radius: inherit; background: url(models/store.webp) 0 0 / 800% auto; }
.adds { display: flex; flex-direction: column; } .adds b { color: var(--flag); }
.cr-gear { display: grid; grid-template-columns: minmax(200px, 300px) 1fr; gap: 28px; align-items: start; } .cr-gear h4:first-child { margin-top: 0 !important; } .cr-him { position: sticky; top: 0; } #crFig { aspect-ratio: 33 / 56; border-radius: 16px; overflow: hidden; background: #55675d; } #crFig canvas { width: 100%; height: 100%; display: block; }
.cr-slots { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 10px; } .cr-slots button { display: flex; flex-direction: column; align-items: stretch; gap: 3px; padding: 9px; border-radius: 13px; background: #16271e; color: var(--cream); text-align: left; } .cr-slots button:hover { background: #1d3327; } .cr-slots .pic { height: 84px; } .cr-slots b { font: 700 16px/1.1 var(--cond); } .cr-slots .adds { font: 400 12.5px/1.3 var(--body, inherit); color: var(--muted); flex: 1; } .cr-slots i { font: 600 13px/1 var(--cond); font-style: normal; color: var(--flag); padding-top: 5px; } .cr-slots .pic i { padding: 0; }
.cr-slots .pic, .cr-pick .pic, .cr-ask .pic { display: grid; place-items: center; border-radius: 9px; overflow: hidden; background: radial-gradient(circle at 50% 40%, #6f8679, #3d5045); } .cr-slots .pic canvas, .cr-pick .pic canvas, .cr-ask .pic canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.cr-pick { display: grid; gap: 8px; } .cr-pick button { display: flex; gap: 12px; align-items: center; padding: 8px; border-radius: 12px; background: rgba(255,255,255,0.06); color: var(--cream); text-align: left; } .cr-pick [aria-pressed="true"] { box-shadow: inset 0 0 0 2px var(--flag); } .cr-pick .pic { width: 110px; height: 84px; flex: none; } .cr-pick b { font: 700 18px/1.15 var(--cond); } .cr-pick .adds { font-family: var(--body, inherit); } .cr-pick .adds b { font-size: 13px; }
.cr-ask .pic { aspect-ratio: 5 / 4; max-height: 44vh; width: auto; margin-inline: auto; margin-bottom: 12px; } .cr-ask h2 { font-size: 30px; margin-top: 5px !important; } .cr-vs { margin: 12px 0 0; } .cr-vs div { display: flex; justify-content: space-between; padding: 7px 0; border-top: 1px solid rgba(255,255,255,0.1); } .cr-vs b { font: 700 18px/1.1 var(--cond); } .cr-vs .up { color: #7fd6a0; } .cr-vs .down { color: #ff8a7a; }
.cr-sums { display: flex; justify-content: space-between; margin: 14px 0; padding: 12px 14px; border-radius: 11px; background: rgba(0,0,0,0.25); } .cr-sums small { display: block; } .cr-sums b { font: 700 21px/1.1 var(--cond); font-variant-numeric: tabular-nums; }
.cr-how { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 26px; } .cr-how > div { display: grid; grid-template-columns: 34px 1fr; column-gap: 12px; padding: 12px 0; border-top: 1px solid rgba(255,255,255,0.1); } .cr-how svg { grid-row: 1 / 3; width: 32px; height: 32px; color: var(--flag); } .cr-how b { font: 700 20px/1.1 var(--cond); } .cr-how p { margin: 4px 0 0; color: #cfd6cc; } @media (max-width: 620px) { .cr-how { grid-template-columns: 1fr; gap: 0; } .cr-how > div { padding: 9px 0; } }
.cr-hard .realism { grid-column: 1 / -1; } .cr-hard em { font: 600 13px/1 var(--cond); font-style: normal; color: #1a1406; background: var(--flag); padding: 3px 7px; border-radius: 5px; margin-left: 6px; }
@media (max-width: 760px) { .cr-gear { grid-template-columns: 1fr; gap: 14px; } .cr-him { position: relative; display: flex; justify-content: center; } #crFig { width: 190px; } .cr-him .cr-ovr { margin-left: 16px; } .cr-slots { grid-template-columns: 1fr 1fr; } }
.cr-cads { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(430px, 100%), 1fr)); gap: 12px; }
.cr-cad { display: flex; align-items: flex-start; gap: 14px; width: 100%; padding: 14px; text-align: left; border: 1px solid rgba(255,255,255,0.1); border-radius: 14px; background: rgba(255,255,255,0.035); color: inherit; } .cr-cad.on { border-color: var(--flag); }
.cr-cad > i { flex: none; width: 84px; height: 84px; border-radius: 12px; background: #33443b center/cover; } .cr-cad > span { flex: 1; min-width: 0; } .cr-cad b { display: block; font: 600 20px/1.1 var(--cond); } .cr-cad p { margin: 6px 0 9px; font-size: 14.5px; line-height: 1.35; }
.cr-cad small { color: var(--muted); font-size: 13px; line-height: 1.3; } .cr-cad > div { flex: none; width: 104px; text-align: right; } .cr-cad > div button { margin-top: 10px; padding: 9px 16px; font: 600 16px/1 var(--cond); color: #14241a; background: var(--flag); border-radius: 9px; }
.cr-cad em { display: block; margin-top: 10px; font: 600 14px/1.2 var(--cond); font-style: normal; color: var(--flag); } .cr-cad em.no { color: var(--muted); } .cr-cad.shut > i { filter: grayscale(1) brightness(0.7); } button.cr-cad { align-items: center; margin-bottom: 12px; } button.cr-cad > i { width: 58px; height: 58px; } button.cr-cad em { margin: 0; }
.cr-cads h5 { grid-column: 1 / -1; margin: 14px 0 2px; font-size: 13px; letter-spacing: .04em; color: #e9dcae; } .cr-cads h5:first-child { margin-top: 0; } .cr-cad u s.up { background: #58c878 !important; } .cr-with { display: block; margin-top: 8px; color: #a9c7ae; }
.cr-cad .pips { display: grid; grid-template-columns: repeat(4, auto); gap: 4px 12px; justify-content: start; } .cr-cad .pips span { display: block; } .cr-cad u { display: flex; gap: 3px; margin-top: 3px; text-decoration: none; } .cr-cad s { width: 8px; height: 8px; border-radius: 50%; background: var(--flag); } .cr-cad s.no { background: rgba(255,255,255,0.14); }
.cr-spon { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-top: 1px solid rgba(255,255,255,0.08); } .cr-spon span { flex: 1; min-width: 0; } .cr-spon b { font: 600 18px/1.1 var(--cond); display: block; } .cr-spon small { display: block; } .cr-spon button { padding: 10px 18px; min-height: 44px; border-radius: 9px; background: var(--flag); color: #1a1406; font-weight: 700; font-size: 16px; }
.cr-full { display: block; width: 100%; min-height: 44px; margin: 12px 0 4px; border-radius: 10px; background: rgba(255,255,255,0.14); color: var(--cream); font-weight: 700; font-size: 16px; } .cr-back { display: inline-flex; align-items: center; gap: 4px; min-height: 40px; padding: 0 12px 0 4px; margin-bottom: 6px; color: var(--cream); font-weight: 600; } .cr-back svg { width: 22px; height: 22px; }
.cr-figs > div { display: grid; grid-template-columns: 1fr auto 46px; column-gap: 10px; align-items: baseline; padding: 9px 0; border-top: 1px solid rgba(255,255,255,0.08); } .cr-figs span { font: 600 17px/1.1 var(--cond); } .cr-figs b { font: 700 20px/1 var(--cond); font-variant-numeric: tabular-nums; } .cr-figs small { text-align: right; } .cr-figs .cr-bar { grid-column: 1 / -1; height: 5px; margin-top: 7px; } .cr-wide { overflow-x: auto; } .cr-wide .cr-table { min-width: 460px; } .cr-wide .cr-table th { position: static; }
.cr-evtop { display: flex; gap: 14px; align-items: center; margin-bottom: 12px; } .cr-evtop h2 { font-size: 28px; } .cr-evtop p { margin: 5px 0 0; }
.cr-board { max-height: min(60vh, 560px); overflow-y: auto; position: relative; scrollbar-width: thin; } .cr-board .cr-table th { top: 0; } .cr-board td:nth-child(n+3) { width: 56px; }
.cr-event .cr-go { margin-top: 0; } .cr-sim { padding-top: 4px; } .cr-sim .cr-seg { margin-bottom: 0; } .cr-sim > small { display: block; margin-top: 8px; } .cr-rounds { display: flex; gap: 20px; } .cr-rounds small { display: block; } .cr-rounds b { font: 700 22px/1.1 var(--cond); }
#career .sim-out { display: flex; gap: 6px; overflow-x: auto; margin: 0 0 12px; } #career .sim-out > div { flex: 0 0 84px; } #career .sim-out span { display: block; font-size: 11.5px; line-height: 1.2; }
.cr-say { max-width: 560px !important; text-align: center; display: flex; flex-direction: column; align-items: center; } .cr-say h1 { font-size: 44px; margin-top: 8px; } .cr-say > p { margin: 6px 0; color: var(--muted); } .cr-say > p.big { font-size: 18px; color: var(--cream); } .cr-say > :is(h4, table, .cr-feats, .cr-stats, .cr-also, .cr-news) { width: 100%; text-align: left; } .cr-say > .cr-stats { margin-top: 14px; } .cr-say.won h1 { color: var(--flag); font-size: 58px; } .cr-say.won .trophy { filter: drop-shadow(0 0 40px rgba(255,205,110,0.5)); animation: crup 0.7s cubic-bezier(.2,.8,.2,1); } @keyframes crup { from { transform: translateY(26px) scale(0.85); opacity: 0; } } @media (prefers-reduced-motion: reduce) { .cr-say.won .trophy { animation: none; } }
.cr-new { max-width: 720px !important; } .cr-hero h1 { font-size: clamp(36px, 7vw, 54px); margin: 12px 0 8px; } .cr-hero p { max-width: 62ch; margin: 0 0 18px; color: #cfd6cc; } .cr-hero .mark { margin-right: 10px; } .cr-two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; } .cr-two label { display: flex; flex-direction: column; gap: 6px; font: 600 15px/1 var(--cond); } .cr-two input { min-width: 0; padding: 12px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.22); background: #16271e; color: var(--cream); font: 500 16px/1.2 inherit; }
.cr-types { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 8px; } .cr-types button { text-align: left; padding: 11px 13px; border-radius: 11px; background: #16271e; color: var(--cream); } .cr-types b { display: block; font-size: 18px; } .cr-types [aria-pressed="true"] { box-shadow: inset 0 0 0 2px var(--flag); } .cr-types small { font-family: var(--body, inherit); }
#crCard { position: fixed; inset: 0; z-index: 2; display: grid; place-items: center; padding: 12px; background: rgba(4,9,6,0.7); } #crCard.hidden { display: none; } #crCard > .in { position: relative; width: min(520px, 100%); max-height: calc(100dvh - 24px); overflow-y: auto; padding: 20px; border-radius: 16px; background: #14231b; scrollbar-width: thin; scrollbar-color: rgba(255,255,255,0.25) transparent; } #crCard .cr-x { position: absolute; right: 8px; top: 8px; } #crCard p { margin: 12px 0; }
.cr-h2h { display: flex; justify-content: center; align-items: center; gap: 22px; margin: 12px 0 16px; text-align: center; } .cr-h2h b { display: block; font: 700 36px/1 var(--cond); } .cr-h2h em { font: 600 15px/1 var(--cond); font-style: normal; color: #ff9a6b; } .cr-won { display: flex; flex-wrap: wrap; gap: 10px; } .cr-won > div { display: flex; flex-direction: column; align-items: center; gap: 5px; width: 96px; text-align: center; line-height: 1.15; }
@media (max-width: 760px) { .cr-cols { grid-template-columns: 1fr; } .cr-event .cr-cols > section:last-child { order: -1; } .cr-board { max-height: none; } .cr-tick h3 { font-size: 23px; } .cr-sum { gap: 11px; } .cr-two { grid-template-columns: 1fr; } .cf.big { width: 76px; height: 76px; } .cr-skills > div { grid-template-columns: minmax(108px, 1.3fr) 0.8fr 50px 50px; gap: 8px; } .cr-shop { grid-template-columns: 1fr 1fr; } .cr-types { grid-template-columns: 1fr 1fr; } #crTop > .mark { display: none; } }
@media (max-height: 460px) { #crTop { padding-block: 3px; } #crTabs button { flex-direction: row; justify-content: center; padding: 7px 4px; gap: 6px; } #crTabs svg { width: 18px; height: 18px; } #crTabs i { left: auto; right: 8px; } .cr-x { height: 34px; } .cr-tick .t .trophy { width: 64px; height: 64px; } .cr-board { max-height: 64vh; } }
`;
