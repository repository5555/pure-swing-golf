// Holes you'd rather not play: what you make of them, worked out the way the rest of the field's scores are (field.js), by how
// good a golfer you are and how you go about it. The same tournament, hole and way of playing always come out the same, so
// there's nothing to be had by trying again.
import { mulberry32 } from './util.js';
import { USUAL } from './field.js';

/** mean: strokes a hole on top; wild: how far from his usual a hole can go. */
export const STYLES = {
  safe: { name: 'Safe', note: 'Fewer birdies, fewer disasters', mean: 0.02, wild: 0.5 },
  normal: { name: 'Normal', note: 'A bit of both', mean: 0, wild: 0.74 },
  attack: { name: 'Attack', note: 'More birdies, more trouble', mean: -0.03, wild: 1.02 },
};

const pick = (r, a) => a[Math.floor(r() * a.length)];
/** How it went, in a few words. */
export function told(r, par, d) {
  const ft = (a, b) => Math.round(a + r() * (b - a));
  if (d <= -2 && par === 3) return 'Hole in one!';
  if (d <= -2) return par === 5 ? `On in two, ${ft(8, 30)} ft putt` : 'Holed it from the fairway!';
  if (d === -1) return pick(r, par === 3 ? [`Tee shot to ${ft(3, 12)} ft`, `Holed a ${ft(15, 34)} ft putt`, 'Chipped in'] : [`Approach to ${ft(2, 10)} ft`, `Holed a ${ft(12, 32)} ft putt`, par === 5 ? 'Up and down from the front' : 'Wedge spun in close']);
  if (d === 0) return pick(r, ['Two putts', 'Fairway, green, two putts', 'Up and down from the rough', `Saved it from ${ft(5, 12)} ft`, 'Sand save']);
  if (d === 1) return pick(r, ['Three putts', 'Missed the green', 'In a bunker', 'Drive in the deep rough', `Missed from ${ft(4, 8)} ft`]);
  return pick(r, ['Penalty off the tee', 'Two in the sand', 'Lost one, dropped another', 'Hit a tree']);
}

/** One hole: { score, how }. skill: how much better than the usual player you are, about -1 (worse) to 1. */
export function simHole(T, holes, i, style, skill = 0) {
  const S = STYLES[style];
  const h = holes[i];
  const r = mulberry32((T.seed ^ ((i + 1) * 7919)) + style.length * 104729);
  for (let k = 0; k < 3; k++) r();
  const bell = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.2832 * r());
  const day = (mulberry32(T.seed + 77)() - 0.5) * 0.4; // (your day, good or bad)
  const over = (USUAL[T.level] ?? USUAL.medium) / 9 - skill * 0.28 + day + S.mean + bell() * S.wild;
  let d = Math.min(4, Math.max(h.par === 5 && r() < 0.3 + (style === 'attack' ? 0.25 : 0) ? -2 : -1, Math.round(over)));
  if (h.par === 3 && r() < 0.003) d = -2;
  return { score: h.par + d, how: told(r, h.par, d) };
}
