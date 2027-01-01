// The career's three circuits and a season of golf on each. None of them is a real one: nor are the tournaments, or the trophies.
export const TOURS = {
  am: { name: 'Amateur Circuit', short: 'Amateur', size: 72, rounds: 2, field: 60, rank: 5, mark: 'am', says: 'No prize money, just a name to make' },
  minor: { name: 'Foundry Tour', short: 'Foundry', size: 110, rounds: 3, field: 90, rank: 14, purse: 1.1e6, mark: 'foundry', says: 'Long drives, small crowds, 20 cards a year' },
  tour: { name: 'Meridian Tour', short: 'Meridian', size: 150, rounds: 4, field: 120, rank: 50, purse: 9e6, mark: 'meridian', says: '150 cards. The best there are' },
};
export const WEEKS = 30;
/**
 * What sort of a week it is. pay: the purse, next to an ordinary one. prs: what winning it does for your name, in prestige.
 * keep: who's let in (see waysIn in world.js). tone: how they carry on there, which the gallery goes by too (see moment.js).
 */
export const KINDS = {
  major: { name: 'Major', pay: 2.2, prs: 100, stars: 5, keep: 'major', tone: 'grand', says: 'One of the four that count' },
  final: { name: 'Season Final', pay: 2.8, prs: 70, stars: 5, keep: 'final', tone: 'grand', says: 'The top 30, and nobody else' },
  flagship: { name: 'Flagship', pay: 2.9, prs: 60, stars: 4, keep: 'best', tone: 'loud', says: 'The richest field of the year, round a stadium' },
  invite: { name: 'By Invitation', pay: 1.2, prs: 65, stars: 4, keep: 'invite', tone: 'hushed', says: 'You don’t enter. You’re asked' },
  payday: { name: 'Big Money', pay: 2.6, prs: 8, stars: 1, keep: '', tone: 'easy', says: 'Silly money, and nobody remembers who won' },
  party: { name: 'The Party', pay: 1.1, prs: 18, stars: 2, keep: '', tone: 'party', says: 'The loudest week in golf' },
  people: { name: 'The People’s', pay: 0.8, prs: 16, stars: 2, keep: '', tone: 'party', says: 'Cheap tickets, big crowds, no airs' },
  tour: { name: 'Tour Stop', pay: 1, prs: 20, stars: 2, keep: '', tone: 'grand', says: 'A good week’s work' },
  special: { name: 'Championship', pay: 1.4, prs: 8, stars: 2, keep: '', tone: 'grand', says: 'The one everybody down here wants' },
  minor: { name: 'Foundry Stop', pay: 1, prs: 4, stars: 1, keep: '', tone: 'easy', says: 'Small crowd, long drive home' },
  am: { name: 'Amateur', pay: 0, prs: 2, stars: 1, keep: '', tone: 'easy', says: 'For the title, and a name' },
};
// week, name, place, trophy, colour, { kind: one of those, temp: how hot it is 0–1, hard: strokes harder than usual, says }
const E = (w, name, place, cup, tint, more = {}) => ({ w, name, place, cup, tint, ...more });
// (an event's id is its place in the list, and careers already under way know them by it: new ones go at the end)
export const EVENTS = {
  tour: [
    E(1, 'Harbor Light Open', 'coast', 'lamp', '#e9b949'), E(2, 'Saguaro Classic', 'desert', 'cup', '#d98a4b', { temp: 0.5 }), E(3, 'Copper Canyon Invitational', 'alpine', 'bowl', '#c2703d'),
    E(5, 'Kestrel Bay Championship', 'tern', 'wing', '#9fb7c9', { temp: 0.5 }), E(6, 'Gullwing Open', 'sands', 'cup', '#c9ced3', { temp: 0.4 }),
    E(8, 'The Evergreen', 'ever', 'tree', '#3f9d63', { kind: 'major', hard: 1.2, says: 'Flowers, silence, and greens like a tilted window. No running. No phones. Everybody wants it.' }),
    E(9, 'Driftwood Classic', 'coast', 'plate', '#b79a74'), E(10, 'Red Mesa Open', 'desert', 'obelisk', '#c8553d', { temp: 0.7 }), E(12, 'Lantern Point Invitational', 'links', 'lamp', '#e2a93b'),
    E(13, 'The Sundial Championship', 'desert', 'sun', '#f0b32e', { kind: 'major', temp: 0.9, hard: 1, says: 'The hot one. Four days in the desert, and the last man standing gets the sun.' }), E(15, 'Tidewater Classic', 'moss', 'bowl', '#5f9ec4'), E(16, 'Marram Open', 'skellan', 'cup', '#a8b27a'),
    E(18, 'The Gannet Shield', 'links', 'shield', '#d7dce0', { kind: 'major', hard: 1.6, says: 'The oldest. Wind, rain, pot bunkers and a small dented shield that’s older than your grandfather.' }), E(19, 'The Ember Classic', 'cider', 'flame', '#e5632f'), E(20, 'Fogbank Invitational', 'loon', 'bell', '#aebdc6'),
    E(22, 'The Inlet Cup', 'coast', 'cup', '#e6c35c'), E(23, 'Nightjar Open', 'whistle', 'wing', '#8d7cc3', { temp: 0.6 }),
    E(25, 'The Northern Crown', 'wex', 'crown', '#f2cf5b', { kind: 'major', hard: 1.5, says: 'The cruel one. Narrow fairways, deep grass, and a committee that thinks par is generous.' }),
    E(26, 'Thornfield Classic', 'links', 'plate', '#a5636f'), E(28, 'The Meridian Championship', 'cormorant', 'globe', '#f4d77a', { kind: 'final', field: 30, hard: 0.5 }),
    E(4, 'The Thunder Flats Open', 'thunder', 'flame', '#f08a2c', { kind: 'party', temp: 0.6, says: 'A hundred thousand people, one par 3 inside a stadium, and nobody whispers.' }), E(7, 'The Conchlight Million', 'conch', 'bowl', '#39b6b0', { kind: 'payday', temp: 0.6, says: 'The richest ordinary week there is. The week before a major, so most of the big names are thinking about something else.' }),
    E(11, 'The Stadium Championship', 'heron', 'obelisk', '#4f86d8', { kind: 'flagship', temp: 0.4, hard: 0.6, says: 'Everybody who’s anybody, the biggest check in golf, and an island green with forty thousand people round it.' }), E(14, 'The Merlin Invitational', 'heath', 'bell', '#cfd3c4', { kind: 'invite', field: 72, hard: 0.5, says: 'Jackets for dinner. First names never. The Committee decides who is suitable.' }),
    E(17, 'Copa Olivar', 'olivar', 'cup', '#b9a14a', { temp: 0.7 }), E(21, 'The Long Grass Open', 'prairie', 'plate', '#d9b55c', { kind: 'people', says: 'Ten dollars to get in, bring your own chair. They’ll cheer a par if you wave back.' }),
    E(24, 'The Kitsune Cup', 'kitsune', 'lamp', '#e59ab2'), E(27, 'Toucan Gorge Open', 'gorge', 'wing', '#3aa668', { kind: 'people', temp: 0.9, says: 'Drums on the first tee. Parrots in your backswing. The best fun you’ll have all year.' }),
  ],
  minor: [
    E(1, 'Tin Roof Classic', 'thunder', 'plate', '#9aa3ab', { temp: 0.4 }), E(3, 'Millstone Open', 'cider', 'stone', '#8e9aa0'), E(5, 'Switchback Open', 'alpine', 'cup', '#b87b4b'), E(7, 'Riverbend Championship', 'gorge', 'bowl', '#6fa3b8', { temp: 0.5 }),
    E(9, 'Boxcar Classic', 'whistle', 'bell', '#b4593f'), E(11, 'Prairie Fire Open', 'prairie', 'flame', '#d3713a'), E(13, 'Lumberyard Invitational', 'loon', 'tree', '#a07a4c'), E(15, 'Blacksmith Classic', 'heath', 'anvil', '#7d868d'),
    E(17, 'Copperhead Open', 'desert', 'cup', '#bf6b35', { temp: 0.8 }), E(19, 'Saltworks Open', 'skellan', 'obelisk', '#d9dde0'), E(21, 'Night Shift Classic', 'coast', 'lamp', '#e0b04a'), E(23, 'Quarry Championship', 'olivar', 'stone', '#a89f92', { temp: 0.5 }),
    E(25, 'Ferryman Open', 'moss', 'plate', '#6d93a6'), E(27, 'The Anvil Championship', 'sands', 'anvil', '#c6ccd1', { kind: 'special', hard: 0.7, says: 'Win this and the Gannet Shield has to let you in next year.' }),
  ],
  am: [
    E(2, 'Coastal Amateur', 'coast', 'plate', '#7fb2c9'), E(5, 'Sagebrush Amateur', 'desert', 'plate', '#a9b38b', { temp: 0.4 }), E(8, 'Lighthouse Amateur', 'skellan', 'lamp', '#e5c063'), E(11, 'Four Winds Amateur', 'prairie', 'wing', '#b9c6cf'),
    E(14, 'Canyon Amateur', 'alpine', 'bowl', '#c77f4c'), E(17, 'Pacific Amateur', 'cormorant', 'cup', '#77b08a'), E(20, 'The National Amateur', 'wex', 'shield', '#e7c75a', { kind: 'special', hard: 0.8, prs: 12, stars: 3, says: 'Win this and the majors write to you. This year’s and next year’s.' }), E(23, 'Dunes Amateur', 'links', 'plate', '#c8b98c'), E(26, 'Warden’s Gate Invitational', 'heath', 'bell', '#b59b6b'),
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
