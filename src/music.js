// The music. One tune, written for this game, and everything that plays it made here too (no recordings): a soft piano, strings, a
// horn and a far-off drum. On the title page it's the piano by itself, very quiet. In a career the strings and the horn have it, and the week
// of a major they've more to say. It's played live, a bar at a time, and never quite the same twice. It's on once you've touched the
// page (browsers won't have it before that), and it goes as soon as there's golf to be played.
const RATE = 24000;
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const LOUD = { off: 0, low: 0.75, medium: 1.5 };
/** How loud each is next to the rest of the game: [the whole of it, the hall it's played in]. */
const MIX = { title: [0.34, 0.5], career: [0.46, 0.55], big: [0.5, 0.5] };
const BEAT = { title: 60 / 58, career: 60 / 66, big: 60 / 69 };

// ── The tune (D major, four in a bar): [note, beats]; 0 is a rest ──
const TUNE = [
  [[62, 1.5], [64, 0.5], [69, 2]], [[71, 1.5], [69, 0.5], [66, 2]], [[67, 1.5], [66, 0.5], [64, 1], [69, 1]], [[69, 3], [0, 1]],
  [[66, 1.5], [69, 0.5], [74, 2]], [[73, 1], [71, 1], [69, 1], [67, 1]], [[66, 1.5], [64, 0.5], [69, 1], [64, 1]], [[62, 4]],
];
const UNDER = [[38, 57, 62, 66], [47, 55, 62, 67], [40, 55, 59, 66], [45, 57, 62, 64], [47, 54, 62, 66], [43, 55, 59, 66], [45, 57, 62, 66], [38, 57, 62, 66]];
// (and its other half)
const AWAY = [
  [[78, 2], [76, 1], [74, 1]], [[73, 1.5], [74, 0.5], [69, 2]], [[71, 1.5], [73, 0.5], [74, 1], [71, 1]], [[69, 3], [66, 1]],
  [[67, 1.5], [69, 0.5], [71, 2]], [[76, 1.5], [74, 0.5], [73, 1], [71, 1]], [[74, 2], [71, 2]], [[69, 4]],
];
const UNDER2 = [[47, 54, 62, 66], [42, 57, 61, 66], [43, 55, 59, 62], [38, 57, 62, 66], [40, 55, 59, 64], [43, 55, 59, 62], [45, 55, 62, 64], [45, 57, 61, 64]];
// (nothing but the harmony, for a breath between)
const REST = [[38, 57, 62, 66], [43, 55, 59, 66], [47, 54, 62, 66], [45, 57, 62, 64]];
/** What's played, in order, round and round: [the tune, what's under it, who has the tune, who else is playing]. */
const SHAPE = {
  title: [[null, REST, '', 'run'], [TUNE, UNDER, 'piano', 'run'], [null, REST, '', 'run'], [AWAY, UNDER2, 'piano', 'run'], [TUNE, UNDER, 'piano', 'run hum'], [null, REST, '', 'hum run']],
  career: [[TUNE, UNDER, 'horn', 'strings drum'], [AWAY, UNDER2, 'piano', 'strings run'], [null, REST, '', 'run hum'], [TUNE, UNDER, 'piano', 'hum run'], [AWAY, UNDER2, 'violins', 'strings run'], [TUNE, UNDER, 'horn', 'strings run'], [null, REST, '', 'hum run'], [null, REST, '', 'hum']],
  big: [[TUNE, UNDER, 'horn', 'strings drum pulse'], [AWAY, UNDER2, 'violins', 'strings pulse'], [null, REST, '', 'strings pulse'], [TUNE, UNDER, 'piano', 'hum pulse'], [TUNE, UNDER, 'horn violins', 'strings drum run']],
};

// ── What plays it ──
let kit = null;
const buffer = (ac, d) => {
  const b = ac.createBuffer(1, d.length, RATE);
  b.copyToChannel(d, 0);
  return b;
};
/** A felted piano note: each of its overtones a little sharp of true and dying at its own pace, and the soft knock of the hammer. */
function struck(m) {
  const f = hz(m);
  const n = Math.floor(RATE * (m < 55 ? 5 : 4));
  const d = new Float32Array(n);
  const B = 0.00022 * 2 ** ((m - 60) / 14);
  for (let k = 1; k <= 16; k++) {
    const fk = f * k * Math.sqrt(1 + B * k * k);
    if (fk > 5200) break;
    const a = (Math.abs(Math.sin(k * Math.PI * 0.12)) + 0.1) * Math.exp(-fk / 1150) * (k === 1 ? 1.1 : 1);
    for (const [cents, amp] of [[-0.7, 0.55], [0.8, 0.45]]) {
      const w = (2 * Math.PI * fk * 2 ** (cents / 1200)) / RATE;
      const c = 2 * Math.cos(w);
      let y1 = 0;
      let y2 = -Math.sin(w);
      let quick = a * amp * 0.62;
      let slow = a * amp * 0.38;
      const q = Math.exp(-(1.5 + fk / 520) / RATE);
      const s = Math.exp(-(0.42 + fk / 2600) / RATE);
      for (let i = 0; i < n; i++) {
        const y = c * y1 - y2;
        y2 = y1;
        y1 = y;
        d[i] += y * (quick + slow);
        quick *= q;
        slow *= s;
      }
    }
  }
  let low = 0;
  for (let i = 0; i < 1400; i++) {
    low += ((Math.random() * 2 - 1) - low) * 0.09;
    d[i] += low * 0.3 * Math.exp(-i / 260);
  }
  for (let i = 0; i < 90; i++) d[i] *= i / 90;
  for (let i = 0; i < 2400; i++) d[n - 1 - i] *= i / 2400;
  return d;
}
/** Many players on one note, as a loop with no join in it: every overtone spread a little, all of them out of step. */
function many(m, spread, tone) {
  const N = 65536;
  const re = new Float32Array(N);
  const im = new Float32Array(N);
  const f = hz(m);
  for (let k = 1; k < 40 && f * k < 7000; k++) {
    const a = tone(k, f * k);
    const mid = (f * k * N) / RATE;
    const wide = Math.max(0.8, ((2 ** (spread / 1200) - 1) * f * k ** 0.9 * N) / RATE);
    for (let i = Math.max(1, Math.floor(mid - wide * 4)); i < Math.min(N / 2, mid + wide * 4); i++) {
      const g = (a * Math.exp(-(((i - mid) / wide) ** 2))) / Math.sqrt(wide);
      const p = Math.random() * 6.28318;
      re[i] += g * Math.cos(p);
      im[i] += g * Math.sin(p);
    }
  }
  // (back from overtones to sound)
  for (let i = 1, j = 0; i < N; i++) {
    let bit = N >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) ([re[i], re[j]] = [re[j], re[i]]), ([im[i], im[j]] = [im[j], im[i]]);
  }
  for (let len = 2; len <= N; len <<= 1) {
    const h = len >> 1;
    const wr = Math.cos(6.283185307 / len);
    const wi = Math.sin(6.283185307 / len);
    for (let i = 0; i < N; i += len) {
      let cr = 1;
      let ci = 0;
      for (let j = i; j < i + h; j++) {
        const xr = re[j + h] * cr - im[j + h] * ci;
        const xi = re[j + h] * ci + im[j + h] * cr;
        re[j + h] = re[j] - xr;
        im[j + h] = im[j] - xi;
        re[j] += xr;
        im[j] += xi;
        const t = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = t;
      }
    }
  }
  let sum = 0;
  for (let i = 0; i < N; i++) sum += re[i] * re[i];
  const g = 0.16 / Math.sqrt(sum / N);
  for (let i = 0; i < N; i++) re[i] *= g;
  return re;
}
function drum(f) {
  const n = Math.floor(RATE * 2.6);
  const d = new Float32Array(n);
  let low = 0;
  let p = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    p += (6.28318 * f * (1 + 0.06 * Math.exp(-t * 22))) / RATE;
    low += ((Math.random() * 2 - 1) - low) * 0.05;
    d[i] = (Math.sin(p) * Math.exp(-t * 2.1) + 0.42 * Math.sin(p * 1.5) * Math.exp(-t * 3.2) + 0.2 * Math.sin(p * 1.98) * Math.exp(-t * 4.4)) * 0.6 + low * 0.9 * Math.exp(-t * 20);
    d[i] *= Math.min(1, i / 60) * Math.min(1, (n - i) / 2400);
  }
  return d;
}
const breath = () => new Promise((ok) => (window.requestIdleCallback ? requestIdleCallback(ok, { timeout: 400 }) : setTimeout(ok, 30)));
/** Everybody in, a few notes at a time so that nothing's held up. */
async function gather(ac) {
  const K = { piano: new Map(), strings: new Map(), horn: new Map() };
  for (let m = 38; m <= 86; m += 4) K.piano.set(m, buffer(ac, struck(m))), await breath();
  for (let m = 38; m <= 80; m += 6) K.strings.set(m, buffer(ac, many(m, 17, (k, f) => (k ** -1.05 * Math.exp(-f / 2600)) * (k % 2 ? 1 : 0.85)))), await breath();
  for (let m = 50; m <= 74; m += 6) K.horn.set(m, buffer(ac, many(m, 5, (k, f) => Math.exp(-(((f - 420) / 620) ** 2)) + 0.5 * k ** -1.6))), await breath();
  K.drum = [buffer(ac, drum(hz(38))), buffer(ac, drum(hz(33)))];
  // (the hall)
  const n = Math.floor(ac.sampleRate * 3.1);
  const ir = ac.createBuffer(2, n, ac.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let low = 0;
    for (let i = 0; i < n; i++) {
      const t = i / ac.sampleRate;
      low += ((Math.random() * 2 - 1) - low) * (0.1 + 0.42 * Math.exp(-t * 2.2));
      d[i] = low * Math.exp(-t * 2.1) * Math.min(1, t / 0.022);
    }
  }
  K.hall = ir;
  return K;
}
const near = (map, m) => [...map.keys()].reduce((a, k) => (Math.abs(k - m) < Math.abs(a - m) ? k : a));

/** One playing of it, from when it's wanted till it isn't. */
class Playing {
  constructor(ac, out, mode, loud) {
    Object.assign(this, { ac, mode, bar: 0, part: 0 });
    this.beat = BEAT[mode];
    this.gain = ac.createGain();
    this.gain.gain.value = 0;
    this.gain.gain.setTargetAtTime(MIX[mode][0] * loud, ac.currentTime, mode === 'title' ? 1.6 : 0.5);
    this.gain.connect(out);
    this.hall = ac.createConvolver();
    this.hall.buffer = kit.hall;
    this.wet = ac.createGain();
    this.wet.gain.value = MIX[mode][1];
    this.wet.connect(this.hall).connect(this.gain);
    this.at = ac.currentTime + 0.25;
  }
  loud(v) {
    this.gain.gain.setTargetAtTime(MIX[this.mode][0] * v, this.ac.currentTime, 0.3);
  }
  end(s = 0.7) {
    this.over = true;
    this.gain.gain.cancelScheduledValues(this.ac.currentTime);
    this.gain.gain.setTargetAtTime(0, this.ac.currentTime, s);
    setTimeout(() => this.gain.disconnect(), s * 6000);
  }
  /** A note. */
  one(map, m, t, { v, up = 0.004, hold = 4, down = 0.3, pan = 0, loop = false, dull = 0, bright = 0 }) {
    const { ac } = this;
    const k = near(map, m);
    const s = ac.createBufferSource();
    s.buffer = map.get(k);
    s.playbackRate.value = 2 ** ((m - k) / 12);
    s.loop = loop;
    const g = ac.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + up);
    if (loop) g.gain.setValueAtTime(v, Math.max(t + up, t + hold));
    g.gain.setTargetAtTime(0, Math.max(t + up, t + hold), down);
    let end = s.connect(g);
    if (dull) {
      const f = ac.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.automationRate = 'k-rate'; // (a good deal less work)
      f.Q.value = 0.3;
      f.frequency.setValueAtTime(dull, t);
      if (bright) f.frequency.linearRampToValueAtTime(bright, t + up * 1.2), f.frequency.setTargetAtTime(dull * 1.3, t + up * 1.4, 0.9);
      end = end.connect(f);
    }
    const p = ac.createStereoPanner?.();
    if (p) (p.pan.value = pan), (end = end.connect(p));
    end.connect(this.gain);
    end.connect(this.wet);
    s.start(t, loop ? Math.random() * 2.5 : 0);
    s.stop(t + hold + down * 6);
  }
  piano(m, t, v, hold) {
    this.one(kit.piano, m, t, { v: v * 0.55, hold, down: 0.35, pan: (m - 62) / 60 });
  }
  strings(m, t, v, hold, up = 1.1) {
    this.one(kit.strings, m, t + Math.random() * 0.04, { v: v * 0.62, up, hold, down: 0.55, pan: Math.max(-0.7, Math.min(0.7, (m - 60) / 26)), loop: true });
  }
  horn(m, t, v, hold) {
    this.one(kit.horn, m, t, { v: v * 1.9, up: 0.13, hold, down: 0.22, pan: -0.16, loop: true, dull: 620, bright: 1500 });
  }
  /** A bar of it. */
  play() {
    const list = SHAPE[this.mode];
    const [tune, under, who, rest] = list[this.part % list.length];
    const again = this.part >= list.length;
    const b = this.beat;
    const T = this.at;
    const i = this.bar;
    const chord = under[i % under.length];
    const late = () => (Math.random() - 0.3) * 0.018; // (nobody's a machine)
    const last = i === under.length - 1;
    const swell = 0.82 + 0.18 * Math.sin((Math.PI * (i + 0.5)) / under.length);
    if (tune) {
      let at = 0;
      for (const [m, n] of tune[i]) {
        if (m) {
          const t = T + at * b + late();
          const v = (at === 0 ? 1 : 0.86) * swell;
          if (who.includes('piano')) {
            this.piano(m + 12 * (this.mode === 'title' && again && tune === TUNE ? 1 : 0), t, 0.5 * v, n * b + 1.1);
            if (this.mode !== 'title' && at === 0) this.piano(m + 12, t + 0.01, 0.2 * v, n * b + 0.8);
          }
          if (who.includes('horn')) this.horn(m - (m > 72 ? 12 : 0), t, 0.27 * v, n * b * 0.94);
          if (who.includes('violins')) this.strings(m + (m < 74 ? 12 : 0), t, 0.42 * v, n * b * 0.96, 0.22);
        }
        at += n;
      }
    }
    if (rest.includes('strings')) for (const [k, m] of chord.entries()) this.strings(m, T, (k ? 0.15 : 0.24) * swell, 4 * b - 0.1, i ? 0.7 : 1.5);
    else if (rest.includes('hum')) for (const m of chord.slice(1, 3)) this.strings(m, T, 0.085 * swell, 4 * b, 1.6);
    if (rest.includes('run')) {
      // (the piano, up through the chord and part of the way back)
      const [r, x, y, z] = chord;
      const notes = [r, x, y, z, x + 12, z, y, x];
      const k = this.mode === 'title' ? 2 : 1;
      this.piano(r, T + late(), 0.34, 4 * b);
      for (let n = 1; n < notes.length; n++) if (n % 2 === 0 || !tune || (k === 1 && Math.random() < 0.72)) if (!(last && n > 4)) this.piano(notes[n], T + (n * b) / 2 + late(), (0.17 + Math.random() * 0.05) * swell, 1.9 * b);
    } else if (who.includes('piano') || !tune) this.piano(chord[0], T + late(), 0.3, 4 * b);
    if (rest.includes('pulse')) for (let n = 0; n < 8; n++) this.strings(chord[0] + (chord[0] < 43 ? 12 : 0), T + (n * b) / 2, (n % 4 ? 0.13 : 0.2) * swell, 0.2 * b, 0.05);
    if (rest.includes('drum') && (i % 4 === 0 || last)) {
      const hit = (t, v, w = 0) => this.one(new Map([[38, kit.drum[w]]]), 38, t, { v, hold: 2, down: 0.2 });
      if (last) for (let n = 0; n < 10; n++) hit(T + 2 * b + (n * b) / 5, 0.03 + n * 0.012, 1);
      else hit(T, 0.3);
    }
    this.at += 4 * b * (last && !this.mode.includes('big') ? 1.04 : 1);
    if (++this.bar >= under.length) (this.bar = 0), this.part++;
  }
  tick() {
    if (this.at < this.ac.currentTime) this.at = this.ac.currentTime + 0.1; // (away a while)
    while (!this.over && this.at < this.ac.currentTime + 1.4) this.play();
  }
}

// ── Starting, stopping ──
let now = null;
let sound = null;
let level = 'low';
let asked = false;
let coming = null;
let wants = () => null;
/** sound(): { ac, master }, once there is any. want(): which of them should be playing ('title', 'career', 'big'), or null. */
export function startMusic(getSound, want, set) {
  sound = getSound;
  wants = want;
  level = set in LOUD ? set : 'low';
  if (!asked) setInterval(beat, 250);
  asked = true;
}
function beat() {
  const S = sound();
  const mode = level === 'off' || document.hidden ? null : wants();
  if (now && now.mode !== mode) (now.end(mode ? 0.9 : 0.5), (now = null));
  if (!S || S.ac.state !== 'running' || !mode) return;
  if (!kit) return void (coming ||= gather(S.ac).then((k) => (kit = k)));
  now ||= new Playing(S.ac, S.master, mode, LOUD[level]);
  now.tick();
}
export function setMusic(v) {
  level = v in LOUD ? v : 'low';
  if (now && level !== 'off') now.loud(LOUD[level]);
}
export const musicLevel = () => level;
/** Something's been done that's worth a few bars of its own: the tune's first notes, and up. great: with everybody. */
export function flourish(great = false) {
  const S = sound?.();
  if (!kit || !S || S.ac.state !== 'running' || level === 'off') return;
  const P = new Playing(S.ac, S.master, 'career', LOUD[level] * 1.15);
  const t = P.at;
  [62, 64, 69, 74].forEach((m, i) => {
    const q = t + [0, 0.42, 0.62, 1.15][i];
    const n = i === 3 ? 2.6 : 0.5;
    P.piano(m, q, 0.5, n + 1);
    if (great) P.horn(m, q, 0.3, n);
  });
  for (const m of [38, 57, 62, 66]) P.strings(m, t + 0.9, 0.2, 2.9, 0.5);
  if (great) P.one(new Map([[38, kit.drum[0]]]), 38, t + 1.15, { v: 0.34, hold: 2, down: 0.2 });
  if (now) now.gain.gain.setTargetAtTime(0.03, S.ac.currentTime, 0.2), setTimeout(() => now?.loud(LOUD[level]), 3600);
  setTimeout(() => P.end(1), 6500);
}
/** For hearing it without waiting for it (and for testing): so many seconds of it, as sound. */
export async function rehearse(mode, seconds) {
  const ac = new OfflineAudioContext(2, 44100 * seconds, 44100);
  kit ||= await gather(ac);
  const P = new Playing(ac, ac.destination, mode, 1);
  while (P.at < seconds) P.play();
  return ac.startRendering();
}
