// The golfer in the 3D shot view.
// A motion-captured Mixamo character (models/golfer.glb, with the putt in golfer_putt.glb) is loaded
// in the background. A simple stand-in figure exists only as a fallback: it stays hidden while the model
// downloads (so phones don't flash an old-looking golfer first) and shows only if the model fails to
// load, or is still missing after a long wait on a very slow connection.
// Either way the pose is driven by the swing state from the pad:
//   { stage: 'address' }
//   { stage: 'back', b }            b = backswing amount (0 address → 1 full → ~1.1 overswing)
//   { stage: 'down', topB, d }      d = 0 at the top → 1 at impact
//   { stage: 'through', t, topB, tD }  seconds since impact, downswing time
import * as THREE from 'three';
import { clubHead3D } from './clubart.js';

const YD = 1.0936; // yards per metre

/** Take a club out of the scene, freeing the shaft and grip made for it (the head is kept, to use again). */
function freeClub(club) {
  club.removeFromParent();
  club.traverse((o) => {
    if (o.userData.own) o.geometry.dispose();
  });
}
const smooth = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.max(0, Math.min(1, t));

// Real club specs: length (inches) and lie angle (degrees, shaft to the ground at address).
// Longer, flatter clubs put the ball further from the feet: driver furthest, putter closest.
const CLUB_SPECS = {
  DR: { len: 45.5, lie: 57 },
  '3W': { len: 43, lie: 58 },
  '5I': { len: 38, lie: 61 },
  '7I': { len: 37, lie: 62.5 },
  '9I': { len: 36, lie: 64 },
  PW: { len: 35.5, lie: 64 },
  SW: { len: 35.25, lie: 64 },
  PT: { len: 34, lie: 70 },
};
const GRIP = 0.08; // metres of shaft inside the hands
const HANDS_Z = 0.4; // how far in front of the body the hands hang (m)
const HANDS_Z_PUTT = 0.32;

// Motion-capture clips: the times (s) of the address, the top of the backswing and the finish.
// Impact is found per club by sweeping the downswing for the moment the clubhead meets the ball.
const MODEL_DIR = new URL('../models/', import.meta.url);
const VER = new URL(import.meta.url).searchParams.get('v');
const CLIPS = {
  drive: { file: 'golfer.glb', addr: 0, top: 26 / 30, fin: 54 / 30, relax: 1.25, stand: 1 },
  putt: { file: 'golfer_putt.glb', addr: 9 / 30, top: 24 / 30, fin: 51 / 30, relax: 99, stand: 0.6 },
};
// Posture: the capture is quite hunched over the ball, so the spine is eased back towards upright
// (radians, about each bone's side-to-side axis) and the neck tips forward again to keep his eyes on the ball.
// It fades out after impact (from clip time 'relax'), so the finish stays as captured.
const POSTURE = [['Spine', 0.11], ['Spine1', 0.1], ['Spine2', 0.08], ['Neck', -0.12], ['Head', -0.1]];
const POSTURE_SIGN = -1;
const DRACO = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/';
/** Time at fraction f (0–1) of the way along a sampled path (by distance the hands travel). */
const atFrac = (tab, f) => {
  const { ts, ls } = tab;
  let i = 1;
  while (i < ls.length - 1 && ls[i] < f) i++;
  const k = clamp01((f - ls[i - 1]) / (ls[i] - ls[i - 1] || 1));
  return ts[i - 1] + (ts[i] - ts[i - 1]) * k;
};

export class Golfer {
  constructor() {
    this.root = new THREE.Group();
    this.isModel = false;
    this.club = null;
    this.buildStandIn();
    this.body.visible = false;
    this.fallback = setTimeout(() => this.showStandIn(), 15000);
    this.loadModel();
  }

  showStandIn() {
    if (!this.isModel && this.body) this.body.visible = true;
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
  }

  setClub(club) {
    this.clubDef = club;
    this.putter = !!club.putter;
    this.wood = club.id === 'DR' || club.id === '3W';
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
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0075, 0.0045, shaftLen + GRIP, 10),
      new THREE.MeshStandardMaterial({ color: 0xcfd4d8, metalness: 0.9, roughness: 0.25, envMap: this.envMap || null })
    );
    shaft.position.copy(gripEnd).add(hosel).multiplyScalar(0.5);
    shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), shaftDir.clone().negate());
    shaft.castShadow = true;
    shaft.userData.own = true;
    club.add(shaft);
    // rubber grip
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.0115, 0.0095, 0.26, 10), new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.8 }));
    grip.position.copy(shaftDir).multiplyScalar(0.13 - GRIP);
    grip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), shaftDir.clone().negate());
    grip.castShadow = true;
    grip.userData.own = true;
    club.add(grip);
    // marks where the clubhead meets the ball, for finding impact in the motion capture
    const head = new THREE.Object3D();
    head.position.copy(toBall);
    club.add(head);
    club.userData.head = head;
    return club;
  }

  // ── Motion-captured model ──

  async loadModel() {
    try {
      const [{ GLTFLoader }, { DRACOLoader }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/loaders/DRACOLoader.js')]);
      const draco = new DRACOLoader().setDecoderPath(DRACO);
      const loader = new GLTFLoader().setDRACOLoader(draco);
      const url = (f) => new URL(f + (VER ? `?v=${VER}` : ''), MODEL_DIR).href;
      const [main, putt] = await Promise.all([loader.loadAsync(url(CLIPS.drive.file)), loader.loadAsync(url(CLIPS.putt.file))]);
      draco.dispose();
      this.useModel(main.scene, { drive: main.animations[0], putt: putt.animations[0] });
    } catch (e) {
      console.warn('Golfer model not loaded; using the stand-in.', e);
      this.showStandIn();
    }
  }

  useModel(scene, clips) {
    const body = new THREE.Group(); // body space in metres, like the stand-in's
    body.scale.setScalar(YD);
    const holder = new THREE.Group();
    holder.rotation.y = Math.PI / 2; // the capture faces -x with the target at +z; turn it to face +z, target +x
    holder.add(scene);
    body.add(holder);
    scene.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.frustumCulled = false; // the skinned mesh moves well outside its rest-pose bounds
      for (const m of [].concat(o.material)) {
        if (this.envMap) {
          m.envMap = this.envMap;
          m.envMapIntensity = 0.6;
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
      body, holder, mixer, acts, k: 'drive', keys: {},
      lh: bone('LeftHand'), rh: bone('RightHand'), lg: bone('LeftHandMiddle1'), rg: bone('RightHandMiddle1'),
      post: POSTURE.map(([n, a]) => ({ bone: bone(n), a })).filter((b) => b.bone),
      qx: new THREE.Quaternion(),
      xAxis: new THREE.Vector3(1, 0, 0),
    };
    this.root.add(body);
    this.body.visible = false;
    clearTimeout(this.fallback);
    this.isModel = true;
    if (this.clubDef) this.calibrateModel();
    else this.mPose('drive', 0);
  }

  /** Pose the model at time t of clip k, optionally blended with time t2 of the same clip (weight w2). */
  mPose(k, t, t2 = 0, w2 = 0) {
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
    m.mixer.update(0);
    // stand him up a little (see POSTURE)
    const C = CLIPS[k];
    const w = C.stand * (1 - smooth(clamp01((t - C.relax) / 0.35)));
    for (const p of m.post) {
      p.base = (p.base || new THREE.Quaternion()).copy(p.bone.quaternion);
      if (w > 0) p.bone.quaternion.multiply(m.qx.setFromAxisAngle(m.xAxis, POSTURE_SIGN * p.a * w));
    }
  }

  /** Fit the club to the model's hands at address, place the ball, and map out the swing. */
  calibrateModel() {
    const m = this.m;
    const k = this.putter ? 'putt' : 'drive';
    const K = CLIPS[k];
    m.k = k;
    if (m.club) freeClub(m.club);
    m.holder.position.set(0, 0, 0);
    this.mPose(k, K.addr);
    const local = (o) => {
      this.root.updateMatrixWorld(true);
      return m.body.worldToLocal(o.getWorldPosition(new THREE.Vector3()));
    };
    const grip = () => local(m.lh).lerp(local(m.lg), 0.55).add(local(m.rh).lerp(local(m.rg), 0.55)).multiplyScalar(0.5);
    let g = grip();
    m.holder.position.x = -g.x; // hands (and so the ball) on the golfer's centre line
    g = grip();
    // the shaft runs from the hands down and out to the ball on the ground
    const spec = CLUB_SPECS[this.clubDef?.id] || CLUB_SPECS['7I'];
    const shaft = spec.len * 0.0254 - GRIP;
    const ballY = 0.02;
    const dy = g.y - ballY;
    const out = Math.sqrt(Math.max(0.01, shaft * shaft - dy * dy));
    this.handsPos = g.clone();
    this.ballPos = new THREE.Vector3(g.x, ballY, g.z + out);
    this.ballZ = this.ballPos.z;
    const club = this.makeClub(this.ballPos.clone().sub(g));
    club.position.copy(g);
    m.body.add(club);
    this.root.updateMatrixWorld(true);
    m.lh.attach(club); // the club now moves with the lead hand
    m.club = club;
    // impact: the moment in the downswing the clubhead is nearest the ball
    let best = Infinity;
    let imp = K.top;
    for (let t = K.top; t <= K.fin; t += 1 / 120) {
      this.mPose(k, t);
      const d = local(club.userData.head).distanceTo(this.ballPos);
      if (d < best) {
        best = d;
        imp = t;
      }
    }
    // how far the hands have travelled, so the pad's backswing amount maps onto the motion evenly
    const path = (t0, t1) => {
      const ts = [];
      const ls = [];
      let L = 0;
      let prev = null;
      for (let i = 0; i <= 40; i++) {
        const t = t0 + ((t1 - t0) * i) / 40;
        this.mPose(k, t);
        const p = local(m.lh);
        if (prev) L += p.distanceTo(prev);
        prev = p;
        ts.push(t);
        ls.push(L);
      }
      return { ts, ls: ls.map((l) => l / (L || 1)) };
    };
    m.keys[k] = { ...K, imp, miss: best, back: path(K.addr, K.top), down: path(K.top, imp) };
    // The captured hands at impact aren't exactly where they were at address, so the head would pass a
    // few cm from the ball. Find the small turn of the club in the hands that puts it on the ball, and
    // blend that in through impact only.
    this.mPose(k, imp);
    this.root.updateMatrixWorld(true);
    const inv = m.lh.matrixWorld.clone().invert();
    const a = club.userData.head.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv).sub(club.position).normalize();
    const b = m.body.localToWorld(this.ballPos.clone()).applyMatrix4(inv).sub(club.position).normalize();
    m.fix = new THREE.Quaternion().setFromUnitVectors(a, b);
    m.q0 = club.quaternion.clone();
    m.p0 = club.position.clone();
    m.qTmp = new THREE.Quaternion();
    // ...and the few cm the hands are higher or lower than at address: slide the club that far in the grip
    club.quaternion.premultiply(m.fix);
    this.root.updateMatrixWorld(true);
    const headNow = club.userData.head.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
    m.slide = m.body.localToWorld(this.ballPos.clone()).applyMatrix4(inv).sub(headNow);
    club.quaternion.copy(m.q0);
    this.mPose(k, K.addr);
  }

  /** Drive the motion capture from the swing state. */
  poseModel(sw) {
    const m = this.m;
    const k = m.k;
    const K = m.keys[k];
    if (!K) return;
    const tBack = (b) => atFrac(K.back, clamp01(b));
    // how much of the impact correction to apply (see calibrateModel)
    const fixW = sw.stage === 'down' ? smooth(clamp01((sw.d - 0.4) / 0.6)) : sw.stage === 'through' ? 1 - smooth(clamp01(sw.t / 0.15)) : 0;
    m.club.quaternion.multiplyQuaternions(m.qTmp.identity().slerp(m.fix, fixW), m.q0);
    m.club.position.copy(m.p0).addScaledVector(m.slide, fixW);
    if (sw.stage === 'back') {
      this.mPose(k, tBack(sw.b));
    } else if (sw.stage === 'down') {
      // A shorter backswing joins the real downswing further along it; the first part of the
      // downswing blends out of the backswing pose so nothing jumps.
      const top = clamp01(sw.topB ?? 1);
      const s0 = 1 - top;
      const tDown = atFrac(K.down, s0 + (1 - s0) * sw.d);
      const w = smooth(clamp01(sw.d / 0.35));
      this.mPose(k, tDown, tBack(top), 1 - w);
    } else if (sw.stage === 'through') {
      const dur = this.putter ? 0.5 : Math.max(0.45, Math.min(1.0, 0.75 * Math.sqrt((sw.tD || 0.25) / 0.25)));
      const f = 1 - Math.pow(1 - clamp01(sw.t / dur), 2.2);
      const reach = Math.min(1, (sw.topB ?? 1) * 1.1);
      // the finish mirrors the backswing: a chip stops low, a full swing wraps right round
      this.mPose(k, K.imp + (K.fin - K.imp) * f * (0.14 + 0.86 * Math.pow(reach, 1.5)));
    } else {
      this.mPose(k, K.addr);
    }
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
    this.upper.rotation.y = -turn;
    if (this.neck) this.neck.rotation.y = P ? 0 : turn * 0.6 * look; // the head stays quiet while the shoulders turn
    if (this.body) this.body.position.x = slide * YD;
    this.arms.quaternion.setFromAxisAngle(this.axis, arm);
    if (this.wrist) this.wrist.quaternion.setFromAxisAngle(this.axis, hinge);
  }

  update() {}
}
