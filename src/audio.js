// Synthesized sound (no audio files). Each sound is layered from short noise bursts
// through filters plus a few decaying resonances, the way the real thing is made up:
// e.g. a driver = broadband crack + titanium head ringing + low body + follow-through swish.
let ac = null;
let master = null;
let wetBus = null;
let white = null;
let brown = null;
let roll = null;
let amb = null;
let muted = false;
const VOLUME = 0.9;

/** Sound on/off. Remembered by the caller; safe to call before audio starts. */
export function setMuted(m) {
  muted = !!m;
  if (master) master.gain.setTargetAtTime(muted ? 0 : VOLUME, ac.currentTime, 0.03);
  if (muted) window.speechSynthesis?.cancel();
}
export const isMuted = () => muted;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);

export function initAudio() {
  if (!ac) {
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      const comp = ac.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      comp.attack.value = 0.002;
      comp.release.value = 0.15;
      master = ac.createGain();
      master.gain.value = muted ? 0 : VOLUME;
      master.connect(comp).connect(ac.destination);
      white = makeNoise(2, false);
      brown = makeNoise(4, true);
      // A short, airy "outdoors" reverb: a few early reflections, fast decay.
      const verb = ac.createConvolver();
      verb.buffer = makeIR(0.9);
      wetBus = ac.createGain();
      wetBus.gain.value = 0.35;
      wetBus.connect(verb).connect(master);
    } catch {
      ac = null;
    }
  }
  if (ac && ac.state === 'suspended') ac.resume();
}

function makeNoise(seconds, isBrown) {
  const b = ac.createBuffer(1, ac.sampleRate * seconds, ac.sampleRate);
  const d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1;
    if (isBrown) {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    } else d[i] = w;
  }
  return b;
}

function makeIR(seconds) {
  const n = Math.floor(ac.sampleRate * seconds);
  const b = ac.createBuffer(2, n, ac.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / ac.sampleRate;
      lp += 0.35 * (Math.random() * 2 - 1 - lp); // darker tail
      d[i] = lp * Math.exp(-t / 0.16) * 0.6;
    }
    // Early reflections (trees, ground)
    for (let k = 0; k < 6; k++) d[Math.floor(rnd(0.008, 0.09) * ac.sampleRate)] += rnd(-0.5, 0.5);
  }
  return b;
}

function out(node, wet = 0.12) {
  node.connect(master);
  if (wet > 0) {
    const s = ac.createGain();
    s.gain.value = wet;
    node.connect(s).connect(wetBus);
  }
}

/** A filtered noise burst with a fast attack and an exponential tail. */
function noise(t, { type = 'bandpass', f = 1000, q = 1, peak = 0.3, attack = 0.001, decay = 0.05, buf = white, wet = 0.12, fEnd }) {
  const s = ac.createBufferSource();
  s.buffer = buf;
  const fl = ac.createBiquadFilter();
  fl.type = type;
  fl.frequency.setValueAtTime(f, t);
  if (fEnd) fl.frequency.exponentialRampToValueAtTime(fEnd, t + attack + decay);
  fl.Q.value = q;
  const g = ac.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.setTargetAtTime(0, t + attack, decay / 4);
  s.connect(fl).connect(g);
  out(g, wet);
  const off = Math.random() * (buf.duration - attack - decay - 0.2);
  s.start(t, Math.max(0, off));
  s.stop(t + attack + decay + 0.1);
}

/** A decaying resonance (a "mode" of the club head, cup, branch…). */
function mode(t, f, peak, decay, { wet = 0.12, fEnd, type = 'sine' } = {}) {
  const o = ac.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (fEnd) o.frequency.exponentialRampToValueAtTime(fEnd, t + decay);
  const g = ac.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + 0.0008);
  g.gain.setTargetAtTime(0, t + 0.0008, decay / 4);
  o.connect(g);
  out(g, wet);
  o.start(t);
  o.stop(t + decay + 0.1);
}

/**
 * The strike. quality 0–1, club from CLUBS, ballMph, opts { lie, label }.
 */
export function impact(quality, club, ballMph = 0, opts = {}) {
  if (!ac) return;
  const t = ac.currentTime + 0.004;
  const q = clamp(quality, 0, 1);
  const label = opts.label || '';
  if (club?.putter) {
    // Insert putter: a soft, short "tock".
    const a = 0.6 + 0.4 * q;
    noise(t, { type: 'bandpass', f: 2400, q: 1.3, peak: 0.32 * a, decay: 0.016, wet: 0.05 });
    mode(t, 1180, 0.2 * a, 0.045, { wet: 0.05 });
    mode(t, 2360, 0.06 * a, 0.025, { wet: 0.05 });
    if (q < 0.7) mode(t, 760, 0.12, 0.06, { wet: 0.05 }); // off the toe: duller, wobblier
    return;
  }
  const loud = clamp(0.45 + ballMph / 230, 0.45, 1.15);
  const wood = club && (club.id === 'DR' || club.id === '3W');
  const fat = label === 'Heavy' || label === 'Chunked';
  const thin = label === 'Thin' || label === 'Topped';
  const turf = opts.lie && opts.lie !== 'tee' && opts.lie !== 'green';

  // Fat: the club hits the ground first — a thump before a muffled strike.
  const tb = fat ? t + 0.018 : t;
  if (fat) {
    noise(t, { type: 'lowpass', f: 380, q: 0.7, peak: 0.7, decay: 0.09, buf: brown, wet: 0.1 });
    noise(t, { type: 'bandpass', f: 900, q: 0.6, peak: 0.35, decay: 0.12, wet: 0.1 });
  }
  const crisp = fat ? 0.45 : 1;

  // The crack: very short and broadband.
  noise(tb, { type: 'highpass', f: wood ? 1700 : 2600, q: 0.7, peak: 0.95 * loud * crisp, decay: 0.01 });
  noise(tb, { type: 'bandpass', f: wood ? 3300 : 4500, q: 1.3, peak: 0.5 * loud * crisp, decay: wood ? 0.045 : 0.028 });
  // Body of the hit (lower "thwack").
  noise(tb, { type: 'lowpass', f: wood ? 520 : 700, q: 0.9, peak: 0.45 * loud, decay: 0.045 });

  // Club head ringing: titanium drivers "ping", forged irons barely ring. Mis-hits ring longer (sting).
  const sting = thin ? 2.6 : q < 0.7 ? 1.8 : 1;
  const modes = wood
    ? [[2900, 0.09, 0.12], [4350, 0.06, 0.09], [6100, 0.045, 0.06], [8700, 0.025, 0.04]]
    : [[2500, 0.045, 0.03], [3950, 0.035, 0.025], [6250, 0.02, 0.018]];
  for (const [f, a, d] of modes) mode(tb, f * rnd(0.985, 1.015), a * loud * (thin ? 1.7 : 1) * crisp, d * sting);
  if (thin) mode(tb, 1650, 0.1 * loud, 0.09);

  // Divot: grass and soil torn after the ball (irons off the turf), sand blast from a bunker.
  if (opts.lie === 'bunker') {
    noise(tb, { type: 'bandpass', f: 1400, q: 0.5, peak: 0.55, attack: 0.004, decay: 0.25, wet: 0.15 });
    noise(tb + 0.01, { type: 'lowpass', f: 500, q: 0.7, peak: 0.3, decay: 0.12, buf: brown });
  } else if (turf && !wood && !fat) {
    noise(tb + 0.006, { type: 'bandpass', f: 1100, q: 0.6, peak: 0.22 * loud, attack: 0.004, decay: 0.09, fEnd: 500 });
    noise(tb + 0.006, { type: 'lowpass', f: 300, q: 0.7, peak: 0.25 * loud, decay: 0.05, buf: brown });
  }

  // Follow-through swish.
  noise(tb + 0.015, { type: 'bandpass', f: 1500, fEnd: 420, q: 1.6, peak: 0.11 * loud, attack: 0.03, decay: 0.32, wet: 0.08 });
}

/** The ball zipping away (fades as it gets further from the golfer). */
export function flight(ballMph, airTime) {
  if (!ac || ballMph < 30) return;
  const t = ac.currentTime + 0.02;
  const a = clamp(ballMph / 160, 0.2, 1);
  noise(t, { type: 'bandpass', f: 3400, fEnd: 900, q: 2.2, peak: 0.05 * a, attack: 0.02, decay: Math.min(1.4, airTime * 0.3), wet: 0.2 });
}

export function swoosh() {
  if (!ac) return;
  noise(ac.currentTime, { type: 'bandpass', f: 500, fEnd: 2200, q: 1.5, peak: 0.12, attack: 0.08, decay: 0.25 });
}

/** Ball coming down onto a surface. speed = vertical speed (m/s). */
export function land(surface, speed = 10) {
  if (!ac) return;
  const t = ac.currentTime;
  const a = clamp(speed / 16, 0.08, 1);
  if (surface === 'bunker') {
    noise(t, { type: 'bandpass', f: 1300, q: 0.6, peak: 0.32 * a, attack: 0.003, decay: 0.16 });
    noise(t, { type: 'lowpass', f: 300, q: 0.7, peak: 0.2 * a, decay: 0.06, buf: brown });
  } else if (surface === 'rough') {
    noise(t, { type: 'lowpass', f: 250, q: 0.7, peak: 0.28 * a, decay: 0.05, buf: brown });
    noise(t, { type: 'bandpass', f: 2600, q: 0.5, peak: 0.08 * a, attack: 0.005, decay: 0.1 });
  } else {
    const firm = surface === 'green' ? 1.15 : 1;
    noise(t, { type: 'lowpass', f: 230 * firm, q: 1, peak: 0.42 * a, decay: 0.045, buf: brown });
    noise(t, { type: 'bandpass', f: 1200, q: 0.9, peak: 0.1 * a, decay: 0.02 });
    noise(t, { type: 'highpass', f: 5000, q: 0.7, peak: 0.035 * a, decay: 0.03 });
  }
}

/** Continuous rolling sound; call every frame with ground speed (m/s). */
export function rolling(v, surface) {
  if (!ac) return;
  if (!roll) {
    if (!v) return;
    const s = ac.createBufferSource();
    s.buffer = brown;
    s.loop = true;
    const f = ac.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 0.8;
    const g = ac.createGain();
    g.gain.value = 0;
    s.connect(f).connect(g).connect(master);
    s.start();
    roll = { f, g };
  }
  const k = surface === 'green' || surface === 'fringe' ? 1 : surface === 'fairway' || surface === 'tee' ? 0.6 : 0.25;
  const level = v > 0.05 ? Math.min(0.1, v * 0.035) * k : 0;
  roll.g.gain.setTargetAtTime(level, ac.currentTime, 0.05);
  roll.f.frequency.setTargetAtTime(300 + Math.min(v, 6) * 180, ac.currentTime, 0.05);
}

/** Into the cup: a hollow plastic knock, then a few rattles. */
export function cup() {
  if (!ac) return;
  const t = ac.currentTime;
  rolling(0);
  const hits = [[0, 1], [0.1, 0.45], [0.165, 0.25], [0.205, 0.12], [0.23, 0.06]];
  for (const [dt, a] of hits) {
    const f = rnd(0.95, 1.08);
    noise(t + dt, { type: 'bandpass', f: 1150 * f, q: 5, peak: 0.42 * a, decay: 0.045, wet: 0.05 });
    mode(t + dt, 620 * f, 0.22 * a, 0.07, { wet: 0.05 });
    mode(t + dt, 1530 * f, 0.08 * a, 0.04, { wet: 0.05 });
  }
}

export function lip() {
  if (!ac) return;
  const t = ac.currentTime;
  noise(t, { type: 'bandpass', f: 1400, q: 4, peak: 0.2, decay: 0.03, wet: 0.05 });
  mode(t, 700, 0.1, 0.05, { wet: 0.05 });
  noise(t + 0.02, { type: 'bandpass', f: 650, q: 2, peak: 0.06, attack: 0.03, decay: 0.2, wet: 0.05 });
}

/** Clipping a tree: a woody knock and a shiver of leaves. */
export function tree() {
  if (!ac) return;
  const t = ac.currentTime;
  mode(t, 240, 0.3, 0.08, { fEnd: 190 });
  noise(t, { type: 'bandpass', f: 760, q: 6, peak: 0.25, decay: 0.06 });
  for (let i = 0; i < 9; i++) {
    noise(t + rnd(0, 0.35), { type: 'bandpass', f: rnd(2500, 5500), q: 0.9, peak: rnd(0.04, 0.1), attack: 0.01, decay: rnd(0.06, 0.14), wet: 0.25 });
  }
}

/** Into the water: a deep plop, then spray and droplets. */
export function splash() {
  if (!ac) return;
  rolling(0);
  const t = ac.currentTime;
  mode(t, 650, 0.32, 0.12, { fEnd: 190 });
  noise(t, { type: 'lowpass', f: 900, q: 0.7, peak: 0.35, decay: 0.2 });
  noise(t + 0.02, { type: 'highpass', f: 2400, q: 0.6, peak: 0.12, attack: 0.04, decay: 0.55, wet: 0.25 });
  for (let i = 0; i < 7; i++) {
    const f = rnd(900, 2100);
    mode(t + rnd(0.08, 0.7), f, rnd(0.02, 0.06), 0.03, { fEnd: f * 1.7, wet: 0.2 });
  }
}

/**
 * Someone in the gallery yells after a big shot: a spoken line (the browser's own voice) over a
 * swell of crowd noise. Quietly does nothing if sound is off or the device has no voices.
 */
let voices = [];
const loadVoices = () => {
  const all = window.speechSynthesis?.getVoices() || [];
  voices = all.filter((v) => /^en[-_]/i.test(v.lang));
};
if (window.speechSynthesis) {
  loadVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
}
export function shout(text) {
  if (muted || !ac) return;
  const t = ac.currentTime;
  // the crowd: a murmur that rises, a few whoops and claps
  noise(t, { type: 'bandpass', f: 700, q: 0.5, peak: 0.05, attack: 0.35, decay: 1.6, wet: 0.5 });
  noise(t + 0.1, { type: 'bandpass', f: 1500, q: 0.8, peak: 0.025, attack: 0.3, decay: 1.2, wet: 0.5 });
  for (let i = 0; i < 40; i++) noise(t + 0.4 + Math.random() * 1.6, { type: 'bandpass', f: rnd(1000, 2400), q: 1.4, peak: rnd(0.01, 0.03), decay: 0.018, wet: 0.45 });
  const sy = window.speechSynthesis;
  if (!sy || !window.SpeechSynthesisUtterance) return;
  const u = new SpeechSynthesisUtterance(text);
  if (voices.length) u.voice = voices[Math.floor(Math.random() * voices.length)];
  u.rate = rnd(1.05, 1.25);
  u.pitch = rnd(0.8, 1.25);
  u.volume = 0.9;
  sy.cancel();
  sy.speak(u);
}

/** Gallery applause for a birdie or better. */
export function chime() {
  if (!ac) return;
  const t0 = ac.currentTime;
  const dur = 2.6;
  for (let i = 0; i < 230; i++) {
    const u = Math.random();
    const tt = u * dur;
    const env = Math.min(1, tt / 0.25) * Math.exp(-Math.max(0, tt - 0.6) / 0.8);
    if (Math.random() > env) continue;
    noise(t0 + tt, { type: 'bandpass', f: rnd(900, 2400), q: 1.4, peak: rnd(0.02, 0.06), decay: 0.018, wet: 0.45 });
  }
}

/** Background: wind in the trees and the odd bird. Call when a hole starts. */
export function ambience(windMph = 5) {
  if (!ac) return;
  if (!amb) {
    const s = ac.createBufferSource();
    s.buffer = brown;
    s.loop = true;
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 420;
    const g = ac.createGain();
    g.gain.value = 0;
    // Gusts: slow wobble on the level.
    const lfo = ac.createOscillator();
    lfo.frequency.value = 0.13;
    const depth = ac.createGain();
    lfo.connect(depth).connect(g.gain);
    lfo.start();
    s.connect(f).connect(g).connect(master);
    s.start();
    amb = { g, depth, f };
    const bird = () => {
      if (ac && ac.state === 'running' && !document.hidden) birdCall();
      setTimeout(bird, rnd(3500, 11000));
    };
    setTimeout(bird, 2500);
  }
  const level = 0.012 + clamp(windMph, 0, 25) * 0.0022;
  amb.g.gain.setTargetAtTime(level, ac.currentTime, 0.8);
  amb.depth.gain.setTargetAtTime(level * 0.6, ac.currentTime, 0.8);
  amb.f.frequency.setTargetAtTime(320 + windMph * 25, ac.currentTime, 0.8);
}

function birdCall() {
  const t = ac.currentTime;
  const base = rnd(2600, 4200);
  const notes = 2 + Math.floor(Math.random() * 4);
  const a = rnd(0.012, 0.03);
  for (let i = 0; i < notes; i++) {
    const tt = t + i * rnd(0.09, 0.16);
    mode(tt, base * rnd(0.9, 1.1), a, rnd(0.05, 0.09), { fEnd: base * rnd(1.15, 1.4), wet: 0.4 });
  }
}
