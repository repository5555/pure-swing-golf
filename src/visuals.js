// Visual Performance: a slider each for the things that take the time to draw, and one that moves them all. Left alone, each follows
// the Graphics setting (and Auto follows the frame rate). Once it's moved it stays where it's put.
import { LEVELS } from './quality.js';

const mix = (a, b, k) => a + (b - a) * k;
const at = (stops, v) => {
  // (stops: [[0, a], [50, b], [100, c]])
  for (let i = 1; i < stops.length; i++) if (v <= stops[i][0]) return mix(stops[i - 1][1], stops[i][1], (v - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]));
  return stops[stops.length - 1][1];
};
const word = (v, list) => list[Math.min(list.length - 1, Math.floor((v / 101) * list.length))];

const SHARP = [[0, 0.5], [50, 1], [100, 2]];
const TREES = [[0, 6], [50, 38], [100, 120]];
const GRASS = [[0, 0], [50, 0.8], [100, 1.9]];
const WATER = [[0, 0], [50, 0.33], [100, 1]];
/** From a number back to where it is on its slider. */
const back = (stops, n) => {
  for (let i = 1; i < stops.length; i++) if (n <= stops[i][1]) return Math.round(mix(stops[i - 1][0], stops[i][0], (n - stops[i - 1][1]) / (stops[i][1] - stops[i - 1][1])));
  return 100;
};

/** id: [name, what it does, in words, what the level has it at]. */
export const VISUALS = {
  sharp: ['Sharpness', 'How many dots the picture is drawn with. The biggest difference to speed.', (v) => word(v, ['Blurry', 'Soft', 'Sharp', 'Very Sharp', 'Sharpest']), (L) => back(SHARP, Math.min(L.ratio, window.devicePixelRatio || 1))],
  edges: ['Smooth Edges', 'Takes the stair steps off edges. At the top, bright things glow.', (v) => word(v, ['Off', 'Some', 'Smooth', 'Smooth and Glowing']), (L) => (L.bloom ? 85 : L.samples >= 4 ? 60 : L.samples ? 35 : 0)],
  shadow: ['Shadows', 'How crisp the golfer’s shadow is.', (v) => word(v, ['Soft', 'Good', 'Crisp', 'Razor Sharp']), (L) => (L.shadow >= 2048 ? 65 : L.shadow >= 1024 ? 40 : 10)],
  trees: ['Trees', 'How far off they’re real trees, and not pictures of trees.', (v) => `${Math.round(at(TREES, v))} yards`, (L) => back(TREES, L.trees)],
  grass: ['Grass', 'How many real blades grow around the ball.', (v) => (v < 3 ? 'None' : word(v, ['Thin', 'Light', 'Full', 'Thick', 'Lush'])), (L) => back(GRASS, L.grass)],
  water: ['Water', 'How clear the reflections are.', (v) => (v < 3 ? 'No Reflections' : word(v, ['Hazy', 'Soft', 'Clear', 'Mirror'])), (L) => back(WATER, L.refl)],
  people: ['Gallery', 'How many of the people near you are fully 3D.', (v) => (v < 3 ? 'Pictures Only' : word(v, ['A Few', 'Some', 'Many', 'Most of Them'])), (L, key) => (key === 'ultra' ? 85 : key === 'high' ? 66 : 33)],
  sky: ['Sky', 'Clouds that drift, a far-off jet and its trail, balloons on a few holes.', (v) => (v < 10 ? 'Still' : v < 35 ? 'Clouds Drift' : v < 60 ? 'Clouds and Jets' : 'All of It'), (L, key) => SKY_AT[key]],
  golfer: ['Golfer', 'His hair, strand by strand, how his clothes hang, and how much the club and his body give.', (v) => word(v, ['Simple', 'Good', 'Real', 'As Real as It Gets']), (L, key) => (key === 'ultra' ? 100 : L.lite ? 20 : 60)],
};
const SKY_AT = { ultra: 100, high: 100, medium: 100, low: 50, basic: 0, phone: 0 };
export const IDS = Object.keys(VISUALS);
/** All of them at once, for the one slider over the rest: 0 is quickest. */
export const allAt = (v) => Object.fromEntries(IDS.map((id) => [id, id === 'sharp' ? Math.round(at([[0, 20], [50, 50], [100, 100]], v)) : v]));

const PEOPLE = [[0, 0, 0, 0], [8, 30, 80, 62], [20, 70, 230, 100], [70, 160, 420, 150]];
/** How near people have to be to be drawn in full, and so on (see NEAR in crowd.js). */
export function peopleAt(v) {
  const k = (v / 100) * 3;
  const i = Math.min(2, Math.floor(k));
  return PEOPLE[i].map((a, j) => Math.round(mix(a, PEOPLE[i + 1][j], k - i)));
}

/** A level, with whatever's been set by hand put over it. vis: { id: 0 to 100 }. */
export function tuned(key, vis = {}) {
  const L = { ...LEVELS[key] };
  const on = (id) => Number.isFinite(vis[id]);
  if (on('sharp')) Object.assign(L, { ratio: at(SHARP, vis.sharp) * Math.max(1, (window.devicePixelRatio || 1) / 1.5), fixed: true, least: 1, first: 1 });
  if (on('edges')) Object.assign(L, { samples: vis.edges < 25 ? 0 : vis.edges < 50 ? 2 : 4, bloom: vis.edges >= 75 });
  if (on('shadow')) L.shadow = vis.shadow < 25 ? 512 : vis.shadow < 50 ? 1024 : vis.shadow < 75 ? 2048 : 4096;
  if (on('trees')) L.trees = at(TREES, vis.trees);
  if (on('grass')) L.grass = vis.grass < 3 ? 0 : at(GRASS, vis.grass);
  if (on('water')) L.refl = vis.water < 3 ? 0 : at(WATER, vis.water);
  L.sky = on('sky') ? vis.sky / 100 : SKY_AT[key] / 100;
  L.people = on('people') ? peopleAt(vis.people) : key === 'ultra' ? peopleAt(85) : null;
  L.golfer = on('golfer') ? vis.golfer / 100 : key === 'ultra' ? 1 : L.lite ? 0.3 : 0.6;
  return L;
}

/** The panel. api: { el, level(), get(), set(vis), fps() }. Gives { show }. */
export function visualsPanel({ el, level, get, set }) {
  el.innerHTML = `<div class="vis-top"><div><b id="visFps">–</b><small>frames a second</small></div><p>Slide things up for a more lifelike picture, and keep an eye on that number. Green is smooth. If it goes yellow or red, slide something back.</p></div>
    <div class="opt-group vis-all"><label for="vis-all">Everything at Once <b></b></label><input id="vis-all" type="range" min="0" max="100" step="5"><div class="vis-ends"><span>Fastest</span><span>Most Lifelike</span></div></div>
    ${IDS.map((id) => `<div class="opt-group"><label for="vis-${id}">${VISUALS[id][0]} <b></b></label><input id="vis-${id}" data-vis="${id}" type="range" min="0" max="100" step="5"><p class="opt-note">${VISUALS[id][1]}</p></div>`).join('')}
    <button type="button" id="visAuto"><span>Put It All Back to Automatic</span></button>`;
  const $ = (id) => el.querySelector('#' + id);
  const show = () => {
    const vis = get();
    const key = level();
    let sum = 0;
    for (const id of IDS) {
      const own = Number.isFinite(vis[id]);
      const v = own ? vis[id] : VISUALS[id][3](LEVELS[key], key);
      sum += v;
      $('vis-' + id).value = v;
      el.querySelector(`label[for="vis-${id}"] b`).textContent = (own ? '' : 'Auto · ') + VISUALS[id][2](v);
    }
    $('vis-all').value = sum / IDS.length;
    el.querySelector('label[for="vis-all"] b').textContent = Object.keys(vis).length ? '' : 'Automatic';
    $('visAuto').disabled = !Object.keys(vis).length;
  };
  let soon = 0;
  const give = (vis) => {
    set(vis, false);
    show();
    clearTimeout(soon);
    soon = setTimeout(() => set(vis, true), 160); // (once the slider's settled)
  };
  el.addEventListener('input', (e) => {
    const v = +e.target.value;
    if (e.target.id === 'vis-all') give(allAt(v));
    else if (e.target.dataset.vis) give({ ...get(), [e.target.dataset.vis]: v });
  });
  $('visAuto').addEventListener('click', () => give({}));
  show();
  return { show, fps: (n) => (($('visFps').textContent = n), ($('visFps').className = n >= 50 ? 'good' : n >= 30 ? 'ok' : 'bad')) };
}
