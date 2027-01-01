// Where you are in the story: the chapter you're in and what it'd take to get to the next, what this week's like to walk into,
// what your rival has to say about it, and the letters that come. (The long stories about everybody else are in stories.js.)
import { you, rivals, barred, thisWeek, tableOf, ageOf, legacy, greatest, ord, prestige, waysIn } from './world.js';
import { MAJORS, WEEKS, eventAt, moneyShare, purseOf } from './calendar.js';
import { PLACES } from '../course.js';
import { mulberry32 } from '../util.js';

const last = (p) => p.n.split(' ').pop();
const first = (p) => p.n.split(' ')[0];
const the = (n) => (/^(The|Copa) /.test(n) ? n : `the ${n}`);
const Cap = (s) => s[0].toUpperCase() + s.slice(1);
const pick = (C, list, salt = 0) => {
  const r = mulberry32((C.seed ^ ((C.year * WEEKS + C.week) * 2654435761)) + salt * 7919);
  r();
  return list[Math.floor(r() * list.length)];
};

// ── Chapters ──
// Each: its name, what it's like, how you get there, and the one after's way in.
export const CHAPTERS = [
  { id: 'nobody', name: 'Nobody Knows Your Name', line: 'A borrowed bag, a bus ticket, and a swing your uncle says is “different.”', to: 'Finish in the top ten of something' },
  { id: 'kid', name: 'The Kid Can Play', line: 'People have started asking who taught you. You haven’t worked out what to tell them.', to: 'Win an amateur title, or finish the season in the top ten' },
  { id: 'road', name: 'Life on the Road', line: 'Two shirts, one good putter, and a car that only starts downhill.', to: 'Earn a Meridian Tour card' },
  { id: 'card', name: 'The Big Time', line: 'Your name’s on a parking space. It’s spelled wrong, but it’s there.', to: 'Win on the Meridian Tour' },
  { id: 'winner', name: 'A Winner', line: 'You’ve stood on the last green with a trophy. Now they want to know if you’ve got a big one in you.', to: 'Win a major' },
  { id: 'major', name: 'Your Name on the Wall', line: 'They carve it in stone. Nobody can take it down.', to: 'Get to number one in the world' },
  { id: 'one', name: 'The Best There Is', line: 'Everybody in the locker room is being very polite. They all want what you’ve got.', to: 'Break into the ten greatest of all time' },
  { id: 'ghosts', name: 'Chasing Ghosts', line: 'You’re not playing these men any more. You’re playing the ones in the photographs.', to: 'Be the greatest who ever lived' },
];
/** { n: which (from 0), name, line, to, side: one that isn't part of the climb (a card lost, the last years), of: how many } */
export function chapter(C) {
  const me = you(C);
  const K = me.K;
  const at = greatest(C).indexOf(me);
  let n = 0;
  if (K.t10 || K.aw || K.mw || K.w) n = 1;
  if (me.t !== 'am') n = 2;
  if (me.t === 'tour' || C.hist.some((h) => h.t === 'tour')) n = 3;
  if (K.w) n = 4;
  if (K.mj) n = 5;
  if (K.mj && K.no1) n = 6;
  if (K.mj && at >= 0 && at < 10) n = 7;
  const c = { ...CHAPTERS[n], n, of: CHAPTERS.length };
  if (n === 7 && at === 0) Object.assign(c, { name: 'The Greatest', line: 'There’s nobody left to catch. Every shot from here is for the fun of it.', to: 'Stay there' });
  // (and the ones nobody plans)
  if (me.t === 'minor' && n >= 3) Object.assign(c, { side: 'back', name: 'The Long Way Back', line: 'You lost the card. The parking space has somebody else’s name on it, and they spelled his right.', to: 'Win your card back' });
  else if (me.t === 'tour' && ageOf(C, me) >= 43) Object.assign(c, { side: 'late', name: 'One Last Ride', line: 'Your back hurts when it rains. The crowds are louder than they’ve ever been.', to: n < 5 ? 'Win the one that got away' : 'One more, before you go' });
  return c;
}

// ── What he has to say ──
const TAUNT = {
  up: ['“I don’t keep score. My caddie does. He says I’m ahead.”', '“Nice kid. Ask him what he shot Sunday.”', '“I saved you a seat at the prize giving. It’s in the back.”', '“You keep showing up. I’ll give you that.”', '“I’d wish you luck, but we both know how that goes.”', '“Somebody has to come second. You’re getting good at it.”'],
  down: ['“Enjoy it. I know where you live: about two shots behind me, by Sunday.”', '“I’ve changed nothing. I’ve changed everything. You’ll see.”', '“He got a good bounce. He gets a lot of good bounces.”', '“I’ve put your picture on my fridge. I look at it while I do my push-ups.”', '“One of these days you’ll look over your shoulder. I’ll wave.”', '“You’re only in front till I’m not behind.”'],
  level: ['“Dead even, they tell me. That ends this week.”', '“They want us paired together. Good. So do I.”', '“One of us is going to blink. I had my eyes checked.”', '“I don’t dislike him. I just dislike him being near me on a leaderboard.”'],
};
export const taunt = (C, h) => pick(C, TAUNT[h.w === h.l ? 'level' : h.l > h.w ? 'up' : 'down'], h.p.id);

// ── This week ──
const ROAD = {
  am: [
    ['First Off, Again', 'Your tee time’s so early the sprinklers are still on. There are four people watching. One of them is lost.'],
    ['The Bag’s Falling Apart', 'You’ve taped the strap twice. A man in a blazer asks if you’re caddying for somebody.'],
    ['Somebody’s Watching', 'A woman with a notebook has followed you for three holes. She writes something down every time you swing.'],
    ['No Money in It', 'A plate if you win, a handshake if you don’t. You’ve never wanted a plate so much in your life.'],
    ['Eighteen and Starving', 'Breakfast was a banana from the clubhouse. You took two. Nobody saw.'],
  ],
  minor: [
    ['Six Hundred Miles by Friday', 'The engine light’s been on since Tuesday. You’ve put tape over it. That’s fixed it.'],
    ['Room 11', 'One lamp works. The man next door is a pro too, and he’s practising his putting. You can hear every one he misses.'],
    ['Everybody’s Broke and Everybody’s Good', 'A hundred players, twenty cards. You’ve done the sums on a napkin. You’ve done them again.'],
    ['Small Crowd, Good Dog', 'There’s more wildlife than people out here. One dog has watched you hit every shot and looks disappointed.'],
    ['The Man Who Nearly Made It', 'The starter used to play. He had a card once, for a year. He tells you about it. He tells everybody.'],
    ['Gas Money', 'A top ten pays for a month. A missed cut pays for nothing. You hit one more bucket in the dark.'],
  ],
  tour: [
    ['Name on the Bag', 'There’s a kid on the ropes with your name on a sign. It’s the first time you’ve seen it in somebody else’s handwriting.'],
    ['The Range at Dawn', 'The best players alive are standing in a row, hitting balls into the mist. There’s one gap. It’s yours.'],
    ['They’ve Given You a Locker', 'Yours is between two men who’ve won majors. One says good morning. The other looks at your shoes.'],
    ['Television Tower on Eighteen', 'There’s a camera on you now when you eat a sandwich. You’ve started eating smaller sandwiches.'],
    ['The Numbers Don’t Lie', 'Somebody hands you a sheet with every shot you’ve hit this month. You fold it up small and put it where you can’t see it.'],
    ['Good Morning, Traffic', 'Ten thousand people have come to watch golf today. Some of them are going to watch yours.'],
  ],
};
const OFF = [
  ['The Quiet Week', 'Nothing to play. You sleep till nine, wash the car, and by noon you’re out the back hitting balls at a bucket.'],
  ['Home', 'Your mother’s moved the trophies to make room for more. She hasn’t said anything. She’s just left the gap.'],
  ['A Week Off', 'You promise yourself you won’t look at the scores. You last until lunch.'],
  ['Rain', 'It’s coming down sideways. You putt on the carpet, over the bump by the door, for the biggest title in the world.'],
];
const WHEN = {
  major: (e) => [`${Cap(the(e.name))}`, e.says],
  final: (e) => ['Thirty Players. You’re One of Them', `They only ask thirty to ${the(e.name)}. The first prize is ${money(purseOf(e) * moneyShare(1))}, and it isn’t about the money. Mostly.`],
  flagship: (e) => ['Everybody’s Here', e.says],
  invite: (e) => ['You Were Asked', `${e.says} They’ve decided about you. Wear the good shoes.`],
  payday: (e) => ['The Silly Money', `${money(purseOf(e) * moneyShare(1))} for winning. Your name won’t go on any wall. It’d go very nicely on a house, though.`],
  party: (e) => ['Bring Earplugs', e.says],
  people: (e) => ['The People’s Week', e.says],
  special: (e) => [e.t === 'am' ? 'The One That Opens Doors' : 'The One Everybody Wants', e.says],
};
const money = (n) => (n >= 1e6 ? `$${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '')} million` : `$${Math.round(n / 1000)},000`);
/** What you're walking into: { over (a line above it), head, text, riv: him, if it's about him, e: what there is to play } */
export function scene(C) {
  const me = you(C);
  const mine = thisWeek(C).filter((e) => !barred(C, e));
  const e = mine[0];
  const h = rivals(C)[0];
  const r = C.log[0];
  const fresh = r && r.y === C.year && r.w === C.week - 1 && r;
  const where = e && PLACES[e.place];
  const over = e ? `${where.name}, ${where.kind}` : `Week ${C.week}, ${C.year}`;
  const out = (head, text, more = {}) => ({ over, head, text, e, riv: h, ...more });
  const about = h && e && h.p.t === e.t && h.heat >= 5 ? ` ${pick(C, [`${h.p.n} is on the range when you get there. He doesn’t look up. He knows you’ve seen him.`, `${h.p.n}’s car is already in the lot, across two spaces.`, `You’re not the only one who’s come early. ${h.p.n} has been putting since six.`, `${first(h.p)} ${last(h.p)} nods at you across the putting green. It isn’t a friendly nod.`], 3)}` : '';
  if (!C.log.length && C.week <= 2) return out('It Starts Here', `You’re ${ageOf(C, me)}. You’ve a borrowed bag, and nobody in golf knows your name. ${h ? `One person does. ${h.p.n} beat you in your last junior final, and he’s told everybody about it.` : ''}`);
  if (fresh?.won) {
    const n = me.K.w + me.K.mw + me.K.aw;
    return out(n === 1 ? 'You Won. You Actually Won' : fresh.big && eventAt(fresh.ev).big === 'major' ? 'They’ll Carve It in Stone' : pick(C, ['Do It Again', 'They Know You Now', 'The Phone Won’t Stop']), `${n === 1 ? `The ${eventAt(fresh.ev).cup} from ${the(fresh.name)} slept on the seat next to you all the way home, with the belt on.` : `${Cap(the(fresh.name))} is yours. Winning’s the easy part, they tell you. Now they’re all watching the next one.`}${about}`);
  }
  if (e && WHEN[e.kind]) return out(...((w) => [w[0], w[1] + about])(WHEN[e.kind](e)), { big: 1 });
  const shut = thisWeek(C).find((q) => q.keep && barred(C, q));
  if (!e && shut) return out('You’ll Watch This One on Television', `It’s ${the(shut.name)}, and you’re not in it. ${h && h.p.w < me.w && waysIn(C, h.p, shut).some((w) => w[1]) ? `${h.p.n} is. They’ve just shown him laughing on the first tee.` : 'You know every hole. You’ve never been.'} Next year.`, { shut });
  if (me.t === 'tour' && C.week >= 20) {
    const at = tableOf(C, 'tour').indexOf(me) + 1;
    if (at > 88 && at < 130) return out('Playing for Your Job', `${ord(at)} on the list. A hundred keep their cards. ${WEEKS - C.week} weeks left. Nobody in the locker room’s talking about anything else, so nobody’s talking.${about}`);
  }
  if (fresh && fresh.clash?.some((c) => h && c[0] === h.p.id && c[4]) && e) return out('He Won’t Let You Forget It', `${h.p.n} finished ahead of you at ${the(fresh.name)}, and he told a man with a microphone it was “never in doubt.” You’ve ${e ? 'a week to make him eat it' : 'a week to think about it'}.`);
  if (fresh?.out && e) return out('Sent Home Friday', `You missed the cut at ${the(fresh.name)}, and watched the weekend from a sofa with a spring in it. New week. ${where.name} doesn’t know anything about it.${about}`);
  if (C.energy < 40 && e) return out('Running on Empty', `Your legs are gone and your hands feel like somebody else’s. You could play. You could also sleep for a week, and nobody would blame you.`);
  if (e) {
    const [a, b] = pick(C, ROAD[me.t], 1);
    return out(a, b + about);
  }
  const [a, b] = pick(C, OFF, 2);
  return out(a, b);
}

// ── Letters ──
const asSays = (C) => `${you(C).n}`;
/** What it says: { paper: how it looks, top, body: [lines], sign } */
export function letter(C, m) {
  const e = eventAt(m.ev);
  const me = you(C);
  const L = last(me);
  const P = PLACES[e.place].name;
  if (e.keep === 'invite')
    return m.yes
      ? { paper: 'hushed', top: P, body: [`Dear Mr. ${L},`, `The Committee has met. After some discussion, it has been agreed that you may take part in ${e.name}, in week ${e.w}.`, 'A jacket is required at dinner. Shorts are not required, ever.', 'Kindly do not bring a telephone, a speaker, or an opinion about the greens.'], sign: 'The Secretary' }
      : { paper: 'hushed', top: P, body: [`Dear Mr. ${L},`, `The Committee has met. It regrets that it does not know who you are.`, `Should this change, somebody will write. Please do not telephone.`, `(A name worth 150 prestige tends to change it. Yours is worth ${prestige(me)}.)`], sign: 'The Secretary' };
  if (e.keep === 'best')
    return m.yes
      ? { paper: 'loud', top: e.name, body: [`${first(me)}, you’re in!`, `Week ${e.w}. The biggest check in golf, and forty thousand people round one little island.`, 'Practice your wedges. Then practice them again.'], sign: `Everyone at ${P}` }
      : { paper: 'loud', top: e.name, body: [`Hi ${first(me)},`, `Not this year. It’s the top 90 in the world, and recent winners. We’d love to have you.`, 'There’s a seat in Row Z if you want to watch.'], sign: `Everyone at ${P}` };
  return m.yes
    ? { paper: 'grand', top: e.name, body: [`Dear ${asSays(C)},`, `You are in the field for ${e.name} at ${P}, in week ${e.w}.`, e.says, me.K.mj ? 'You know the way.' : 'Your mother rang us to check it was true. We told her it was.'], sign: 'The Championship Office' }
    : { paper: 'grand', top: e.name, body: [`Dear ${asSays(C)},`, `We’re sorry to say you haven’t qualified for ${e.name} this year.`, 'Win on tour and you’re in. So is anybody in the top 60 in the world.', 'The gates open at seven, if you’d like to see it.'], sign: 'The Championship Office' };
}
/** The one to put in front of you now, if there is one. (Good news always; bad news only the first time each one turns you down.) */
export function nextLetter(C) {
  for (const m of C.mail || []) {
    if (!m.fresh || m.y !== C.year) continue;
    if (m.yes) return m;
    C.snubs ||= {};
    if (!C.snubs[m.ev]) return (C.snubs[m.ev] = 1), m;
    m.fresh = 0;
  }
  return null;
}
/** How many majors you've still never won. */
export const unwon = (C) => MAJORS.filter((e) => !C.cups.some((c) => c.ev === e.id));
export { legacy };
