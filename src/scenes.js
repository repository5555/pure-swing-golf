// The director: which of the golfer's moves (see acts.js) suits a shot, and where to film it from.
// Nothing here draws anything: it's told how the shot went and answers { act, view }, or null for "carry on".

/**
 * Where the camera stands to film him: th, degrees round from straight behind him on the target line (more: towards
 * the ball side, 90: face on; less than 0: round his back); d yards off, h above his feet, fov (up and down), up: what
 * it looks at above his feet; aside: and how far to his right (so he stands to the left of the picture, his shot in the
 * rest of it). Mostly from behind, or from well back through a long lens: he's a golfer, not an actor.
 */
export const VIEWS = {
  behind: { th: 20, d: 5, h: 1.3, fov: 38, up: 1.3, aside: 0.55 },
  far: { th: 9, d: 13, h: 1.5, fov: 15, up: 1.2, aside: 0.55 },
  low: { th: 24, d: 4, h: 0.3, fov: 44, up: 1.4, aside: 0.5 },
  quarter: { th: 46, d: 4.8, h: 1.35, fov: 34, up: 1.1, aside: 0.35 },
  back: { th: -40, d: 5, h: 1.4, fov: 36, up: 1.2, aside: 0.3 },
  side: { th: 82, d: 10, h: 1.3, fov: 17, up: 1.0 },
  front: { th: 128, d: 9, h: 1.3, fov: 19, up: 1.0 },
};
// what each move is best seen from, and the rest to fall back on if a tree's in the way
const FROM = {
  twirl: ['behind', 'behind', 'quarter', 'far', 'low'],
  twirlQuick: ['behind', 'behind', 'quarter', 'low'],
  admire: ['behind', 'low', 'far', 'back'],
  letgo: ['behind', 'far', 'back'],
  pump: ['quarter', 'side', 'front', 'low'],
  uppercut: ['quarter', 'side', 'low', 'front'],
  roar: ['far', 'behind', 'low', 'front'],
  raise: ['quarter', 'side', 'behind'],
  cap: ['quarter', 'far', 'side'],
  tee: ['quarter', 'side', 'behind', 'far'],
  stroll: ['behind', 'far', 'back'],
  sag: ['behind', 'side', 'far', 'back'],
  fling: ['behind', 'far', 'quarter'],
  agony: ['side', 'quarter', 'far'],
  stare: ['behind', 'far', 'back'],
};

const any = (a, rnd) => a[Math.min(a.length - 1, Math.floor(rnd() * a.length))];
const seen = {}; // how often each move, and each camera for it, has been shown
/** Those of these shown least so far. */
const rarest = (all, key = (a) => a) => {
  const least = Math.min(...all.map((a) => seen[key(a)] || 0));
  return all.filter((a) => (seen[key(a)] || 0) === least);
};
let lastAct = null;
let lastView = null;
/** One of these moves, not the same one (nor the same camera) twice running. all: go round every one of them in turn. */
export function cast(acts, rnd = Math.random, all = false) {
  if (all) acts = rarest(acts);
  const fresh = acts.filter((a) => a !== lastAct);
  const act = any(fresh.length ? fresh : acts, rnd);
  const views = FROM[act];
  const other = views.filter((v) => v !== lastView);
  const view = any(all ? rarest(other, (v) => `${act}/${v}`) : other, rnd);
  seen[act] = (seen[act] || 0) + 1;
  seen[`${act}/${view}`] = (seen[`${act}/${view}`] || 0) + 1;
  lastAct = act;
  lastView = view;
  return { act, view, views: [view, ...views.filter((v) => v !== view)] };
}

/**
 * As the ball leaves: { act, view, views, watch } for a full shot, watch: does the camera stay with him for it?
 * s = { contact, end (the lie it'll finish in, or 'water' / 'ob'), close (it'll stop by the hole), T (s in the air), often (0–1),
 *       always (never go without) }
 */
export function asItFlies(s, rnd = Math.random) {
  const lost = s.end === 'water' || s.end === 'ob';
  const poor = s.contact < 0.62 || lost || s.end === 'deep' || s.end === 'bunker';
  if (s.always) return { ...cast(poor ? ['letgo'] : s.end === 'rough' ? ['letgo', 'admire'] : ['twirl', 'admire', 'twirlQuick'], rnd, true), watch: s.T > 3 };
  const chance = rnd();
  let acts;
  if (poor) acts = chance < 0.75 ? ['letgo'] : null;
  else if (s.end === 'rough') acts = chance < 0.45 ? ['letgo'] : chance < 0.7 ? ['admire'] : null;
  else if (s.close || s.contact >= 0.95) acts = chance < 0.88 ? ['twirl', 'twirlQuick', 'twirl', 'admire'] : null;
  else acts = chance < 0.65 ? ['twirl', 'admire'] : null;
  const watch = s.T > 3.6 && rnd() < s.often;
  if (!acts && !watch) return null;
  return { ...cast(acts || ['admire'], rnd), watch };
}

/** Every move that would do for how it's turned out. */
function anyFor(s) {
  if (s.ev === 'holed') return s.over >= 2 ? ['sag', 'cap'] : s.putt ? ['raise', 'pump', 'uppercut', 'cap', 'roar'] : ['roar', 'uppercut'];
  if (s.putt) return s.left < 1 && s.from > 4 ? ['cap', 'agony', 'stroll'] : ['agony', 'sag', 'stare'];
  const lost = s.ev === 'water' || s.ev === 'ob' || ['bunker', 'deep', 'rough'].includes(s.lie);
  if (lost || (s.contact < 0.62 && s.left > 12)) return ['sag', 'fling', 'stare'];
  return s.was === 'tee' ? ['tee', 'uppercut', 'stroll', 'pump', 'cap'] : ['stroll', 'pump', 'cap', 'uppercut'];
}

/**
 * Once it's come to rest: { act, view, views } or null.
 * s = { ev, putt, from, left, went (yards), lie, was (the lie it was hit from), contact, power, reach (the club's full carry),
 *       par, over (strokes to par, holed), lip, watched (we've been with him already this shot), often,
 *       always (never go without: something that suits, a different one each time) }
 */
export function onceDone(s, rnd = Math.random) {
  const FT = 1 / 3;
  if (s.always) return cast(anyFor(s), rnd, true);
  const some = (p) => rnd() < Math.min(1, p * (0.55 + s.often)); // (often: 0.45 for "sometimes")
  const play = (p, ...acts) => (some(p) ? cast(acts, rnd) : null);
  if (s.ev === 'water' || s.ev === 'ob') return play(0.85, 'fling', 'sag', 'stare');
  if (s.ev === 'holed') {
    if (s.over <= -2 || (!s.putt && s.from > 5)) return play(1, 'roar', 'uppercut');
    if (s.putt && s.from >= 20 * FT) return play(0.9, 'raise', 'uppercut', 'raise', 'pump');
    if (s.over === -1) return play(0.8, 'pump', 'raise', 'pump', 'cap');
    if (s.putt && s.from >= 10 * FT) return play(0.6, 'pump', 'raise', 'cap');
    if (s.over >= 2) return play(0.5, 'sag');
    return s.from > 3 * FT ? play(0.12, 'cap') : null;
  }
  if (s.putt) {
    if (s.lip) return play(0.9, 'agony');
    if (s.from < 9 * FT && s.from > 1.5 * FT) return play(0.6, 'agony', 'sag');
    return s.left > Math.max(2.4, s.from * 0.35) ? play(0.5, 'sag', 'stare') : null;
  }
  const poor = s.power > 0.6 && (s.contact < 0.62 || s.went < s.reach * 0.55) && s.left > 12;
  if (poor) return play(0.8, 'fling', 'sag', 'stare');
  const safe = s.lie === 'fairway' || s.lie === 'firstcut' || s.lie === 'green' || s.lie === 'fringe';
  if (s.was === 'tee' && s.went >= 300 && s.lie !== 'bunker' && s.lie !== 'deep') return play(1, 'uppercut', 'pump', 'uppercut');
  if (s.from > 25 && s.left < Math.max(2.2, s.from * 0.028)) return s.left < 1.4 ? play(1, 'uppercut', 'roar') : play(0.85, 'pump', 'pump', 'cap');
  if (s.lie === 'bunker' || s.lie === 'deep') return play(0.65, 'sag', 'fling', 'stare');
  if (s.lie === 'rough' && some(0.4)) return cast(['sag', 'stare'], rnd);
  // an ordinary one: just golf
  if (s.was === 'tee') return play(s.watched ? 0.5 : 0.42, 'tee');
  return safe && s.went > 60 ? play(s.watched ? 0.12 : 0.24, 'stroll', 'stroll', 'cap') : null;
}
