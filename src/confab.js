// Talking it over: you walk back to your caddie, he tells you how he sees it, and shows you where. Three pictures, cut together: you coming to him;
// the two of you from in front; and the shot from just behind you both, his arm out down the line of it, for as long as you like.
import * as THREE from 'three';
import { lookTo } from './caddie.js';
import { surfaceAt as courseAt } from './course.js';

const UP = new THREE.Vector3(0, 1, 0);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => t * t * (3 - 2 * t);

export class Confab {
  /** sv: the view; F, D: down the line of the shot, and across it (to the ball's side). False (ok) if there's no room for it here. */
  constructor(sv, { F, D, putt, short, target }) {
    Object.assign(this, { sv, F, D, putt, short, target });
    this.t = 0;
    this.step = -1;
    this.head = {};
    this.ok = this.place();
    if (!this.ok) return;
    const c = sv.caddie;
    c.bag.visible = !putt; // (it stays off the green)
    c.grip = putt ? 0 : 1;
    // (close up, a face under the peak of a cap wants a little of the light that comes back off the grass)
    this.was = sv.hemi.intensity;
    sv.hemi.intensity *= 1.45;
    this.next();
  }

  /** Where the two of them stand: a few steps back from the ball, side by side. */
  place() {
    const { sv, F, D } = this;
    const B = sv.addressBall;
    const { hole } = sv;
    for (const back of this.putt ? [2.6, 2, 3.6] : [3.5, 2.8, 4.6, 6])
      for (const side of [0, 1.2, -1.2, 2.6, -2.6]) {
        const at = (s) => {
          const p = B.clone().addScaledVector(F, -back).addScaledVector(D, side + s);
          return p.setY(sv.surfaceAt(p.x, p.z));
        };
        const [you, him, far] = [at(0.28), at(-0.92), at(-1.7)];
        if ([you, him, far].some((p) => ['water', 'bunker', 'ob'].includes(courseAt(hole, p.x, p.z)) || Math.abs(p.y - B.y) > 1.3)) continue;
        if (Math.abs(you.y - him.y) > 0.35) continue;
        if ([you, him].some((p) => sv.rockSpots?.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < q.r + 0.7) || sv.treeData?.some((q) => Math.hypot(q.x - p.x, q.y - p.z) < 1.3))) continue;
        Object.assign(this, { you, him, mid: you.clone().lerp(him, 0.5) });
        return true;
      }
    return false;
  }

  /** Is the way clear from here to the two of them? */
  sees(p) {
    const { sv, mid } = this;
    if (sv.treeBlocked(p.x, p.z, mid.x, mid.z, 0.5)) return false;
    for (let k = 0.1; k < 0.95; k += 0.1) if (sv.hAt(p.x + (mid.x - p.x) * k, p.z + (mid.z - p.z) * k) > p.y + (mid.y + 0.9 - p.y) * k) return false;
    return sv.hAt(p.x, p.z) < p.y - 0.35;
  }

  next() {
    const { sv, F, D, mid, you, him } = this;
    const c = sv.caddie;
    const go = sv.golfer;
    const tall = sv.portrait;
    const spot = (f, d, h) => {
      const p = mid.clone().addScaledVector(F, f).addScaledVector(D, d);
      return p.setY(Math.max(sv.hAt(p.x, p.z) + 0.5, mid.y + h));
    };
    const from = Math.atan2(F.x, F.z);
    this.step++;
    if (this.short && this.step < 2) this.step = 2;
    this.at = 0;
    if (this.step === 0) {
      // you, walking back to him from your ball
      const way = him.clone().sub(sv.addressBall).setY(0).normalize();
      const p = [spot(-4.4, -2.5, 1.5), spot(-4.6, 2.4, 1.5), spot(-5.4, -0.6, 1.9)].find((q) => this.sees(q));
      if (!p) return this.next();
      this.long = 1.9;
      c.put(him.x, him.z, { x: him.x - way.x, z: him.z - way.z });
      c.play(null);
      const end = you.clone().addScaledVector(way, -0.25);
      this.stand('stroll', end, Math.atan2(way.x, way.z), this.long + 0.05);
      const look = mid.clone().addScaledVector(F, 0.9).addScaledVector(D, 0.1).setY(mid.y + 1.12);
      this.cut(p, () => ({ look, fov: tall ? 46 : 31 }));
    } else if (this.step === 1) {
      // the two of you, from in front
      const p = [spot(tall ? 6 : 5.2, 1.7, 1.45), spot(tall ? 6 : 5.2, -2, 1.45), spot(tall ? 5.6 : 4.8, 0.2, 1.5)].find((q) => this.sees(q));
      if (!p) return this.next();
      this.long = 3.7;
      c.put(him.x, him.z, { x: him.x + F.x + D.x * 0.75, z: him.z + F.z + D.z * 0.75 });
      c.play('tell');
      c.says = 3.9;
      this.stand('listen', you, from - this.turn(0.62));
      const look = mid.clone().addScaledVector(D, -0.1).setY(mid.y + 1.28);
      this.cut(p, () => ({ look, fov: (tall ? 42 : 22) - ease(clamp(this.at / 3.7, 0, 1)) * 1.6 }));
    } else if (this.step === 2) {
      // …and there's the shot, over your shoulders
      const q = tall ? [spot(-5.6, 0, 2.1), spot(-5, 0.5, 2.2), spot(-6.2, -0.4, 2.5)] : [spot(-3.5, 0.75, 1.95), spot(-3.3, -1.7, 1.95), spot(-4.6, 0.3, 2.4)];
      const p = q.find((w) => this.sees(w)) || q[2];
      this.long = 1e9;
      const T = this.target;
      c.put(him.x, him.z, { x: him.x + F.x * 10 + D.x * 0.9, z: him.z + F.z * 10 + D.z * 0.9 });
      c.there = this.putt ? T.clone() : T.clone().setY(Math.max(T.y, mid.y - 6)); // (at what he means, or over the edge towards it)
      c.play('point');
      c.says = this.short ? 3.4 : 2.6;

      this.stand('listen', you, from - this.turn(0.25));
      const far = Math.hypot(T.x - mid.x, T.z - mid.z);
      const look = mid.clone().lerp(T, clamp((this.putt ? 3.2 : 16) / Math.max(1, far), 0, 1));
      look.y = mid.y + 1.25 + clamp((T.y - mid.y) * (16 / Math.max(16, far)), -0.9, 1.2) - (this.putt ? 0.75 : 0);
      this.cut(p, () => ({ look, fov: tall ? 54 : 42 }));
    }
  }

  /** Round towards him, whichever side he's on. */
  turn(a) {
    return Math.sign(new THREE.Vector3().crossVectors(this.F, this.D).y || 1) * -a;
  }

  cut(pos, eye) {
    const { sv } = this;
    sv.caddie.lay(sv.sunWay);
    sv.fixed = { name: 'golfer', live: true, confab: true, pos, pivot: eye().look.clone(), aside: new THREE.Vector3() };
    sv.mode = 'fixed';
    sv.chase = null;
    sv.userYaw = sv.userPitch = 0;
    sv.frameGolfer();
    sv.watchFrom(pos, eye);
    sv.paintPatch(this.mid.x, this.mid.z);
  }

  /** You, doing this, over this spot and facing this way (arriving there when: after so many seconds). */
  stand(kind, p, yaw, when = null) {
    const go = this.sv.golfer;
    const { root } = go;
    go.mood = null;
    this.spot = null;
    if (!go.react(kind)) return;
    const hips = go.m.hips;
    root.position.copy(p);
    root.rotation.y = 0;
    const way = new THREE.Vector3();
    const at = new THREE.Vector3();
    const times = when == null ? [0, 1.5, 3] : [when];
    for (const t of times) {
      root.position.copy(p);
      go.mood.t = t;
      go.pose({ stage: 'address', t: 9, topB: 1, tD: 0.25 });
      root.updateMatrixWorld(true);
      way.add(new THREE.Vector3().setFromMatrixColumn(hips.matrixWorld, 2).setY(0).normalize());
      at.add(new THREE.Vector3().setFromMatrixPosition(hips.matrixWorld).sub(p).divideScalar(times.length));
    }
    if (when != null) {
      // (walking: the way he's going, not the way his hips swing)
      const a = go.walked(0.2, new THREE.Vector3());
      way.copy(go.walked(when, new THREE.Vector3())).sub(a);
    }
    const turn = yaw - Math.atan2(way.x, way.z);
    at.setY(0).applyAxisAngle(UP, turn);
    go.mood.t = 0;
    this.spot = { x: p.x - at.x, z: p.z - at.z, turn };
    this.head = {};
  }

  /** Before he's posed: where he is. */
  root(root) {
    if (!this.spot) return;
    root.position.set(this.spot.x, this.sv.hAt(this.spot.x, this.spot.z), this.spot.z);
    root.rotation.y = this.spot.turn;
  }

  /** …and after: the two of them look at each other, and at where it's going. */
  faces(dt) {
    const { sv, step } = this;
    const go = sv.golfer;
    const c = sv.caddie;
    if (!go.m?.neck?.[1] || !this.spot) return;
    this.at += dt;
    const t = this.at;
    const his = c.go.m ? c.go.faceAt((this._his ??= new THREE.Vector3())) : null;
    const yours = go.faceAt((this._yours ??= new THREE.Vector3()));
    const T = this.target;
    // (you: at him while he talks, with a nod; then where he's pointing, and back to him once)
    const you = step < 2 ? (step === 1 && t > 2.5 && t < 3.1 ? T : his) : t < 0.7 || (t > 3.6 && t < 5.2) ? his : T;
    const nod = (step === 1 && t > 1.5 && t < 2.5) || (step === 2 && t > 4 && t < 4.9) ? 0.11 * Math.sin(((t * 1.06) % 1) * Math.PI) ** 2 : 0;
    const gaze = lookTo(go.m, this.head, you, dt, nod);
    go.m.mimic?.tick(0, { gaze, smile: step === 2 && t > 3.8 ? 0.5 : 0.1 });
    c.eyesOn = step < 2 ? (step === 1 && t > 2.3 && t < 3.2 ? T : yours) : t < 2.6 ? T : t < 4.6 ? yours : t % 9 < 6.5 ? T : yours;
    if (t > this.long) this.next();
  }

  end() {
    if (this.was) this.sv.hemi.intensity = this.was;
    const c = this.sv.caddie;
    c.says = 0;
    c.eyesOn = c.there = null;
    c.bag.visible = true;
    c.play(null);
    c.stale = true;
    this.sv.golfer.react(null);
  }
}
