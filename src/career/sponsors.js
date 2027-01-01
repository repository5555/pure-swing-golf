// Who'd like their name on your hat. All made up, like the makers in shop.js (who sponsor players too, and let you have their things for less).
import { BRANDS } from './shop.js';

/** k: how they pay by the start; w: how they pay for a win. */
export const SPONSORS = {
  tuskard: { name: 'Tuskard Trucks', says: 'Built like one', logo: 'Rhino', k: 1.25, w: 0.9 },
  kettle: { name: 'Old Kettle Coffee', says: 'For the first tee time', logo: 'Kettle', k: 1.1, w: 0.8 },
  cairnwell: { name: 'Cairnwell Outdoors', says: 'Boots, packs, tents', logo: 'Cairn', k: 1, w: 1.1 },
  bearing: { name: 'Truebearing', says: 'Watches that keep time', logo: 'Compass', k: 0.9, w: 1.7 },
  oakmere: { name: 'Oakmere Bank', says: 'Slow and steady', logo: 'Acorn', k: 1.5, w: 0.6 },
  ...Object.fromEntries(['stormhale', 'brasswick', 'ironwren', 'corvane', 'tidemark', 'hollis', 'skerry'].map((b) => [b, { name: BRANDS[b].name, says: BRANDS[b].says, logo: BRANDS[b].logo, brand: b, k: 0.75, w: { corvane: 1.5, stormhale: 1.3 }[b] || 1 }])),
};
export const sponsorOf = (C) => (C.spon ? { ...SPONSORS[C.spon.id], ...C.spon } : null);
const round = (v) => (v >= 20000 ? Math.round(v / 1000) * 1000 : v >= 2000 ? Math.round(v / 100) * 100 : Math.round(v / 50) * 50);
/** Somebody gets in touch. n: how many of them; fame: how well you're known, 0–1. */
export function approach(C, r, t, fame, n = 1) {
  if (t === 'am') return [];
  C.offers ||= [];
  const list = Object.keys(SPONSORS).filter((id) => id !== C.spon?.id && !C.offers.some((o) => o.id === id));
  for (let k = 0; k < n && list.length && C.offers.length < 3; k++) {
    const id = list.splice(Math.floor(r() * list.length), 1)[0];
    const S = SPONSORS[id];
    const base = (t === 'tour' ? 5000 + 75000 * fame ** 1.5 : 350 + 900 * fame) * (0.85 + 0.3 * r());
    C.offers.push({ id, start: round(base * S.k), win: round(base * S.w * 11), years: 1 + Math.floor(r() * 3), till: C.year * 100 + C.week + 6 });
  }
  return C.offers;
}
/** Offers don't wait for ever. */
export function tidy(C) {
  const now = C.year * 100 + C.week;
  if (C.offers) C.offers = C.offers.filter((o) => o.till > now && o.till < now + 100);
  if (C.spon && C.year > C.spon.until) {
    const { name } = SPONSORS[C.spon.id];
    C.spon = null;
    return name;
  }
  return '';
}
export function sign(C, id) {
  const o = C.offers?.find((q) => q.id === id);
  if (!o) return false;
  C.spon = { id, start: o.start, win: o.win, until: C.year + o.years - 1, paid: 0 };
  C.offers = [];
  return true;
}
/** What they owe you for a week's work. */
export function pays(C, won) {
  if (!C.spon) return 0;
  const v = C.spon.start + (won ? C.spon.win : 0);
  C.spon.paid = (C.spon.paid || 0) + v;
  return v;
}
