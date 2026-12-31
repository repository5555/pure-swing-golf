// The tournament's pages: setting one up (who you're paired with, and whether you watch him), and the leaderboard.
// What's on them only: the field and its scores are in field.js, the playing of it in main.js.
import { CUP, PLAYERS, standings, placeOf, toPar } from './field.js';
import { STYLES } from './simulate.js';

const $ = (id) => document.getElementById(id);
const ACROSS = 8; // (faces to a row in the picture of them all, see models/field.jpg)
const DOWN = Math.ceil(PLAYERS.length / ACROSS);
const LEVELS = { beginner: 'Beginner', easy: 'Easy', medium: 'Medium', hard: 'Hard', expert: 'Expert' };
export const SEE = { watch: ['Watch Every Shot', 'You can skip any time'], quick: ['Just the Highlights', 'His tee shot and his best one'], scores: ['Only the Scores', 'He plays, you don’t wait'] };
const cls = (d) => (d < 0 ? 'under' : d > 0 ? 'over' : 'even');

/** His face, from the one picture of them all; yours (i null) is taken as you are. */
export function face(i, mine, size = '') {
  if (i == null) return `<i class="face ${size} mine" ${mine ? `style="background-image:url(${mine})"` : ''}></i>`;
  return `<i class="face ${size}" style="background-position:${((i % ACROSS) / (ACROSS - 1)) * 100}% ${(Math.floor(i / ACROSS) / (DOWN - 1)) * 100}%"></i>`;
}

/** Where you stand, in a few words: "T5 · −1". */
export function standing(T, holes) {
  const me = standings(T, holes).find((q) => q.i === null);
  return { me, text: me.place == null ? toPar(0) : `${placeOf(me)} · ${toPar(me.score)}` };
}

/** A place, as it's said in a sentence: 7th, or T7. */
const nth = (n) => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th');
const said = (q) => (q.tied ? placeOf(q) : nth(q.place));

let choice = { partner: null, see: 'watch', course: 'coast', offer: [] };
const deal = (keep) => {
  const all = PLAYERS.map((_, i) => i).sort(() => Math.random() - 0.5).filter((i) => i !== keep);
  return (keep == null ? all : [keep, ...all]).slice(0, 5);
};

/** Setting one up. go({ partner, see }) starts it. */
export function setUp(cup, level, holes) {
  if (!choice.offer.length) choice.offer = deal(null);
  const par = holes.reduce((a, h) => a + h.par, 0);
  $('cupTitle').textContent = CUP;
  $('cupSub').textContent = `You against 40 players at Seastack Shores. ${holes.length === 18 ? 'Eighteen' : 'Nine'} holes, par ${par}, on ${LEVELS[level]}.`;
  const card = (i) => `<button class="mate" role="radio" aria-checked="${choice.partner === i}" data-mate="${i ?? ''}">${i == null ? '<i class="face none"></i><b>Nobody</b>' : `${face(i)}<b>${PLAYERS[i].name.replace(' ', '<br>')}</b>`}</button>`;
  $('cupBody').innerHTML = `
    <div class="cup-long" role="radiogroup" aria-label="How many holes">${[['coast', '9 Holes'], ['full', '18 Holes']].map(([k, name]) => `<button role="radio" aria-checked="${choice.course === k}" data-long="${k}">${name}</button>`).join('')}</div>
    <div class="cup-head"><h4>Play With</h4><button id="cupDeal" type="button">Show Others</button></div>
    <div class="mates" role="radiogroup" aria-label="Play with">${[null, ...choice.offer].map(card).join('')}</div>
    <div class="cup-see ${choice.partner == null ? 'hidden' : ''}"><h4>His Shots</h4><div role="radiogroup" aria-label="His shots">${Object.entries(SEE)
      .map(([k, [name, note]]) => `<button role="radio" aria-checked="${choice.see === k}" data-see="${k}"><b>${name}</b><small>${note}</small></button>`)
      .join('')}</div></div>
    ${cup.played ? `<p class="cup-past">Played ${cup.played} · Won ${cup.won} · Best finish ${nth(cup.best)}</p>` : ''}`;
  $('cupBody').insertAdjacentHTML('beforeend', '<button id="cupSim" type="button" class="cup-skip">Skip Ahead Instead: Simulate Some Holes</button>');
  $('cupGo').textContent = 'Tee Off';
  $('cupNew').classList.add('hidden');
}
export function chosen(e) {
  const b = e.target.closest('button');
  if (!b) return null;
  if (b.id === 'cupDeal') choice.offer = deal(choice.partner);
  else if (b.dataset.mate != null) choice.partner = b.dataset.mate === '' ? null : +b.dataset.mate;
  else if (b.dataset.see) choice.see = b.dataset.see;
  else if (b.dataset.long) choice.course = b.dataset.long;
  else return null;
  return choice;
}
export const picked = () => ({ partner: choice.partner, see: choice.see, course: choice.course });

let style = 'normal';
export const playStyle = () => style;
/** Skipping holes: how you'd play them, and how many. */
function skipping(n, all) {
  const left = all - n;
  const many = [[1, `Hole ${n + 1}`], ...(left > 3 ? [[3, 'Next 3']] : []), ...(left > 1 && all - 1 - n !== 3 && left - 1 > 1 ? [[left - 1, 'To the Last']] : []), ...(left > 1 ? [[left, n ? 'Rest of Round' : 'Whole Round']] : [])];
  return `<div class="cup-sim"><h4>Simulate</h4>
    <div class="sim-how" role="radiogroup" aria-label="How you play them">${Object.entries(STYLES).map(([k, s]) => `<button role="radio" aria-checked="${style === k}" data-style="${k}">${s.name}</button>`).join('')}</div>
    <div class="sim-go">${many.map(([k, name]) => `<button data-sim="${k}">${name}</button>`).join('')}</div>
    <small>${STYLES[style].note}</small></div>`;
}
/** What came of them: a row of holes. */
const simmed = (list) =>
  `<div class="sim-out">${list.map((q) => `<div><i>${q.n}</i><b class="${cls(q.d)}">${q.score}</b><span>${q.how}</span></div>`).join('')}</div>`;
/** A tap on one of those: a way of playing picked (true), or how many holes to skip. */
export function simTap(e) {
  const b = e.target.closest('button');
  if (b?.dataset.style) {
    style = b.dataset.style;
    for (const q of b.parentNode.children) q.setAttribute('aria-checked', String(q === b));
    b.closest('.cup-sim').querySelector('small').textContent = STYLES[style].note;
    return 0;
  }
  return b?.dataset.sim ? +b.dataset.sim : 0;
}

/** The leaderboard. sims: holes just simulated; busy: more of them to come. news: what you've just made at the last hole, if it's straight after one. mine: your picture. */
export function board(T, holes, { news = '', mine = '', go = 'Next Hole', sims = null, busy = false } = {}) {
  const rows = standings(T, holes);
  const me = rows.find((q) => q.i === null);
  const n = T.scores.length;
  const over = n >= holes.length;
  const first = rows.filter((q) => q.place === 1);
  const won = over && me.place === 1;
  $('cupTitle').textContent = won ? (first.length > 1 ? 'You Tied for the Win!' : 'You Won!') : over ? 'Final Leaderboard' : news || 'Leaderboard';
  $('cupSub').innerHTML = over
    ? won ? `${CUP} is yours at <b>${toPar(me.score)}</b>.` : `${first.map((q) => q.name).join(' and ')} ${first.length > 1 ? 'tie' : 'wins'} at <b>${toPar(first[0].score)}</b>. You finished <b>${said(me)}</b> at <b>${toPar(me.score)}</b>.`
    : n ? `You’re ${me.place > 1 ? `<b>${said(me)}</b>` : me.tied ? '<b>tied for the lead</b>' : '<b>leading</b>'} at <b>${toPar(me.score)}</b> through ${n} hole${n > 1 ? 's' : ''}.` : `${CUP} is under way. You tee off next.`;
  const thru = (q) => (q.thru >= holes.length ? 'F' : q.thru || '–');
  const tag = (q) => (q.i === null ? ' class="you"' : q.i === T.partner ? ' class="mate-row"' : '');
  const top = rows.slice(0, 3);
  $('cupBody').innerHTML = `
    <div class="podium">${top.map((q, k) => `<div class="p${k + 1}${q.i === null ? ' you' : ''}">${face(q.i, mine, 'big')}<em>${placeOf(q)}</em><b>${q.name}</b><span class="${cls(q.score)}">${toPar(q.score)}</span><small>${over ? 'Final' : `Thru ${thru(q)}`}</small></div>`).join('')}</div>
    <div class="cup-side"><div class="cup-list"><table><thead><tr><th>Pos</th><th>Player</th><th>To Par</th><th>Thru</th></tr></thead><tbody>${rows
      .map((q) => `<tr${tag(q)}><td>${placeOf(q)}</td><td>${face(q.i, mine)}${q.name}${q.i === T.partner && q.i !== null ? ' <small>with you</small>' : ''}</td><td class="${cls(q.score)}">${q.place == null ? '–' : toPar(q.score)}</td><td>${thru(q)}</td></tr>`)
      .join('')}</tbody></table></div>${sims ? simmed(sims) : ''}${over || busy ? '' : skipping(n, holes.length)}</div>`;
  $('cupGo').disabled = busy;
  $('cupGo').textContent = over ? 'Play Another' : go;
  $('cupNew').classList.toggle('hidden', over || !!news);
  const list = $('cupBody').querySelector('.cup-list');
  const row = list.querySelector('.you');
  requestAnimationFrame(() => (list.scrollTop = Math.max(0, row.offsetTop - list.clientHeight / 2)));
  return { me, won, over };
}
