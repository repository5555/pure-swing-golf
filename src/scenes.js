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
  // (over his shoulder, low, with the hole beyond him; and from just past the hole, looking back at him over it)
  line: { th: 13, d: 4.3, h: 0.8, fov: 40, up: 0.95, aside: 0.62 },
  overHole: { hole: true, h: 0.62, up: 0.85, aside: 0.45 },
  side: { th: 82, d: 10, h: 1.3, fov: 17, up: 1.0 },
  front: { th: 128, d: 9, h: 1.3, fov: 19, up: 1.0 },
};
// what each move is best seen from, and the rest to fall back on if a tree's in the way
export const FROM = {
  teeup: ['quarter', 'side', 'front', 'low'],
  teeup2: ['quarter', 'side', 'front', 'low'],
  mend: ['side', 'quarter', 'front'],
  setup: ['behind', 'back', 'quarter'],
  setup2: ['behind', 'back', 'quarter'],
  read: ['overHole', 'line', 'front', 'quarter'],
  plumb: ['line', 'overHole', 'front', 'quarter'],
  drive1: ['quarter', 'low', 'behind', 'far'],
  drive2: ['quarter', 'low', 'behind', 'far'],
  drive4: ['quarter', 'low', 'behind', 'far'],
  goLeft: ['behind', 'far', 'low'],
  goRight: ['behind', 'far', 'low'],
  pickup: ['behind', 'quarter', 'back', 'far'],
  spin: ['behind', 'far', 'quarter'],
  turn: ['behind', 'far', 'back'],
  despair: ['behind', 'far', 'quarter'],
  tee: ['quarter', 'behind', 'far'],
  tee2: ['quarter', 'behind', 'far'],
  stare: ['behind', 'far', 'back'],
  what: ['behind', 'far', 'quarter'],
  wave: ['front', 'side', 'quarter'],
  pump: ['front', 'side', 'quarter'],
  fist: ['front', 'side', 'quarter'],
  big: ['front', 'side', 'quarter'],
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

const POOR = new Set(['bunker', 'deep', 'rough', 'waste']);

/**
 * As the ball leaves: { act, view, views, watch } for a full shot, watch: does the camera stay with him for it?
 * s = { contact, end (the lie it'll finish in, or 'water' / 'ob'), great (a drive or an approach to be proud of), T (s in the air), often (0–1),
 *       wide (-1: it's going well left of where he wanted it, 1: well right, 0: neither), tee (was it off a tee?), always (never go without) }
 */
export function asItFlies(s, rnd = Math.random) {
  const pick = s.tee && s.T > 5.2 ? ['pickup'] : []; // (time enough to see him do it)
  const wave = s.wide > 0 ? 'goLeft' : 'goRight'; // (back the way it should have gone)
  // (how likely he is to do anything, and what)
  const [p, acts] =
    s.end === 'water' || s.end === 'ob' ? [0.9, s.wide && s.contact >= 0.62 ? ['despair', 'turn', wave] : ['despair', 'turn']]
    : s.contact < 0.62 || s.end === 'deep' ? [0.8, ['spin', 'turn']]
    : s.great ? [0.95, ['drive4', 'drive1', ...pick]]
    : s.wide ? [0.7, [wave, 'spin', 'drive2']]
    : s.end === 'bunker' ? [0.6, ['spin', 'turn']]
    : s.end === 'rough' ? [0.4, ['spin', 'drive2']]
    : [0.5, ['drive1', 'drive2', ...pick, 'drive4']];
  if (s.always) return { ...cast(acts, rnd, true), watch: s.T > 3 };
  const does = rnd() < p;
  const watch = s.T > 3.6 && rnd() < s.often * (s.great ? 1.6 : 1); // (more often than not, for a good one)
  if (!does && !watch) return null;
  return { ...cast(does ? acts : ['drive1', 'drive2'], rnd), watch };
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
    // (300 is a huge one here, and helped by the wind or a hill; about as far as he can hit it is a good one too)
    if (s.lie === 'fairway' && yd >= 300) return [1, ['fist', 'pump']];
    if (greatOne({ ...s, tee: true, end: s.lie })) return [0.95, ['pump', 'wave']];
    return s.picked ? null : [s.lie === 'fairway' ? 0.5 : 0.35, ['tee', 'tee2']];
  }
  // at the green: how close, for how far it came (from sand, it's a better one than it looks)
  const far = yds * (s.was === 'bunker' ? 2 : 1);
  if (left <= 3.2) return far >= 150 ? [1, ['fist', 'pump']] : far >= 95 ? [1, ['pump']] : far >= 55 ? [0.7, ['pump', 'wave']] : far >= 28 ? [0.5, ['wave']] : [0.12, ['wave']];
  if (left <= 8) return far >= 140 ? [0.9, ['pump']] : far >= 95 ? [0.75, ['pump', 'wave']] : far >= 55 ? [0.3, ['wave']] : null;
  if (left <= 16 && far >= 110) return [0.6, ['wave', 'pump']];
  if (s.was === 'tee') return s.picked ? null : [0.4, ['tee', 'tee2']];
  return null;
}

/**
 * Once it's come to rest: { act, view, views } or null.
 * s = { ev, putt, from, left, went (yards), lie, was (the lie it was hit from), contact, power, reach (the club's full carry), par, strokes,
 *       over (strokes to par), lip, sour (he's shown what he thought of it already), picked (his tee's in his pocket), often,
 *       always (never go without: something that suits, a different one each time) }
 */
export function onceDone(s, rnd = Math.random) {
  const it = worth(s, rnd);
  if (s.always) return cast(it ? it[1] : [s.putt || POOR.has(s.lie) ? 'stare' : 'wave'], rnd, true);
  // (the bigger the moment, the less it's left to chance: "sometimes" is 0.45)
  return it && rnd() < it[0] * Math.min(1, 0.5 + s.often + it[0] * 0.25) ? cast(it[1], rnd) : null;
}

/** A shot to be proud of, once it's known how it finishes: s as for asItFlies' and worth's, off: yards wide of where he wanted it. */
export function greatOne(s) {
  if (s.tee && s.par > 3) return s.end === 'fairway' && s.went >= (s.contact >= 0.92 ? s.reach * 0.95 : Math.min(300, s.reach * 1.06));
  return s.from >= 50 && (s.end === 'green' || s.end === 'fringe') && s.left * 3 <= Math.min(18, s.from * 0.1);
}
/** Which side a shot's gone, if it's gone well wide: -1 left, 1 right, 0 neither. off: yards right of where it was meant to go. */
export function wideOne({ off, end, from, tee, par }) {
  if (end === 'green' || end === 'fringe' || (tee && par > 3 && (end === 'fairway' || end === 'firstcut'))) return 0;
  return Math.abs(off) > (tee && par > 3 ? 13 : Math.max(7, from * 0.065)) ? Math.sign(off) : 0;
}

/** Before he hits one: { act, view, views } or null. s = { putt, from (yards), lie, often, always } */
export function before(s, rnd = Math.random) {
  // (a mark he's made in the green: he sees to it, more often than not the bigger it is)
  if (s.mark && (s.always || rnd() < s.often * (0.75 + 0.9 * s.mark.deep))) return cast(['mend'], rnd, true);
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
