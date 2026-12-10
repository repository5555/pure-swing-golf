// The golfer in the 3D shot view.
// A simple stand-in figure is used until the realistic Mixamo model is added
// (models/golfer.glb). Either way the pose is driven by the swing state from the pad:
//   { stage: 'address' }
//   { stage: 'back', b }            b = backswing amount (0 address → 1 full → ~1.1 overswing)
//   { stage: 'down', topB, d }      d = 0 at the top → 1 at impact
//   { stage: 'through', t, topB, tD }  seconds since impact, downswing time
import * as THREE from 'three';

const YD = 1.0936; // yards per metre
const smooth = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.max(0, Math.min(1, t));

export class Golfer {
  constructor() {
    this.root = new THREE.Group();
    this.isModel = false;
    this.club = null;
    this.buildStandIn();
  }

  /** Distance (yards) from the golfer's origin to the ball, along his facing direction. */
  get standOff() {
    return this.putter ? 0.75 : 1.05;
  }

  setClub(club) {
    this.putter = !!club.putter;
    this.clubLength = club.putter ? 0.95 : club.id === 'DR' ? 1.25 : club.id === '3W' ? 1.18 : 1.05;
    this.buildArms();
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
    // legs
    for (const side of [1, -1]) {
      const hip = V(0.11 * side, 0.9, -0.08);
      const knee = V(0.15 * side, 0.48, 0.02);
      const ankle = V(0.19 * side, 0.08, -0.02);
      body.add(between(cap(0.075, 0.3, pants), hip, knee));
      body.add(between(cap(0.06, 0.3, pants), knee, ankle));
      body.add(between(cap(0.045, 0.16, shoe), V(0.19 * side, 0.045, -0.08), V(0.22 * side, 0.045, 0.14)));
    }
    body.add(between(cap(0.11, 0.18, pants), V(-0.1, 0.92, -0.08), V(0.1, 0.92, -0.08)));

    // upper body turns around the spine
    this.upper = new THREE.Group();
    this.upper.position.set(0, 0.92, -0.08);
    body.add(this.upper);
    const neck = V(0, 0.48, 0.3);
    this.upper.add(between(cap(0.15, 0.32, shirt), V(0, 0.05, 0), neck));
    this.upper.add(between(cap(0.085, 0.3, shirt), V(-0.2, 0.44, 0.27), V(0.2, 0.44, 0.27)));
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 16), skin);
    head.position.set(0, 0.62, 0.42);
    head.castShadow = true;
    this.upper.add(head);
    const hat = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd9a443, roughness: 0.6 }));
    hat.position.set(0, 0.645, 0.41);
    hat.rotation.x = 0.5;
    hat.castShadow = true;
    this.upper.add(hat);

    // arms + club swing around a pivot between the shoulders
    this.pivot = new THREE.Group();
    this.pivot.position.set(0, 0.42, 0.3);
    this.upper.add(this.pivot);
    this.body = body;
    this.clubLength = 1.05;
    this.buildArms();
  }

  buildArms() {
    if (!this.pivot) return;
    this.pivot.clear();
    const { skin, shirt } = this.mats;
    // Direction from the pivot to the ball at address (in the body's metre space).
    const pivotWorld = new THREE.Vector3(0, 0.92 + 0.42, -0.08 + 0.3);
    const ball = new THREE.Vector3(0, 0.02, this.standOff / YD);
    const toBall = ball.clone().sub(pivotWorld);
    const total = toBall.length();
    const dir = toBall.normalize();
    const armLen = Math.min(0.62, total - this.clubLength * 0.6);
    this.armDir = dir;
    // swing-plane axis: perpendicular to the target line (+x) and the address direction
    this.axis = new THREE.Vector3(1, 0, 0).cross(dir).normalize();

    this.arms = new THREE.Group();
    this.pivot.add(this.arms);
    const hands = dir.clone().multiplyScalar(armLen);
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
    // club: grip at the hands, head at the ball
    const head = dir.clone().multiplyScalar(total);
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.007, 0.01, total - armLen, 8),
      new THREE.MeshStandardMaterial({ color: 0xcfd4d8, metalness: 0.9, roughness: 0.25 })
    );
    shaft.position.copy(hands).add(head).multiplyScalar(0.5);
    shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    shaft.castShadow = true;
    this.arms.add(shaft);
    const ch = new THREE.Mesh(
      this.putter ? new THREE.BoxGeometry(0.11, 0.025, 0.03) : new THREE.BoxGeometry(0.1, 0.045, 0.055),
      new THREE.MeshStandardMaterial({ color: 0x2a2e33, metalness: 0.8, roughness: 0.35 })
    );
    ch.position.copy(head).add(new THREE.Vector3(0, 0.01, 0.03));
    ch.castShadow = true;
    this.arms.add(ch);
  }

  /** Apply a swing state to the stand-in. */
  pose(sw) {
    let arm = 0; // radians around the swing plane (+ = away from target)
    let turn = 0; // upper-body rotation (+ = turned away from target)
    const full = this.putter ? 0.55 : 3.6; // arm rotation at a 100% backswing
    const fullTurn = this.putter ? 0 : 1.45;
    if (sw.stage === 'back') {
      const b = smooth(clamp01(sw.b / 1.12)) * 1.12;
      arm = full * b;
      turn = fullTurn * Math.min(1, b);
    } else if (sw.stage === 'down') {
      const top = Math.min(1.12, sw.topB);
      const d = sw.d * sw.d; // accelerate into the ball
      arm = full * top * (1 - d);
      turn = fullTurn * Math.min(1, top) * (1 - Math.pow(sw.d, 0.6)) - 0.2 * sw.d;
    } else if (sw.stage === 'through') {
      const dur = this.putter ? 0.5 : Math.max(0.45, Math.min(1.0, 0.75 * Math.sqrt((sw.tD || 0.25) / 0.25)));
      const f = 1 - Math.pow(1 - clamp01(sw.t / dur), 2.2);
      const reach = Math.min(1, (sw.topB ?? 1) * 1.1);
      arm = -full * 0.95 * reach * f;
      turn = -0.2 - (this.putter ? 0 : 1.5 * reach * f);
    }
    this.upper.rotation.y = -turn;
    this.arms.quaternion.setFromAxisAngle(this.axis, arm);
  }

  update() {}
}
