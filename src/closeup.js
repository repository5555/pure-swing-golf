// What's under the swing: the ground the ball's really lying on, close up and from above, drawn blade by blade (or grain by
// grain), and the head of the club in his hands. Each is drawn once and kept, so a frame only has to lay them down.
import { clubBehind, STYLE, styleOf, BALL_R } from './clubart.js';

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
  green: { soil: [104, 154, 64], dark: [112, 164, 69], light: [166, 210, 108], n: 3600, len: 3.1, wide: 0.8, nap: 0.6, dead: 0.02 },
  fringe: { soil: [54, 86, 33], dark: [68, 110, 42], light: [156, 198, 92], n: 1500, len: 9.5, wide: 1.1, nap: 0.3, dead: 0.06 },
  firstcut: { soil: [36, 60, 22], dark: [54, 90, 34], light: [150, 188, 84], n: 760, len: 22, wide: 1.5, nap: 0.2, dead: 0.08 },
  rough: { soil: [26, 46, 17], dark: [46, 78, 30], light: [142, 178, 80], n: 480, len: 36, wide: 1.9, nap: 0.12, dead: 0.08 },
  deep: { soil: [14, 27, 10], dark: [32, 56, 21], light: [124, 150, 64], n: 360, len: 56, wide: 2.3, nap: 0.08, dead: 0.11 },
};
// …and how what stands up out of it does. up: how many (as n); lie: how far over they lean; tall: long enough to go by the ball's size
const STAND = {
  tee: { up: 560, len: 11.5, wide: 1.5, lie: 0.62 },
  fairway: { up: 520, len: 13.5, wide: 1.55, lie: 0.62 },
  green: { up: 900, len: 2.5, wide: 0.95, lie: 0.85 },
  fringe: { up: 560, len: 10, wide: 1.45, lie: 0.65 },
  firstcut: { up: 420, len: 21, wide: 1.9, lie: 0.6, tall: true },
  rough: { up: 330, len: 32, wide: 2.3, lie: 0.62, tall: true },
  deep: { up: 270, len: 50, wide: 2.7, lie: 0.6, tall: true },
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

/** Raked sand: worked out dot by dot as a surface with the sun low across it, so the furrows, the ripples and every grain have a lit side. */
function sand(x, w, h, k, rnd, [col, rough], g) {
  const S = Math.min(1.5, x.getTransform().a || 1);
  const W = Math.round(w * S);
  const H = Math.round(h * S);
  const soft = (n) => {
    // (slow, rolling unevenness)
    const c = Math.ceil(w / n) + 3;
    const v = Array.from({ length: c * (Math.ceil(h / n) + 3) }, () => rnd());
    return (px, py) => {
      const [a, b] = [px / n, py / n];
      const [i, j] = [Math.floor(a), Math.floor(b)];
      const [u, t] = [a - i, b - j].map((q) => q * q * (3 - 2 * q));
      const q = (di, dj) => v[(j + dj) * c + i + di];
      return (q(0, 0) * (1 - u) + q(1, 0) * u) * (1 - t) + (q(0, 1) * (1 - u) + q(1, 1) * u) * t;
    };
  };
  const [roll, lump, warp] = [soft(64 * k), soft(13 * k), soft(90 * k)];
  const up = new Float32Array(W * H);
  const raked = rough > 20 ? 0.25 : 1;
  const b = (g && (g.hole || g.br)) || 1;
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const px = i / S;
      const py = j / S;
      let z = roll(px, py) * 9 * k + lump(px, py) * 2.2 * k;
      // the rake's furrows, run across on the slant and wandering
      const f = (py + px * 0.34 + warp(px, py) * 30 * k) / (9.5 * k);
      z += raked * 1.25 * k * (Math.abs(Math.sin(f * Math.PI)) ** 0.7);
      if (g) {
        // the dent the ball's in, and the lip pushed up round it
        const r = Math.hypot(px - g.x, py - g.y) / b;
        if (r < 2.6) z = z * Math.min(1, r / 2.2) + b * (0.3 * Math.exp(-(((r - 1.42) / 0.3) ** 2)) - 0.4 * Math.exp(-((r / 0.95) ** 2)));
      }
      up[j * W + i] = z + (rnd() - 0.5) * 0.62;
    }
  const d = x.createImageData(W, H);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const a = j * W + i;
      const dx = (up[a + (i < W - 1 ? 1 : 0)] - up[a - (i ? 1 : 0)]) * S * 0.5;
      const dy = (up[a + (j < H - 1 ? W : 0)] - up[a - (j ? W : 0)]) * S * 0.5;
      const lit = (0.44 * dx + 0.38 * dy + 0.86) / Math.sqrt(1 + dx * dx + dy * dy) / 0.86;
      const v = 0.34 + 0.6 * Math.max(0, Math.min(1.45, lit)) + (rnd() - 0.5) * 0.09;
      const speck = rnd() < 0.012 ? 0.66 : 1;
      for (let q = 0; q < 3; q++) d.data[a * 4 + q] = Math.min(255, col[q] * v * speck * (q === 2 ? 0.97 + 0.03 * v : 1));
      d.data[a * 4 + 3] = 255;
    }
  const c = canvas(W, H);
  c.getContext('2d').putImageData(d, 0, 0);
  x.drawImage(c, 0, 0, w, h);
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

/** How far down in it the ball sits (its radii), and how much hangs over it. */
export const sinkOf = (lie) => ({ tee: 0, green: 0.012, fringe: 0.08, fairway: 0.09, firstcut: 0.16, rough: 0.24, deep: 0.36, bunker: 0.34, waste: 0.16 }[lie] ?? 0.09);

/**
 * The blades that stand up off it, for turf.js: { rows, ring }, each { ys: where each one's rooted, far to near, data: x, y, length, width,
 * which way it leans, how much, a number of its own, how stiff it isn't, red, green, blue }. ring: what's right round the ball.
 */
export function bladesOf(lie, land, { w, h, room, br, fine, few = 1, x: bx, y: by, seen = () => true }) {
  const none = { ys: [], data: new Float32Array(0) };
  if (SAND[lie]) return { rows: none, ring: none };
  const L = GRASS[lie] ? lie : 'fairway';
  const G = { ...GRASS[L], ...STAND[L] };
  const o = LAND[land]?.[L];
  if (o) [G.soil, G.dark, G.light] = o;
  const rnd = random(4111 + L.length * 7);
  const straw = [196, 180, 112];
  const pack = (list) => {
    list.sort((a, b) => a[1] - b[1]);
    return { ys: list.map((b) => b[1]), data: new Float32Array(list.flat()) };
  };
  const one = (x, y, len, wide, a, lean) => {
    let v = mix(G.dark, G.light, Math.min(1, 0.22 + 0.78 * rnd()));
    v = [v[0] * (0.92 + 0.2 * rnd()), v[1], v[2] * (0.8 + 0.4 * rnd())];
    if (rnd() < G.dead * 1.3) v = mix(v, straw, 0.35 + 0.5 * rnd());
    return [x, y, len, wide, a, lean, rnd() * 6.3, 0.6 + 0.8 * rnd(), ...v.map((q) => (q / 255) * 0.96)];
  };
  // (mown grass goes by the grain of the picture under it; the long stuff by the size of the ball)
  const k = G.tall ? br / 23 : fine / 23;
  const n = Math.min(15000, Math.round((((w + 2 * room) * h * G.up) / 1e4 / k / k) * few * 0.92));
  const rows = [];
  const wide = few < 1 ? 1.25 : 1; // (fewer of them: each a bit broader)
  for (let i = 0; i < n; i++) {
    const [px, py] = [rnd() * (w + 2 * room) - room, rnd() * (h + 24) - 4];
    if (!seen(px, py)) continue; // (off the edge of the pad)
    if (L === 'green' && Math.hypot(px - bx, py - by) < br * 1.08) continue; // (shaved: the ball sits right on top of it)
    rows.push(one(px, py, G.len * k * (0.55 + 0.75 * rnd()), G.wide * wide * k * (0.75 + 0.6 * rnd()), (rnd() - 0.5) * Math.PI * 2 * (1 - G.nap), G.lie * (0.5 + 0.9 * rnd())));
  }
  const ring = [];
  const much = { firstcut: 34, rough: 80, deep: 130 }[L] || 0;
  for (let i = 0; i < much; i++) {
    const a = rnd() * Math.PI * 2;
    const r = br * (0.98 + 0.75 * rnd());
    ring.push([...one(bx + Math.cos(a) * r, by + Math.sin(a) * r, G.len * (br / 23) * (0.35 + 0.6 * rnd()), G.wide * (br / 23) * (0.8 + 0.6 * rnd()), rnd() * Math.PI * 2, G.lie * (0.6 + 0.8 * rnd()))]);
  }
  return { rows: pack(rows), ring: pack(ring) };
}

/** The colours that fly when it's struck. */
export const debrisOf = (lie, land) => (SAND[lie] ? [SAND[lie][0], mix(SAND[lie][0], [255, 255, 240], 0.5)] : [GRASS[lie]?.light || GRASS.fairway.light, GRASS[lie]?.dark || GRASS.fairway.dark, [98, 70, 42]]);

const heads = new Map();
/** How big it's drawn next to the ball: one as big as it really is would hide too much. */
const sizeOf = (club) => (club.wood ? 0.84 : club.putter ? 0.86 : 0.95);
/** A club behind its ball (see clubBehind), kept once it's drawn. br: the ball's radius, in dots of the screen. */
export function headPic(club, loft, tip, lift, br) {
  const t = Math.round(tip / 5) * 5;
  const l = Math.round(loft);
  const key = [club.id, club.putter ? STYLE.putter : '', styleOf(club), l, t, Math.round(lift * 10), Math.round(br / 4)].join();
  if (heads.has(key)) return heads.get(key);
  if (heads.size > 12) heads.delete(heads.keys().next().value);
  const scale = sizeOf(club);
  const px = Math.min(1000, Math.max(200, Math.ceil((2 * 0.128 * scale * br) / BALL_R / 2) * 2));
  const art = clubBehind(club, { loft: l, tip: t, scale, lift, px });
  art.key = key;
  heads.set(key, art);
  return art;
}
/** …from straight above, for the tutorial: { pic, w, h, x, y }, laid down with (x, y) on the back of the ball, for a ball 1 px in radius. */
export function headArt(club, loft) {
  const a = headPic(club, loft, 0, 0, 24);
  return { pic: a.pic, dark: a.shade, w: a.half * 2, h: a.half * 2, x: a.half, y: a.half + 1 };
}
