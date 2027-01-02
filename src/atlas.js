// The courses, to look through and pick from: a page of photos, and a page for each with what it's like, its map, the hole it's known for,
// and Preview or Play. (The photos and maps were taken in the game: see devtest/photos.js. Each is fetched only when it's looked at.)
import { PLACES, COURSES, about } from './course.js';
import { DESIGNS } from './courses.js';
import { LANDS } from './lands.js';

const FIRST = {
  coast: {
    where: 'on the Northwest coast', tier: 'grand', fw: 20, break: 1, wind: 11,
    about: 'Fir woods, sea cliffs and salt air. It starts quietly in the trees, then the fairways come out along the edge of the ocean.',
    sig: [6, 'Across the inlet with the Pacific right under you.'],
  },
  desert: {
    where: 'in red rock country', tier: 'resort', fw: 20, break: 1, wind: 9,
    about: 'Ribbons of green between red mesas. Hit the grass and it is friendly. Miss it and you are in with the cactus.',
    sig: [2, 'One shot over open desert to a green under the cliffs.'],
  },
  links: {
    where: 'on a windy northern shore', tier: 'classic', fw: 23, break: 1, wind: 20,
    about: 'Golf as it began: firm ground, deep pot bunkers, heather, and a wind that never quite stops.',
    sig: [7, 'A narrow road through the dunes, with a wall of sand hills on both sides.'],
  },
};
const KINDS = [
  ['all', 'All'],
  ['sea', 'By the Sea', ['coast', 'links', 'tern', 'conch', 'moss', 'skellan', 'cormorant', 'longcloud', 'raven', 'ironwharf']],
  ['warm', 'Tropical', ['heron', 'tern', 'conch', 'gorge', 'moss', 'limpkin']],
  ['woods', 'Woodland', ['ever', 'cider', 'wex', 'loon', 'whistle', 'kitsune', 'alpine', 'fogmantle', 'millrace', 'raven', 'tarn', 'jade', 'bellecygne', 'pecan', 'limpkin']],
  ['open', 'Open', ['links', 'prairie', 'heath', 'sands', 'olivar', 'valcigale', 'sombra', 'skellan', 'corrie', 'fetlock', 'quailvine', 'ironwharf', 'longcloud']],
  ['dry', 'Desert', ['desert', 'thunder', 'luna', 'kloof']],
  ['high', 'Mountain', ['alpine', 'kitsune', 'gorge', 'desert', 'raven', 'tarn', 'corrie', 'jade', 'luna', 'longcloud']],
  ['loud', 'Stadium', ['heron', 'thunder', 'ironwharf', 'jade']],
];
export const TIERS = { flagship: 'Flagship', grand: 'Grand Old Club', resort: 'Resort', regular: 'Tour Stop', classic: 'Classic', people: 'The People’s Course' };
const V = 2; // (up by one when the pictures are taken again)
export const photo = (key, n = 1) => `assets/courses/${key}-${n}.webp?${V}`;
const mapOf = (key) => `assets/courses/${key}-map.webp?${V}`;

/** What's told about a place. */
export function card(key) {
  const D = DESIGNS[key];
  const F = FIRST[key];
  const P = PLACES[key];
  const { par, yds } = about(P.full);
  const S = D ? D.style : F;
  return { key, name: P.name, kind: P.kind, par, yds, where: D?.where || F.where, about: D?.about || F.about, sig: D?.sig || F.sig, tier: D?.tier || F.tier, fw: S.fw || 19, breaks: (S.break ?? 1) * (S.contour ?? 1), wind: LANDS[key]?.wind ?? F?.wind ?? 11 };
}
const wet = (key) => COURSES[PLACES[key].full].holes.filter((h) => h.water?.length || h.sea || h.frame?.sea).length;
const word = (v, marks) => marks.find(([to]) => v <= to)[1];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const meter = (name, v, says) => `<div class="at-meter"><span>${name}</span><i><b style="width:${Math.round(Math.max(0.08, Math.min(1, v)) * 100)}%"></b></i><em>${says}</em></div>`;

const CSS = `
#atlas { position: fixed; inset: 0; z-index: 45; background: #0b1410; color: var(--cream); overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; }
#atlas.hidden, #atlas .hidden { display: none; }
#atlas .at-in { max-width: 1180px; margin: 0 auto; padding: calc(16px + var(--safe-t)) calc(18px + var(--safe-r)) calc(40px + var(--safe-b)) calc(18px + var(--safe-l)); }
#atlas .at-top { display: flex; align-items: center; gap: 14px; margin-bottom: 12px; }
#atlas .at-top h1 { font: 800 italic clamp(30px, 6vw, 46px)/1 var(--cond); text-transform: uppercase; }
#atlas .at-back { flex: none; width: 44px; height: 44px; border-radius: 50%; background: rgba(255,255,255,0.1); color: inherit; display: grid; place-items: center; }
#atlas .at-back:hover { background: rgba(255,255,255,0.2); }
#atlas .at-back svg { width: 22px; height: 22px; }
#atlas .at-kinds { display: flex; gap: 8px; overflow-x: auto; padding: 2px 0 14px; scrollbar-width: none; }
#atlas .at-kinds button { flex: none; min-height: 40px; padding: 8px 15px; border-radius: 20px; border: 1.5px solid rgba(255,255,255,0.18); color: var(--cream); font: 600 16px/1 var(--cond); background: none; }
#atlas .at-kinds button[aria-pressed="true"] { background: var(--flag); border-color: var(--flag); color: #111a14; }
#atlas .at-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(255px, 1fr)); gap: 14px; }
#atlas .at-card { position: relative; display: block; aspect-ratio: 16/10; border-radius: 10px; overflow: hidden; text-align: left; color: #fff; background: #1a2a22 center/cover; }
#atlas .at-card img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transition: transform 0.5s; }
@media (hover: hover) { #atlas .at-card:hover img { transform: scale(1.05); } }
#atlas .at-card::after { content: ''; position: absolute; inset: 40% 0 0; background: linear-gradient(transparent, rgba(4,10,7,0.88)); }
#atlas .at-card span { position: absolute; left: 14px; right: 12px; bottom: 11px; z-index: 1; }
#atlas .at-card b { display: block; font: 700 24px/1.05 var(--cond); text-shadow: 0 1px 6px rgba(0,0,0,0.5); }
#atlas .at-card small { font-size: 13.5px; color: rgba(255,255,255,0.86); }
#atlas .at-card em { position: absolute; right: 10px; top: 10px; z-index: 1; padding: 4px 9px 5px; border-radius: 4px; background: rgba(4,10,7,0.66); font: 600 13px/1 var(--cond); color: var(--flag); font-style: normal; }
#atlas .at-hero { position: relative; border-radius: 12px; overflow: hidden; aspect-ratio: 16/9; max-height: 46vh; width: 100%; background: #1a2a22; }
#atlas .at-hero img { width: 100%; height: 100%; object-fit: cover; display: block; }
#atlas .at-hero div { position: absolute; left: 0; right: 0; bottom: 0; padding: 60px 20px 16px; background: linear-gradient(transparent, rgba(4,10,7,0.88)); }
#atlas .at-hero h1 { font: 800 italic clamp(32px, 7vw, 62px)/0.95 var(--cond); text-transform: uppercase; }
#atlas .at-hero p { margin-top: 6px; font-size: 15px; color: rgba(255,255,255,0.88); }
#atlas .at-shots { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 8px 0 18px; }
@media (min-width: 820px) { #atlas .at-shots { position: absolute; right: 12px; bottom: 12px; width: 300px; margin: 0; z-index: 2; } #atlas .at-pics { position: relative; margin-bottom: 18px; } }
#atlas .at-shots button { padding: 0; border-radius: 8px; overflow: hidden; aspect-ratio: 16/9; border: 2px solid transparent; background: #1a2a22; }
#atlas .at-shots button[aria-pressed="true"] { border-color: var(--flag); }
#atlas .at-shots img { width: 100%; height: 100%; object-fit: cover; display: block; }
#atlas .at-two { display: grid; gap: 22px; }
@media (min-width: 820px) { #atlas .at-two { grid-template-columns: 1.1fr 1fr; gap: 34px; } }
#atlas .at-say { font-size: 17px; line-height: 1.5; margin-bottom: 14px; }
#atlas .at-meter { display: grid; grid-template-columns: 82px 1fr 96px; align-items: center; gap: 12px; padding: 6px 0; font-size: 14.5px; }
#atlas .at-meter span { color: var(--muted); }
#atlas .at-meter i { height: 6px; border-radius: 3px; background: rgba(255,255,255,0.13); overflow: hidden; }
#atlas .at-meter b { display: block; height: 100%; background: var(--flag); border-radius: 3px; }
#atlas .at-meter em { font: 600 16px/1 var(--cond); font-style: normal; text-align: right; white-space: nowrap; }
#atlas h2 { font: 700 23px/1.1 var(--cond); margin: 0 0 8px; }
#atlas .at-sig { display: flex; gap: 14px; padding: 14px; border-radius: 10px; background: rgba(255,255,255,0.06); align-items: center; }
#atlas .at-sig b { display: block; font: 700 21px/1.1 var(--cond); }
#atlas .at-sig small { color: var(--muted); font-size: 13.5px; }
#atlas .at-sig p { margin-top: 5px; font-size: 15px; line-height: 1.4; }
#atlas .at-go { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; margin: 0 0 10px; }
#atlas .at-go button { min-height: 60px; padding: 9px 8px; border-radius: 8px; background: var(--flag); color: #111a14; font: 700 20px/1.1 var(--cond); }
#atlas .at-go small { display: block; margin-top: 3px; font: 500 12.5px/1.1 var(--sans); opacity: 0.8; }
#atlas .at-go button.more { background: rgba(255,255,255,0.1); color: var(--cream); }
#atlas .at-go .waiting, #atlas .at-see.waiting { opacity: 0.6; cursor: progress; }
#atlas .at-see { width: 100%; min-height: 50px; border-radius: 8px; border: 1.5px solid rgba(255,255,255,0.28); color: var(--cream); font: 700 18px/1.1 var(--cond); margin-bottom: 22px; }
#atlas .at-see:hover { border-color: var(--flag); }
#atlas .at-map { display: grid; grid-template-columns: repeat(auto-fill, minmax(62px, 1fr)); gap: 6px; }
#atlas .at-map button { padding: 0 0 3px; border-radius: 7px; color: var(--cream); background-color: rgba(255,255,255,0.05); border: 1.5px solid transparent; }
#atlas .at-map button:hover { border-color: rgba(255,255,255,0.4); }
#atlas .at-map button[aria-pressed="true"] { border-color: var(--flag); background-color: rgba(255,255,255,0.12); }
#atlas .at-map button.sig b { color: var(--flag); }
#atlas .at-one { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; } #atlas .at-one button { flex: 1 1 auto; min-height: 46px; padding: 8px 14px; border-radius: 8px; background: var(--flag); color: #111a14; font: 700 18px/1.1 var(--cond); } #atlas .at-one .more { background: rgba(255,255,255,0.1); color: var(--cream); } #atlas .at-one .waiting { opacity: 0.6; }
#atlas .at-map i { display: block; aspect-ratio: 160/330; background-size: 900% 200%; }
#atlas .at-map i.big { aspect-ratio: 160/330; }
#atlas .at-map b { font: 600 15px/1 var(--cond); }
#atlas .at-map small { display: block; font-size: 11px; color: var(--muted); }
#atlas .at-note { margin: 7px 0 0; font-size: 13.5px; color: var(--muted); min-height: 1.4em; }
#atlas .at-sig i { flex: none; width: 62px; aspect-ratio: 160/330; background-size: 900% 200%; border-radius: 5px; }
`;
const at = (i) => `${((i % 9) / 8) * 100}% ${Math.floor(i / 9) * 100}%`;

let el = null;
let kind = 'all';
let hooks = {};
let now = null; // which one's open
/** play(course key), look(place, hole number): what main.js does for them; round(): is there a round on already? */
export function setUpAtlas(h) {
  hooks = h;
}
function make() {
  if (el) return;
  const s = document.createElement('style');
  s.textContent = CSS;
  document.head.append(s);
  el = document.createElement('div');
  el.id = 'atlas';
  el.className = 'hidden';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'Courses');
  document.body.append(el);
  el.addEventListener('click', tap);
  // (no picture there: the plain dark card does)
  el.addEventListener('error', (e) => e.target.tagName === 'IMG' && e.target.remove(), true);
}
const BACK = '<button class="at-back" data-at="back" aria-label="Back"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m15 6-6 6 6 6"/></svg></button>';

function list() {
  now = null;
  const keys = Object.keys(PLACES);
  const on = KINDS.find((k) => k[0] === kind);
  const show = on[2] ? keys.filter((k) => on[2].includes(k)) : keys;
  el.innerHTML = `<div class="at-in"><div class="at-top">${BACK}<h1>${keys.length} Courses</h1></div>
    <div class="at-kinds">${KINDS.map(([k, n]) => `<button data-kind="${k}" aria-pressed="${k === kind}">${n}</button>`).join('')}</div>
    <div class="at-grid">${show
      .map((k) => {
        const c = card(k);
        const best = hooks.best?.(k);
        return `<button class="at-card" data-place="${k}"><img src="${photo(k)}" alt="" loading="lazy" decoding="async">${best ? `<em>Best ${best}</em>` : ''}<span><b>${esc(c.name)}</b><small>${esc(c.kind)} · Par ${c.par} · ${c.yds.toLocaleString()} yds</small></span></button>`;
      })
      .join('')}</div></div>`;
}
function one(key) {
  now = key;
  const c = card(key);
  const holes = COURSES[PLACES[key].full].holes;
  const [n, says] = c.sig;
  const h = holes[n - 1];
  const w = wet(key);
  const busy = hooks.round?.();
  const cut = (k) => about(PLACES[key][k]);
  const map = `background-image:url('${mapOf(key)}')`;
  el.innerHTML = `<div class="at-in"><div class="at-top">${BACK}<span>All Courses</span></div>
    <div class="at-pics"><div class="at-hero"><img id="atBig" src="${photo(key)}" alt="${esc(c.name)}"><div><h1>${esc(c.name)}</h1><p>${esc(c.kind)}, ${esc(c.where)} · Par ${c.par} · ${c.yds.toLocaleString()} yards</p></div></div>
    <div class="at-shots">${[1, 2, 3].map((i) => `<button data-shot="${i}" aria-pressed="${i === 1}" aria-label="Photo ${i}"><img src="${photo(key, i)}" alt=""></button>`).join('')}</div></div>
    <div class="at-two"><div>
      <div class="at-go"><button data-play="full"><b>All 18</b><small>Par ${c.par}</small></button><button data-play="front" class="more"><b>Front Nine</b><small>Par ${cut('front').par}</small></button><button data-play="back" class="more"><b>Back Nine</b><small>Par ${cut('back').par}</small></button>${key === 'coast' ? '<button data-play="demo" class="more"><b>3 Holes</b><small>A Quick One</small></button>' : ''}</div>
      <button class="at-see" data-look="${n}" ${busy ? 'disabled' : ''}>${busy ? 'Finish Your Round to Fly Over It' : 'Preview: Fly Over the Signature Hole'}</button>
      <p class="at-say">${esc(c.about)}</p>
      ${meter('Fairways', 1 - (c.fw - 12) / 20, word(c.fw, [[16, 'Tight'], [20, 'Fair'], [24, 'Generous'], [99, 'Wide Open']]))}
      ${meter('Greens', (c.breaks - 0.6) / 1.6, word(c.breaks, [[0.9, 'Gentle'], [1.2, 'Some Break'], [1.6, 'Big Breaks'], [99, 'Wild']]))}
      ${meter('Water', w / 15, w ? `${w} Hole${w > 1 ? 's' : ''}` : 'None')}
      ${meter('Wind', c.wind / 22, word(c.wind, [[9, 'Calm'], [13, 'A Breeze'], [17, 'Windy'], [99, 'Howling']]))}
    </div><div>
      <h2 id="atHoleT">Signature Hole</h2>
      <div class="at-sig" id="atHole"><i style="${map};background-position:${at(n - 1)}"></i><div><b>${n}. ${esc(h.name)}</b><small>Par ${h.par} · ${h.length ?? yards(h)} yards</small><p>${esc(says)}</p></div></div>
      <h2 style="margin-top:20px">The Course</h2>
      <div class="at-map">${holes.map((q, i) => `<button data-hole="${i + 1}" class="${i === n - 1 ? 'sig' : ''}" aria-label="Hole ${i + 1}, ${esc(q.name)}"><i style="${map};background-position:${at(i)}"></i><b>${i + 1}</b><small>Par ${q.par}</small></button>`).join('')}</div>
      <p class="at-note">Tap any hole to see it, and play just that one.</p>
    </div></div></div>`;
  el.scrollTop = 0;
  pickHole(n, true);
}
/** One hole of it: what it's like, to be played by itself or flown over. */
function pickHole(n, first) {
  const c = card(now);
  const h = COURSES[PLACES[now].full].holes[n - 1];
  const sig = n === c.sig[0];
  const best = hooks.bestHole?.(now, n);
  document.getElementById('atHoleT').textContent = sig ? 'Signature Hole' : `Hole ${n}`;
  document.getElementById('atHole').innerHTML = `<i style="background-image:url('${mapOf(now)}');background-position:${at(n - 1)}"></i><div><b>${n}. ${esc(h.name)}</b><small>Par ${h.par} · ${h.length ?? yards(h)} yards${best ? ` · Your best: ${best}` : ''}</small>${sig ? `<p>${esc(c.sig[1])}</p>` : ''}
    <div class="at-one"><button data-one="${n}">Play Just This Hole</button><button class="more" data-look="${n}" ${hooks.round?.() ? 'disabled' : ''}>Fly Over It</button></div></div>`;
  for (const b of el.querySelectorAll('.at-map button')) b.setAttribute('aria-pressed', +b.dataset.hole === n);
  if (!first) document.getElementById('atHoleT').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
const yards = (h) => Math.round(h.centerline.reduce((a, p, i, l) => (i ? a + Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), 0));

function tap(e) {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.at === 'back') return now ? list() : closeAtlas();
  if (d.kind) {
    kind = d.kind;
    return list();
  }
  if (d.place) return one(d.place);
  if (d.shot) {
    document.getElementById('atBig').src = photo(now, d.shot);
    for (const q of el.querySelectorAll('[data-shot]')) q.setAttribute('aria-pressed', q === b);
    return;
  }
  if (d.play) return hooks.play(d.play === 'demo' ? 'demo' : PLACES[now][d.play], b);
  if (d.hole) return pickHole(+d.hole);
  if (d.one) return hooks.one(now, +d.one, b);
  if (d.look) return hooks.look(now, +d.look, el.querySelector('.at-see'));
}
/** All of them, or straight to one. */
export function openAtlas(key) {
  make();
  key ? one(key) : list();
  el.classList.remove('hidden');
  el.scrollTop = 0;
}
export function closeAtlas() {
  el?.classList.add('hidden');
}
export const atlasOpen = () => !!el && !el.classList.contains('hidden');
