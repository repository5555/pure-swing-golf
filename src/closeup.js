// What's under the swing: the ground the ball's really lying on, close up and from above, drawn blade by blade (or grain by
// grain), and the head of the club in his hands. Each is drawn once and kept, so a frame only has to lay them down.
import { renderClub, finish, STYLE, BALL_R } from './clubart.js';

const canvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};
const random = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const css = (c, a = 1) => `rgba(${c.map((v) => Math.round(v)).join()},${a})`;

// soil: what's between the blades; dark … light: the blades; n: how many to a 100 × 100 square; len, wide: px at a ball 23 px in
// radius; nap: how much they all lie one way; dead: how many are dry and straw-coloured
const GRASS = {
  tee: { soil: [58, 90, 32], dark: [72, 114, 40], light: [172, 212, 100], n: 1500, len: 11, wide: 1.15, nap: 0.34, dead: 0.05 },
  fairway: { soil: [56, 86, 31], dark: [72, 112, 40], light: [172, 210, 100], n: 1400, len: 12.5, wide: 1.2, nap: 0.28, dead: 0.09 },
  green: { soil: [90, 138, 55], dark: [102, 154, 63], light: [174, 218, 114], n: 1900, len: 6, wide: 0.95, nap: 0.5, dead: 0.03 },
  fringe: { soil: [54, 86, 33], dark: [68, 110, 42], light: [156, 198, 92], n: 1500, len: 9.5, wide: 1.1, nap: 0.3, dead: 0.06 },
  firstcut: { soil: [36, 60, 22], dark: [54, 90, 34], light: [150, 188, 84], n: 760, len: 22, wide: 1.5, nap: 0.2, dead: 0.08 },
  rough: { soil: [26, 46, 17], dark: [46, 78, 30], light: [142, 178, 80], n: 480, len: 36, wide: 1.9, nap: 0.12, dead: 0.08 },
  deep: { soil: [14, 27, 10], dark: [32, 56, 21], light: [124, 150, 64], n: 360, len: 56, wide: 2.3, nap: 0.08, dead: 0.11 },
};
const SAND = { bunker: [[222, 206, 168], 16], waste: [[196, 150, 104], 30] };
/** On the links the long grass is dry and pale; in the desert there's sand between it. */
const LAND = {
  links: { firstcut: [[70, 66, 34], [118, 112, 58], [196, 180, 108]], rough: [[62, 54, 28], [126, 108, 58], [214, 190, 122]], deep: [[52, 44, 24], [122, 100, 54], [222, 196, 130]] },
};

/** One blade: a tapered, bending stroke, lit along one side. */
function blade(c, x, y, a, len, wide, col, bend) {
  const [dx, dy] = [Math.sin(a), -Math.cos(a)];
  const tx = x + dx * len + dy * bend * len;
  const ty = y + dy * len - dx * bend * len;
  const mx = x + dx * len * 0.55 + dy * bend * len * 0.18;
  const my = y + dy * len * 0.55 - dx * bend * len * 0.18;
  const [nx, ny] = [-dy * wide * 0.5, dx * wide * 0.5];
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(x - nx, y - ny);
  c.quadraticCurveTo(mx - nx, my - ny, tx, ty);
  c.quadraticCurveTo(mx + nx, my + ny, x + nx, y + ny);
  c.fill();
}

const kinds = new Map();
/** A square of grass that carries on from one edge to the other, so it can be laid over and over. Drawn once for each kind. */
const TILE = 240;
const tiles = new Map();
function grassTile(L, land, k, dpr) {
  const key = [L, LAND[land]?.[L] ? land : '', Math.round(k * 10), dpr].join();
  if (tiles.has(key)) return tiles.get(key);
  if (tiles.size > 9) tiles.delete(tiles.keys().next().value);
  const c = canvas(TILE * dpr, TILE * dpr);
  const x = c.getContext('2d');
  x.scale(dpr, dpr);
  const rnd = random(77 + L.length * 31);
  const G = { ...GRASS[L] };
  const o = LAND[land]?.[L];
  if (o) [G.soil, G.dark, G.light] = o;
  x.fillStyle = css(G.soil);
  x.fillRect(0, 0, TILE, TILE);
  const n = (TILE * TILE * G.n) / 1e4 / k / k;
  const straw = [186, 170, 104];
  // (from the bottom up: each lighter and nearer the light than the last, and shade laid over them now and then, so there's depth)
  const shades = [0.3, 0.55, 0.76];
  for (let i = 0; i < n; i++) {
    const up = i / n;
    if (up > shades[0]) {
      shades.shift();
      x.fillStyle = css(G.soil, 0.24);
      x.fillRect(0, 0, TILE, TILE);
      if (!shades.length) shades.push(9);
    }
    const px = rnd() * TILE;
    const py = rnd() * TILE;
    const a = (rnd() - 0.5) * Math.PI * 2 * (1 - G.nap);
    // (lit by which way it lies, too: the sun's up to the left)
    const lit = 0.5 + 0.5 * Math.cos(a + 0.9);
    let v = mix(G.dark, G.light, Math.max(0, Math.min(1, up * 0.62 + rnd() * 0.3 + lit * 0.22 - 0.12)));
    v = [v[0] * (0.94 + 0.14 * rnd()), v[1], v[2] * (0.86 + 0.3 * rnd())];
    if (rnd() < G.dead) v = mix(v, straw, 0.35 + 0.5 * rnd());
    const len = G.len * k * (0.45 + rnd() * 0.9);
    const wide = G.wide * k * (0.7 + rnd() * 0.6);
    const bend = (rnd() - 0.5) * 0.9;
    const col = css(v);
    blade(x, px, py, a, len, wide, col, bend);
    const [ox, oy] = [px < len * 1.3 ? TILE : px > TILE - len * 1.3 ? -TILE : 0, py < len * 1.3 ? TILE : py > TILE - len * 1.3 ? -TILE : 0];
    if (ox) blade(x, px + ox, py, a, len, wide, col, bend);
    if (oy) blade(x, px, py + oy, a, len, wide, col, bend);
    if (ox && oy) blade(x, px + ox, py + oy, a, len, wide, col, bend);
  }
  tiles.set(key, c);
  return c;
}

/** The ground for the pad. g: { w, h, br, x, y } (where the ball is). dpr: how sharp. */
export function groundArt(lie, land, g, dpr) {
  const L = GRASS[lie] || SAND[lie] ? lie : 'fairway';
  const key = [L, land, g.w, g.h, Math.round(g.br), Math.round(g.hole || 0), dpr].join();
  if (kinds.has(key)) return kinds.get(key);
  if (kinds.size > 5) kinds.delete(kinds.keys().next().value);
  const { w, h } = g;
  const c = canvas(w * dpr, h * dpr);
  const x = c.getContext('2d');
  x.scale(dpr, dpr);
  const k = g.br / 23;
  const rnd = random(77 + L.length * 31);
  if (SAND[L]) sand(x, w, h, k, rnd, SAND[L], g);
  else {
    const t = grassTile(L, land, k, dpr);
    for (let y = -TILE * 0.3; y < h; y += TILE) for (let i = -0.2 * TILE; i < w; i += TILE) x.drawImage(t, i, y, TILE, TILE);
    // it's never quite even: thicker here, thinner there
    x.globalCompositeOperation = 'soft-light';
    for (let i = 0; i < (w * h) / 5200; i++) {
      const [px, py, r] = [rnd() * w, rnd() * h, (26 + 52 * rnd()) * k];
      const s = x.createRadialGradient(px, py, 0, px, py, r);
      const tone = rnd() < 0.5 ? '0,0,0' : '255,255,220';
      s.addColorStop(0, `rgba(${tone},0.3)`);
      s.addColorStop(1, `rgba(${tone},0)`);
      x.fillStyle = s;
      x.fillRect(px - r, py - r, r * 2, r * 2);
    }
    x.globalCompositeOperation = 'source-over';
  }
  kinds.set(key, c);
  return c;
}

function sand(x, w, h, k, rnd, [col, rough], g) {
  x.fillStyle = css(col);
  x.fillRect(0, 0, w, h);
  // the rake's lines, a little wandering, lit on one side
  for (let i = -2; i < w / (7 * k) + 2; i++) {
    const at = i * 7 * k;
    const amp = 2.5 * k;
    for (const [o, tone, a] of [[0, [92, 70, 42], 0.17], [2.4 * k, [255, 250, 232], 0.34]]) {
      x.strokeStyle = css(tone, rough > 20 ? a * 0.35 : a);
      x.lineWidth = 2.2 * k;
      x.beginPath();
      for (let y = -4; y <= h + 6; y += 9) x[y < 0 ? 'moveTo' : 'lineTo'](at + o + Math.sin(y / 70 + i * 0.12) * amp + (rnd() - 0.5) * 0.8, y);
      x.stroke();
    }
  }
  // the hollow it's sat down in
  if (g) {
    const b = g.hole || g.br;
    const r = b * 1.9;
    const s = x.createRadialGradient(g.x, g.y, b * 0.8, g.x, g.y, r);
    s.addColorStop(0, 'rgba(96,72,40,0.5)');
    s.addColorStop(0.62, 'rgba(120,92,56,0.22)');
    s.addColorStop(0.82, 'rgba(255,248,226,0.4)');
    s.addColorStop(1, 'rgba(255,248,226,0)');
    x.fillStyle = s;
    x.fillRect(g.x - r, g.y - r, r * 2, r * 2);
  }
  for (let i = 0; i < (w * h) / 5; i++) {
    const v = rnd();
    x.fillStyle = v > 0.55 ? `rgba(255,250,235,${0.16 + 0.3 * rnd()})` : `rgba(88,62,34,${0.1 + 0.26 * rnd()})`;
    const s = 0.7 + rnd() * 0.9;
    x.fillRect(rnd() * w, rnd() * h, s, s);
  }
  if (rough > 20)
    for (let i = 0; i < (w * h) / 900; i++) {
      const [px, py, r] = [rnd() * w, rnd() * h, (0.8 + rnd() * 2) * k];
      x.fillStyle = 'rgba(60,38,22,0.4)';
      x.beginPath();
      x.arc(px + r * 0.4, py + r * 0.5, r, 0, 7);
      x.fill();
      x.fillStyle = css(mix([150, 108, 76], [226, 196, 160], rnd()));
      x.beginPath();
      x.arc(px, py, r, 0, 7);
      x.fill();
    }
}

/** What comes up round the ball and over the edge of it: nothing on a mown lie, a little in the rough, a lot in the deep. */
export function overBall(lie, land, br, dpr) {
  const G = GRASS[lie];
  const much = { firstcut: 0.2, rough: 0.5, deep: 0.85 }[lie] || 0;
  if ((!G || !much) && !SAND[lie]) return null;
  const key = ['over', lie, land, Math.round(br), dpr].join();
  if (kinds.has(key)) return kinds.get(key);
  const R = br * 2.6;
  const c = canvas(R * 2 * dpr, R * 2 * dpr);
  const x = c.getContext('2d');
  x.scale(dpr, dpr);
  x.translate(R, R);
  const rnd = random(311);
  if (SAND[lie]) {
    // (a lip of it against the near side of the ball)
    for (let i = 0; i < 260; i++) {
      const a = Math.PI * (0.12 + 0.76 * rnd());
      const r = br * (0.93 + 0.13 * rnd() * rnd());
      x.fillStyle = css(mix(SAND[lie][0], rnd() > 0.5 ? [255, 250, 232] : [120, 92, 58], 0.35), 0.9);
      x.fillRect(Math.cos(a) * r, Math.sin(a) * r, 1.2, 1.2);
    }
  } else {
    const o = LAND[land]?.[lie];
    const [dark, light] = o ? [o[1], o[2]] : [G.dark, G.light];
    const k = br / 23;
    const n = 26 + 74 * much;
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2;
      const near = 0.5 + 0.5 * Math.sin(a); // (more of it on the near side, where the club has to get through)
      if (rnd() > 0.25 + 0.75 * near) continue;
      const r = br * (1.04 + 0.5 * rnd());
      const len = br * much * (0.5 + 1.2 * rnd()) * (0.5 + 0.6 * near);
      // (each its own way, not all at the middle of it)
      blade(x, Math.cos(a) * r, Math.sin(a) * r, a - Math.PI / 2 + (rnd() - 0.5) * 2.6, len + (r - br), G.wide * k * (0.9 + 0.6 * rnd()), css(mix(dark, light, 0.15 + 0.85 * rnd())), (rnd() - 0.5) * 1.1);
    }
  }
  kinds.set(key, c);
  return Object.assign(c, { R });
}

/** The same, already at the size it's wanted: shrinking a big picture every frame is slow. */
export function headAt(club, loft, k, dpr, tip) {
  const art = headArt(club, loft, tip);
  const key = Math.round(k * 4) + '@' + dpr;
  if (art.key !== key) {
    art.key = key;
    art.at = {};
    for (const p of ['pic', 'dark']) {
      const c = canvas(art.w * k * dpr, art.h * k * dpr);
      const x = c.getContext('2d');
      x.imageSmoothingQuality = 'high';
      x.drawImage(art[p], 0, 0, c.width, c.height);
      art.at[p] = c;
    }
  }
  return art;
}

/** The colours that fly when it's struck. */
export const debrisOf = (lie, land) => (SAND[lie] ? [SAND[lie][0], mix(SAND[lie][0], [255, 255, 240], 0.5)] : [GRASS[lie]?.light || GRASS.fairway.light, GRASS[lie]?.dark || GRASS.fairway.dark, [98, 70, 42]]);

const heads = new Map();
/** How big it's drawn next to the ball: one as big as it really is would hide too much. */
const sizeOf = (club) => (club.wood ? 0.8 : club.putter ? 0.84 : 0.9);
/**
 * The club's head from above, or from behind it as well (tip: how many degrees back). Gives { pic, w, h, x, y }: laid down with
 * (x, y) on the middle of the back of the ball, at a size for a ball 1 px in radius (so multiply it all by the ball's).
 */
export function headArt(club, loft, tip = 0) {
  const key = [club.id, club.putter ? STYLE.putter : '', Math.round(loft), Math.round(tip / 5)].join();
  if (heads.has(key)) return heads.get(key);
  if (heads.size > 16) heads.delete(heads.keys().next().value);
  const pic = document.createElement('canvas');
  const size = [260, 220];
  const { project, pxPerM, face } = renderClub(pic, { club, view: 'over', tip: Math.round(tip / 5) * 5, loft: Math.min(loft, 60), size, include: [[-0.1, 0.05, -0.01]], pad: 0.02, light: club.wood ? 0.9 : 0.7 });
  // (the shaft runs off towards his hands: gone before it's cut off)
  const x = pic.getContext('2d');
  finish(x, size[0], size[1]);
  x.globalCompositeOperation = 'destination-out';
  const g = x.createLinearGradient(0, 0, size[0] * 0.2, 0);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, size[0] * 0.2, size[1]);
  x.globalCompositeOperation = 'source-over';
  const [fx, fy] = project(face.x, Math.min(BALL_R, 0.018), 0);
  const s = sizeOf(club) / (pxPerM * BALL_R);
  // (and its shadow on the grass)
  const dark = canvas(size[0], size[1]);
  const d = dark.getContext('2d');
  d.filter = 'blur(5px)';
  d.drawImage(pic, 0, 0, size[0], size[1]);
  d.filter = 'none';
  d.globalCompositeOperation = 'source-in';
  d.fillStyle = 'rgb(6,14,6)';
  d.fillRect(0, 0, size[0], size[1]);
  const art = { pic, dark, w: size[0] * s, h: size[1] * s, x: fx * s, y: fy * s, half: 0.05 * pxPerM * s };
  heads.set(key, art);
  return art;
}
