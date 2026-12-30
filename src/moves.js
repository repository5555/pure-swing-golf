// Recorded moves: a real person's motion capture, kept small (models/moves.bin, made by tools/mixamo_moves.py).
// Each frame holds how far every bone has turned from its rest pose, where the hips, feet and hands are, and how far
// each hand is closed, with no character in it, so either golfer can play it: `cal` is the same thing for the first
// frame of the swing they both already have, which is all it takes to know what each of their own bones should do.
import * as THREE from 'three';

const TURN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2); // as filmed → facing the ball, target to +x
const BACK = TURN.clone().invert();
const _a = new THREE.Quaternion();
const _v = new THREE.Vector3();

export class Moves {
  constructor(buf) {
    const n = new DataView(buf).getUint32(0, true);
    Object.assign(this, JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))));
    this.data = new Int16Array(buf, 4 + n);
    this.size = this.bones.length * 4 + this.spots.length * 3 + 2;
    this.cal.q = this.cal.q.map((q) => new THREE.Quaternion(...q).premultiply(TURN).multiply(BACK));
    this.cal.p = this.cal.p.map((p) => new THREE.Vector3(...p).applyQuaternion(TURN));
  }
  has(clip) {
    return !!this.clips[clip];
  }
  /** Room for one moment of a move: each bone's turn (q), each spot's place (p; metres), how closed each hand is (curl; 0–1). */
  room() {
    return { q: this.bones.map(() => new THREE.Quaternion()), p: this.spots.map(() => new THREE.Vector3()), curl: [0, 0] };
  }
  /** The moment t seconds into a move (as it was recorded: the bit kept may start later). */
  at(clip, t, out) {
    const [first, count, fps, from] = this.clips[clip];
    const f = Math.max(0, Math.min(count - 1.001, (t - from) * fps));
    const i = Math.floor(f);
    const k = f - i;
    const D = this.data;
    let a = (first + i) * this.size;
    let b = a + this.size;
    for (const q of out.q) {
      q.set(D[a], D[a + 1], D[a + 2], D[a + 3]).normalize().slerp(_a.set(D[b], D[b + 1], D[b + 2], D[b + 3]).normalize(), k);
      q.premultiply(TURN).multiply(BACK);
      a += 4;
      b += 4;
    }
    for (const p of out.p) {
      p.set(D[a], D[a + 1], D[a + 2]).lerp(_v.set(D[b], D[b + 1], D[b + 2]), k).multiplyScalar(this.fine).applyQuaternion(TURN);
      a += 3;
      b += 3;
    }
    // (degrees: about 70 with the fingers loose, 160 in a fist)
    for (let n = 0; n < 2; n++) out.curl[n] = Math.max(0, Math.min(1, ((D[a + n] + (D[b + n] - D[a + n]) * k) / 100 - 75) / 75));
    return out;
  }
}
