// What the gallery sounds like: next to nothing while nothing's happening (now and then a few of them talking low, somewhere off to one side), silence as you swing, "ooh", a groan, a cheer, a roar, and clapping.
// The voices are all made here (dozens of them at once, each its own pitch and timing, through the shapes a mouth makes), worked
// out once in the background the first time there's a crowd; the clapping is a recording, laid over itself for a bigger one.
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let A = null; // the game's own sound: { ac, master, wetBus, claps() } (see audio.js)
let made = null;
let voices = null;
let chat = null; // what's being said just now
let next = 0; // (the timer for the next of it)
const SMALL = !!window.matchMedia?.('(pointer: coarse)').matches; // (phones: fewer voices to work out)
const level = { size: 0, hush: 0 };

/** A crowd's worth of voices for `dur` seconds. each(k) → one voice: { at, len, f: [pitch at the start, middle, end], g, air }. mouth: [[Hz at the start, at the end, sharpness, how strong] …] */
async function chorus(dur, n, each, mouth, tail = 0.5) {
  const sr = 24000; // (plenty for voices)
  if (SMALL) n = Math.round(n * 0.4);
  const o = new OfflineAudioContext(2, Math.ceil(sr * dur), sr);
  const hiss = o.createBuffer(1, sr * 2, sr);
  const d = hiss.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // (in a few groups, each a little different in the mouth and off to one side)
  const groups = Array.from({ length: 6 }, (_, k) => {
    const into = o.createGain();
    const pan = o.createStereoPanner();
    pan.pan.value = (k / 5) * 1.5 - 0.75;
    pan.connect(o.destination);
    const size = rnd(0.88, 1.16);
    for (const [f0, f1, q, g] of mouth) {
      const b = o.createBiquadFilter();
      b.type = 'bandpass';
      b.Q.value = q;
      b.frequency.setValueAtTime(f0 * size, 0);
      b.frequency.linearRampToValueAtTime(f1 * size, dur * 0.8);
      const v = o.createGain();
      v.gain.value = g;
      into.connect(b).connect(v).connect(pan);
    }
    return into;
  });
  for (let k = 0; k < n; k++) {
    const v = each(k);
    v.f = v.f.map((f) => Math.min(f, 900));
    const g = o.createGain();
    g.gain.setValueAtTime(0, 0);
    g.gain.setValueAtTime(0, v.at);
    g.gain.linearRampToValueAtTime(v.g, v.at + v.len * rnd(0.1, 0.25));
    g.gain.setValueAtTime(v.g, v.at + v.len * tail);
    g.gain.linearRampToValueAtTime(0, Math.min(dur, v.at + v.len));
    const s = o.createOscillator();
    s.type = 'sawtooth';
    s.frequency.setValueAtTime(v.f[0], v.at);
    s.frequency.linearRampToValueAtTime(v.f[1], v.at + v.len * 0.35);
    s.frequency.linearRampToValueAtTime(v.f[2], v.at + v.len);
    // (nobody holds a note dead steady)
    const wob = o.createOscillator();
    wob.frequency.value = rnd(3, 6.5);
    const by = o.createGain();
    by.gain.value = v.f[1] * rnd(0.006, 0.02);
    wob.connect(by).connect(s.frequency);
    const b = o.createBufferSource();
    b.buffer = hiss;
    b.loop = true;
    const air = o.createGain();
    air.gain.value = v.air;
    s.connect(g);
    b.connect(air).connect(g);
    g.connect(groups[k % 6]);
    s.start(v.at);
    wob.start(v.at);
    b.start(v.at, rnd(0, 1.5));
    s.stop(Math.min(dur, v.at + v.len + 0.05));
    wob.stop(Math.min(dur, v.at + v.len + 0.05));
    b.stop(Math.min(dur, v.at + v.len + 0.05));
  }
  return even(await o.startRendering());
}
/** To the same loudness as the rest. */
function even(b) {
  let peak = 0;
  let sum = 0;
  for (let c = 0; c < b.numberOfChannels; c++) for (const v of b.getChannelData(c)) {
    peak = Math.max(peak, Math.abs(v));
    sum += v * v;
  }
  const rms = Math.sqrt(sum / (b.length * b.numberOfChannels));
  const k = Math.min(0.14 / (rms || 1), 0.95 / (peak || 1));
  for (let c = 0; c < b.numberOfChannels; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < d.length; i++) d[i] *= k;
  }
  return b;
}
/** Men and women, in about equal numbers. */
const pitch = (k) => (k % 2 ? rnd(175, 265) : rnd(95, 150));

const AH = [[720, 640, 5, 1], [1180, 1050, 6, 0.75], [2600, 2500, 7, 0.32], [3500, 3300, 6, 0.12]];
const OOH = [[370, 520, 6, 1], [820, 940, 7, 0.5], [2350, 2400, 8, 0.1]];
const OHH = [[640, 430, 5, 1], [1010, 760, 6, 0.6], [2450, 2300, 8, 0.12]];

function make() {
  return (made ??= (async () => {
    const ooh = await chorus(1.9, 44, (k) => {
      const f = pitch(k) * 1.15;
      return { at: rnd(0, 0.28), len: rnd(0.9, 1.5), f: [f, f * rnd(1.12, 1.3), f * rnd(0.9, 1.05)], g: rnd(0.4, 1), air: 0.35 };
    }, OOH);
    const groan = await chorus(2.2, 48, (k) => {
      const f = pitch(k) * 1.2;
      return { at: rnd(0, 0.22), len: rnd(1.1, 1.8), f: [f, f * rnd(0.98, 1.08), f * rnd(0.62, 0.74)], g: rnd(0.4, 1), air: 0.4 };
    }, OHH, 0.35);
    const cheer = await chorus(3.6, 80, (k) => {
      const f = pitch(k) * rnd(1.5, 2);
      return { at: k < 50 ? rnd(0, 0.35) : rnd(0.3, 1.9), len: rnd(0.7, 2), f: [f * 0.8, f * rnd(1.05, 1.3), f * rnd(0.7, 0.95)], g: rnd(0.3, 1), air: 0.9 };
    }, AH);
    // everybody at once, and it goes on
    const roar = await chorus(6, 150, (k) => {
      const f = pitch(k) * rnd(1.6, 2.3);
      return { at: k < 90 ? rnd(0, 0.4) : rnd(0.4, 3.4), len: rnd(1.2, 3.4), f: [f * 0.75, f * rnd(1.1, 1.35), f * rnd(0.7, 0.95)], g: rnd(0.35, 1), air: 1.5 };
    }, AH);
    // talk: a few people, each saying a few words and then listening. More breath than voice in it: they're keeping it down
    const words = [];
    for (let who = 0; who < 7; who++) {
      const f = pitch(who) * rnd(0.88, 1.1);
      for (let t = rnd(0, 2.5); t < 13; t += rnd(0.8, 3.2)) {
        const n = 3 + Math.floor(rnd(0, 7));
        for (let i = 0; i < n && t < 13.4; i++) {
          const len = rnd(0.09, 0.22);
          // (each phrase falls away towards its end)
          const p = f * (1.12 - (0.24 * i) / n) * rnd(0.94, 1.08);
          words.push({ at: t, len, f: [p, p * rnd(0.98, 1.1), p * rnd(0.85, 0.98)], g: rnd(0.35, 1) * (1 - (0.4 * i) / n), air: 1.7 });
          t += len + rnd(0.01, 0.07);
        }
      }
    }
    const talk = await chorus(14, words.length, (k) => words[k % words.length], [[420, 600, 1.6, 1], [1350, 1100, 2, 0.4], [2500, 2400, 3, 0.1]]);
    voices = { ooh, groan, cheer, roar, talk };
    return voices;
  })());
}

function play(buf, { gain, rate = 1, lp = 16000, at = 0, wet = 0.3, pan = 0 }) {
  if (!buf || gain < 0.004) return;
  const { ac, master, wetBus } = A;
  const s = ac.createBufferSource();
  s.buffer = buf;
  s.playbackRate.value = rate;
  const f = ac.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = lp;
  f.Q.value = 0.4;
  const g = ac.createGain();
  g.gain.value = gain;
  const p = ac.createStereoPanner();
  p.pan.value = pan;
  s.connect(f).connect(g).connect(p);
  p.connect(master);
  const w = ac.createGain();
  w.gain.value = wet;
  p.connect(w).connect(wetBus);
  s.start(ac.currentTime + at);
}

export const crowdSound = {
  /** size: how big a crowd it is, 0 (none) to 1. sound: the game's (null until there's been a tap). */
  set(sound, size) {
    A = sound || A;
    level.size = size;
    if (!A || !size) return void this.quiet();
    make().then(() => this.wait()).catch((e) => console.warn('No crowd sounds.', e));
  },
  /** Some time from now, a few of them have something to say. (The more there are, the less long it is.) */
  wait(from = 9, to = 22) {
    clearTimeout(next);
    if (level.size) next = setTimeout(() => {
      this.talk();
      this.wait(15, 40 - 12 * level.size);
    }, rnd(from, to) * 1000);
  },
  /** A few seconds of it, low, coming up out of nothing and going again. */
  talk(how = 1) {
    if (!A || !voices || !level.size || level.hush || document.hidden) return;
    const { ac, master, wetBus } = A;
    const t = ac.currentTime;
    const len = rnd(2.2, 4.8);
    const s = ac.createBufferSource();
    s.buffer = voices.talk;
    s.playbackRate.value = rnd(0.93, 1.07);
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = rnd(700, 1300);
    const g = ac.createGain();
    const v = how * (0.022 + 0.03 * level.size) * rnd(0.6, 1);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + len * 0.35);
    g.gain.linearRampToValueAtTime(0, t + len);
    const p = ac.createStereoPanner();
    p.pan.value = rnd(-0.8, 0.8);
    const w = ac.createGain();
    w.gain.value = 0.35;
    s.connect(f).connect(g).connect(p).connect(master);
    p.connect(w).connect(wetBus);
    s.start(t, rnd(0, 13 - len * 1.07), len * 1.07);
    chat = { g, s };
  },
  /** Not another word. */
  quiet() {
    clearTimeout(next);
    if (!chat) return;
    const t = A.ac.currentTime;
    chat.g.gain.cancelScheduledValues(t);
    chat.g.gain.setTargetAtTime(0, t, 0.12);
    chat.s.stop(t + 0.7);
    chat = null;
  },
  /** on: quiet, please. */
  hush(on) {
    if (level.hush === +on) return;
    level.hush = +on;
    if (on) this.quiet();
    else if (voices) this.wait();
  },
  /**
   * kind: clap, ooh, groan, cheer or roar; how: how much of it (0 to 1); far: how far off they are (yd); wait: seconds from now.
   */
  say(kind, how = 1, far = 0, wait = 0) {
    if (!A || !level.size || !voices) return;
    // (and they talk about it afterwards)
    if (how > 0.5) this.wait(wait + 3, wait + 5);
    const near = 1 / (1 + far / 70);
    const lp = clamp(11000 - far * 45, 1600, 11000);
    const size = level.size;
    const g = how * near * (0.3 + 0.7 * size);
    if (kind === 'clap') {
      // (a bigger crowd: more of them, not just louder)
      const claps = A.claps();
      const n = 1 + Math.round(3 * size * how);
      for (let i = 0; i < n; i++) {
        const b = claps[Math.floor(Math.random() * claps.length)];
        play(b, { gain: (0.62 * g) / Math.sqrt(n) * rnd(0.8, 1.1) * 1.3, rate: rnd(0.88, 1.12), lp, at: wait + i * rnd(0.05, 0.3), pan: rnd(-0.6, 0.6) });
      }
      return;
    }
    // (a handful of people don't sound like a stadium: deeper and thicker the more there are)
    const big = { ooh: 0.75, groan: 0.8, cheer: 0.85, roar: 1.15 }[kind];
    play(voices[kind], { gain: g * big, rate: rnd(0.96, 1.05), lp, at: wait });
    if (size > 0.6 && how > 0.6 && kind !== 'ooh') play(voices[kind], { gain: g * big * 0.7, rate: rnd(0.86, 0.93), lp: lp * 0.7, at: wait + rnd(0.08, 0.2) });
  },
  get ready() {
    return !!voices;
  },
};
