// The Golfer Skills panel: a slider for each skill, three golfers to start from, and your confidence. It sits beside the swing pad,
// not over it, so you see the pad change and can swing with the panel open.
import { SKILLS, PRESETS } from './skills.js';
import { LOOKS, LOOK } from './swing.js';
import { GEAR, TIERS, adds, bonus, said } from './gear.js';

const $ = (id) => document.getElementById(id);
let G;
let changed;

/** changed(what): the skills ('v'), whether they're on ('on') or your confidence ('conf') have been set. */
export function skillsPanel(game, onChange) {
  G = game;
  changed = onChange;
  $('skPresets').innerHTML = Object.entries(PRESETS).map(([k, [name]]) => `<button data-p="${k}">${name}</button>`).join('');
  $('skList').innerHTML = SKILLS.map(({ id, name, does }) => `<div class="sk"><label for="sk-${id}"><b>${name}</b><span><i id="ska-${id}"></i><output id="skv-${id}"></output></span></label><input id="sk-${id}" type="range" min="0" max="100" step="1"><small>${does}</small></div>`).join('');
  for (const { id } of SKILLS)
    $(`sk-${id}`).addEventListener('input', (e) => {
      G.skills.v[id] = +e.target.value;
      turnOn();
      changed('v');
      syncPanel();
    });
  for (const b of $('skPresets').children)
    b.addEventListener('click', () => {
      G.skills.v = { ...PRESETS[b.dataset.p][1] };
      turnOn();
      changed('v');
      syncPanel();
    });
  $('sk-conf').addEventListener('input', (e) => {
    G.conf = +e.target.value;
    turnOn();
    changed('conf');
    syncPanel();
  });
  $('skOn').addEventListener('click', () => {
    G.skills.on = !G.skills.on;
    changed('on');
    syncPanel();
  });
  const looks = $('skLook').querySelector('.gr-pick');
  looks.innerHTML = Object.entries(LOOKS).map(([k, name]) => `<button role="radio" data-look="${k}">${name}</button>`).join('');
  looks.addEventListener('click', (e) => {
    const k = e.target.closest('button')?.dataset.look;
    if (!k) return;
    G.skills.look = LOOK.now = k;
    turnOn();
    changed('look');
    syncPanel();
  });
  $('skGrow').addEventListener('click', () => {
    G.skills.grow = !G.skills.grow;
    changed('grow');
    syncPanel();
  });
  $('skGear').innerHTML = GEAR.map((g) => {
    const kinds = Object.entries(g.kinds);
    return `<div class="gr" data-g="${g.id}"><b>${g.name}</b><div class="gr-pick">${TIERS.map((t, i) => `<button data-tier="${i}">${t}</button>`).join('')}</div>${kinds.length > 1 ? `<div class="gr-pick">${kinds.map(([k, [n]]) => `<button data-kind="${k}">${n}</button>`).join('')}</div>` : ''}<small></small></div>`;
  }).join('');
  $('skGear').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const it = G.gear[b.closest('.gr').dataset.g];
    if (b.dataset.tier) it.tier = +b.dataset.tier;
    else it.kind = b.dataset.kind;
    turnOn();
    changed('gear');
    syncPanel();
  });
  for (const b of $('skTabs').children) b.addEventListener('click', () => openPanel(true, b.dataset.tab));
  $('skClose').addEventListener('click', () => openPanel(false));
  window.addEventListener('keydown', (e) => e.key === 'Escape' && panelOpen() && openPanel(false));
}
/** (Moving anything means you want to see what it does.) */
function turnOn() {
  if (G.skills.on) return;
  G.skills.on = true;
  changed('on');
}
export const panelOpen = () => !$('skills').classList.contains('hidden');
export function openPanel(on, tab) {
  if (tab) {
    $('skills').dataset.tab = tab;
    for (const b of $('skTabs').children) b.classList.toggle('on', b.dataset.tab === tab);
    $('skills').scrollTop = 0;
  }
  $('skills').classList.toggle('hidden', !on);
  document.body.classList.toggle('skills-open', on);
  if (on) syncPanel();
}
export function syncPanel() {
  if (!panelOpen()) return;
  const { v, on } = G.skills;
  const more = bonus(G.gear, G.club);
  for (const { id } of SKILLS) {
    $(`ska-${id}`).textContent = more[id] ? `${more[id] > 0 ? '+' : '−'}${Math.abs(more[id])}` : '';
    $(`sk-${id}`).value = v[id];
    $(`sk-${id}`).style.setProperty('--at', v[id] + '%');
    $(`skv-${id}`).textContent = Math.floor(v[id] + 1e-6);
  }
  for (const g of GEAR) {
    const el = document.querySelector(`.gr[data-g=${g.id}]`);
    const it = G.gear[g.id];
    for (const b of el.querySelectorAll('button')) b.classList.toggle('on', b.dataset.tier ? +b.dataset.tier === it.tier : b.dataset.kind === it.kind);
    el.querySelector('small').textContent = said(adds(g, G.gear)) + (g.note ? `. ${g.note}` : '');
  }
  for (const b of $('skLook').querySelectorAll('button')) {
    b.classList.toggle('on', b.dataset.look === LOOK.now);
    b.setAttribute('aria-checked', String(b.dataset.look === LOOK.now));
  }
  $('skGrow').setAttribute('aria-checked', String(G.skills.grow));
  $('skGrow').querySelector('span').textContent = G.skills.grow ? 'On' : 'Off';
  $('sk-conf').value = G.conf;
  $('sk-conf').style.setProperty('--at', G.conf + '%');
  $('skv-conf').textContent = G.hot ? 'In the Zone' : Math.round(G.conf);
  $('skAll').textContent = Math.round(SKILLS.reduce((a, { id }) => a + v[id], 0) / SKILLS.length);
  for (const b of $('skPresets').children) b.classList.toggle('on', on && SKILLS.every(({ id }) => PRESETS[b.dataset.p][1][id] === v[id]));
  $('skOn').setAttribute('aria-checked', String(on));
  $('skOn').querySelector('span').textContent = on ? 'On' : 'Off';
  $('skills').classList.toggle('off', !on);
}
