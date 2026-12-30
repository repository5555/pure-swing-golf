// The man you're paired with in the tournament. What he takes at each hole is settled beforehand (see field.js); here his
// shots are laid out to come to exactly that (fairways and greens when it's a good one, sand, rough and an extra putt when
// it isn't), and played for you to watch with the same cameras and swings as the start screen (see show.js).
import * as THREE from 'three';
import { Show } from './show.js';
import { headingTo, clamp } from './util.js';
import { finishFor } from './scenes.js';
import { surfaceAt, lieAt } from './course.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const THROUGH = { stage: 'through', t: 5, topB: 1, tD: 0.25 };

/** His shots at a hole, `score` of them, the last one in: [{ from, to, lie, on (where it finishes), holed }]. */
export function layOut(hole, score, levelAt) {
  const { pin, par } = hole;
  const tee = { x: hole.tee.x, y: hole.tee.y - 1 };
  const over = score - par;
  const on = (p) => surfaceAt(hole, p.x, p.y);
  // how many putts, and so how many to get there; the rest are chips from round the green
  let putts = over < -1 ? (par === 5 && score > 2 ? 1 : 0) : over === -1 ? 1 : over === 0 ? (Math.random() < 0.75 ? 2 : 1) : over === 1 ? pick([2, 3]) : 2;
  putts = Math.min(putts, score - 1);
  const full = Math.max(1, score - putts); // (to the green, or into the hole)
  const legs = Math.min(par - 2, full); // (full shots, on schedule)
  const chips = full - legs;
  const total = far(tee, pin);
  const near = (from, to, ok, tries = 300) => {
    for (let k = 0; k < tries; k++) {
      const a = Math.random() * 6.2832;
      const d = from + Math.random() * (to - from);
      const p = { x: pin.x + Math.cos(a) * d, y: pin.y + Math.sin(a) * d };
      if (ok(p)) return p;
    }
    return null;
  };
  const flat = (p) => Math.abs(levelAt(p.x, p.y) - levelAt(pin.x, pin.y)) < 2.4;
  const spots = [tee];
  // down the hole: along its middle, a bit to one side; into the rough now and then if it's not going well
  const line = hole.centerline?.length > 1 ? hole.centerline.map(([x, y]) => ({ x, y })) : [tee, pin];
  const along = (d) => {
    // the point of the middle of the hole this far from the tee
    let best = null;
    for (let i = 1; i < line.length; i++)
      for (let k = 0; k <= 1; k += 0.04) {
        const p = { x: line[i - 1].x + (line[i].x - line[i - 1].x) * k, y: line[i - 1].y + (line[i].y - line[i - 1].y) * k };
        const off = Math.abs(far(p, tee) - d);
        if (!best || off < best.off) best = { ...p, off };
      }
    return best;
  };
  for (let n = 1; n < legs; n++) {
    const goal = legs === 2 ? Math.min(248, total - 60) : n === 1 ? Math.min(250, total * 0.52) : Math.min(total - 45, Math.max(total * 0.72, total - 105));
    const want = over > 0 && Math.random() < 0.5 ? ['rough', 'firstcut', 'fairway'] : ['fairway', 'firstcut'];
    let got = null;
    for (let k = 0; k < 240 && !got; k++) {
      const c = along(goal - (k % 40) * 1.5 + Math.random() * 10);
      const wide = (want[0] === 'rough' && k < 160 ? 14 + Math.random() * 10 : Math.random() * 11) * pick([-1, 1]);
      const p = { x: c.x + wide, y: c.y + (Math.random() - 0.5) * 6 };
      if ((k < 160 ? want.slice(0, 1) : want).includes(on(p))) got = p;
    }
    spots.push(got || along(goal));
  }
  // to the green, or beside it and on from there
  const first = putts === 1 ? [0.5, over < 0 ? 6 : 2.6] : putts === 2 ? [3.5, 11] : [9, 15];
  const green = () => near(...first, (p) => on(p) === 'green') || near(0.6, 9, (p) => on(p) === 'green') || { x: pin.x + 1, y: pin.y };
  for (let k = 0; k < chips; k++) {
    const kind = Math.random() < 0.4 ? ['bunker'] : ['rough', 'firstcut', 'fringe'];
    const ok = (p) => kind.includes(on(p)) && flat(p);
    spots.push(near(7, 26, ok) || near(6, 30, (p) => ['rough', 'firstcut', 'fringe', 'fairway', 'bunker'].includes(on(p)) && flat(p)) || green());
  }
  if (putts) {
    spots.push(green());
    for (let k = putts - 1; k > 0; k--) spots.push(near(k === 2 ? 1.3 : 0.35, k === 2 ? 2.4 : 0.95, (p) => on(p) === 'green') || { x: pin.x + 0.6, y: pin.y });
  }
  spots.push({ x: pin.x, y: pin.y });
  return spots.slice(1).map((to, i) => ({
    from: spots[i], to, lie: i ? lieAt(hole, spots[i].x, spots[i].y) : 'tee', on: on(to), holed: i === spots.length - 2, left: far(to, pin),
  }));
}

export class Partner extends Show {
  /** him: () => { wear, build }; sfx: the sounds; say(shot, n): what's on the screen under it. */
  constructor(sv, G, clubs, { sfx, say }) {
    super(sv, G, clubs);
    Object.assign(this, { sfx, say, rate: 1, done: null });
  }

  /** Play these for us to watch, then done(). */
  run(look, shots, par, done) {
    const { sv } = this;
    if (!shots.length || !sv.golfer.be(look)) return false;
    this.on = true;
    this.par = par;
    this.rate = 1;
    this.done = done;
    this.begin();
    this.steps = shots.flatMap((s) => this.stepsFor(s));
    this.i = -1;
    this.next();
    return true;
  }

  next() {
    this.i++;
    if (this.i >= this.steps.length) return this.end();
    this.t = 0;
    const s = this.steps[this.i];
    if (s.go?.() === false) this.next(); // (no good view of it: straight on)
  }

  tick(dt) {
    super.tick(dt * this.rate);
  }

  /** That's him done for now (or we've seen enough): he makes way. */
  end(quiet = false) {
    if (!this.on) return;
    this.clean();
    this.sv.golfer.be(null);
    this.sv.mode = 'address';
    this.sv.snapCamera = true;
    const { done } = this;
    this.done = null;
    this.stop();
    if (!quiet) done?.();
  }

  /** The start of each shot: what's left from the last one put away. */
  fresh(s, n, club) {
    this.clean();
    this.sv.trailPts = [];
    const { pin } = this.hole;
    this.play({ ball: { ...s.from, z: 0 }, aim: headingTo(s.from.x, s.from.y, s.to.x, s.to.y), club, lie: s.lie });
    this.say(s, n, club, far(s.from, pin));
  }

  stepsFor(s) {
    const all = far(s.from, s.to);
    if (s.lie === 'green') return this.puttFrom(s, all);
    return this.swingFrom(s, all);
  }

  swingFrom(s, all) {
    const { sv } = this;
    const { pin } = this.hole;
    const near = all < 45;
    const sand = s.lie === 'bunker';
    const irons = this.clubs.filter((c) => !c.putter && c.id !== 'DR').sort((a, b) => a.carry - b.carry);
    const club = near ? this.clubs.find((c) => c.id === 'SW') || irons[0] : s.lie === 'tee' && this.par > 3 ? this.clubs[0] : irons.find((c) => c.carry >= all - 6) || irons[irons.length - 1];
    const b = near ? (sand ? 0.7 : clamp(0.3 + all * 0.012, 0.35, 0.8)) : 0.98;
    const beat = { back: 0.5, down: near ? 1.15 : 1.3, hit: near ? 1.45 : 1.62, b, tD: 0.25 };
    const run = near ? all * (sand ? 0.25 : 0.4) : s.lie === 'tee' && this.par > 3 ? 18 : Math.min(6, all * 0.05);
    const T = near ? 0.75 + all * (sand ? 0.045 : 0.034) : 2.3 + all / 62;
    const toGreen = far(s.to, pin) < 40;
    const aim = headingTo(s.from.x, s.from.y, s.to.x, s.to.y);
    const good = s.holed || (s.on === 'green' && s.left < (near ? 1.2 : 3.5));
    const bad = !near && (s.on === 'bunker' || (s.on === 'rough' && toGreen));
    const steps = [{
      T: beat.hit + (near ? T + 2.7 : T * 0.42),
      go: () => {
        this.fresh(s, s.n, club);
        // (always some view of him: if he can't be seen there, the shot's told instead)
        return sv.stepUp(this.G, { act: null, views: this.look(near ? 'near' : 'swing', near ? ['line', 'quarter', 'side', 'front', 'low'] : ['quarter', 'behind', 'low', 'side', 'far']) });
      },
      swing: (t) => this.strokeAt(t, beat),
      tick: (t) => {
        if (t < beat.hit) return;
        if (!this.hit) {
          this.hit = this.fly(s.from, aim, all - run, run, club, { T, size: near ? 1 : 1.7, bend: near ? 0 : -0.012, top: sand ? 3.2 : near ? 1 + all * 0.09 : club.id === 'DR' ? 31 : 18 + all * 0.05 });
          sv.hideBall = true;
          this.sfx.impact(0.95, club, club.id === 'DR' ? 158 : 60 + all * 0.4, { lie: s.lie, label: 'Pure' });
          sv.impactFx({ x: s.from.x, y: s.from.y, aim, lie: s.lie, club, label: 'Pure', power: b });
          sv.golfer.react(finishFor({ putt: false, back: b, went: all }));
        }
        if (s.holed && near && t > beat.hit + T + 2.4) this.sink();
      },
    }];
    if (!near)
      steps.push({
        T: T * 0.58 + 2.9,
        go: () => {
          if (!this.hit) return false;
          if (toGreen) return void this.arrive(T * 0.58 + 2.9, s.from);
          const dir = new THREE.Vector3(Math.sin(aim), 0, -Math.cos(aim));
          const across = new THREE.Vector3(-dir.z, 0, dir.x);
          const pos = new THREE.Vector3();
          const look = new THREE.Vector3();
          const at = this.hit.mesh.position;
          this.fly3(9, (t) => {
            const r = 0.15 + t * 0.08;
            const d = sv.portrait ? 15 : 11;
            pos.copy(at).addScaledVector(dir, -d * Math.cos(r)).addScaledVector(across, d * Math.sin(r));
            pos.y += 3.2;
            return { pos, look: look.copy(at).addScaledVector(dir, 6) };
          }, 1.4);
        },
        tick: (t) => s.holed && t > T * 0.58 + 2.5 && this.sink(),
      });
    if (good || bad)
      steps.push({
        T: 3.4,
        go: () => {
          sv.flyby = null;
          if (!near) {
            this.play({ ball: { ...s.from, z: 0 }, aim, club, lie: s.lie });
            sv.stepUp(this.G, { act: null, views: ['quarter'] });
          }
          sv.hideBall = true;
          return sv.cutToGolfer({ act: s.holed ? pick(['big', 'fist']) : good ? pick(['pump', 'fist', 'wave']) : pick(['what', 'stare', 'turn']), views: good ? this.look('glad', ['front', 'side', 'quarter']) : this.look('cross', ['quarter', 'behind', 'far']) });
        },
        swing: () => ({ ...THROUGH, topB: b }),
      });
    return steps;
  }

  /** It's gone in. */
  sink() {
    if (this.sunk === this.hit) return;
    this.sunk = this.hit;
    this.sfx.cup();
    if (this.hit?.mesh) this.hit.mesh.visible = false;
    this.sv.hideBall = true;
  }

  puttFrom(s, all) {
    const { sv } = this;
    const { from, to, holed } = s;
    const club = this.clubs.find((c) => c.putter);
    const aim = headingTo(from.x, from.y, to.x, to.y);
    const tap = all < 1.3;
    const beat = { back: 0.6, down: tap ? 1.05 : 1.3, hit: tap ? 1.35 : 1.65, b: tap ? 0.1 : clamp(0.14 + all * 0.03, 0.18, 0.5), tD: 0.24 };
    const roll = tap ? 0.75 : 1.4 + all * 0.24;
    const steps = [];
    if (all > 3.2) steps.push({ T: 2.6, go: () => (this.fresh(s, s.n, club), sv.stepUp(this.G, { act: pick(['read', 'plumb']), views: this.look('read', ['overHole', 'line', 'front', 'quarter']) })) });
    steps.push({
      T: beat.hit + roll + (holed ? 0.7 : 0.9),
      go: () => {
        this.fresh(s, s.n, club);
        this.sunk = null;
        sv.hideBall = false;
        return sv.stepUp(this.G, { act: null, views: this.look('putt', ['line', 'quarter', 'side', 'front']) });
      },
      swing: (t) => this.strokeAt(t, beat),
      tick: (t) => {
        if (t < beat.hit) return;
        const { ball } = this.G;
        if (!this.hit) {
          this.hit = true;
          this.sfx.impact(0.95, club, 4 + all, { lie: 'green', label: 'Pure', rollMph: 3 + all * 0.6 });
          sv.golfer.react(finishFor({ putt: true, went: all }));
        }
        const u = Math.min(1, (t - beat.hit) / roll);
        const k = 1.12 * u - 0.12 * u * u;
        const f = Math.min(1, k * (2 - k));
        const bend = Math.sin(f * Math.PI) * all * 0.02;
        ball.x = from.x + (to.x - from.x) * f + Math.cos(aim) * bend;
        ball.y = from.y + (to.y - from.y) * f + Math.sin(aim) * bend;
        if (u >= 1 && holed) this.sink();
      },
    });
    const glad = holed && (all > 4 || s.under);
    const sour = !holed && all < 4;
    if (glad || sour) steps.push({ T: 3.6, go: () => sv.cutToGolfer({ act: glad ? pick(['pump', 'fist', all > 9 ? 'big' : 'pump']) : pick(['miss', 'crouch']), views: glad ? this.look('glad', ['front', 'side', 'quarter']) : this.look('cross', ['quarter', 'side', 'far']) }), swing: () => ({ ...THROUGH, topB: beat.b, tD: beat.tD }) });
    return steps;
  }
}
