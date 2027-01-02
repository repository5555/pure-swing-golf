// What earns you skill points. Little of it is small: a good round, a good week, and the things you'd tell people about.
const under = (c) => c.card.map((s, i) => s - c.pars[i]);
const run = (a, ok) => a.reduce((m, v) => ((m.n = ok(v) ? m.n + 1 : 0), (m.best = Math.max(m.best, m.n)), m), { n: 0, best: 0 }).best;

/** { id, name, ap: points, round(c): in a round, c = { card, pars, d: to par, prev: the round before, nine, low } } */
export const FEATS = [
  { id: 'red', name: 'A Round Under Par', ap: 1, round: (c) => c.d < 0 },
  { id: 'deep', name: 'Five Under (Three for Nine Holes)', ap: 2, round: (c) => c.d <= (c.nine ? -3 : -5) },
  { id: 'two', name: 'Two Birdies in a Row', ap: 1, week: 1, round: (c) => run(under(c), (v) => v < 0) === 2 },
  { id: 'three', name: 'Three Birdies in a Row', ap: 2, week: 1, round: (c) => run(under(c), (v) => v < 0) === 3 },
  { id: 'four', name: 'Four or More in a Row', ap: 5, round: (c) => run(under(c), (v) => v < 0) >= 4 },
  { id: 'clean', name: 'A Round With No Bogeys', ap: 2, week: 1, round: (c) => under(c).every((v) => v <= 0) },
  { id: 'eagle', name: 'An Eagle', ap: 2, round: (c) => under(c).some((v, i) => v <= -2 && c.card[i] > 1) },
  { id: 'ace', name: 'A Hole in One', ap: 6, round: (c) => c.card.includes(1) },
  { id: 'last', name: 'Birdie the Last', ap: 1, week: 1, round: (c) => under(c).at(-1) < 0 },
  { id: 'better', name: 'Five Better Than the Day Before', ap: 1, week: 1, round: (c) => c.prev != null && c.d <= c.prev - 5 },
  { id: 'pb', name: 'Your Best Round Yet', ap: 3 },
  { id: 'low', name: 'Low Round of the Day', ap: 3, round: (c) => c.low },
  { id: 'cut', name: 'Make the Cut', ap: 1 },
  { id: 'half', name: 'Finish in the Top Half', ap: 1 },
  { id: 'finish', name: 'Your Best Finish Yet', ap: 2 },
  { id: 'top25', name: 'Top 25', ap: 1 },
  { id: 'top10', name: 'Top 10', ap: 2 },
  { id: 'top5', name: 'Top 5', ap: 3 },
  { id: 'second', name: 'Runner-Up', ap: 4 },
  { id: 'winam', name: 'Win an Amateur Event', ap: 5 },
  { id: 'winminor', name: 'Win on the Foundry Tour', ap: 7 },
  { id: 'wintour', name: 'Win on the Meridian Tour', ap: 11 },
  { id: 'winfin', name: 'Win the Meridian Championship', ap: 16 },
  { id: 'winmj', name: 'Win a Major', ap: 20 },
  { id: 'allred', name: 'Every Round Under Par', ap: 2 },
  { id: 'wire', name: 'Lead From Start to Finish', ap: 3 },
  { id: 'charge', name: 'Win From Four or More Back', ap: 4 },
  { id: 'playoff', name: 'Win a Playoff', ap: 2 },
  { id: 'rival', name: 'Top 25, and Ahead of Your Main Rival', ap: 1 },
  { id: 'keep', name: 'Keep Your Card', ap: 3 },
  { id: 'nomiss', name: 'A Season Without a Missed Cut', ap: 4 },
  { id: 'avg', name: 'Average Under Par for a Season', ap: 4 },
  { id: 'poy', name: 'Player of the Year', ap: 12 },
  { id: 'roy', name: 'Rookie of the Year', ap: 6 },
  { id: 'mip', name: 'Most Improved Player', ap: 6 },
];
/** Once only. when({ C, me, e, place, won, missed }) after a tournament. */
const slam = (C) => new Set(C.cups.filter((c) => c.t === 'tour').map((c) => c.ev));
export const MILES = [
  { id: 'start', name: 'Your First Tournament', ap: 1, when: () => true },
  { id: 'first10', name: 'Your First Top 10', ap: 2, when: (q) => !q.missed && q.place <= 10 },
  { id: 'firstwin', name: 'Your First Win', ap: 5, when: (q) => q.won },
  { id: 'national', name: 'The National Amateur', ap: 6, when: (q) => q.won && q.e.t === 'am' && q.e.big },
  { id: 'pro', name: 'Turn Professional', ap: 4 },
  { id: 'guest', name: 'Make a Cut as an Invited Guest', ap: 4, when: (q) => !q.missed && q.e.t === 'tour' && q.me.t !== 'tour' },
  { id: 'card', name: 'Earn a Meridian Tour Card', ap: 8, when: (q) => q.me.t === 'tour' },
  { id: 'tourwin', name: 'Your First Meridian Win', ap: 8, when: (q) => q.won && q.e.t === 'tour' },
  { id: 'major', name: 'Your First Major', ap: 10, when: (q) => q.won && q.e.big === 'major' },
  { id: 'w100', name: 'Into the World’s Top 100', ap: 3, when: (q) => q.me.w <= 100 },
  { id: 'w50', name: 'Into the World’s Top 50', ap: 4, when: (q) => q.me.w <= 50 },
  { id: 'w10', name: 'Into the World’s Top 10', ap: 6, when: (q) => q.me.w <= 10 },
  { id: 'w1', name: 'Number One in the World', ap: 12, when: (q) => q.me.w === 1 },
  { id: 'mil', name: 'A Million in Prize Money', ap: 3, when: (q) => q.me.K.money >= 1e6 },
  { id: 'mil25', name: 'Twenty-Five Million', ap: 5, when: (q) => q.me.K.money >= 25e6 },
  { id: 'five', name: 'Five Meridian Wins', ap: 6, when: (q) => q.me.K.w >= 5 },
  { id: 'twenty', name: 'Twenty Meridian Wins', ap: 10, when: (q) => q.me.K.w >= 20 },
  { id: 'slam', name: 'All Four Majors', ap: 20, when: (q) => ['tour5', 'tour9', 'tour12', 'tour17'].every((id) => slam(q.C).has(id)) },
  { id: 'cuts', name: 'A Hundred Cuts Made', ap: 6, when: (q) => q.me.K.cut >= 100 },
].map((m) => ({ ...m, once: true }));
const all = new Map([...FEATS, ...MILES].map((f) => [f.id, f]));
export const feat = (id) => all.get(id);
