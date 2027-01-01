// His build. One body, reshaped when he's put together: each point of him and his clothes is moved by what it
// belongs to (trunk, an arm, a leg), so skin, shirt, belt and trousers all stay in their layers, and his shoulder
// joints move out with his shoulders, so the swing is fitted to the frame he has. It costs nothing once done.
import * as THREE from 'three';

// All sizes are against the body as modelled. Heights (m) the trunk's widths are given at:
const AT = [0.86, 0.93, 1.0, 1.07, 1.15, 1.23, 1.31, 1.4, 1.49, 1.56, 1.63];
//           hip        belt       waist       ribs  chest      shoulder    neck
/**
 * wide, deep: the trunk's width and depth at those heights; out, rise: how much further out and higher each shoulder joint is (m): squarer, not sloping;
 * arm: [upper, fore] thickness; leg: [thigh, knee, calf] of the trousers; belly: how far his front comes forward (m);
 * jaw: width of the lower face. lb: about what he'd weigh at six foot (a slider could run between these: see mix).
 */
export const BUILDS = {
  Slim: { lb: 155, out: 0.012, rise: 0.012, wide: [0.89, 0.86, 0.81, 0.79, 0.82, 0.88, 0.95, 1.01, 1.04, 0.97, 0.95], deep: [0.9, 0.88, 0.84, 0.81, 0.82, 0.86, 0.9, 0.93, 0.95, 0.94, 0.94], arm: [0.9, 0.93], leg: [0.86, 0.84, 0.8], belly: 0, jaw: 0.985 },
  Athletic: { lb: 180, out: 0.032, rise: 0.026, wide: [0.92, 0.87, 0.81, 0.81, 0.87, 0.99, 1.1, 1.15, 1.16, 1.07, 1.02], deep: [0.95, 0.93, 0.89, 0.87, 0.9, 0.98, 1.04, 1.05, 1.03, 1.0, 1.0], arm: [1.13, 1.06], leg: [0.92, 0.88, 0.84], belly: 0, jaw: 1 },
  Muscular: { lb: 205, out: 0.056, rise: 0.036, wide: [0.93, 0.87, 0.82, 0.83, 0.93, 1.1, 1.24, 1.29, 1.29, 1.24, 1.15], deep: [0.98, 0.94, 0.9, 0.9, 0.98, 1.11, 1.19, 1.18, 1.12, 1.1, 1.1], arm: [1.38, 1.22], leg: [1.0, 0.94, 0.89], belly: 0, jaw: 1.015 },
  Heavier: { lb: 230, out: 0.03, rise: 0.02, wide: [1.07, 1.08, 1.1, 1.11, 1.13, 1.15, 1.16, 1.16, 1.14, 1.16, 1.13], deep: [1.07, 1.07, 1.08, 1.12, 1.15, 1.13, 1.1, 1.07, 1.05, 1.12, 1.12], arm: [1.2, 1.1], leg: [1.1, 1.03, 0.97], belly: 0.07, jaw: 1.045 },
};
// …and Version 3's, against his own body, which is slight as it comes (and he's a little shorter)
const BUILDS3 = {
  Slim: { lb: 150, out: 0, rise: 0, wide: Array(11).fill(1), deep: Array(11).fill(1), arm: [1, 1], leg: [1, 1, 1], belly: 0, jaw: 1 },
  Athletic: { lb: 170, out: 0.02, rise: 0.008, wide: [1.02, 1.02, 1.03, 1.05, 1.08, 1.11, 1.13, 1.13, 1.1, 1.06, 1.03], deep: [1.03, 1.03, 1.04, 1.05, 1.07, 1.09, 1.1, 1.08, 1.05, 1.04, 1.03], arm: [1.2, 1.12], leg: [1.06, 1.04, 1.03], belly: 0, jaw: 1 },
  Muscular: { lb: 190, out: 0.042, rise: 0.016, wide: [1.04, 1.03, 1.05, 1.1, 1.17, 1.24, 1.28, 1.27, 1.22, 1.2, 1.12], deep: [1.06, 1.05, 1.06, 1.09, 1.15, 1.21, 1.23, 1.19, 1.12, 1.12, 1.1], arm: [1.45, 1.28], leg: [1.14, 1.1, 1.06], belly: 0, jaw: 1.015 },
  Heavier: { lb: 215, out: 0.028, rise: 0.008, wide: [1.16, 1.2, 1.24, 1.26, 1.26, 1.24, 1.22, 1.19, 1.15, 1.16, 1.12], deep: [1.15, 1.18, 1.22, 1.26, 1.26, 1.22, 1.17, 1.12, 1.07, 1.12, 1.1], arm: [1.3, 1.15], leg: [1.18, 1.1, 1.06], belly: 0.05, jaw: 1.045 },
};
// …and his back: modelled hollow at the waist and round at the shoulder blades, which made a hump of it as soon as he bent over a
// ball. Height (m) and how far it's brought in (+) or let out (−) there (m), so it runs straight from his belt to his collar.
const BACK4 = [[1.0, 0], [1.04, 0], [1.08, -0.012], [1.12, -0.02], [1.16, -0.019], [1.2, -0.003], [1.24, 0.003], [1.28, 0.022], [1.32, 0.022], [1.36, 0.02], [1.4, 0.013], [1.44, 0.01], [1.48, 0.005], [1.53, 0]];
// His trousers were cut too close behind: they hang from the seat now. Height (m) and how far they're let out at the back (m), all over and
// down the middle.
const SEAT = [[0.62, 0], [0.68, 0.005], [0.73, 0.011], [0.78, 0.019], [0.805, 0.026], [0.83, 0.028], [0.855, 0.02], [0.88, 0.011], [0.905, 0.006], [0.945, 0.002], [0.97, 0]];
const SEAM = [[0.75, 0], [0.78, 0.008], [0.805, 0.016], [0.83, 0.018], [0.855, 0.014], [0.88, 0.006], [0.91, 0.002], [0.95, 0]];
/** …and his shoes were modelled a few sizes too big: across, up and along, against as they come. */
const SHOE = new THREE.Vector3(0.8, 0.92, 0.72);
/** Whose body it is: his builds; tall: his height against Version 2's (what the heights here are for); tPose: modelled with his arms straight out. */
export const BODIES = { real: { builds: BUILDS, tall: 1, tPose: false }, brian: { builds: BUILDS3, tall: 0.951, tPose: true, back: BACK4 } };
export const USUAL = 'Athletic';

const near = (v, at, by) => Math.exp(-(((v - at) / by) ** 2));
/** A point of his head moved to where it is on that face. (Heights and depths as Version 4's is modelled: eyes at 1.648, chin 1.53, nose 0.15 out.) */
function featured(F, p, out) {
  const { x, y, z } = p;
  const head = smooth((y - 1.515) / 0.035);
  const front = smooth((z - 0.03) / 0.06);
  const ax = Math.abs(x);
  const s = Math.sign(x);
  let k = 1 + (F.wide || 0) * head;
  k += (F.jaw || 0) * near(y, 1.56, 0.034) * head + (F.cheek || 0) * near(y, 1.612, 0.026) * smooth((z + 0.02) / 0.05);
  const nose = near(y, 1.62, 0.022) * smooth((z - 0.112) / 0.02) * (1 - smooth((ax - 0.012) / 0.014));
  k += (F.noseWide || 0) * nose + (F.mouth || 0) * near(y, 1.575, 0.013) * front * (1 - smooth((ax - 0.03) / 0.02));
  out.x += x * (k - 1);
  out.x += s * ((F.eyes || 0) * near(y, 1.65, 0.012) * front * smooth(ax / 0.02) + (F.ears || 0) * near(y, 1.645, 0.035) * smooth((ax - 0.07) / 0.014) * (1 - smooth((z - 0.03) / 0.03)));
  // (up from the collar to the eyes it's stretched, or shortened; above them it stays put, or his hat wouldn't fit)
  const low = Math.min(0, y - 1.64);
  out.y += low * (F.long || 0) * smooth((y - 1.49) / 0.045) * smooth((z + 0.07) / 0.08);
  const chin = near(y, 1.54, 0.02) * front * (1 - smooth((ax - 0.018) / 0.03));
  out.z += (F.chin || 0) * chin;
  out.y -= Math.max(0, F.chin || 0) * 0.5 * chin;
  out.z += (F.nose || 0) * (near(y, 1.62, 0.02) + 0.45 * near(y, 1.648, 0.016)) * smooth((z - 0.11) / 0.028) * (1 - smooth((ax - 0.006) / 0.016));
  out.y -= (F.noseLow || 0) * nose;
  out.z += (F.brow || 0) * near(y, 1.677, 0.011) * front * (1 - smooth((ax - 0.045) / 0.025));
  out.z += (F.lips || 0) * near(y, 1.575, 0.01) * front * (1 - smooth((ax - 0.02) / 0.018));
  return out;
}

/** Part of the way (k) from one build to another. */
export function mix(a, b, k) {
  const m = (x, y) => (Array.isArray(x) ? x.map((v, i) => m(v, y[i])) : x + (y - x) * k);
  return Object.fromEntries(Object.keys(a).map((n) => [n, m(a[n], b[n])]));
}

const smooth = (t) => (t = Math.max(0, Math.min(1, t))) * t * (3 - 2 * t);
/** A value given at heights AT, smoothly in between. */
function along(list, y) {
  if (y <= AT[0]) return list[0];
  for (let i = 1; i < AT.length; i++) if (y < AT[i]) return list[i - 1] + (list[i] - list[i - 1]) * smooth((y - AT[i - 1]) / (AT[i] - AT[i - 1]));
  return list[list.length - 1];
}
/** [[height, value], …] read off at a height. */
function table(list, y) {
  if (y <= list[0][0]) return list[0][1];
  for (let i = 1; i < list.length; i++) if (y < list[i][0]) return list[i - 1][1] + (list[i][1] - list[i - 1][1]) * ((y - list[i - 1][0]) / (list[i][0] - list[i - 1][0]));
  return list[list.length - 1][1];
}
/** Where the middle of him is, front to back, at a height. */
const middle = (y) => 0.027 - 0.04 * smooth((y - 1.3) / 0.25);

export class Physique {
  /** clips: the captured swings (they carry the bones' lengths as well, so the shoulders are moved in them too). */
  constructor(scene, clips, body = BODIES.real) {
    this.body = body;
    this.meshes = [];
    scene.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      const { position: p, normal: n } = o.geometry.attributes;
      this.meshes.push({ o, p0: p.array.slice(), n0: n?.array.slice() });
    });
    const { skeleton } = this.meshes[0].o;
    this.skeleton = skeleton;
    this.inv0 = skeleton.boneInverses.map((m) => m.clone());
    const index = (n) => skeleton.bones.findIndex((b) => b.name === 'mixamorig' + n);
    const rest = (n) => new THREE.Vector3().setFromMatrixPosition(this.inv0[index(n)].clone().invert());
    const under = (n) => {
      const out = [];
      skeleton.bones[index(n)].traverse((b) => out.push(skeleton.bones.indexOf(b)));
      return out.filter((i) => i >= 0);
    };
    let floor = Infinity; // (the undersides of his shoes)
    for (const { o, p0 } of this.meshes) if (o.material.name === 'bits' || o.material.name === 'shoes' || o.material.name === 'soles') for (let i = 1; i < p0.length; i += 3) floor = Math.min(floor, p0[i]);
    this.sides = ['Left', 'Right'].map((S) => {
      const [clav, up, fore, hand] = ['Shoulder', 'Arm', 'ForeArm', 'Hand'].map((n) => rest(S + n));
      const bone = skeleton.bones[index(S + 'Arm')];
      // (the shoe's made smaller about a spot on the ground under his ankle; the joint his toes bend at moves with it)
      const heel = rest(S + 'Foot').setY(floor);
      const iToe = index(S + 'ToeBase');
      const toe = skeleton.bones[iToe];
      const by = rest(S + 'ToeBase').sub(heel).multiply(SHOE).add(heel).sub(rest(S + 'ToeBase'));
      const inFoot = by.clone().applyMatrix3(new THREE.Matrix3().setFromMatrix4(this.inv0[index(S + 'Foot')]));
      toe.position.add(inFoot);
      for (const c of clips) for (const t of c.tracks) if (t.name === `${toe.name}.position`) for (let i = 0; i < t.values.length; i++) t.values[i] += inFoot.getComponent(i % 3);
      skeleton.boneInverses[iToe].multiply(_m.makeTranslation(-by.x, -by.y, -by.z));
      const toClav = new THREE.Matrix3().setFromMatrix4(this.inv0[index(S + 'Shoulder')]); // body → the collarbone's own axes
      return {
        arm: new Set(under(S + 'Arm')), leg: new Set([index(S + 'UpLeg'), index(S + 'Leg')]), still: new Set(under(S + 'Foot')),
        up, fore, hand, hip: rest(S + 'UpLeg'), knee: rest(S + 'Leg'), foot: rest(S + 'Foot'),
        heel, short: inFoot.negate(), level: -by.y, // (short: from where his toes bend now to where they did, in the foot's own axes)
        toClav, away: up.clone().sub(clav).normalize(), move: new THREE.Vector3(), bone, at0: bone.position.clone(),
        tracks: clips.flatMap((c) => c.tracks.filter((t) => t.name === `${bone.name}.position`)).map((t) => ({ t, v0: t.values.slice() })),
      };
    });
  }

  /** Move a point about the line a→b (or on past its ends) to k times as far from it. */
  static girth(p, a, b, k) {
    const ab = _ab.copy(b).sub(a);
    const c = _c.copy(p).sub(a);
    const on = ab.multiplyScalar(c.dot(ab) / ab.lengthSq()).add(a);
    return p.sub(on).multiplyScalar(k).add(on);
  }

  shape(B, p, w, out) {
    // the trunk
    const { x, z } = p;
    const { tall, tPose } = this.body;
    const y = p.y / tall;
    out.set(x * along(B.wide, y), p.y, z);
    const mid = middle(y);
    out.z = mid + (z - mid) * along(B.deep, y);
    out.y += B.rise * smooth((Math.abs(x) - 0.05) / 0.11) * smooth((y - 1.33) / 0.1); // (the top of his shoulders and back)
    if (this.body.back && z < mid) out.z += table(this.body.back, p.y) * smooth((mid - z) / 0.09) * (1 - smooth((Math.abs(x) - 0.13) / 0.09));
    if (B.belly && z > mid) {
      const front = smooth((z - mid) / 0.12);
      out.z += B.belly * Math.exp(-(((y - 1.08) / (y > 1.08 ? 0.13 : 0.075)) ** 2)) * front * Math.max(0, 1 - (x / 0.24) ** 2);
    }
    // the face, only at the jaw and below
    if (y > 1.6) {
      const f = 1 - smooth((y - 1.6) / 0.05); // (the neck, up to where the head starts)
      const j = 1 + (B.jaw - 1) * smooth((y - 1.62) / 0.04) * (1 - smooth((y - 1.72) / 0.07));
      out.x = (x + (out.x - x) * f) * j;
      out.z = z + (out.z - z) * f;
    }
    if (this.face && p.y > 1.49) featured(this.face, p, out);
    out.multiplyScalar(w.trunk);
    if (w.still > 0) {
      if (w.shoe) out.addScaledVector(_p.copy(p).sub(this.sides[x > 0 ? 0 : 1].heel).multiply(SHOE).add(this.sides[x > 0 ? 0 : 1].heel), w.still);
      else out.addScaledVector(p, w.still);
    }
    this.sides.forEach((s, i) => {
      if (w.arm[i] > 0) {
        const q = _p.copy(p);
        // 0 at the shoulder, 1 at the elbow; and on to the wrist
        const down = smooth(tPose ? (Math.abs(x) - Math.abs(s.up.x)) / Math.abs(s.fore.x - s.up.x) : (s.up.y - y) / (s.up.y - s.fore.y));
        const toHand = smooth(tPose ? (Math.abs(x) - Math.abs(s.fore.x)) / Math.abs(s.hand.x - s.fore.x) : (s.fore.y - y) / (s.fore.y - s.hand.y));
        // (a touch slimmer inside his sleeves, so his arm never shows through them when it's raised)
        const inside = w.skin ? 1 - 0.24 * (1 - smooth((down - 0.52) / 0.24)) : 1;
        if (toHand <= 0) Physique.girth(q, s.up, s.fore, (1 + (B.arm[0] - 1) * (1 - 0.3 * down)) * inside);
        else Physique.girth(q, s.fore, s.hand, 1 + (B.arm[0] - 1) * 0.7 * (1 - toHand) + (B.arm[1] - 1) * toHand * (1 - smooth((toHand - 0.6) / 0.4)));
        out.addScaledVector(q.add(s.move), w.arm[i]);
      }
      if (w.leg[i] > 0) {
        const q = _p.copy(p);
        const low = smooth((s.knee.y - p.y) / 0.2); // 0 at the knee, 1 at the calf
        const high = smooth((p.y - s.knee.y) / 0.25);
        let k = p.y > s.knee.y ? B.leg[1] + (B.leg[0] - B.leg[1]) * high : B.leg[1] + (B.leg[2] - B.leg[1]) * low;
        k += (1 - k) * (1 - smooth((p.y - 0.1) / 0.13)) * 0.75; // the cuffs keep nearly their width, to clear his shoes
        Physique.girth(q, p.y > s.knee.y ? s.hip : s.knee, p.y > s.knee.y ? s.knee : s.foot, k);
        out.addScaledVector(q, w.leg[i]);
      }
    });
    if (w.slacks) out.y -= 0.014 * (1 - smooth((p.y - 0.07) / 0.2)); // (his cuffs come down to meet them)
    if (w.slacks && z < mid) {
      const h = y * 0.951;
      const back = smooth((mid - z) / 0.05) * (1 - smooth((Math.abs(x) - 0.1) / 0.075));
      out.z -= (table(SEAT, h) + table(SEAM, h) * Math.exp(-((x / 0.04) ** 2))) * back;
    }
    return out;
  }

  /** Give him this build. The swing has to be fitted to him again afterwards. */
  apply(B, face = null) {
    this.face = this.body.back ? face : null; // (only Version 4's head is laid out as those are)
    for (const s of this.sides) {
      s.move.copy(s.away).multiplyScalar(B.out).y += B.rise;
      const d = _c.copy(s.move).applyMatrix3(s.toClav).toArray();
      for (const { t, v0 } of s.tracks) v0.forEach((v, i) => (t.values[i] = v + d[i % 3]));
      s.bone.position.copy(s.at0).add(_c);
      const back = _m.makeTranslation(-s.move.x, -s.move.y, -s.move.z);
      for (const i of s.arm) this.skeleton.boneInverses[i].copy(this.inv0[i]).multiply(back);
    }
    const w = { skin: false, slacks: false, shoe: false, trunk: 1, still: 0, arm: [0, 0], leg: [0, 0] };
    const [p, n, a, x, y, z] = Array.from({ length: 6 }, () => new THREE.Vector3());
    const E = 0.002;
    for (const { o, p0, n0 } of this.meshes) {
      w.skin = o.material.name === 'skin';
      w.slacks = o.material.name === 'slacks';
      w.shoe = !w.slacks && !w.skin;
      const { position: P, normal: N, skinIndex: I, skinWeight: W } = o.geometry.attributes;
      for (let i = 0; i < P.count; i++) {
        w.trunk = w.still = w.arm[0] = w.arm[1] = w.leg[0] = w.leg[1] = 0;
        let sum = 0;
        for (let k = 0; k < 4; k++) {
          const v = W.getComponent(i, k);
          if (!v) continue;
          const b = I.getComponent(i, k);
          sum += v;
          const s = this.sides.findIndex((q) => q.arm.has(b) || q.leg.has(b) || q.still.has(b));
          if (s < 0) w.trunk += v;
          else if (this.sides[s].arm.has(b)) w.arm[s] += v;
          else if (this.sides[s].leg.has(b)) w.leg[s] += v;
          else w.still += v;
        }
        if (!sum) continue;
        w.trunk /= sum;
        w.still /= sum;
        for (const l of [w.arm, w.leg]) for (const k of [0, 1]) l[k] /= sum;
        p.fromArray(p0, i * 3);
        this.shape(B, p, w, a);
        P.setXYZ(i, a.x, a.y, a.z);
        if (!n0) continue;
        // the surface has turned a little: work out how from where its neighbours would go
        n.fromArray(n0, i * 3);
        this.shape(B, _e.copy(p).setX(p.x + E), w, x).sub(a);
        this.shape(B, _e.copy(p).setY(p.y + E), w, y).sub(a);
        this.shape(B, _e.copy(p).setZ(p.z + E), w, z).sub(a);
        const X = _n.crossVectors(y, z).multiplyScalar(n.x);
        X.addScaledVector(_c.crossVectors(z, x), n.y).addScaledVector(_c.crossVectors(x, y), n.z).normalize();
        N.setXYZ(i, X.x, X.y, X.z);
      }
      P.needsUpdate = true;
      if (N) N.needsUpdate = true;
    }
  }
}
const [_p, _ab, _c, _e, _n] = Array.from({ length: 5 }, () => new THREE.Vector3());
const _m = new THREE.Matrix4();
