// What a swing did and what to do about it, in plain words. It works from the numbers the swing pad gives (analyzeSwing in
// swing.js), so what it says is what really made the ball do that.
import { TUNING, METER, callName, inches } from './swing.js';
import { HAND, handed } from './hand.js';

const secs = (t) => `${t.toFixed(2)} s`;
const HOW = {
  Pure: 'Pure', Solid: 'Solid', Thin: 'Thin', Heavy: 'Fat', Topped: 'Topped', Chunked: 'Chunked', Toe: 'Off the toe', Heel: 'Off the heel', Shank: 'Shank', 'Mis-hit': 'Off center',
};
// what each kind of poor strike does to the ball
const DOES = {
  Thin: 'you caught it thin (too high on the ball): low, and short',
  Topped: 'you topped it (hit the top of the ball)',
  Heavy: 'you hit it fat (the ground before the ball): it came up short',
  Chunked: 'you chunked it (dug into the ground first)',
};

/** How fast the downswing was, next to what it should have been. */
export function speedOf(r) {
  const p = r.paceLn;
  if (r.tapIn) return ['Just right', 'good'];
  const ok = Math.max(0.16, TUNING.paceTolerance * 0.55);
  if (Math.abs(p) <= ok) return ['Just right', 'good'];
  const far = Math.abs(p) > TUNING.paceTolerance + 0.25;
  return p > 0 ? [far ? 'Much too fast' : 'Fast', far ? 'bad' : 'ok'] : [far ? 'Much too slow' : 'Slow', far ? 'bad' : 'ok'];
}

function pathOf(r) {
  const lean = r.fingerAngle;
  if (r.straightScore < 0.85) return ['Wobbly', 'bad'];
  if (r.commitScore < 0.75) return ['Bent at the ball', r.commitScore < 0.4 ? 'bad' : 'ok'];
  if (Math.abs(lean) >= (r.putter ? 6 : 12)) return [lean > 0 ? 'Up to the right' : 'Up to the left', 'ok'];
  if (r.putter) return ['Straight', 'good'];
  return r.lineScore > 0.8 ? ['Right on the line', 'good'] : r.lineScore > 0.45 ? ['Close to the line', 'good'] : ['Off the line', 'ok'];
}

/** Which way it bent, and how much. c: degrees, + to the right. */
export function bendOf(c) {
  const a = Math.abs(c);
  if (a < 1.5) return 'Straight';
  return c < 0 ? (a >= 5 ? 'Hook, hard left' : 'Draw, bends left') : a >= 5 ? 'Slice, hard right' : 'Fade, bends right';
}

/**
 * r: the swing. curve: how much the ball really bent, lie and all (degrees, + right; leave it out for the swing's own).
 * Gives { rows: [name, words, good|ok|bad], why, fix }.
 */
export function coach(r, how) {
  const s = talk(r, how);
  if (!HAND.left) return s;
  return { rows: s.rows.map(([k, v, c]) => [k, handed(v), c]), why: handed(s.why), fix: handed(s.fix) };
}
function talk(r, { curve = r.curveDeg } = {}) {
  if (r.whiff) {
    const left = r.strikePx < 0;
    return {
      rows: [['Strike', 'Missed it', 'bad'], ['Path', left ? 'Left of the ball' : 'Right of the ball', 'bad']],
      why: `You swung past the ${left ? 'left' : 'right'} side of the ball and missed it.`,
      fix: 'Come back up the middle, through the middle of the ball.',
    };
  }
  const [spd, spdG] = speedOf(r);
  const [pth, pthG] = pathOf(r);
  const pure = r.contactLabel === 'Pure';
  const strikeG = pure ? 'good' : r.contactLabel === 'Solid' ? 'good' : r.contact > 0.55 && !r.shank ? 'ok' : 'bad';
  const side = r.strikeOff >= 0.15 && !r.shank && !['Toe', 'Heel'].includes(r.contactLabel) ? `, a bit off the ${r.strikeSide.toLowerCase()}` : '';
  const rows = r.splash ? [['Into the Sand', r.entry < 0.3 ? 'Hit the ball first' : `${inches(r.entry)} behind`, Math.abs(r.entry - 2) < 0.6 ? 'good' : Math.abs(r.entry - 2) < 1.1 ? 'ok' : 'bad'], ['Speed', `${spd} · ${secs(r.tD)}`, spdG], ['Path', pth, pthG]] : [['Strike', HOW[r.contactLabel] + side, side ? 'ok' : strikeG], ['Speed', `${spd} · ${secs(r.tD)}`, spdG], ['Path', pth, pthG]];
  if (r.putter) return { rows, ...puttWords(r) };
  if (!r.shank) rows.push(['Ball', bendOf(curve), Math.abs(curve) < 1.5 ? 'good' : Math.abs(curve) < 5 ? 'ok' : 'bad']);
  return { rows, ...words(r, curve) };
}

// (with skills on, the red doesn't start just at 100%)
const own = (r) => r.redAt != null && Math.abs(r.redAt - 1) > 0.015;
const past = (r) => (own(r) ? 'into the red' : 'past 100%');
const STOP = (r) => (own(r) ? 'Stop before the red.' : 'Stop at the yellow 100% line.');
const TARGET = (r) => `Aim for about ${secs(r.idealD)} coming down.`;

const GATE = (side) => `Start your ${side > 0 ? 'draw' : 'fade'} earlier: come down on the ${side > 0 ? 'left' : 'right'}, then go straight through the ball and out to the ${side > 0 ? 'right' : 'left'}.`;
// (which way its line turned as it got to the ball)
const BENT = 'Your line bent at the ball instead of going straight through it';
const COMMIT = 'Pick your line, then swing straight through the ball and out the other side.';

/** What was missed, of a shot that was called (+ a draw). */
export function missed(r) {
  const side = (v) => (v > 0 ? 'right' : 'left');
  if (Math.abs(r.gateOff) > 1) return `You came down to the ${side(r.gateOff)} of the gate.`;
  return `You came down through the gate, but swung out to the ${side(r.exitOff)} of the mark.`;
}

/** What a splash shot's poor strike did to it. */
const sandDid = (r) => (r.entry < 0.3 ? 'the club hit the ball before the sand and sent it low and hot' : r.entry < 1.1 ? `the club went in only ${inches(r.entry)} behind the ball, and caught it too clean` : `the club went in ${inches(r.entry)} behind the ball, and the sand soaked it up`);

function words(r, curve) {
  if (r.shank)
    return r.strikePx > 0
      ? { why: 'You came up past the right side of the ball and caught it on the heel of the club. That’s a shank: it shoots off to the right.', fix: 'Come up through the middle of the ball.' }
      : { why: 'You came up past the left side of the ball and caught it on the very tip of the club, so it squirted off to the right.', fix: 'Come up through the middle of the ball.' };
  if (r.contactLabel === 'Toe' || r.contactLabel === 'Heel') {
    const heel = r.contactLabel === 'Heel';
    return {
      why: `You came up through the ${heel ? 'right' : 'left'} side of the ball, so it came off the ${heel ? 'heel' : 'toe'} of the club and lost distance.${r.risk > 0.2 ? ' Swinging that hard makes the sweet spot smaller.' : ''}`,
      fix: 'Come up through the middle of the ball.',
    };
  }
  // hit badly: whatever cost it the most
  const worst = Object.entries(r.losses).sort((a, b) => b[1] - a[1])[0][0];
  const does = DOES[r.contactLabel] && (r.splash ? sandDid(r) : DOES[r.contactLabel]);
  if (does) {
    if (worst === 'over') return { why: `You pulled back ${past(r)}, so ${does}.`, fix: `${STOP(r)} Past it, everything else has to be just right.` };
    if (r.zone === 'past') return { why: `You swung out past the ${r.fingerAngle > 0 ? 'draw' : 'fade'} side, so ${does}.`, fix: 'Swing out a little less to the side.' };
    if (worst === 'line') return { why: r.slowed ? `You slowed down at the ball, so ${does}.` : `${BENT}, so ${does}.`, fix: r.slowed ? 'Keep going: swing through the ball, not at it.' : COMMIT };
    if (worst === 'gate') return { why: `${missed(r)} So ${does}.`, fix: 'Follow the dots: down through the gate, through the ball, and out by the mark.' };
    if (worst === 'dots') return { why: `You drifted to the ${side(r.drift)} of the dots, so ${does}.`, fix: 'Keep your finger on the dotted line all the way down. Every dot you touch turns green.' };
    if (worst === 'wobble') return { why: `Your swing wobbled on the way up, so ${does}.`, fix: 'Make it one smooth line, following the middle.' };
    if (worst === 'pace') return r.paceLn > 0 ? { why: `Your downswing was too fast, so ${does}.`, fix: TARGET(r) } : { why: `Your downswing was too slow, so ${does}.`, fix: `Keep it moving through the ball. ${TARGET(r)}` };
    return r.tempo < r.idealTempo
      ? { why: `Your backswing was rushed, so ${does}.`, fix: 'Pull back slower: about three times as long going back as coming down.' }
      : { why: `Your backswing was very slow for how fast you came down, so ${does}.`, fix: 'Keep it flowing: about three times as long going back as coming down.' };
  }
  if (r.splash)
    return Math.abs(r.entry - 2) < 0.5
      ? { why: `The club went in ${inches(r.entry)} behind the ball, right on the line, and the sand threw it out. That’s the shot.`, fix: '' }
      : { why: `The club went in ${inches(r.entry)} behind the ball. ${r.entry < 2 ? 'Less sand, so it came out quicker.' : 'More sand, so it came out softer and shorter.'}`, fix: `Go in at the line, two inches behind. ${TARGET(r)}` };
  // hit well enough. A shot that was called: was that it?
  if (r.call) {
    const name = callName(r.call).toLowerCase();
    if (r.did) return { why: `You called a ${name}, and you hit a ${name}. That’s it!`, fix: '' };
    return { why: `You called a ${name}. ${missed(r)}`, fix: 'Follow the dots: down through the gate, through the ball, and out by the mark.' };
  }
  if (r.zone === 'in' && Math.abs(r.bend) > 0.1) return { why: `You swung the way you would for a ${r.bend > 0 ? 'draw' : 'fade'}, so that’s what you got.`, fix: 'To hit one on purpose, tap the ball first and call it. For a straight shot, follow the dots: through the gate, then out by the mark.' };
  // what bent it?
  const c = curve;
  const way = c < 0 ? 'left' : 'right';
  const name = Math.abs(c) >= 5 ? (c < 0 ? 'hooked' : 'sliced') : c < 0 ? 'drew' : 'faded';
  const s = Math.sign(c);
  if (Math.abs(c) >= 1.5) {
    const lean = -(r.path - (r.stancePath || 0)); // (what your line did)
    const from = {
      path: lean * s,
      speed: r.faceSpeed * s,
      strike: r.gear * s,
      stance: (r.stanceCurve || 0) * s,
      wobble: r.faceLuck * s,
      lie: (c - r.curveDeg) * s,
    };
    const [cause] = Object.entries(from).sort((a, b) => b[1] - a[1])[0];
    if (cause === 'path') {
      if (r.zone === 'late') return { why: `You swung out through the ${r.fingerAngle > 0 ? 'draw' : 'fade'} side, but came down the middle, so it only bent a little.`, fix: GATE(r.fingerAngle) };
      if (r.zone === 'in') return { why: `You swung through on the ${c < 0 ? 'draw' : 'fade'} side, so the ball ${name} ${way}.`, fix: c < 0 === r.fingerAngle > 0 ? 'That’s how to do it: further out for more, less for a gentle one. For a straight shot, follow the dots.' : '' };
      if (r.zone === 'past') return { why: `You swung out past the ${c < 0 ? 'draw' : 'fade'} side, so the ball ${name} hard ${way}.`, fix: 'Swing out a little less to the side.' };
      // (up to the ball in a straight line, cutting the corner of the curve: that comes out as a little to the right)
      if (!METER.straight && c < 0 && r.lineScore < 0.6 && Math.abs(r.fingerAngle) < 9) return { why: `You cut straight across to the ball instead of following the curve, so it ${name} ${way}.`, fix: 'Follow the line: the last part is almost straight up.' };
      return { why: `You swung up toward the ${c < 0 ? 'right' : 'left'}, so the ball ${name} ${way}.`, fix: Math.abs(c) >= 5 ? `Lean less for a gentle ${c < 0 ? 'draw' : 'fade'}. For a straight shot, stay on the middle.` : `That’s how to hit a ${c < 0 ? 'draw' : 'fade'}. For a straight shot, stay on the middle.` };
    }
    if (cause === 'speed') return c < 0 ? { why: `Your downswing was too fast, so the club face closed and the ball ${name} left.`, fix: TARGET(r) } : { why: `Your downswing was too slow, so the club face stayed open and the ball ${name} right.`, fix: TARGET(r) };
    if (cause === 'strike') return { why: `You caught it off the ${r.strikeSide.toLowerCase()} of the club, and that made it bend ${way}.`, fix: 'Come up through the middle of the ball.' };
    if (cause === 'stance') return { why: `Your ${c < 0 ? 'closed' : 'open'} stance made it ${c < 0 ? 'draw left' : 'fade right'}, as planned.`, fix: '' };
    if (cause === 'lie') return { why: `The ground did that: the lie made the ball bend ${way}.`, fix: `Next time, aim a little ${c < 0 ? 'right' : 'left'} to allow for it.` };
    return {
      why: r.overswing > 0.03 ? `You pulled back ${past(r)}, so the club was harder to control and the ball ${name} ${way}.` : r.straightScore < 0.85 ? `Your swing wobbled, so the club face turned and the ball ${name} ${way}.` : `Your timing was a little off, so the club face turned and the ball ${name} ${way}.`,
      fix: r.overswing > 0.03 ? `${STOP(r)} You’ll have more control.` : r.tempoScore < 0.8 ? 'Pull back about three times as long as you come down.' : 'Stay close to the middle, all the way up.',
    };
  }
  if (r.zone === 'late') return { why: `You swung out through the ${r.fingerAngle > 0 ? 'draw' : 'fade'} side, but came down the middle, so it stayed about straight.`, fix: GATE(r.fingerAngle) };
  if (r.zone === 'line' && !r.did && r.came && !r.went) return { why: `You came down on the ${r.came > 0 ? 'draw' : 'fade'} side but swung out straight, so it hardly bent.`, fix: `For a ${r.came > 0 ? 'draw' : 'fade'}, keep going: out to the ${r.came > 0 ? 'right' : 'left'} past the ball.` };
  if (r.paceLn < -0.2) return { why: `Your downswing was ${speedOf(r)[1] === 'bad' ? 'much too' : 'a little'} slow, so it came up about ${Math.max(1, Math.round((1 - r.paceMult) * 100))}% short.`, fix: TARGET(r) };
  if (r.startDeg < -2.5 || r.startDeg > 2.5) return { why: `It flew straight, but started ${r.startDeg < 0 ? 'left' : 'right'} of where you aimed.`, fix: r.faceSpeed < -1 || (r.pull < -1 && r.startDeg < 0) ? `${r.overswing > 0.02 && r.faceSpeed > -1 ? `You pulled back ${past(r)}, and that drags it left. ${STOP(r)}` : `Your downswing was too fast, and that drags it left. ${TARGET(r)}`}` : r.faceSpeed > 1 ? `Your downswing was too slow. ${TARGET(r)}` : 'Stay close to the middle, all the way up.' };
  if (r.strikeOff >= 0.15) return { why: `Good swing, but a little off the ${r.strikeSide.toLowerCase()} side of the sweet spot, so you lost about ${Math.max(1, Math.round((1 - r.strikeMult * r.contactMult) * 100))}% of your distance.`, fix: 'Come up through the middle of the ball.' };
  const extra = Math.round((r.paceMult - 1) * 100);
  if (extra >= 3) return { why: `Fast, and right in the sweet spot: about ${extra}% extra distance!`, fix: '' };
  if (r.contactLabel === 'Pure' && speedOf(r)[1] === 'bad') return { why: 'You hit it cleanly, but that was too fast to add any distance.', fix: `A little quicker than ${secs(r.idealD)} is plenty.` };
  if (r.contactLabel === 'Pure') return { why: r.lineScore > 0.8 ? 'Right on the line, with great timing. That’s the swing!' : 'Pure. Great timing.', fix: r.lineScore < 0.45 ? 'Stay closer to the middle and your sweet spot gets bigger.' : '' };
  const small = { gate: [`A good hit. ${missed(r)}`, 'Follow the dots and you’ll catch it pure.'], over: [`You pulled back to ${Math.round(r.rawPower * 100)}%, and that cost you a perfectly clean strike.`, `${STOP(r)} You’ll have more control.`], wobble: ['Good swing, with a small wobble.', 'Make it one smooth line.'], pace: r.paceLn > 0 ? ['A good hit, but a bit too fast to be pure.', TARGET(r)] : ['A good hit, but a bit too slow to be pure.', TARGET(r)], line: ['A good hit, but your line bent a little at the ball.', COMMIT], tempo: r.tempo < r.idealTempo ? ['A good hit, but your backswing was a bit quick.', 'Pull back about three times as long as you come down.'] : ['A good hit, but your backswing was very slow.', 'Keep it flowing: three times as long back as down.'] }[worst];
  return { why: small[0], fix: small[1] };
}

function puttWords(r) {
  if (r.tapIn) return { why: 'Tapped in.', fix: '' };
  const off = r.startDeg;
  if (Math.abs(off) >= 1) {
    const way = off < 0 ? 'left' : 'right';
    const face = 0.8 * r.faceSpeed * 0.3;
    if (Math.abs(face) > 0.5 && Math.sign(face) === Math.sign(off)) return { why: off < 0 ? 'Your stroke was too fast, so the putt started left.' : 'Your stroke was too slow, so the putt started right.', fix: TARGET(r) };
    if (r.strikeOff > 0.15) return { why: `You hit it off the ${r.strikeSide.toLowerCase()} of the putter, so it started ${way}.`, fix: 'Come up through the middle of the ball.' };
    return { why: `Your stroke wasn’t quite straight, so the putt started ${way}.`, fix: 'Straight back, and straight up through the ball.' };
  }
  if (r.paceLn < -0.25) return { why: 'A slow stroke, so it rolled a little short of the mark.', fix: TARGET(r) };
  if (speedOf(r)[1] !== 'good') return { why: 'It started on line, but the stroke was too fast. That can pull a putt left.', fix: TARGET(r) };
  return { why: 'Smooth stroke, started right on line.', fix: '' };
}
