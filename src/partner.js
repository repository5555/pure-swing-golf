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
const UP = new THREE.Vector3(0, 1, 0);
const EYES = 1.77; // (how high up yours are, yards)
const smooth = (u) => (u = clamp(u, 0, 1)) * u * (3 - 2 * u);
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
  // a spot from..to yards from the pin; `wide`: how far off the line to the pin he may send it (radians) from where he is now
  const near = (from, to, ok, wide = 7, tries = 1500) => {
    const at = spots[spots.length - 1];
    const line = Math.atan2(pin.y - at.y, pin.x - at.x);
    for (let k = 0; k < tries; k++) {
      const a = Math.random() * 6.2832;
      const d = from + Math.random() * (to - from);
      const p = { x: pin.x + Math.cos(a) * d, y: pin.y + Math.sin(a) * d };
      if (Math.abs(Math.atan2(Math.sin(Math.atan2(p.y - at.y, p.x - at.x) - line), Math.cos(Math.atan2(p.y - at.y, p.x - at.x) - line))) < wide && ok(p)) return p;
    }
    return null;
  };
  /** Where a putt that misses stops: on its way to the hole or just by it, never off to one side. */
  const missed = (least, most, side) => {
    const at = spots[spots.length - 1];
    const all = far(at, pin) || 1;
    const u = { x: (pin.x - at.x) / all, y: (pin.y - at.y) / all };
    for (let k = 0; k < 60; k++) {
      const by = Math.random() < 0.65;
      const d = by ? least + Math.random() * (most - least) : -Math.min(all * 0.4, least + Math.random() * (most - least) * 0.7);
      const s = (0.08 + Math.random() * side) * pick([-1, 1]); // (past the edge of the cup, if it's gone by)
      const p = { x: pin.x + u.x * d - u.y * s, y: pin.y + u.y * d + u.x * s };
      if (on(p) === 'green') return p;
    }
    return { x: pin.x - u.x * Math.min(all * 0.4, 0.5), y: pin.y - u.y * Math.min(all * 0.4, 0.5) };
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
  // (always towards the pin: a chip that ends further from it has run on by, not gone off sideways)
  const AT_PIN = 0.3;
  const green = () => {
    const g = (p) => on(p) === 'green';
    return near(...first, g, AT_PIN) || near(0.6, 9, g, AT_PIN) || missed(0.8, 2, 0.3);
  };
  for (let k = 0; k < chips; k++) {
    const kind = Math.random() < 0.4 ? ['bunker'] : ['rough', 'firstcut', 'fringe'];
    const ok = (p) => kind.includes(on(p)) && flat(p);
    // (from beside the green, it's one that ran on over, or came up short)
    const wide = far(spots[spots.length - 1], pin) < 45 ? 0.4 : 7;
    spots.push(near(7, 26, ok, wide) || near(6, 30, (p) => ['rough', 'firstcut', 'fringe', 'fairway', 'bunker'].includes(on(p)) && flat(p), wide) || green());
  }
  if (putts) {
    spots.push(green());
    for (let k = putts - 1; k > 0; k--) spots.push(k === 2 ? missed(1.2, 2.3, 0.25) : missed(0.35, 0.9, 0.07));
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
    this.on = sv.guest = true;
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
    this.sv.guest = false;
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

  /** A point of the course in the picture's space, this far up. */
  at(p, up = 0) {
    return new THREE.Vector3(p.x, this.sv.hAt(p.x, p.y) + up, p.y);
  }

  /** Can you see him (or the hole) from there: nothing growing or rising in between, and somewhere you could stand? */
  sees(pos, ...all) {
    const { sv, hole } = this;
    if (['water', 'ob', 'deep'].includes(surfaceAt(hole, pos.x, pos.z))) return false;
    return all.every((to) => {
      if (sv.treeBlocked(pos.x, pos.z, to.x, to.z, 0.5)) return false;
      for (let k = 0.08; k < 0.95; k += 0.06) if (sv.hAt(pos.x + (to.x - pos.x) * k, pos.z + (to.z - pos.z) * k) + 0.05 > pos.y + (to.y + 0.1 - pos.y) * k) return false;
      return true;
    });
  }

  /** Which way to look from there, and how wide, to have all of these in the picture (with room round them). */
  fit(pos, pts, least, most, room = 1.4) {
    const p0 = Math.atan2(pts[0].x - pos.x, pts[0].z - pos.z);
    let [a0, a1, b0, b1] = [9, -9, 9, -9];
    for (const p of pts) {
      const flat = Math.hypot(p.x - pos.x, p.z - pos.z);
      const d = Math.atan2(p.x - pos.x, p.z - pos.z) - p0;
      const a = Math.atan2(Math.sin(d), Math.cos(d));
      const b = Math.atan2(p.y - pos.y, flat);
      a0 = Math.min(a0, a), a1 = Math.max(a1, a), b0 = Math.min(b0, b), b1 = Math.max(b1, b);
    }
    const a = p0 + (a0 + a1) / 2;
    const tall = (b1 - b0) * room * 1.12;
    const b = (b0 + b1) / 2 - tall * 0.08; // (a bit high in the picture: his name's along the bottom)
    const across = 2 * Math.atan(Math.tan(Math.min(1.4, ((a1 - a0) / 2) * room)) / this.sv.camera.aspect);
    const need = THREE.MathUtils.radToDeg(Math.max(across, tall));
    const look = new THREE.Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)).multiplyScalar(10).add(pos);
    return { look, need, fov: clamp(need, least, most) };
  }

  /**
   * Where you'd be standing as he plays: by your own ball if that's near enough to him and not in his way, or else a few
   * steps off from him on that side (on the tee: over to one side of it). null: nowhere with a view of him.
   */
  stand(s, aim) {
    const { x, y } = this.game.ball;
    const him = this.at(s.from, 1);
    const tee = s.lie === 'tee';
    const away = far(s.from, { x, y });
    // (round from straight ahead of him: + on the side he faces)
    const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    const mine = tee ? 2.1 : turn(headingTo(s.from.x, s.from.y, x, y) - aim);
    const d = tee ? 5.6 : clamp(away, 5, 15);
    const tries = [];
    if (!tee && away >= 5 && away <= 32 && Math.abs(mine) > 0.5) tries.push([mine, away]);
    for (const by of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6]) {
      let a = turn(mine + by);
      if (Math.abs(a) < 0.75) a = (a < 0 ? -1 : 1) * 0.75;
      tries.push([a, d], [a, 5.5]);
    }
    for (const [a, r] of tries) {
      const p = { x: s.from.x + Math.sin(aim + a) * r, y: s.from.y - Math.cos(aim + a) * r };
      const pos = this.at(p, EYES);
      if (this.sees(pos, him)) return pos;
    }
    return null;
  }

  /** Him, then his ball: as you'd watch it from there. to: what else to keep in sight once it's away (the hole). */
  watching(pos, s, hit, to = null) {
    const feet = this.at(s.from, 0);
    const d = pos.distanceTo(feet);
    const him = this.fit(pos, [feet, feet.clone().addScaledVector(UP, 2)], this.sv.portrait ? 20 : 13, 46, this.sv.portrait ? 2.5 : 2);
    const look = new THREE.Vector3();
    const low = new THREE.Vector3(); // (a bit under the ball, so there's some course in the picture and not just sky)
    return () => {
      const ball = this.hit?.mesh?.position;
      const k = ball ? smooth((this.t - hit - 0.12) / 0.7) : 0;
      if (!k) return him;
      const off = pos.distanceTo(ball);
      const b = to ? this.fit(pos, [ball, to], 14, 46, 1.5) : { look: low.copy(ball).setY(pos.y + (ball.y - pos.y) * 0.66), fov: clamp(46 - Math.max(0, off - d) * 0.16, 20, 46) };
      // (turning from one to the other, not sliding through what's between them)
      const a = him.look.clone().sub(pos).normalize();
      look.copy(b.look).sub(pos).normalize().lerp(a, 1 - k).normalize().multiplyScalar(Math.max(10, off * k)).add(pos);
      return { look, fov: him.fov + (b.fov - him.fov) * k };
    };
  }

  /**
   * Somewhere to see a putt from with him, the ball and the hole all in it: from where you're standing, over the hole, behind
   * the ball down the line, or side on. As it rolls, the picture closes in on the ball and the hole.
   */
  puttView(s, aim, hit) {
    const { sv } = this;
    const { from } = s;
    const { pin } = this.hole;
    const ball = this.at(from, 0.05);
    const cup = this.at(pin, 0.02);
    const all = Math.max(0.6, far(from, pin));
    const F = new THREE.Vector3(pin.x - from.x, 0, pin.y - from.y).normalize();
    const D = new THREE.Vector3(-F.z, 0, F.x); // (the side of the line he faces from: he stands on the other)
    const feet = ball.clone().addScaledVector(D, -0.75).setY(ball.y - 0.05);
    const top = feet.clone().addScaledVector(UP, 1.95);
    const spot = (along, side, up) => {
      const p = ball.clone().addScaledVector(F, along).addScaledVector(D, side);
      p.y = sv.hAt(p.x, p.z) + up;
      return p;
    };
    const { x, y } = this.game.ball;
    const mine = this.at({ x, y }, EYES);
    const away = Math.min(far({ x, y }, from), far({ x, y }, pin));
    const wide = sv.portrait ? 1.35 : 1;
    const past = Math.max(0, far(from, s.to) - all); // (never so close that it runs by the camera)
    const spots = {
      mine: away > 2.5 && far({ x, y }, from) < 24 ? [mine] : [spot(all * 0.4, 5.5 * wide, EYES), spot(-3, 3.2, EYES)],
      hole: [spot(all + 1.9 + past, 0.75, 0.8), spot(all + 2.4 + past, 1.2, 1.2)],
      behind: [spot(-3.3 * wide, 0.85, 1.15), spot(-4 * wide, 1.1, 1.6)],
      side: all < (sv.portrait ? 3 : 7) ? [spot(all * 0.5, 4 + all * 0.6, 1.2)] : [],
    };
    const most = sv.portrait ? 56 : 46;
    for (const name of this.look('putt', ['mine', 'behind', 'hole', 'side']))
      for (const pos of spots[name]) {
        const whole = this.fit(pos, [ball, cup, feet, top], 12, most, 1.3);
        if (whole.need > most + 4 || !this.sees(pos, ball, cup)) continue;
        // (nor him stood in front of the hole or the ball)
        const flat = (p) => new THREE.Vector3(p.x - pos.x, 0, p.z - pos.z);
        const body = flat(feet);
        const hid = [cup, ball].some((p) => flat(p).length() > body.length() + 0.3 && flat(p).angleTo(body) < Math.atan(0.42 / body.length()));
        if (hid) continue;
        const look = new THREE.Vector3();
        return {
          name, pos,
          eye: () => {
            const k = smooth((this.t - hit - 0.25) / 1.6);
            if (!k) return whole;
            const now = this.at(this.G.ball, 0.05);
            const c = this.fit(pos, [now, cup, cup.clone().addScaledVector(UP, 0.35)], Math.min(whole.fov * 0.5, Math.max(7, 110 / pos.distanceTo(cup))), most, 1.9);
            return { look: look.copy(whole.look).lerp(c.look, k), fov: whole.fov + (c.fov - whole.fov) * k };
          },
        };
      }
    return null;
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
      T: beat.hit + (near ? T + 2.7 : T * 0.5),
      go: () => {
        this.fresh(s, s.n, club);
        // (always some view of him: if he can't be seen there, the shot's told instead)
        const ok = sv.stepUp(this.G, { act: null, views: this.look(near ? 'near' : 'swing', near ? ['line', 'quarter', 'side', 'front', 'low'] : ['quarter', 'behind', 'low', 'side', 'far']) });
        // (every other time, from where you're standing yourself)
        const pos = ok && this.look('whose', ['mine', 'theirs'])[0] === 'mine' && this.stand(s, aim);
        if (pos) sv.watchFrom(pos, this.watching(pos, s, beat.hit, near ? this.at(pin, 0.4) : null));
        return ok;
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
        if (s.holed && near && t > beat.hit + T + 2.4) this.sink(s);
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
        tick: (t) => s.holed && t > T * 0.58 + 2.5 && this.sink(s),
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
  sink(s) {
    if (this.sunk === this.hit) return;
    this.sunk = this.hit;
    this.sfx.cup();
    this.onHoled?.(s);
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
        const ok = sv.stepUp(this.G, { act: null, views: ['line', 'quarter', 'side', 'front'] });
        const v = ok && this.puttView(s, aim, beat.hit);
        if (v) sv.watchFrom(v.pos, v.eye);
        return ok;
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
        if (u >= 1 && holed) this.sink(s);
      },
    });
    const glad = holed && (all > 4 || s.under);
    const sour = !holed && all < 4;
    if (glad || sour) steps.push({ T: 3.6, go: () => sv.cutToGolfer({ act: glad ? pick(['pump', 'fist', all > 9 ? 'big' : 'pump']) : pick(['miss', 'crouch']), views: glad ? this.look('glad', ['front', 'side', 'quarter']) : this.look('cross', ['quarter', 'side', 'far']) }), swing: () => ({ ...THROUGH, topB: beat.b, tD: beat.tD }) });
    return steps;
  }
}
