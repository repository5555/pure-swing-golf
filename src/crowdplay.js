// What the gallery makes of your golf: what they do and say about each shot, in proportion to how much it matters (see moment.js).
import { crowdSound as say } from './crowdsound.js';
import { dist, clamp } from './util.js';
import { greatOne } from './scenes.js';
import { worth } from './moment.js';

/** How well it's been going, 0 to 1: it builds with every good hole and drifts off with the bad ones. scores: what you've made so far. */
export function formOf(scores, holes) {
  let b = 0;
  scores.forEach((s, i) => {
    if (s == null || !holes[i]) return;
    const d = s - holes[i].par;
    b = clamp(b * 0.94 + (d <= -2 ? 0.45 : d === -1 ? 0.24 : d === 0 ? 0.05 : d === 1 ? -0.1 : -0.2), 0, 1);
  });
  return b;
}

/** gallery: the people (crowd.js); eye(): where we're watching from ({ x, y }). */
export class CrowdPlay {
  constructor(gallery, eye) {
    this.g = gallery;
    this.eye = eye;
    this.said = {};
  }
  /** They clap (clap, up: how many of them), and are heard: [what, how much, how long after] … */
  do(key, { clap = 0, up = 0, at, reach = 130, time = 3, wait = 0 }, ...sounds) {
    this.said[key] = [{ clap, up, at, reach, time, wait }, sounds];
    if (!this.g.on) return;
    this.g.react({ clap, up, at, reach, time, wait });
    const e = this.eye();
    const far = Math.max(0, dist(e.x, e.y, at.x, at.y) - 12);
    for (const [what, how, wait = 0] of sounds) say.say(what, how, far, wait);
  }
  /** In a replay: the same again. */
  again(key) {
    const s = this.said[key];
    if (s) this.do(key, s[0], ...s[1]);
  }
  /** What kind of moment it is (see moment.js), and whether he's putting. */
  set(moment) {
    this.m = moment;
  }
  get heat() {
    return this.m?.heat ?? 0.15;
  }
  /** Quiet as he swings; talking again once it's away. A putt that matters: not a word from the moment he's over it. */
  hush(on, watching = on, putt = false) {
    this.g.watching = watching;
    this.g.hushed = on; // (and the marshal's paddle goes up)
    // (and the phones come out: the bigger the moment, the more of them)
    this.g.film = 0.05 + 0.5 * this.heat;
    // (and with a putt that matters, hands are clasped: nobody can stand it)
    this.g.dread = putt && watching ? clamp((this.heat - 0.3) * 1.3, 0, 0.75) : 0;
    say.hush(on || (putt && this.heat > 0.4));
  }
  /**
   * They make of it what it's worth, 0 (hardly a ripple) to 1 (the loudest there is), all of it growing out of the one number: first a
   * few clapping, then all of them, then voices, arms up, and only right at the top of it a roar.
   */
  cheer(key, v, at, wait = 0) {
    // (as excitable as they've been told to be: 50 is as it comes, 100 has them leaping at anything good)
    const w = Math.min(100, this.g.wild * (this.g.tone || 1));
    v = clamp(w < 50 ? v * (0.35 + (0.65 * w) / 50) : v * (1 + (w - 50) / 60) + ((w - 50) / 50) * 0.1 * Math.min(1, v * 5), 0, 1);
    this.g.spring = v; // how high they jump
    const up = clamp((v - 0.3) / 0.55, 0, 1) * 0.96;
    const heard = [['clap', clamp(0.12 + v * 1.05, 0, 1), wait + 0.35 - 0.2 * v]];
    if (v > 0.45) heard.push(['clap', v, wait + 1.7]);
    if (v > 0.3) heard.push(['cheer', clamp((v - 0.18) * 1.15, 0, 1), wait + 0.12]);
    if (v > 0.78) heard.push(['roar', clamp(0.55 + (v - 0.78) * 2.05, 0, 1), wait + 0.1], ['clap', 1, wait + 3.1], ['cheer', 0.7, wait + 2.7]);
    if (v > 0.97) heard.push(['roar', 0.65, wait + 3.4], ['clap', 1, wait + 4.8], ['clap', 0.8, wait + 6.6]);
    this.do(key, { clap: clamp(v * 2.1, 0.12, 0.95) * (1 - 0.7 * up), up, at, reach: 55 + 345 * v * v, time: 1.5 + 5.5 * v + (v > 0.97 ? 2.5 : 0), wait }, ...heard);
  }
  /** And the other thing: 0 (a murmur) to 1 (it's gone, and they can't believe it). */
  moan(key, v, at, wait = 0) {
    v = clamp(v, 0, 1);
    this.do(key, { at, reach: 60, time: 1 }, ...(v > 0.75 ? [['ooh', 0.7, wait]] : []), ['groan', 0.2 + 0.8 * v, wait + (v > 0.75 ? 0.45 : 0.1)]);
  }

  /** It's away. s: { putt, T, contact, from, left, end, went, reach, tee, par, at } */
  struck(s) {
    this.said = {};
    this.near = !s.putt && s.T > 1 && s.left < 4.5 && s.from > 25;
    if (s.putt || s.T < 1.6) return;
    const lost = s.end === 'water' || s.end === 'ob';
    const { at } = s;
    const h = this.heat;
    if (lost || s.contact < 0.55) this.do('struck', { at, reach: 60, time: 1.2 }, ['ooh', 0.2 + 0.3 * h, 0.7]);
    else if (greatOne(s) && s.contact > 0.8) this.cheer('struck', 0.24 + 0.36 * h, at, 0.45);
    else if (s.contact > 0.8) this.cheer('struck', 0.08 + 0.2 * h, at, 0.75);
  }
  /** Down it comes, close to the flag. */
  landed(at) {
    if (this.near) this.do('land', { up: 0.25 * this.heat, clap: 0.1, at, reach: 60, time: 1.6 }, ['ooh', 0.45 + 0.5 * this.heat]);
  }
  lip(at) {
    this.moan('lip', 0.45 + 0.5 * this.heat, at);
    this.lipped = true;
  }
  lost(at) {
    this.moan('lost', 0.3 + 0.5 * this.heat, at, 0.1);
  }
  /** It's stopped. s: { putt, from (yd), left (yd), lie, over: strokes over par if the next went in, at, gone: that was for the win } */
  rest(s) {
    const { at } = s;
    const lipped = this.lipped;
    this.lipped = false;
    const ft = s.left * 3;
    const h = this.heat;
    if (s.putt) {
      if (s.gone) return this.moan('rest', 1, at);
      if (lipped) return;
      const was = s.from * 3;
      // (a short one missed; or a long one that all but went in)
      if (was < 14 && was > 2) this.moan('rest', (was < 8 ? 0.35 : 0.2) + 0.5 * h, at);
      else if (was >= 14 && ft < 3) this.do('rest', { clap: 0.45, at, reach: 60, time: 2 }, ['ooh', 0.2 + 0.5 * h], ['clap', 0.22 + 0.25 * h, 0.6]);
      return;
    }
    if (s.lie === 'bunker' || s.lie === 'deep') return this.moan('rest', 0.1 + 0.35 * h, at);
    if (s.lie !== 'green' && s.lie !== 'fringe') return;
    if (s.from < 12) return void (ft < 5 && this.cheer('rest', 0.16 + 0.2 * h, at));
    // (how close, for how far it came)
    const good = ft <= 3 ? 0.62 : ft <= 6 ? 0.5 : ft <= 15 ? 0.34 : ft <= 35 ? 0.2 : 0.09;
    this.cheer('rest', good * (0.62 + 0.75 * h), at);
  }
  /** In the hole. s: { over, strokes, putt, from (yd), at, win: that's won it, lead: that's the lead } */
  holed(s) {
    this.lipped = false;
    const q = worth(s);
    this.cheer('holed', q * (0.62 + 0.62 * this.heat) + (s.win ? 0.3 + 0.42 * this.heat : 0) + (s.lead ? 0.28 * this.heat : 0), s.at);
  }
}
