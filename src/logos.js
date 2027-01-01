// The marks on hats and in the store: every one of them drawn for this game, for companies that don't exist.
// Each is a few shapes on a square 100 across: [colour, path]. 'a' is the thread colour, turned light or dark to suit the hat.
export const LOGOS = {
  Flag: [['a', 'M30 12h8v78h-8z'], ['a', 'M41 14 82 31 41 48z']],
  // a wren, tail up
  Bird: [['a', 'M12 46 30 36C34 24 48 20 58 28c8 6 10 14 18 12L90 20l4 6-10 26c-5 15-16 24-31 24-17 0-26-11-25-27z'], ['b', 'M46 46c12-2 22 2 27 9-7 9-19 11-27 3-3-4-3-8 0-12z'], ['b', 'M34 36a4 4 0 1 0 .1 0z'], ['a', 'M46 74l-4 16h5l5-15zM58 74l0 16h5l1-17z']],
  // a rhino's head, side on
  Rhino: [['a', 'M6 52 14 20l10 24 8 2 4-14 8 12c14-8 32-10 44-2l8-14 2 18c4 18-2 34-14 42H60c-6-8-14-12-24-12-10 2-20 0-24-8z'], ['b', 'M42 56a4.500 4.500 0 1 0 .1 0z'], ['b', 'M14 62c4 3 9 3 13 1l1 4c-5 3-11 3-15-1z'], ['b', 'M76 50c4 8 2 18-5 24l-3-3c5-5 6-12 3-19z']],
  // three gusts
  Storm: [['a', 'M8 30h52c8 0 8-12 0-12-4 0-7 2-7 6h-9c0-9 7-15 16-15 20 0 20 30 0 30H8z'], ['a', 'M20 47h60c17 0 17 27 0 27-8 0-14-5-14-13h9c0 3 2 5 5 5 6 0 6-10 0-10H20z'], ['a', 'M8 64h38c14 0 14 24 0 24-7 0-12-4-12-11h8c0 2 2 4 4 4 5 0 5-8 0-8H8z']],
  // a lamp
  Lantern: [['a', 'M36 22c0-20 28-20 28 0h-7c0-11-14-11-14 0zM26 24h48l-6 12H32zM30 78h40l6 12H24z'], ['a', 'M32 38h7v38h-7zM61 38h7v38h-7z'], ['c', 'M50 42c8 10 9 15 9 20a9 9 0 0 1-18 0c0-6 5-9 9-20z']],
  // a raven's wing in a diamond
  Raven: [['a', 'M50 4 96 50 50 96 4 50z'], ['b', 'M22 50c16-16 36-20 56-14-6 2-10 5-12 8 4 0 8 0 11 2-7 1-12 4-14 8l8 2c-8 1-14 5-16 12-4-10-16-16-33-18z']],
  // a breaking wave
  Wave: [['a', 'M4 78c14-2 20-14 26-28C38 30 54 18 74 24c10 3 17 11 18 21-7-9-19-11-27-4-8 8-5 20 6 23 9 2 17-1 24-8v22z'], ['b', 'M14 72h72v-4c-14 5-26 3-36-4-6 6-18 9-36 8z']],
  Anchor: [['a', 'M50 6a11 11 0 1 0 .1 0zm0 7a4.500 4.500 0 1 1-.1 0z'], ['a', 'M45 27h10v8h14v9H55v34c12-2 20-9 22-19l-8 3 11-18 11 18-7-2c-3 20-17 32-34 32S19 80 16 60l-7 2 11-18 11 18-8-3c2 10 10 17 22 19V44H31v-9h14z']],
  // a pike
  Pike: [['a', 'M4 52C22 32 48 28 68 42l8 2L96 28c-6 12-6 32 0 44L76 58l-8 2C48 74 22 70 4 52z'], ['b', 'M22 46a4 4 0 1 0 .1 0z'], ['b', 'M34 38c6 8 6 20 0 28l-4-2c5-7 5-17 0-24zM46 48h18v3H46zM48 56h14v3H48z'], ['a', 'M52 32l16-10-2 16zM52 68l14 9-2-14z']],
  // stones, balanced
  Cairn: [['a', 'M14 78c0-8 8-12 36-12s36 4 36 12-10 13-36 13-36-5-36-13z'], ['a', 'M24 53c0-7 8-11 27-11s26 4 26 11-9 11-27 11-26-4-26-11z'], ['a', 'M33 31c0-6 6-10 18-10s17 4 17 10-7 9-18 9-17-3-17-9z'], ['a', 'M42 12c0-4 3-7 9-7s8 3 8 7-4 7-9 7-8-3-8-7z']],
  Kettle: [['a', 'M28 40h44l10 42c0 6-4 9-10 9H28c-6 0-10-3-10-9z'], ['a', 'M30 37c2-8 10-12 20-12s18 4 20 12zM46 18h8v7h-8z'], ['a', 'M78 52l14-12 5 6-14 20z'], ['a', 'M22 46C6 30 20 6 50 6c26 0 40 14 32 32l-7-3C80 22 68 14 50 14 28 14 18 30 28 41z']],
  Compass: [['a', 'M50 2 60 40 98 50 60 60 50 98 40 60 2 50 40 40z'], ['b', 'M50 20v30H20l24-6zM50 80V50h30l-24 6z'], ['a', 'M76 24 66 42l-8-8zM24 76l10-18 8 8zM76 76 58 66l8-8zM24 24l18 10-8 8z']],
  Acorn: [['a', 'M46 4h8v14h-8zM16 44c0-18 14-28 34-28s34 10 34 28z'], ['a', 'M22 49h56c0 22-12 36-28 47-16-11-28-25-28-47z'], ['b', 'M34 54h5c0 12 4 20 9 27-9-6-14-15-14-27z']],
};
const TINT = { c: '#f0b93c' };
const names = Object.keys(LOGOS);
const SIDE = 4;
/** As a picture for a page. */
export const logoSVG = (n, size = 28, color = 'currentColor', on = '#16271e') =>
  LOGOS[n] ? `<svg viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true">${LOGOS[n].map(([c, d]) => `<path fill-rule="evenodd" fill="${c === 'a' ? color : c === 'b' ? on : TINT[c]}" d="${d}"/>`).join('')}</svg>` : '';
/** One of the marks, drawn at (x, y), this big. */
export function printMark(ctx, name, x, y, size, ink, on) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 100, size / 100);
  for (const [c, d] of LOGOS[name] || []) {
    ctx.fillStyle = c === 'a' ? ink : c === 'b' ? on : TINT[c];
    ctx.fill(new Path2D(d), 'evenodd');
  }
  ctx.restore();
}
/** Where it is in the sheet: across and down, as parts of it; null for none. */
export const logoAt = (n) => {
  const i = names.indexOf(n);
  return i < 0 ? null : [(i % SIDE) / SIDE, 1 - (Math.floor(i / SIDE) + 1) / SIDE, 1 / SIDE];
};
/** All of them on one sheet: red, how much of it is thread; green, how much of that is the gold sort. */
export function logoSheet(px = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = px * SIDE;
  const x = c.getContext('2d');
  x.fillStyle = '#000';
  x.fillRect(0, 0, c.width, c.height);
  names.forEach((n, i) => {
    x.save();
    x.translate((i % SIDE) * px + px * 0.08, Math.floor(i / SIDE) * px + px * 0.08);
    x.scale((px * 0.84) / 100, (px * 0.84) / 100);
    for (const [k, d] of LOGOS[n]) {
      x.fillStyle = k === 'a' ? '#f00' : k === 'b' ? '#000' : '#ff0';
      x.fill(new Path2D(d), 'evenodd');
    }
    x.restore();
  });
  return c;
}
