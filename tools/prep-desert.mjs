// Turn a Poly Haven desert-floor photo (assets/raw/desert, git-ignored, CC0) into the small tiling detail the game ships:
//   assets/ground/desert.jpg: its light and dark only (128 = leave the ground's own colour as it is), broad blotches taken out.
// Usage: node tools/prep-desert.mjs     (needs the dev-only jpeg-js package: npm install)
import fs from 'node:fs';
import jpeg from 'jpeg-js';

const S = 512;
const img = jpeg.decode(fs.readFileSync('assets/raw/desert/sandy_gravel_02_diff_1k.jpg'), { useTArray: true });
const k = img.width / S;
const L = new Float32Array(S * S);
for (let y = 0; y < S; y++)
  for (let x = 0; x < S; x++) {
    let s = 0;
    for (let b = 0; b < k; b++) for (let a = 0; a < k; a++) {
      const o = ((y * k + b) * img.width + x * k + a) * 4;
      s += 0.21 * img.data[o] + 0.72 * img.data[o + 1] + 0.07 * img.data[o + 2];
    }
    L[y * S + x] = s / k / k;
  }
let B = L;
const r = 26;
for (let pass = 0; pass < 3; pass++)
  for (const across of [true, false]) {
    const n = new Float32Array(S * S);
    for (let a = 0; a < S; a++) for (let b = 0; b < S; b++) {
      let s = 0;
      for (let i = -r; i <= r; i++) {
        const q = (b + i + S) % S;
        s += across ? B[a * S + q] : B[q * S + a];
      }
      n[across ? a * S + b : b * S + a] = s / (2 * r + 1);
    }
    B = n;
  }
const out = Buffer.alloc(S * S * 4, 255);
for (let i = 0; i < S * S; i++) out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = Math.max(0, Math.min(255, 128 + (L[i] / B[i] - 1) * 128 * 2.2));
fs.writeFileSync('assets/ground/desert.jpg', jpeg.encode({ data: out, width: S, height: S }, 78).data);
