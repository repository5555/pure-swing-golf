// Your bests, kept in this browser only (nothing leaves it): your best rounds on each course, and records
// (longest drive, longest carry, longest putt holed, closest approach) plus how many aces, eagles and
// birdies you've made.

const KEY = 'pureSwing.bests';
const ROUNDS_KEPT = 5;
const COURSE_NAMES = { demo: 'Seastack Shores, 3 Holes', coast: 'Seastack Shores Front Nine', back: 'Seastack Shores Back Nine', full: 'Seastack Shores, All 18', desert: 'Ember Mesa Front Nine', desertBack: 'Ember Mesa Back Nine', desertFull: 'Ember Mesa, All 18', links: 'Gannet Links Front Nine', linksBack: 'Gannet Links Back Nine', linksFull: 'Gannet Links, All 18', desert3: 'Ember Mesa, First 3 Holes', links3: 'Gannet Links, First 3 Holes' };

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
  const old = data.rec[kind];
  const better = kind === 'approach' ? !old || value < old.value : !old || value > old.value;
  if (!better) return false;
  data.rec[kind] = { value, ...info, date: today() };
  save();
  return old ? 'new' : 'first';
}

/** A hole finished: count aces, eagles and birdies. */
export function holeDone(strokes, par) {
  if (strokes === 1) data.count.ace++;
  else if (strokes <= par - 2) data.count.eagle++;
  else if (strokes === par - 1) data.count.birdie++;
  save();
}

/** A whole round finished. Returns its place among your best rounds on that course (1 = best), or 0. */
export function roundDone(course, score, par) {
  data.count.rounds++;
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

/** The bests sheet's contents. */
export function bestsHTML() {
  const rounds = Object.entries(COURSE_NAMES)
    .filter(([k]) => data.rounds[k]?.length) // (only the ones you've been round: there are a lot of them)
    .map(([k, name]) => {
      const list = data.rounds[k] || [];
      const rows = list.map((r, i) => `<tr><td>${i + 1}</td><td><b>${r.score}</b> <small>${toPar(r.score - r.par)}</small></td><td>${nice(r.date)}</td></tr>`).join('');
      return `<div class="b-course"><h3>${name}</h3><table>${rows}</table></div>`;
    })
    .join('');
  const R = data.rec;
  const where = (r) => (r ? `<small>${esc(r.club || '')}${r.hole ? ` · ${esc(r.hole)}` : ''}${r.date ? ` · ${nice(r.date)}` : ''}</small>` : '');
  const tile = (label, r, fmt) => `<div class="b-rec"><span>${label}</span><b>${r ? fmt(r.value) : '—'}</b>${where(r)}</div>`;
  const recs = [
    tile('Longest Drive', R.drive, (v) => `${Math.round(v)}<small>y</small>`),
    tile('Longest Carry', R.carry, (v) => `${Math.round(v)}<small>y</small>`),
    tile('Longest Putt Made', R.putt, (v) => `${Math.round(v)}<small>ft</small>`),
    tile('Closest Approach', R.approach, (v) => (v < 0.5 ? 'Holed!' : `${v < 10 ? v.toFixed(1) : Math.round(v)}<small>ft</small>`)),
  ].join('');
  const c = data.count;
  const counts = `<div class="b-counts"><div><b>${c.ace}</b><span>Holes in One</span></div><div><b>${c.eagle}</b><span>Eagles</span></div><div><b>${c.birdie}</b><span>Birdies</span></div><div><b>${c.rounds}</b><span>Rounds</span></div></div>`;
  return `<h4>Best Rounds</h4><div class="b-rounds">${rounds || '<div class="b-course"><table><tr><td class="none">No rounds finished yet</td></tr></table></div>'}</div><h4>Records</h4><div class="b-recs">${recs}</div>${counts}`;
}
