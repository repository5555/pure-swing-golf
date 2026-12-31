// The tour-pro layer for the full swing. The motion capture gives the swing its life (footwork, knees,
// spine, the wrap round into the finish), but that golfer over-turned, set the wrists late and stopped his
// body at impact. This layer steers a dozen measured quantities to what good players do, at the positions a
// coach checks (P1 address … P10 finish), smoothly in between: hips lead, then chest, arms and club; the
// club is released late; the head stays quiet; the feet stay planted.
// The numbers are general tour averages, not any one player's swing.
import * as THREE from 'three';

const RAD = Math.PI / 180;
const X = new THREE.Vector3(1, 0, 0);
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => t * t * (3 - 2 * t);

// pelvis, chest: turn from address (degrees; − away from the target, + open to it)
// hip: pelvis towards the target (cm); head: the same for the head (cm); out: the head towards the ball (cm)
// arm / shaft: seen face-on, degrees round from straight down (+ going back, 180 = straight up) …
// armIn / shaftIn: … and how far each points out towards the ball (+) or in behind him (−)
// ext: how straight the lead arm is (over 1 the shoulder reaches with it); flex: the lead wrist (degrees; + cupped, − bowed)
const POSITIONS = [
  { p: 'P1' }, // address: as set up for each club
  { p: 'P1b', pelvis: -5, chest: -14, hip: -0.5, head: -0.2, out: -0.4 }, // everything starts away together
  { p: 'P2', pelvis: -13, chest: -34, hip: -1, head: -0.5, out: -1, arm: 38, armIn: 3, shaft: 90, shaftIn: -3, ext: 0.985 },
  { p: 'P3', pelvis: -30, chest: -68, hip: -2.2, head: -1, out: -1.5, arm: 90, armIn: -11, shaft: 176, shaftIn: -36, ext: 0.98, flex: 6 },
  { p: 'P4', pelvis: -46, chest: -97, hip: -1.2, head: -1, out: -1, arm: 146, armIn: -31, shaft: 240, shaftIn: -8, ext: 0.975, flex: 4 },
  { p: 'P4b', pelvis: -36, chest: -93, hip: 1.8, head: -1.2, out: -0.5 }, // the change of direction: hips already going, arms still up
  { p: 'P5', pelvis: -6, chest: -52, hip: 6, head: -1.5, out: 0.5, arm: 90, armIn: -20, shaft: 190, shaftIn: -42, ext: 0.98, flex: -4 },
  { p: 'P6', pelvis: 22, chest: -14, hip: 8.5, head: -3, out: 0.5, arm: 33, armIn: 2, shaft: 92, shaftIn: -8, ext: 0.985 },
  { p: 'P7', pelvis: 38, chest: 14, hip: 10, head: -3.5, ext: 1.02 }, // impact: arms and club solved to the ball
  { p: 'P8', pelvis: 54, chest: 42, hip: 12, head: -2, arm: -34, armIn: 6, shaft: -88, shaftIn: 0, ext: 0.99 },
  { p: 'P9', pelvis: 78, chest: 88, hip: 13.5, head: 3, arm: -92, armIn: -14, shaft: -172, shaftIn: -36, ext: 0.965, flex: 6 },
  { p: 'P9b', pelvis: 87, chest: 104, hip: 14.2, head: 5, arm: -115, armIn: -20, shaft: -193, shaftIn: -44, ext: 0.94 },
  { p: 'P9c', pelvis: 95, chest: 124, hip: 15, head: 8, arm: -150, armIn: -30, shaft: -225, shaftIn: -52, ext: 0.84 },
  { p: 'P10', pelvis: 100, chest: 136, hip: 15.5 }, // the finish: arms as captured
];
// what longer clubs change: a wider, flatter, slightly longer swing with the ball swept off the tee
const WOODS = { P4: { shaft: 250, armIn: -33, shaftIn: -6 }, P3: { shaftIn: -40 }, P7: { head: -5 }, P6: { head: -4 } };
const LEAN = { DR: 0, '2W': 2, '3W': 3, PW: 8, SW: 7, LW: 6 }; // shaft lean at impact (degrees, hands ahead); irons 7
const LAG = 0.012; // the club is still going back for a moment after the arms have stopped (s)

/** A smooth curve through (t, v) points that never overshoots them (monotone cubic). */
export function curve(pts) {
  const n = pts.length;
  const T = pts.map((p) => p[0]);
  const Y = pts.map((p) => p[1]);
  const d = [];
  for (let i = 0; i < n - 1; i++) d.push((Y[i + 1] - Y[i]) / (T[i + 1] - T[i]));
  const s = [0];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) s.push(0);
    else {
      const h0 = T[i] - T[i - 1];
      const h1 = T[i + 1] - T[i];
      s.push((3 * (h0 + h1)) / ((2 * h1 + h0) / d[i - 1] + (h1 + 2 * h0) / d[i]));
    }
  }
  s.push(0);
  return (t) => {
    if (t <= T[0]) return Y[0];
    if (t >= T[n - 1]) return Y[n - 1];
    let i = 0;
    while (t > T[i + 1]) i++;
    const h = T[i + 1] - T[i];
    const x = (t - T[i]) / h;
    const x2 = x * x;
    const x3 = x2 * x;
    return Y[i] * (2 * x3 - 3 * x2 + 1) + s[i] * h * (x3 - 2 * x2 + x) + Y[i + 1] * (3 * x2 - 2 * x3) + s[i + 1] * h * (x3 - x2);
  };
}

/** Direction ↔ (face-on angle, in/out angle), in body space. */
const dirOf = (a, i, out = new THREE.Vector3()) => out.set(-Math.sin(a) * Math.cos(i), -Math.cos(a) * Math.cos(i), Math.sin(i));
// The curves themselves run in the plane each part starts in (tilted down to the ball), as angles round
// that plane and off it: a swing moves round its plane, so in between positions the club stays on it.
class Plane {
  constructor(d) {
    this.down = new THREE.Vector3(0, d.y, d.z).normalize();
    this.n = new THREE.Vector3(-1, 0, 0).cross(this.down).normalize();
  }
  angles(v) {
    const off = Math.asin(Math.max(-1, Math.min(1, v.dot(this.n))));
    return [Math.atan2(-v.x, v.dot(this.down)), off];
  }
  dir(a, off, out) {
    const c = Math.cos(off);
    return out.copy(this.down).multiplyScalar(Math.cos(a) * c).addScaledVector(X, -Math.sin(a) * c).addScaledVector(this.n, Math.sin(off));
  }
}
const near = (a, ref) => a + Math.round((ref - a) / (2 * Math.PI)) * 2 * Math.PI;

const _e = [0, 1, 2].map(() => new THREE.Vector3());
const _m = new THREE.Matrix4();
const _qx = new THREE.Quaternion();

export class Tour {
  /** at: the clip times of P2…P10 in this capture. */
  constructor(id, at) {
    const wood = /W$/.test(id) && !/^[PSL]/.test(id) || id === 'DR';
    this.lean = (LEAN[id] ?? 7) * RAD;
    this.at = at;
    this.keys = POSITIONS.map((k) => ({ ...k, ...(wood ? WOODS[k.p] : null), t: at[k.p] }));
    this.body = null; // the body's corrections, once worked out
    this.club = null; // the arms' and club's path, once worked out
    this.vary = null; // what's a little different about this swing (see loosen)
  }

  key(p) {
    return this.keys.find((k) => k.p === p);
  }

  /**
   * How much to turn and move the captured body at each position so it measures as it should.
   * read(t, corr) poses the body with a trial correction and returns { pelvis, chest, hip, head } (radians, m).
   */
  solveBody(read, seed = {}) {
    const zero = { pelvis: 0, chest: 0, hip: 0, head: 0, out: 0 };
    const base = read(this.at.P1, zero);
    const want = { pelvis: (k) => k.pelvis * RAD, chest: (k) => k.chest * RAD, hip: (k) => k.hip / 100, head: (k) => k.head / 100, out: (k) => k.out / 100 };
    const pts = Object.fromEntries(Object.keys(zero).map((n) => [n, [[this.at.P1, 0]]]));
    for (const k of this.keys.slice(1)) {
      // start from another club's answer when there is one: they're nearly the same
      const c = { ...(seed[k.p] || zero) };
      for (let i = seed[k.p] ? 3 : 0; i < 5; i++) {
        const now = read(k.t, c);
        for (const n in want) {
          if (k[n] == null) continue;
          let e = want[n](k) - (now[n] - base[n]);
          if (n === 'pelvis' || n === 'chest') e = near(e, 0);
          c[n] += e;
        }
      }
      seed[k.p] = c;
      // the head has no target at the finish: it comes up to watch the ball as captured
      for (const n in want) pts[n].push([k.t, c[n]]);
    }
    this.body = Object.fromEntries(Object.entries(pts).map(([n, p]) => [n, curve(p)]));
  }

  /**
   * No two swings are quite the same: this one's turn, sway, length and plane are a touch off the pattern, most
   * at the top and in the finish. At the ball every one of them is back to nothing, so contact is as exact as ever.
   */
  loosen() {
    const r = (a) => (Math.random() + Math.random() - 1) * a;
    this.vary = { top: { chest: r(0.09), pelvis: r(0.05), hip: r(0.012), out: r(0.01), shaft: r(0.16), armIn: r(0.05), arm: r(0.08) }, fin: { chest: r(0.14), pelvis: r(0.07), hip: r(0.014), head: r(0.02), out: r(0.02), shaft: r(0.12), arm: r(0.1) } };
  }
  /** This swing's difference in one thing (n) at time t. */
  off(n, t) {
    const v = this.vary;
    if (!v) return 0;
    const { P1, P4, P5, P7, P9 } = this.at;
    if (t < P7) return (v.top[n] || 0) * smooth(clamp01((t - P1) / (P4 - P1))) * (1 - smooth(clamp01((t - P4) / (P5 - P4))));
    return (v.fin[n] || 0) * smooth(clamp01((t - P7) / (P9 - P7) - 0.3));
  }

  /** The body's corrections at time t (blended with t2). */
  corr(t, t2, w2, out) {
    for (const n in this.body) out[n] = this.at2(t, t2, w2, this.body[n]) + this.off(n, t) * (1 - w2) + this.off(n, t2) * w2;
    return out;
  }

  /**
   * The club's frame at any shaft direction: measured against the plane of the shaft at address, so the
   * only thing left to choose is how far the club has turned about its own shaft (roll).
   */
  frame(s, out) {
    const e2 = _e[0].copy(this.N).addScaledVector(s, -this.N.dot(s)).normalize();
    const e3 = _e[1].copy(s).cross(e2);
    return out.setFromRotationMatrix(_m.makeBasis(s, e2, e3));
  }
  quat(s, roll, out) {
    return this.frame(s, out).multiply(_qx.setFromAxisAngle(X, roll)).multiply(this.C);
  }

  /**
   * The arms' and club's path. set: { u0 (shaft at address), arm0 (lead arm at address), n (out of the lead
   * palm, club space), across (lead knuckle line, club space) }; the club's rotation is identity at address.
   */
  startClub(set) {
    this.N = X.clone().cross(set.u0).normalize();
    this.C = new THREE.Quaternion();
    this.C.copy(this.frame(set.u0, new THREE.Quaternion())).invert();
    this.set = set;
    this.armPlane = new Plane(set.arm0);
    this.shaftPlane = new Plane(set.u0);
    Object.assign(this.key('P1'), { roll: 0, ext: set.ext0 });
    this.point(this.key('P1'), set.arm0, set.u0);
    for (const k of this.keys) {
      if (k.arm == null) continue;
      const arm = dirOf(k.arm * RAD, k.armIn * RAD);
      const shaft = dirOf(k.shaft * RAD, k.shaftIn * RAD);
      this.point(k, arm, shaft);
      if (k.flex != null) k.roll = this.rollFor(k, arm, shaft);
    }
  }

  /** Which way the lead arm and shaft point at a position. */
  point(k, arm, shaft) {
    [k.armR, k.armInR] = this.armPlane.angles(arm);
    [k.shaftR, k.shaftInR] = this.shaftPlane.angles(shaft);
  }

  /** Turn the club about its shaft until the lead wrist is bent as asked, cocked towards the thumb. */
  rollFor(k, arm, s) {
    const q = new THREE.Quaternion();
    const f = (r) => {
      this.quat(s, r, q);
      return [arm.dot(this.set.n.clone().applyQuaternion(q)) - Math.sin(k.flex * RAD), arm.dot(this.set.across.clone().applyQuaternion(q))];
    };
    const roots = [];
    let best = [Infinity, 0];
    let prev = f(-Math.PI)[0];
    for (let i = 1; i <= 90; i++) {
      const r = -Math.PI + (i * 2 * Math.PI) / 90;
      const [v, dev] = f(r);
      if (Math.abs(v) < best[0]) best = [Math.abs(v), r];
      if (v > 0 !== prev > 0) roots.push([r - ((2 * Math.PI) / 90) * (v / (v - prev)), dev]);
      prev = v;
    }
    if (!roots.length) return best[1];
    return roots.sort((x, y) => y[1] - x[1])[0][0]; // the one with the wrist cocked, not dropped
  }

  /** Impact: hands ahead, the face square, the lead arm at full stretch from this shoulder. Returns how far short it is (m). */
  solveImpact(S, ball, shaft, handAt, armLen, raise) {
    const k = this.key('P7');
    // the shaft: as at address, leaned towards the target, the hands higher (every good player's are)
    const u = this.set.u0.clone().applyAxisAngle(X, raise * RAD).applyAxisAngle(new THREE.Vector3(0, 0, 1), -this.lean);
    const q = new THREE.Quaternion().setFromUnitVectors(this.set.u0, u);
    const o = ball.clone().addScaledVector(u, -shaft);
    const wrist = o.clone().add(handAt.clone().applyQuaternion(q));
    const arm = wrist.sub(S);
    const d = arm.length();
    arm.divideScalar(d);
    this.point(k, arm, u);
    const r = this.frame(u, new THREE.Quaternion()).invert().multiply(q).multiply(this.C.clone().invert());
    k.roll = 2 * Math.atan2(r.x, r.w);
    if (k.roll > Math.PI) k.roll -= 2 * Math.PI;
    else if (k.roll < -Math.PI) k.roll += 2 * Math.PI;
    k.extR = d / armLen;
    return d - k.ext * armLen;
  }

  /** Draw the curves once every position is known. */
  finishClub() {
    // the angles run on from one position to the next: up to the top, back down and on through
    for (const n of ['armR', 'shaftR', 'roll']) {
      let last = 0;
      for (const k of this.keys) {
        if (k[n] == null) continue;
        k[n] = near(k[n], last);
        last = k[n];
      }
    }
    const line = (f, late = 0) => curve(this.keys.filter((k) => f(k) != null).map((k) => [k.t + (k.p === 'P4' ? late : 0), f(k)]));
    this.club = {
      arm: line((k) => k.armR),
      armIn: line((k) => k.armInR),
      shaft: line((k) => k.shaftR, LAG),
      shaftIn: line((k) => k.shaftInR),
      roll: line((k) => k.roll),
      ext: line((k) => k.extR ?? (k.p === 'P10' ? null : k.ext)),
    };
    const { P9b, P10 } = this.at;
    this.club.free = (t) => smooth(clamp01((t - P9b + 0.03) / (P10 - P9b - 0.1))); // the arms given back to the capture
  }

  /**
   * Which way the trail elbow points, all through the swing. path: [{ t, dir (shoulder to wrist), pole (where the
   * elbow would like to point) }], body space. Asked for afresh at every moment, that swings right round in an
   * instant wherever the arm happens to point the same way as the pole (just before impact), and the elbow
   * jerks. So the pole only has its say at a few positions; between them the elbow turns smoothly about the arm.
   */
  setElbow(path) {
    const at = [this.at.P1, this.at.P3, this.at.P4, this.at.P7, this.at.P8, this.at.P9, this.at.P9c];
    const side = new THREE.Vector3();
    const want = new THREE.Vector3();
    let last = 0;
    path.forEach((p, i) => {
      // a side of the arm to measure from, carried along with it
      if (i) side.applyQuaternion(_qx.setFromUnitVectors(path[i - 1].dir, p.dir));
      else side.copy(p.pole);
      side.addScaledVector(p.dir, -side.dot(p.dir)).normalize();
      p.side = side.clone();
      want.copy(p.pole).addScaledVector(p.dir, -p.pole.dot(p.dir));
      last = near(Math.atan2(_e[0].copy(side).cross(want).dot(p.dir), side.dot(want)), last);
      p.turn = last;
    });
    const turn = curve(at.map((t) => [t, path.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a)).turn]));
    this.elbow = { t0: path[0].t, dt: path[1].t - path[0].t, v: path.map((p) => p.side.applyAxisAngle(p.dir, turn(p.t))) };
  }
  elbowAt(t, out) {
    const { t0, dt, v } = this.elbow;
    const x = Math.max(0, Math.min(v.length - 1.001, (t - t0) / dt));
    const i = Math.floor(x);
    return out.copy(v[i]).lerp(v[i + 1], x - i);
  }

  at2(t, t2, w2, f) {
    const v = f(t);
    return w2 > 0 ? v + (f(t2) - v) * w2 : v;
  }

  /** Where the lead arm points, how straight it is, and the club's rotation at time t (blended with t2). */
  sample(t, t2, w2, out) {
    const c = this.club;
    const off = (n) => this.off(n, t) * (1 - w2) + this.off(n, t2) * w2;
    this.armPlane.dir(this.at2(t, t2, w2, c.arm) + off('arm'), this.at2(t, t2, w2, c.armIn) + off('armIn'), out.dir);
    this.shaftPlane.dir(this.at2(t, t2, w2, c.shaft) + off('shaft'), this.at2(t, t2, w2, c.shaftIn), _e[2]);
    this.quat(_e[2], this.at2(t, t2, w2, c.roll), out.quat);
    out.ext = this.at2(t, t2, w2, c.ext);
    out.free = this.at2(t, t2, w2, c.free);
    if (this.elbow) {
      this.elbowAt(t, out.elbow);
      if (w2 > 0) out.elbow.lerp(this.elbowAt(t2, _e[0]), w2);
    }
    return out;
  }
}
