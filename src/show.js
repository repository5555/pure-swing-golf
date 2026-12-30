// The start screen's picture: never a still one. A programme goes round behind the menu for as long as it's up, in a new
// order every time: drives (good and not so good), approaches, chips, bunker shots, putts that drop and putts that don't,
// what he makes of each, flights over the hole and round the green; and every so often it's off to another hole. None of it touches the game: it plays with a ball, a club and an aim of its own (show.G stands in for G).
import * as THREE from 'three';
import { headingTo, clamp } from './util.js';
import { finishFor } from './scenes.js';
import { surfaceAt, lieAt } from './course.js';

const UP = new THREE.Vector3(0, 1, 0);
const ease = (x) => x * x * (3 - 2 * x);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const STAY = 3; // turns at a hole before it's off to another

export class Show {
  /** sv: the 3D view; G: the game; clubs: the bag. */
  constructor(sv, G, clubs) {
    Object.assign(this, { sv, game: G, clubs, on: false, G: null, turn: 0, bag: ['drive'], last: '', views: {}, balls: [], elsewhere: null, dark: () => {} });
  }

  start() {
    const { sv, game } = this;
    if (this.on || !sv.hole || sv.chip.kind === 'none') return;
    this.on = true;
    this.here = 0;
    this.begin();
    this.steps = [];
    this.i = 0;
    this.next();
  }

  /** A ball, a club and an aim of its own, at the hole that's up. */
  begin() {
    const { sv, game } = this;
    this.hole = sv.hole;
    this.spots = {};
    this.G = Object.assign(Object.create(game), { state: 'aim', shot: null, replay: null, tap: null, pinOut: false, strokes: 0, mode: 'course', cupDrop: 0, wind: { mph: 4, angle: 0, vx: 2.4, vy: 1.6, ...game.wind } });
  }

  /** Back to the game, just as it was left. */
  stop() {
    if (!this.on) return;
    const { sv } = this;
    this.on = false;
    this.G = null;
    this.dark(false);
    this.clean();
    sv.trailPts = [];
    if (sv.club !== this.game.club) sv.setClub(this.game.club); // (his own club back in his hands)
    if (sv.hole === this.hole) sv.placeBall(this.game);
  }
  clean() {
    const { sv } = this;
    sv.flyby = null;
    sv.hideBall = false;
    sv.golfer.react(null);
    for (const b of this.balls) if (sv.ghosts?.includes(b)) sv.dropGhost(b);
    this.balls = [];
    this.hit = null;
  }

  /** What he's playing: the ball, the line, the lie, and the club for it in his hands. */
  play(what) {
    Object.assign(this.G, what);
    if (this.sv.club !== what.club) this.sv.setClub(what.club);
  }

  /** A camera for this kind of moment: not the one it had last time. */
  look(kind, all) {
    const v = pick(all.filter((n) => n !== this.views[kind]));
    this.views[kind] = v;
    return [v, ...all.filter((n) => n !== v)];
  }

  next() {
    this.i++;
    while (this.i >= this.steps.length) {
      this.clean();
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const him = this.sv.golfer.shown && !!this.sv.golfer.moves;
      const line = this.hole.centerline?.length > 1 && this.game.mode !== 'range';
      this.i = 0;
      if (this.here >= STAY && this.elsewhere && line && !calm && this.game.state === 'title') {
        this.steps = this.move();
        this.here = 0;
        break;
      }
      // (all of them once, in any order, before any comes round again; and never the same sort of thing twice running)
      const turns = {
        ...(him && { drive: () => this.teeOff(), wild: () => this.hole.par > 3 && this.teeOff(true) }),
        ...(him && line && { approach: () => this.approach(), chip: () => this.short('chip'), sand: () => this.short('sand'), putt: () => this.putt(true), miss: () => this.putt(false), tapIn: () => this.tapIn() }),
        ...(line && !calm && { green: () => this.roundGreen(), hole: () => this.downHole() }),
      };
      const names = Object.keys(turns);
      if (!names.length) {
        this.steps = [{ T: 3 }];
        break;
      }
      this.bag = this.bag.filter((n) => turns[n]);
      if (!this.bag.length) this.bag = names.map((n) => [Math.random(), n]).sort((a, b) => a[0] - b[0]).map((a) => a[1]);
      const kind = { putt: 'p', miss: 'p', tapIn: 'p', green: 'f', hole: 'f', drive: 'd', wild: 'd' };
      const k = Math.max(0, this.bag.findIndex((n) => (kind[n] || n) !== (kind[this.last] || this.last)));
      const [name] = this.bag.splice(k, 1);
      this.steps = turns[name]() || []; // (nowhere here for that one: the next, then)
      if (this.steps.length) {
        this.last = name;
        this.here++;
        this.turn++;
      }
    }
    this.t = 0;
    const s = this.steps[this.i];
    if (s.go?.() === false) this.steps[this.i] = { T: 0 }; // (no good view of it: straight on)
  }

  tick(dt) {
    if (!this.on) return;
    this.t += Math.min(dt, 0.05);
    const s = this.steps[this.i];
    s.tick?.(this.t);
    if (this.t >= s.T) this.next();
  }

  /** What he's doing just now (as swingState gives it for the game). */
  swing() {
    return this.steps[this.i]?.swing?.(this.t) || { stage: 'address' };
  }

  /** Address, back, down and through: the ball goes at `hit` seconds. */
  strokeAt(t, { back, down, hit, b, tD }) {
    if (t < back) return { stage: 'address' };
    if (t < down) return { stage: 'back', b: b * ease((t - back) / (down - back)) };
    if (t < hit) return { stage: 'down', topB: b, d: clamp((t - down) / (hit - down), 0, 1), real: true };
    return { stage: 'through', t: t - hit, topB: b, tD };
  }

  /** One off the tee: teed up (some of the time), hit, followed down the hole, and he likes it. wild: or he doesn't. */
  teeOff(wild = false) {
    const { sv, hole, G } = this;
    const { tee, pin } = hole;
    const par3 = hole.par === 3;
    const ball = { x: tee.x, y: tee.y - 1, z: 0 };
    const all = Math.hypot(pin.x - ball.x, pin.y - ball.y);
    const carry = par3 ? all - 5 : Math.min(242, all - 40);
    // where it's off to: down the middle, or at the flag
    let to = pin;
    if (!par3) {
      let best = 1e9;
      const line = hole.centerline || [];
      for (let i = 1; i < line.length; i++)
        for (let k = 0; k <= 1; k += 0.05) {
          const p = { x: line[i - 1][0] + (line[i][0] - line[i - 1][0]) * k, y: line[i - 1][1] + (line[i][1] - line[i - 1][1]) * k };
          const off = Math.abs(Math.hypot(p.x - ball.x, p.y - ball.y) - carry - 12);
          if (off < best) [best, to] = [off, p];
        }
    }
    const aim = headingTo(ball.x, ball.y, to.x, to.y);
    const off = wild ? pick([-1, 1]) : 0; // (which way it goes)
    const club = par3 ? this.clubs.filter((c) => !c.putter).sort((a, b) => Math.abs(a.carry - all) - Math.abs(b.carry - all))[0] : this.clubs[0];
    const beat = { back: 0.7, down: 1.55, hit: 1.88, b: 1, tD: 0.25 };
    const set = () => this.play({ ball, aim, club, lie: 'tee' });
    const steps = [];
    if ((this.tees = (this.tees || 0) + 1) % 2 === 0)
      steps.push({ T: 4.5, go: () => (set(), sv.stepUp(G, { act: pick(['teeup', 'teeup2']), views: this.look('tee', ['quarter', 'side', 'front']) })) });
    steps.push({
      T: beat.hit + (wild ? 3.6 : 2.3),
      go: () => (set(), sv.stepUp(G, { act: null, views: this.look('swing', ['quarter', 'low', 'side', 'behind', 'front']) })),
      swing: (t) => this.strokeAt(t, beat),
      tick: (t) => {
        if (t < beat.hit || this.hit) return;
        this.hit = this.fly(ball, aim + off * 0.045, carry * (wild ? 0.93 : 1), par3 ? 4 : wild ? 6 : 20, club, { bend: off * 0.085 });
        sv.hideBall = true;
        sv.golfer.react(wild ? pick([off > 0 ? 'goLeft' : 'goRight', 'spin', 'despair']) : pick(['drive1', 'drive2', 'drive4', 'strut', 'pickup']));
      },
    });
    // …riding along behind the ball, then round it as it runs out
    steps.push({
      T: 5.6,
      go: () => {
        if (!this.hit) return false;
        const dir = new THREE.Vector3(Math.sin(aim), 0, -Math.cos(aim));
        const across = new THREE.Vector3(-dir.z, 0, dir.x);
        const pos = new THREE.Vector3();
        const look = new THREE.Vector3();
        const at = this.hit.mesh.position;
        this.fly3(5.6, (t) => {
          const round = 0.12 + t * 0.09;
          const d = sv.portrait ? 15 : 11;
          pos.copy(at).addScaledVector(dir, -d * Math.cos(round)).addScaledVector(across, d * Math.sin(round)).addScaledVector(UP, 3.4);
          return { pos, look: look.copy(at).addScaledVector(dir, 6) };
        }, 1.4);
      },
    });
    steps.push({ T: 4.2, go: () => ((sv.flyby = null), set(), sv.stepUp(G, { act: null, views: ['front'] }), (sv.hideBall = true), sv.cutToGolfer({ act: wild ? pick(['what', 'stare', 'turn']) : pick(['pump', 'fist', 'tee', 'tee2']), views: wild ? this.look('cross', ['behind', 'quarter', 'far']) : this.look('glad', ['front', 'side', 'quarter']) })), swing: () => ({ stage: 'through', t: 5, topB: 1, tD: 0.25 }) });
    return steps;
  }

  /** A ball on its way by itself: up, over and running out. bend: how far it curves (of its length, + right), top: how high (yd), T: how long it's up. */
  fly(ball, aim, carry, run, club, { bend: curve = -0.012, top = club.id === 'DR' ? 31 : 27, T = 2.6 + carry / 68, size = 2.2 } = {}) {
    const sim = { t: [], x: [], y: [], z: [], events: [] };
    const s = Math.sin(aim), c = -Math.cos(aim);
    const n = 90;
    const put = (t, d, z) => {
      // (a touch of draw, there and back; a wild one goes on going)
      const u = Math.min(1, d / carry);
      const bend = (Math.abs(curve) < 0.03 ? Math.sin(u * Math.PI) : u * u) * carry * curve;
      sim.t.push(t);
      sim.x.push(ball.x + s * d - c * bend);
      sim.y.push(ball.y + c * d + s * bend);
      sim.z.push(z);
    };
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const d = 1.32 * u - 0.32 * u * u; // (slowing in the air: it comes down steeper than it went up)
      put(u * T, carry * d, top * 4 * Math.pow(d, 1.25) * (1 - Math.pow(d, 1.25)));
    }
    const hop = Math.min(0.9, top * 0.05);
    for (let i = 1; i <= 40; i++) {
      const u = i / 40;
      put(T + u * 2.6, carry + run * (1 - (1 - u) * (1 - u)), i < 14 ? Math.abs(Math.sin((i / 14) * Math.PI * 2)) * hop * (1 - i / 14) : 0);
    }
    const land = { x: sim.x[n], y: sim.y[n] };
    this.sv.addGhost({ sim, T, landX: land.x, landY: land.y });
    const g = this.sv.ghosts[this.sv.ghosts.length - 1];
    g.mesh.scale.setScalar(size); // (big enough to follow)
    this.balls.push(g);
    return g;
  }

  /** The camera off on its own: at(t) says where. */
  fly3(T, at, floor = 2.5) {
    const { sv } = this;
    sv.golfer.react(null);
    sv.mode = 'address';
    sv.snapCamera = true;
    sv.flyby = { at, floor, T, t: 0 };
  }

  /** Low round the green, the flag in the middle of it and him lining one up beside it. */
  roundGreen() {
    const { sv, hole, G } = this;
    const { pin } = hole;
    const line = hole.centerline;
    const [ax, ay] = line[line.length - 2];
    const from = Math.atan2(ay - pin.y, ax - pin.x);
    const way = pick([1, -1]);
    const T = 10;
    return [{
      T,
      go: () => {
        this.rest();
        const b = from + way * 0.9;
        const ball = { x: pin.x + Math.cos(b) * 3.4, y: pin.y + Math.sin(b) * 3.4, z: 0 };
        this.play({ ball, aim: headingTo(ball.x, ball.y, pin.x, pin.y), club: this.clubs.find((c) => c.putter), lie: 'green' });
        sv.stepUp(G, { act: null, views: ['quarter', 'front', 'side'] });
        const pos = new THREE.Vector3();
        const look = new THREE.Vector3((pin.x + ball.x) / 2, sv.hAt(pin.x, pin.y) + 1.1, (pin.y + ball.y) / 2);
        this.fly3(T, (t) => {
          const a = from + way * (-0.9 + (t / T) * 1.9);
          const near = ease(Math.min(1, t / T));
          const r = (19 - 10 * near) * (sv.portrait ? 1.2 : 1);
          pos.set(look.x + Math.cos(a) * r, look.y + 5 - 3.9 * near, look.z + Math.sin(a) * r);
          return { pos, look };
        }, 0.7);
      },
    }];
  }

  /** From the tee to the green, as the hole preview flies it. */
  downHole() {
    const { sv } = this;
    const s = {
      T: 12,
      go: () => {
        this.rest();
        sv.mode = 'address';
        s.T = sv.startFlyby() + 0.8;
      },
    };
    return [s];
  }
  /** (nobody's playing just now: the golfer's back on the tee) */
  rest() {
    const { hole } = this;
    const ball = { x: hole.tee.x, y: hole.tee.y - 1, z: 0 };
    this.play({ ball, aim: headingTo(ball.x, ball.y, ...(hole.centerline[1] || [hole.pin.x, hole.pin.y])), club: this.clubs[0], lie: 'tee' });
    this.sv.hideBall = false;
  }

  /** Somewhere on this hole (tried at random) that will do, or null. */
  spot(kind, from, to, ok) {
    if (this.spots[kind] === null) return null; // (there's none)
    const { hole } = this;
    const { pin } = hole;
    for (let k = 0; k < 160; k++) {
      const a = Math.random() * Math.PI * 2;
      const d = from + Math.random() * (to - from);
      const x = pin.x + Math.cos(a) * d;
      const y = pin.y + Math.sin(a) * d;
      if (ok(x, y, d)) return { x, y, z: 0 };
    }
    return (this.spots[kind] = null);
  }

  /** The end of a shot at the green: the camera waits beyond the hole, low, and the ball comes to it. */
  arrive(T, from) {
    const { sv, hole } = this;
    const { pin } = hole;
    const dir = new THREE.Vector3(pin.x - from.x, 0, pin.y - from.y).normalize();
    const across = new THREE.Vector3(-dir.z, 0, dir.x);
    const side = pick([-1, 1]) * (2.5 + Math.random() * 3);
    const back = 7 + Math.random() * 4;
    const at = this.hit.mesh.position;
    const flag = new THREE.Vector3(pin.x, sv.hAt(pin.x, pin.y) + 0.7, pin.y);
    const pos = flag.clone().addScaledVector(dir, back).addScaledVector(across, side).addScaledVector(UP, 0.9);
    pos.y = Math.max(pos.y, sv.hAt(pos.x, pos.z) + 1);
    const look = new THREE.Vector3();
    this.fly3(T, () => ({ pos, look: look.copy(flag).lerp(at, clamp(1.2 - at.distanceTo(flag) / 90, 0.35, 0.6)) }), 0.6);
  }

  /** One at the flag from out on the fairway: struck, down by the hole, and he's pleased. */
  approach() {
    const { sv, hole, G } = this;
    const { pin } = hole;
    if (hole.par < 4) return null;
    const ball = this.spot('approach', 70, 175, (x, y) => surfaceAt(hole, x, y) === 'fairway' && !sv.treeBlocked(x, y, pin.x, pin.y, -1));
    if (!ball) return null;
    const all = Math.hypot(pin.x - ball.x, pin.y - ball.y);
    const irons = this.clubs.filter((c) => !c.putter && c.id !== 'DR');
    const club = irons.filter((c) => c.carry >= all - 6).sort((a, b) => a.carry - b.carry)[0] || irons[0];
    const wide = pick([-1, 1]) * (0.8 + Math.random() * 2.2); // (yards from the hole when it stops)
    const aim = headingTo(ball.x, ball.y, pin.x, pin.y);
    const beat = { back: 0.6, down: 1.42, hit: 1.74, b: 0.96, tD: 0.25 };
    const set = () => this.play({ ball, aim, club, lie: 'fairway' });
    const run = 3 + Math.random() * 3;
    const T = 2.3 + all / 62;
    const steps = [];
    if (Math.random() < 0.5) steps.push({ T: 3.4, go: () => (set(), sv.stepUp(G, { act: pick(['setup', 'setup2']), views: this.look('setup', ['behind', 'back', 'quarter']) })) });
    steps.push({
      T: beat.hit + T * 0.5,
      go: () => (set(), sv.stepUp(G, { act: null, views: this.look('swing', ['behind', 'far', 'low', 'quarter', 'side']) })),
      swing: (t) => this.strokeAt(t, beat),
      tick: (t) => {
        if (t < beat.hit || this.hit) return;
        this.hit = this.fly(ball, aim + wide / all, all - run - Math.random() * 1.5, run, club, { top: 20 + all * 0.05, T, size: 1.5 });
        sv.hideBall = true;
        sv.golfer.react(pick(['drive1', 'drive2', 'drive4']));
      },
    });
    steps.push({ T: T * 0.5 + 3, go: () => !!this.hit && void this.arrive(T * 0.5 + 3, ball) });
    steps.push({ T: 4.2, go: () => ((sv.flyby = null), set(), sv.stepUp(G, { act: null, views: ['quarter'] }), (sv.hideBall = true), sv.cutToGolfer({ act: pick(['pump', 'fist', 'wave']), views: this.look('glad', ['front', 'side', 'quarter']) })), swing: () => ({ stage: 'through', t: 5, topB: 1, tD: 0.25 }) });
    return steps;
  }

  /** A chip from beside the green, or a splash out of the sand; close, or in. */
  short(kind) {
    const { sv, hole, G } = this;
    const { pin } = hole;
    const sand = kind === 'sand';
    const level = (x, y) => Math.abs(sv.hAt(x, y) - sv.hAt(pin.x, pin.y)) < 2.2;
    const ball = this.spot(kind, sand ? 8 : 9, sand ? 34 : 19, (x, y) => (sand ? ['bunker'] : ['rough', 'fringe', 'firstcut']).includes(surfaceAt(hole, x, y)) && level(x, y) && (!sand || [0, 1, 2, 3].every((k) => surfaceAt(hole, x + Math.cos(k * 1.57) * 1.3, y + Math.sin(k * 1.57) * 1.3) === 'bunker')));
    if (!ball) return null;
    const all = Math.hypot(pin.x - ball.x, pin.y - ball.y);
    const aim = headingTo(ball.x, ball.y, pin.x, pin.y);
    const inIt = Math.random() < 0.3;
    const club = this.clubs.find((c) => c.id === 'SW') || this.clubs.filter((c) => !c.putter).pop();
    const b = sand ? 0.7 : 0.42;
    const beat = { back: 0.7, down: sand ? 1.4 : 1.3, hit: sand ? 1.72 : 1.62, b, tD: 0.25 };
    const lie = sand ? 'bunker' : lieAt(hole, ball.x, ball.y);
    const set = () => this.play({ ball, aim, club, lie });
    const run = all * (sand ? 0.25 : 0.45);
    const T = 0.75 + all * (sand ? 0.045 : 0.03);
    const cam = this.look(kind, ['line', 'quarter', 'side', 'front', 'low']);
    return [
      {
        T: beat.hit + T + 2.9,
        go: () => (set(), sv.stepUp(G, { act: null, views: cam })),
        swing: (t) => this.strokeAt(t, beat),
        tick: (t) => {
          if (t >= beat.hit && !this.hit) {
            const short = inIt ? 0 : pick([-1, 1]) * (0.3 + Math.random() * 0.6);
            this.hit = this.fly(ball, aim + (inIt ? 0 : 0.5 / all), all - run, run + short, club, { top: sand ? 3.2 : 1.6, T, size: 1, bend: 0 });
            sv.hideBall = true;
            sv.impactFx({ x: ball.x, y: ball.y, aim, lie, club, label: 'Pure', power: b });
            sv.golfer.react(finishFor({ putt: false, back: b, went: all }));
          }
          if (inIt && this.hit?.mesh && t > beat.hit + T + 2.55) this.hit.mesh.visible = false;
        },
      },
      { T: 4.2, go: () => sv.cutToGolfer({ act: inIt ? pick(['fist', 'big', 'pump']) : pick(['pump', 'fist']), views: this.look('glad', ['front', 'side', 'quarter']) }), swing: () => ({ stage: 'through', t: 5, topB: b, tD: 0.25 }) },
    ];
  }

  /** The last couple of feet: knocked in, and he takes it out of the hole. */
  tapIn() {
    const { sv, hole, G } = this;
    const { pin } = hole;
    const a = Math.random() * Math.PI * 2;
    const d = 0.7 + Math.random() * 0.5;
    const from = { x: pin.x + Math.cos(a) * d, y: pin.y + Math.sin(a) * d };
    const ball = { ...from, z: 0 };
    const aim = headingTo(from.x, from.y, pin.x, pin.y);
    const beat = { back: 0.9, down: 1.35, hit: 1.65, b: 0.1, tD: 0.24 };
    return [
      {
        T: beat.hit + 1.3,
        go: () => (this.play({ ball, aim, club: this.clubs.find((c) => c.putter), lie: 'green' }), sv.stepUp(G, { act: null, views: this.look('tap', ['quarter', 'side', 'front']) })),
        swing: (t) => this.strokeAt(t, beat),
        tick: (t) => {
          if (t < beat.hit) return;
          if (!this.hit) {
            this.hit = true;
            sv.golfer.react(finishFor({ putt: true, went: d }));
          }
          const u = Math.min(1, (t - beat.hit) / 0.75);
          const f = u * (1.3 - 0.3 * u);
          ball.x = from.x + (pin.x - from.x) * Math.min(1, f);
          ball.y = from.y + (pin.y - from.y) * Math.min(1, f);
          if (u >= 1) sv.hideBall = true;
        },
      },
      { T: 4.4, go: () => ((sv.hideBall = false), sv.cutToGolfer({ act: 'fetch', views: this.look('fetch', ['side', 'quarter', 'front']) })), swing: () => ({ stage: 'through', t: 5, topB: beat.b, tD: beat.tD }) },
    ];
  }

  /** Off to another hole: dark for as long as it takes to lay out. */
  move() {
    const s = {
      T: 99,
      go: () => {
        this.dark(true);
        const { G } = this;
        const still = () => this.on && this.G === G;
        setTimeout(async () => {
          if (!still()) return;
          this.clean();
          // (a bit at a time, so the menu's never held up for long)
          for (const part of this.elsewhere()) {
            part();
            await new Promise((ok) => setTimeout(ok, 40));
            if (!still()) return;
          }
          this.begin();
          const now = this.G;
          await Promise.race([this.sv.whenTrees, new Promise((ok) => setTimeout(ok, 5000))]);
          await new Promise((ok) => setTimeout(ok, 500));
          if (!this.on || this.G !== now) return;
          this.next();
          setTimeout(() => this.dark(false), 250);
        }, 650);
      },
    };
    return [s];
  }

  /** A putt: read, struck, holed (or not), and what he makes of it. */
  putt(holed) {
    const { sv, hole, G } = this;
    const { pin } = hole;
    // somewhere a fair way off with an even roll to the hole
    let best = null;
    for (let k = 0; k < 14; k++) {
      const a = Math.random() * Math.PI * 2;
      const d = 3.2 + Math.random() * 5;
      const x = pin.x + Math.cos(a) * d;
      const y = pin.y + Math.sin(a) * d;
      const rise = Math.abs(sv.hAt(x, y) - sv.hAt(pin.x, pin.y));
      if (!best || rise < best.rise) best = { x, y, d, rise };
    }
    const ball = { x: best.x, y: best.y, z: 0 };
    const aim = headingTo(best.x, best.y, pin.x, pin.y);
    const beat = { back: 0.8, down: 1.6, hit: 1.95, b: 0.34, tD: 0.24 };
    const roll = 1.5 + best.d * 0.22;
    const by = holed ? 0 : pick([-1, 1]) * 0.085; // (just past the edge, and a foot or so on)
    const end = { x: pin.x + Math.sin(aim) * (holed ? 0 : 0.45) + Math.cos(aim) * by, y: pin.y - Math.cos(aim) * (holed ? 0 : 0.45) + Math.sin(aim) * by };
    const set = () => this.play({ ball, aim, club: this.clubs.find((c) => c.putter), lie: 'green' });
    const cam = this.look('putt', ['line', 'quarter', 'side', 'front']);
    return [
      { T: 3.9, go: () => (set(), sv.stepUp(G, { act: pick(['read', 'plumb']), views: this.look('read', ['overHole', 'line', 'front', 'quarter']) })) },
      {
        T: beat.hit + roll + 0.35,
        go: () => (set(), sv.stepUp(G, { act: null, views: cam })),
        swing: (t) => this.strokeAt(t, beat),
        tick: (t) => {
          if (t < beat.hit) return;
          if (!this.hit) {
            this.hit = true;
            sv.golfer.react(finishFor({ putt: true, went: best.d }));
          }
          const u = Math.min(1, (t - beat.hit) / roll);
          const k = 1.12 * u - 0.12 * u * u; // (dying at the hole, near enough)
          const f = Math.min(1, k * (2 - k));
          const bend = Math.sin(f * Math.PI) * best.d * 0.02;
          ball.x = best.x + (end.x - best.x) * f + Math.cos(aim) * bend;
          ball.y = best.y + (end.y - best.y) * f + Math.sin(aim) * bend;
          if (u >= 1 && holed) sv.hideBall = true;
        },
      },
      { T: 4.2, go: () => sv.cutToGolfer({ act: holed ? pick(['pump', 'fist', 'big']) : pick(['miss', 'crouch', 'stare']), views: holed ? this.look('glad', ['front', 'side', 'quarter']) : this.look('cross', ['quarter', 'side', 'far']) }), swing: () => ({ stage: 'through', t: 5, topB: beat.b, tD: beat.tD }) },
    ];
  }
}
