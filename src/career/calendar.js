// The career's three circuits and a season of golf on each. None of them is a real one: nor are the tournaments, or the trophies.
export const TOURS = {
  am: { name: 'Amateur Circuit', short: 'Amateur', size: 72, rounds: 2, field: 60, rank: 5, mark: 'am', says: 'No prize money, just a name to make' },
  minor: { name: 'Foundry Tour', short: 'Foundry', size: 110, rounds: 3, field: 90, rank: 14, purse: 1.1e6, mark: 'foundry', says: 'Long drives, small crowds, 20 cards a year' },
  tour: { name: 'Meridian Tour', short: 'Meridian', size: 150, rounds: 4, field: 120, rank: 50, purse: 9e6, mark: 'meridian', says: '150 cards. The best there are' },
};
export const WEEKS = 30;
// week, name, place, trophy, colour, { big: major|final|special, temp: how hot it is 0–1, hard: strokes harder than usual }
const E = (w, name, place, cup, tint, more = {}) => ({ w, name, place, cup, tint, ...more });
export const EVENTS = {
  tour: [
    E(1, 'Harbor Light Open', 'coast', 'lamp', '#e9b949'), E(2, 'Saguaro Classic', 'desert', 'cup', '#d98a4b', { temp: 0.5 }), E(3, 'Copper Canyon Invitational', 'desert', 'bowl', '#c2703d', { temp: 0.5 }),
    E(5, 'Kestrel Bay Championship', 'coast', 'wing', '#9fb7c9'), E(6, 'Gullwing Open', 'links', 'cup', '#c9ced3'), E(8, 'The Evergreen', 'coast', 'tree', '#3f9d63', { big: 'major', hard: 1.2 }),
    E(9, 'Driftwood Classic', 'coast', 'plate', '#b79a74'), E(10, 'Red Mesa Open', 'desert', 'obelisk', '#c8553d', { temp: 0.7 }), E(12, 'Lantern Point Invitational', 'links', 'lamp', '#e2a93b'),
    E(13, 'The Sundial Championship', 'desert', 'sun', '#f0b32e', { big: 'major', temp: 0.9, hard: 1 }), E(15, 'Tidewater Classic', 'coast', 'bowl', '#5f9ec4'), E(16, 'Marram Open', 'links', 'cup', '#a8b27a'),
    E(18, 'The Gannet Shield', 'links', 'shield', '#d7dce0', { big: 'major', hard: 1.6 }), E(19, 'The Ember Classic', 'desert', 'flame', '#e5632f', { temp: 1 }), E(20, 'Fogbank Invitational', 'coast', 'bell', '#aebdc6'),
    E(22, 'The Inlet Cup', 'coast', 'cup', '#e6c35c'), E(23, 'Nightjar Open', 'desert', 'wing', '#8d7cc3', { temp: 0.6 }), E(25, 'The Northern Crown', 'coast', 'crown', '#f2cf5b', { big: 'major', hard: 1.5 }),
    E(26, 'Thornfield Classic', 'links', 'plate', '#a5636f'), E(28, 'The Meridian Championship', 'links', 'globe', '#f4d77a', { big: 'final', field: 30, hard: 0.5 }),
  ],
  minor: [
    E(1, 'Tin Roof Classic', 'desert', 'plate', '#9aa3ab', { temp: 0.4 }), E(3, 'Millstone Open', 'coast', 'stone', '#8e9aa0'), E(5, 'Switchback Open', 'desert', 'cup', '#b87b4b', { temp: 0.5 }), E(7, 'Riverbend Championship', 'coast', 'bowl', '#6fa3b8'),
    E(9, 'Boxcar Classic', 'links', 'bell', '#b4593f'), E(11, 'Prairie Fire Open', 'links', 'flame', '#d3713a'), E(13, 'Lumberyard Invitational', 'coast', 'tree', '#a07a4c'), E(15, 'Blacksmith Classic', 'desert', 'anvil', '#7d868d', { temp: 0.8 }),
    E(17, 'Copperhead Open', 'desert', 'cup', '#bf6b35', { temp: 0.8 }), E(19, 'Saltworks Open', 'links', 'obelisk', '#d9dde0'), E(21, 'Night Shift Classic', 'coast', 'lamp', '#e0b04a'), E(23, 'Quarry Championship', 'desert', 'stone', '#a89f92', { temp: 0.5 }),
    E(25, 'Ferryman Open', 'links', 'plate', '#6d93a6'), E(27, 'The Anvil Championship', 'coast', 'anvil', '#c6ccd1', { big: 'special', hard: 0.7 }),
  ],
  am: [
    E(2, 'Coastal Amateur', 'coast', 'plate', '#7fb2c9'), E(5, 'Sagebrush Amateur', 'desert', 'plate', '#a9b38b', { temp: 0.4 }), E(8, 'Lighthouse Amateur', 'links', 'lamp', '#e5c063'), E(11, 'Four Winds Amateur', 'links', 'wing', '#b9c6cf'),
    E(14, 'Canyon Amateur', 'desert', 'bowl', '#c77f4c', { temp: 0.7 }), E(17, 'Pacific Amateur', 'coast', 'cup', '#77b08a'), E(20, 'The National Amateur', 'coast', 'shield', '#e7c75a', { big: 'special', hard: 0.8 }), E(23, 'Dunes Amateur', 'links', 'plate', '#c8b98c'), E(26, 'Warden’s Gate Invitational', 'desert', 'bell', '#b59b6b'),
  ],
};
for (const [t, list] of Object.entries(EVENTS)) list.forEach((e, i) => Object.assign(e, { t, id: `${t}${i}` }));
export const ALL = Object.values(EVENTS).flat();
export const eventAt = (id) => ALL.find((e) => e.id === id);
export const inWeek = (w, t) => EVENTS[t].find((e) => e.w === w) || null;
export const MAJORS = EVENTS.tour.filter((e) => e.big === 'major');
export const roundsOf = (e) => TOURS[e.t].rounds;
/** What's at stake: prize money, points for the season and for the world ranking, all for winning it. */
export const purseOf = (e) => (TOURS[e.t].purse || 0) * (e.big === 'major' ? 2.2 : e.big === 'final' ? 2.8 : e.big ? 1.4 : 1);
export const rankOf = (e) => TOURS[e.t].rank * (e.big === 'major' ? 2 : e.big === 'final' ? 1.4 : e.big ? 1.5 : 1);
export const seasonPts = (e) => (e.big === 'major' ? 750 : e.big === 'final' ? 1000 : 500);
/** How big a day it is (see moment.js). */
export const sizeOf = (e) => (e.t === 'am' ? (e.big ? 'regular' : 'club') : e.t === 'minor' ? (e.big ? 'big' : 'regular') : e.big ? 'major' : 'big');
/** A share of it for finishing p-th. */
const MONEY = [18, 10.9, 6.9, 4.9, 4.1, 3.6, 3.35, 3.1, 2.9, 2.7];
const PTS = [1, 0.6, 0.38, 0.27, 0.22, 0.2, 0.18, 0.17, 0.16, 0.15];
export const moneyShare = (p) => (p <= 10 ? MONEY[p - 1] : 2 * Math.exp(-(p - 10) / 16) + 0.15) / 100;
export const ptsShare = (p) => (p <= 10 ? PTS[p - 1] : 0.15 * Math.exp(-(p - 10) / 18));
