// The caddies: who they are, what they're good at, and what they'd do if it was their shot. (His body, bib and bag are in caddie.js.)
// All made up. Each is one to five at: yards (clubs, wind, where to put it), read (greens), calm (your nerves), lift (your confidence).
import { clamp, headingTo, mulberry32 } from './util.js';
import { expectedCarry, elevationLoss, createShot, shotLanding, bestPutt, GOLFER } from './shot.js';
import { surfaceAt, lieAt } from './course.js';

const wear = (skin, hair, hairColor, beard, more, face, nose) => ({ face, nose, skin, hair, hairColor, beard, hat: 'Fitted', cap: '', shirt: '#ececec', eyes: 'Brown', ...more });
/** What sort they are, and what it takes to have one: a good one from the club, a tour regular, one of the senior men, one of the best there are. */
export const RANKS = ['', 'Club Caddie', 'Tour Caddie', 'Senior Tour Caddie', 'World Class'];
export const CADDIES = [
  {
    id: 'kit', name: 'Kit Dunwell', rank: 1, kind: 'Home Club', says: 'Carried at your club from the age of twelve. Hardworking, always early, and learning the job alongside you.', yards: 2, read: 1, calm: 2, lift: 3, fee: 0, cut: 3, stand: 1,
    look: { build: 'Slim', wear: wear('Light', 'Medium', 'Blond', 'None', { eyes: 'Blue', shirt: '#ececec' }, 'Boyish', 'Small') },
    hi: ['Okay, here’s what I’ve got.', 'I walked this one early.', 'I like this shot for you.'], bye: ['You’ve got this.', 'Trust it.', 'Good swing now.'], putt: ['I had a good look at it.', 'That’s what I see.'], bad: ['Let’s get it back.', 'Next one.'], good: ['Great swing!', 'That’s the one!'], big: ['Same swing as at home.'],
  },
  {
    id: 'ossie', name: 'Ossie Tarrabee', rank: 2, kind: 'The Motivator', says: 'Fifteen seasons on tour. Keeps a player upbeat through a long week, and nobody reads a mood better.', yards: 2, read: 3, calm: 3, lift: 5, fee: 900, cut: 5, stand: 0,
    look: { build: 'Heavier', wear: wear('Fair', 'Short', 'Red', 'Full', { eyes: 'Green' }, 'Round', 'Button') },
    hi: ['This one suits you.', 'You’re swinging it well.', 'Good spot, this.'], bye: ['Enjoy it.', 'Free swing.', 'Go and hit a good one.'], putt: ['You’ve been rolling it great.', 'This is a good putt for you.'], bad: ['Shake it off. Plenty left.', 'One shot. That’s all it was.'], good: ['That’s what I’m talking about!', 'What a swing.'], big: ['You’ve earned this one. Enjoy it.'],
  },
  {
    id: 'callum', name: 'Callum Wraithby', rank: 2, kind: 'Links and Wind', says: 'Grew up by the sea and learned the game in a gale. Gets the ball to the right place when it’s blowing.', yards: 4, read: 3, calm: 2, lift: 3, fee: 1200, cut: 5, stand: 2,
    look: { build: 'Athletic', wear: wear('Fair', 'Medium', 'Brown', 'Stubble', { eyes: 'Grey' }, 'Long', 'Straight') },
    hi: ['Feel that wind.', 'Keep it under the breeze.', 'Here’s the shape of it.'], bye: ['Let the wind do the work.', 'Solid contact, that’s all.', 'Nice and balanced.'], putt: ['Wind’s in this one a touch.', 'Hold your line.'], bad: ['It’ll do that out here.', 'We’ll take our medicine.'], good: ['Beautifully flighted.', 'Lovely strike.'], big: ['Slow everything down. Then go.'],
  },
  {
    id: 'felix', name: 'Felix Arkwold', rank: 2, kind: 'Yardage Specialist', says: 'An engineer before he was a caddie. Every number is checked twice, and it’s always right.', yards: 5, read: 3, calm: 2, lift: 1, fee: 1600, cut: 6, stand: 3,
    look: { build: 'Slim', wear: wear('Natural', 'Short', 'Brown', 'None', { eyes: 'Hazel', hat: 'Visor' }, 'Long', 'Thin') },
    hi: ['Here are the numbers.', 'I checked it twice.', 'The number’s good.'], bye: ['Trust the number.', 'It’s the right club.', 'Commit to it.'], putt: ['I walked it from both sides.', 'That’s the read.'], bad: ['The number was right. Next one.', 'Noted. We adjust.'], good: ['Exactly on the number.', 'Perfect distance.'], big: ['Nothing changes. Same number, same swing.'],
  },
  {
    id: 'dutch', name: 'Dutch Hollowbeck', rank: 2, kind: 'The Competitor', says: 'Played college golf and still hates to lose. Direct, demanding, and always sure of the shot.', yards: 4, read: 2, calm: 2, lift: 4, fee: 2400, cut: 6, stand: 1,
    look: { build: 'Muscular', wear: wear('Tan', 'Buzz', 'Grey', 'None', { eyes: 'Grey' }, 'Square', 'Straight') },
    hi: ['One target. One swing.', 'Here’s the play.', 'Let’s be aggressive to a smart target.'], bye: ['Commit.', 'Full commitment.', 'Pick it and hit it.'], putt: ['Pick the line and own it.', 'Firm and confident.'], bad: ['It’s gone. Eyes up.', 'We get that one back.'], good: ['That’s the standard.', 'Again. Just like that.'], big: ['This is why we practice.'],
  },
  {
    id: 'nils', name: 'Nils Overgaarden', rank: 3, kind: 'The Calm Hand', says: 'Six wins with four different players. Never rushes, never raises his voice, and it rubs off.', yards: 4, read: 3, calm: 5, lift: 3, fee: 3400, cut: 7, stand: 3, needs: { rep: 25 },
    look: { build: 'Slim', wear: wear('Light', 'Short', 'Blond', 'Short', { eyes: 'Blue' }, 'Chiseled', 'Straight') },
    hi: ['Take your time.', 'One breath. Then we look.', 'Nothing’s changed.'], bye: ['Nice tempo.', 'Smooth.', 'Whenever you’re ready.'], putt: ['Quiet hands.', 'See it, then roll it.'], bad: ['That’s golf. On we go.', 'Breathe. Plenty of holes.'], good: ['Very good.', 'That was well played.'], big: ['It’s the same shot as Thursday.'],
  },
  {
    id: 'wally', name: 'Wally Pennacott', rank: 3, kind: 'The Veteran', says: 'Forty years on the bag. He has seen every pin on every green, and very little surprises him.', yards: 4, read: 4, calm: 5, lift: 3, fee: 4200, cut: 7, stand: 0, needs: { rep: 40 },
    look: { build: 'Heavier', wear: wear('Fair', 'Short', 'Grey', 'Short', { eyes: 'Blue' }, 'Broad', 'Strong') },
    hi: ['I’ve seen this one before.', 'Take a breath.', 'This is a good angle.'], bye: ['That’s all it is.', 'Nice and easy.', 'Just like the range.'], putt: ['They break a little less than they look.', 'I’ve seen this putt many times.'], bad: ['Plenty of golf left.', 'I’ve watched champions do that.'], good: ['Now that’s a golf shot.', 'Beautiful.'], big: ['Walk slowly. Breathe. Same routine.'],
  },
  {
    id: 'rafe', name: 'Rafe Solvano', rank: 3, kind: 'Green Reader', says: 'The best eye for a putt on tour. Players who hire him gain a stroke a round on the greens.', yards: 3, read: 5, calm: 4, lift: 2, fee: 5200, cut: 7, stand: 2, needs: { rep: 100 },
    look: { build: 'Athletic', wear: wear('Olive', 'Long', 'Black', 'Stubble', { eyes: 'Dark Brown', hat: 'None' }, 'Hawk', 'Hooked') },
    hi: ['Look at it with me.', 'I see it clearly.', 'Leave it below the hole.'], bye: ['Soft hands.', 'Let it go.', 'Good rhythm.'], putt: ['The whole green leans that way.', 'See where the water would run.'], bad: ['It didn’t take the slope. Good stroke.', 'Let that one go.'], good: ['You saw it too.', 'Beautiful.'], big: ['Just you, the line, and the pace.'],
  },
  {
    id: 'teo', name: 'Teo Marchetal', rank: 3, kind: 'Short Game Coach', says: 'Taught the short game before he carried a bag. Turns bogeys into pars and lifts a player who’s struggling.', yards: 4, read: 5, calm: 3, lift: 4, fee: 6400, cut: 8, stand: 1, needs: { rep: 150 },
    look: { build: 'Athletic', wear: wear('Olive', 'Short', 'Brown', 'None', { eyes: 'Brown' }, 'Square', 'Strong') },
    hi: ['Picture where it lands.', 'We can get this close.', 'Think about the leave.'], bye: ['Commit to the landing spot.', 'Soft and sure.', 'Good hands.'], putt: ['It falls more at the end.', 'Pace first, then line.'], bad: ['We’ll get up and down.', 'That’s fine. I like our chances.'], good: ['That’s tour quality.', 'Superb.'], big: ['You’ve made a thousand of these.'],
  },
  {
    id: 'moses', name: 'Moses Achterlane', rank: 4, kind: 'The Strategist', says: 'Plans every hole backward from the flag. Three majors, and hardly a wasted shot in any of them.', yards: 5, read: 4, calm: 4, lift: 3, fee: 8500, cut: 8, stand: 3, needs: { rep: 220 },
    look: { build: 'Athletic', wear: wear('Deep Brown', 'Buzz', 'Black', 'Goatee', { eyes: 'Dark Brown' }, 'Chiseled', 'Wide') },
    hi: ['Think one shot ahead.', 'Here’s the smart play.', 'Start from the flag.'], bye: ['Leave yourself the easy one.', 'Patience wins this.', 'Miss it on the right side.'], putt: ['Two putts is never a bad score.', 'Below the hole is the good side.'], bad: ['We planned for that.', 'Still on the right side of it.'], good: ['Exactly where we wanted it.', 'That sets up everything.'], big: ['They have to catch us. We just play the hole.'],
  },
  {
    id: 'desmond', name: 'Desmond Okparaji', rank: 4, kind: 'The Closer', says: 'Has walked up the last with the lead more than anyone working today. At his best when it matters most.', yards: 4, read: 5, calm: 5, lift: 4, fee: 11000, cut: 9, stand: 2, needs: { wins: 2 },
    look: { build: 'Muscular', wear: wear('Brown', 'Short', 'Black', 'Short', { eyes: 'Brown' }, 'Square', 'Wide') },
    hi: ['We’ve been here before.', 'Clear picture?', 'This is the one we want.'], bye: ['Finish it.', 'See it. Hit it.', 'All yours.'], putt: ['This is your line.', 'Roll it with conviction.'], bad: ['Doesn’t change a thing.', 'We answer that right here.'], good: ['That’s a winner’s shot.', 'Right on time.'], big: ['This is what we came for.'],
  },
  {
    id: 'august', name: 'August Bellweir', rank: 4, kind: 'Hall of Fame', says: 'Eleven majors with five players. He chooses who he works for, and he only works for champions.', yards: 5, read: 5, calm: 5, lift: 5, fee: 15000, cut: 10, stand: 0, needs: { wins: 3 },
    look: { build: 'Slim', wear: wear('Brown', 'Short', 'Grey', 'Full', { eyes: 'Brown' }, 'Long', 'Wide') },
    hi: ['Here’s how it’s won.', 'You already know this shot.', 'This is the play.'], bye: ['You were made for this.', 'Go and take it.', 'Full trust.'], putt: ['It’s a good line. Roll it.', 'I love this read.'], bad: ['The great ones all did that once.', 'Good. Now we focus.'], good: ['Very few people can hit that shot.', 'Yes. That.'], big: ['Look around. Remember this.'],
  },
];
export const caddieOf = (id) => CADDIES.find((c) => c.id === id) || CADDIES[0];

/** The longer he's with you the better he knows your game: [weeks together, what that's called]. Each lifts what he's weakest at by one. */
export const TOGETHER = [[0, 'New Partnership'], [6, 'Settled In'], [18, 'In Step'], [40, 'One Team']];
const known = new Map();
/** Him, as he is after that many weeks on your bag. */
export function seasoned(c, weeks = 0) {
  const n = TOGETHER.filter(([w]) => weeks >= w).length - 1;
  if (n <= 0) return c;
  const key = c.id + n;
  if (!known.has(key)) {
    const o = { ...c, more: {} };
    for (let i = 0; i < n; i++) {
      const id = ['read', 'yards', 'calm', 'lift'].sort((a, b) => o[a] - o[b])[0];
      if (o[id] < 5) o[id]++, (o.more[id] = (o.more[id] || 0) + 1);
    }
    known.set(key, o);
  }
  return known.get(key);
}

/** What having him there does: nerves come down by this much, and confidence falls less when it goes wrong. */
export const calmOf = (c) => (c ? 1 - c.calm * 0.07 : 1);
export const cushion = (c) => (c ? 1 - c.lift * 0.08 : 1);

const from = (r, a) => a[Math.floor(r() * a.length)];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const PERFECT = { putter: false, contact: 1, contactMult: 1, paceMult: 1, strikeMult: 1, startDeg: 0, curveDeg: 0, path: 0, face: 0, strikeOff: 0, contactLabel: 'Pure' };

/** About how many more it takes from here. */
const toCome = (d, on) => (on === 'green' ? 1.4 + Math.min(1, d / 22) : d < 1 ? 1 : 2.25 + d / 165) + ({ rough: 0.18, deep: 0.45, bunker: 0.5, firstcut: 0.05, fringe: -0.15 }[on] || 0);

/**
 * What he'd do. s: { G, clubs: [{ c, i }] that can be played from here, T: the ground, wind }.
 * Gives { text, aim, yards, club, putt } : aim and yards are what "Take It" sets.
 */
export function advise(who, { G, clubs, T }) {
  const { hole, ball } = G;
  const r = mulberry32(hole.number * 977 + G.strokes * 131 + who.id.length * 17 + Math.round(ball.x));
  r();
  const pin = hole.pin;
  const d = Math.hypot(pin.x - ball.x, pin.y - ball.y);
  const to = headingTo(ball.x, ball.y, pin.x, pin.y);
  const hi = from(r, who.hi);
  const bye = from(r, G.more > 0.15 || G.moment?.heat > 0.62 ? who.big : who.bye);
  if (G.club?.putter) return { ...readPutt(who, G, r, to, d), bye: from(r, G.more > 0.15 ? who.big : who.putt) };
  return { hi, bye, ...playIt(who, G, clubs, T, r, to, d) };
}

function readPutt(who, G, r, to, d) {
  const best = bestPutt(G.hole, { ...G.ball });
  const off = (5 - who.read) * 0.085;
  const k = 1 + (r() * 2 - 1) * off; // (how well he's read it)
  const side = (best?.side || 0) * k + (r() * 2 - 1) * (5 - who.read) * 0.012 * Math.min(1, d / 8);
  const inches = Math.abs(side) * 36;
  const ft = d * 3;
  const plays = (best ? Math.max(1, best.d - 0.4) : d) * (1 + (r() * 2 - 1) * off * 0.5) * 3;
  const way = side < 0 ? 'left' : 'right';
  const cups = inches / 4.25;
  const where = inches < 1 ? 'Dead straight.' : cups < 0.55 ? `Inside the ${way} edge.` : cups < 1.1 ? `Just outside the ${way} edge.` : cups < 5.5 ? `${['', 'One cup', 'Two cups', 'Three cups', 'Four cups', 'Five cups', 'Six cups'][Math.round(cups)]} outside the ${way}.` : `${Math.round(inches / 12)} feet out to the ${way}.`;
  const up = plays / ft;
  const pace = up > 1.12 ? `Uphill: hit it like ${Math.round(plays)} feet, not ${Math.round(ft)}.` : up < 0.88 ? `Downhill: hit it like ${Math.round(plays)} feet, not ${Math.round(ft)}.` : `Plays its ${Math.round(ft)} feet.`;
  return { putt: true, text: `${where} ${pace}`, aim: to + Math.atan2(side, d), side };
}

/** Why it plays longer or shorter than it measures: whichever of the wind and the hill does that, the bigger of them first. */
function whyPlays(more, wind, rise) {
  const w = Math.abs(wind) > 2 && Math.sign(wind) === Math.sign(more) ? Math.abs(wind) : 0;
  const h = Math.abs(rise) > 1 && Math.sign(rise) === Math.sign(more) ? Math.abs(rise) : 0;
  const [a, b] = [more > 0 ? 'into the wind' : 'with the wind', more > 0 ? 'uphill' : 'downhill'];
  return !w && !h ? '' : w > 3 && h > 3 ? ` ${b} and ${a}` : w > h ? ` ${a}` : ` ${b}`;
}

function playIt(who, G, clubs, T, r, to, d) {
  const { hole, ball } = G;
  const { pin } = hole;
  if (GOLFER.splash) {
    // in the sand by the green
    const o = clubs.find((q) => q.c === G.club);
    const most = expectedCarry(G.club, G.lie);
    return { aim: to, yards: Math.min(most, d), club: o.i, text: `${Math.round(d)} to the flag. Open it up, and go in two inches behind the ball. ${d / most > 0.8 ? 'Give it a full one: the sand soaks it up.' : 'Swing harder than you think, and keep it moving.'}` };
  }
  const err = (5 - who.yards) * 0.012;
  const see = 0.45 + who.yards * 0.11; // (how much of the trouble he sees)
  const H = (x, y) => T.heightAt(x, y);
  const here = H(ball.x, ball.y);
  // where the wind would take one of these: one look at a full one
  const far = clubs.map((o) => {
    const most = expectedCarry(o.c, G.lie);
    return { ...o, most, all: most + o.c.roll * 0.5 };
  }).sort((a, b) => a.most - b.most);
  const line = hole.centerline;
  const mid = (dist) => {
    // (where the middle of the hole is, that far off)
    let best = null;
    for (let i = 1; i < line.length; i++)
      for (let k = 0; k <= 1; k += 0.05) {
        const p = [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * k, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * k];
        if (Math.hypot(p[0] - pin.x, p[1] - pin.y) > d) continue;
        const o = Math.abs(Math.hypot(p[0] - ball.x, p[1] - ball.y) - dist);
        if (!best || o < best.o) best = { o, p };
      }
    return best?.p || [pin.x, pin.y];
  };
  const what = (x, y) => {
    const on = surfaceAt(hole, x, y);
    return on === 'rough' ? lieAt(hole, x, y) : on;
  };
  const worth = (aim, yd, spread) => {
    const [fx, fy] = [Math.sin(aim), -Math.cos(aim)];
    let sum = 0;
    let all = 0;
    for (const [a, wa] of [[-0.05, 0.6], [0, 1], [0.035, 0.6]])
      for (const [b, wb] of [[-1.7, 0.25], [-0.9, 0.7], [0, 1], [0.9, 0.7], [1.7, 0.25]]) {
        const [x, y] = [ball.x + fx * yd * (1 + a) - fy * spread * b, ball.y + fy * yd * (1 + a) + fx * spread * b];
        const on = what(x, y);
        const left = Math.hypot(pin.x - x, pin.y - y);
        sum += wa * wb * (on === 'water' ? toCome(d, 'rough') * 0.5 + toCome(left, 'rough') * 0.5 + 1.15 * see : toCome(left, on));
        all += wa * wb;
      }
    return sum / all;
  };
  const longest = far[far.length - 1];
  const reach = longest.all + 4 >= d;
  const picks = [];
  const tries = reach ? [[pin.x, pin.y, 'flag']] : [];
  if (reach && d > 45) for (const a of [-9, 9]) for (const b of [0, -7]) tries.push([pin.x + Math.cos(to) * a + Math.sin(to) * b, pin.y + Math.sin(to) * a - Math.cos(to) * b, 'safe']);
  for (const [x, y, kind] of tries) {
    const yd = Math.hypot(x - ball.x, y - ball.y);
    const aim = headingTo(ball.x, ball.y, x, y);
    picks.push({ kind, aim, yd, v: worth(aim, yd, Math.max(2.5, yd * 0.055)) - (kind === 'flag' ? 0.03 : 0) });
  }
  if (!reach || d > 190)
    for (const o of far.slice(-7)) {
      const yd = o.all;
      const m = mid(yd);
      const line0 = headingTo(ball.x, ball.y, m[0], m[1]);
      for (let a = -7; a <= 7; a += 1.75) {
        const aim = line0 + (a * Math.PI) / 180;
        picks.push({ kind: 'up', aim, yd, club: o, a, v: worth(aim, yd, yd * (o.c.wood ? 0.062 : 0.05)) });
      }
    }
  picks.sort((a, b) => a.v - b.v);
  const P = picks[0];
  const [fx, fy] = [Math.sin(P.aim), -Math.cos(P.aim)];
  const at = [ball.x + fx * P.yd, ball.y + fy * P.yd];
  const near = (side, ok) => {
    // (what's waiting if it goes that way)
    for (let b = 6; b <= 30; b += 4) for (const a of [-16, 0, 16]) if (ok(surfaceAt(hole, at[0] - fy * b * side + fx * a, at[1] + fx * b * side + fy * a))) return b;
    return 0;
  };
  const wet = [near(-1, (s) => s === 'water'), near(1, (s) => s === 'water')];
  const sand = [near(-1, (s) => s === 'bunker'), near(1, (s) => s === 'bunker')];
  const out = { aim: P.aim };
  const rise = H(at[0], at[1]) - here;
  if (P.kind === 'up') {
    const o = P.club;
    const bigger = far[far.indexOf(o) + 1];
    const why = [];
    if (bigger) {
      const b = picks.filter((p) => p.club === bigger).sort((x, y) => x.v - y.v)[0];
      if (b) {
        const bx = ball.x + Math.sin(P.aim) * b.yd;
        const by = ball.y - Math.cos(P.aim) * b.yd;
        const on = [0, -10, 10].map((q) => surfaceAt(hole, bx + Math.cos(P.aim) * q, by + Math.sin(P.aim) * q));
        if (on.includes('water')) why.push(`${bigger.c.name} brings the water in.`);
        else if (on.includes('bunker')) why.push(`${bigger.c.name} reaches the sand.`);
      }
    }
    if (wet[0] && !wet[1]) why.push(P.a >= 1.8 ? 'Water left, so stay away from it.' : 'Water’s on the left.');
    else if (wet[1] && !wet[0]) why.push(P.a <= -1.8 ? 'Water right, so stay away from it.' : 'Water’s on the right.');
    else if (sand[0] && !sand[1]) why.push('Sand’s on the left.');
    else if (sand[1] && !sand[0]) why.push('Sand’s on the right.');
    const left = Math.round(Math.hypot(pin.x - at[0], pin.y - at[1]));
    Object.assign(out, { club: o.i, yards: o.most, text: `${o.c.name}, ${Math.abs(P.a) < 1.8 ? 'down the middle' : P.a < 0 ? 'left side' : 'right side'}. ${why.slice(0, 1).join(' ')}${why.length ? ' ' : ''}Leaves ${left}.` });
    return out;
  }
  // at the green: how far it really plays, with the hill and the wind in it
  let plays = P.yd + elevationLoss(G.club, rise) * Math.min(1, P.yd / 90);
  const fit = (yd) => far.find((o) => o.most + o.c.roll * 0.35 >= yd - 1) || longest;
  let o = fit(plays);
  const power = clamp((P.yd / (o.most + o.c.roll * 0.35)) ** (1 / 1.08), 0.05, 1);
  const end = shotLanding(createShot({ ball, aim: P.aim, club: o.c, lie: G.lie, spin: 0, wind: G.wind, swing: { ...PERFECT, power, rawPower: power }, hole, loft: 0, slope: null }));
  const calm = shotLanding(createShot({ ball, aim: P.aim, club: o.c, lie: G.lie, spin: 0, wind: { vx: 0, vy: 0, speed: 0 }, swing: { ...PERFECT, power, rawPower: power }, hole, loft: 0, slope: null }));
  const along = (e) => (e.x - ball.x) * fx + (e.y - ball.y) * fy;
  const over = (e) => -(e.x - ball.x) * fy + (e.y - ball.y) * fx;
  const windLen = clamp(along(calm) - along(end), -40, 40);
  const drift = over(end) - over(calm);
  plays = (plays + windLen) * (1 + (r() * 2 - 1) * err);
  o = fit(plays);
  const aim = P.aim - Math.atan2(drift * (1 - (5 - who.yards) * 0.08), P.yd);
  const bits = [];
  const n = Math.round(d);
  const p = Math.round(plays);
  bits.push(Math.abs(p - Math.round(P.yd)) >= 3 ? `${n} to the flag, plays ${p}${whyPlays(p - Math.round(P.yd), windLen, rise)}.` : `${n} to the flag.`);
  const sandy = G.lie === 'bunker';
  bits.push(sandy && d < 45 ? `${o.c.name}, face open. Hit the sand, not the ball.` : d < 45 ? `${o.c.name}, let it run to the hole.` : `${plays > o.most * 0.97 ? 'Full' : plays > o.most * 0.9 ? 'Smooth' : 'Easy'} ${o.c.name}.`);
  if (P.kind === 'safe') {
    const s = wrap(P.aim - to);
    bits.push(`${Math.abs(s) < 0.012 ? 'Middle of the green' : s < 0 ? 'Favor the left half' : 'Favor the right half'}: ${wet[0] || wet[1] ? 'there’s water by that flag' : 'that flag’s tucked behind sand'}.`);
  } else if (Math.abs(drift) > 3) bits.push(`Start it ${Math.round(Math.abs(drift))} yards ${drift > 0 ? 'left' : 'right'} and let the wind bring it.`);
  return Object.assign(out, { aim, club: o.i, yards: Math.min(o.most, Math.max(2, plays - elevationLoss(o.c, rise) * Math.min(1, P.yd / Math.max(30, o.most)))), text: bits.join(' ') });
}
