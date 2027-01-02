// The career's three circuits and a season of golf on each. None of them is a real one: nor are the tournaments, or the trophies.
export const TOURS = {
  am: { name: 'Amateur Circuit', short: 'Amateur', size: 72, rounds: 2, field: 60, rank: 5, mark: 'am', says: 'No prize money, just a name to make' },
  minor: { name: 'Foundry Tour', short: 'Foundry', size: 110, rounds: 3, field: 90, rank: 14, purse: 1.1e6, mark: 'foundry', says: 'The road to the big tour. 20 cards a year' },
  tour: { name: 'Meridian Tour', short: 'Meridian', size: 150, rounds: 4, field: 120, rank: 50, purse: 9e6, mark: 'meridian', says: '150 cards. The best there are' },
};
/** Forty tournaments on the big tour, one on each of the forty courses. */
export const WEEKS = 42;
/** …and where each week of a season was when there were thirty of them, for careers begun then. */
export const OLD_WEEKS = 30;
export const newWeek = (w) => [1, 1, 2, 4, 5, 7, 8, 10, 11, 12, 14, 14, 17, 18, 20, 21, 24, 25, 26, 29, 30, 31, 32, 33, 34, 36, 37, 38, 41, 42, 42, 43][Math.max(0, Math.min(31, Math.round(w)))];
/**
 * What sort of a week it is. pay: the purse, next to an ordinary one. prs: what winning it does for your name, in prestige.
 * keep: who's let in (see waysIn in world.js). tone: how they carry on there, which the gallery goes by too (see moment.js).
 */
export const KINDS = {
  major: { name: 'Major', pay: 2.2, prs: 100, stars: 5, keep: 'major', tone: 'grand', says: 'One of the four that count' },
  final: { name: 'Season Final', pay: 2.8, prs: 70, stars: 5, keep: 'final', tone: 'grand', says: 'The top 30, and nobody else' },
  flagship: { name: 'Flagship', pay: 2.9, prs: 60, stars: 4, keep: 'best', tone: 'loud', says: 'The richest field of the year, round a stadium' },
  invite: { name: 'By Invitation', pay: 1.2, prs: 65, stars: 4, keep: 'invite', tone: 'hushed', says: 'You don’t enter. You’re asked' },
  payday: { name: 'Big Money', pay: 2.6, prs: 8, stars: 1, keep: '', tone: 'easy', says: 'A very large check, and a relaxed week' },
  party: { name: 'Stadium Event', pay: 1.1, prs: 18, stars: 2, keep: '', tone: 'party', says: 'The biggest crowds of the season' },
  people: { name: 'Community Event', pay: 0.8, prs: 16, stars: 2, keep: '', tone: 'party', says: 'Big local crowds and a warm welcome' },
  tour: { name: 'Tour Stop', pay: 1, prs: 20, stars: 2, keep: '', tone: 'grand', says: 'A good week’s work' },
  special: { name: 'Championship', pay: 1.4, prs: 8, stars: 2, keep: '', tone: 'grand', says: 'The one this tour wants most' },
  minor: { name: 'Foundry Stop', pay: 1, prs: 4, stars: 1, keep: '', tone: 'easy', says: 'A full field and a chance to move up' },
  am: { name: 'Amateur', pay: 0, prs: 2, stars: 1, keep: '', tone: 'easy', says: 'For the title, and a name' },
};
// week, name, place, trophy, colour, { kind: one of those, temp: how hot it is 0–1, hard: strokes harder than usual, says }
const E = (w, name, place, cup, tint, more = {}) => ({ w, name, place, cup, tint, ...more });
// (an event's id is its place in the list, and careers already under way know them by it: new ones go at the end)
export const EVENTS = {
  tour: [
    E(1, 'Harbor Light Open', 'coast', 'lamp', '#e9b949'), E(2, 'Palo Luna Classic', 'luna', 'palm', '#4fb0a8', { temp: 0.5, says: 'Warm, still and perfect. If you’re not six under by Friday you’re going home.' }), E(4, 'Copper Canyon Invitational', 'alpine', 'bowl', '#c2703d'),
    E(7, 'Kestrel Bay Championship', 'tern', 'wing', '#9fb7c9', { temp: 0.5 }), E(8, 'Gullwing Open', 'sands', 'gull', '#c9ced3', { temp: 0.4 }),
    E(11, 'The Evergreen', 'ever', 'tree', '#3f9d63', { kind: 'major', hard: 1.2, says: 'Flowers, towering pines and the fastest greens in golf. The one every player dreams about.' }),
    E(12, 'Driftwood Classic', 'longcloud', 'wave', '#3f9fb0'), E(6, 'Red Mesa Open', 'kloof', 'mesa', '#c8553d', { temp: 0.7 }), E(17, 'Lantern Point Invitational', 'jade', 'lantern', '#3a9a78', { says: 'The tour’s week in Korea. Huge crowds, and the best-kept course of the year.' }),
    E(18, 'The Sundial Championship', 'desert', 'sun', '#f0b32e', { kind: 'major', temp: 0.9, hard: 1, says: 'The hot one. Four days in the desert, and it takes patience as much as power.' }), E(21, 'Tidewater Classic', 'moss', 'shell', '#5f9ec4'), E(24, 'Marram Open', 'skellan', 'ewer', '#a8b27a'),
    E(26, 'The Gannet Shield', 'links', 'shield', '#2f5f8a', { kind: 'major', hard: 1.6, says: 'The oldest. Wind, rain, pot bunkers and a silver shield that has been played for longer than any other.' }), E(29, 'The Ember Classic', 'cider', 'flame', '#e5632f'), E(30, 'Fogbank Invitational', 'loon', 'bell', '#aebdc6'),
    E(32, 'The Inlet Cup', 'raven', 'compass', '#3f7fa0', { says: 'Across the border for a week of cold water, tall firs and a warm welcome.' }), E(33, 'Nightjar Open', 'whistle', 'moon', '#8d7cc3', { temp: 0.6 }),
    E(36, 'The Northern Crown', 'wex', 'crown', '#f2cf5b', { kind: 'major', hard: 1.5, says: 'The cruel one. Narrow fairways, deep grass, and par is a fine score every day.' }),
    E(37, 'Thornfield Classic', 'fetlock', 'horseshoe', '#a5636f', { says: 'Bluegrass, white fences, and one of the friendliest weeks on tour.' }), E(41, 'The Meridian Championship', 'cormorant', 'globe', '#1f5f8f', { kind: 'final', field: 30, hard: 0.5 }),
    E(5, 'The Thunder Flats Open', 'thunder', 'bolt', '#f08a2c', { kind: 'party', temp: 0.6, says: 'A hundred thousand people, one par 3 inside a stadium, and a roar you can hear from the parking lot.' }), E(10, 'The Conchlight Million', 'conch', 'pearl', '#e58aa0', { kind: 'payday', temp: 0.6, says: 'The richest ordinary week there is. The week before a major, so most of the big names are thinking about something else.' }),
    E(14, 'The Stadium Championship', 'heron', 'tower', '#4f86d8', { kind: 'flagship', temp: 0.4, hard: 0.6, says: 'Everybody who’s anybody, the biggest check in golf, and an island green with forty thousand people round it.' }), E(20, 'The Merlin Invitational', 'heath', 'hawk', '#cfd3c4', { kind: 'invite', field: 72, hard: 0.5, says: 'One of the oldest clubs in the game. The field is small, and every name in it was chosen.' }),
    E(25, 'Copa Olivar', 'olivar', 'cup', '#b9a14a', { temp: 0.7 }), E(31, 'The Long Grass Open', 'prairie', 'wreath', '#d9b55c', { kind: 'people', says: 'The whole county turns out for it. Nobody cheers louder for a good shot.' }),
    E(34, 'The Kitsune Cup', 'kitsune', 'fan', '#e0607c'), E(38, 'Toucan Gorge Open', 'gorge', 'toucan', '#3aa668', { kind: 'people', temp: 0.9, says: 'A warm river gorge, huge galleries, and the best atmosphere of the year.' }),
    E(16, 'Pecan Ford Classic', 'pecan', 'loving', '#4f6fc8', { temp: 0.5, says: 'A hundred years old, and the whole state turns out. Short, tight and hot.' }), E(15, 'Valcigale Open', 'valcigale', 'urn', '#8b76d0', { temp: 0.5, says: 'The first stop in Europe. Firm greens, warm evenings, and a field from everywhere.' }),
    E(9, 'The Magnolia Open', 'limpkin', 'tulip', '#d9c9a8', { temp: 0.5, says: 'Thick rough, firm greens and water everywhere. The top of the board is usually single figures.' }), E(19, 'Stonecutters Open', 'bluecut', 'block', '#5fb8cc'),
    E(22, 'The Millrace Championship', 'millrace', 'crystal', '#9fc4d0', { kind: 'invite', field: 90, hard: 0.9, says: 'A strong field, a hard course, and a crowd that knows its golf. Nobody turns this one down.' }), E(28, 'The Swan Invitational', 'bellecygne', 'swan', '#8fb4d0', { hard: 0.5, says: 'Played outside Paris, a short flight from the links the week before.' }),
    E(13, 'Tall Trees Championship', 'fogmantle', 'rings', '#9a5f3c', { says: 'Narrow avenues, cool mornings and heavy air. Hit it straight or hit it again.' }), E(3, 'The Canyon Open', 'sombra', 'plate', '#b9873f', { says: 'Everybody’s favorite course on the West Coast, and half the town knows somebody in the field.' }),
    E(27, 'The Glen Stag Open', 'corrie', 'stag', '#8a6a9c'), E(39, 'The Harvest Classic', 'quailvine', 'grapes', '#7a2f55', { temp: 0.5, says: 'Wine country in the fall. The last real chance to save your card.' }),
    E(35, 'The Ironwharf Championship', 'ironwharf', 'anchor', '#e2702c', { kind: 'special', pay: 1.5, prs: 30, stars: 3, says: 'Right across the harbor from downtown, with the points race down to its last few weeks.' }), E(23, 'High Sierra Open', 'tarn', 'midnight', '#e59a4a', { says: 'A mile and a half up, where the ball goes forever. Birdies, and plenty of them.' }),
  ],
  minor: [
    E(1, 'Tin Roof Classic', 'thunder', 'cup', '#9aa3ab', { temp: 0.4 }), E(4, 'Millstone Open', 'cider', 'plate', '#8e9aa0'), E(7, 'Switchback Open', 'alpine', 'cup', '#b87b4b'), E(10, 'Riverbend Championship', 'gorge', 'wave', '#6fa3b8', { temp: 0.5 }),
    E(13, 'Boxcar Classic', 'whistle', 'bell', '#b4593f'), E(15, 'Prairie Fire Open', 'prairie', 'flame', '#d3713a'), E(19, 'Lumberyard Invitational', 'loon', 'rings', '#a07a4c'), E(21, 'Blacksmith Classic', 'heath', 'anvil', '#7d868d'),
    E(25, 'Copperhead Open', 'desert', 'bowl', '#bf6b35', { temp: 0.8 }), E(29, 'Saltworks Open', 'skellan', 'obelisk', '#d9dde0'), E(31, 'Night Shift Classic', 'coast', 'moon', '#e0b04a'), E(33, 'Quarry Championship', 'bluecut', 'block', '#a89f92'),
    E(36, 'Ferryman Open', 'moss', 'anchor', '#6d93a6'), E(39, 'The Anvil Championship', 'sands', 'anvil', '#c6ccd1', { kind: 'special', hard: 0.7, says: 'Win this and the Gannet Shield has to let you in next year.' }),
    E(8, 'Farrier’s Open', 'fetlock', 'horseshoe', '#8d7a68'), E(17, 'Citrus Grove Open', 'limpkin', 'bowl', '#d08a3c', { temp: 0.5 }), E(23, 'Grapevine Open', 'quailvine', 'grapes', '#6f4a72', { temp: 0.5 }), E(27, 'Dockside Classic', 'ironwharf', 'lamp', '#d0703a'),
    E(3, 'Long Haul Open', 'sombra', 'compass', '#7a9a98'), E(37, 'Tollgate Open', 'millrace', 'stone', '#8e9a80'),
  ],
  am: [
    E(2, 'Coastal Amateur', 'coast', 'shell', '#7fb2c9'), E(7, 'Sagebrush Amateur', 'desert', 'plate', '#a9b38b', { temp: 0.4 }), E(11, 'Lighthouse Amateur', 'skellan', 'lamp', '#e5c063'), E(14, 'Four Winds Amateur', 'prairie', 'wing', '#b9c6cf'),
    E(20, 'Canyon Amateur', 'alpine', 'bowl', '#c77f4c'), E(25, 'Pacific Amateur', 'cormorant', 'ewer', '#77b08a'), E(30, 'The National Amateur', 'wex', 'wreath', '#e7c75a', { kind: 'special', hard: 0.8, prs: 12, stars: 3, says: 'Win this and the majors write to you. This year’s and next year’s.' }), E(33, 'Dunes Amateur', 'links', 'gull', '#c8b98c'), E(37, 'Warden’s Gate Invitational', 'heath', 'hawk', '#b59b6b'),
  ],
};
for (const [t, list] of Object.entries(EVENTS)) {
  list.forEach((e, i) => {
    const kind = e.kind || t;
    Object.assign(e, { ...KINDS[kind], ...e, label: KINDS[kind].name, says: e.says || KINDS[kind].says, kind, t, id: `${t}${i}` });
    // (majors and the final stand apart; the rest of the special ones are 'special')
    e.big = kind === 'major' || kind === 'final' ? kind : ['flagship', 'invite', 'party', 'payday', 'special'].includes(kind) ? 'special' : '';
  });
  list.sort((a, b) => a.w - b.w);
}
export const ALL = Object.values(EVENTS).flat();
export const eventAt = (id) => ALL.find((e) => e.id === id);
/** What's given out when a season's done. They've trophies, as the tournaments have. */
export const AWARDS = [
  { id: 'poy', name: 'Player of the Year', t: 'year', cup: 'poy', tint: '#d8a63c', says: 'The best season anybody had. Wins count most, and majors more than that.' },
  { id: 'roy', name: 'Rookie of the Year', t: 'year', cup: 'roy', tint: '#3f9d63', says: 'The best first season on the Meridian Tour. You only get one go at it.' },
  { id: 'mip', name: 'Most Improved Player', t: 'year', cup: 'mip', tint: '#2f7fb8', says: 'For whoever climbed furthest in the world ranking in a year.' },
];
/** Anything there's a trophy for. */
export const cupAt = (id) => AWARDS.find((a) => a.id === id) || eventAt(id);
export const inWeek = (w, t) => EVENTS[t].find((e) => e.w === w) || null;
export const MAJORS = EVENTS.tour.filter((e) => e.big === 'major');
export const roundsOf = (e) => TOURS[e.t].rounds;
/** What's at stake: prize money, points for the season and for the world ranking, all for winning it. */
export const purseOf = (e) => (TOURS[e.t].purse || 0) * e.pay;
export const rankOf = (e) => TOURS[e.t].rank * (e.big === 'major' ? 2 : e.big === 'final' ? 1.4 : e.kind === 'payday' ? 0.9 : e.kind === 'party' ? 1.1 : e.big ? 1.5 : 1);
export const seasonPts = (e) => (e.big === 'major' ? 750 : e.big === 'final' ? 1000 : 500);
/** How big a day it is (see moment.js). */
export const sizeOf = (e) => (e.t === 'am' ? (e.big ? 'regular' : 'club') : e.t === 'minor' ? (e.big ? 'big' : 'regular') : ['major', 'final', 'flagship', 'party'].includes(e.kind) ? 'major' : 'big');
/** Do they put the stands up? */
export const standsAt = (e) => e.t === 'tour' && e.kind !== 'tour';
/** A share of it for finishing p-th. */
const MONEY = [18, 10.9, 6.9, 4.9, 4.1, 3.6, 3.35, 3.1, 2.9, 2.7];
const PTS = [1, 0.6, 0.38, 0.27, 0.22, 0.2, 0.18, 0.17, 0.16, 0.15];
export const moneyShare = (p) => (p <= 10 ? MONEY[p - 1] : 2 * Math.exp(-(p - 10) / 16) + 0.15) / 100;
export const ptsShare = (p) => (p <= 10 ? PTS[p - 1] : 0.15 * Math.exp(-(p - 10) / 18));
