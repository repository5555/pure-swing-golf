// Turn the full-size downloads in assets/raw (git-ignored) into small, phone-friendly files the game
// ships: photo skies as JPEGs (just the sky half) plus where each sky's sun is, and the grass and sand
// photos as tiling "detail" maps that add real texture over the painted course.
// Usage: node tools/prep-assets.mjs          (needs the dev-only jpeg-js package: npm install)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import jpeg from 'jpeg-js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(root, 'assets/raw');
const OUT = path.join(root, 'assets');

// ---------- Radiance .hdr reader ----------
function readHDR(file) {
  const buf = fs.readFileSync(file);
  let pos = 0;
  const line = () => {
    let s = '';
    while (buf[pos] !== 0x0a) s += String.fromCharCode(buf[pos++]);
    pos++;
    return s;
  };
  if (!line().startsWith('#?')) throw new Error('not a Radiance file: ' + file);
  while (line() !== '');
  const m = /-Y (\d+) \+X (\d+)/.exec(line());
  const H = +m[1];
  const W = +m[2];
  const px = new Float32Array(W * H * 3);
  const scan = new Uint8Array(W * 4);
  for (let y = 0; y < H; y++) {
    if (buf[pos] !== 2 || buf[pos + 1] !== 2) throw new Error('only run-length scanlines are supported');
    pos += 4;
    for (let ch = 0; ch < 4; ch++) {
      let x = 0;
      while (x < W) {
        let n = buf[pos++];
        if (n > 128) {
          n -= 128;
          const v = buf[pos++];
          for (let i = 0; i < n; i++) scan[(x++) * 4 + ch] = v;
        } else for (let i = 0; i < n; i++) scan[(x++) * 4 + ch] = buf[pos++];
      }
    }
    for (let x = 0; x < W; x++) {
      const e = scan[x * 4 + 3];
      const f = e ? Math.pow(2, e - 136) : 0;
      const o = (y * W + x) * 3;
      px[o] = (scan[x * 4] + 0.5) * f;
      px[o + 1] = (scan[x * 4 + 1] + 0.5) * f;
      px[o + 2] = (scan[x * 4 + 2] + 0.5) * f;
    }
  }
  return { W, H, px };
}

const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const aces = (x) => Math.min(1, Math.max(0, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)));
const srgb = (x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055);

// ---------- skies ----------
// el: how far below the horizon the saved image runs (degrees) — the course and hills hide the rest.
const SKY_LOW = 6;
function prepSky(id, name, opts = {}) {
  const file = path.join(RAW, 'skies', id, `${id}_4k.hdr`);
  const { W, H, px } = readHDR(file);
  const elOf = (y) => 90 - ((y + 0.5) / H) * 180;
  // the sun: the brightest spot (on a blurred-down copy so one hot pixel can't win)
  let best = 0;
  let sx = 0;
  let sy = 0;
  for (let y = 0; y < H / 2; y += 2)
    for (let x = 0; x < W; x += 2) {
      const o = (y * W + x) * 3;
      const L = lum(px[o], px[o + 1], px[o + 2]);
      if (L > best) (best = L), (sx = x), (sy = y);
    }
  const sunU = (sx + 0.5) / W;
  const sunEl = elOf(sy);
  // exposure: the open sky (10–60° up, away from the sun) lands at a pleasant mid brightness
  let sum = 0;
  let n = 0;
  for (let y = 0; y < H / 2; y += 4) {
    const el = elOf(y);
    if (el < 10 || el > 60) continue;
    for (let x = 0; x < W; x += 4) {
      const du = Math.min(Math.abs(x / W - sunU), 1 - Math.abs(x / W - sunU));
      if (du < 0.08 && Math.abs(el - sunEl) < 25) continue;
      const o = (y * W + x) * 3;
      sum += lum(px[o], px[o + 1], px[o + 2]);
      n++;
    }
  }
  const exposure = (opts.target ?? 0.42) / (sum / n);
  const rows = Math.round(H * (0.5 + SKY_LOW / 180));
  const outW = opts.width ?? W;
  const sc = W / outW;
  const outH = Math.round(rows / sc);
  const data = Buffer.alloc(outW * outH * 4);
  const ring = (lo, hi) => {
    const c = [0, 0, 0];
    let k = 0;
    for (let y = 0; y < outH; y++) {
      const el = elOf(y * sc);
      if (el < lo || el > hi) continue;
      for (let x = 0; x < outW; x++) {
        const o = (y * outW + x) * 4;
        c[0] += data[o];
        c[1] += data[o + 1];
        c[2] += data[o + 2];
        k++;
      }
    }
    return '#' + c.map((v) => Math.round(v / k).toString(16).padStart(2, '0')).join('');
  };
  for (let y = 0; y < outH; y++)
    for (let x = 0; x < outW; x++) {
      // box-average the source pixels that fall in this output pixel
      const r = [0, 0, 0];
      let k = 0;
      for (let yy = Math.floor(y * sc); yy < Math.min(H, Math.floor((y + 1) * sc)); yy++)
        for (let xx = Math.floor(x * sc); xx < Math.min(W, Math.floor((x + 1) * sc)); xx++) {
          const o = (yy * W + xx) * 3;
          r[0] += px[o];
          r[1] += px[o + 1];
          r[2] += px[o + 2];
          k++;
        }
      const o = (y * outW + x) * 4;
      for (let c = 0; c < 3; c++) data[o + c] = Math.round(255 * srgb(aces((r[c] / k) * exposure)));
      data[o + 3] = 255;
    }
  fs.mkdirSync(path.join(OUT, 'sky'), { recursive: true });
  const jpg = jpeg.encode({ data, width: outW, height: outH }, opts.quality ?? 84).data;
  fs.writeFileSync(path.join(OUT, 'sky', `${name}.jpg`), jpg);
  const info = {
    file: `assets/sky/${name}.jpg`,
    sunU: +sunU.toFixed(4), // where the sun sits across the photo (0–1)
    sunEl: +sunEl.toFixed(1), // and how high (degrees)
    low: SKY_LOW,
    horizon: ring(0, 4),
    low10: ring(4, 14),
    top: ring(55, 80),
  };
  console.log(`${name}: ${outW}x${outH}, ${(jpg.length / 1024).toFixed(0)} KB, sun ${sunEl.toFixed(1)}° up at u=${sunU.toFixed(3)}, horizon ${info.horizon}, top ${info.top}`);
  return info;
}

// ---------- grass and sand detail ----------
// The painted course keeps its colours, fairway shapes and mowing stripes; these only carry the light
// and dark of real blades. Each photo is turned to brightness, its broad blotches taken out (so the
// tiling doesn't show), and centred on mid-grey: 128 = leave the paint as it is.
function readJPG(file) {
  return jpeg.decode(fs.readFileSync(file), { useTArray: true, formatAsRGBA: true });
}
function detailChannel(file, size, contrast = 1) {
  const img = readJPG(file);
  const sc = img.width / size;
  const L = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let s = 0;
      let k = 0;
      for (let yy = Math.floor(y * sc); yy < Math.floor((y + 1) * sc); yy++)
        for (let xx = Math.floor(x * sc); xx < Math.floor((x + 1) * sc); xx++) {
          const o = (yy * img.width + xx) * 4;
          s += lum(img.data[o], img.data[o + 1], img.data[o + 2]);
          k++;
        }
      L[y * size + x] = s / k;
    }
  // broad average (wrapping box blur, three passes ≈ gaussian) to divide out
  const r = Math.round(size / 10);
  let B = L.slice();
  for (let pass = 0; pass < 3; pass++)
    for (const horiz of [true, false]) {
      const nb = new Float32Array(size * size);
      for (let a = 0; a < size; a++) {
        let s = 0;
        for (let i = -r; i <= r; i++) s += horiz ? B[a * size + ((i + size) % size)] : B[((i + size) % size) * size + a];
        for (let b = 0; b < size; b++) {
          if (horiz) nb[a * size + b] = s / (2 * r + 1);
          else nb[b * size + a] = s / (2 * r + 1);
          const add = (b + r + 1) % size;
          const sub = (b - r + size) % size;
          s += horiz ? B[a * size + add] - B[a * size + sub] : B[add * size + a] - B[sub * size + a];
        }
      }
      B = nb;
    }
  const out = new Uint8Array(size * size);
  for (let i = 0; i < L.length; i++) out[i] = Math.max(0, Math.min(255, Math.round(128 + (L[i] / B[i] - 1) * 128 * contrast)));
  return out;
}
function prepDetail(name, channels, size) {
  const data = Buffer.alloc(size * size * 4);
  channels.forEach((ch, c) => ch && ch.forEach((v, i) => (data[i * 4 + c] = v)));
  for (let i = 0; i < size * size; i++) {
    for (let c = channels.length; c < 3; c++) data[i * 4 + c] = 128;
    data[i * 4 + 3] = 255;
  }
  fs.mkdirSync(path.join(OUT, 'ground'), { recursive: true });
  const jpg = jpeg.encode({ data, width: size, height: size }, 88).data;
  fs.writeFileSync(path.join(OUT, 'ground', `${name}.jpg`), jpg);
  console.log(`${name}: ${size}x${size}, ${(jpg.length / 1024).toFixed(0)} KB`);
}

const tex = (id) => path.join(RAW, 'textures', id, `${id}_1K-JPG_Color.jpg`);

/** Wrapping box blur of one float channel (three passes ≈ gaussian). */
function blurWrap(src, size, r) {
  let B = src.slice();
  for (let pass = 0; pass < 3; pass++)
    for (const horiz of [true, false]) {
      const nb = new Float32Array(size * size);
      for (let a = 0; a < size; a++) {
        let s = 0;
        for (let i = -r; i <= r; i++) s += horiz ? B[a * size + ((i + size) % size)] : B[((i + size) % size) * size + a];
        for (let b = 0; b < size; b++) {
          if (horiz) nb[a * size + b] = s / (2 * r + 1);
          else nb[b * size + a] = s / (2 * r + 1);
          const add = (b + r + 1) % size;
          const sub = (b - r + size) % size;
          s += horiz ? B[a * size + add] - B[a * size + sub] : B[add * size + a] - B[sub * size + a];
        }
      }
      B = nb;
    }
  return B;
}

/**
 * Real grass for the 3D ground: the photo's colour as a ratio to its own local average (so the course
 * map still decides the overall colour of each surface, and the photo's broad blotches, which would show
 * the tiling, are taken out), stored as half that ratio in plain (linear) values: 128 = the paint as it
 * is, darker gaps below, bright yellow tips above. And its surface bumps (normal map), for the light.
 */
/** Halve an RGBA image (2×2 average): the game camera never sees finer than half the photos' detail. */
function halve(img) {
  const W = img.width / 2;
  const data = Buffer.alloc(W * W * 4);
  for (let y = 0; y < W; y++)
    for (let x = 0; x < W; x++)
      for (let c = 0; c < 4; c++) {
        const at = (yy, xx) => img.data[((2 * y + yy) * img.width + 2 * x + xx) * 4 + c];
        data[(y * W + x) * 4 + c] = (at(0, 0) + at(0, 1) + at(1, 0) + at(1, 1) + 2) >> 2;
      }
  return { width: W, height: W, data };
}
function prepPhoto(id, name) {
  const img = halve(readJPG(tex(id)));
  const size = img.width;
  const lin = (v) => Math.pow((v / 255 + 0.055) / 1.055, 2.4);
  const out = Buffer.alloc(size * size * 4);
  const ratio = [];
  for (let c = 0; c < 4; c++) {
    // channels R, G, B, then brightness
    const L = new Float32Array(size * size);
    for (let i = 0; i < size * size; i++) {
      const [r, g, b] = [0, 1, 2].map((k) => lin(img.data[i * 4 + k]));
      L[i] = c < 3 ? [r, g, b][c] : 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
    const B = blurWrap(L, size, Math.round(size / 12));
    ratio.push(L.map((v, i) => v / Math.max(B[i], 1e-4)));
  }
  // each channel's change kept near the brightness change: grass has so little blue that its own ratio
  // is mostly noise (it came out as purple sparkles)
  for (let i = 0; i < size * size; i++) {
    const Lr = ratio[3][i];
    for (let c = 0; c < 3; c++) {
      const rc = Math.min(Lr * 1.35, Math.max(Lr * 0.75, ratio[c][i]));
      const v = Lr + (rc - Lr) * (c === 2 ? 0.3 : 0.8);
      out[i * 4 + c] = Math.max(0, Math.min(255, Math.round(v * 0.5 * 255)));
    }
  }
  for (let i = 0; i < size * size; i++) out[i * 4 + 3] = 255;
  fs.mkdirSync(path.join(OUT, 'ground'), { recursive: true });
  const cj = jpeg.encode({ data: out, width: size, height: size }, 86).data;
  fs.writeFileSync(path.join(OUT, 'ground', `${name}_c.jpg`), cj);
  const nrm = halve(readJPG(path.join(RAW, 'textures', id, `${id}_1K-JPG_NormalGL.jpg`)));
  const nj = jpeg.encode({ data: Buffer.from(nrm.data), width: nrm.width, height: nrm.height }, 84).data;
  fs.writeFileSync(path.join(OUT, 'ground', `${name}_n.jpg`), nj);
  console.log(`${name}: ${size}x${size}, colour ${(cj.length / 1024).toFixed(0)} KB, bumps ${(nj.length / 1024).toFixed(0)} KB`);
}
const skies = {
  midday: prepSky('kloofendal_48d_partly_cloudy_puresky', 'midday'),
  clear: prepSky('kloofendal_43d_clear_puresky', 'clear'),
  morning: prepSky('rustig_koppie_puresky', 'morning'),
  evening: prepSky('kloppenheim_06_puresky', 'evening', { target: 0.36 }),
  overcast: prepSky('kloofendal_overcast_puresky', 'overcast', { target: 0.5 }),
};
// R: short grass (fairway, green, tee)  G: rough  B: thick rough
prepDetail('grass', [detailChannel(tex('Grass005'), 512), detailChannel(tex('Grass006'), 512), detailChannel(tex('Grass004'), 512)], 512);
prepDetail('sand', [detailChannel(tex('Ground093C'), 256, 1.2)], 256);
prepPhoto('Grass005', 'lawn'); // fairway, tee, fringe and (finer) green
prepPhoto('Grass004', 'rough');

// ---------- trees (EZ-Tree's bark and leaf textures) ----------
// Leaf cards are already compact palette PNGs with transparency, so they're copied as they are; bark
// photos are halved to 512 px (they're only seen on trunks and limbs).
{
  const src = path.join(RAW, 'trees/ez-tree/package/src/lib/assets');
  const dir = path.join(OUT, 'trees');
  fs.mkdirSync(dir, { recursive: true });
  for (const leaf of ['oak', 'ash', 'aspen', 'pine']) fs.copyFileSync(path.join(src, 'leaves', `${leaf}_color.png`), path.join(dir, `${leaf}_leaves.png`));
  for (const bark of ['oak', 'birch', 'pine']) {
    const img = readJPG(path.join(src, 'bark', `${bark}_color_1k.jpg`));
    const W = img.width / 2;
    const H = img.height / 2;
    const data = Buffer.alloc(W * H * 4);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        for (let c = 0; c < 4; c++) {
          const at = (yy, xx) => img.data[((2 * y + yy) * img.width + 2 * x + xx) * 4 + c];
          data[(y * W + x) * 4 + c] = (at(0, 0) + at(0, 1) + at(1, 0) + at(1, 1) + 2) >> 2;
        }
    fs.writeFileSync(path.join(dir, `${bark}_bark.jpg`), jpeg.encode({ data, width: W, height: H }, 85).data);
  }
  const kb = fs.readdirSync(dir).reduce((s, f) => s + fs.statSync(path.join(dir, f)).size, 0) / 1024;
  console.log(`trees: ${fs.readdirSync(dir).length} textures, ${kb.toFixed(0)} KB`);
}

fs.writeFileSync(
  path.join(root, 'src', 'skies.js'),
  `// Made by tools/prep-assets.mjs from the photo skies (Poly Haven, CC0). Don't edit by hand.\n` +
    `// sunU/sunEl: where the sun is in the photo; low: degrees below the horizon the image runs;\n` +
    `// horizon/low10/top: the photo's average colour at the horizon, a little above it, and high up.\n` +
    `export const SKIES = ${JSON.stringify(skies, null, 2)};\n`
);
console.log('wrote src/skies.js');
