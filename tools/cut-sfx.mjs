// Cuts the game's sound effects out of the downloaded recordings (CC0, from Freesound; see
// assets/sfx/CREDITS.md), at MP3 frame boundaries, so nothing is re-encoded.
// Sources are kept locally in devtest/sfxraw (not published). Run: node tools/cut-sfx.mjs
import fs from 'node:fs';
import path from 'node:path';

const SRC = 'devtest/sfxraw';
const OUT = 'assets/sfx';
const PRE = 0.08; // seconds kept before each cut (the first frames of a cut can decode roughly)

// name: [source file, from s, to s]
const CUTS = {
  driver1: ['593483', 0.62, 1.25],
  driver2: ['655867', 0.85, 1.6],
  driver3: ['620196', 1.0, 1.8],
  driver4: ['75212', 0, 0.67],
  driver5: ['75206', 0, 0.56],
  iron1: ['21877', 0.96, 1.4],
  iron3: ['622415', 3.88, 4.3],
  iron4: ['622415', 0.69, 1.1],
  iron5: ['75203', 0, 0.45],
  iron6: ['75204', 0, 0.18],
  iron7: ['75205', 0, 0.28],
  iron8: ['75218', 0, 0.36],
  fat1: ['402994', 0.86, 1.4],
  fat2: ['402994', 3.66, 4.2],
  fat3: ['402994', 7.38, 7.9],
  fat4: ['75214', 0, 0.19],
  fat5: ['75210', 0, 0.27],
  thin1: ['622415', 2.36, 2.8],
  thin2: ['622415', 7.41, 7.85],
  putt1: ['408260', 1.1, 1.6],
  putt2: ['408260', 6.05, 6.55],
  putt3: ['408260', 9.7, 10.2],
  putt4: ['119451', 0.5, 1.2],
  cup1: ['593482', 0.98, 1.75],
  cup2: ['593482', 9.78, 10.55],
  applause1: ['479967_lq', 1.0, 5.4],
  applause2: ['479967_lq', 8.6, 14.8],
  birds: ['456122_lq', 0, 21.2],
  leaves: ['751473_lq', 34, 66],
  wind: ['438886_lq', 3, 26],
};

const BR1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const BR2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
const SR = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

/** The MP3's frames: [{ at, len, t }] (t = start time in s). Skips an ID3 tag and the Xing/Info frame. */
function frames(buf) {
  let i = 0;
  if (buf.toString('latin1', 0, 3) === 'ID3') i = 10 + ((buf[6] << 21) | (buf[7] << 14) | (buf[8] << 7) | buf[9]);
  const out = [];
  let t = 0;
  while (i + 4 <= buf.length) {
    const h = buf.readUInt32BE(i);
    if ((h >>> 21) !== 0x7ff) {
      i++;
      continue;
    }
    const ver = (h >>> 19) & 3;
    const layer = (h >>> 17) & 3;
    const bri = (h >>> 12) & 15;
    const sri = (h >>> 10) & 3;
    const pad = (h >>> 9) & 1;
    if (ver === 1 || layer !== 1 || bri === 0 || bri === 15 || sri === 3) {
      i++;
      continue;
    }
    const sr = SR[ver][sri];
    const br = (ver === 3 ? BR1 : BR2)[bri] * 1000;
    const len = Math.floor(((ver === 3 ? 144 : 72) * br) / sr) + pad;
    const spf = ver === 3 ? 1152 : 576;
    const body = buf.toString('latin1', i + 4, i + 40);
    if (!(out.length === 0 && (body.includes('Xing') || body.includes('Info')))) out.push({ at: i, len, t });
    t += spf / sr;
    i += len;
  }
  return out;
}

fs.mkdirSync(OUT, { recursive: true });
let total = 0;
for (const [name, [src, from, to]] of Object.entries(CUTS)) {
  const buf = fs.readFileSync(path.join(SRC, `${src}.mp3`));
  const fr = frames(buf).filter((f) => f.t >= from - PRE && f.t <= to);
  const parts = fr.map((f) => buf.subarray(f.at, f.at + f.len));
  const outBuf = Buffer.concat(parts);
  fs.writeFileSync(path.join(OUT, `${name}.mp3`), outBuf);
  total += outBuf.length;
  console.log(`${name.padEnd(10)} ${String(fr.length).padStart(4)} frames ${(outBuf.length / 1024).toFixed(1).padStart(6)} KB`);
}
console.log(`total ${(total / 1024).toFixed(0)} KB`);
