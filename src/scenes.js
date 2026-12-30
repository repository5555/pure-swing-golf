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
  teeup: ['quarter', 'side', 'front', 'low'],
  teeup2: ['quarter', 'side', 'front', 'low'],
  setup: ['behind', 'back', 'quarter'],
  setup2: ['behind', 'back', 'quarter'],
  read: ['front', 'side', 'quarter'],
  plumb: ['front', 'side', 'quarter'],
  watch: ['behind', 'quarter', 'far', 'low'],
  steer: ['behind', 'far', 'back'],
  pickup: ['behind', 'quarter', 'back', 'far'],
  spin: ['behind', 'far', 'quarter'],
  turn: ['behind', 'far', 'back'],
  despair: ['behind', 'far', 'quarter'],
  tee: ['quarter', 'behind', 'far'],
  tee2: ['quarter', 'behind', 'far'],
  stroll: ['behind', 'far', 'back'],
  stare: ['behind', 'far', 'back'],
  what: ['behind', 'far', 'quarter'],
  wave: ['quarter', 'side', 'far'],
  pump: ['quarter', 'side', 'front', 'low'],
  fist: ['quarter', 'side', 'front', 'low'],
  big: ['quarter', 'side', 'low', 'front'],
  fetch: ['side', 'quarter', 'front'],
  miss: ['quarter', 'side', 'far'],
  crouch: ['side', 'quarter', 'far'],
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

const POOR = new Set(['bunker', 'deep', 'rough']);

/**
 * As the ball leaves: { act, view, views, watch } for a full shot, watch: does the camera stay with him for it?
 * s = { contact, end (the lie it'll finish in, or 'water' / 'ob'), close (it'll stop by the hole), T (s in the air), often (0–1),
 *       tee (was it off a tee?), always (never go without) }
 */
export function asItFlies(s, rnd = Math.random) {
  const pick = s.tee && s.T > 5.2 ? ['pickup'] : []; // (time enough to see him do it)
  // (how likely he is to do anything, and what)
  const [p, acts] =
    s.end === 'water' || s.end === 'ob' ? [0.9, ['despair', 'turn']]
    : s.contact < 0.62 || s.end === 'deep' ? [0.8, ['spin', 'turn']]
    : s.end === 'bunker' ? [0.7, ['spin', 'steer']]
    : s.end === 'rough' ? [0.6, ['steer', 'steer', 'spin']]
    : s.close || s.contact >= 0.95 ? [0.85, ['watch', ...pick]]
    : [0.6, ['watch', 'steer', ...pick]];
  if (s.always) return { ...cast(acts, rnd, true), watch: s.T > 3 };
  const does = rnd() < p;
  const watch = s.T > 3.6 && rnd() < s.often;
  if (!does && !watch) return null;
  return { ...cast(does ? acts : ['watch'], rnd), watch };
}

/**
 * What it was worth, once it's done: [how likely he is to show it (0–1), the moves that would do]; null: nothing in it.
 * What counts is what it was for (par, birdie…), how far it came and how close it finished. The distances aren't
 * exact: each is judged a little long or short, a different way every time.
 */
export function worth(s, rnd = Math.random) {
  const about = (d) => d * (0.86 + 0.28 * rnd());
  const ft = about(s.from * 3); // how far it had to go
  const yds = about(s.from);
  const left = about(s.left * 3); // …and how far it still has (ft)
  if (s.ev === 'water' || s.ev === 'ob') return s.sour ? [0.35, ['stare', 'what']] : [0.9, ['despair', 'turn', 'what']];
  if (s.ev === 'holed') {
    if (s.strokes === 1 || s.over <= -3) return [1, ['big']];
    if (!s.putt) {
      // holed from off the green
      if (s.over > 0) return [0.5, ['wave']];
      if (yds >= 50 || s.over <= -2) return [1, ['big']];
      return yds >= 18 || s.over < 0 ? [1, ['fist', 'pump']] : [0.95, ['pump']];
    }
    if (s.over > 0) return s.over >= 3 ? [0.3, ['stare']] : null; // (a bogey or worse is nothing to shout about, however long the putt)
    if (s.over === 0) return ft >= 45 ? [1, ['fist']] : ft >= 20 ? [0.9, ['pump']] : ft >= 9 ? [0.45, ['fetch', 'pump']] : [0.15, ['fetch']];
    if (s.over === -1) return ft >= 58 ? [1, ['big']] : ft >= 38 ? [1, ['fist', 'fist', 'big']] : ft >= 20 ? [0.95, ['pump', 'pump', 'fist']] : ft >= 8 ? [0.6, ['fetch', 'pump']] : [0.35, ['fetch']];
    return ft >= 25 ? [1, ['big']] : ft >= 10 ? [1, ['fist', 'big']] : [0.95, ['pump', 'fist']]; // eagle
  }
  if (s.putt) {
    const matters = s.over <= 0; // (it was for par, or better)
    if (s.lip) return matters && ft < 15 ? [0.95, ['crouch', 'miss']] : [0.7, ['miss']];
    if (ft < 9 && ft > 1.5) return matters ? [0.7, ['crouch', 'miss']] : [0.35, ['stare', 'miss']];
    if (s.left * 3 > Math.max(6, s.from * 3 * 0.3)) return [0.45, ['miss', 'stare']];
    return ft >= 40 && left < 2 ? [0.35, ['wave']] : null; // (a long one, stone dead)
  }
  if (POOR.has(s.lie) || (s.power > 0.6 && (s.contact < 0.62 || s.went < s.reach * 0.55) && s.left > 12)) {
    const bad = s.lie === 'deep' || s.lie === 'bunker' || s.contact < 0.62;
    if (s.was !== 'tee' && s.left < 12 && !bad) return null; // (just off the green: no harm done)
    return s.sour ? [0.2, ['stare']] : bad ? [0.6, ['what', 'stare', 'turn']] : [0.25, ['stare', 'what']];
  }
  if (s.was === 'tee' && s.par > 3) {
    // a drive: it has to be long and in the fairway
    const yd = s.went * (0.98 + 0.04 * rnd());
    if (s.lie === 'fairway' && yd >= 330) return [1, ['fist', 'pump']];
    if (s.lie === 'fairway' && yd >= 300) return [0.95, ['pump']];
    return s.picked ? null : [s.lie === 'fairway' && yd >= 275 ? 0.5 : 0.4, ['tee', 'tee2']];
  }
  // at the green: how close, for how far it came (from sand, it's a better one than it looks)
  const far = yds * (s.was === 'bunker' ? 2 : 1);
  if (left <= 3.2) return far >= 150 ? [1, ['fist', 'pump']] : far >= 95 ? [1, ['pump']] : far >= 55 ? [0.7, ['pump', 'wave']] : far >= 28 ? [0.5, ['wave']] : [0.12, ['wave']];
  if (left <= 7) return far >= 150 ? [0.85, ['pump']] : far >= 95 ? [0.6, ['wave', 'pump']] : far >= 55 ? [0.3, ['wave']] : null;
  if (left <= 14 && far >= 120) return [0.45, ['wave']];
  if (s.was === 'tee') return s.picked ? null : [0.4, ['tee', 'tee2']];
  return s.went > 60 ? [0.22, ['stroll']] : null;
}

/**
 * Once it's come to rest: { act, view, views } or null.
 * s = { ev, putt, from, left, went (yards), lie, was (the lie it was hit from), contact, power, reach (the club's full carry), par, strokes,
 *       over (strokes to par), lip, sour (he's shown what he thought of it already), picked (his tee's in his pocket), often,
 *       always (never go without: something that suits, a different one each time) }
 */
export function onceDone(s, rnd = Math.random) {
  const it = worth(s, rnd);
  if (s.always) return cast(it ? it[1] : [s.putt ? 'stare' : 'stroll'], rnd, true);
  // (the bigger the moment, the less it's left to chance: "sometimes" is 0.45)
  return it && rnd() < it[0] * Math.min(1, 0.5 + s.often + it[0] * 0.25) ? cast(it[1], rnd) : null;
}

/** Before he hits one: { act, view, views } or null. s = { putt, from (yards), lie, often, always } */
export function before(s, rnd = Math.random) {
  const acts = s.putt ? (s.from > 3.3 ? ['read', 'plumb'] : null) : s.from > 60 && s.lie === 'fairway' ? ['setup', 'setup2'] : null; // (in the trees there's nowhere for a camera)
  if (!acts) return null;
  return s.always || rnd() < s.often * (s.putt ? 0.5 : 0.25) ? cast(acts, rnd, true) : null;
}

/** How a swing of this size ends (one of ACTS); null: just as it was captured. back: how far back it went (0–1); went: how far a putt rolls (yards). */
export function finishFor({ putt, back, went }, rnd = Math.random) {
  if (putt) return went < 4 ? 'puttShort' : went < 10 ? 'putt' : 'puttLong';
  if (back > 0.85) return any(['drive1', 'drive2', 'drive4', null], rnd);
  return back > 0.72 ? 'pitch' : back > 0.55 ? 'chipLong' : back > 0.35 ? 'chip' : 'chipShort';
}
