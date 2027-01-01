// Sound. The strikes, putts, the ball in the cup, applause, birds and wind are real recordings
// (CC0, from Freesound: see assets/sfx/CREDITS.md), shaped live for the club and the contact:
// a fat strike gets the ground's thump in front of a dull, heavy hit; a thin one stings; a mishit
// wood loses its ring. Until they've loaded (or if they can't be), and for everything else, the
// sound is synthesized: short noise bursts through filters plus a few decaying resonances.
let ac = null;
let master = null;
let wetBus = null;
let white = null;
let brown = null;
let amb = null;
let samples = null; // name → AudioBuffer, once loaded
let ambRec = null; // the recorded birds and wind, playing
let muted = false;
const VOLUME = 0.9;

/** Sound on/off. Remembered by the caller; safe to call before audio starts. */
export function setMuted(m) {
  muted = !!m;
  if (master) master.gain.setTargetAtTime(muted ? 0 : VOLUME, ac.currentTime, 0.03);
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
  if (ac && !samples) loadSamples();
}

/** What the gallery's voices are played through (see crowdsound.js), or null before the first tap. */
export const forCrowd = () => ac && { ac, master, wetBus, claps: () => HITS.applause.map((n) => samples?.[n]).filter(Boolean) };

// ---------------------------------------------------------------- recordings

const HITS = {
  driver: ['driver1', 'driver2', 'driver3', 'driver4', 'driver5'],
  iron: ['iron1', 'iron3', 'iron4', 'iron5', 'iron6', 'iron7', 'iron8'],
  fat: ['fat1', 'fat2', 'fat3', 'fat4', 'fat5'],
  thin: ['thin1', 'thin2'],
  putt: ['putt1', 'putt2', 'putt3', 'putt4'],
  cup: ['cup1', 'cup2'],
  applause: ['applause1', 'applause2'],
};
const LOOPS = ['birds', 'leaves', 'wind'];
let loading = false;

async function loadSamples() {
  if (loading) return;
  loading = true;
  const got = {};
  const fetchAll = (names, loop) =>
    Promise.all(
      names.map(async (n) => {
        try {
          const r = await fetch(`assets/sfx/${n}.mp3`);
          if (!r.ok) return;
          const ab = await r.arrayBuffer();
          // (the callback form: older Safari has no promise version)
          const b = await new Promise((ok) => ac.decodeAudioData(ab, ok, () => ok(null)));
          if (b) got[n] = loop ? seamless(b) : HITS.applause.includes(n) ? level(b, 0.5) : trimHit(b);
        } catch {
          /* that one stays synthesized */
        }
      })
    );
  // the strikes first (small), then the longer background loops
  await fetchAll(Object.values(HITS).flat(), false);
  samples = { ...got };
  await fetchAll(LOOPS, true);
  samples = { ...got };
  if (amb) startRecordedAmbience();
}

/**
 * A strike: mono, starting right at the hit, the tail faded out (no hiss after it), and set to the
 * same loudness over its first 80 ms (so recordings of the same kind of hit play equally loud).
 */
function trimHit(b) {
  const n = b.length;
  const m = new Float32Array(n);
  for (let c = 0; c < b.numberOfChannels; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < n; i++) m[i] += d[i] / b.numberOfChannels;
  }
  let pk = 0, pi = 0;
  for (let i = 0; i < n; i++) if (Math.abs(m[i]) > pk) { pk = Math.abs(m[i]); pi = i; }
  const sr = b.sampleRate;
  // back from the loudest point to where the hit starts
  let st = pi;
  const lim = Math.max(0, pi - Math.round(sr * 0.02));
  for (let i = pi; i > lim; i--) if (Math.abs(m[i]) > pk * 0.06) st = i;
  st = Math.max(0, st - Math.round(sr * 0.0015));
  const len = n - st;
  const out = ac.createBuffer(1, len, sr);
  const o = out.getChannelData(0);
  let e = 0;
  const w = Math.min(len, Math.round(sr * 0.08));
  for (let i = 0; i < w; i++) e += m[st + i] * m[st + i];
  const rms = Math.sqrt(e / (w || 1));
  // (peaks may go past 1 inside: very crisp strikes need it to sound as loud; the output compressor tames them)
  const k = Math.min(0.12 / (rms || 1), 2.5 / (pk || 1));
  const fadeAt = Math.round(len * 0.55);
  for (let i = 0; i < len; i++) {
    const f = i < fadeAt ? 1 : 0.5 + 0.5 * Math.cos((Math.PI * (i - fadeAt)) / (len - fadeAt));
    const fin = Math.min(1, i / (sr * 0.0005)); // no click at the very start
    o[i] = m[st + i] * k * f * fin;
  }
  return out;
}

/** Scale a recording to a given loudness (RMS). */
function level(b, peakTo) {
  let pk = 0;
  for (let c = 0; c < b.numberOfChannels; c++) for (const v of b.getChannelData(c)) pk = Math.max(pk, Math.abs(v));
  const k = peakTo / (pk || 1);
  for (let c = 0; c < b.numberOfChannels; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < d.length; i++) d[i] *= k;
  }
  return b;
}

/** A background recording made into a seamless loop (its end crossfaded into its start), level matched. */
function seamless(b) {
  const sr = b.sampleRate;
  const xf = Math.min(Math.round(sr * 2.5), Math.floor(b.length / 3));
  const skip = Math.round(sr * 0.06); // the cut's first frames
  const len = b.length - skip - xf;
  const out = ac.createBuffer(b.numberOfChannels, len, sr);
  let rms = 0;
  for (let c = 0; c < b.numberOfChannels; c++) {
    const d = b.getChannelData(c);
    const o = out.getChannelData(c);
    for (let i = 0; i < len; i++) o[i] = d[skip + i];
    // the last xf samples fade out over the first xf, which fade in (equal power)
    for (let i = 0; i < xf; i++) {
      const a = Math.sin((0.5 * Math.PI * i) / xf);
      const z = Math.cos((0.5 * Math.PI * i) / xf);
      o[i] = d[skip + i] * a + d[skip + len + i] * z;
    }
    for (let i = 0; i < len; i++) rms += o[i] * o[i];
  }
  rms = Math.sqrt(rms / (len * b.numberOfChannels));
  const k = 0.1 / (rms || 1);
  for (let c = 0; c < out.numberOfChannels; c++) {
    const o = out.getChannelData(c);
    for (let i = 0; i < len; i++) o[i] *= k;
  }
  return out;
}

const pick = (list) => samples?.[list[Math.floor(Math.random() * list.length)]];

/** Play a recording: { gain, rate, lp (low-pass Hz), hp (high-pass Hz), wet, at }. */
function playRec(buf, { gain = 1, rate = 1, lp, hp, wet = 0.12, at = ac.currentTime } = {}) {
  if (!buf) return;
  const s = ac.createBufferSource();
  s.buffer = buf;
  s.playbackRate.value = rate;
  let node = s;
  if (lp) {
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = lp;
    f.Q.value = 0.6;
    node = node.connect(f);
  }
  if (hp) {
    const f = ac.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = hp;
    f.Q.value = 0.6;
    node = node.connect(f);
  }
  const g = ac.createGain();
  g.gain.value = gain;
  node.connect(g);
  out(g, wet);
  s.start(at);
}

/**
 * Birds now and then, the leaves stirring and the wind itself rising with its speed.
 * The birds come and go: a few seconds of song at a random level, then a while of quiet.
 */
function startRecordedAmbience() {
  if (!samples?.birds || ambRec) return;
  const loop = (buf) => {
    const s = ac.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    const g = ac.createGain();
    g.gain.value = 0;
    s.connect(g).connect(master);
    s.start(ac.currentTime, Math.random() * buf.duration);
    return { s, g };
  };
  const birds = loop(samples.birds);
  const leaves = samples.leaves && loop(samples.leaves);
  const wind = samples.wind && loop(samples.wind);
  // gusts: a slow swell on the wind and leaves (deeper the windier it is)
  const lfo = ac.createOscillator();
  lfo.frequency.value = 0.09;
  const gust = ac.createGain();
  gust.gain.value = 0;
  lfo.connect(gust);
  if (wind) gust.connect(wind.g.gain);
  lfo.start();
  ambRec = { birds: birds.g, leaves: leaves?.g, wind: wind?.g, gust, birdLevel: 0.03 };
  // the synthesized wind and birds give way
  amb.g.gain.setTargetAtTime(0, ac.currentTime, 1);
  amb.depth.gain.setTargetAtTime(0, ac.currentTime, 1);
  setAmbienceWind(amb.mph);
  const song = () => {
    if (!ac) return;
    const t = ac.currentTime;
    const on = rnd(1.2, 3.8); // seconds of song
    const level = ambRec.birdLevel * rnd(0.25, 1); // near or far
    const g = ambRec.birds.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.setTargetAtTime(level, t, 0.35);
    g.setTargetAtTime(0, t + on, 0.6);
    setTimeout(song, (on + rnd(5, 16)) * 1000); // then quiet for a while
  };
  setTimeout(song, rnd(1500, 5000));
}

function setAmbienceWind(mph) {
  if (!ambRec) return;
  const w = clamp(mph / 22, 0, 1);
  const t = ac.currentTime;
  // (quiet, sitting under everything else; near silent on a calm day, building with the wind)
  const windLevel = 0.045 * w * w;
  ambRec.leaves?.gain.setTargetAtTime(0.004 + 0.03 * w, t, 1.2);
  ambRec.wind?.gain.setTargetAtTime(windLevel, t, 1.2);
  ambRec.gust.gain.setTargetAtTime(windLevel * 0.5, t, 1.2);
  ambRec.birdLevel = 0.035 - 0.012 * w; // (birds quieten a little in a strong wind)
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
  if (club?.putter && samples?.putt1) {
    // A real putter "tock": louder for a firmer stroke; off the toe, duller and lower.
    const g = clamp(0.16 + (opts.rollMph || 0) / 20, 0.16, 0.5);
    const off = q < 0.7;
    playRec(pick(HITS.putt), { gain: g, rate: (off ? 0.93 : 1) * rnd(0.98, 1.03), lp: off ? 1700 : null, wet: 0.05, at: t });
    return;
  }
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
  const wood = !!club?.wood;
  const fat = label === 'Heavy' || label === 'Chunked';
  const thin = label === 'Thin' || label === 'Topped';
  const turf = opts.lie && opts.lie !== 'tee' && opts.lie !== 'green';

  // Fat: the club hits the ground first — a thump before a muffled strike.
  const tb = fat ? t + 0.018 : t;
  if (fat) {
    noise(t, { type: 'lowpass', f: 380, q: 0.7, peak: 0.7, decay: 0.09, buf: brown, wet: 0.1 });
    noise(t, { type: 'bandpass', f: 900, q: 0.6, peak: 0.35, decay: 0.12, wet: 0.1 });
  }
  if (samples?.driver1 && samples?.iron1) {
    recordedStrike({ tb, q, loud, wood, fat, thin, label });
    afterStrike(tb, { loud, wood, fat, turf, lie: opts.lie });
    return;
  }
  const crisp = fat ? 0.45 : 1;
  const flush = wood && label === 'Pure';
  if (flush) {
    noise(tb, { type: 'lowpass', f: 170, q: 0.8, peak: 0.85, decay: 0.13, buf: brown, wet: 0.2 });
    noise(tb, { type: 'highpass', f: 1300, q: 0.6, peak: 0.9, decay: 0.016, wet: 0.35 });
    noise(tb + 0.004, { type: 'bandpass', f: 2400, q: 0.9, peak: 0.45, decay: 0.06, wet: 0.5 });
    for (const [f, a, d] of [[2950, 0.16, 0.2], [4400, 0.1, 0.15], [5900, 0.07, 0.11]]) mode(tb, f * rnd(0.99, 1.01), a, d, { wet: 0.4 });
    noise(tb + 0.03, { type: 'highpass', f: 2200, q: 0.5, peak: 0.05, attack: 0.02, decay: 0.7, wet: 0.9 }); // the crack echoing off the trees
  }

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

  afterStrike(tb, { loud, wood, fat, turf, lie: opts.lie });
}

/**
 * The strike itself, from the recordings. Woods: the titanium crack and ring; a mishit wood
 * (off the toe or heel, or a shank) loses the ring and goes dead and lower. Irons: the short,
 * compressed click; fat = a heavy, dull hit after the ground's thump; thin = a light click
 * that stings (the club rings in your hands).
 */
function recordedStrike({ tb, q, loud, wood, fat, thin, label }) {
  const off = !fat && !thin && (q < 0.7 || label === 'Toe' || label === 'Heel' || label === 'Shank');
  const r = () => rnd(0.97, 1.03);
  if (fat) {
    playRec(pick(HITS.fat), { gain: 0.32 * loud, rate: (wood ? 0.88 : 0.95) * r(), lp: wood ? 2200 : 3200, at: tb });
  } else if (thin) {
    playRec(pick(HITS.thin), { gain: 1.15 * loud, rate: (wood ? 0.9 : 1) * r(), at: tb });
    // the sting
    for (const [f, a, d] of [[1650, 0.08, 0.12], [2550, 0.05, 0.08]]) mode(tb, f * r(), a * loud, d);
  } else if (off) {
    // (a wood: the fuller of the two driver recordings; the other is nearly all ring, which is what goes)
    if (wood) playRec(samples.driver2 || pick(HITS.driver), { gain: 0.5 * loud, rate: 0.82 * r(), lp: 2000, at: tb });
    else playRec(pick(HITS.iron), { gain: 1.25 * loud, rate: 0.9 * r(), lp: 3000, at: tb });
    playRec(pick(HITS.fat), { gain: 0.3 * loud, rate: 1.1, hp: 250, at: tb });
  } else {
    const flush = label === 'Pure';
    playRec(pick(wood ? HITS.driver : HITS.iron), { gain: loud, rate: r(), wet: wood ? 0.2 : 0.12, at: tb });
    // a flush driver cracks off the trees
    if (wood && flush) noise(tb + 0.03, { type: 'highpass', f: 2200, q: 0.5, peak: 0.05, attack: 0.02, decay: 0.7, wet: 0.9 });
  }
}

/** What follows any strike: the divot or the sand, and the follow-through. */
function afterStrike(tb, { loud, wood, fat, turf, lie }) {
  // Divot: grass and soil torn after the ball (irons off the turf), sand blast from a bunker.
  if (lie === 'bunker') {
    noise(tb, { type: 'bandpass', f: 1400, q: 0.5, peak: 0.55, attack: 0.004, decay: 0.25, wet: 0.15 });
    noise(tb + 0.01, { type: 'lowpass', f: 500, q: 0.7, peak: 0.3, decay: 0.12, buf: brown });
  } else if (turf && !wood && !fat) {
    noise(tb + 0.006, { type: 'bandpass', f: 1100, q: 0.6, peak: (samples ? 0.14 : 0.22) * loud, attack: 0.004, decay: 0.09, fEnd: 500 });
    noise(tb + 0.006, { type: 'lowpass', f: 300, q: 0.7, peak: (samples ? 0.15 : 0.25) * loud, decay: 0.05, buf: brown });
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
  } else if (surface === 'waste') {
    // baked ground: a hard little knock, and grit
    mode(t, 210 * rnd(0.9, 1.1), 0.6 * a, 0.022, { fEnd: 130, wet: 0.08 });
    noise(t, { type: 'bandpass', f: 2100, q: 0.6, peak: 0.24 * a, attack: 0.002, decay: 0.07 });
  } else if (surface === 'rough') {
    noise(t, { type: 'lowpass', f: 250, q: 0.7, peak: 0.28 * a, decay: 0.05, buf: brown });
    noise(t, { type: 'bandpass', f: 2600, q: 0.5, peak: 0.08 * a, attack: 0.005, decay: 0.1 });
  } else {
    // A ball landing on turf: a short, dull thump (the ball and the ground giving), a soft brush
    // of the grass, and on a firm green a little more knock to it.
    const green = surface === 'green';
    mode(t, (green ? 150 : 125) * rnd(0.95, 1.05), 0.7 * a, 0.028, { fEnd: green ? 95 : 80, wet: 0.06 });
    noise(t, { type: 'lowpass', f: green ? 1400 : 1000, q: 0.7, peak: (green ? 0.32 : 0.26) * a, decay: 0.02, wet: 0.06 });
    noise(t + 0.002, { type: 'bandpass', f: 3200, q: 0.6, peak: 0.03 * a, attack: 0.004, decay: 0.05, wet: 0.06 });
  }
}

/** A rolling ball makes next to no sound on grass: kept (and silent) for its callers. */
export function rolling() {}

/** Your own heart, when it matters: two soft thumps, low down. hard: 0 to 1. */
export function heartbeat(hard) {
  if (!ac) return;
  const t = ac.currentTime;
  const loud = 0.3 * hard + 0.4 * hard ** 3;
  const gap = 0.19 - 0.05 * hard;
  for (const [dt, a] of [[0, 1], [gap, 0.6]]) {
    mode(t + dt, 62, loud * a, 0.07 + 0.03 * hard, { wet: 0, fEnd: 40 });
    if (hard > 0.5) mode(t + dt, 96, 0.14 * (hard - 0.5) * a, 0.05, { wet: 0, fEnd: 55 }); // (so a phone's little speaker has something to say)
  }
}

/** Into the cup: a hollow plastic knock, then a few rattles. */
export function cup() {
  if (!ac) return;
  const t = ac.currentTime;
  if (samples?.cup1) {
    // As the ball hits the bottom (a moment after it tips over the lip): the hollow plastic "clunk"
    // of the cup ringing, and the real ball rattling in a cup on top of it.
    const tb = t + 0.15;
    const f = rnd(0.96, 1.05);
    for (const [dt, a] of [[0, 1], [0.085, 0.35]]) {
      noise(tb + dt, { type: 'bandpass', f: 1150 * f, q: 5, peak: 0.3 * a, decay: 0.05, wet: 0.08 });
      mode(tb + dt, 620 * f, 0.2 * a, 0.09, { wet: 0.08 });
      mode(tb + dt, 1530 * f, 0.07 * a, 0.05, { wet: 0.08 });
      mode(tb + dt, 310 * f, 0.1 * a, 0.07, { wet: 0.08 }); // the cup's hollow body
    }
    playRec(pick(HITS.cup), { gain: 0.28, rate: rnd(0.96, 1.04), wet: 0.05, at: tb });
    return;
  }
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

/** Off bare rock: a hard, high crack with a little of the cliff behind it. */
export function rock(speed = 10) {
  if (!ac) return;
  const t = ac.currentTime;
  const a = clamp(speed / 18, 0.1, 1);
  mode(t, 1900 * rnd(0.92, 1.08), 0.35 * a, 0.018, { fEnd: 1500, wet: 0.3 });
  mode(t, 820, 0.25 * a, 0.03, { fEnd: 600, wet: 0.3 });
  noise(t, { type: 'bandpass', f: 3400, q: 0.8, peak: 0.22 * a, decay: 0.02, wet: 0.3 });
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

/** Gallery applause for a birdie or better. */
export function chime() {
  if (!ac) return;
  if (samples?.applause1) {
    playRec(pick(HITS.applause), { gain: 0.5, wet: 0.2 });
    return;
  }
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
    amb = { g, depth, f, mph: windMph };
    const bird = () => {
      if (ac && ac.state === 'running' && !document.hidden && !ambRec) birdCall();
      setTimeout(bird, rnd(3500, 11000));
    };
    setTimeout(bird, 2500);
  }
  amb.mph = windMph;
  if (ambRec) {
    setAmbienceWind(windMph);
    return;
  }
  if (samples?.birds) {
    startRecordedAmbience();
    return;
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
