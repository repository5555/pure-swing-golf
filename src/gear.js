// Clubs and balls: good, better and best of each, and what each adds to your golfer's skills while he's using it.
import { SKILLS } from './skills.js';
import { clamp } from './util.js';

export const TIERS = ['Good', 'Better', 'Best'];
/** kinds: what it's made for; each has what it adds at good, better and best. for: which clubs it counts with (none: all of them). */
export const GEAR = [
  {
    id: 'woods',
    name: 'Woods',
    for: (c) => !!c.wood,
    kinds: {
      far: ['Distance', [{ power: 3 }, { power: 7, strike: 2 }, { power: 12, strike: 4 }]],
      true: ['Control', [{ steady: 3 }, { steady: 7, strike: 3, power: 1 }, { steady: 11, strike: 6, power: 4 }]],
    },
  },
  {
    id: 'irons',
    name: 'Irons',
    for: (c) => !c.putter && !c.wood,
    kinds: {
      far: ['Distance', [{ power: 3 }, { power: 7, strike: 3 }, { power: 12, strike: 6, steady: 2 }]],
      spin: ['Spin', [{ spin: 3 }, { spin: 8, shape: 3, short: 2 }, { spin: 13, shape: 7, short: 5 }]],
    },
  },
  {
    id: 'putter',
    name: 'Putter',
    for: (c) => !!c.putter,
    kinds: {
      putt: ['Blade', [{ putt: 3 }, { putt: 8 }, { putt: 14 }]],
      mallet: ['Mallet', [{ putt: 3 }, { putt: 8 }, { putt: 14 }]],
      balanced: ['Balanced', [{ putt: 3 }, { putt: 8 }, { putt: 14 }]],
    },
    note: 'Whichever looks best to you: they all roll the same',
  },
  {
    id: 'ball',
    name: 'Ball',
    kinds: {
      far: ['Distance', [{ power: 4, spin: -4 }, { power: 6, spin: -2 }, { power: 9, spin: 3 }]],
      spin: ['Spin', [{ spin: 4, power: -3 }, { spin: 8, short: 2, power: -1 }, { spin: 12, short: 5, power: 3 }]],
    },
  },
];
export const START = { woods: { tier: 0, kind: 'far' }, irons: { tier: 0, kind: 'far' }, putter: { tier: 0, kind: 'putt' }, ball: { tier: 0, kind: 'far' } };

/** What one piece adds. */
export const adds = (g, bag) => {
  const it = bag[g.id] || START[g.id];
  return (g.kinds[it.kind] || Object.values(g.kinds)[0])[1][it.tier] || {};
};
/** What the bag adds with this club in his hands, skill by skill. */
export function bonus(bag, club) {
  const b = {};
  for (const g of GEAR) if (!g.for || (club && g.for(club))) for (const [k, v] of Object.entries(adds(g, bag))) b[k] = (b[k] || 0) + v;
  return b;
}
/** His skills with it. */
export function geared(S, bag, club) {
  const b = bonus(bag, club);
  return Object.fromEntries(SKILLS.map(({ id }) => [id, clamp(S[id] + (b[id] || 0), 0, 100)]));
}
/** "Power +7 · Ball Striking +3" */
export const said = (a) => Object.entries(a).map(([k, v]) => `${SKILLS.find((s) => s.id === k).name} ${v > 0 ? '+' : '−'}${Math.abs(v)}`).join(' · ');
