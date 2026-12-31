// What the gallery makes of your golf: how many come to watch, and what they do and say about each shot.
import { crowdSound as say } from './crowdsound.js';
import { dist } from './util.js';
import { greatOne } from './scenes.js';

/**
 * How much of a stir you're making, 0 to 1: it builds with every good hole and drifts off with the bad ones; being up the
 * leaderboard brings people over whatever you've just done. scores: what you've made so far. place: in a tournament, where you stand.
 */
export function buzzOf(scores, holes, place = null) {
  let b = 0.16;
  scores.forEach((s, i) => {
    if (s == null || !holes[i]) return;
    const d = s - holes[i].par;
    b += d <= -2 ? 0.34 : d === -1 ? 0.18 : d === 0 ? 0.04 : d === 1 ? -0.07 : -0.13;
    b = Math.min(1, Math.max(0.03, b));
  });
  if (place != null && scores.length) b = Math.max(b, place === 1 ? 0.72 : place <= 3 ? 0.58 : place <= 5 ? 0.48 : place <= 10 ? 0.34 : 0) + (scores.length >= holes.length - 1 && place <= 5 ? 0.15 : 0);
  return Math.min(1, b);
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
  /** Quiet as he swings; talking again once it's away. */
  hush(on, watching = on) {
    this.g.watching = watching;
    say.hush(on);
  }

  /** It's away. s: { putt, T, contact, from, left, end, went, reach, tee, par, at } */
  struck(s) {
    this.said = {};
    this.near = !s.putt && s.T > 1 && s.left < 4.5 && s.from > 25;
    if (s.putt || s.T < 1.6) return;
    const lost = s.end === 'water' || s.end === 'ob';
    const at = s.at;
    if (lost || s.contact < 0.55) this.do('struck', { at, reach: 60, time: 1.2 }, ['ooh', 0.35, 0.7]);
    else if (greatOne(s) && s.contact > 0.8) this.do('struck', { clap: 0.8, up: 0.12, at, reach: 70, time: 2.8, wait: 0.45 }, ['cheer', 0.45, 0.5], ['clap', 0.75, 0.8]);
    else if (s.contact > 0.8) this.do('struck', { clap: 0.35, at, reach: 60, time: 2, wait: 0.7 }, ['clap', 0.32, 1]);
  }
  /** Down it comes, close to the flag. */
  landed(at) {
    if (this.near) this.do('land', { up: 0.2, clap: 0.2, at, reach: 60, time: 1.6 }, ['ooh', 0.85]);
  }
  lip(at) {
    this.do('lip', { at, reach: 60, time: 1 }, ['groan', 1]);
    this.lipped = true;
  }
  lost(at) {
    this.do('lost', { at, reach: 80, time: 1 }, ['groan', 0.9, 0.15]);
  }
  /** It's stopped. s: { putt, from (yd), left (yd), lie, over: strokes over par if the next went in, at } */
  rest(s) {
    const { at } = s;
    const lipped = this.lipped;
    this.lipped = false;
    const ft = s.left * 3;
    if (s.putt) {
      if (lipped) return;
      const was = s.from * 3;
      if (was < 14 && was > 2) this.do('rest', { at, reach: 60, time: 1 }, ['groan', was < 8 ? 0.9 : 0.6]);
      else if (was >= 14 && ft < 3) this.do('rest', { clap: 0.6, at, reach: 60, time: 2 }, ['ooh', 0.45], ['clap', 0.4, 0.5]);
      return;
    }
    if (s.lie === 'bunker' || s.lie === 'deep') return void this.do('rest', { at, reach: 60, time: 1 }, ['groan', 0.45]);
    if (s.lie !== 'green' && s.lie !== 'fringe') return;
    if (s.from < 12) return void (ft < 5 && this.do('rest', { clap: 0.5, at, reach: 60, time: 2 }, ['clap', 0.4]));
    if (ft <= 6) this.do('rest', { clap: 0.95, up: 0.4, at, reach: 90, time: 4 }, ['cheer', 0.95], ['clap', 1, 0.25], ['clap', 0.7, 1.7]);
    else if (ft <= 15) this.do('rest', { clap: 0.85, up: 0.1, at, reach: 80, time: 3.2 }, ['cheer', 0.45], ['clap', 0.85, 0.15]);
    else if (ft <= 35) this.do('rest', { clap: 0.6, at, reach: 70, time: 2.6 }, ['clap', 0.55, 0.1]);
    else this.do('rest', { clap: 0.3, at, reach: 60, time: 2 }, ['clap', 0.3, 0.1]);
  }
  /** In the hole. s: { over, strokes, putt, from (yd), at } */
  holed(s) {
    this.lipped = false;
    const { at, over } = s;
    const ft = s.from * 3;
    const wild = s.strokes === 1 || over <= -2 || (!s.putt && s.from > 9) || (over < 0 && ft > 35);
    if (wild) this.do('holed', { clap: 0.25, up: 0.95, at, reach: 400, time: 6.5 }, ['roar', 1, 0.12], ['clap', 1, 0.7], ['clap', 1, 2.4], ['cheer', 0.7, 2.6]);
    else if (over < 0) this.do('holed', { clap: 0.55, up: 0.5, at, reach: 160, time: 4.6 }, ['cheer', 1, 0.12], ['clap', 1, 0.35], ['clap', 0.8, 1.9]);
    else if (over === 0) this.do('holed', { clap: 0.85, up: ft > 15 ? 0.3 : 0.03, at, reach: 90, time: 3.4 }, ...(ft > 15 ? [['cheer', 0.7, 0.12]] : []), ['clap', ft > 15 ? 0.9 : 0.6, 0.3]);
    else this.do('holed', { clap: over > 1 ? 0.2 : 0.45, at, reach: 60, time: 2 }, ['clap', over > 1 ? 0.16 : 0.32, 0.4]);
  }
}
