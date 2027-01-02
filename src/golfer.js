// The golfer in the 3D shot view.
// A motion-captured Mixamo character (models/golfer.glb, with the putt in golfer_putt.glb) is loaded
// in the background. A simple stand-in figure exists only for when he can't be had at all: it stays hidden while the model
// downloads (so phones don't flash an old-looking golfer first) and shows only if the model fails to
// load, or is still missing after a long wait on a very slow connection.
// Either way the pose is driven by the swing state from the pad:
//   { stage: 'address' }
//   { stage: 'back', b }            b = backswing amount (0 address → 1 full → ~1.1 overswing)
//   { stage: 'down', topB, d }      d = 0 at the top → 1 at impact
//   { stage: 'through', t, topB, tD }  seconds since impact, downswing time
import * as THREE from 'three';
import { clubHead3D } from './clubart.js';
import { Tour } from './tour.js';
import { ACTS, keyed, linear } from './acts.js';
import { Moves } from './moves.js';
import { Mimic } from './mimic.js';
import { Fabric, loadFolds, STRIPES, LEGS } from './fabric.js';
import { CUTS, GLOVES, iris, trimmed, trimOf, markIt, inkOn } from './trim.js';
import { FACES, NOSES, EYES, faceFrom } from './faces.js';
import { LOGOS } from './logos.js';
import { Head, HAIR, BEARDS, HATS } from './hair.js';
import { Blocks, light, skin } from './figure.js';
import { BODIES, BUILDS, Physique, USUAL } from './physique.js';

const YD = 1.0936; // yards per metre

/** Take a club out of the scene, freeing the shaft and grip made for it (the head is kept, to use again). */
function freeClub(club) {
  club.removeFromParent();
  club.traverse((o) => {
    if (o.userData.own) o.geometry.dispose();
  });
}
/** The same surface from every other row and column of its points: a quarter of the triangles, for a distance. */
function coarser(geo) {
  const { widthSegments: w, heightSegments: h } = geo.parameters;
  const at = (x, y) => y * (w + 1) + x;
  const ix = [];
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) ix.push(at(x + 2, y), at(x, y), at(x, y + 2), at(x + 2, y), at(x, y + 2), at(x + 2, y + 2));
  const out = new THREE.BufferGeometry();
  for (const k in geo.attributes) out.setAttribute(k, geo.attributes[k]);
  out.setIndex(ix);
  out.boundingSphere = geo.boundingSphere;
  return out;
}
const smooth = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.max(0, Math.min(1, t));
// ── Hands on the grip ──
// The capture's hands hang a little apart and open, so the club floated between them. Each frame both
// arms are bent (two-bone IK) to put the hands where they'd hold the club, and the fingers close round it.
const GRIP_R = 0.0247; // shaft axis to the middle of the palm / fingers (m, for an average hand)
const THUMB_R = 0.0195; // shaft axis to the thumb's bones (m)
// Each hand: how far down the grip (m), how far along the palm the shaft sits (0 = wrist, 1 = knuckles)
// and how far the hand is turned to the strong side (radians).
const GRIP_POSE = {
  L: { along: -0.03, seat: 0.82, strong: 0.2 },
  R: { along: 0.036, seat: 0.92, strong: 0.25 },
};
const RAISE = 6; // how much more upright the shaft is at impact than at address, at most (degrees)
const HINGE_MAX = 1.05; // how far the lead wrist bends at the top (radians)
const OPEN = 0.42; // how far he lays the face open for a splash shot (radians)
const WRIST_DOWN = 0.2; // how far the wrists angle down towards the club at address (radians)
// How the arms hang at address: degrees out from straight down (longer clubs reach further), and how
// much of the capture's hunch to take out (see POSTURE): he stands tallest to the driver.
const SETUP = {
  DR: { hang: 24, stand: 1.35 }, '2W': { hang: 22, stand: 1.3 }, '3W': { hang: 21, stand: 1.25 }, '5I': { hang: 18, stand: 1.15 }, '6I': { hang: 17, stand: 1.12 },
  '7I': { hang: 16, stand: 1.1 }, '8I': { hang: 15.5, stand: 1.07 }, '9I': { hang: 15, stand: 1.05 }, PW: { hang: 14, stand: 1 }, SW: { hang: 14, stand: 1 }, LW: { hang: 14, stand: 1 }, PT: { hang: 12, stand: 1 },
};
// How far each finger joint closes round the grip (degrees); thumb, index … little finger.
const CURL = [[0, 0, 0], [48, 72, 42], [58, 80, 48], [62, 82, 50], [66, 84, 52]];
const _v = [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector3());
const _q = [0, 1, 2, 3].map(() => new THREE.Quaternion());
const _m4 = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _e = new THREE.Vector3();
const _eu = new THREE.Euler();
const _eq = new THREE.Quaternion();
/** The points of a club's head furthest out every way (in the club's own space): enough to know what it's touching. */
function headEnds(club) {
  const all = [];
  club.updateMatrixWorld(true);
  const inv = club.matrixWorld.clone().invert();
  club.children[0].traverse((o) => {
    const p = o.isMesh && o.geometry?.attributes.position;
    if (!p) return;
    const to = inv.clone().multiply(o.matrixWorld);
    for (let i = 0; i < p.count; i++) all.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(to));
  });
  const ends = new Set();
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) {
    if (!x && !y && !z) continue;
    let best = null;
    let far = -Infinity;
    for (const p of all) {
      const d = p.x * x + p.y * y + p.z * z;
      if (d > far) (far = d), (best = p);
    }
    if (best) ends.add(best);
  }
  return [...ends];
}
const Z_AXIS = new THREE.Vector3(0, 0, 1); // out from the golfer towards the ball
const Y_AXIS = new THREE.Vector3(0, 1, 0); // a bone's own long axis
const X_AXIS = new THREE.Vector3(1, 0, 0);
/** Turn a bone (in world space) so that direction 'from' points along 'to'. */
function aimBone(bone, from, to) {
  const d = _q[0].setFromUnitVectors(from.normalize(), to.normalize());
  const world = bone.getWorldQuaternion(_q[1]).premultiply(d);
  bone.quaternion.copy(bone.parent.getWorldQuaternion(_q[2]).invert().multiply(world));
  bone.updateMatrixWorld(true);
}
/** An angle, the short way round. */
const turnOf = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
/** Turn q part (k) of the way to p (by way of -p, if way is -1), however far round that is. */
function turnTo(q, p, way, k) {
  const cos = Math.max(-1, Math.min(1, q.dot(p) * way));
  const a = Math.acos(cos);
  const s = Math.sin(a);
  if (s < 1e-4) return q;
  const f = Math.sin((1 - k) * a) / s;
  const g = (Math.sin(k * a) / s) * way;
  return q.set(q.x * f + p.x * g, q.y * f + p.y * g, q.z * f + p.z * g, q.w * f + p.w * g).normalize();
}
/**
 * Bend upper arm and forearm so the hand reaches tPos, then set the hand's world rotation. The elbow stays
 * on its current side, or points along pole if given (own: how much of its current side to keep). calm: { v, turn },
 * where it pointed last time and how far round it may go from there (radians), so it never snaps across.
 */
function reach(arm, tPos, tQuat, pole = null, own = 0, calm = null) {
  const pa = arm.up.getWorldPosition(_v[0]);
  if (arm.clav) {
    // a hand a little too far away: the shoulder goes with it, as a real one does, before the arm locks out
    const len = arm.len * arm.up.matrixWorld.getMaxScaleOnAxis();
    const over = pa.distanceTo(tPos) - len * 0.982;
    if (over > 0) {
      const c = arm.clav.getWorldPosition(_v[1]);
      const to = _v[2].copy(tPos).sub(pa).normalize().multiplyScalar(Math.min(over, 0.06)).add(pa);
      aimBone(arm.clav, pa.clone().sub(c), to.clone().sub(c));
      arm.up.getWorldPosition(pa);
    }
  }
  const pb = arm.fore.getWorldPosition(_v[1]);
  const pc = arm.hand.getWorldPosition(_v[2]);
  const l1 = pa.distanceTo(pb);
  const l2 = pb.distanceTo(pc);
  const dir = _v[3].copy(tPos).sub(pa);
  // easing into dead straight: an arm that reaches it at full speed makes the elbow snap
  const full = l1 + l2;
  const easy = full * 0.984;
  const far = dir.length();
  const dist = Math.max(Math.abs(l1 - l2) + 1e-4, far <= easy ? far : easy + full * 0.0155 * (1 - Math.exp((easy - far) / (full * 0.0155))));
  dir.normalize();
  const bend = _v[4].copy(pb).sub(pa);
  bend.addScaledVector(dir, -bend.dot(dir));
  if (pole) bend.normalize().multiplyScalar(own).addScaledVector(pole, 1 - own).addScaledVector(dir, -(1 - own) * pole.dot(dir));
  if (bend.lengthSq() < 1e-10) bend.set(0, -1, 0).addScaledVector(dir, -dir.y);
  bend.normalize();
  if (calm) {
    const from = calm.v?.addScaledVector(dir, -calm.v.dot(dir)).normalize();
    if (from && calm.turn != null) {
      const a = Math.atan2(new THREE.Vector3().crossVectors(from, bend).dot(dir), from.dot(bend));
      if (Math.abs(a) > calm.turn) bend.copy(from).applyAxisAngle(dir, Math.sign(a) * calm.turn);
    }
    calm.v = bend.clone();
  }
  const cosA = Math.max(-1, Math.min(1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)));
  const elbow = _v[5].copy(pa).addScaledVector(dir, cosA * l1).addScaledVector(bend, Math.sqrt(1 - cosA * cosA) * l1);
  aimBone(arm.up, pb.clone().sub(pa), elbow.clone().sub(pa));
  const nb = arm.fore.getWorldPosition(new THREE.Vector3());
  const nc = arm.hand.getWorldPosition(new THREE.Vector3());
  const goal = pa.clone().addScaledVector(dir, dist);
  aimBone(arm.fore, nc.sub(nb), goal.sub(nb));
  arm.hand.quaternion.copy(arm.fore.getWorldQuaternion(_q[2]).invert().multiply(tQuat));
  turnForearm(arm);
  arm.hand.updateMatrixWorld(true);
}

/** Which way an elbow folds, in its upper arm's own space: from how he's modelled, arms out and his toes in front of him. */
function foldOf(arm, legs, scene) {
  const at = new Map();
  scene.traverse((o) => o.isSkinnedMesh && o.skeleton.bones.forEach((b, i) => at.has(b) || at.set(b, o.skeleton.boneInverses[i].clone().invert())));
  const bones = [arm.up, arm.fore, arm.hand, legs[0].foot, legs[0].toe];
  if (bones.some((b) => !at.has(b))) return null;
  const [up, fore, hand, foot, toe] = bones.map((b) => new THREE.Vector3().setFromMatrixPosition(at.get(b)));
  const along = fore.clone().sub(up).normalize();
  const fold = hand.sub(fore).normalize();
  fold.addScaledVector(along, -fold.dot(along));
  if (fold.length() < 0.2) fold.copy(toe.sub(foot).setY(0).normalize()).addScaledVector(along, -fold.dot(along)); // (modelled with it all but straight: that says nothing)
  const q = new THREE.Quaternion();
  at.get(arm.up).decompose(new THREE.Vector3(), q, new THREE.Vector3());
  return fold.normalize().applyQuaternion(q.invert());
}
/** reach(), but with the elbow as a real one is: it only folds, one way, and the upper arm turns to suit. k: how much of that (0–1). */
export function reachFolded(arm, tPos, tQuat, k = 1) {
  if (!arm.fold || k <= 0) return reach(arm, tPos, tQuat);
  const q = arm.up.getWorldQuaternion(new THREE.Quaternion());
  reach(arm, tPos, tQuat, arm.fold.clone().applyQuaternion(q).negate(), 1 - k);
  // (turn the upper arm in its socket till the forearm is straight up its fold)
  const a = arm.up.getWorldPosition(new THREE.Vector3());
  const b = arm.fore.getWorldPosition(new THREE.Vector3());
  const lower = arm.hand.getWorldPosition(new THREE.Vector3()).sub(b);
  const along = b.sub(a).normalize();
  const fold = arm.fold.clone().applyQuaternion(arm.up.getWorldQuaternion(q));
  fold.addScaledVector(along, -fold.dot(along)).normalize();
  lower.addScaledVector(along, -lower.dot(along));
  const bent = lower.length() / arm.hand.position.length() / arm.up.matrixWorld.getMaxScaleOnAxis();
  if (bent < 1e-3) return;
  lower.normalize();
  const turn = Math.atan2(new THREE.Vector3().crossVectors(fold, lower).dot(along), fold.dot(lower)) * k * smooth(clamp01(bent / 0.12));
  const fore = arm.fore.getWorldQuaternion(new THREE.Quaternion());
  arm.up.quaternion.copy(arm.up.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q.premultiply(_q[0].setFromAxisAngle(along, turn))));
  arm.up.updateMatrixWorld(true);
  // (his forearm goes round with it, but still points at the same place)
  arm.fore.quaternion.copy(arm.up.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(fore));
  arm.fore.updateMatrixWorld(true);
  arm.hand.quaternion.copy(arm.fore.getWorldQuaternion(_q[2]).invert().multiply(tQuat));
  turnForearm(arm);
  arm.hand.updateMatrixWorld(true);
}

/**
 * How thick he is through the trunk, dressed: [half his width, half his depth, how far forward the middle is] (m) at each
 * tenth of the way from his hips to his neck.
 */
function girthOf(scene, bone) {
  const rest = (n) => {
    const b = bone(n);
    let sk = null;
    scene.traverse((o) => o.isSkinnedMesh && (sk ||= o.skeleton.bones.includes(b) ? o.skeleton : null));
    return { b, inv: sk.boneInverses[sk.bones.indexOf(b)] };
  };
  const at = (n) => new THREE.Vector3().setFromMatrixPosition(rest(n).inv.clone().invert());
  const [hips, neck, arm] = ['Hips', 'Neck', 'LeftArm'].map(at);
  const rows = Array.from({ length: 11 }, () => [0, -1, 1]);
  let any = false;
  scene.traverse((o) => {
    if (!o.isSkinnedMesh || (o.material.name !== 'shirt' && o.material.name !== 'slacks')) return;
    const P = o.geometry.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const k = Math.round(((P.getY(i) - hips.y) / (neck.y - hips.y)) * 10);
      const x = Math.abs(P.getX(i));
      if (k < 0 || k > 10 || x > Math.abs(arm.x) * 0.95) continue;
      any = true;
      const r = rows[k];
      const z = P.getZ(i) - (hips.z + ((neck.z - hips.z) * k) / 10);
      r[0] = Math.max(r[0], x);
      r[1] = Math.max(r[1], z);
      r[2] = Math.min(r[2], z);
    }
  });
  // (each goes with the bones at its height, as his clothes do)
  const spine = ['Hips', 'Spine', 'Spine1', 'Spine2'].map((n) => ({ y: at(n).y, ...rest(n) }));
  return rows.map(([w, f, b], k) => {
    const ok = any && f > b;
    const y = hips.y + ((neck.y - hips.y) * k) / 10;
    let i = 0;
    while (i < 2 && y > spine[i + 1].y) i++;
    return {
      w: w || 0.16, d: ok ? (f - b) / 2 : 0.11, mid: new THREE.Vector3(0, y, hips.z + ((neck.z - hips.z) * k) / 10 + (ok ? (f + b) / 2 : 0)),
      a: spine[i], b: spine[i + 1], u: smooth(clamp01((y - spine[i].y) / (spine[i + 1].y - spine[i].y))), at: new THREE.Vector3(), side: new THREE.Vector3(), front: new THREE.Vector3(),
    };
  });
}
const ARM_R = [0.045, 0.036, 0.03]; // (how thick his arm is itself at the elbow, halfway along and near the wrist)
// Where along his forearm to look (0 elbow, 1 wrist; past that, m down his hand) and how thick he is there, for that:
const IN_ARM = [[0, 0.05], [0.3, 0.046], [0.55, 0.04], [0.8, 0.034], [1.03, 0.032], [1.085, 0.034], [1.15, 0.02]];
/** How far in (m) a point is, for something this thick there, and (to) which way is out: his trunk taken as an oval at each height. */
function inTrunk(at, thick, body, to = null) {
  const { rows, size } = body;
  // which height of him it's at
  let k = -1;
  let u = 0;
  for (let i = 0; i < 9 && k < 0; i++) {
    const e = _e.copy(rows[i + 1].at).sub(rows[i].at);
    u = _p.copy(at).sub(rows[i].at).dot(e) / e.lengthSq();
    if (u <= 1) k = i;
  }
  if (k < 0 || u < (k ? -0.6 : -1.2)) return 0;
  u = clamp01(u);
  const r = rows[k], r2 = rows[k + 1];
  const p = _p.copy(at).sub(_e.copy(r.at).lerp(r2.at, u));
  const { side, front } = u < 0.5 ? r : r2;
  const w = (r.w + (r2.w - r.w) * u + thick) * size;
  const d = (r.d + (r2.d - r.d) * u + thick) * size;
  const x = p.dot(side) / w;
  const z = p.dot(front) / d;
  const n = Math.hypot(x, z);
  if (n >= 1) return 0;
  to?.copy(side).multiplyScalar(x * w).addScaledVector(front, z * d).normalize();
  return ((1 - n) * Math.hypot(x * w, z * d)) / (n || 1) / size;
}

/**
 * Swing his elbow out, about the line from his shoulder to his hand, till the forearm's clear of his body: the hand stays
 * where it is. was: { a, t } how far it was swung, and when, so it goes there smoothly; t: now; k: how much of it (0–1).
 */
function clearOf(arm, body, was, t, k = 1) {
  const s = arm.up.getWorldPosition(new THREE.Vector3());
  const e = arm.fore.getWorldPosition(new THREE.Vector3());
  const h = arm.hand.getWorldPosition(new THREE.Vector3());
  const axis = h.clone().sub(s).normalize();
  const rel = e.clone().sub(s);
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  // how far in (m) the arm would be, swung this far round
  const inside = (a) => {
    const el = rel.clone().applyQuaternion(q.setFromAxisAngle(axis, a)).add(s);
    let worst = 0;
    for (let i = 0; i < 3; i++) {
      worst = Math.max(worst, inTrunk(p.copy(el).lerp(h, i * 0.35), ARM_R[i], body));
    }
    return worst;
  };
  let best = 0;
  if (inside(0) > 0.004) {
    let low = Infinity;
    for (let i = -9; i <= 9; i++) {
      const a = i * 0.15;
      const cost = inside(a) + Math.abs(a) * 0.012;
      if (cost < low) [low, best] = [cost, a];
    }
  }
  const dt = t - (was.t ?? -9);
  if (dt >= 0 && dt < 0.12) {
    // (a spring here too)
    const off = was.a - best;
    const v = ((was.v || 0) + 12 * off) * dt;
    was.v = ((was.v || 0) - 12 * v) * Math.exp(-12 * dt);
    best += (off + v) * Math.exp(-12 * dt);
  } else was.v = 0;
  was.a = best;
  was.t = t;
  best *= k;
  if (Math.abs(best) < 0.002) return;
  const hand = arm.hand.getWorldQuaternion(new THREE.Quaternion());
  const turn = arm.up.getWorldQuaternion(new THREE.Quaternion()).premultiply(q.setFromAxisAngle(axis, best));
  arm.up.quaternion.copy(arm.up.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(turn));
  arm.up.updateMatrixWorld(true);
  arm.hand.quaternion.copy(arm.fore.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(hand));
  turnForearm(arm);
  arm.hand.updateMatrixWorld(true);
}

/** The lower forearm goes round with the hand. */
function turnForearm(arm) {
  if (arm.twist) {
    // the lower forearm turns part of the way with the hand, as a real one does, so the wrist never looks wrung
    const q = _q[0].copy(arm.hand.quaternion).multiply(_q[1].copy(arm.handRest).invert());
    let a = 2 * Math.atan2(q.y, q.w);
    if (a > Math.PI) a -= 2 * Math.PI;
    else if (a < -Math.PI) a += 2 * Math.PI;
    arm.twist.quaternion.copy(arm.twistRest).multiply(_q[1].setFromAxisAngle(Y_AXIS, a * 0.6));
  }
}

/** His shoes are shorter than the feet that were filmed: up on his toes, his ankle's not so high. */
function lower(s, at, q) {
  if (s) at.y += Math.min(0, _v[0].copy(s.short).applyQuaternion(q).y - s.level) * YD;
}

/** Bend a leg so the ankle goes to tPos (world), knee staying on its own side, the foot turned to tQuat. */
function plant(leg, tPos, tQuat) {
  const pa = leg.up.getWorldPosition(_v[0]);
  const pb = leg.knee.getWorldPosition(_v[1]);
  const pc = leg.foot.getWorldPosition(_v[2]);
  const l1 = pa.distanceTo(pb);
  const l2 = pb.distanceTo(pc);
  const dir = _v[3].copy(tPos).sub(pa);
  const dist = Math.max(Math.abs(l1 - l2) + 1e-4, Math.min((l1 + l2) * 0.9995, dir.length()));
  dir.normalize();
  const bend = _v[4].copy(pb).sub(pa);
  bend.addScaledVector(dir, -bend.dot(dir)).normalize();
  const cosA = Math.max(-1, Math.min(1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)));
  const knee = _v[5].copy(pa).addScaledVector(dir, cosA * l1).addScaledVector(bend, Math.sqrt(1 - cosA * cosA) * l1);
  const goal = dir.multiplyScalar(dist).add(pa);
  aimBone(leg.up, pb.sub(pa), pc.copy(knee).sub(pa));
  leg.knee.getWorldPosition(pb);
  leg.foot.getWorldPosition(pc);
  aimBone(leg.knee, pc.sub(pb), goal.sub(pb));
  leg.foot.quaternion.copy(leg.knee.getWorldQuaternion(_q[2]).invert().multiply(tQuat));
  leg.foot.updateMatrixWorld(true);
}

// Real club specs: length (inches) and lie angle (degrees, shaft to the ground at address).
// Longer, flatter clubs put the ball further from the feet: driver furthest, putter closest.
const CLUB_SPECS = {
  DR: { len: 45.5, lie: 57 },
  '2W': { len: 43.5, lie: 57.5 },
  '3W': { len: 43, lie: 58 },
  '5I': { len: 38, lie: 61 },
  '6I': { len: 37.5, lie: 61.75 },
  '7I': { len: 37, lie: 62.5 },
  '8I': { len: 36.5, lie: 63.25 },
  '9I': { len: 36, lie: 64 },
  PW: { len: 35.5, lie: 64 },
  SW: { len: 35.25, lie: 64 },
  LW: { len: 35, lie: 64 },
  PT: { len: 34, lie: 70 },
};
const GRIP = 0.08; // metres of shaft inside the hands

// ── The shaft and grip's look (made once, shared by every club) ──
const canvasTex = (w, h, draw, srgb = true) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};
let SHAFT_LOOK = null;
function shaftLook() {
  if (SHAFT_LOOK) return SHAFT_LOOK;
  // steel: polished, with the stepped rings down its middle that real steel shafts have
  // (along the texture: 0 at the head end, 1 at the grip end)
  const steelMap = canvasTex(8, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, '#c9cfd4');
    gr.addColorStop(0.5, '#eef1f3');
    gr.addColorStop(1, '#c9cfd4');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) {
      const v = 0.3 + i * 0.05; // from the head end
      const y = h * (1 - v);
      g.fillStyle = 'rgba(60,66,72,0.55)';
      g.fillRect(0, y, w, 2);
      g.fillStyle = 'rgba(255,255,255,0.7)';
      g.fillRect(0, y + 2, w, 1);
    }
  });
  // graphite (the woods): near-black, a faint weave, and a band of deep blue-grey up by the grip
  const graphiteMap = canvasTex(64, 512, (g, w, h) => {
    g.fillStyle = '#16191d';
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 3) {
      g.fillStyle = y % 6 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.12)';
      g.fillRect(0, y, w, 1);
    }
    const band = g.createLinearGradient(0, h * 0.06, 0, h * 0.3);
    band.addColorStop(0, 'rgba(70,92,120,0)');
    band.addColorStop(0.3, 'rgba(70,92,120,0.85)');
    band.addColorStop(0.75, 'rgba(70,92,120,0.85)');
    band.addColorStop(1, 'rgba(70,92,120,0)');
    g.fillStyle = band;
    g.fillRect(0, h * 0.06, w, h * 0.24);
    g.fillStyle = 'rgba(210,216,222,0.8)';
    g.fillRect(0, h * 0.305, w, 2);
  });
  // the grip: a fine diamond texture over black rubber, a light alignment stripe down the back
  const gripDraw = (bump) => (g, w, h) => {
    g.fillStyle = bump ? '#808080' : '#1c1e21';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = bump ? '#b0b0b0' : 'rgba(255,255,255,0.07)';
    g.lineWidth = 1;
    for (let k = -h; k < w + h; k += 6) {
      g.beginPath();
      g.moveTo(k, 0);
      g.lineTo(k + h, h);
      g.moveTo(k + h, 0);
      g.lineTo(k, h);
      g.stroke();
    }
    if (!bump) {
      g.fillStyle = 'rgba(150,156,160,0.55)';
      g.fillRect(w * 0.48, 0, w * 0.04, h);
    }
    // smooth bands at both ends
    g.fillStyle = bump ? '#808080' : '#232529';
    g.fillRect(0, 0, w, h * 0.05);
    g.fillRect(0, h * 0.93, w, h * 0.07);
  };
  const gripMap = canvasTex(256, 256, gripDraw(false));
  const gripBump = canvasTex(256, 256, gripDraw(true), false);
  SHAFT_LOOK = {
    steel: new THREE.MeshStandardMaterial({ map: steelMap, metalness: 1, roughness: 0.18 }),
    graphite: new THREE.MeshPhysicalMaterial({ map: graphiteMap, metalness: 0.2, roughness: 0.45, clearcoat: 1, clearcoatRoughness: 0.08 }),
    grip: new THREE.MeshStandardMaterial({ map: gripMap, bumpMap: gripBump, bumpScale: 0.6, roughness: 0.78, metalness: 0 }),
    cap: new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: 0.6 }),
    ferrule: new THREE.MeshPhysicalMaterial({ color: 0x0d0e10, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1 }),
    ring: new THREE.MeshStandardMaterial({ color: 0xc8ccd0, metalness: 1, roughness: 0.2 }),
  };
  // (they bend: from below his hands on down, more and more towards the head)
  for (const mat of [SHAFT_LOOK.steel, SHAFT_LOOK.graphite]) {
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, FLEX);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uFlex;\nuniform float uLong;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n  { float s = clamp( ( 0.5 - position.y / uLong - 0.25 ) / 0.75, 0.0, 1.0 ); transformed += uFlex * s * s; }');
    };
    mat.customProgramCacheKey = () => 'flex';
  }
  return SHAFT_LOOK;
}
/** How far the end of the shaft's bent from straight (m, as the shaft's drawn), and how long it is. */
const FLEX = { uFlex: { value: new THREE.Vector3() }, uLong: { value: 1 } };
const HANDS_Z = 0.4; // how far in front of the body the hands hang (m)
const HANDS_Z_PUTT = 0.32;

// Motion-capture clips: the times (s) of the address, the top of the backswing and the finish.
// Impact is found per club by sweeping the downswing for the moment the clubhead meets the ball.
const MODEL_DIR = new URL('../models/', import.meta.url);
const VER = new URL(import.meta.url).searchParams.get('v');
// Two looks, both moved by the same captured swings: the original mannequin and a realistic person,
// a MetaHuman made for this game (tools/metahuman_golfer.py; a work in progress, off by default).
const MODELS = {
  stick: null, // (the first one: put together from simple shapes, see buildStandIn)
  classic: { drive: 'golfer.glb', putt: 'golfer_putt.glb' },
  real: { drive: 'golfer_real.glb', putt: 'golfer_real_putt.glb', folds: true, head: 'golfer_real_head.glb', tone: '#834d42' },
  // (a trial: Mixamo's Brian dressed for golf, see tools/brian_golfer.py)
  brian: { drive: 'golfer_brian.glb', putt: 'golfer_brian_putt.glb', head: 'golfer_brian_head.glb', tone: '#b08274' },
};
// (who's who on the Your Golfer page, in this order)
export const GOLFERS = { stick: 'Version 1', classic: 'Version 2', real: 'Version 3', brian: 'Version 4' };
const KIND_KEY = 'pureSwing.who';
let KIND = 'brian';
try {
  if (Object.hasOwn(MODELS, localStorage.getItem(KIND_KEY))) KIND = localStorage.getItem(KIND_KEY);
} catch {
  /* storage blocked: keep the default */
}
export const golferKind = () => KIND;
// What the realistic golfer wears. Each piece is its own material (or two) in the model, a pale texture
// of folds and stitching times one plain colour, so recolouring it is free: nothing is downloaded or redrawn.
// Add a colour to a list, or a piece with the names of its materials, and it appears in the outfit picker.
export const OUTFIT = [
  { id: 'skin', name: 'Skin', mats: [], colors: { Natural: '#c79c7c', Fair: '#efc9ad', Light: '#dfae8a', Golden: '#dba97c', Olive: '#c0906a', Tan: '#ab7a56', Brown: '#8e6146', 'Deep Brown': '#6f4937' } },
  { id: 'face', name: 'Face', mats: [], only: 'brian', choices: ['His Own', ...Object.keys(FACES)] },
  { id: 'nose', name: 'Nose', mats: [], only: 'brian', choices: ['His Own', ...Object.keys(NOSES)] },
  { id: 'eyes', name: 'Eyes', mats: [], only: 'brian', colors: EYES },
  { id: 'hair', name: 'Hair', mats: [], choices: Object.keys(HAIR) },
  { id: 'beard', name: 'Beard', mats: [], choices: Object.keys(BEARDS) },
  { id: 'hairColor', name: 'Hair Color', mats: [], colors: { 'Dark Brown': '#3a281b', Black: '#29211b', Brown: '#5f4129', Blond: '#b08a55', Red: '#8a4522', Grey: '#8f8c88' } },
  { id: 'hat', name: 'Hat', mats: [], choices: Object.keys(HATS) },
  { id: 'cap', name: 'Hat Color', mats: ['cap'], colors: { White: '#eeeeee', Navy: '#1d2740', Black: '#1b1b1d', Red: '#a81f25', Green: '#1d4a35', Sky: '#7fb0d6', Grey: '#9aa0a5', Tan: '#b79a72', Maroon: '#5c1f2b', Orange: '#d9713a' } },
  { id: 'logo', name: 'Hat Logo', mats: [], choices: [...Object.keys(LOGOS), 'None'] },
  { id: 'shirt', name: 'Top Color', mats: ['shirt'], colors: { 'Light Blue': '#86b9e4', Blue: '#2f7cc0', White: '#ececec', Navy: '#222f4f', Red: '#b3262b', Green: '#2c6a4b', Pink: '#dc9aa6', Black: '#222225', Sand: '#cdb994', Plum: '#5b3050', Orange: '#d9713a', Teal: '#2d7f86', Heather: '#7d8a94', Cream: '#d9c7a6', Charcoal: '#3c4046', Mint: '#a9cdb8', Coral: '#d97a66', Mustard: '#c49a3a', Burgundy: '#64202f', Forest: '#1f3d2e', Lilac: '#a99bc4', Ice: '#cfdde6' } },
  { id: 'slacks', name: 'Slacks', mats: ['slacks'], colors: { Navy: '#222b40', Grey: '#74787e', Khaki: '#b8a585', White: '#dedcd6', Black: '#202022', Olive: '#565b45', Stone: '#c9c3b4', Brown: '#5a4636', 'Steel Blue': '#51657c', Charcoal: '#3c3f44', Silver: '#a9adb0', Sage: '#8b9179', Burgundy: '#54252e', Rust: '#8f5336', 'Powder Blue': '#9fb6c8' } },
  { id: 'leg', name: 'Slacks Cut', mats: [], choices: Object.keys(LEGS), only: 'brian' },
  { id: 'belt', name: 'Belt', mats: ['belt'], colors: { Black: '#1c1b1a', Brown: '#5a3824', White: '#e4e4e2', Navy: '#1f2a44' } },
  { id: 'shoes', name: 'Shoes', mats: ['shoes', 'laces'], colors: { White: '#eeeeee', Black: '#222224', Grey: '#8c9096', Brown: '#6b4630', Navy: '#26324d', Red: '#a3242c', Tan: '#7a4a2a' } },
  { id: 'cut', name: 'Shoe Style', mats: [], choices: CUTS, only: 'brian' },
  { id: 'shoe2', name: 'Shoe Accent', mats: [], only: 'brian', colors: { Black: '#1e1d1f', White: '#efefed', Navy: '#26324d', Sky: '#7fb0d6', Red: '#d5303a', Brown: '#3c2517', Gold: '#c9a24a' } },
  { id: 'sole', name: 'Soles', mats: [], only: 'brian', colors: { White: '#ececec', Black: '#17181b', Tan: '#8a5a36', Brown: '#2b1c12' } },
  { id: 'glove', name: 'Glove', mats: ['glove'], colors: { White: '#efefed', Black: '#232325', Grey: '#8f9296', Navy: '#26324d', Tan: '#b98352', Red: '#b3262b', Green: '#2c6a4b' } },
  { id: 'gloveCut', name: 'Glove Style', mats: [], only: 'brian', choices: GLOVES },
  { id: 'glove2', name: 'Glove Accent', mats: [], only: 'brian', colors: { Black: '#26272a', Grey: '#8f9296', Silver: '#c4c7c9', White: '#efefed', Navy: '#26324d', Tan: '#b98352', Red: '#a3333a' } },
  { id: 'gloveMark', name: 'Glove Logo', mats: [], only: 'brian', choices: ['None', 'Small', 'Large'] },
];
// stripes on the polo: which, and their colour (drawn by the cloth's own shader, see fabric.js: no picture to load)
const POLO = OUTFIT.findIndex((p) => p.id === 'shirt');
OUTFIT.splice(POLO + 1, 0, { id: 'stripes', name: 'Stripes', mats: [], choices: Object.keys(STRIPES) }, { id: 'stripe', name: 'Stripe Color', mats: [], colors: { White: '#ececec', Navy: '#1d2947', Black: '#1b1b1d', Red: '#b3262b', Sky: '#8fbfe0', Green: '#2c6a4b', Yellow: '#e6c04a', Grey: '#8c9096', Pink: '#dc9aa6', Orange: '#d9713a' } }, { id: 'chest', name: 'Chest Logo', mats: [], choices: ['None', 'Small', 'Large'], only: 'brian' });
// …or a quarter zip, done up or open over a polo, or a vest (Version 4's only, like his long sleeves: see fabric.js)
OUTFIT.splice(POLO, 0, { id: 'top', name: 'Top', mats: [], choices: ['Polo', 'Quarter Zip', 'Open Zip', 'Vest'], only: 'brian' });
OUTFIT.splice(POLO + 2, 0, { id: 'sleeve', name: 'Polo Underneath', mats: [], only: 'brian', colors: { White: '#ececec', Black: '#1d1d20', Navy: '#222f4f', Grey: '#8c9096', 'Light Blue': '#8fc0e6', Red: '#b3262b', Green: '#2c6a4b' } });
const OUTFIT_KEY = 'pureSwing.wearing';
// (till they pick something else: a dark blue hat, a plain blue polo, olive slacks and the rest black, with a white glove)
const WEARING = { skin: 'Natural', hair: 'Short', beard: 'Stubble', hairColor: 'Blond', hat: 'Fitted', cap: 'Navy', logo: 'Flag', top: 'Polo', shirt: 'Blue', sleeve: 'White', stripes: 'Plain', stripe: 'White', slacks: 'Olive', belt: 'Black', shoes: 'Black', cut: 'Plain', shoe2: 'White', sole: 'White', glove: 'White', leg: 'Regular', chest: 'None', gloveCut: 'Plain', glove2: 'Black', gloveMark: 'None', face: 'His Own', nose: 'His Own', eyes: 'Slate' };
// (what he's got on that somebody else needn't say he hasn't: none of it carries over from one to another)
const BASE = { leg: 'Regular', chest: 'None', chestLogo: '', chestInk: '', gloveCut: 'Plain', glove2: 'Black', gloveMark: 'None', gloveLogo: '', gloveInk: '', shoeMark: '', shoeLogo: '', shoeInk: '', sock: '', eyes: 'Slate' };
try {
  const saved = JSON.parse(localStorage.getItem(OUTFIT_KEY) || '{}');
  for (const p of OUTFIT) if (p.choices ? p.choices.includes(saved[p.id]) : Object.hasOwn(p.colors, saved[p.id])) WEARING[p.id] = saved[p.id];
} catch {
  /* nothing saved, or storage blocked: the usual outfit */
}
export const outfit = () => ({ ...WEARING });
const FACE = () => `${WEARING.face}·${WEARING.nose}`;
const colorOf = (p) => p.colors[WEARING[p.id]] || (WEARING[p.id]?.[0] === '#' ? WEARING[p.id] : Object.values(p.colors)[0]);
// how he's built (see physique.js)
const BUILD_KEY = 'pureSwing.build';
let BUILD = USUAL;
try {
  const saved = localStorage.getItem(BUILD_KEY);
  if (Object.hasOwn(BUILDS, saved)) BUILD = saved;
} catch {
  /* storage blocked: the usual build */
}
export const build = () => BUILD;
/** The builds this golfer can have (none for the robot). */
export const builds = () => BODIES[KIND]?.builds || {};
// small parts whose shadows would never be seen on their own
const GLAD = new Set(['pump', 'fist', 'big', 'fetch', 'wave', 'tee', 'tee2']);
const MATT = new Set(['shirt', 'slacks', 'hair', 'hairbase', 'haircap', 'cap', 'lids']);
const FIDDLY = new Set(['glove', 'cap', 'bits', 'shoes']);
const _mid = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const NO_SHADOW = new Set(['eyes', 'laces', 'buckle', 'trim', 'belt', 'hair', 'hairbase', 'haircap', 'lids']);
// the little untextured pieces: drawn together as one mesh, each keeping its own colour (see gather)
const SMALL = ['belt', 'buckle', 'trim', 'laces', 'soles'];

const CLIPS = {
  // ext: how straight the lead arm is (1 = locked) at address, the top and impact.
  // deep: how far the arms and club are swung back behind him at the top (radians; the capture is upright).
  // The capture's lead arm is bent all the way through; 'fold' is when it's let go, to fold up into the finish as captured.
  drive: { addr: 0, top: 26 / 30, fin: 54 / 30, relax: 1.25, stand: 1, ext: [0.975, 0.94, 0.99], hit: 1.2, fold: 1.3, deep: 0.26 },
  putt: { addr: 9 / 30, top: 24 / 30, fin: 51 / 30, relax: 99, stand: 0.6, ext: [0.95, 0.95, 0.95], hit: 1.1, fold: 99, deep: 0 },
};
// Posture: the capture is quite hunched over the ball, so the spine is eased back towards upright
// (radians, about each bone's side-to-side axis) and the neck tips forward again to keep his eyes on the ball.
// It fades out after impact (from clip time 'relax'), so the finish stays as captured.
const POSTURE = [['Spine', 0.11], ['Spine1', 0.1], ['Spine2', 0.08], ['Neck', -0.12], ['Head', -0.1]];
const POSTURE_SIGN = -1;
// Version 4 takes the capture differently: upright at the waist and curled over at the shoulders. So he's bent further from the
// hips and held straighter above (radians, back towards upright, as POSTURE), as a golfer stands to it.
const STRAIGHT = { brian: { drive: { Spine: -0.1, Spine1: 0.08, Spine2: 0.1, Neck: -0.05 }, putt: { Spine: -0.15, Spine1: 0.17, Spine2: 0.18, Neck: -0.12 } } };
// the practice swing's moments (s): standing up and stepping back, settling in; then (once he's swung) lowering the
// club, stepping back in, settling over the ball
const PRACTICE = { rise: [0, 0.4], out: [0.08, 1.0], set: [0.92, 1.4], down: [4.2, 5.4], up: [4.5, 5.3], back: [5.3, 6.25], in: [6.15, 6.75], end: 6.9 };
// small steps, each [foot (0 lead, 1 trail), when it starts and ends, where it's from and to] as parts of the way
const STEPS = [[1, 0, 0.38, 0, 0.55], [0, 0.3, 0.72, 0, 1], [1, 0.64, 1, 0.55, 1]];
const STEPS_IN = [[0, 0, 0.38, 1, 0.45], [1, 0.3, 0.72, 1, 0], [0, 0.64, 1, 0.45, 0]];
const TALL = 0.36; // how far he straightens up to walk (radians), half at the hips and half up his back
const RAD = Math.PI / 180;
const LID = 0xb5866c; // his eyelids
const FIST = [82, 98, 62]; // how far each joint of a finger closes (degrees)
const DRACO = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/';
const url = (f) => new URL(f + (VER ? `?v=${VER}` : ''), MODEL_DIR).href;
/** Time at fraction f (0–1) of the way along a sampled path (by distance the hands travel). */
const atFrac = (tab, f) => {
  const { ts, ls } = tab;
  let i = 1;
  while (i < ls.length - 1 && ls[i] < f) i++;
  const k = clamp01((f - ls[i - 1]) / (ls[i] - ls[i - 1] || 1));
  return ts[i - 1] + (ts[i] - ts[i - 1]) * k;
};

/** Done as somebody else ({ wear, build, face }), and everything put back: for a second person on the course (see caddie.js). */
export function asOther(look, go) {
  const was = [KIND, BUILD, { ...WEARING }];
  KIND = 'brian';
  BUILD = BUILDS[look.build] ? look.build : USUAL;
  Object.assign(WEARING, BASE, { face: 'His Own', nose: 'His Own', gloveCut: 'Plain' }, look.wear);
  try {
    return go();
  } finally {
    for (const k of Object.keys(WEARING)) delete WEARING[k];
    [KIND, BUILD] = was;
    Object.assign(WEARING, was[2]);
  }
}

export class Golfer {
  /** apart: somebody else altogether, got ready by whoever wants him (see caddie.js). */
  constructor({ apart = false } = {}) {
    this.root = new THREE.Group();
    this.turned = this.stance = 0; // (how his feet are set: see setStance)
    this.ballUp = 0; // how far the ball sits above (or below) the feet on a sloping lie (m)
    this.clock = 0;
    this.wind = new THREE.Vector3(); // world space, m/s: stirs his clothes
    this.life = { on: 0, breath: 0, sway: 0, look: 0, waggle: 0, nod: 0, lean: 0, lift: 0, tall: 0, away: 0, feet: [{ z: 0, up: 0 }, { z: 0, up: 0 }], act: null, swing: null, tried: false };
    this.envLevel = 0.6; // how bright the reflections of the place are on him
    this.isModel = false;
    this.club = null;
    this.buildStandIn();
    this.body.visible = false;
    if (apart) return;
    // (on a slow line the course doesn't wait for him for ever: he comes when he comes, never as someone else)
    setTimeout(() => this.isIn(), 40000);
    this.shown = false; // is he there to be seen yet?
    this.whenIn = new Promise((ok) => (this.isIn = ok));
    this.loadModel();
  }

  showStandIn() {
    if (this.isModel || !this.body) return;
    this.body.visible = true;
    this.shown = true;
    this.isIn();
  }

  /** Distance (yards) from the golfer's origin to the ball, along the facing direction. */
  get standOff() {
    return this.ballZ * YD;
  }

  /** Work out where the hands and ball sit at address for this club (body space, metres). */
  fit(club) {
    const spec = CLUB_SPECS[club?.id] || CLUB_SPECS['7I'];
    const shaft = spec.len * 0.0254 - GRIP;
    const lie = (spec.lie * Math.PI) / 180;
    const ballY = 0.02;
    this.handsPos = new THREE.Vector3(0, ballY + shaft * Math.sin(lie), this.putter ? HANDS_Z_PUTT : HANDS_Z);
    this.ballZ = this.handsPos.z + shaft * Math.cos(lie);
    this.ballPos = new THREE.Vector3(0, ballY, this.ballZ);
  }

  /** Stance in degrees: + closed (lead foot nearer the line), − open (lead foot pulled back). */
  setStance(deg) {
    if (this.legs) this.legs.rotation.y = (-deg * Math.PI) / 180;
    this.stance = deg;
  }
  /** …his feet go round about the middle of them (shown half as much again, so it can be seen), and his hips and shoulders follow some of the way. */
  turnFeet() {
    const [a, b] = this.m.legs;
    const now = performance.now();
    const dt = Math.min(0.1, (now - (this.stanceT || now)) / 1000);
    this.stanceT = now;
    const to = (-1.6 * (this.stance || 0) * Math.PI) / 180;
    this.dug = (this.dug || 0) + ((this.splash ? 1 : 0) - (this.dug || 0)) * (1 - Math.exp(-dt * 7)); // (into the sand for a splash shot: see below)
    if (!this.splash && this.dug < 0.004) this.dug = 0;
    this.turned += (to - this.turned) * (1 - Math.exp(-dt * 9));
    if (Math.abs(to - this.turned) < 0.0005) this.turned = to;
    const [c, s] = [Math.cos(this.turned), Math.sin(this.turned)];
    const [x, z] = [(a.toe0.x + b.toe0.x) / 2, (a.toe0.z + b.toe0.z) / 2];
    for (const l of [a, b]) {
      // (out of the sand: his feet wider, and both back from the ball, so it's up by his front foot and his weight's on it)
      const [u, v] = [(l.toe0.x - x) * (1 + 0.17 * this.dug), l.toe0.z - z];
      l.spot.set(x + u * c + v * s - 0.055 * this.dug * Math.sign(a.toe0.x - b.toe0.x), l.toe0.y, z - u * s + v * c);
    }
    return this.turned;
  }

  setClub(club) {
    this.clubDef = club;
    this.putter = !!club.putter;
    this.wood = !!club.wood;
    this.fit(club);
    if (this.m) this.calibrateModel();
    else this.buildArms();
  }

  buildStandIn() {
    const skin = new THREE.MeshStandardMaterial({ color: 0xc9946c, roughness: 0.7 });
    const shirt = new THREE.MeshStandardMaterial({ color: 0x2c4570, roughness: 0.85 });
    const pants = new THREE.MeshStandardMaterial({ color: 0xb3a688, roughness: 0.9 });
    const shoe = new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.6 });
    this.mats = { skin, shirt, pants, shoe };
    const cap = (r, len, mat) => {
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 12), mat);
      m.castShadow = true;
      return m;
    };
    const between = (mesh, a, b) => {
      mesh.position.copy(a).add(b).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      return mesh;
    };
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const s = YD; // build in metres, scale to yards

    const body = new THREE.Group();
    body.scale.setScalar(s);
    this.root.add(body);
    // legs (turned as a unit for an open or closed stance)
    const legs = new THREE.Group();
    this.legs = legs;
    body.add(legs);
    for (const side of [1, -1]) {
      const hip = V(0.11 * side, 0.9, -0.08);
      const knee = V(0.15 * side, 0.48, 0.02);
      const ankle = V(0.19 * side, 0.08, -0.02);
      legs.add(between(cap(0.075, 0.3, pants), hip, knee));
      legs.add(between(cap(0.06, 0.3, pants), knee, ankle));
      legs.add(between(cap(0.045, 0.16, shoe), V(0.19 * side, 0.045, -0.08), V(0.22 * side, 0.045, 0.14)));
    }
    legs.add(between(cap(0.11, 0.18, pants), V(-0.1, 0.92, -0.08), V(0.1, 0.92, -0.08)));
    // belt
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.162, 0.04, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0x1d1a17, roughness: 0.5, side: THREE.DoubleSide }));
    belt.scale.set(1.05, 1, 0.82);
    belt.position.set(0, 0.97, -0.06);
    body.add(belt);

    // upper body turns around the spine
    this.upper = new THREE.Group();
    this.upper.position.set(0, 0.92, -0.08);
    body.add(this.upper);
    const neck = V(0, 0.48, 0.3);
    this.upper.add(between(cap(0.15, 0.32, shirt), V(0, 0.05, 0), neck));
    this.upper.add(between(cap(0.085, 0.3, shirt), V(-0.2, 0.44, 0.27), V(0.2, 0.44, 0.27)));
    // the head sits on a neck pivot, so it can stay quiet over the ball while the shoulders turn
    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, 0.5, 0.32);
    this.upper.add(neckPivot);
    this.neck = neckPivot;
    const hv = (x, y, z) => V(x, y - 0.5, z - 0.32); // upper-body coordinates → neck-pivot space
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 16), skin);
    head.position.copy(hv(0, 0.62, 0.42));
    head.castShadow = true;
    neckPivot.add(head);
    const capMat = new THREE.MeshStandardMaterial({ color: 0xd9a443, roughness: 0.6 });
    const hat = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), capMat);
    hat.position.copy(hv(0, 0.645, 0.41));
    hat.rotation.x = 0.5;
    hat.castShadow = true;
    neckPivot.add(hat);
    // cap brim, sticking out over the eyes (follows the cap's tilt)
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.008, 20, 1, false, -Math.PI / 2, Math.PI), capMat);
    brim.scale.set(1, 1, 0.9);
    brim.position.copy(hv(0, 0.645, 0.41)).add(new THREE.Vector3(0, 0.0, 0.0));
    brim.rotation.x = 0.5;
    brim.translateZ(0.075);
    brim.translateY(0.004);
    brim.castShadow = true;
    neckPivot.add(brim);
    // ears and a nose, just enough to read which way he's looking
    for (const side of [1, -1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), skin);
      ear.scale.set(0.5, 1, 0.8);
      ear.position.copy(hv(0.108 * side, 0.61, 0.41));
      neckPivot.add(ear);
    }
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), skin);
    nose.position.copy(hv(0, 0.57, 0.52));
    neckPivot.add(nose);


    // arms + club swing around a pivot between the shoulders
    this.pivot = new THREE.Group();
    this.pivot.position.set(0, 0.42, 0.3);
    this.upper.add(this.pivot);
    this.body = body;
    this.buildArms();
  }

  buildArms() {
    if (!this.pivot) return;
    if (this.wrist) freeClub(this.wrist);
    this.pivot.clear();
    const { skin, shirt } = this.mats;
    if (!this.ballPos) this.fit(null);
    // Everything in the pivot's space (the pivot sits between the shoulders).
    const pivotWorld = new THREE.Vector3(0, 0.92 + 0.42, -0.08 + 0.3);
    const ball = this.ballPos.clone().sub(pivotWorld);
    const hands = this.handsPos.clone().sub(pivotWorld);
    const dir = ball.clone().normalize();
    this.armDir = dir;
    // swing-plane axis: perpendicular to the target line (+x) and the line from the shoulders to the ball
    this.axis = new THREE.Vector3(1, 0, 0).cross(dir).normalize();

    this.arms = new THREE.Group();
    this.pivot.add(this.arms);
    const mk = (r, a, b, mat) => {
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, a.distanceTo(b), 6, 10), mat);
      m.position.copy(a).add(b).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      m.castShadow = true;
      return m;
    };
    for (const side of [1, -1]) {
      const sh = new THREE.Vector3(0.19 * side, 0, 0);
      this.arms.add(mk(0.05, sh, sh.clone().lerp(hands, 0.45), shirt));
      this.arms.add(mk(0.042, sh.clone().lerp(hands, 0.45), hands, skin));
    }
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }));
    glove.position.copy(hands);
    this.arms.add(glove);
    // club: a real head (driver, wood, iron, wedge or putter) sitting square behind the ball,
    // the shaft from the hands down into its hosel. The club hangs from a wrist joint at the hands.
    this.wrist = new THREE.Group();
    this.wrist.position.copy(hands);
    this.arms.add(this.wrist);
    this.wrist.add(this.makeClub(ball.clone().sub(hands)));
  }

  /** The club as a group whose origin is the grip point, in body-space axes. toBall: grip point → ball (m). */
  makeClub(toBall) {
    const club = new THREE.Group();
    const art = clubHead3D(this.clubDef); // (the same head each time for a club: it's only placed anew)
    // head space (x toe, y up, z to target) → body space (z away from the golfer, y up, x to target)
    const M = new THREE.Matrix4().set(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1);
    const contact = toBall.clone().add(new THREE.Vector3(-0.023, 0, 0)); // the face just behind the ball
    const place = new THREE.Matrix4().makeTranslation(contact.x, contact.y, contact.z).multiply(M).multiply(new THREE.Matrix4().makeTranslation(-art.sweet.x, -art.sweet.y, -art.sweet.z));
    art.group.matrixAutoUpdate = false;
    art.group.matrix.copy(place);
    art.group.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      for (const m of [].concat(o.material)) {
        if (this.envMap) {
          m.envMap = this.envMap;
          m.envMapIntensity = 0.9;
        }
        m.needsUpdate = true;
      }
    });
    club.add(art.group);
    const hosel = art.hosel.clone().applyMatrix4(place); // wrist space
    const shaftDir = hosel.clone().normalize();
    const shaftLen = hosel.length();
    const gripEnd = shaftDir.clone().multiplyScalar(-GRIP);
    // shaft (graphite on the woods, stepped steel on the rest), grip with its end cap, and the ferrule
    // where the shaft goes into the head
    const look = shaftLook();
    const wood = !!this.clubDef?.wood;
    for (const m of Object.values(look)) {
      if (this.envMap && m.metalness > 0.1) {
        m.envMap = this.envMap;
        m.envMapIntensity = 0.9;
      }
    }
    const up = new THREE.Vector3(0, 1, 0);
    const toGrip = shaftDir.clone().negate();
    const along = (geo, mat, from, len) => {
      const mm = new THREE.Mesh(geo, mat);
      mm.position.copy(shaftDir).multiplyScalar(from - len / 2);
      mm.quaternion.setFromUnitVectors(up, toGrip);
      mm.castShadow = true;
      mm.userData.own = true;
      club.add(mm);
      return mm;
    };
    const tip = this.clubDef?.putter ? 0.0046 : 0.0047;
    // (positions along the shaft from the grip point: + towards the head)
    along(new THREE.CylinderGeometry(0.0074, tip, shaftLen + GRIP, 18, 12, true), wood ? look.graphite : look.steel, shaftLen, shaftLen + GRIP).name = 'shaft';
    along(new THREE.CylinderGeometry(0.0118, 0.0093, 0.26, 20, 1, true), look.grip, 0.26 - GRIP, 0.26); // (from the butt, GRIP above the grip point, 26 cm down)
    const cap = along(new THREE.SphereGeometry(0.0121, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), look.cap, -GRIP, 0);
    cap.scale.set(1, 0.35, 1);
    const fl = 0.02;
    along(new THREE.CylinderGeometry(tip * 1.08, tip * 1.32, fl, 18), look.ferrule, shaftLen, fl);
    along(new THREE.CylinderGeometry(tip * 1.1, tip * 1.1, 0.0016, 18), look.ring, shaftLen - fl, 0.0016);
    // marks where the clubhead meets the ball, for finding impact in the motion capture
    const head = new THREE.Object3D();
    head.position.copy(toBall);
    club.add(head);
    club.userData.head = head;
    // (what's on the end of the shaft goes where its end goes)
    const end = new THREE.Group();
    end.add(...club.children.filter((o) => o !== head && (o === art.group || [look.ferrule, look.ring].includes(o.material))));
    club.add(end);
    end.matrixAutoUpdate = false;
    club.userData.end = { group: end, hosel, dir: shaftDir, long: shaftLen + GRIP, turn: new THREE.Quaternion().setFromUnitVectors(up, toGrip).invert() };
    // Only the shaft and the big pieces of the head have a shadow anyone could see; the tiny ones (the ring,
    // the alignment marks) aren't even drawn until the camera is close enough to show them (see detail).
    club.userData.tiny = [];
    club.userData.fine = [];
    club.traverse((o) => {
      if (!o.isMesh) return;
      // (heads are kept and shared between golfers: start from how it was made)
      o.visible = true;
      if (o.userData.near) o.geometry = o.userData.near;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const r = o.geometry.boundingSphere.radius;
      o.castShadow = r > 0.036 && o.material !== look.grip && !o.material.isMeshBasicMaterial;
      if (r < 0.013) club.userData.tiny.push({ o, r });
      const g = o.geometry.parameters;
      if (o.geometry.type === 'SphereGeometry' && g.widthSegments >= 100 && g.widthSegments % 2 === 0 && g.heightSegments % 2 === 0) {
        o.userData.near = o.geometry;
        o.userData.far ||= coarser(o.geometry);
        club.userData.fine.push(o);
      }
    });
    return club;
  }

  /** Every club made ready ahead of time, so changing club doesn't stop to build one. ready(things): builds what draws them. */
  async warmClubs(clubs, ready, rest) {
    const all = new THREE.Group();
    const geo = new THREE.PlaneGeometry(0.01, 0.01);
    for (const m of Object.values(shaftLook())) {
      if (this.envMap && m.metalness > 0.1) {
        m.envMap = this.envMap;
        m.envMapIntensity = 0.9;
      }
      all.add(new THREE.Mesh(geo, m));
    }
    for (const c of clubs) {
      const { group } = clubHead3D(c);
      await rest();
      if (group.parent) continue; // (in his hands already)
      group.traverse((o) => {
        for (const m of o.isMesh && this.envMap ? [].concat(o.material) : []) {
          m.envMap = this.envMap;
          m.envMapIntensity = 0.9;
        }
      });
      all.add(group);
    }
    const done = ready(all);
    all.clear(); // (they're handed to him as he picks each up)
    await done;
    geo.dispose();
  }

  // ── Motion-captured model ──

  /** What shiny things reflect: the sky and grass at this time of day (level: how bright, on him). */
  setEnv(tex, level) {
    const old = this.envMap;
    this.envMap = tex;
    this.envLevel = level;
    const put = (o) => {
      for (const m of o.isMesh ? [].concat(o.material) : []) {
        if (m.envMap !== old || !old) continue;
        m.envMap = tex;
        if (o.isSkinnedMesh) m.envMapIntensity = level;
      }
    };
    this.root.traverse(put);
    if (SHAFT_LOOK) for (const m of Object.values(SHAFT_LOOK)) if (m.envMap === old && old) m.envMap = tex;
  }

  /** Switch between the mannequin ('classic'), the realistic golfer ('real') and Brian ('brian'). */
  setKind(kind) {
    if (kind === KIND) return;
    KIND = kind;
    try {
      localStorage.setItem(KIND_KEY, kind);
    } catch {
      /* not saved; still switches for now */
    }
    return this.loadModel();
  }

  /** Put on a colour: piece 'shirt', colour 'Navy' (see OUTFIT). Remembered for next time. */
  wear(piece, color) {
    const p = OUTFIT.find((q) => q.id === piece);
    if (!p || !(p.choices ? p.choices.includes(color) : p.colors[color])) return;
    WEARING[piece] = color;
    try {
      localStorage.setItem(OUTFIT_KEY, JSON.stringify(WEARING));
    } catch {
      /* not saved; still worn for now */
    }
    this.dress();
    if (piece === 'face' || piece === 'nose') this.refit();
  }

  /** Something else on for now (none of it remembered), or null for his own things again. */
  lend(wear, body = null) {
    this.own ||= wear ? { wear: { ...WEARING }, build: BUILD } : null;
    if (!this.own) return;
    const to = wear ? { ...this.own.wear, ...BASE, eyes: this.own.wear.eyes, ...wear } : this.own.wear;
    const b = (wear && body) || this.own.build;
    if (!wear) this.own = null;
    if (this.me) return void Object.assign(this.me, { wear: to, build: b }); // (somebody else is stood there just now)
    Object.assign(WEARING, to);
    if (!this.m) return void (BUILD = b);
    this.dress();
    const looks = FACE();
    if ((b !== BUILD && BUILDS[b]) || looks !== this.looks) {
      if (BUILDS[b]) BUILD = b;
      this.shapeUp();
      this.m.cache = {};
      if (this.clubDef) this.calibrateModel();
    }
  }

  /** Change how he's built: a name in BUILDS. Remembered for next time. */
  setBuild(name) {
    if (!BUILDS[name] || name === BUILD) return;
    BUILD = name;
    try {
      localStorage.setItem(BUILD_KEY, name);
    } catch {
      /* not saved; still built so for now */
    }
    this.refit();
  }
  /** His shape's changed: everything about the swing is fitted afresh. */
  refit() {
    if (!this.m?.physique) return;
    this.shapeUp();
    const m = this.m;
    m.cache = {};
    if (this.clubDef) this.calibrateModel();
  }

  shapeUp() {
    const { physique, blocks, fabric } = this.m;
    if (physique) {
      const B = physique.body.builds[BUILD];
      this.looks = FACE();
      physique.apply(B, this.me ? this.face || null : faceFrom(WEARING.face, WEARING.nose));
      blocks.size((B.wide[4] + B.deep[4]) / 2, B.wide[0], B.arm[0], B.leg[0]);
    }
    fabric?.fitted();
    this.m.mimic?.fit();
    this.m.girth = null;
  }

  /**
   * Another player's model, got ready beside his own (it's Version 4's body), so the two can change over in an instant when
   * they take it in turns. Resolves to whether he's there.
   */
  invite() {
    return (this.coming ||= (async () => {
      const [got] = await Promise.all([this.fetchModel('brian'), this.loadMoves()]);
      if (this.me) return true;
      // (the same body as his own: one lot of pictures does for both)
      if (KIND === 'brian' && this.m) {
        const own = {};
        this.m.scene.traverse((o) => o.isMesh && (own[o.material.name] ||= o.material));
        got[0].traverse((o) => {
          const from = o.isMesh && own[o.material.name];
          for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'])
            if (from && o.material[k]?.image && from[k]?.image?.width === o.material[k].image.width) o.material[k] = from[k];
        });
      }
      const mine = { m: this.m, isModel: this.isModel, kind: KIND };
      const shown = this.m ? this.m.body.visible : this.body.visible;
      KIND = 'brian';
      this.m = null;
      this.useModel(...got);
      const { m } = this;
      m.body.visible = false;
      this.kept = { m };
      KIND = mine.kind;
      this.m = mine.m;
      this.isModel = mine.isModel;
      if (this.m) this.m.body.visible = shown;
      else this.body.visible = shown;
      this.modelNo++;
      if (this.clubDef) this.setClub(this.clubDef); // (his club back: the heads are shared)
      await this.warm?.(m.body);
      return true;
    })().catch((e) => {
      console.warn('The other player could not be loaded.', e);
      this.coming = null;
      return false;
    }));
  }

  /** Somebody else takes his place ({ wear, build }), or (null) he's himself again. None of it is remembered. */
  be(look) {
    if (look ? !this.kept : !this.me) return false;
    if (look) {
      this.me ||= { m: this.m, isModel: this.isModel, kind: KIND, build: BUILD, wear: { ...WEARING } };
      if (this.me.m) this.me.m.body.visible = false;
      this.body.visible = false;
      this.m = this.kept.m;
      this.isModel = true;
      KIND = 'brian';
      this.face = look.face;
      Object.assign(WEARING, BASE, look.wear);
      BUILD = look.build;
    } else {
      const { me } = this;
      this.me = this.face = null;
      this.kept.m.body.visible = false;
      this.m = me.m;
      this.isModel = me.isModel;
      KIND = me.kind;
      BUILD = me.build;
      Object.assign(WEARING, me.wear);
    }
    this.mood = this.cheer = null;
    this.prac = null;
    if (this.m) {
      this.m.body.visible = true;
      if (look && this.kept.look !== look) {
        this.kept.look = look;
        this.dress();
        this.shapeUp();
        this.m.cache = {};
      }
    } else this.body.visible = true;
    this.modelNo++;
    if (this.clubDef) this.setClub(this.clubDef);
    return true;
  }

  /** The middle of him as he stands, walks or bends now, seen from above (yards, in the world): head, hands, hips and feet. */
  middle(out) {
    const { m } = this;
    if (!m?.neck?.[1]) return out.copy(this.root.position);
    const lo = _mid[0].setScalar(1e9);
    const hi = _mid[1].setScalar(-1e9);
    for (const b of [m.neck[1], m.hips, m.lh, m.rh, m.legs[0].foot, m.legs[1].foot]) {
      const p = _mid[2].setFromMatrixPosition(b.matrixWorld);
      lo.min(p);
      hi.max(p);
    }
    return out.copy(lo).add(hi).multiplyScalar(0.5);
  }

  /** The Phone setting: his small pieces cast no shadows of their own (they'd be lost in the rest of it). */
  /** How real he is, 0 to 1 (0.6 as he comes): strands of hair, how the club and his body give, and his clothes. */
  real(k) {
    this.fine = k;
    this.supple = k < 0.2 ? 0 : 0.55 + 0.75 * k;
  }
  simple(on) {
    this.plain = on;
    for (const m of [this.m, this.kept?.m, this.me?.m]) {
      m?.scene?.traverse((o) => {
        if (o.isMesh && FIDDLY.has([].concat(o.material)[0].name)) o.castShadow = !on;
      });
    }
  }

  /** Colour each piece of the model's clothes. The badge on the hat stays readable on light and dark. */
  dress() {
    const mats = this.m?.mats;
    if (!mats) return;
    for (const p of OUTFIT) for (const n of p.mats) mats[n]?.color.set(colorOf(p));
    const piece = (id) => colorOf(OUTFIT.find((p) => p.id === id));
    const shoe = mats.shoes?.userData?.trim;
    if (shoe) {
      shoe.uCut.value = Math.max(0, CUTS.indexOf(WEARING.cut || ''));
      shoe.uShoe.value.set(piece('shoe2'));
      const { min, max } = shoe.box;
      markIt(shoe, WEARING.shoeLogo, { Small: 0.03, Large: 0.052 }[WEARING.shoeMark], min.z + (max.z - min.z) * 0.4, min.y + 0.05, WEARING.shoeInk || inkOn(mats.shoes.color));
    }
    if (mats.eyes?.userData.iris) mats.eyes.userData.iris.uIris.value.set(piece('eyes')), (mats.eyes.userData.iris.uIrisOn.value = WEARING.eyes === 'Slate' ? 0 : 1);
    const glove = mats.glove?.userData?.trim;
    if (glove) {
      glove.uCut.value = Math.max(0, GLOVES.indexOf(WEARING.gloveCut || ''));
      glove.uShoe.value.set(piece('glove2'));
      const { min, max } = glove.box;
      const big = WEARING.gloveMark === 'Large';
      markIt(glove, WEARING.gloveLogo || WEARING.logo, { Small: 0.02, Large: 0.046 }[WEARING.gloveMark], (min.z + max.z) / 2, min.x + (max.x - min.x) * (big ? 0.37 : 0.21), WEARING.gloveInk || inkOn(mats.glove.color));
    }
    if (mats.soles) mats.soles.color.set((this.m.soleWas ||= '#' + mats.soles.color.getHexString()) && (WEARING.sole && KIND === 'brian' ? colorOf(OUTFIT.find((p) => p.id === 'sole')) : this.m.soleWas));
    const { head } = this.m;
    // his skin: the photographed one, turned to the colour picked
    if (head) {
      const c = new THREE.Color(1, 1, 1);
      if (WEARING.skin !== 'Natural') {
        const own = new THREE.Color(MODELS[KIND].tone);
        c.set(OUTFIT.find((p) => p.id === 'skin').colors[WEARING.skin]);
        const lum = (q) => 0.21 * q.r + 0.72 * q.g + 0.07 * q.b;
        const k = lum(c) / lum(own);
        // (half way to the plain lighter or darker of him, or his lips and cheeks lose their own colour; and the
        // light he's in brightens him by about as much as the last figure takes off)
        c.setRGB(c.r / own.r, c.g / own.g, c.b / own.b).lerp(new THREE.Color(k, k, k), 0.5).multiplyScalar(0.52);
      }
      for (const n of ['face', 'skin']) mats[n]?.color.copy(c);
      mats.lids?.color.set(LID).multiply(c);
    }
    if (this.m.fabric) {
      const { fabric } = this.m;
      const bare = new THREE.Color(MODELS[KIND].tone || '#c79c7c');
      if (mats.skin) bare.multiply(mats.skin.color);
      bare.lerp(new THREE.Color().setScalar((bare.r + bare.g + bare.b) / 3), 0.12).multiplyScalar(1.45); // (no picture of his skin there, and it's all in the plain)
      fabric.cut(KIND === 'brian' ? WEARING.leg : 'Regular', bare, WEARING.sock || '#e9e9e7');
      const ink = new THREE.Color(piece('shirt'));
      const big = WEARING.chest === 'Large';
      markIt(fabric.badge, WEARING.chestLogo || WEARING.logo, { Small: 0.032, Large: 0.07 }[WEARING.chest], 0.078, big ? 1.325 : 1.34, WEARING.chestInk || inkOn(ink));
    }
    head?.logo(WEARING.hat, WEARING.logo, colorOf(OUTFIT.find((p) => p.id === 'cap')));
    head?.style(WEARING, new THREE.Color(OUTFIT.find((p) => p.id === 'hairColor').colors[WEARING.hairColor]));
    this.m.fabric?.top(WEARING.top, colorOf(OUTFIT.find((p) => p.id === 'shirt')), colorOf(OUTFIT.find((p) => p.id === 'sleeve')));
    this.m.fabric?.stripe(WEARING.top === 'Polo' || !WEARING.top || KIND !== 'brian' || (WEARING.top === 'Vest' && WEARING.stripes === 'Argyle') ? WEARING.stripes : 'Plain', piece('stripe'));
    if (mats.trim && mats.cap) {
      const { r, g, b } = mats.cap.color;
      mats.trim.color.set(0.21 * r + 0.72 * g + 0.07 * b > 0.25 ? '#1f2a44' : '#eeeeee');
    }
    const bits = this.m.bits;
    if (!bits) return;
    const at = bits.geometry.attributes.color;
    for (const { name, from, to } of bits.userData.parts) {
      const { r, g, b } = mats[name].color;
      for (let i = from; i < to; i++) at.setXYZ(i, r, g, b);
    }
    at.needsUpdate = true;
    // (a polo's buttons are gone under a zip)
    const P = bits.geometry.attributes.position;
    const B = (bits.userData.buttons ||= Array.from({ length: P.count }, (_, i) => i).filter((i) => P.getY(i) > 1.25 && P.getY(i) < 1.52 && P.getZ(i) > 0).map((i) => [i, P.getZ(i)]));
    const zip = /Zip/.test(WEARING.top || '') && KIND === 'brian';
    for (const [i, z] of B) P.setZ(i, zip ? z - 0.05 : z);
    if (B.length) P.needsUpdate = true;
  }

  /** Join the small untextured pieces into one mesh, so they're one thing to draw instead of five. */
  gather(scene, mats, merge) {
    const from = [];
    scene.traverse((o) => o.isSkinnedMesh && SMALL.includes(o.material.name) && from.push(o));
    if (from.length < 2 || from.some((o) => o.skeleton !== from[0].skeleton || !o.geometry.index)) return null;
    let n = 0;
    const parts = from.map((o) => {
      const count = o.geometry.attributes.position.count;
      o.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
      n += count;
      return { name: o.material.name, from: n - count, to: n };
    });
    const geo = merge(from.map((o) => o.geometry));
    if (!geo) return null;
    const mat = new THREE.MeshStandardMaterial({ name: 'bits', vertexColors: true, roughness: 0.6 });
    const bits = new THREE.SkinnedMesh(geo, mat);
    bits.name = 'Bits';
    bits.userData.parts = parts;
    from[0].parent.add(bits);
    bits.position.copy(from[0].position);
    bits.quaternion.copy(from[0].quaternion);
    bits.scale.copy(from[0].scale);
    bits.bind(from[0].skeleton, from[0].bindMatrix);
    for (const o of from) {
      mats[o.material.name] = { color: o.material.color.clone() }; // still there to be recoloured (see dress)
      o.removeFromParent();
      o.geometry.dispose();
      o.material.dispose();
    }
    mats.bits = mat;
    return bits;
  }

  meshOf(scene, name) {
    let it = null;
    scene.traverse((o) => o.isSkinnedMesh && o.material.name === name && (it = o));
    return it;
  }

  /** Eyelids: a skin-coloured shell over each eye, there only for the instant of a blink. */
  addLids(scene, mats) {
    let eyes = null;
    scene.traverse((o) => o.isSkinnedMesh && o.material.name === 'eyes' && (eyes = o));
    const head = scene.getObjectByName('mixamorigHead');
    const i = eyes?.skeleton.bones.indexOf(head) ?? -1;
    if (i < 0) return null;
    const p = eyes.geometry.attributes.position;
    const box = [new THREE.Box3(), new THREE.Box3()];
    for (let k = 0; k < p.count; k++) box[p.getX(k) > 0 ? 0 : 1].expandByPoint(_v[0].fromBufferAttribute(p, k));
    const mat = new THREE.MeshStandardMaterial({ name: 'lids', color: LID, roughness: 0.6 });
    const lids = new THREE.Group();
    for (const b of box) {
      const r = (b.max.y - b.min.y) / 2;
      const lid = new THREE.Mesh(new THREE.SphereGeometry(r * 1.035, 14, 10), mat);
      b.getCenter(lid.position).applyMatrix4(eyes.skeleton.boneInverses[i]);
      lids.add(lid);
    }
    lids.visible = false;
    head.add(lids);
    mats.lids = mat;
    return lids;
  }

  /** Take the current model out (its club, mixer and GPU resources) before another goes in. */
  dropModel() {
    const m = this.m;
    if (!m) return;
    if (m.club) freeClub(m.club);
    m.mixer.stopAllAction();
    m.fabric?.dispose();
    this.root.remove(m.body);
    m.body.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      o.skeleton?.dispose(); // (the bones are handed to the graphics card as a texture)
      for (const mat of [].concat(o.material)) {
        for (const v of Object.values(mat)) if (v && v.isTexture) v.dispose();
        mat.dispose();
      }
    });
    this.m = null;
    this.isModel = false;
  }

  /** What he does besides swinging. (He can play without these: they're fetched once he's in.) */
  async loadMoves() {
    if (this.moves) return;
    const buf = await fetch(url('moves.bin')).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
    if (buf) this.moves = new Moves(buf);
  }

  /** A golfer's files, fetched and read: what useModel is given. */
  async fetchModel(kind) {
    const files = MODELS[kind];
    const [{ GLTFLoader }, { DRACOLoader }, { mergeGeometries }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/loaders/DRACOLoader.js'), import('three/addons/utils/BufferGeometryUtils.js')]);
    const draco = new DRACOLoader().setDecoderPath(DRACO);
    const loader = new GLTFLoader().setDRACOLoader(draco);
    // (the page asks for his files itself, first thing: see index.html)
    const get = async (f) => {
      const early = await window.__early?.[f]?.catch(() => null);
      return early ? loader.parseAsync(early.slice(0), MODEL_DIR.href ?? String(MODEL_DIR)) : loader.loadAsync(url(f));
    };
    const [main, putt, folds, head] = await Promise.all([get(files.drive), get(files.putt), files.folds ? loadFolds(url) : null, files.head ? get(files.head) : null]);
    draco.dispose();
    return [main.scene, { drive: main.animations[0], putt: putt.animations[0] }, mergeGeometries, folds, head?.scene];
  }

  async loadModel() {
    const seq = (this.loadSeq = (this.loadSeq || 0) + 1);
    const files = MODELS[KIND];
    if (!files) {
      this.dropModel();
      if (this.clubDef) this.setClub(this.clubDef);
      return this.showStandIn();
    }
    try {
      let got = null;
      for (let tries = 0; !got; tries++) {
        try {
          got = await this.fetchModel(KIND);
        } catch (e) {
          if (tries > 3 || seq !== this.loadSeq) throw e;
          // (a dropped line, most likely: ask again in a moment)
          window.__early = {};
          await new Promise((ok) => setTimeout(ok, 1000 * 2 ** tries));
        }
        if (seq !== this.loadSeq) return; // a newer switch is already loading
      }
      this.dropModel();
      this.useModel(...got);
      const m = this.m;
      m.body.visible = false;
      await this.warm?.(m.body);
      m.body.visible = true;
      if (this.m !== m) return;
      this.shown = true;
      this.isIn();
      await this.loadMoves();
    } catch (e) {
      if (seq !== this.loadSeq) return;
      console.warn('Golfer model not loaded; using the stand-in.', e);
      this.showStandIn();
    }
  }

  useModel(scene, clips, merge, folds, headwear) {
    const body = new THREE.Group(); // body space in metres, like the stand-in's
    body.scale.setScalar(YD);
    const holder = new THREE.Group();
    holder.rotation.y = Math.PI / 2; // the capture faces -x with the target at +z; turn it to face +z, target +x
    holder.add(scene);
    body.add(holder);
    const mats = {};
    let lift = 0;
    scene.traverse((o) => {
      if (!o.isMesh || o.material.name !== 'soles') return;
      // he stands on his shoes, not on his bare feet inside them
      o.geometry.computeBoundingBox();
      lift = -o.geometry.boundingBox.min.y;
    });
    const bits = this.gather(scene, mats, merge);
    let head = null; // his hat, hair and beard (the robot has his own)
    if (headwear) scene.traverse((o) => o.isSkinnedMesh && o.material.name === 'face' && (head = o));
    if (head) head = new Head(headwear, head, scene.getObjectByName('mixamorigHead'));
    const lids = headwear ? null : this.addLids(scene, mats); // (Version 4 has real ones: see mimic.js)
    const lit = new Set(); // (several meshes share a material: its shader is made once)
    scene.traverse((o) => {
      if (!o.isMesh) return;
      mats[o.material.name] = o.material;
      const once = !lit.has(o.material);
      lit.add(o.material);
      const own = o.material.name === 'shirt' || o.material.name === 'slacks'; // (cloth has a shader of its own: see fabric.js)
      if (o.material.name === 'face' || o.material.name === 'skin') {
        o.material.roughness = 0.52;
        const face = o.material.name === 'face';
        if (KIND === 'brian') skin(o.material, face ? 13 : 15, 0.3);
        else skin(o.material, face ? 12 : 37);
      }
      else if (!(own && o.material.normalMap) && !o.material.name.startsWith('hair') && once) light(o.material, { alone: !o.isSkinnedMesh, eyes: o.material.name === 'eyes' });
      if (o.material.name === 'cap' && once) head?.marked(o.material);
      if (o.material.name === 'eyes' && once && KIND === 'brian') iris(o.material, (o.material.userData.iris = { uIris: { value: new THREE.Color() }, uIrisOn: { value: 0 } }));
      if (['shoes', 'glove'].includes(o.material.name) && once) trimmed(o.material, o.material.name, (o.material.userData.trim = trimOf(o, o.material.name)));
      o.receiveShadow = true;
      if (o.material.name === 'skin') o.material.side = THREE.DoubleSide; // (a pinhole in the crook of his elbow)
      o.castShadow = !NO_SHADOW.has(o.material.name);
      o.frustumCulled = false; // the skinned mesh moves well outside its rest-pose bounds
      for (const m of [].concat(o.material)) {
        if (m.transparent && m.name !== 'hairbase') {
          // hair, eyebrows and lashes: cut out rather than blended, so they never sort wrongly
          m.transparent = false;
          m.alphaTest = 0.4;
          m.alphaToCoverage = true; // (with soft edges, not ragged ones)
          m.depthWrite = true;
          m.side = THREE.DoubleSide;
        }
        // (cloth and hair have no shine worth a reflection)
        if (this.envMap && !MATT.has(m.name)) {
          m.envMap = this.envMap;
          m.envMapIntensity = this.envLevel;
        }
      }
    });
    const bone = (n) => scene.getObjectByName('mixamorig' + n);
    const mixer = new THREE.AnimationMixer(scene);
    const acts = {};
    for (const [k, clip] of Object.entries(clips)) {
      // two players per clip, so two moments of the same motion can be blended
      acts[k] = [clip, clip.clone()].map((c) => {
        const a = mixer.clipAction(c);
        a.setLoop(THREE.LoopOnce, 1);
        a.clampWhenFinished = true;
        a.play();
        a.setEffectiveTimeScale(0);
        a.enabled = false;
        return a;
      });
    }
    this.m = {
      kind: KIND, body, holder, mixer, acts, mats, bits, lids, head, lift, k: 'drive', keys: {},
      lh: bone('LeftHand'), rh: bone('RightHand'), lg: bone('LeftHandMiddle1'), rg: bone('RightHandMiddle1'),
      post: POSTURE.map(([n, a]) => ({ n, bone: bone(n), a })).filter((b) => b.bone),
      qx: new THREE.Quaternion(),
      xAxis: new THREE.Vector3(1, 0, 0),
    };
    // arms and fingers for holding the club (see gripHands)
    const side = (S) => ({
      clav: bone(S + 'Shoulder') || null, up: bone(S + 'Arm'), fore: bone(S + 'ForeArm'), hand: bone(S + 'Hand'),
      fingers: ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].map((n) => [1, 2, 3, 4].map((i) => bone(S + 'Hand' + n + i))),
    });
    this.m.arms = { L: side('Left'), R: side('Right') };
    for (const [S, a] of [['Left', this.m.arms.L], ['Right', this.m.arms.R]]) {
      a.twist = bone(S + 'ForeArmTwist') || null; // only the realistic golfer has these
      a.handRest = a.hand.quaternion.clone();
      if (a.twist) a.twistRest = a.twist.quaternion.clone();
    }
    this.dress();
    this.m.touched = [];
    for (const a of Object.values(this.m.arms)) {
      a.len = a.fore.position.length() + a.hand.position.length(); // shoulder to wrist, in the bones' own units
      for (const b of [a.clav, a.up, a.fore, a.hand, ...a.fingers.flatMap((c) => c.slice(0, 3))]) if (b) this.m.touched.push({ bone: b, base: null });
    }
    // hips, spine and legs, for the tour-pro layer (see tour.js) and for standing on slopes
    this.m.hips = bone('Hips');
    this.m.spine = ['Spine', 'Spine1', 'Spine2'].map(bone);
    this.m.neck = ['Neck', 'Head'].map(bone);
    this.m.legs = ['Left', 'Right'].map((S) => ({ up: bone(S + 'UpLeg'), knee: bone(S + 'Leg'), foot: bone(S + 'Foot'), toe: bone(S + 'ToeBase'), at: new THREE.Vector3(), q: new THREE.Quaternion(), toe0: null, spot: new THREE.Vector3() }));
    this.m.turnC = {};
    for (const a of Object.values(this.m.arms)) a.fold = foldOf(a, this.m.legs, scene);
    for (const b of [this.m.hips, ...this.m.legs.flatMap((l) => [l.up, l.knee, l.foot, l.toe])]) this.m.touched.push({ bone: b, base: null });
    this.m.cache = {}; // per club: what doesn't change with the ground (see tourSwing)
    this.m.ground = null;
    this.m.addr = null; // the club at address, kept still while he breathes
    this.m.corr = { pelvis: 0, chest: 0, hip: 0, head: 0, out: 0 };
    const cloth = [];
    scene.traverse((o) => o.isSkinnedMesh && (o.material.name === 'shirt' || o.material.name === 'slacks') && o.material.normalMap && cloth.push(o));
    this.m.fabric = cloth.length ? new Fabric(folds, cloth, bone) : null;
    scene.traverse((o) => o.isSkinnedMesh && o.material.name === 'skin' && KIND === 'brian' && this.m.fabric?.sleeves(o, mats.face && this.meshOf(scene, 'face')));
    if (headwear && mats.face && mats.eyes) this.m.mimic = new Mimic(this.meshOf(scene, 'face'), this.meshOf(scene, 'eyes'), scene.getObjectByName('mixamorigHead'), [head.base, head.hair].filter(Boolean));
    this.dress();
    this.m.scene = scene;
    this.m.blocks = new Blocks(scene);
    this.m.physique = BODIES[KIND] ? new Physique(scene, Object.values(acts).flat().map((a) => a.getClip()), BODIES[KIND]) : null;
    this.shapeUp();
    this.m.fine = [];
    scene.traverse((o) => o.isSkinnedMesh && ['eyes', 'haircap'].includes(o.material.name) && this.m.fine.push({ o, eyes: o.material.name === 'eyes' }));
    this.m.trial = null;
    this.m.tuck = 0.2;
    this.m.bodyM3 = new THREE.Matrix3();
    this.m.arm = { dir: new THREE.Vector3(), quat: new THREE.Quaternion(), elbow: new THREE.Vector3() };
    this.m.grip = null;
    this.root.add(body);
    this.body.visible = false;
    this.isModel = true;
    if (this.plain) this.simple(true);
    this.modelNo = (this.modelNo || 0) + 1;
    this.firstFrame();
    if (this.clubDef) this.calibrateModel();
    else this.mPose('drive', 0);
  }

  /** How each of his bones lies in the first frame of the captured swing: what recorded moves are measured from. */
  firstFrame() {
    const m = this.m;
    const [a] = m.acts.drive;
    a.enabled = true;
    a.time = 0;
    a.setEffectiveWeight(1);
    m.mixer.update(0);
    this.root.updateMatrixWorld(true);
    const bone = (n) => m.scene.getObjectByName('mixamorig' + n);
    const q = {};
    for (const p of m.touched.concat(m.post)) q[p.bone.name.slice(9)] = this.bodyQuat(p.bone);
    const len = (x, y) => this.bodyPos(bone(x)).distanceTo(this.bodyPos(bone(y)));
    m.first = { q, hips: this.bodyPos(m.hips), feet: m.legs.map((l) => this.bodyPos(l.foot)), leg: len('LeftUpLeg', 'LeftLeg') + len('LeftLeg', 'LeftFoot') };
  }

  /** Pose the model at time t of clip k, optionally blended with time t2 of the same clip (weight w2). */
  mPose(k, t, t2 = 0, w2 = 0, fixW = 0) {
    const m = this.m;
    for (const [name, pair] of Object.entries(m.acts)) {
      pair[0].enabled = pair[1].enabled = name === k;
    }
    const [a, b] = m.acts[k];
    a.time = Math.max(0, Math.min(a.getClip().duration, t));
    a.setEffectiveWeight(1 - w2);
    b.time = Math.max(0, Math.min(b.getClip().duration, t2));
    b.setEffectiveWeight(w2);
    b.enabled = w2 > 0;
    // The mixer only writes a bone when its value changes, so put back the uncorrected pose first.
    for (const p of m.post) if (p.base) p.bone.quaternion.copy(p.base);
    for (const p of m.touched) if (p.base) p.bone.quaternion.copy(p.base);
    if (m.hips0) m.hips.position.copy(m.hips0);
    m.mixer.update(0);
    for (const p of m.touched) p.base = (p.base || new THREE.Quaternion()).copy(p.bone.quaternion);
    m.hips0 = (m.hips0 || new THREE.Vector3()).copy(m.hips.position);
    // stand him up a little (see POSTURE)
    const C = CLIPS[k];
    // he keeps his body angle down into the ball (standHit; the captured golfer rises 5-10 cm)
    const stay = (T) => (m.setup?.stand ?? 1) + ((m.standHit ?? 1) - (m.setup?.stand ?? 1)) * smooth(clamp01((T - C.top) / (C.hit - C.top)));
    const ease = (T) => smooth(clamp01((T - C.relax) / 0.35));
    const easy = ease(t) + (ease(t2) - ease(t)) * w2;
    const w = C.stand * (stay(t) + (stay(t2) - stay(t)) * w2) * (1 - easy);
    const straight = STRAIGHT[m.kind]?.[k];
    for (const p of m.post) {
      p.base = (p.base || new THREE.Quaternion()).copy(p.bone.quaternion);
      const a = p.a * w + (straight ? (straight[p.n] || 0) * (1 - 0.4 * easy) : 0);
      if (a !== 0) p.bone.quaternion.multiply(m.qx.setFromAxisAngle(m.xAxis, POSTURE_SIGN * a));
    }
    if (m.trial) Object.assign(m.corr, m.trial);
    else if (m.tour?.body) m.tour.corr(t, t2, w2, m.corr);
    else m.corr.pelvis = m.corr.chest = m.corr.hip = m.corr.head = m.corr.out = 0;
    const L = this.life;
    if (L.on > 0.002 && !m.trial && m.addr) {
      const free = this.wood ? 1.7 : 1.2; // (looser over a driver than an iron)
      m.corr.hip += (0.006 * L.sway - 0.008 * L.waggle) * free + 0.03 * L.lean;
      m.corr.pelvis += (0.012 * L.sway - 0.02 * L.waggle) * free;
      m.corr.chest += (0.006 * L.sway - 0.035 * L.waggle) * free + 0.09 * L.look;
      m.corr.head += 0.006 * L.nod * free;
      m.corr.look = L.look;
      m.corr.breath = L.breath;
      m.corr.tall = L.tall;
    } else m.corr.look = m.corr.breath = m.corr.tall = 0;
    if (this.mood) this.recordedBody();
    else {
      this.posing = t;
      this.steerBody(m.corr);
    }
    this.lastT = t;
    if (m.fabric) {
      if (this.mood?.w < 1) this.foldCloth(k, t, this.mood.from, 1 - this.mood.w);
      else this.foldCloth(k, t, t2, w2);
    }
    if (this.mood) {
      if (this.mood.w < 1) this.easeIn(this.mood.w);
      return this.recordedArms();
    }
    if (m.tour?.club && m.grip) {
      m.tour.sample(t, t2, w2, m.arm);
      this.holdClub(m.arm);
      return;
    }
    // how straight the lead arm is and how far out it hangs at this moment (see gripHands)
    const at = (T) => ({
      ext: T <= C.top ? C.ext[0] + (C.ext[1] - C.ext[0]) * smooth(clamp01((T - C.addr) / (C.top - C.addr))) : C.ext[1] + (C.ext[2] - C.ext[1]) * smooth(clamp01((T - C.top) / (C.hit - C.top))),
      hold: 1 - smooth(clamp01((T - C.fold) / 0.35)),
      deep: C.deep * (T <= C.top ? smooth(clamp01(((T - C.addr) / (C.top - C.addr) - 0.3) / 0.7)) : 1 - smooth(clamp01((T - C.top) / (C.hit - C.top) / 0.7))),
      out: T <= C.top ? m.outAddr || 0 : m.outHit || 0,
    });
    const p = at(t);
    if (w2 > 0) {
      const q = at(t2);
      for (const n of ['ext', 'hold', 'out', 'deep']) p[n] += (q[n] - p[n]) * w2;
    }
    p.fixW = fixW;
    m.now = p;
    this.gripHands();
  }

  /**
   * Turn and shift the captured body (radians, metres; body space), keeping both feet where they stand:
   * the pelvis turns about the vertical, the chest about the spine, the head stays facing where it did,
   * and the whole spine leans a touch to hold the head in place.
   */
  steerBody(c) {
    const m = this.m;
    const g = m.ground;
    const turned = m.legs[0].toe0 ? this.turnFeet() : 0;
    if (turned) {
      const k = m.legs[0].hold ?? 1;
      c = Object.assign(m.turnC, c, { pelvis: (c.pelvis || 0) + turned * 0.45 * k, chest: (c.chest || 0) + turned * 0.3 * k });
    }
    if (this.dug) c = Object.assign(m.turnC, c, { tall: (c.tall || 0) - 0.75 * this.dug }); // (and down into his knees)
    const moved = c.pelvis || c.chest || c.hip || c.head || c.out || c.look || c.breath || c.tall || g;
    if (!moved && !m.legs[0].toe0) return;
    m.hips.updateWorldMatrix(true, false);
    for (const l of m.legs) {
      l.up.updateMatrixWorld(true);
      l.foot.getWorldPosition(l.at);
      l.foot.getWorldQuaternion(l.q);
      lower(m.physique?.sides[m.legs.indexOf(l)], l.at, l.q);
      if (l.toe0) {
        // planted: the capture's feet creep about a little, so take that out (they may still lift and pivot)
        const toe = m.body.worldToLocal(l.toe.getWorldPosition(_v[0]));
        const toeY = toe.y;
        const off = _v[1].set(l.spot.x - toe.x, 0, l.spot.z - toe.z).multiplyScalar(l.hold ?? 1);
        if (turned) {
          // (round he goes on his heel: the foot points that much further open or closed)
          const k = turned * 0.7 * (l.hold ?? 1);
          l.q.premultiply(_q[0].setFromAxisAngle(_v[2].set(0, 1, 0).transformDirection(m.body.matrixWorld), k));
        }
        l.at.add(off.applyMatrix3(m.bodyM3.setFromMatrix4(m.body.matrixWorld)));
        const up = l === m.legs[1] && m.heelBig && !m.trial && !this.mood ? this.heelAt(this.posing) : 0;
        if (up) {
          // (about the ball of his foot, and only by what the capture hasn't done already)
          const ball = _v[0].set(l.spot.x, toeY, l.spot.z);
          const ank = m.body.worldToLocal(_v[1].copy(l.at)).sub(ball);
          const flat = Math.hypot(ank.x, ank.z) || 0.1;
          const d = up - (Math.atan2(ank.y, flat) - (l.rest ?? 0.6));
          const more = ((d + Math.sqrt(d * d + 0.02)) / 2) * Math.min(1, up / 0.2); // (easing out of one and into the other)
          if (more > 0.001) {
            const turn = _q[0].setFromAxisAngle(_v[2].set(-ank.x / flat, 0, -ank.z / flat).cross(Y_AXIS).negate(), more);
            l.at.copy(ank.applyQuaternion(turn).add(ball));
            m.body.localToWorld(l.at);
            const w = m.body.getWorldQuaternion(_q[1]);
            l.q.premultiply(_q[2].copy(w).invert()).premultiply(turn).premultiply(w);
          }
        }
      }
    }
    const step = m.still !== undefined && this.life.away; // stepping away from the ball, or back up to it
    if (g) {
      // his body leans, but his feet are where they'd be on the level, moved to the ground under each
      const rq = this.root.getWorldQuaternion(_q[2]);
      m.legs.forEach((l, i) => {
        // (tilted about the ball of the foot, set down at the height of the ground there)
        const foot = _v[0].copy(l.spot).setY(0);
        m.body.worldToLocal(l.at).sub(foot).applyQuaternion(g[i].q).add(foot);
        l.at.y += g[i].y;
        if (step) l.at.z += this.life.away; // (back from the ball with the rest of him)
        l.at.multiplyScalar(YD);
        l.q.premultiply(m.body.getWorldQuaternion(_q[0]).invert());
        l.q.premultiply(g[i].q).premultiply(rq);
        this.root.localToWorld(l.at);
      });
    }
    if (moved) {
      const P = m.hipsUp; // body axes → the hips' parent
      const up = _q[0].setFromAxisAngle(Y_AXIS, c.pelvis);
      m.hips.quaternion.premultiply(_q[1].copy(P).invert().multiply(up).multiply(P));
      m.hips.position.addScaledVector(m.hipsX, c.hip);
      if (c.tall) {
        // up out of his stance: hips up, forward and level, his back straighter
        const k = c.tall;
        const ahead = _v[3].copy(X_AXIS).applyAxisAngle(Y_AXIS, c.pelvis); // (which way he faces by now)
        const half = _q[0].setFromAxisAngle(ahead, -TALL * 0.5 * k);
        m.hips.quaternion.premultiply(_q[1].copy(P).invert().multiply(half).multiply(P));
        m.hips.position.addScaledVector(m.hipsY, 0.034 * Math.min(k, 1.3)).addScaledVector(m.hipsZ, 0.05 * k * ahead.x).addScaledVector(m.hipsX, -0.05 * k * ahead.z);
        const H = _q[1].copy(P).multiply(m.hips.quaternion);
        m.spine[0].quaternion.premultiply(_q[2].copy(H).invert().multiply(half).multiply(H));
      }
      const twist = c.chest - c.pelvis;
      if (c.head || c.out) {
        const H = _q[1].copy(P).multiply(m.hips.quaternion);
        const lean = _q[0].setFromAxisAngle(_v[0].set(c.out, 0, -c.head).normalize(), Math.hypot(c.head, c.out) / m.spineLen);
        m.spine[0].quaternion.premultiply(_q[2].copy(H).invert().multiply(lean).multiply(H));
      }
      for (const b of m.spine) b.quaternion.multiply(_q[0].setFromAxisAngle(Y_AXIS, twist / 3));
      for (const b of m.neck) b.quaternion.multiply(_q[0].setFromAxisAngle(Y_AXIS, -(twist + c.pelvis) / 2 + (c.look || 0) * 0.58));
      if (c.look) m.neck[1].quaternion.multiply(_q[0].setFromAxisAngle(m.xAxis, -0.28 * c.look)); // chin up a little
      if (c.breath) {
        m.spine[1].quaternion.multiply(_q[0].setFromAxisAngle(m.xAxis, -0.006 * c.breath));
        m.spine[2].quaternion.multiply(_q[0].setFromAxisAngle(m.xAxis, -0.005 * c.breath));
        m.neck[0].quaternion.multiply(_q[0].setFromAxisAngle(m.xAxis, 0.009 * c.breath));
      }
    }
    if (step) {
      // one foot, then the other; his body between them
      const L = this.life;
      m.legs.forEach((l, i) => {
        const dz = L.feet[i].z - L.away;
        l.at.add(_v[0].set(0, L.feet[i].up + (g ? g[i].out * L.feet[i].z : 0), dz).applyMatrix3(m.bodyM3.setFromMatrix4(m.body.matrixWorld)));
      });
    }
    m.hips.updateMatrixWorld(true);
    for (const l of m.legs) plant(l, l.at, l.q);
  }

  /** At address the club rests behind the ball while he breathes and shifts about; now and then it waggles. */
  steady(club) {
    const m = this.m;
    if (!m.still && !m.trial && this.life.swing && this.life.lift > 0) {
      // (lowering it after a practice swing, standing up as he does)
      const at = this.shoulders(_v[1]);
      const turn = _q[0].setFromAxisAngle(X_AXIS, -TALL * 0.55 * this.life.lift);
      club.position.sub(at).applyQuaternion(turn).add(at);
      club.quaternion.premultiply(turn);
    }
    if (!m.still || !m.addr || m.trial) return;
    club.position.copy(m.addr.pos);
    club.quaternion.copy(m.addr.quat);
    const w = this.life.waggle;
    const edge = this.life.edge * this.life.on;
    if (edge > 0.05) {
      const c = this.clock;
      const shiver = (a, b) => (Math.sin(c * a) + Math.sin(c * b + 1)) * 0.0016 * edge;
      club.quaternion.premultiply(_q[0].setFromEuler(_eu.set(shiver(41, 27), shiver(33, 52), shiver(47, 30))));
    }
    if (w > 0) {
      const n = _v[0].copy(this.ballPos).sub(m.addr.pos).cross(m.xAxis).normalize(); // square to the club's plane
      club.quaternion.premultiply(_q[0].setFromAxisAngle(n, -0.46 * w));
      club.position.x -= 0.05 * w;
      club.position.y += 0.022 * w;
    }
    const k = this.life.lift;
    if (k > 0) {
      // standing tall, he carries the club with him: it goes where his shoulders go, held a little lower
      const now = this.shoulders(_v[1]);
      const turn = _q[0].setFromAxisAngle(X_AXIS, -TALL * 0.55 * k);
      club.position.sub(m.addr.mid).applyQuaternion(turn).add(m.addr.mid).add(now.sub(m.addr.mid).multiplyScalar(Math.min(1, k * 6)));
      club.quaternion.premultiply(turn);
    }
  }

  /** Midway between his shoulders (body space). */
  shoulders(to) {
    const { L, R } = this.m.arms;
    return to.copy(this.bodyPos(L.up)).add(this.bodyPos(R.up)).multiplyScalar(0.5);
  }

  /** The full swing: put the lead arm and club where the tour layer says, and both hands on the grip. */
  holdClub(A) {
    const m = this.m;
    const { club, arms, grip: G } = m;
    m.body.updateMatrixWorld(true);
    const S = this.bodyPos(arms.L.up);
    const wrist = S.clone().addScaledVector(A.dir, A.ext * m.armLen);
    club.quaternion.copy(A.quat);
    if (A.free > 0) {
      // round into the finish the arms fold up as captured
      const cap = this.bodyPos(arms.L.hand);
      const d0 = wrist.sub(S);
      const d1 = cap.sub(S);
      const l0 = d0.length();
      const l1 = d1.length();
      const turn = _q[0].setFromUnitVectors(d0.divideScalar(l0), d1.divideScalar(l1));
      const part = _q[1].identity().slerp(turn, A.free);
      wrist.copy(d0.applyQuaternion(part)).multiplyScalar(l0 + (l1 - l0) * A.free).add(S);
      club.quaternion.slerp(this.bodyQuat(arms.L.hand).multiply(m.q0), A.free);
    }
    club.position.copy(wrist).sub(G.L.pos.clone().applyQuaternion(club.quaternion));
    if (m.slide.lengthSq() > 0) club.position.addScaledVector(m.slide, m.now?.fixW || 0);
    this.steady(club);
    club.updateMatrixWorld(true);
    if (!m.trial && !m.still && m.addr) {
      // the clubhead brushes the grass on its way past; it never goes under it
      const head = (club.userData.headAt ||= club.worldToLocal(club.userData.head.getWorldPosition(new THREE.Vector3())));
      const under = this.ballPos.y - 0.003 - _v[0].copy(head).applyQuaternion(club.quaternion).add(club.position).y;
      if (under > 0) {
        club.position.y += Math.min(under, 0.06);
        club.updateMatrixWorld(true);
      }
    }
    const cq = club.getWorldQuaternion(new THREE.Quaternion());
    // the trail elbow points down at the hip, tucked in front of his side, till the arms fold into the finish
    const pole = m.tour.elbow ? _p.copy(A.elbow) : this.elbowPole(_p);
    pole.applyMatrix3(m.bodyM3.setFromMatrix4(m.body.matrixWorld)).normalize();
    reach(arms.L, G.L.pos.clone().applyMatrix4(club.matrixWorld), cq.clone().multiply(G.L.quat));
    reach(arms.R, G.R.pos.clone().applyMatrix4(club.matrixWorld), cq.clone().multiply(G.R.quat), pole, A.free);
    for (const c of G.curl) c.bone.quaternion.copy(c.q);
  }

  /**
   * The whole head stays on top of the grass, as it really lies under it (a green's never quite level, and he may have walked
   * off somewhere): lifted straight up by as much as it's under. Gives how much (m).
   */
  clearTurf(club) {
    const m = this.m;
    if (!this.surface || m.trial || !m.addr) return 0;
    const ends = (club.userData.ends ||= headEnds(club));
    let under = 0;
    for (const p of ends) {
      const w = _e.copy(p).applyMatrix4(club.matrixWorld);
      under = Math.max(under, this.surface(w.x, w.z) + 0.0015 - w.y);
    }
    if (under <= 0) return 0;
    under = Math.min(under / YD, 0.12);
    club.position.addScaledVector(_e.set(0, 1, 0).applyQuaternion(_eq.copy(m.body.quaternion).invert()), under);
    club.updateMatrixWorld(true);
    return under;
  }

  /** Where the trail elbow would like to point as he is now (body space). */
  elbowPole(to) {
    const { spine, neck, arms, tuck } = this.m;
    to.copy(this.bodyPos(spine[0])).sub(this.bodyPos(neck[0])).normalize();
    const out = this.bodyPos(arms.R.up).sub(this.bodyPos(arms.L.up)).normalize();
    const fwd = to.clone().cross(out);
    return to.addScaledVector(out, 0.35).addScaledVector(fwd, tuck).normalize();
  }

  /** A bone's place or direction in the body's own space (metres; +x target, +z out to the ball). */
  bodyPos(b) {
    return this.m.body.worldToLocal(b.getWorldPosition(new THREE.Vector3()));
  }
  bodyQuat(b) {
    return this.m.body.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(b.getWorldQuaternion(new THREE.Quaternion()));
  }

  /**
   * Hold the club (after the capture has posed the body). The captured lead hand sets the club's angle
   * and which way the lead arm points; the arm is then straightened as a golfer's is, the club put in
   * that hand, and both arms bent to reach it with the fingers closed round the grip.
   */
  gripHands() {
    const m = this.m;
    const G = m.grip;
    if (!G || !m.club) return;
    const { club, now, arms } = m;
    this.root.updateMatrixWorld(true);
    const S = this.bodyPos(arms.L.up);
    const W = this.bodyPos(arms.L.hand);
    m.qCap = this.bodyQuat(arms.L.hand);
    const dir = W.clone().sub(S);
    const d = dir.length();
    dir.divideScalar(d);
    // the arms' hang only counts near the ball; by half way back the captured path takes over
    const near = m.wrist0 ? 1 - smooth(clamp01(W.distanceTo(m.wrist0) / 0.55)) : 1;
    dir.applyAxisAngle(m.xAxis, -now.out * near);
    const deep = new THREE.Quaternion().setFromAxisAngle(Z_AXIS, now.deep);
    dir.applyQuaternion(deep);
    const wrist = S.addScaledVector(dir, d + (now.ext * m.armLen - d) * now.hold);
    club.quaternion.copy(deep).multiply(m.qCap).multiply(m.qTmp.identity().slerp(m.fix, now.fixW)).multiply(m.q0);
    // the lead wrist only bends so far; past that the club stops short rather than the wrist folding
    const fd = G.fd.clone().applyQuaternion(club.quaternion);
    const over = fd.angleTo(dir) - HINGE_MAX;
    if (over > -0.2 && now.hold > 0) {
      const ease = over > 0.2 ? over : (over + 0.2) ** 2 / 0.8; // comes in gently
      club.quaternion.premultiply(_q[0].setFromAxisAngle(fd.clone().cross(dir).normalize(), ease * now.hold));
    }
    club.position.copy(wrist).sub(G.L.pos.clone().applyQuaternion(club.quaternion)).addScaledVector(m.slide, now.fixW);
    this.steady(club);
    club.updateMatrixWorld(true);
    if (this.putter) this.clearTurf(club);
    const cq = club.getWorldQuaternion(new THREE.Quaternion());
    for (const k of ['L', 'R']) reach(arms[k], G[k].pos.clone().applyMatrix4(club.matrixWorld), cq.clone().multiply(G[k].quat));
    for (const c of G.curl) c.bone.quaternion.copy(c.q); // the grip stays the same all through the swing
  }

  /**
   * At address: build a proper golf grip. The arms hang from the shoulders, the palms face each other
   * across the shaft (turned a touch to the "strong" side), the shaft runs diagonally across the fingers,
   * the fingers wrap it and the thumbs lie down it. Works out where the club goes as well, since that
   * depends on where the hands hang. Kept as each hand's place in the club's space and each finger's turn.
   */
  setupGrip(shaft, ballY) {
    const m = this.m;
    const K = CLIPS[m.k];
    const V = () => new THREE.Vector3();
    this.root.updateMatrixWorld(true);
    const bw = m.body.getWorldQuaternion(new THREE.Quaternion());
    const T = new THREE.Vector3(1, 0, 0);
    const S = this.bodyPos(m.arms.L.up);
    const dir = this.bodyPos(m.arms.L.hand).sub(S).normalize();
    m.qCap = this.bodyQuat(m.arms.L.hand);
    m.armLen = this.bodyPos(m.arms.L.up).distanceTo(this.bodyPos(m.arms.L.fore)) + this.bodyPos(m.arms.L.fore).distanceTo(this.bodyPos(m.arms.L.hand));
    m.outAddr = m.outHit = (m.setup.hang * Math.PI) / 180 - Math.atan2(dir.z, -dir.y);
    dir.applyAxisAngle(m.xAxis, -m.outAddr);
    const wrist = S.clone().addScaledVector(dir, K.ext[0] * m.armLen);
    // a hand's own axes: fingers (f), out of the palm (n), knuckle line index → little finger (a)
    const wp = (b) => this.bodyPos(b);
    const frame = (a, sg) => {
      const h = wp(a.hand);
      const fd = wp(a.fingers[2][0]).sub(h);
      const reachF = fd.length();
      fd.normalize();
      const across = wp(a.fingers[4][0]).sub(wp(a.fingers[1][0]));
      return { h, fd, n: across.clone().cross(fd).multiplyScalar(sg).normalize(), reach: reachF };
    };
    const basis = (fd, n) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fd, n, fd.clone().cross(n)));
    const o = wrist.clone().add(new THREE.Vector3(0, -0.07, 0.03));
    const u = V();
    const w = V();
    const G = { L: null, R: null, curl: [] };
    const place = (k, sg) => {
      const a = m.arms[k];
      const F = frame(a, sg);
      const P = GRIP_POSE[k];
      const n = T.clone().multiplyScalar(-sg * Math.cos(P.strong)).addScaledVector(w, sg * Math.sin(P.strong)).normalize();
      const fw = w.clone().addScaledVector(n, -w.dot(n)).normalize();
      // how diagonally the shaft lies across the fingers: enough that the wrist only bends down a little
      // from the forearm, within what still lets the fingers wrap it (a putter sits more in the palms)
      const r = F.h.clone().sub(wp(a.fore));
      const across = Math.max(0.42, Math.min(0.85, Math.atan2(r.dot(fw), r.dot(u)) + WRIST_DOWN));
      const fd = u.clone().multiplyScalar(Math.cos(across)).addScaledVector(fw, Math.sin(across)).normalize();
      const quat = basis(fd, n).multiply(basis(F.fd, F.n).invert()).multiply(this.bodyQuat(a.hand));
      const scale = F.reach / 0.095; // a bigger hand holds it a little further from its bones
      // the shaft passes just off the palm, near the base of the fingers
      const pos = u.clone().multiplyScalar(P.along).addScaledVector(n, -GRIP_R * scale).addScaledVector(fd, -F.reach * P.seat);
      return { pos, quat };
    };
    const put = (k) => reach(m.arms[k], m.body.localToWorld(G[k].pos.clone().add(o)), bw.clone().multiply(G[k].quat));
    // a few passes: where the hands go sets the club's angle, which sets how the hands sit on it
    for (let pass = 0; pass < 5; pass++) {
      const dy = Math.min(o.y - ballY, shaft * 0.98);
      u.set(0, -dy, Math.sqrt(shaft * shaft - dy * dy)).normalize(); // down the shaft
      w.set(0, -1, 0).addScaledVector(u, u.y).normalize(); // square to the shaft, down and in towards the feet
      G.L = place('L', 1);
      o.copy(wrist).sub(G.L.pos);
      put('L');
      G.R = place('R', -1);
      put('R');
    }
    const FL = frame(m.arms.L, 1); // which way the lead hand points, its palm faces and its knuckles run, in the club's space
    G.fd = FL.fd;
    G.n = FL.n;
    G.across = FL.fd.clone().cross(FL.n).normalize();
    G.arm0 = dir;
    m.grip = G;
    this.closeFingers(G, o, u, w, frame);
    return { o, u };
  }

  /** Straighten the captured fingers, then wrap them round the shaft (through o, along u). Body space. */
  closeFingers(G, o, u, w, frame) {
    const m = this.m;
    const wp = (b) => this.bodyPos(b);
    const bw = m.body.getWorldQuaternion(new THREE.Quaternion());
    const aimBody = (b, from, to) => aimBone(b, from.applyQuaternion(bw), to.applyQuaternion(bw));
    const bend = (b, axis, ang) => {
      const local = axis.clone().applyQuaternion(bw).applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion()).invert()).normalize();
      b.quaternion.multiply(_q[0].setFromAxisAngle(local, ang));
      b.updateMatrixWorld(true);
    };
    const fists = new Map();
    const opens = new Map();
    for (const [k, sg] of [['L', 1], ['R', -1]]) {
      const a = m.arms[k];
      const F = frame(a, sg);
      const axis = F.fd.clone().cross(F.n).normalize(); // turning about this closes the fingers onto the palm
      const Fg = a.fingers;
      for (let i = 1; i < 5; i++) {
        // straighten the captured finger first (open hand), then close it
        for (let j = 0; j < 3; j++) {
          const b = Fg[i][j];
          const next = Fg[i][j + 1];
          if (!b || !next) continue;
          const d = wp(next).sub(wp(b)).normalize();
          const fan = d.dot(axis) * 0.5; // keep half of the fingers' natural spread
          aimBody(b, d, F.fd.clone().addScaledVector(axis, fan));
        }
        for (let j = 0; j < 3; j++) {
          const b = Fg[i][j];
          if (!b) continue;
          // (and how it would be in a fist)
          const local = axis.clone().applyQuaternion(bw).applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion()).invert()).normalize();
          fists.set(b, b.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(local, (FIST[j] * Math.PI) / 180)));
          opens.set(b, b.quaternion.clone());
          bend(b, axis, (CURL[i][j] * Math.PI) / 180);
        }
      }
      // the thumb lies along the shaft, on the side away from the fingers
      for (let j = 0; j < 3; j++) {
        const b = Fg[0][j];
        const next = Fg[0][j + 1];
        if (!b || !next) continue;
        const p = wp(b);
        const q = wp(next);
        const L = p.distanceTo(q);
        const t = p.clone().sub(o).dot(u);
        const axisPt = o.clone().addScaledVector(u, t + L * 0.9);
        const off = p.clone().sub(o).addScaledVector(u, -t);
        const side = off.clone().normalize().addScaledVector(w, -0.5).normalize(); // lean over the top of the grip
        const aim = axisPt.addScaledVector(side, Math.max(THUMB_R, off.length() * (0.75 - 0.25 * j)));
        aimBody(b, q.sub(p), aim.sub(p));
      }
      if (k === 'R') {
        // (the thumb of the fist, folded over the fingers)
        const across = wp(Fg[4][0]).sub(wp(Fg[1][0])).normalize();
        const was = Fg[0].slice(0, 3).map((b) => b?.quaternion.clone());
        for (const [j, [f, n, a]] of [[0, [0.75, 0.6, 0.1]], [1, [0.45, 0.5, 0.75]], [2, [0.1, 0.15, 1]]]) {
          const b = Fg[0][j];
          const next = Fg[0][j + 1];
          if (!b || !next) continue;
          aimBody(b, wp(next).sub(wp(b)), F.fd.clone().multiplyScalar(f).addScaledVector(F.n, n).addScaledVector(across, a));
          fists.set(b, b.quaternion.clone());
        }
        was.forEach((q, j) => q && Fg[0][j].quaternion.copy(q));
        Fg[0][0]?.updateMatrixWorld(true);
      }
      for (const c of Fg) for (const b of c.slice(0, 3)) if (b) G.curl.push({ bone: b, q: b.quaternion.clone(), fist: (k === 'R' && fists.get(b)) || null, open: (k === 'R' && opens.get(b)) || null });
    }
  }

  /** Fit the club to the model's hands at address, place the ball, and map out the swing. */
  calibrateModel() {
    const m = this.m;
    const k = this.putter ? 'putt' : 'drive';
    const K = CLIPS[k];
    const id = this.clubDef?.id;
    const spec = CLUB_SPECS[id] || CLUB_SPECS['7I'];
    const shaft = spec.len * 0.0254 - GRIP;
    const ballY = 0.02 + this.ballUp;
    m.k = k;
    m.addr = null;
    m.stand = null;
    this.life.away = 0; // (fitted where he stands at the ball)
    this.prac = null; // (another club, or another lie: that practice swing's over)
    this.life.swing = null;
    m.body.rotation.z = 0;
    m.body.position.set(0, 0, 0);
    const ground = m.slope; // (as it was given, not the feet worked out from it)
    m.ground = null; // worked out on the level; the feet then find the ground (see setGround)
    this.mood = null; // (a new club, or a new build: no more celebrating)
    m.setup = SETUP[id] || SETUP['7I'];
    m.grip = m.wrist0 = null;
    m.standHit = m.setup.stand;
    m.tour = m.trial = null;
    for (const l of m.legs) l.toe0 = null;
    m.fix = new THREE.Quaternion();
    m.slide = new THREE.Vector3();
    m.qTmp = new THREE.Quaternion();
    if (m.club) freeClub(m.club);
    m.club = null;
    m.holder.position.set(0, m.lift, 0);
    this.mPose(k, K.addr);
    const { o, u } = this.setupGrip(shaft, ballY);
    m.holder.position.x = -o.x; // hands (and so the ball) on the golfer's centre line
    o.x = 0;
    this.root.updateMatrixWorld(true);
    m.hipsUp = m.body.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(m.hips.parent.getWorldQuaternion(new THREE.Quaternion()));
    const inHips = (x, y, z) => m.hips.parent.worldToLocal(m.body.localToWorld(new THREE.Vector3(x, y, z))).sub(m.hips.parent.worldToLocal(m.body.localToWorld(new THREE.Vector3())));
    m.hipsX = inHips(1, 0, 0);
    m.hipsY = inHips(0, 1, 0);
    m.hipsZ = inHips(0, 0, 1);
    m.spineLen = this.bodyPos(m.neck[1]).distanceTo(this.bodyPos(m.spine[0]));
    for (const l of m.legs) {
      l.spot.copy((l.toe0 = this.bodyPos(l.toe)));
      const a = this.bodyPos(l.foot).sub(l.toe0);
      l.rest = Math.atan2(a.y, Math.hypot(a.x, a.z));
    }
    this.handsPos = o.clone();
    this.ballPos = o.clone().addScaledVector(u, shaft);
    this.ballZ = this.ballPos.z;
    const club = this.makeClub(this.ballPos.clone().sub(o));
    m.body.add(club);
    m.club = club;
    m.q0 = m.qCap.clone().invert(); // the club as the captured lead hand would carry it
    const G = m.grip;
    m.grip = null;
    this.mPose(k, K.addr);
    this.root.updateMatrixWorld(true);
    m.wrist0 = this.bodyPos(m.arms.L.hand);
    m.grip = G;
    // impact: the moment in the downswing the clubhead is nearest the ball
    let best = Infinity;
    let imp = K.top;
    const kept = m.cache[id];
    if (kept?.imp) [best, imp] = [kept.miss, kept.imp];
    else {
      const look = (t0, t1, dt) => {
        for (let t = t0; t <= t1; t += dt) {
          this.mPose(k, t);
          const d = this.bodyPos(club.userData.head).distanceTo(this.ballPos);
          if (d < best) {
            best = d;
            imp = t;
          }
        }
      };
      const near = m.cache[k]; // (another club's, for the same capture, is always close)
      if (near) look(near - 0.05, near + 0.051, 1 / 40);
      else look(K.top, K.fin, 1 / 40);
      look(imp - 1 / 40, imp + 1 / 40, 1 / 160);
      m.cache[k] = imp;
      m.cache[id] = { imp, miss: best };
    }
    // how far the hands have travelled, so the pad's backswing amount maps onto the motion evenly
    const path = (t0, t1) => {
      const ts = [];
      const ls = [];
      let L = 0;
      let prev = null;
      for (let i = 0; i <= 40; i++) {
        const t = t0 + ((t1 - t0) * i) / 40;
        m.grip = null;
        this.mPose(k, t);
        this.root.updateMatrixWorld(true);
        const p = this.bodyPos(m.lh);
        m.grip = G;
        if (prev) L += p.distanceTo(prev);
        prev = p;
        ts.push(t);
        ls.push(L);
      }
      return { ts, ls: ls.map((l) => l / (L || 1)) };
    };
    m.keys[k] = { ...K, imp, miss: best };
    if (k === 'drive') {
      this.tourSwing(G, u, shaft, imp);
      this.settle(ground);
      return;
    }
    Object.assign(m.keys[k], { back: path(K.addr, K.top), down: path(K.top, imp) });
    // Impact: the arms reach a touch further out than at address. Find how far he must stay down over the
    // ball for the clubhead to come back to it, and the small turn of the club in the hands that aims it.
    const solve = (stand) => {
      m.standHit = stand;
      m.fix.identity();
      let miss = 0;
      for (let i = 0; i < 5; i++) {
        this.mPose(k, imp, 0, 0, 1);
        const a = this.bodyPos(club.userData.head).sub(club.position);
        const b = this.ballPos.clone().sub(club.position);
        miss = b.length() - a.length();
        const R = new THREE.Quaternion().setFromUnitVectors(a.normalize(), b.normalize());
        m.fix.premultiply(m.qCap.clone().invert().multiply(R).multiply(m.qCap));
      }
      return miss;
    };
    m.outHit = m.outAddr + (k === 'drive' ? 0.08 : 0);
    // step down until the club reaches the ball, then home in; if it never quite does, keep the closest
    let hi = m.setup.stand + 0.6;
    let mh = solve(hi);
    let near = [Math.abs(mh), hi];
    for (let i = 0; i < 14; i++) {
      const lo = hi - 0.2;
      const ml = solve(lo);
      if (Math.abs(ml) < near[0]) near = [Math.abs(ml), lo];
      if (ml > 0 !== mh > 0) {
        let [p, q] = [lo, hi];
        for (let n = 0; n < 9; n++) {
          const mid = (p + q) / 2;
          if (solve(mid) > 0 === ml > 0) p = mid;
          else q = mid;
        }
        near = [0, (p + q) / 2];
        break;
      }
      hi = lo;
      mh = ml;
    }
    solve(near[1]);
    this.mPose(k, imp, 0, 0, 1);
    m.slide.copy(this.ballPos).sub(this.bodyPos(club.userData.head)); // whatever is left (normally nothing)
    this.settle(ground);
  }

  /** Calibrated: back to address, note where the club rests, and stand on the ground he was given. */
  settle(ground) {
    const m = this.m;
    this.mPose(m.k, m.keys[m.k].addr);
    m.addr = { pos: m.club.position.clone(), quat: m.club.quaternion.clone(), mid: this.shoulders(new THREE.Vector3()) };
    m.stand = m.body.position.clone();
    if (ground) this.lean(ground);
  }

  /**
   * Stand on a slope. Heights (m) of the ground under each foot and the ball, against the root; the slope
   * out towards the ball under each foot. Uphill and downhill he leans part of the way with the ground, about
   * the ball, and his knees take up the rest. A ball above or below his feet is a different set-up: hands
   * and posture are fitted to it again (only when it has really changed, as that takes a moment). hold: just the feet.
   */
  setGround({ lead, trail, ball, leadOut, trailOut }, hold = false) {
    const m = this.m;
    if (!m || !m.legs[0].toe0) return;
    const lim = (v, a) => Math.max(-a, Math.min(a, v));
    const up = lim(ball - (lead + trail) / 2, 0.22);
    const w = Math.max(0.2, m.legs[0].toe0.x - m.legs[1].toe0.x);
    const g = { lead, trail, along: lim((lead - trail) / w, 0.3), leadOut: lim(leadOut, 0.35), trailOut: lim(trailOut, 0.35) };
    if (!hold && Math.abs(up - this.ballUp) > 0.008) {
      this.ballUp = up;
      m.slope = g;
      const M = this.mood;
      this.calibrateModel();
      if (M) {
        // (whatever he was in the middle of, he carries on with it, laid out afresh)
        M.rec = null;
        M.lean = undefined;
        this.mood = M;
      }
    } else this.lean(g);
  }

  lean(g) {
    const m = this.m;
    const flat = Math.abs(g.lead) + Math.abs(g.trail) + Math.abs(g.leadOut) + Math.abs(g.trailOut) < 0.004;
    m.slope = g;
    m.ground = null;
    m.body.rotation.z = 0;
    m.body.position.set(0, 0, 0);
    m.stand = m.body.position.clone();
    if (flat) return;
    const a = Math.atan(g.along) * 0.65;
    // turn about the ball, so the club still sits behind it
    const p = this.ballPos.clone().multiplyScalar(YD);
    m.body.rotation.z = a;
    m.body.position.copy(p).sub(p.clone().applyAxisAngle(Z_AXIS, a));
    m.stand.copy(m.body.position);
    const tilt = (out) => new THREE.Quaternion().setFromUnitVectors(Y_AXIS, new THREE.Vector3(-g.along, 1, -out).normalize());
    m.ground = [{ y: g.lead, q: tilt(g.leadOut), out: g.leadOut }, { y: g.trail, q: tilt(g.trailOut), out: g.trailOut }];
  }

  /** The full swing: work out what turns the captured swing into a tour player's (see tour.js), for this club. */
  tourSwing(G, u, shaft, imp) {
    const m = this.m;
    const k = m.k;
    const K = m.keys[k];
    // when the captured lead arm passes each position
    m.grip = null;
    const face = (t) => {
      this.mPose(k, t);
      this.root.updateMatrixWorld(true);
      const d = this.bodyPos(m.arms.L.hand).sub(this.bodyPos(m.arms.L.up));
      return Math.atan2(-d.x, -d.y) * (180 / Math.PI);
    };
    const when = (a, t0, t1) => {
      const up = face(t1) > face(t0);
      for (let i = 0; i < 12; i++) {
        const t = (t0 + t1) / 2;
        if (face(t) > a === up) t1 = t;
        else t0 = t;
      }
      return (t0 + t1) / 2;
    };
    const kept = m.cache[this.clubDef?.id];
    const at = kept.at || { P1: K.addr, P4: K.top, P7: imp, P10: K.fin };
    const first = m.cache.first; // the first club fitted: the rest only differ by the moment of impact
    if (!kept.at && first && Math.abs(first.P7 - imp) < 0.05) {
      const by = (imp - K.top) / (first.P7 - K.top);
      for (const p in first) if (p !== 'P7' && p !== 'P10') at[p] = first[p] <= K.top ? first[p] : first[p] < first.P7 ? K.top + (first[p] - K.top) * by : first[p] + imp - first.P7;
      kept.at = at;
    }
    if (!kept.at) {
      at.P3 = when(88, K.addr, K.top);
      at.P2 = when(38, K.addr, at.P3);
      at.P5 = when(90, K.top, imp);
      at.P6 = when(32, at.P5, imp);
      at.P4b = at.P4 + (at.P5 - at.P4) * 0.4;
      at.P8 = when(-36, imp, imp + 0.2);
      at.P9 = when(-94, at.P8, imp + 0.3);
      at.P9b = at.P9 + (at.P9 - at.P8) * 0.7;
      at.P9c = at.P9b + 0.15;
      at.P1b = at.P1 + (at.P2 - at.P1) * 0.5;
      kept.at = m.cache.first = at;
    }
    const tour = new Tour(this.clubDef?.id, at);
    // the body
    const read = (t, corr) => {
      m.trial = corr;
      this.mPose(k, t);
      this.root.updateMatrixWorld(true);
      const yaw = (a, b) => {
        const d = this.bodyPos(a).sub(this.bodyPos(b));
        return Math.atan2(-d.z, d.x);
      };
      const hip = this.bodyPos(m.legs[0].up).add(this.bodyPos(m.legs[1].up)).multiplyScalar(0.5);
      return { pelvis: yaw(m.legs[0].up, m.legs[1].up), chest: yaw(m.arms.L.up, m.arms.R.up), hip: hip.x, head: this.bodyPos(m.neck[1]).x, out: this.bodyPos(m.neck[1]).z };
    };
    tour.startClub({ u0: u.clone(), arm0: G.arm0.clone(), ext0: CLIPS[k].ext[0], n: G.n, across: G.across });
    m.tour = tour;
    const short = (stand, raise) => {
      m.standHit = stand;
      this.mPose(k, imp);
      this.root.updateMatrixWorld(true);
      return tour.solveImpact(this.bodyPos(m.arms.L.up), this.ballPos, shaft, G.L.pos, m.armLen, raise);
    };
    // Reaching the ball: raise the handle (up to RAISE degrees), then stay down over it no more than he
    // must. The two feed each other (how far he stays down moves the head), so go round twice.
    for (let pass = kept.body ? 1 : 0; pass < 2; pass++) {
      tour.body = kept.body && pass === 1 && kept.done ? kept.body : null;
      if (!tour.body) tour.solveBody(read, (m.cache.seed ||= {}));
      m.trial = null;
      let [lo, hi] = [m.setup.stand - 1.6, m.setup.stand + 0.4];
      const f = (stand) => short(stand, RAISE);
      if (f(hi) <= 0) {
        // within reach standing tall: he needn't raise the hands so far
        let [a, b] = [0, RAISE];
        for (let n = 0; n < 10; n++) {
          const mid = (a + b) / 2;
          if (short(hi, mid) > 0) a = mid;
          else b = mid;
        }
        short(hi, b);
        continue;
      }
      for (let n = 0; n < 11; n++) {
        const mid = (lo + hi) / 2;
        if (f(mid) > 0) hi = mid;
        else lo = mid;
      }
      f(lo);
    }
    kept.body = tour.body;
    kept.done = true;
    tour.finishClub();
    m.grip = G;
    if (!kept.elbow) {
      const n = 60;
      const bits = Array.from({ length: n + 1 }, (_, i) => {
        const t = at.P1 + ((at.P10 - at.P1) * i) / n;
        this.mPose(k, t);
        return { t, dir: this.bodyPos(m.arms.R.hand).sub(this.bodyPos(m.arms.R.up)).normalize(), pole: this.elbowPole(new THREE.Vector3()) };
      });
      tour.setElbow(bits);
      kept.elbow = tour.elbow;
    }
    tour.elbow = kept.elbow;
    // how far the hands have travelled, so the pad's backswing amount maps onto the motion evenly
    const path = (t0, t1) => {
      const ts = [];
      const ls = [];
      let L = 0;
      let prev = null;
      for (let i = 0; i <= 24; i++) {
        const t = t0 + ((t1 - t0) * i) / 24;
        this.mPose(k, t);
        const p = this.bodyPos(m.arms.L.hand);
        if (prev) L += p.distanceTo(prev);
        prev = p;
        ts.push(t);
        ls.push(L);
      }
      return { ts, ls: ls.map((l) => l / (L || 1)) };
    };
    K.back = path(K.addr, K.top);
    K.down = path(K.top, imp);
    this.mPose(k, imp, 0, 0, 1);
    m.slide.copy(this.ballPos).sub(this.bodyPos(m.club.userData.head)); // whatever is left (normally nothing)
    if (m.slide.length() < 0.002) m.slide.set(0, 0, 0);
  }

  /**
   * The small movements of someone waiting to hit: breathing, weight easing from foot to foot, a look or two up at
   * the target, a waggle of the club, now and then a step back from the ball for a practice swing. They come and go
   * on their own, never on a fixed beat, looser with a driver, and are gone the moment the swing starts.
   */
  live(dt, resting) {
    const L = this.life;
    this.clock += dt;
    const c = this.clock;
    L.on += ((resting ? 1 : 0) - L.on) * Math.min(1, dt * (resting ? 1.5 : 18));
    if (!resting && L.on < 0.02) {
      L.act = null;
    }
    // (the more there is riding on it, the quicker and deeper he breathes: and his hands aren't quite still)
    const edge = (L.edge = (L.edge || 0) + ((this.tense || 0) - (L.edge || 0)) * Math.min(1, dt * 2));
    L.lungs = (L.lungs || 0) + dt * 1.65 * (1 + 0.75 * edge);
    L.breath = L.on * (1 + 1.5 * edge) * Math.sin(L.lungs + 0.4 * Math.sin(c * 0.31));
    L.sway = L.on * (Math.sin(c * 0.53) * 0.6 + Math.sin(c * 0.87 + 1.3) * 0.4);
    L.nod = L.on * (Math.sin(c * 0.71 + 2) * 0.6 + Math.sin(c * 1.13) * 0.4);
    // a blink every few seconds, swinging or not
    if (!(c < L.blink + 0.13)) L.blink = c + 1.6 + Math.random() * 4.5;
    if (this.m?.lids) this.m.lids.visible = c > L.blink;
    this.m?.mimic?.tick(dt, this.face2 || undefined);
    // one thing at a time, then a pause
    if (!L.act || c > L.act.end) {
      const was = L.act?.kind;
      // (a look down the hole, then a waggle or two over the ball, and so on: practice swings only when asked for)
      const kind = was === 'look' ? (Math.random() < 0.85 ? 'waggle' : 'look') : Math.random() < 0.7 ? 'look' : 'waggle';
      const start = c + (was ? 0.4 + Math.random() * 1.5 : 0.6 + Math.random() * 0.8);
      const times = kind === 'waggle' ? 2 + Math.floor(Math.random() * 2) : 1 + (Math.random() < 0.45 ? 1 : 0); // waggles, or looks
      const last = kind === 'look' ? times * (1.7 + Math.random() * 0.7) : times * (0.75 + Math.random() * 0.2);
      L.act = { kind, start, end: start + last, times, size: (this.wood ? 1.25 : 0.85) * (0.8 + Math.random() * 0.4) };
    }
    const a = L.act;
    const f = clamp01((c - a.start) / (a.end - a.start));
    const part = (f * a.times) % 1; // through this look, or this waggle
    const look = a.kind === 'look' && f < 1 ? smooth(clamp01(part / 0.28)) * smooth(clamp01((1 - part) / 0.3)) * L.on : 0;
    const waggle = a.kind === 'waggle' && !this.putter && f < 1 ? Math.sin(part * Math.PI) ** 2 * a.size * (1 - 0.25 * Math.floor(f * a.times)) * L.on : 0;
    const quick = Math.min(1, dt * 16); // (one act may be cut short by another: that's eased over)
    L.look += (look - L.look) * quick;
    L.waggle += (waggle - L.waggle) * quick;
    if (this.prac && this.prac.phase !== 'ready') L.look = L.waggle = 0; // (walking)
    this.practise(dt);
  }

  /**
   * Step back from the ball for a practice swing, and settle there (this.prac.phase: 'out', then 'ready'), to swing as he's
   * told to like any other. False if he can't just now.
   */
  startPractice() {
    const L = this.life;
    const m = this.m;
    if (!(this.putter ? m?.keys?.[m.k]?.back : m?.tour?.club && m.keys?.drive?.back) || L.on < 0.5 || this.prac) return false;
    this.prac = { phase: 'out', t: 0, from: null };
    return true;
  }

  /** …and back up to the ball: from his finish ({ t, topB, tD }: s after impact, and how he swung), or having thought better of it. */
  finishPractice(from = null) {
    if (this.prac) Object.assign(this.prac, { phase: 'in', t: from ? PRACTICE.down[0] : PRACTICE.up[0], from });
  }

  /** Is he away from the ball for one? */
  get practising() {
    return !!this.prac;
  }

  /**
   * Away from the ball for a practice swing: a step back and settle, and after it the club brought down again and
   * back up to the ball. Leaves in life how far he's stepped and, as a moment of the captured swing and how much of it
   * to use, what his arms and body are doing (see poseClip).
   */
  practise(dt) {
    const L = this.life;
    const K = this.m?.keys?.[this.putter ? this.m.k : 'drive'];
    const P = PRACTICE;
    L.swing = null;
    L.lean = L.lift = L.tall = 0;
    const p = this.prac;
    if (p) p.t += dt;
    if (p?.phase === 'out' && p.t >= P.set[1]) p.phase = 'ready';
    if (p?.phase === 'ready') p.t = P.set[1]; // (over an imaginary ball, for as long as you like)
    if (!p || p.t > P.end || !K?.back) {
      this.prac = null;
      L.away = 0;
      return;
    }
    const { t } = p;
    // he stands up out of his stance and takes a few small steps, his weight over whichever foot is down
    const between = (a, b) => smooth(clamp01((t - a) / (b - a)));
    const far = -(this.putter ? 0.24 : this.narrow ? 0.3 : this.wood ? 0.5 : 0.44); // (a smaller step on an upright phone, to stay in the picture)
    for (const f of L.feet) f.z = f.up = 0;
    for (const [steps, when, base] of [[STEPS, P.out, 0], [STEPS_IN, P.back, 1]]) {
      const x = (t - when[0]) / (when[1] - when[0]);
      if (base && x <= 0) break;
      if (base) for (const f of L.feet) f.z = 1;
      for (const [i, from, to, z0, z1] of steps) {
        const u = clamp01((x - from) / (to - from));
        if (u > 0) L.feet[i].z = z0 + (z1 - z0) * smooth(u);
        const hop = Math.sin(Math.PI * u);
        L.feet[i].up += 0.05 * hop;
        L.lean += (i ? 1 : -1) * hop;
      }
    }
    for (const f of L.feet) f.z *= far;
    L.away = (L.feet[0].z + L.feet[1].z) / 2; // (always over the middle of his feet)
    L.tall = between(...P.rise) - between(...P.set) + between(...P.up) - between(...P.in);
    L.lift = L.tall;
    // (a look at where it's going as he walks back in)
    L.look = Math.max(L.look, (between(P.back[0] - 0.2, P.back[0] + 0.3) - between(P.back[1] - 0.25, P.back[1] + 0.15)) * L.on);
    if (!p.from || t < P.down[0] || t > P.down[1]) return;
    // the club's lowered again from wherever his swing finished
    L.swing = { T: this.throughAt(p.from.t + t - P.down[0], p.from.topB, p.from.tD), w: 1 - between(...P.down) };
  }

  /** The bones and club head at his edges, with how far beyond each he reaches (yd): everything of him is within. */
  reach() {
    const m = this.m;
    if (!m) return [[this.root, 2.6]];
    if (m.edge?.club !== m.club)
      m.edge = Object.assign([[m.neck[1], 0.36], [m.hips, 0.34], ...m.legs.flatMap((l) => [[l.toe, 0.2], [l.foot, 0.2], [l.knee, 0.2]]), ...Object.values(m.arms).flatMap((a) => [[a.up, 0.24], [a.fore, 0.18], [a.hand, 0.24]]), ...(m.club ? [[m.club, 0.2], [m.club.userData.head, 0.24]] : [])], { club: m.club });
    return m.edge;
  }

  /**
   * Play one of ACTS (see acts.js) from now on; null: back as he was. False if he can't.
   * A live one starts while he's still in his follow-through and takes over from it.
   */
  react(kind, t = 0) {
    const A = kind && ACTS[kind];
    if (!this.m) {
      // (the first of them, made of simple shapes, has a couple of tricks of his own)
      this.mood = null;
      this.cheer = A && !A.pre ? { t: 0, up: A.live ? 0 : GLAD.has(kind) ? 1 : -1 } : null;
      return !!this.cheer;
    }
    const can = this.m?.grip && this.m.addr && this.moves?.has(A?.rec);
    this.mood = A && can ? { kind, A, t, w: A.live ? 0 : 1 } : null;
    return !!this.mood;
  }

  /** How far he's walked by now: along the line and out in front (m). */
  walked(t, to) {
    return to.copy(this.recorded(t).gone);
  }

  /**
   * Recorded moves (see moves.js): where he's got to t seconds into one. The recording is laid on the ground so that
   * the hand reaches the ball just where ours is; one that starts as his shot flies has him where he hit it from, and
   * goes over to that a step at a time (A.over: when his hips and each foot do, in the recording's own time).
   */
  recorded(t) {
    const M = this.mood;
    const { A } = M;
    const { first, legs } = this.m;
    const mv = this.moves;
    const k = first.leg / mv.leg;
    const R = (M.rec ||= { ...mv.room(), t: null, gone: new THREE.Vector3(), feet: [new THREE.Vector3(), new THREE.Vector3()], face: 0 });
    if (!R.to) {
      R.yaw = new THREE.Quaternion().setFromAxisAngle(Y_AXIS, (A.yaw || 0) * RAD);
      if (A.settle) {
        // (it ends with him at the ball: turned so that he's facing it as he should be by then)
        const q = mv.at(A.rec, A.settle, R).q[0].clone().multiply(_q[0].copy(mv.cal.q[0]).invert());
        R.yaw.setFromAxisAngle(Y_AXIS, -2 * Math.atan2(q.y, q.w));
      }
      const lay = (u, spot, at) => {
        const p = mv.at(A.rec, u, R).p[mv.spots.indexOf(spot)].applyQuaternion(R.yaw).multiplyScalar(k);
        return new THREE.Vector3(at.x - p.x, 0, at.z - p.z);
      };
      if (A.reach) {
        R.to = lay(A.reach, 'RightHand', M.cup || this.ballPos);
        // (it's his fingertips that get there, not his wrist)
        const n = mv.bones.indexOf('RightHand');
        const turned = R.yaw.clone().multiply(R.q[n]).multiply(_q[0].copy(mv.cal.q[n]).invert()).multiply(first.q.RightHand);
        const tip = _v[0].set(0, 0.155, 0).applyQuaternion(turned);
        R.to.x -= tip.x;
        R.to.z -= tip.z;
        R.to.x += A.hand?.[0] || 0;
        R.to.z += A.hand?.[1] || 0;
      } else if (A.live) R.to = lay(linear(A.time, A.ease[1]), 'LeftFoot', legs[0].spot.clone().setZ(legs[0].spot.z - 0.13));
      else R.to = lay(A.settle || linear(A.time, 0), 'Hips', first.hips);
      R.from = A.over ? lay(linear(A.time, A.ease[0]), 'LeftFoot', legs[0].spot.clone().setZ(legs[0].spot.z - 0.13)) : R.to;
    }
    if (R.t === t) return R;
    R.t = t;
    const u = linear(A.time, t);
    mv.at(A.rec, u, R);
    const over = (i) => (A.over ? smooth(clamp01((u - A.over[i][0]) / (A.over[i][1] - A.over[i][0]))) : 1);
    const place = (p, i, y0) => {
      const y = p.y;
      p.applyQuaternion(R.yaw).multiplyScalar(k).add(R.from).addScaledVector(R.to, over(i)).addScaledVector(R.from, -over(i));
      return p.setY(y0 + (y - mv.cal.p[i].y) * k);
    };
    // (are his hands together on the club, or is one off it? how far apart they are tells)
    R.apart = smooth(clamp01((R.p[3].distanceTo(R.p[4]) - 0.2) / 0.14));
    const hips = place(R.p[0], 0, first.hips.y);
    R.hips = hips.y;
    R.gone.set(hips.x - first.hips.x, 0, hips.z - first.hips.z);
    R.feet.forEach((f, i) => f.copy(place(R.p[i + 1], i + 1, first.feet[i].y)));
    return R;
  }

  /** Pose him as recorded: every bone turned as the person's was, his feet set down on the ground here. */
  recordedBody() {
    const m = this.m;
    const M = this.mood;
    const R = this.recorded(M.t);
    const mv = this.moves;
    const was = {}; // each bone as it now is, in the body's space
    const by = _q[1];
    mv.bones.forEach((n, i) => {
      const b = (m.named ||= {})[n] || (m.named[n] = m.scene.getObjectByName('mixamorig' + n));
      by.copy(mv.cal.q[i]).invert().premultiply(R.q[i]).premultiply(R.yaw);
      const q = (was[b.name] = by.clone().multiply(m.first.q[n]));
      const up = was[b.parent.name] || this.bodyQuat(b.parent);
      b.quaternion.copy(up).invert().multiply(q);
    });
    // his hips where they were (he's been moved along by `gone` himself, so far as he's into it)
    const at = _v[0].copy(m.first.hips).addScaledVector(R.gone, 1 - M.w).setY(R.hips);
    m.hips.position.copy(m.hips.parent.worldToLocal(m.body.localToWorld(at)));
    m.hips.updateMatrixWorld(true);
    this.stoop();
    const y0 = this.root.position.y;
    m.legs.forEach((l, i) => {
      l.at.copy(R.feet[i]).addScaledVector(R.gone, -M.w);
      m.body.localToWorld(l.at);
      if (this.surface) l.at.y += this.surface(l.at.x, l.at.z) - y0;
      l.foot.getWorldQuaternion(l.q);
      lower(m.physique?.sides[i], l.at, l.q);
      plant(l, l.at, l.q);
    });
    const d = this.bodyPos(m.legs[0].up).sub(this.bodyPos(m.legs[1].up));
    R.face = Math.atan2(-d.z, d.x);
  }

  /** Where his free hand's fingers are going as he bends for something, in the body's space: the hole, or his tee. */
  bendsTo(to) {
    const at = this.mood.cup || this.ballPos;
    const y = this.mood.hole != null ? (this.mood.hole - this.root.position.y) / YD - 0.045 : at.y + 0.004;
    return to.copy(at).setY(y).sub(this.mood.rec.gone);
  }

  /** Down as far as he must go for that hand to get there: whoever was filmed had arms and legs of his own length. */
  stoop() {
    const m = this.m;
    const M = this.mood;
    const k = M.A.tee && M.A.reach ? keyed(M.A.tee, M.t) * M.w : 0;
    if (!k) return;
    const R = m.arms.R;
    const hand = this.bodyPos(R.hand);
    const tips = m.body.worldToLocal(this.fingertips(new THREE.Vector3()));
    const v = this.bendsTo(new THREE.Vector3()).add(hand).sub(tips).sub(this.bodyPos(R.up)); // from his shoulder to where the hand must be
    const long = this.bodyPos(R.up).distanceTo(this.bodyPos(R.fore)) + this.bodyPos(R.fore).distanceTo(hand);
    const full = long * 0.95;
    const out = Math.hypot(v.x, v.z);
    const over = Math.max(0, out - full * 0.8); // (too far out in front: he leans to it)
    const down = Math.max(0, -v.y - Math.sqrt(full * full - (out - over) ** 2));
    if (!over && !down) return;
    const by = new THREE.Vector3((v.x / (out || 1)) * over, -Math.min(0.4, down), (v.z / (out || 1)) * over).multiplyScalar(k);
    m.hips.position.copy(m.hips.parent.worldToLocal(m.body.localToWorld(this.bodyPos(m.hips).add(by))));
    m.hips.updateMatrixWorld(true);
  }

  /**
   * A recorded move's arms and club: the arms just as they were filmed, the club as the hand that has it would hold it
   * (his lead hand; the other if A.by says so), turned in that hand only as far as it must be to stay above the turf.
   */
  recordedArms() {
    const { arms, body } = this.m;
    const M = this.mood;
    const trunk = this.trunk();
    const both = [arms.L, arms.R];
    M.clear ||= [{}, {}];
    const dt = M.t - (M.outT ?? -9);
    M.outT = M.t;
    // Whoever was filmed may be slighter: hands that would put an arm inside this one's clothes are brought out in front
    // of them, just as far as it takes, gliding there and back.
    const out = (M.out ||= [new THREE.Vector3(), new THREE.Vector3()]);
    const go = (M.goOut ||= [new THREE.Vector3(), new THREE.Vector3()]);
    const to = out.map((o) => o.clone().multiplyScalar(0.85));
    const smoothly = dt >= 0 && dt < 0.12;
    const bones = both.flatMap((a) => [a.clav, a.up, a.fore, a.hand, a.twist]).filter(Boolean);
    const filmed = bones.map((b) => b.quaternion.clone());
    const turn = body.getWorldQuaternion(new THREE.Quaternion()).invert();
    const way = new THREE.Vector3();
    const by = new THREE.Vector3();
    const at = new THREE.Vector3();
    const again = () => bones.forEach((b, i) => b.quaternion.copy(filmed[i]));
    for (let i = 0; i < 4; i++) {
      if (i) again();
      this.placeArms(to, trunk);
      if (M.w <= 0) return;
      let more = false;
      both.forEach((a, i) => {
        const elbow = a.fore.getWorldPosition(new THREE.Vector3());
        const wrist = a.hand.getWorldPosition(new THREE.Vector3());
        const along = new THREE.Vector3().setFromMatrixColumn(a.hand.matrixWorld, 1).normalize().multiplyScalar(trunk.size);
        by.set(0, 0, 0);
        for (const [d, thick] of IN_ARM) {
          at.copy(elbow).lerp(wrist, Math.min(1, d));
          if (d > 1) at.addScaledVector(along, d - 1);
          const deep = inTrunk(at, thick, trunk, way) / Math.max(0.45, Math.min(1, d));
          if (deep > by.length()) by.copy(way).multiplyScalar(deep);
        }
        if (by.length() < 0.004) return;
        more = true;
        to[i].add(by.applyQuaternion(turn)).clampLength(0, 0.26);
      });
      if (!more) break;
    }
    // (a spring to where they should be, so nothing's ever sudden)
    const K = 15;
    out.forEach((o, i) => {
      if (!smoothly) return void (o.copy(to[i]), go[i].set(0, 0, 0));
      const off = o.clone().sub(to[i]);
      const v = go[i].clone().addScaledVector(off, K).multiplyScalar(dt);
      const e = Math.exp(-K * dt);
      go[i].addScaledVector(v, -K).multiplyScalar(e);
      o.copy(off.add(v).multiplyScalar(e)).add(to[i]);
    });
    again();
    this.placeArms(out, trunk);
  }

  /** …with each hand moved by `out` (m, body space). */
  placeArms(out, trunk) {
    const m = this.m;
    const M = this.mood;
    const { club, arms, grip: G } = m;
    const { A, t, w, was } = M;
    const rec = M.rec;
    const { L, R } = arms;
    const at = (n, d = 0) => (A[n] ? keyed(A[n], t) : d);
    m.body.updateMatrixWorld(true);
    const lead = this.bodyPos(L.hand);
    const free = this.bodyPos(R.hand);
    const filmed = [this.bodyQuat(L.hand), this.bodyQuat(R.hand)];
    // (both on the club: they go together)
    const [a0, a1] = out.map((o) => o.length());
    const one = out[0].clone().multiplyScalar(a0).addScaledVector(out[1], a1).divideScalar(a0 + a1 || 1);
    const outBy = [lead, free].map((p, i) => {
      p.add(_v[0].copy(out[i]).lerp(one, 1 - rec.apart));
      return _v[0].lengthSq() > 1e-7;
    });
    const by = at('by'); // whose hand the club's in: 0 the lead, 1 the other
    const off = Math.max(rec.apart, by);
    const Q = club.quaternion.copy(filmed[0]).multiply(m.q0);
    if (by) Q.slerp(_q[0].copy(filmed[1]).multiply(_q[1].copy(G.R.quat).invert()), by);
    const head = (club.userData.headAt ||= club.worldToLocal(club.userData.head.getWorldPosition(new THREE.Vector3())));
    const held = _v[2].copy(G.L.pos).lerp(G.R.pos, by);
    const hand = lead.clone().lerp(free, by);
    const swing = at('hang'); // (dangled from his fingers, it hangs straight down)
    const shaft = _v[1].copy(head).sub(held).applyQuaternion(Q);
    const long = shaft.length();
    if (swing) {
      const d = _q[0].setFromUnitVectors(_v[3].copy(shaft).divideScalar(long), _v[4].set(0, -1, 0));
      Q.premultiply(_q[1].identity().slerp(d, swing));
      shaft.copy(head).sub(held).applyQuaternion(Q);
    }
    // never through the turf: it swings out from under him till its head's resting on the grass
    const room = Math.max(0.12, hand.y - this.ballPos.y - 0.006);
    const low = -shaft.y > room && w > 0;
    if (low) {
      const side = _v[3].set(0.86, 0, 0.5).applyAxisAngle(Y_AXIS, rec.face); // (out to his left and in front, if it's straight down)
      const deep = Math.min(1, (-shaft.y - room) / Math.max(0.01, long - room)); // (none of that as it touches, or it would jump there)
      const flat = _v[4].copy(shaft).setY(0).addScaledVector(side, 0.5 * long * deep).normalize();
      const down = Math.asin(Math.min(0.995, room / long));
      const to = flat.multiplyScalar(Math.cos(down)).setY(-Math.sin(down));
      Q.premultiply(_q[0].setFromUnitVectors(_v[3].copy(shaft).divideScalar(long), to));
      shaft.copy(to);
    }
    // (and only so fast: hanging nearly straight down, the least thing would flick it round to his other side)
    const way = (M.sweep ||= { at: 0, t: -1, lag: 0 });
    const at0 = Math.atan2(shaft.x, shaft.z);
    const dt = t - way.t;
    if (dt > 0 && dt < 0.1) {
      const step = turnOf(at0 - way.at);
      if (low) way.lag = turnOf(way.lag - step + Math.max(-7 * dt, Math.min(7 * dt, step)));
      way.lag -= Math.sign(way.lag) * Math.min(Math.abs(way.lag), Math.min(4, 1 + 6 * Math.abs(way.lag)) * dt);
    } else if (dt) way.lag = 0;
    way.at = at0;
    way.t = t;
    if (way.lag) Q.premultiply(_q[0].setFromAxisAngle(Y_AXIS, way.lag));
    if (w < 1) {
      // out of the end of his swing, always round the same way: both ends are on the move, and the short way can change sides
      const to = (M.to ||= Q.clone());
      if (to.dot(Q) < 0) Q.set(-Q.x, -Q.y, -Q.z, -Q.w);
      to.copy(Q);
      const from = (M.fromQ ||= was.club.clone());
      if (from.dot(was.club) < 0) was.club.set(-was.club.x, -was.club.y, -was.club.z, -was.club.w);
      from.copy(was.club);
      M.way ??= to.dot(from) < 0 ? -1 : 1;
      turnTo(Q, from, M.way, 1 - w);
      hand.lerp(was.hand, 1 - w);
    }
    club.position.copy(hand).sub(_v[0].copy(held).applyQuaternion(Q));
    club.updateMatrixWorld(true);
    // (its toe and heel hang lower than the middle of it, and the ground needn't be level where he's got to)
    const up = this.clearTurf(club);
    if (up) hand.copy(held).applyQuaternion(Q).add(club.position);
    const hold = m.body.getWorldQuaternion(new THREE.Quaternion()).multiply(Q);
    const own = [L, R].map((a) => a.hand.getWorldQuaternion(new THREE.Quaternion()));
    const set = (arm, q) => {
      arm.hand.quaternion.copy(arm.fore.getWorldQuaternion(_q[2])).invert().multiply(q);
      turnForearm(arm);
      arm.hand.updateMatrixWorld(true);
    };
    const together = 1 - rec.apart; // both on it: the one that hasn't got it follows
    // the lead arm
    const grips = hold.clone().multiply(G.L.quat);
    if (by) {
      const k = Math.max(together, 1 - by);
      if (k > 0.001) reachFolded(L, m.body.localToWorld(lead.lerp(_v[0].copy(G.L.pos).applyQuaternion(Q).add(club.position), k)), own[0].slerp(grips, k), w);
      else if (outBy[0]) reach(L, m.body.localToWorld(lead.clone()), own[0]);
      else set(L, own[0]);
    } else if (w < 1 || outBy[0] || up) reach(L, m.body.localToWorld(hand.clone()), grips);
    else set(L, grips);
    // his fingers: round the grip, or as open or closed as they were
    const fist = Math.max(rec.curl[1] * 0.85, at('fist'));
    const loose = by ? 1 - by : off;
    for (const c of G.curl) {
      if (!c.fist) c.bone.quaternion.copy(c.q);
      else c.bone.quaternion.copy(c.q).slerp(_q[0].copy(c.open || c.q).slerp(c.fist, c.open ? 0.28 + 0.72 * fist : fist), loose);
    }
    R.hand.updateMatrixWorld(true);
    // the other: on the grip, or as it was filmed, his fingertips to the tee (or the ball) when he bends for it
    const tee = at('tee');
    if (tee) free.addScaledVector(this.bendsTo(_v[5]).sub(m.body.worldToLocal(this.fingertips(_v[4]))), tee);
    const on = by ? by : 1 - off;
    if (on > 0.001) free.lerp(_v[0].copy(G.R.pos).applyQuaternion(Q).add(club.position), on);
    if (on > 0.001 || tee || w < 1) reachFolded(R, m.body.localToWorld(free), own[1].slerp(hold.clone().multiply(G.R.quat), on), w);
    else if (outBy[1]) reach(R, m.body.localToWorld(free), own[1]);
    else set(R, own[1]);
    // neither arm through his own body
    if (w > 0) [L, R].forEach((a, i) => clearOf(a, trunk, M.clear[i], t, w));
  }

  /** Where his trunk is now and how thick (world), for keeping his arms out of it. */
  trunk() {
    const m = this.m;
    const rows = (m.girth ||= girthOf(m.scene, (n) => m.scene.getObjectByName('mixamorig' + n)));
    m.hips.updateMatrixWorld(true);
    for (const r of rows) {
      const [a, b] = [r.a, r.b].map((s) => new THREE.Matrix4().multiplyMatrices(s.b.matrixWorld, s.inv));
      r.at.copy(r.mid).applyMatrix4(a).lerp(_e.copy(r.mid).applyMatrix4(b), r.u);
      r.side.set(1, 0, 0).transformDirection(a).lerp(_e.set(1, 0, 0).transformDirection(b), r.u).normalize();
      r.front.set(0, 0, 1).transformDirection(a).lerp(_e.set(0, 0, 1).transformDirection(b), r.u).normalize();
    }
    return { rows, size: m.hips.matrixWorld.getMaxScaleOnAxis() };
  }

  /** Everything of him that's drawn, his club too. */
  meshes() {
    const all = [];
    this.root.traverseVisible((o) => o.isMesh && all.push(o));
    return all;
  }

  /** Where his free hand's fingers are (world): what he's picked up goes with them. */
  fingertips(to) {
    const f = this.m.arms.R.fingers;
    return f[1][2].getWorldPosition(to).add(f[0][2].getWorldPosition(_v[0])).multiplyScalar(0.5);
  }

  /** Remember how he is at this moment of his swing, for an act to grow out of. */
  snap() {
    const m = this.m;
    const M = this.mood;
    m.poseBones ||= [...new Set([...m.touched.map((p) => p.bone), ...m.post.map((p) => p.bone), ...m.spine, ...m.neck])];
    const S = (M.was ||= { q: m.poseBones.map(() => new THREE.Quaternion()), hips: new THREE.Vector3(), club: new THREE.Quaternion(), hand: new THREE.Vector3(), feet: m.legs.map(() => ({ at: new THREE.Vector3(), q: new THREE.Quaternion() })) });
    m.poseBones.forEach((b, i) => S.q[i].copy(b.quaternion));
    S.hips.copy(m.hips.position);
    S.club.copy(m.club.quaternion);
    S.hand.copy(m.grip.L.pos).applyQuaternion(S.club).add(m.club.position);
    m.legs.forEach((l, i) => {
      l.foot.getWorldPosition(S.feet[i].at);
      l.foot.getWorldQuaternion(S.feet[i].q);
    });
  }

  /** Part way (w) from there to the act's own pose, both feet kept on the ground. */
  easeIn(w) {
    const m = this.m;
    const S = this.mood.was;
    const feet = m.legs.map((l) => ({ at: l.foot.getWorldPosition(new THREE.Vector3()), q: l.foot.getWorldQuaternion(new THREE.Quaternion()) }));
    m.poseBones.forEach((b, i) => b.quaternion.slerp(S.q[i], 1 - w));
    m.hips.position.lerp(S.hips, 1 - w);
    m.hips.updateMatrixWorld(true);
    m.legs.forEach((l, i) => plant(l, feet[i].at.lerp(S.feet[i].at, 1 - w), feet[i].q.slerp(S.feet[i].q, 1 - w)));
  }

  /** The middle of his head, in the world (null for the one made of simple shapes). */
  faceAt(to) {
    const b = this.m?.neck?.[1];
    return b ? to.set(0, 0.085, 0.02).applyMatrix4(b.matrixWorld) : null;
  }

  /** Lift his face from the ball to the camera (0–1): while you choose how he looks. */
  chinUp(to, dt) {
    const w = (this.chin = (this.chin || 0) + (to - (this.chin || 0)) * (1 - Math.exp(-dt * 4)));
    if (w < 0.002 || !this.m?.neck?.[1]) return void (to || (this.chin = 0));
    this.m.neck.forEach((b, i) => {
      const n = (b.userData.nod ||= { from: new THREE.Quaternion(), now: new THREE.Quaternion(9) });
      if (!b.quaternion.equals(n.now)) n.from.copy(b.quaternion); // (he isn't posed again every frame)
      b.quaternion.setFromAxisAngle(X_AXIS, -w * (i ? 0.62 : 0.45)).multiply(n.from);
      n.now.copy(b.quaternion);
    });
    this.m.neck[0].updateWorldMatrix(false, true);
  }

  /** Leave out what can't be seen from here: his eyes from behind him or far off, his hair from far off. */
  detail(camera) {
    const m = this.m;
    if (!m || !this.root.visible) return;
    if (m.club) {
      const near = (camera.projectionMatrix.elements[5] * YD * 450) / Math.max(0.1, _v[0].setFromMatrixPosition(m.club.matrixWorld).distanceTo(camera.position));
      for (const { o, r } of m.club.userData.tiny) o.visible = r * near > 1.2; // (pixels, near enough)
      for (const o of m.club.userData.fine) o.geometry = near * 0.07 > 40 ? o.userData.near : o.userData.far;
    }
    if (!m.fine.length && !m.head) return;
    const head = _v[0].setFromMatrixPosition(m.neck[1].matrixWorld);
    const to = _v[1].copy(camera.position).sub(head);
    const px = (camera.projectionMatrix.elements[5] / Math.max(0.1, to.length())) * 100; // how big he is on screen
    const ahead = _v[2].setFromMatrixColumn(m.neck[1].matrixWorld, 2).dot(to) > -0.1 * to.length(); // the camera's on the side he faces
    m.head?.detail(px * 4.1, ahead, this.fine); // (pixels to a metre of him, near enough)
    for (const { o, eyes } of m.fine) o.visible = eyes ? ahead && px > 20 : px > 8;
  }

  /** The creases and shape of his clothes at this moment of the swing (see fabric.js). */
  foldCloth(k, t, t2 = 0, w2 = 0) {
    const m = this.m;
    const at = k === 'drive' && m.tour?.at;
    if (!at) return m.fabric.fold(0, 0);
    const top = (T) => (T <= at.P4 ? smooth(clamp01((T - at.P1) / (at.P4 - at.P1))) : 1 - smooth(clamp01((T - at.P4) / (at.P7 - at.P4))));
    const fin = (T) => smooth(clamp01((T - at.P7) / (at.P9c - at.P7))) * (1 - 0.35 * smooth(clamp01((T - at.P10) / 1.2)));
    m.fabric.fold(top(t) + (top(t2) - top(t)) * w2, fin(t) + (fin(t2) - fin(t)) * w2);
  }

  /** Drive the motion capture from the swing state. */
  poseModel(sw) {
    this.poseClip(sw);
    const m = this.m;
    m.scene.updateWorldMatrix(true, true);
    this.flex(sw);
    m.blocks.place();
    if (!m.fabric) return;
    if ((this.fine ?? 0.6) >= 0.2) m.fabric.sway(this.dt || 0, m.scene, this.wind);
    this.dt = 0;
  }

  /** The shaft bends: the head drags behind as he pulls it down, is straight again as it meets the ball, and shivers after. */
  flex(sw) {
    const { club } = this.m;
    const e = club?.userData.end;
    if (!e) return;
    const B = (this.bend ||= { was: new THREE.Vector3(), way: new THREE.Vector3(), by: new THREE.Vector3() });
    const head = club.userData.head.getWorldPosition(_v[0]);
    const gone = _v[1].copy(head).sub(B.was);
    B.was.copy(head);
    const far = gone.length();
    if (far > 0.012 && far < 2) {
      // (which way it's going, across the shaft)
      gone.transformDirection(_m4.copy(club.matrixWorld).invert());
      gone.addScaledVector(e.dir, -gone.dot(e.dir)).normalize();
      B.way.lerp(gone, 0.6);
      if (B.way.lengthSq() > 0.01) B.way.normalize();
    }
    const top = clamp01(sw.topB ?? 1);
    let k = 0;
    if (!this.putter && !this.mood && sw.stage === 'down') k = -Math.sin(Math.PI * clamp01(sw.d) ** 0.62) * top;
    else if (!this.putter && sw.stage === 'through' && sw.t < 0.5) k = Math.sin(sw.t * 42) * Math.exp(-sw.t * 11) * 0.5 * top;
    B.by.copy(B.way).multiplyScalar(k * (this.wood ? 0.062 : 0.032) * (this.supple ?? 1));
    FLEX.uLong.value = e.long;
    FLEX.uFlex.value.copy(B.by).applyQuaternion(e.turn);
    const tilt = (2 * B.by.length()) / (e.long * 0.75);
    if (tilt > 1e-5) _q[0].setFromAxisAngle(_v[2].copy(e.dir).cross(B.by).normalize(), tilt);
    else _q[0].identity();
    if (this.dug) _q[0].multiply(_q[1].setFromAxisAngle(e.dir, OPEN * this.dug)); // (the face laid open, for a splash out of the sand)
    // about where the shaft goes in, and along with it
    e.group.matrix.makeRotationFromQuaternion(_q[0]).setPosition(_v[2].copy(e.hosel).add(B.by).sub(_v[3].copy(e.hosel).applyQuaternion(_q[0])));
    e.group.matrixWorldNeedsUpdate = true;
    e.group.updateMatrixWorld(true);
  }

  /** How far his back heel's come up by then (radians), at the least: it starts to go as his hips turn through, before the ball's away. */
  heelAt(t) {
    const at = this.m.tour?.at;
    if (this.putter || !at || t <= at.P4b) return 0;
    const up = keyed([[at.P4b, 0], [at.P7, 0.27], [at.P9, 0.6], [at.P9 + 0.3, 0]], t);
    return up * this.m.heelBig * (this.wood ? 1 : 0.8);
  }

  poseClip(sw) {
    const m = this.m;
    const L = this.life;
    const prac = L.swing; // rehearsing (or just caught at it as the real one starts: that fades in a moment)
    m.still = sw.stage === 'address' && !prac;
    // a new swing is its own
    if (sw.stage === 'back' && m.stage === 'address') m.tour?.loosen?.();
    m.stage = sw.stage;
    if (m.stand) {
      m.body.position.copy(m.stand).z += L.away * YD;
      if (m.ground && L.away) m.body.position.y += ((m.ground[0].out + m.ground[1].out) / 2) * L.away * YD; // (up or down the slope he's backing along)
    }
    const k = m.k;
    const K = m.keys[k];
    if (!K) return;
    if (this.mood) {
      m.still = false;
      const M = this.mood;
      // walking takes all of him along, over the ground as it lies
      const gone = this.walked(M.t, _v[4]).multiplyScalar(YD).applyQuaternion(this.root.quaternion);
      const at = this.root.position;
      M.w = M.A.live && sw.stage === 'through' ? smooth(clamp01((M.t - M.A.ease[0]) / (M.A.ease[1] - M.A.ease[0]))) : 1;
      gone.multiplyScalar(M.w);
      // (upright on his own two feet, however he leaned at the ball)
      if (M.lean === undefined) M.lean = m.body.rotation.z;
      if (this.surface && gone.lengthSq() > 0) gone.y = this.surface(at.x + gone.x, at.z + gone.z) - this.surface(at.x, at.z);
      (M.gone ??= new THREE.Vector3()).copy(gone);
      if (M.w < 1) {
        // still on his way out of the swing
        this.mood = null;
        this.poseSwing(sw);
        this.mood = M;
        this.snap();
        M.from = this.lastT;
        if (M.w <= 0) return;
      }
      at.add(M.gone);
      m.body.rotation.z = M.lean * (1 - M.w);
      m.body.position.multiplyScalar(1 - M.w);
      this.root.updateMatrixWorld(true);
      this.mPose(k, K.addr);
      m.body.rotation.z = M.lean;
      return;
    }
    this.poseSwing(sw);
  }

  /** The swing itself, from the pad (or a replay): back, down, through. */
  poseSwing(sw) {
    const m = this.m;
    const k = m.k;
    const K = m.keys[k];
    const prac = this.life.swing;
    m.heelBig = sw.stage === 'down' || sw.stage === 'through' ? smooth(clamp01(((sw.topB ?? 1) - 0.45) / 0.4)) : 0;
    const tBack = (b) => atFrac(K.back, clamp01(b));
    // how much of the impact correction to apply (see calibrateModel)
    const fixW = sw.stage === 'down' ? smooth(clamp01((sw.d - 0.4) / 0.6)) : sw.stage === 'through' ? 1 - smooth(clamp01(sw.t / 0.15)) : 0;
    if (sw.stage === 'back') {
      if (prac) this.mPose(k, tBack(sw.b), prac.T, prac.w);
      else this.mPose(k, tBack(sw.b));
    } else if (sw.stage === 'down') {
      // A shorter backswing joins the real downswing further along it; the first part of the
      // downswing blends out of the backswing pose so nothing jumps.
      const top = clamp01(sw.topB ?? 1);
      const s0 = 1 - top;
      // (a replay runs on the captured swing's own clock: slow to start, quickest at the ball)
      const from = atFrac(K.down, s0);
      const tDown = sw.real && !this.putter ? from + (K.imp - from) * sw.d : atFrac(K.down, s0 + (1 - s0) * sw.d);
      const w = smooth(clamp01(sw.d / 0.35));
      this.mPose(k, tDown, tBack(top), 1 - w, fixW);
    } else if (sw.stage === 'through') {
      this.mPose(k, this.throughAt(sw.t, sw.topB ?? 1, sw.tD, sw.tap), 0, 0, sw.tap ? 1 : fixW);
    } else if (prac) this.mPose(k, K.addr, prac.T, prac.w);
    else this.mPose(k, K.addr);
  }

  /** Where in the captured swing he is, t seconds after impact, from how far back it went (topB) and how long it took to come down (tD). tap: a tap-in, stopped short. */
  throughAt(time, topB, tD, tap = false) {
    const m = this.m;
    const K = m.keys[m.k];
    // (a hand's width past the ball, well behind it all the way: it mustn't look hit twice)
    if (tap) return K.imp + (K.fin - K.imp) * 0.1 * (1 - (1 - clamp01(time / 0.3)) ** 2);
    const reach = Math.min(1, topB * 1.1);
    // the finish mirrors the backswing: a chip stops low, a full swing wraps right round
    const at = !this.putter && m.tour?.at;
    let far = (K.fin - K.imp) * (0.14 + 0.86 * Math.pow(reach, 1.5));
    if (at) {
      // a third back: the club stops about level; two thirds: the lead arm does
      const [lo, hi, f] = reach < 0.35 ? [at.P7 + 0.4 * (at.P8 - at.P7), at.P8, reach / 0.35] : reach < 0.7 ? [at.P8, at.P9, (reach - 0.35) / 0.35] : [at.P9, K.fin, (reach - 0.7) / 0.3];
      far = lo + (hi - lo) * f - K.imp;
    }
    // it carries on from impact at the speed it came down, then eases off into the finish
    const pow = this.putter ? 2.2 : 1.7;
    const speed = (K.imp - K.top) / Math.max(0.2, Math.min(0.42, tD || 0.25));
    const dur = this.putter ? 0.5 : Math.max(0.35, Math.min(1.25, (pow * far) / speed));
    const f = 1 - Math.pow(1 - clamp01(time / dur), pow);
    // a full finish is held, then the arms come down again as he watches it go
    const rest = !this.putter && reach > 0.75 ? smooth(clamp01((time - dur - 1) / 1.6)) * 1.3 : 0;
    return K.imp + far * f + rest;
  }

  /** Apply a swing state to the stand-in. */
  pose(sw) {
    if (this.m) return this.poseModel(sw);
    let arm = 0; // radians around the swing plane (+ = away from target)
    let turn = 0; // upper-body rotation (+ = turned away from target)
    let hinge = 0; // wrist cock: the club's extra angle to the arms (+ = set back)
    let look = 1; // how much the head stays looking at the ball (1) or turns with the body (0)
    let slide = 0; // hips towards the target (m)
    const P = this.putter;
    const fullArm = P ? 0.55 : 2.6; // arm rotation at a 100% backswing
    const fullHinge = P ? 0 : 1.6; // wrists fully set at the top
    const fullTurn = P ? 0 : 1.45;
    if (sw.stage === 'back') {
      const b = smooth(clamp01(sw.b / 1.12)) * 1.12;
      arm = fullArm * b;
      turn = fullTurn * Math.min(1, b);
      hinge = fullHinge * smooth(clamp01((sw.b - 0.12) / 0.6)) * Math.min(1, sw.b * 1.1);
      slide = -0.025 * Math.min(1, b);
    } else if (sw.stage === 'down') {
      const top = Math.min(1.12, sw.topB);
      const d = sw.d;
      // hips lead, arms follow, wrists hold their angle (lag) and release late
      slide = -0.025 + 0.085 * smooth(clamp01(d / 0.6));
      turn = fullTurn * Math.min(1, top) * (1 - Math.pow(d, 0.6)) - 0.2 * d;
      arm = fullArm * top * (1 - smooth(d) * 0.6 - 0.4 * d * d) * (1 - d * d * d);
      const topHinge = fullHinge * Math.min(1, top);
      hinge = topHinge * (1 - smooth(clamp01((d - 0.55) / 0.45)));
    } else if (sw.stage === 'through') {
      const dur = P ? 0.5 : Math.max(0.45, Math.min(1.0, 0.75 * Math.sqrt((sw.tD || 0.25) / 0.25)));
      const f = 1 - Math.pow(1 - clamp01(sw.t / dur), 2.2);
      const reach = Math.min(1, (sw.topB ?? 1) * 1.1);
      arm = -fullArm * 0.92 * reach * f;
      hinge = P ? 0 : -1.95 * reach * smooth(clamp01((f - 0.3) / 0.6)); // the club wraps round at the finish
      turn = -0.2 - (P ? 0 : 1.5 * reach * f);
      slide = P ? 0 : 0.06 + 0.03 * f;
      look = 1 - smooth(clamp01((sw.t - 0.1) / 0.4)); // eyes on the ball until it's gone, then up to watch it
    }
    const C = this.cheer;
    if (C?.up) {
      // his arms up and a couple of hops; or he hangs his head
      C.t += this.dt || 0;
      const k = smooth(clamp01(C.t / 0.45));
      arm += (C.up > 0 ? -2.3 - 0.35 * Math.sin(C.t * 9) - arm : -0.25 - arm) * k;
      turn *= 1 - k;
      hinge *= 1 - k;
    }
    if (this.body) this.body.position.y = C?.up > 0 ? Math.abs(Math.sin(C.t * 5.2)) * 0.16 * clamp01(C.t * 3) * clamp01(3.2 - C.t) * YD : 0;
    if (this.neck) this.neck.rotation.x = C?.up < 0 ? 0.5 * smooth(clamp01(C.t / 0.8)) : 0;
    this.upper.rotation.y = -turn;
    if (this.neck) this.neck.rotation.y = P ? 0 : turn * 0.6 * look; // the head stays quiet while the shoulders turn
    if (this.body) this.body.position.x = slide * YD;
    this.arms.quaternion.setFromAxisAngle(this.axis, arm);
    if (this.wrist) this.wrist.quaternion.setFromAxisAngle(this.axis, hinge);
  }

  /** Where his soles are on the ground, for the dark under them: each from heel to toe (x, z, x, z), and how near the ground (0–1). */
  soles(out, near) {
    const m = this.m;
    if (!m?.legs?.[0].toe0) return near.set(0, 0);
    m.legs.forEach((l, i) => {
      const [foot, toe] = [l.foot.getWorldPosition(_v[0]), l.toe.getWorldPosition(_v[1])];
      const [dx, dz] = [toe.x - foot.x, toe.z - foot.z];
      const up = Math.max(0, foot.y - toe.y - 0.09 * YD);
      out[i].set(foot.x - dx * 0.35, foot.z - dz * 0.35, toe.x + dx * 0.4, toe.z + dz * 0.4);
      const g = this.surface ? this.surface(toe.x, toe.z) : this.root.position.y;
      near.setComponent(i, Math.max(0, 1 - Math.max(0, toe.y - g - 0.05) * 9) * (1 - Math.min(0.5, up * 3)));
    });
  }

  /** Once a frame, before posing: resting = standing at address, waiting. */
  update(dt, resting = false) {
    this.dt = Math.min(dt, 0.1);
    if (this.mood) this.mood.t += this.dt;
    this.live(this.dt, resting);
  }
}
