// Left-handed play. The whole picture is turned round as in a mirror (each canvas flipped by the page's own styles, so it costs
// nothing to draw): he stands on the other side of the ball, and the hole and the swing pad are turned round with him. What's
// left for the scripts is here: where a finger really is, words that must still read the right way round, and left for right.
export const HAND = { left: !!globalThis.document?.documentElement?.classList.contains('lefty') }; // (set by the page itself, before anything's drawn)

/** Where a finger or the mouse is across the flipped picture. */
export const acrossOf = (e) => (HAND.left ? window.innerWidth - e.clientX : e.clientX);

/** Words on a flipped canvas, so they come out the right way round. */
export function putText(ctx, text, x, y, room) {
  if (!HAND.left) return room ? ctx.fillText(text, x, y, room) : ctx.fillText(text, x, y);
  const was = ctx.textAlign;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(-1, 1);
  ctx.textAlign = was === 'left' || was === 'start' ? 'right' : was === 'right' || was === 'end' ? 'left' : was;
  if (room) ctx.fillText(text, 0, 0, room);
  else ctx.fillText(text, 0, 0);
  ctx.restore();
}

/** Left for right in something said to the player (but not "just right", "right in the middle" or "the distance left"). */
const SWAP = { left: 'right', right: 'left', Left: 'Right', Right: 'Left' };
export const handed = (s) => (HAND.left && s ? s.replace(/\b([Jj]ust right|[Rr]ight (?:in the|on the line|on line|now)|distance left|[Ll]eft|[Rr]ight)\b/g, (m) => SWAP[m] || m) : s);
/** R or L, for a distance to one side (+ is to the right for a right-hander). */
export const sideLetter = (v) => (v > 0 !== HAND.left ? 'R' : 'L');
