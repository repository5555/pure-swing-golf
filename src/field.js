// The tournaments, one at each place (nine holes or eighteen): who's in it, what they shoot and how it stands. Forty made-up players, none of them
// after anybody real. Their scores for the whole round are drawn when it begins (from the one seed, so it's the same round
// when it's picked up again) and come out as you play; how good they are goes by the difficulty.
import { mulberry32 } from './util.js';
import { faceOf } from './faces.js';
import { LOGOS } from './logos.js';
import { EVENTS, sizeOf, standsAt } from './career/calendar.js';

/** What's played at each place (see PLACES in course.js), and how big a day it is there (see moment.js). None of them after a real one. */
// (the same ones as in a career: the biggest of each place's)
const KINDS = ['major', 'flagship', 'final', 'invite', 'party', 'payday', 'people', 'tour'];
export const CUPS = { coast: { name: 'The Inlet Cup', event: 'regular', note: 'A friendly week by the sea', kind: 'tour', label: 'Tour Stop', tone: 'grand' } };
for (const e of EVENTS.tour.slice().sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind)))
  CUPS[e.place] ||= { name: e.name, event: e.kind === 'tour' || e.kind === 'people' ? 'regular' : sizeOf(e), note: e.says, kind: e.kind, label: e.label, tone: e.tone, stands: standsAt(e) };
export const cupAt = (T) => CUPS[T?.place] || CUPS.coast;
// name; how good he is (- better, about -1 to 1); then his looks: skin, hair, beard, hair colour, hat, hat colour, polo,
// stripes, stripe colour, slacks, build
export const PLAYERS = [
  ['Dex Harlow', -1.1, 'Natural', 'Short', 'Stubble', 'Dark Brown', 'Fitted', 'White', 'Red', 'Plain', 'White', 'Navy', 'Athletic'],
  ['Otis Fennimore', -0.9, 'Deep Brown', 'Buzz', 'Goatee', 'Black', 'Fitted', 'Black', 'White', 'Chest', 'Navy', 'Grey', 'Muscular'],
  ['Miles Tarrant', -0.8, 'Fair', 'Medium', 'None', 'Red', 'Visor', 'White', 'Green', 'Plain', 'White', 'Khaki', 'Slim'],
  ['Rafe Castellan', -0.8, 'Olive', 'Medium', 'Short', 'Black', 'None', 'Navy', 'Navy', 'Pencil', 'White', 'White', 'Athletic'],
  ['Theo Winslade', -0.7, 'Light', 'Short', 'Full', 'Brown', 'Adjustable', 'Navy', 'Light Blue', 'Plain', 'White', 'Grey', 'Athletic'],
  ['Jonah Pruitt', -0.6, 'Tan', 'Short', 'None', 'Dark Brown', 'Fitted', 'Red', 'White', 'Classic', 'Red', 'Navy', 'Athletic'],
  ['Kenji Morisato', -0.6, 'Golden', 'Short', 'None', 'Black', 'Visor', 'Black', 'Pink', 'Plain', 'White', 'Black', 'Slim'],
  ['Mateo Zarrabia', -0.5, 'Tan', 'Long', 'Stubble', 'Black', 'Adjustable', 'White', 'Black', 'Plain', 'White', 'Khaki', 'Athletic'],
  ['Cal Brindley', -0.5, 'Fair', 'Buzz', 'Full', 'Red', 'Fitted', 'Green', 'Green', 'Bold', 'White', 'Khaki', 'Heavier'],
  ['Soren Blackwood', -0.4, 'Fair', 'Long', 'Short', 'Blond', 'None', 'Navy', 'Light Blue', 'Plain', 'White', 'Navy', 'Muscular'],
  ['Luca Ferrandini', -0.4, 'Olive', 'Medium', 'Stubble', 'Dark Brown', 'Visor', 'Navy', 'White', 'Pencil', 'Sky', 'Navy', 'Slim'],
  ['Desmond Achterley', -0.4, 'Brown', 'Bald', 'Full', 'Black', 'Fitted', 'Navy', 'Blue', 'Classic', 'White', 'White', 'Heavier'],
  ['Kofi Mensarah', -0.3, 'Deep Brown', 'Short', 'None', 'Black', 'Adjustable', 'Sky', 'Red', 'Plain', 'White', 'Black', 'Athletic'],
  ['Arjun Velhari', -0.3, 'Brown', 'Medium', 'Short', 'Black', 'Fitted', 'White', 'Navy', 'Chest', 'Yellow', 'Grey', 'Slim'],
  ['Wyatt Stonebrook', -0.2, 'Natural', 'Medium', 'Goatee', 'Brown', 'Adjustable', 'Black', 'White', 'Bold', 'Green', 'Khaki', 'Muscular'],
  ['Hugo Lindqvar', -0.2, 'Light', 'Short', 'None', 'Blond', 'Visor', 'Sky', 'Navy', 'Plain', 'White', 'White', 'Athletic'],
  ['Beau Tillery', -0.1, 'Natural', 'Buzz', 'Stubble', 'Brown', 'Fitted', 'Red', 'Light Blue', 'Classic', 'Navy', 'Khaki', 'Heavier'],
  ['Silas Crowhurst', -0.1, 'Fair', 'Bald', 'Short', 'Grey', 'Fitted', 'Black', 'Black', 'Pencil', 'White', 'Grey', 'Slim'],
  ['Ren Takahira', 0, 'Golden', 'Medium', 'None', 'Black', 'None', 'White', 'White', 'Plain', 'White', 'Black', 'Athletic'],
  ['Ezra Whitlaw', 0, 'Light', 'Medium', 'Full', 'Dark Brown', 'Adjustable', 'Green', 'Pink', 'Classic', 'White', 'Navy', 'Slim'],
  ['Gideon Marsh', 0, 'Tan', 'Short', 'Full', 'Grey', 'Visor', 'White', 'Blue', 'Plain', 'White', 'Khaki', 'Heavier'],
  ['Marco Bellandi', 0.1, 'Olive', 'Short', 'Goatee', 'Black', 'Fitted', 'Navy', 'Red', 'Pencil', 'White', 'White', 'Athletic'],
  ['Nico Stavrakos', 0.1, 'Olive', 'Long', 'Short', 'Dark Brown', 'Adjustable', 'Black', 'Light Blue', 'Bold', 'White', 'Grey', 'Muscular'],
  ['Andre Montclair', 0.1, 'Brown', 'Short', 'Goatee', 'Black', 'None', 'White', 'Pink', 'Plain', 'White', 'Navy', 'Athletic'],
  ['Jamal Everhart', 0.2, 'Deep Brown', 'Buzz', 'Short', 'Black', 'Visor', 'White', 'Navy', 'Bold', 'White', 'White', 'Muscular'],
  ['Tyrell Goodwater', 0.2, 'Deep Brown', 'Bald', 'None', 'Black', 'Fitted', 'Red', 'Green', 'Plain', 'White', 'Black', 'Athletic'],
  ['Finn Gallowhill', 0.2, 'Fair', 'Short', 'Stubble', 'Red', 'Adjustable', 'White', 'Navy', 'Classic', 'Green', 'Khaki', 'Athletic'],
  ['Ewan Mactavery', 0.3, 'Fair', 'Medium', 'Full', 'Red', 'Fitted', 'Navy', 'White', 'Chest', 'Red', 'Olive', 'Heavier'],
  ['Cillian Drumgold', 0.3, 'Light', 'Buzz', 'None', 'Dark Brown', 'Visor', 'Green', 'Black', 'Plain', 'White', 'Grey', 'Slim'],
  ['Pablo Quintavar', 0.4, 'Tan', 'Medium', 'Goatee', 'Black', 'Fitted', 'White', 'Blue', 'Bold', 'Navy', 'Khaki', 'Heavier'],
  ['Diego Salvatara', 0.4, 'Tan', 'Buzz', 'Full', 'Black', 'None', 'White', 'Red', 'Classic', 'White', 'Navy', 'Muscular'],
  ['Anders Hjelmby', 0.5, 'Fair', 'Medium', 'Short', 'Blond', 'Adjustable', 'Red', 'White', 'Plain', 'White', 'Navy', 'Athletic'],
  ['Bram Vandermoor', 0.5, 'Light', 'Long', 'None', 'Blond', 'Visor', 'Black', 'Green', 'Pencil', 'White', 'White', 'Slim'],
  ['Felix Brandauer', 0.6, 'Natural', 'Bald', 'Goatee', 'Brown', 'Fitted', 'Sky', 'Light Blue', 'Chest', 'White', 'Navy', 'Heavier'],
  ['Sunil Kapadwar', 0.6, 'Brown', 'Short', 'Full', 'Black', 'Adjustable', 'Navy', 'Pink', 'Pencil', 'Navy', 'Grey', 'Athletic'],
  ['Minho Baekwon', 0.7, 'Golden', 'Medium', 'Stubble', 'Black', 'Fitted', 'Black', 'Light Blue', 'Plain', 'White', 'White', 'Slim'],
  ['Tai Nakoana', 0.7, 'Brown', 'Long', 'Goatee', 'Black', 'Visor', 'Navy', 'Red', 'Bold', 'White', 'Khaki', 'Muscular'],
  ['Reuben Ashgrove', 0.8, 'Natural', 'Medium', 'Short', 'Grey', 'Adjustable', 'White', 'Navy', 'Plain', 'White', 'Olive', 'Slim'],
  ['Grady Lockridge', 0.9, 'Light', 'Buzz', 'Goatee', 'Grey', 'Fitted', 'Green', 'White', 'Classic', 'Sky', 'Navy', 'Heavier'],
  ['Vance Merrivale', 1.1, 'Tan', 'Short', 'None', 'Grey', 'None', 'White', 'Black', 'Chest', 'Red', 'Grey', 'Heavier'],
].map(([name, skill, skin, hair, beard, hairColor, hat, cap, shirt, stripes, stripe, slacks, build], i) => ({
  name, skill, build, short: name.split(' ').pop(), face: faceOf(mulberry32(i * 7 + 11)),
  wear: { eyes: ['Golden', 'Olive', 'Tan', 'Brown', 'Deep Brown'].includes(skin) ? ['Dark Brown', 'Brown'][i % 2] : ['Blue', 'Brown', 'Hazel', 'Green', 'Grey'][i % 5], skin, hair, beard, hairColor, hat, cap, shirt, stripes, stripe, slacks, belt: i % 3 ? 'Black' : 'Brown', shoes: ['White', 'Black', 'White', 'Grey', 'Brown'][i % 5], glove: 'White', top: ['Polo', 'Polo', 'Polo', 'Quarter Zip', 'Polo', 'Open Zip', 'Vest'][i % 7], sleeve: ['White', 'Navy', 'Black'][i % 3], logo: Object.keys(LOGOS)[(i * 5 + 1) % Object.keys(LOGOS).length], ...[{ cut: '', shoe2: '', sole: '' }, { cut: 'Saddle', shoe2: '#8a5a36', sole: '' }, { cut: 'Heel', shoe2: '#3a5a8c', sole: '' }, { cut: 'Stripe', shoe2: '#ececec', sole: '#ececec' }][i % 4] },
}));

/** How a round of nine comes out on average, over par: some have a good day, some a bad one. */
export const USUAL = { beginner: 7, easy: 5, medium: 2.5, hard: 1.3, expert: 0.4, realism: 1.3 };

/** Everybody's card, and how far ahead of you (or behind) each one is out on the course. */
export function draw(seed, level, holes) {
  const r = mulberry32(seed);
  const about = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.2832 * r());
  const tough = holes.map(() => (r() - 0.5) * 0.3); // (some holes are playing harder than others today)
  return PLAYERS.map((p) => {
    const day = ((USUAL[level] ?? USUAL.medium) + p.skill * 1.1) * (holes.length / 9) + about() * 1.6 * Math.sqrt(holes.length / 9);
    const card = holes.map((h, k) => {
      if (h.par === 3 && r() < 0.003) return 1;
      const d = Math.round(day / holes.length + tough[k] + about() * 0.75);
      return h.par + Math.min(4, Math.max(h.par === 5 && r() < 0.3 ? -2 : -1, d));
    });
    return { card, ahead: r() * 7.6 - 3.6 };
  });
}

export const toPar = (d) => (d === 0 ? 'E' : d > 0 ? `+${d}` : `−${-d}`);

/**
 * How it stands once you've played `mine.length` holes. T: the tournament ({ seed, level, partner, scores }).
 * Rows in order: { i (null: you), name, score (to par), thru, place, tied }; place is null before he has teed off.
 */
export function standings(T, holes, you = 'You') {
  // (in a career it's whoever's in it, with their rounds before this one: career/pages.js)
  T.field ||= T.draw ? T.draw(holes) : draw(T.seed, T.level, holes);
  const before = T.round > 1;
  const played = T.scores.length;
  const over = played >= holes.length;
  const sum = (card, n) => card.slice(0, n).reduce((a, s, k) => a + s - holes[k].par, 0);
  const rows = T.field.map((f, i) => {
    const thru = over ? holes.length : i === T.partner ? played : Math.min(holes.length, Math.max(0, Math.floor(played + f.ahead + 0.5)));
    return { i, name: (T.who || PLAYERS)[i].name, thru, score: (f.base || 0) + sum(f.card, thru), gone: f.gone };
  }).filter((q) => !q.gone);
  rows.push({ i: null, name: you, thru: played, score: (T.mine || []).reduce((a, b) => a + b, 0) + sum(T.scores, played) });
  const on = (q) => before || q.thru > 0;
  // (those still to start come last, in the order they're listed)
  rows.sort((a, b) => !on(a) - !on(b) || (on(a) ? a.score - b.score || b.thru - a.thru : 0) || (a.i === null ? -1 : b.i === null ? 1 : a.i - b.i));
  rows.forEach((q, k) => {
    if (!on(q)) return void (q.place = null);
    const up = rows[k - 1];
    q.place = up && up.score === q.score ? up.place : k + 1;
    if (up && up.score === q.score) up.tied = q.tied = true;
  });
  return rows;
}
export const placeOf = (q) => (q.place == null ? '–' : (q.tied ? 'T' : '') + q.place);

// kept in this browser: the one being played (or just finished), the ones left part way at the other places (kept), and how
// you've done: in all of them, and in each (by)
const KEY = 'pureSwing.tourney';
export function loadCup() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d?.v === 1) {
      // (from when there was only the one)
      d.kept ||= {};
      d.by ||= d.played ? { coast: { played: d.played, won: d.won, best: d.best } } : {};
      return d;
    }
  } catch {
    /* none yet, or storage blocked */
  }
  return { v: 1, now: null, played: 0, won: 0, best: 0, kept: {}, by: {} };
}
export function saveCup(cup) {
  try {
    localStorage.setItem(KEY, JSON.stringify(cup, (k, v) => (k === 'field' ? undefined : v)));
  } catch {
    /* storage blocked: it lasts for this visit only */
  }
}
