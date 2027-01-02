// The mark a ball makes coming down on a green. How steeply it came in, how fast and with how much backspin decides what it is: a shallow dent for a low
// runner; a round crater with its rim pushed up for a high one; and for one that's really spinning, a hole with the turf torn up in a flap at the
// front of it. Built as a little piece of ground laid over the green; mended, it's only a bruise.
import * as THREE from 'three';
import { mulberry32 } from './util.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/**
 * What sort of mark: down, along: how fast it was falling and going forwards as it hit (m/s); spin: how fast its skin was going backwards (m/s).
 * { r: how big (yd), deep (0–1), lip: how much is pushed up (0–1), flap: how much is torn up (0–1) }, or null if it hardly left one.
 */
export function markOf(down, along, spin) {
  const hard = clamp((down - 6) / 20, 0, 1);
  if (hard < 0.12) return null;
  const steep = clamp(Math.atan2(down, Math.max(along, 0.5)) / 1.1, 0, 1);
  const grip = clamp((spin - 8) / 11, 0, 1);
  const deep = clamp(hard * (0.35 + 0.65 * steep) * (0.85 + 0.3 * grip), 0.12, 1);
  return { r: 0.021 + 0.019 * deep, deep, lip: clamp(deep * (0.35 + 0.9 * grip), 0, 1), flap: grip > 0.3 && deep > 0.4 ? clamp((grip - 0.3) * 1.3 * (0.5 + deep), 0, 1) : 0 };
}

const mat = (side) => new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, side, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
let skins = null;
/** What they're made of (to have the graphics card ready for the first). */
export const markSkins = () => (skins ||= [mat(THREE.FrontSide), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })]);

export class PitchMark {
  /** at: where (x, z); way: the way the ball was going (x, z, one long); hAt: the ground; green: what colour it is there. */
  constructor(M, at, way, hAt, green = '#86c65c') {
    markSkins();
    this.M = M;
    this.at = at;
    this.t = 0; // how mended, 0 to 1
    const rnd = mulberry32(Math.floor(at.x * 977 + at.z * 131));
    const grass = new THREE.Color(green);
    const soil = new THREE.Color('#4a3320');
    const pale = grass.clone().lerp(new THREE.Color('#e8e2a8'), 0.35);
    this.group = new THREE.Group();
    this.group.position.set(at.x, hAt(at.x, at.z), at.z);
    // the ground itself: rings out from the middle
    const RINGS = [0, 0.3, 0.55, 0.78, 0.95, 1.12, 1.4, 1.85, 2.5];
    const N = 28;
    const { r: R, deep, lip, flap } = M;
    const wob = Array.from({ length: N }, () => 1 + (rnd() - 0.5) * 0.2);
    // (what it would be like if it were really dug out: what's lit and what's in shade goes by this)
    const real = (k, f) => (k < 1 ? -deep * 0.9 * (1 - k * k) : 0) + lip * 0.75 * Math.exp(-(((k - 1.14) / 0.2) ** 2)) * (0.35 + 0.65 * Math.max(0, f)) * (flap && f > 0.55 ? 0.4 : 1);
    const pos = [];
    const nor = [];
    const col = [];
    const idx = [];
    const c = new THREE.Color();
    RINGS.forEach((k, i) => {
      for (let j = 0; j < N; j++) {
        const a = (j / N) * 6.28319;
        const f = Math.cos(a); // (1: straight ahead of it)
        const q = k * R * wob[j] * (k > 1.5 ? 1 : 1 + 0.12 * Math.abs(f));
        const [u, v] = [Math.cos(a) * q, Math.sin(a) * q];
        const [x, z] = [way.x * u - way.z * v, way.z * u + way.x * v];
        pos.push(x, hAt(at.x + x, at.z + z) - this.group.position.y + 0.004 + Math.max(0, real(k, f)) * R * 0.9, z);
        const s = (real(k + 0.06, f) - real(Math.max(0, k - 0.06), f)) / 0.12; // (how it slopes, going outwards)
        const [ox, oz] = [way.x * Math.cos(a) - way.z * Math.sin(a), way.z * Math.cos(a) + way.x * Math.sin(a)];
        const n = new THREE.Vector3(-ox * s * 1.3, 1, -oz * s * 1.3).normalize();
        nor.push(n.x, n.y, n.z);
        // squashed dark grass in a dent; bare soil where it's torn; the rim stretched pale
        const inside = clamp((1.02 - k) * 4, 0, 1);
        c.copy(grass).multiplyScalar(1 - 0.38 * inside * (0.5 + 0.5 * deep));
        c.lerp(soil, inside * clamp(deep * 1.25 - 0.35 + flap * 0.6 + (rnd() - 0.5) * 0.3, 0, 0.92) * 0.72);
        if (k > 0.9 && k < 1.5) c.lerp(pale, 0.55 * lip * (0.4 + 0.6 * Math.max(0, f)));
        c.multiplyScalar(0.93 + rnd() * 0.14);
        col.push(c.r, c.g, c.b, k > 2 ? 0 : k > 1.6 ? 0.35 : 1);
        if (i < RINGS.length - 1) {
          const [p, o] = [i * N + j, i * N + ((j + 1) % N)];
          idx.push(p, o, p + N, o, o + N, p + N);
        }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    g.setIndex(idx);
    this.dent = new THREE.Mesh(g, skins[0].clone());
    this.dent.renderOrder = 1;
    this.group.add(this.dent);
    if (flap > 0) this.group.add((this.flap = this.tongue(flap, way, grass, soil, rnd)));
    this.mend(0);
  }

  /** The turf torn up at the front: hinged along its far edge, curling up and back over the hole, grass on one side and soil on the other. */
  tongue(k, way, grass, soil, rnd) {
    const R = this.M.r;
    const [W, L] = [7, 5];
    const pos = [];
    const col = [];
    const idx = [];
    const c = new THREE.Color();
    for (const side of [0, 1])
      for (let i = 0; i <= L; i++)
        for (let j = 0; j <= W; j++) {
          const t = i / L;
          const e = (j / W) * 2 - 1;
          const wide = R * (0.98 - 0.35 * t * t) * (1 + (rnd() - 0.5) * 0.14 * t);
          // (up steeply from the hinge, then leaning forward away from the hole)
          const up = (0.5 + 0.95 * k) * R * (Math.sin(t * 1.35) + (rnd() - 0.5) * 0.12 * t) * (1 - 0.35 * e * e);
          const out = R * (0.88 - 0.28 * e * e + 0.42 * t * t) + side * R * 0.16;
          pos.push(way.x * out - way.z * e * wide, up + 0.003, way.z * out + way.x * e * wide);
          c.copy(side ? grass : soil).multiplyScalar(side ? 0.9 + 0.2 * rnd() : 0.8 + 0.5 * rnd());
          if (!side && t > 0.75) c.lerp(grass, 0.5);
          col.push(c.r, c.g, c.b);
        }
    const w = W + 1;
    const all = (L + 1) * w;
    for (const s of [0, 1]) for (let i = 0; i < L; i++) for (let j = 0; j < W; j++) {
      const a = s * all + i * w + j;
      idx.push(...(s ? [a, a + w, a + 1, a + 1, a + w, a + w + 1] : [a, a + 1, a + w, a + 1, a + w + 1, a + w]));
    }
    // (its torn edge, all round)
    const edge = [...Array.from({ length: L + 1 }, (_, i) => i * w), ...Array.from({ length: W }, (_, j) => L * w + j + 1), ...Array.from({ length: L }, (_, i) => (L - 1 - i) * w + W)];
    for (let i = 0; i < edge.length - 1; i++) idx.push(edge[i], edge[i + 1], edge[i] + all, edge[i + 1], edge[i + 1] + all, edge[i] + all);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, skins[1]);
    m.castShadow = true;
    return m;
  }

  /** k: 0 as it was made, 1 put right: the turf pushed back in and tapped down, with only a bruise to show for it. */
  mend(k) {
    this.t = k;
    const e = k * k * (3 - 2 * k);
    this.dent.material.opacity = 1 - 0.86 * e;
    this.dent.scale.set(1 - 0.35 * e, 1 - 0.7 * e, 1 - 0.35 * e);
    if (this.flap) {
      this.flap.scale.set(1 - 0.5 * e, Math.max(0.02, 1 - 1.15 * e), 1 - 0.5 * e);
      this.flap.visible = k < 0.8;
    }
  }
  dispose() {
    this.group.removeFromParent();
    this.dent.geometry.dispose();
    this.dent.material.dispose();
    this.flap?.geometry.dispose();
  }
}
