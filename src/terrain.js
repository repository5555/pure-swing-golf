// Ground shape for the 3D view: gentle rolls through the rough, mounds further out, bunkers dug
// into the ground with a lip, ponds in hollows, and wooded hills rising beyond the boundary.
// The places you play from (tees, fairways, greens) stay close to flat, because the ball's
// physics treats the ground as flat; the ball, golfer, trees and flag are drawn on this surface.
// Units are yards; (x, y) are map coordinates, the result is height.
import { distToPolyline, distToSegment } from './util.js';
import { desertHills, arid, LANDS } from './lands.js';

export const MARGIN = 40; // matches the painted ground's margin round the hole
export const WATER_LEVEL = -0.75;
export const WALL_DROP = -1.25; // (how far down the water is from the top of a wall)

const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function hash(i, j, seed) {
  let t = Math.imul(i * 374761393 + j * 668265263 + seed * 2246822519, 3266489917);
  t ^= t >>> 15;
  return ((Math.imul(t, 2654435761) >>> 0) % 10000) / 10000;
}
function vnoise(x, y, seed) {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const fx = x - i;
  const fy = y - j;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const p = hash(i, j, seed);
  const q = hash(i, j + 1, seed);
  const a = p + (hash(i + 1, j, seed) - p) * sx;
  const b = q + (hash(i + 1, j + 1, seed) - q) * sx;
  return a + (b - a) * sy;
}
/** Layered noise, 0–1. */
export function fbm(x, y, seed, oct = 3) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < oct; o++) {
    sum += vnoise(x, y, seed + o * 17) * amp;
    norm += amp;
    amp *= 0.5;
    x *= 2.03;
    y *= 2.03;
  }
  return sum / norm;
}

/** How far (x, y) lies outside the hole's boundary (0 inside). */
function outside(hole, x, y) {
  const { w, h } = hole.bounds;
  const dx = Math.max(0, -x, x - w);
  const dy = Math.max(0, -y, y - h);
  return Math.hypot(dx, dy);
}

/** The ground away from any feature: broad rolls, plus hills climbing beyond the boundary. */
/** The property's ground at a spot already looked up (W: from hole.world), with the hole's local roll. */
export function worldGround(hole, x, y, W) {
  return natural(hole, x, y, (hole.seed || 1) * 7 + 3, Infinity, W);
}

function natural(hole, x, y, s, riverDist = Infinity, known = null) {
  if (hole.world) {
    // the property's land (shared by every hole), with just a little local roll on dry, open ground
    const W = known || hole.world(x, y);
    const wild = W.sea ? 0 : (1 - W.cliff) * (1 - W.beach) * smooth(10, 40, W.d) * (1 - 0.7 * W.bank);
    const roll = ((fbm(x / 55, y / 55, s) - 0.5) * 3.2 + (fbm(x / 16, y / 16, s + 5) - 0.5) * 0.7) * wild;
    return { roll, hills: 0, broad: W.h, wild, cliff: W.sea ? 1 : W.cliff };
  }
  // (a hole can ask for gentler ground: the range is a near-level field with just a little roll)
  const rel = hole.relief || {};
  const roll = ((fbm(x / 55, y / 55, s) - 0.5) * 4.4 + (fbm(x / 16, y / 16, s + 5) - 0.5) * 0.8) * (rel.roll ?? 1);
  // broad rises and dips that the whole hole sits on (fairways and greens included): tees up on
  // a rise, fairways dropping into a valley and climbing to the green
  // (and can rise gently away from the tee, as a range does, so the landing areas face you)
  const broad = ((fbm(x / 140, y / 140, s + 41, 2) - 0.5) * 28 + (fbm(x / 70, y / 70, s + 57, 2) - 0.5) * 7) * (rel.broad ?? 1) + (rel.rise || 0) * (hole.tee.y - Math.min(hole.bounds.h + 60, Math.max(-60, y)));
  const out = outside(hole, x, y);
  if (arid(hole.land)) return { roll: roll * 0.9, hills: desertHills(x, y, out, s, LANDS[hole.land].flat) * (riverDist < Infinity ? smooth(10, 45, riverDist) : 1), broad: broad * 0.62, wild: 1, cliff: 0 };
  // nearby wooded hills, then higher ridges far off in the haze
  const hills =
    (smooth(0, 90, out) * (8 + 34 * fbm(x / 110, y / 110, s + 13)) +
      smooth(60, 260, out) * 12 +
      // (what's further off than this is the horizon's: see backdrop.js)
      smooth(240, 650, out) * 22 * fbm(x / 260, y / 260, s + 29)) *
    (rel.hills ?? 1);
  // (a river runs on out through the hills in a valley of its own, so it winds away out of sight)
  const valley = riverDist < Infinity ? smooth(10, 45, riverDist) : 1;
  return { roll, hills: hills * valley, broad, wild: 1, cliff: 0 };
}

/** Separable box blur, run twice (close to a gaussian). */
function blur(a, W, H, r) {
  if (r < 1) return a;
  const tmp = new Float32Array(a.length);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < H; y++) {
      let acc = 0;
      const row = y * W;
      for (let x = -r; x <= r; x++) acc += a[row + Math.min(W - 1, Math.max(0, x))];
      for (let x = 0; x < W; x++) {
        tmp[row + x] = acc / (2 * r + 1);
        acc += a[row + Math.min(W - 1, x + r + 1)] - a[row + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < W; x++) {
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += tmp[Math.min(H - 1, Math.max(0, y)) * W + x];
      for (let y = 0; y < H; y++) {
        a[y * W + x] = acc / (2 * r + 1);
        acc += tmp[Math.min(H - 1, y + r + 1) * W + x] - tmp[Math.max(0, y - r) * W + x];
      }
    }
  }
  return a;
}

/** Build (once per hole) the height field and a heightAt(x, y) lookup. */
export function buildTerrain(hole) {
  if (hole.terrain) return hole.terrain;
  const s = (hole.seed || 1) * 7 + 3;
  const { w, h } = hole.bounds;
  const x0 = -MARGIN;
  const y0 = -MARGIN;
  const W = Math.ceil(w + MARGIN * 2) + 1;
  const H = Math.ceil(h + MARGIN * 2) + 1;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  // Paint a shape white on black at 1 px per yard and read it back as 0–1, softened by r yards.
  const mask = (paint, r) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    ctx.setTransform(1, 0, 0, 1, -x0, -y0);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#fff';
    ctx.lineJoin = 'round';
    paint(ctx);
    const d = ctx.getImageData(0, 0, W, H).data;
    const a = new Float32Array(W * H);
    for (let i = 0; i < a.length; i++) a[i] = d[i * 4] / 255;
    return blur(a, W, H, r);
  };
  const fill = (paths) => (c) => paths.forEach((p) => c.fill(p));
  const greens = [hole.greenPath, ...(hole.targets || []).map((t) => t.path)];
  // (a pond with a wall round it: the ground's level right up to the wall, then there's a drop)
  const walled = (hole.water || []).map((_, i) => hole.walls?.some((q) => q.pond === i));
  const anyWall = walled.some(Boolean);
  const water = mask(fill(hole.waterPaths.filter((_, i) => !walled[i])), 2);
  const inside = anyWall ? mask(fill(hole.waterPaths.filter((_, i) => walled[i])), 0) : null;
  const waterWide = mask(fill(hole.waterPaths), 9);
  // Each pond sits on its own level: the big rises and dips flatten out round it to the height of
  // the ground at the pond, and nothing near it dips below its bank, so it neither floods the grass
  // nor sits dry above its water. (zone: 1 under the pond's water surface, fading out 35 yd beyond.)
  // (a river sits at the level of the lowest ground it crosses in the hole: the land falls to it)
  const riverBank = (wd) => {
    let lo = Infinity;
    for (const [x, y] of wd.line) if (x >= 0 && y >= 0 && x <= w && y <= h) lo = Math.min(lo, natural(hole, x, y, s).broad);
    if (lo === Infinity) return natural(hole, wd.cx, wd.cy, s).broad;
    // (but never far below where it crosses the hole: a green beside it would be drawn down into a pit with the hill standing over it)
    let [near, at] = [Infinity, null];
    for (let i = 0; i < wd.line.length - 1; i++)
      for (let k = 0; k < 6; k++) {
        const [x, y] = [0, 1].map((q) => wd.line[i][q] + ((wd.line[i + 1][q] - wd.line[i][q]) * k) / 6);
        const d = distToPolyline(x, y, hole.centerline);
        if (d < near) [near, at] = [d, [x, y]];
      }
    const here = at && near < 40 ? natural(hole, ...at, s).broad : lo;
    return Math.max(lo, here - 1.6);
  };
  const ponds = (hole.water || []).map((wd, i) => {
    if (walled[i]) return { ...wd, walled: true, drop: WALL_DROP, r: Math.max(wd.rx, wd.ry) + 10, bank: natural(hole, wd.cx, wd.cy, s).broad };
    if (hole.frame && wd.line) return { ...wd, world: true, r: Math.max(wd.rx, wd.ry) + 10, bank: (wd.level ?? 0) - WATER_LEVEL };
    return { ...wd, r: Math.max(wd.rx, wd.ry) + 10, bank: wd.line ? riverBank(wd) : natural(hole, wd.cx, wd.cy, s).broad };
  });
  // (a pond on a property creek sits at the creek's level, so the creek runs in and out of it)
  if (hole.world) {
    for (const pd of ponds) {
      if (pd.world) continue;
      const lv = hole.waterLevel(pd.cx, pd.cy);
      if (lv != null && hole.waterDist(pd.cx, pd.cy) < Math.max(pd.rx, pd.ry) + 20) pd.bank = lv - WATER_LEVEL;
    }
  }
  // (and one a stream runs into is at the stream's level)
  for (const pd of ponds) if (pd.joins != null && !pd.world) pd.bank = ponds[pd.joins].bank;
  const still = ponds.filter((pd) => !pd.world);
  // A river's distance from its centre line, worked out once over the whole ground (it's asked a lot).
  for (const pd of ponds) {
    if (!pd.line) continue;
    // (only near it matters: nothing reaches further than LIM yd, so each stretch of the line fills in
    // just the ground within LIM of itself)
    const LIM = 100;
    const dd = new Float32Array(W * H).fill(LIM);
    const L = pd.line;
    for (let q = 0; q < L.length - 1; q++) {
      const [ax, ay] = L[q];
      const [bx, by] = L[q + 1];
      const i0 = Math.max(0, Math.floor(Math.min(ax, bx) - LIM - x0));
      const i1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx) + LIM - x0));
      const j0 = Math.max(0, Math.floor(Math.min(ay, by) - LIM - y0));
      const j1 = Math.min(H - 1, Math.ceil(Math.max(ay, by) + LIM - y0));
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const d = distToSegment(x0 + i, y0 + j, ax, ay, bx, by);
          if (d < dd[j * W + i]) dd[j * W + i] = d;
        }
      }
    }
    pd.distAt = (x, y) => {
      const i = Math.round(x - x0);
      const j = Math.round(y - y0);
      return i >= 0 && j >= 0 && i < W && j < H ? dd[j * W + i] : distToPolyline(x, y, pd.line);
    };
  }
  // How far (yd) a spot is beyond a pond's water and its drawn surface (0 inside), measured from
  // the pond's own rotated outline, so a long thin pond reaches only as far as it really goes.
  const pondOut = (pd, x, y) => {
    if (pd.line) return Math.max(0, pd.distAt(x, y) - (pd.hw * 1.15 + 8));
    const c = Math.cos(pd.rot || 0);
    const sn = Math.sin(pd.rot || 0);
    const dx = x - pd.cx;
    const dy = y - pd.cy;
    const A = pd.rx * 1.15 + 8;
    const B = pd.ry * 1.15 + 8;
    const e = Math.hypot((dx * c + dy * sn) / A, (-dx * sn + dy * c) / B);
    return Math.max(0, e - 1) * ((A + B) / 2);
  };
  // Where two ponds' zones meet, their levels blend smoothly (weighted by nearness) rather than
  // one taking over from the other, which would leave a cliff between them.
  const pondAt = (x, y) => {
    let best = null;
    let wBest = 0;
    let sw = 0;
    let sb = 0;
    for (const pd of still) {
      const d = pondOut(pd, x, y);
      const w = 1 - smooth(0, 35, d);
      if (w > wBest) {
        wBest = w;
        best = pd;
      }
      const k = Math.exp(-d / 5);
      sw += k;
      sb += k * pd.bank;
    }
    return { pd: best, w: wBest, bank: best ? sb / sw : 0, sw };
  };
  const settle = (broad, x, y) => {
    const { pd, w, bank } = pondAt(x, y);
    return pd ? broad + (bank - broad) * w : broad;
  };
  // each pond's water sits on the (blended) bank at its middle
  for (const pd of still) pd.level = pondAt(pd.cx, pd.cy).bank + (pd.drop ?? WATER_LEVEL);
  for (const pd of ponds) if (pd.world) pd.level = pd.bank + WATER_LEVEL;
  const sand = mask(fill(hole.bunkerPaths), 1);
  const sandWide = mask(fill(hole.bunkerPaths), 3);
  const play = mask((c) => {
    hole.fairwayPaths.forEach((p) => c.fill(p));
    c.lineWidth = 6;
    greens.forEach((p) => {
      c.fill(p);
      c.stroke(p);
    });
    c.fill(hole.teePath);
  }, 6);
  const greenWide = mask((c) => greens.forEach((p) => c.fill(p)), 16);
  const teeWide = mask((c) => c.fill(hole.teePath), 20);
  const greenM = mask((c) => {
    c.lineWidth = 8;
    greens.forEach((p) => {
      c.fill(p);
      c.stroke(p);
    });
  }, 4);
  // the tee's hill: a broad mound under the tee box, as high as the hole asks for
  // (a tall one has a level shoulder behind it and to the sides, with room for people to stand and watch; in front it falls away, so you see over it)
  const lift = hole.teeHeight || 0;
  const broadTop = lift >= 3;
  const teeHill = mask((c) => {
    c.beginPath();
    if (broadTop) c.ellipse(hole.tee.x, hole.tee.y + 10, 25, 15, 0, 0, Math.PI * 2);
    else c.fill(hole.teePath);
    if (broadTop) c.fill();
  }, broadTop ? 13 : 16);
  let hillMax = 0;
  for (let i = 0; i < teeHill.length; i++) hillMax = Math.max(hillMax, teeHill[i]);
  const teeM = mask((c) => {
    c.lineWidth = 6;
    c.fill(hole.teePath);
    c.stroke(hole.teePath);
  }, 3);

  // Green surfaces: a tilted plane through the ground at the green's centre, matching the putting slope.
  const g = hole.green;
  const gn = natural(hole, g.cx, g.cy, s);
  // a green or tee with a pond nearby sits well clear of its water
  const clear = (base, x, y, extra) => {
    let v = base;
    for (const pd of ponds) {
      if ((pd.line ? pd.distAt(x, y) - pd.hw - 10 : Math.hypot(x - pd.cx, y - pd.cy) - pd.r) >= 70) continue;
      const bank = pd.world ? hole.waterLevel(x, y) - WATER_LEVEL : pd.bank;
      v = Math.max(v, bank + 1.2 + extra);
    }
    return v;
  };
  const gBase = clear(gn.roll * 0.25 + settle(gn.broad, g.cx, g.cy), g.cx, g.cy, 0);
  const sl = hole.slope || { x: 0, y: 0 };
  // Contours on the green: gentle crowns and swales on top of its overall tilt, so putts break
  // more than one way. Round the cup they ease off (cups are cut on flattish ground).
  const pin = hole.pin;
  // (gentle enough that the steepest putting slopes stay about where real greens' do: 4–5%)
  const busy = 0.65 * (hole.contour ?? 1);
  const { tier } = g;
  const [tc, ts] = [Math.cos((hole.seed % 7) * 0.14 - 0.42), Math.sin((hole.seed % 7) * 0.14 - 0.42)];
  const bumps = (x, y) => {
    let z = ((fbm(x / 8, y / 8, s + 77, 2) - 0.5) * 0.2 + (fbm(x / 15, y / 15, s + 91, 2) - 0.5) * 0.36) * busy;
    // (a shelf across the back of it; or a crown, falling away all round)
    if (tier) z += tier.rise * smooth(-3, 3, -((x - g.cx) * ts + (y - g.cy) * tc) - tier.at);
    if (hole.dome) z -= hole.dome * 0.45 * Math.min(1.6, (((x - g.cx) / g.rx) ** 2 + ((y - g.cy) / g.ry) ** 2)) ** 1.4;
    return z;
  };
  const e = 0.25;
  const bp0 = bumps(pin.x, pin.y);
  const bpx = (bumps(pin.x + e, pin.y) - bumps(pin.x - e, pin.y)) / (2 * e);
  const bpy = (bumps(pin.x, pin.y + e) - bumps(pin.x, pin.y - e)) / (2 * e);
  const contour = (x, y) => {
    const w = 1 - smooth(1.2, 4, Math.hypot(x - pin.x, y - pin.y));
    return bumps(x, y) - w * (bp0 + bpx * (x - pin.x) + bpy * (y - pin.y));
  };
  // each green (a range's target greens too) sits at the level of its own ground
  const gLift = hole.greenLift || 0;
  const greenBases = [{ cx: g.cx, cy: g.cy, base: gBase + gLift }];
  for (const tg of hole.targets || []) {
    const n = natural(hole, tg.cx, tg.cy, s);
    greenBases.push({ cx: tg.cx, cy: tg.cy, base: clear(n.roll * 0.25 + settle(n.broad, tg.cx, tg.cy), tg.cx, tg.cy, 0) + gLift });
  }
  const baseAt = (x, y) => {
    let best = greenBases[0];
    for (const b of greenBases) if (Math.hypot(x - b.cx, y - b.cy) < Math.hypot(x - best.cx, y - best.cy)) best = b;
    return best.base;
  };
  const greenZ = (x, y) => baseAt(x, y) - (sl.x * (x - g.cx) + sl.y * (y - g.cy)) * 0.06 + contour(x, y);
  /** Slope of the putting surface (height change per yard, map x and y). */
  const greenGrad = (x, y) => ({
    x: -sl.x * 0.06 + (contour(x + e, y) - contour(x - e, y)) / (2 * e),
    y: -sl.y * 0.06 + (contour(x, y + e) - contour(x, y - e)) / (2 * e),
  });
  const t = hole.tee;
  const tn = natural(hole, t.x, t.y, s);
  const tBase = clear(tn.roll * 0.25 + settle(tn.broad, t.x, t.y) + 0.4 + lift, t.x, t.y, lift);

  const field = new Float32Array(W * H);
  /** How far outside the green each spot is (yd, up to FAR). */
  const greenOut = (FAR, path = hole.greenPath) => {
    const out = new Float32Array(W * H).fill(FAR);
    const on = mask((c) => c.fill(path), 0);
    for (let k = 0; k < out.length; k++) if (on[k] > 0.5) out[k] = 0;
    const D = Math.SQRT2;
    const step = (k, q, d) => out[q] + d < out[k] && (out[k] = out[q] + d);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) for (const [o, d] of [[-1, 1], [-W, 1], [-W - 1, D], [-W + 1, D]]) step(y * W + x, y * W + x + o, d);
    for (let y = H - 2; y > 0; y--) for (let x = W - 2; x > 0; x--) for (const [o, d] of [[1, 1], [W, 1], [W + 1, D], [W - 1, D]]) step(y * W + x, y * W + x + o, d);
    // (the outermost row as the one inside it: left out, it'd stand there like a wall)
    for (let x = 0; x < W; x++) (out[x] = Math.min(FAR, out[W + x] + 1)), (out[(H - 1) * W + x] = Math.min(FAR, out[(H - 2) * W + x] + 1));
    for (let y = 0; y < H; y++) (out[y * W] = Math.min(FAR, out[y * W + 1] + 1)), (out[y * W + W - 1] = Math.min(FAR, out[y * W + W - 2] + 1));
    return out;
  };
  /**
   * On a hillside, the slope above a green is cut back to a bank that starts gently at its edge. (Left standing, the
   * smoothing below would build the ground up against it, right over the edge of the green.) Only ever cuts ground away.
   */
  const cutBack = () => {
    const FAR = hole.world ? 60 : 240;
    const out = greenOut(FAR);
    for (let k = 0; k < out.length; k++) {
      const d = out[k];
      if (d >= FAR) continue;
      const cap = greenZ(x0 + (k % W), y0 + Math.floor(k / W)) + (hole.world ? Math.max(0, d - 2) * 0.17 + Math.max(0, d - 9) * 0.17 : Math.max(0, d - 2) * 0.14 + Math.max(0, d - 14) * 0.12 + Math.max(0, d - 40) * 0.1);
      if (field[k] > cap) field[k] = cap;
    }
    if (hole.world) return;
    // (and the same round the tee)
    const back = greenOut(110, hole.teePath);
    for (let k = 0; k < back.length; k++) {
      if (back[k] >= 110) continue;
      const cap = tBase + Math.max(0, back[k] - 4) * 0.2 + Math.max(0, back[k] - 20) * 0.16;
      if (field[k] > cap) field[k] = cap;
    }
  };
  /**
   * A green cut into a hillside: level with it all round for a few yards of rough, then up. Behind it (away from the
   * tee) that's a ridge of rock, too steep to roll up; towards the tee, an easy bank. Only ever cuts ground away.
   */
  const carveShelf = () => {
    const { room, rock } = hole.shelf;
    const FAR = 40;
    const out = greenOut(FAR);
    const l = Math.hypot(g.cx - hole.tee.x, g.cy - hole.tee.y) || 1;
    const [fx, fy] = [(g.cx - hole.tee.x) / l, (g.cy - hole.tee.y) / l];
    for (let k = 0; k < out.length; k++) {
      const d = out[k];
      if (d >= FAR) continue;
      const x = x0 + (k % W);
      const y = y0 + Math.floor(k / W);
      const r = Math.hypot(x - g.cx, y - g.cy) || 1;
      const back = smooth(0.05, 0.42, ((x - g.cx) * fx + (y - g.cy) * fy) / r); // 1 behind the green, 0 in front of it
      const foot = room + (fbm(x / 7, y / 7, s + 131) - 0.5) * 5 * back;
      const past = Math.max(0, d - foot);
      const wall = past * rock * (0.75 + 0.5 * fbm(x / 3.5, y / 3.5, s + 137));
      const bank = Math.max(0, d - 3) * 0.3;
      const cap = greenZ(x, y) + Math.min(d, foot) * 0.03 + bank + (wall - bank) * back;
      if (field[k] > cap) field[k] = cap;
    }
  };
  const pondHold = new Float32Array(W * H);
  const cliffs = new Float32Array(W * H); // the property's cliffs and sea: left just as they are
  for (let j = 0; j < H; j++) {
    const y = y0 + j;
    for (let i = 0; i < W; i++) {
      const x = x0 + i;
      const k = j * W + i;
      let rd = Infinity;
      for (const pd of ponds) if (pd.distAt) rd = Math.min(rd, pd.distAt(x, y));
      const { roll, hills, broad, wild, cliff } = natural(hole, x, y, s, rd);
      cliffs[k] = cliff;
      const near = 1 - smooth(0, 0.35, waterWide[k]);
      const flat = play[k];
      // mounds rise through the rough as you get further from the line of play
      const d = distToPolyline(x, y, hole.centerline);
      const rough = smooth(hole.clear * 0.55, hole.clear + 35, d);
      const mounds = rough * (fbm(x / 20, y / 20, s + 9) * 5.5 + fbm(x / 45, y / 45, s + 23) * 4) * (hole.relief?.mounds ?? 1) * (hole.world ? 0.55 * wild : 1);
      // along the line of play the ground only undulates gently, so greens and hazards stay in view
      const rollAmt = (0.22 + 0.78 * rough) * (1 - 0.6 * flat);
      const pz = pondAt(x, y);
      let z = (roll * rollAmt + mounds * (1 - flat)) * near + hills + (pz.pd ? broad + (pz.bank - broad) * pz.w : broad);
      if (lift && hillMax > 0) z += lift * smooth(0, broadTop ? 0.72 : 1, teeHill[k] / hillMax);
      // greens: tilt down the slope (downhill is along the slope vector)
      // greens and tees: first a broad bank up (or down) to their level, so a raised one has a
      // grassy slope round it rather than a sheer edge; then the surface itself, exactly
      const gz = greenWide[k] > 0 ? greenZ(x, y) : 0;
      z += (gz - z) * 0.9 * smooth(0.03, 0.55, greenWide[k]);
      z += (tBase - z) * smooth(0.02, 0.5, teeWide[k]);
      z += (gz - z) * smooth(0.15, 0.85, greenM[k]);
      z += (tBase - z) * smooth(0.2, 0.9, teeM[k]);
      // round a pond nothing dips below the bank, so the water never spills onto dry ground
      // (each pond holds up the ground within its reach to its own bank, sharing where two meet)
      if (pz.pd) {
        for (const pd of still) {
          const d = pondOut(pd, x, y);
          const w = 1 - smooth(0, 35, d);
          if (w <= 0) continue;
          // a higher pond doesn't hold up the ground in a lower pond's hollow
          let other = 0;
          for (const q of still) if (q !== pd) other = Math.max(other, Math.exp(-pondOut(q, x, y) / 5));
          const share = Math.min(1, Math.exp(-d / 5) / Math.max(1e-6, other));
          z += (Math.max(z, pd.level - (pd.drop ?? WATER_LEVEL)) - z) * smooth(0, 0.35, w) * share;
        }
      }
      pondHold[k] = pz.pd ? smooth(0, 0.35, pz.w) : 0;
      field[k] = z;
    }
  }
  // Smooth what you play from: sand traps sit nearly level and fairways lose any sharp kinks.
  // (Greens and tee boxes stay exactly as built: the putting physics reads the greens.)
  const soft = blur(field.slice(), W, H, 6);
  for (let k = 0; k < field.length; k++) {
    const keep = Math.max(smooth(0.1, 0.8, greenM[k]), smooth(0.2, 0.9, teeM[k]));
    const f = Math.max(0.92 * smooth(0, 0.7, sandWide[k]), 0.6 * play[k]) * (1 - keep) * (1 - pondHold[k]);
    field[k] = field[k] + (soft[k] - field[k]) * f;
  }
  // What you play to can be seen from where you play: no crest stands in the way, from the tee to where a drive comes down (or a short
  // hole's green), nor on the way in to the green. Only ever cuts ground away.
  if (!hole.world && !hole.range) {
    const cl = hole.centerline;
    const along = [0];
    for (let i = 1; i < cl.length; i++) along.push(along[i - 1] + Math.hypot(cl[i][0] - cl[i - 1][0], cl[i][1] - cl[i - 1][1]));
    const L = along[along.length - 1];
    const spot = (d) => {
      let i = 1;
      while (i < cl.length - 1 && along[i] < d) i++;
      const u = Math.max(0, Math.min(1, (d - along[i - 1]) / (along[i] - along[i - 1] || 1)));
      return [cl[i - 1][0] + (cl[i][0] - cl[i - 1][0]) * u, cl[i - 1][1] + (cl[i][1] - cl[i - 1][1]) * u];
    };
    const at = ([x, y]) => field[Math.max(0, Math.min(H - 1, Math.round(y - y0))) * W + Math.max(0, Math.min(W - 1, Math.round(x - x0)))];
    const see = ([ax, ay], za, [bx, by], zb) => {
      const l = Math.hypot(bx - ax, by - ay) || 1;
      const [ux, uy] = [(bx - ax) / l, (by - ay) / l];
      const wide = 52;
      for (let y = Math.max(0, Math.floor(Math.min(ay, by) - wide - y0)); y < Math.min(H, Math.max(ay, by) + wide - y0); y++)
        for (let x = Math.max(0, Math.floor(Math.min(ax, bx) - wide - x0)); x < Math.min(W, Math.max(ax, bx) + wide - x0); x++) {
          const [dx, dy] = [x + x0 - ax, y + y0 - ay];
          const s = dx * ux + dy * uy;
          if (s <= 4 || s >= l) continue;
          const off = Math.abs(dy * ux - dx * uy);
          if (off >= wide) continue;
          const k = y * W + x;
          const cap = za + ((zb - za) * s) / l + Math.max(0, off - 18) ** 1.4 * 0.09;
          if (field[k] > cap) field[k] = cap;
        }
    };
    const gc = [g.cx, g.cy];
    const gz = greenZ(g.cx, g.cy);
    const tc2 = [t.x, t.y];
    if (hole.par === 3 || L < 250) see(tc2, tBase + 0.2, gc, gz - 0.25);
    else {
      const land = spot(Math.min(240, L - 60));
      see(tc2, tBase + 0.5, land, at(land) + 0.3);
      const from = spot(L - Math.min(150, L - 200));
      see(from, at(from) + 0.9, gc, gz - 0.25);
    }
  }
  if (!hole.shelf) cutBack();
  // No cliffs: wherever ground drops away steeper than it should (about 17° on fairways, 27° in the
  // rough), build the low side up into a bank. Greens, tees and pond beds stay as they are.
  {
    const pre = field.slice();
    const maxS = new Float32Array(W * H);
    for (let k = 0; k < maxS.length; k++) {
      const fixed = greenM[k] > 0.9 || teeM[k] > 0.92 || water[k] > 0.05 || (inside && inside[k] > 0.02) || cliffs[k] > 0.02;
      let sk = sandWide[k] > 0.2 ? 0.2 : 0.3 + 0.2 * smooth(0.2, 0.7, 1 - play[k]);
      // gentler banks round greens and tees, so you can chip or walk up them
      sk = Math.min(sk, 0.4 - 0.2 * Math.max(greenM[k], teeM[k]));
      maxS[k] = fixed ? -1 : sk;
    }
    const D = Math.SQRT2;
    const fwd = [[-1, 0, 1], [0, -1, 1], [-1, -1, D], [1, -1, D]];
    const bwd = [[1, 0, 1], [0, 1, 1], [1, 1, D], [-1, 1, D]];
    const sweep = (nb, y0s, y1s, dy, x0s, x1s, dx) => {
      for (let y = y0s; y !== y1s; y += dy) {
        for (let x = x0s; x !== x1s; x += dx) {
          const k = y * W + x;
          const sk = maxS[k];
          if (sk < 0) continue;
          let z = field[k];
          for (const [ox, oy, d] of nb) {
            const nx = x + ox;
            const ny = y + oy;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
            const v = field[ny * W + nx] - sk * d;
            if (v > z) z = v;
          }
          field[k] = z;
        }
      }
    };
    for (let it = 0; it < 2; it++) {
      sweep(fwd, 0, H, 1, 0, W, 1);
      sweep(bwd, H - 1, -1, -1, W - 1, -1, -1);
    }
    // The banks it builds are straight ramps with sharp creases, which the sun picks out as hard-edged
    // dark patches: round them off (only where it built something, and never on a green or tee).
    const built = new Float32Array(W * H);
    for (let k = 0; k < built.length; k++) built[k] = maxS[k] < 0 ? 0 : smooth(0.01, 0.4, field[k] - pre[k]);
    const near = blur(built, W, H, 4);
    for (let pass = 0; pass < 2; pass++) {
      const sm = blur(field.slice(), W, H, 3);
      for (let k = 0; k < field.length; k++) {
        if (maxS[k] < 0) continue;
        const w = Math.min(1, near[k] * 3) * (1 - smooth(0.3, 0.9, Math.max(greenM[k], teeM[k])));
        field[k] += (sm[k] - field[k]) * w;
      }
    }
  }
  if (hole.shelf) carveShelf();
  // Bunkers face the shot: each tilts up towards the green (a fairway bunker: away from the tee), so from
  // the fairway you see a face of sand rising to a raised turf lip, and the near side is low and open.
  const face = new Float32Array(field.length).fill(-2);
  for (const b of hole.bunkers || []) {
    const g = hole.green;
    const toGreen = g && Math.hypot(g.cx - b.cx, g.cy - b.cy) < 45;
    const ax = toGreen ? g.cx : hole.tee.x;
    const ay = toGreen ? g.cy : hole.tee.y;
    const l = Math.hypot(ax - b.cx, ay - b.cy) || 1;
    const fx = toGreen ? (ax - b.cx) / l : (b.cx - ax) / l;
    const fy = toGreen ? (ay - b.cy) / l : (b.cy - ay) / l;
    const R = Math.max(b.rx, b.ry) * 1.45 + 4;
    for (let y = Math.floor(b.cy - R); y <= b.cy + R; y++) {
      for (let x = Math.floor(b.cx - R); x <= b.cx + R; x++) {
        const i = x - x0;
        const j = y - y0;
        if (i < 0 || j < 0 || i >= W || j >= H) continue;
        const k = j * W + i;
        if (sandWide[k] <= 0) continue;
        const u = ((x - b.cx) * fx + (y - b.cy) * fy) / (Math.max(b.rx, b.ry) * 1.3);
        face[k] = Math.max(face[k], Math.max(-1.2, Math.min(1.2, u)));
      }
    }
  }
  for (let k = 0; k < field.length; k++) {
    // bunkers: dug in, with a lip of turf round them; where a bunker faces the shot, the far side's sand
    // climbs into a face and its lip stands up higher
    const u = face[k];
    const fc = u > -1.5 ? smooth(-0.1, 1.05, u) : 0;
    const sd = smooth(0, 1, sand[k]);
    field[k] += sandWide[k] * (0.2 + 0.85 * fc) - sd * (1.2 - 1.1 * fc);
    // ponds: the bank meets the water level right on the painted water line
    field[k] -= 1.5 * smooth(0.25, 1, water[k]);
  }

  /** The ground as it's drawn: level right across a walled pond (what's over the water is cut away, see view3d's ground). */
  const lie = (x, y) => {
    const fx = x - x0;
    const fy = y - y0;
    if (fx < 0 || fy < 0 || fx > W - 1 || fy > H - 1) {
      // beyond the shaped ground: the land as it lies (falling to a river that runs out through it)
      if (hole.world) {
        const n = natural(hole, x, y, s);
        return n.roll + n.broad;
      }
      let rd = Infinity;
      let broad = null;
      for (const pd of ponds) {
        if (!pd.line) continue;
        const d = distToPolyline(x, y, pd.line);
        rd = Math.min(rd, d);
        const wgt = 1 - smooth(0, 35, Math.max(0, d - (pd.hw * 1.15 + 8)));
        if (wgt > 0) broad = { pd, wgt };
      }
      const n = natural(hole, x, y, s, rd);
      const b = broad ? n.broad + (broad.pd.bank - n.broad) * broad.wgt : n.broad;
      return n.roll + n.hills + b;
    }
    const i = Math.min(W - 2, Math.floor(fx));
    const j = Math.min(H - 2, Math.floor(fy));
    const u = fx - i;
    const v = fy - j;
    const k = j * W + i;
    const a = field[k] + (field[k + 1] - field[k]) * u;
    const b = field[k + W] + (field[k + W + 1] - field[k + W]) * u;
    return a + (b - a) * v;
  };
  // (a building stands on ground that was levelled for it, easing back to the hill all round: 1 on the level, 0 well clear of it)
  const site = hole.landmark;
  const levelled = (x, y) => {
    const [dx, dy] = [x - site.x, y - site.y];
    const [c, sn] = [Math.cos(site.facing), Math.sin(site.facing)];
    const a = Math.max(0, Math.abs(dx * c - dy * sn) - site.r - 12);
    const f = dx * sn + dy * c;
    const b = Math.max(0, f > 0 ? f - 29 : -f - 13);
    return 1 - smooth(0, 32, Math.hypot(a, b));
  };
  let pad = 0;
  if (site) {
    const at = [];
    for (let u = -1; u <= 1; u += 0.5) for (const v of [-8, 4, 16]) at.push(lie(site.x + u * site.r * Math.cos(site.facing) + v * Math.sin(site.facing), site.y - u * site.r * Math.sin(site.facing) + v * Math.cos(site.facing)));
    // (and no higher over the green than lets you see all of it from there)
    pad = Math.min(at.sort((p, q) => p - q)[Math.floor(at.length * 0.3)], lie(hole.green.cx, hole.green.cy) + 8); // (cut into the hill more than built out from it)
  }
  const meshAt = !site
    ? lie
    : (x, y) => {
        const h = lie(x, y);
        const k = Math.abs(x - site.x) + Math.abs(y - site.y) < 150 ? levelled(x, y) : 0;
        return h + (pad - h) * k;
      };
  /** The ground: in a walled pond, its bed. */
  const heightAt = !inside
    ? meshAt
    : (x, y) => {
        const i = Math.round(x - x0);
        const j = Math.round(y - y0);
        return meshAt(x, y) - (i >= 0 && j >= 0 && i < W && j < H && inside[j * W + i] > 0.5 ? 2.6 : 0);
      };
  // the water surface of the pond at a spot (null away from any pond)
  const waterLevelAt = (x, y) => {
    let best = null;
    let dBest = Infinity;
    for (const pd of ponds) {
      const d = pondOut(pd, x, y);
      if (d < dBest) {
        dBest = d;
        best = pd;
      }
    }
    if (best && dBest < 1) return best.world ? hole.waterLevel(x, y) : best.level;
    // the sea
    if (hole.world && hole.coastDist(x, y) < 2) return 0;
    return null; // null: no water here
  };
  // the ground's rise per yard (map x, y) anywhere: what the ball feels rolling off the green
  const groundGrad = (x, y) => {
    const e = 0.6;
    return { x: (heightAt(x + e, y) - heightAt(x - e, y)) / (2 * e), y: (heightAt(x, y + e) - heightAt(x, y - e)) / (2 * e) };
  };
  hole.terrain = { lawn: site ? levelled : null, heightAt, meshAt, greenGrad, groundGrad, pondOut, field, x0, y0, W, H, ponds: ponds.map((pd) => ({ ...pd })), waterLevelAt };
  return hole.terrain;
}
