// The start screen's picture: him. He's on the tee, hitting one club after another, and the camera goes slowly round him.
// It stays at the hole that's up already, so there's nothing to fetch or lay out for it. None of it touches the game: it
// plays with a ball, a club and an aim of its own (show.G stands in for G). (Your partner's shots are shown with the same
// parts: see partner.js.)
import * as THREE from 'three';
import { headingTo, clamp } from './util.js';
import { finishFor } from './scenes.js';

const UP = new THREE.Vector3(0, 1, 0);
const ease = (x) => x * x * (3 - 2 * x);
const ORDER = ['DR', '7I', '3W', 'SW', 'DR', '9I'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export class Show {
  /** sv: the 3D view; G: the game; clubs: the bag. */
  constructor(sv, G, clubs) {
    Object.assign(this, { sv, game: G, clubs, on: false, G: null, turn: 0, views: {}, balls: [] });
  }

  start() {
    const { sv, game } = this;
    if (this.on || !sv.hole || sv.chip.kind === 'none') return;
    this.on = true;
    this.begin();
    this.steps = [];
    this.i = 0;
    this.next();
  }

  /** A ball, a club and an aim of its own, at the hole that's up. */
  begin() {
    const { sv, game } = this;
    this.hole = sv.hole;
    this.G = Object.assign(Object.create(game), { state: 'aim', shot: null, replay: null, tap: null, pinOut: false, strokes: 0, mode: 'course', cupDrop: 0, wind: { mph: 4, angle: 0, vx: 2.4, vy: 1.6, ...game.wind } });
  }

  /** Back to the game, just as it was left. */
  stop() {
    if (!this.on) return;
    const { sv } = this;
    this.on = false;
    this.G = null;
    this.clean();
    sv.trailPts = [];
    if (sv.club !== this.game.club) sv.setClub(this.game.club); // (his own club back in his hands)
    if (sv.hole === this.hole) sv.placeBall(this.game);
  }
  clean() {
    const { sv } = this;
    sv.flyby = null;
    if (sv.starring) sv.star(false);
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
    if (this.i >= this.steps.length) {
      this.clean();
      this.i = 0;
      this.steps = this.sv.golfer.shown ? this.feature() : [{ T: 1 }]; // (he's not in yet)
    }
    this.t = 0;
    this.steps[this.i].go?.();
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

  /** One swing, the camera going round him all the while; then, every other time, what he makes of it. */
  feature() {
    const { sv, hole, G } = this;
    const n = this.turn++;
    const { tee } = hole;
    const ball = { x: tee.x, y: tee.y - 1, z: 0 };
    const aim = headingTo(ball.x, ball.y, ...(hole.centerline?.[1] || [hole.pin.x, hole.pin.y]));
    const club = this.clubs.find((c) => c.id === ORDER[n % ORDER.length]) || this.clubs[0];
    const small = club.id === 'SW';
    const b = small ? 0.6 : 1;
    const beat = { back: 1.6, down: small ? 2.3 : 2.45, hit: small ? 2.6 : 2.78, b, tD: 0.25 };
    const lie = club.id === 'DR' ? 'tee' : 'fairway';
    const set = () => {
      this.play({ ball, aim, club, lie });
      sv.stepUp(G, { act: null, views: ['front'] });
    };
    const steps = [
      {
        T: beat.hit + (small ? 2.8 : 4),
        go: () => (set(), this.round(1)),
        swing: (t) => this.strokeAt(t, beat),
        tick: (t) => {
          if (t < beat.hit || this.hit) return;
          const carry = small ? 45 : Math.min(club.carry, 235);
          this.hit = this.fly(ball, aim, carry, 6, club, { size: 1.3, top: small ? 14 : undefined });
          sv.hideBall = true;
          sv.golfer.react(small ? finishFor({ putt: false, back: b }) : pick(lie === 'tee' ? ['drive1', 'drive2', 'drive4', 'pickup'] : ['drive1', 'drive2', 'drive4']));
        },
      },
    ];
    if (n % 2 === 0)
      steps.push({
        T: 4,
        go: () => {
          this.clean();
          set();
          sv.hideBall = true;
          this.round(0.8);
          sv.golfer.react(this.look('glad', ['pump', 'fist', 'wave', 'big'])[0]);
        },
        swing: () => ({ stage: 'through', t: 5, topB: 1, tD: 0.25 }),
      });
    return steps;
  }

  /** The camera, round him: on from where it was, a third of the way on (so it's a new view of him each time). */
  round(k) {
    const { sv } = this;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const from = (this.angle = (this.angle ?? -2.2) + 2.1);
    const mid = sv.golfer.root.position.clone();
    const now = new THREE.Vector3();
    const pos = new THREE.Vector3();
    const look = new THREE.Vector3();
    const facing = sv.golfer.root.rotation.y;
    let last = 0;
    sv.star(true);
    this.fly3(99, (t) => {
      // (with him, if he moves off the spot)
      mid.lerp(sv.golfer.middle(now).setY(mid.y), 1 - Math.exp(-(t - last) * 2));
      last = t;
      const a = facing + (this.angle = from + (still ? 0 : t * 0.21 * k));
      const r = sv.portrait ? 5.4 : 4.7;
      look.copy(mid).setY(mid.y + (sv.portrait ? 1.22 : 1.08));
      pos.set(mid.x + Math.sin(a) * r, look.y + 0.12, mid.z + Math.cos(a) * r);
      return { pos, look };
    }, 0.5);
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

}
