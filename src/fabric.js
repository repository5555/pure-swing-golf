// The realistic golfer's clothes, made to look and move like cloth. The hard work was done beforehand by a
// cloth simulation (tools/golf_drape.py); here its results are blended by where he is in the swing:
//   - creases: a normal map as he stands, plus one each for the top of the backswing and the finish;
//   - shape: how far each point of the cloth moves at those two moments (a couple of extra vertex numbers);
// and a few springs let sleeves, shirt and trouser legs trail slightly behind him and stir in the wind.
// All of it is a little arithmetic in the shader he's drawn with anyway: no simulation, no extra passes.
import * as THREE from 'three';
import { lightShader } from './figure.js';
import { lite } from './lite.js';

const MOVE = 0.08; // the simulation's moves are stored as fractions of this (m)
const TILE = 512;
// what trails, and how: the bone it hangs from, a point on it (m, along the bone's own y), stiffness and drag
const HANGS = [
  { bone: 'LeftArm', at: 0.14, k: 190, c: 11 },
  { bone: 'RightArm', at: 0.14, k: 190, c: 11 },
  { bone: 'Spine', at: 0.05, k: 150, c: 10 },
  { bone: 'LeftLeg', at: 0.3, k: 170, c: 11 },
  { bone: 'RightLeg', at: 0.3, k: 170, c: 11 },
];
/** Creases in a long sleeve: round the crook of his elbow, and a few down to the cuff. */
const CREASED = (at, much) => `
          #ifndef LITE
          if ( ${much} > 0.0 && vAlongArm < -0.02 ) {
            float up = -vAlongArm;
            float bend = exp( - pow( ( up - 0.215 ) / 0.07, 2.0 ) ) + 0.5 * exp( - pow( ( up - 0.05 ) / 0.045, 2.0 ) ) + 0.16;
            float w1 = up * 210.0 + sin( ${at}.y * 95.0 + ${at}.z * 40.0 ) * 1.5 + sin( up * 47.0 ) * 1.2;
            float w2 = up * 128.0 - sin( ${at}.z * 80.0 - ${at}.y * 55.0 ) * 1.9;
            vec2 lean = vec2( cos( w1 ) * 0.6 + cos( w2 ) * 0.5, sin( w2 * 0.7 ) * 0.3 ) * bend * 0.34 * ( 1.0 - smoothstep( 0.3, 0.36, up ) );
            vec3 along = normalize( dFdx( vAlongArm ) * dFdx( vViewPosition ) + dFdy( vAlongArm ) * dFdy( vViewPosition ) + vec3( 1e-6 ) );
            normal = normalize( normal + ${much} * ( along * lean.x + cross( normal, along ) * lean.y ) );
          }
          #endif`;
const SEAM = [1.483, -0.62, 0.6, 0.25, 0.121]; // where a zip's collar is sewn on: this high up him, this much lower for each metre forward, steeply higher past this far out to the sides (the tops of his shoulders are nearly level), and up again round the back
const CUT = `( ${SEAM[0].toFixed(3)} + ( ${SEAM[1].toFixed(3)} ) * max( 0.0, vRest.z ) + ${SEAM[3].toFixed(3)} * max( 0.0, - vRest.z ) + ${SEAM[2].toFixed(3)} * ( abs( vRest.x ) - ${SEAM[4].toFixed(3)} + sqrt( ( abs( vRest.x ) - ${SEAM[4].toFixed(3)} ) * ( abs( vRest.x ) - ${SEAM[4].toFixed(3)} ) + 0.0004 ) ) - vRest.y )`; // (how far below it)
const LIMIT = 0.02; // the furthest anything trails (m)
// How each fabric looks close up: threads per texture repeat's width, how deep they are, how soft its edges.
const CLOTH = {
  shirt: { repeat: 34, weave: 0.3, fuzz: 0.32, shine: 0.55, fleck: 0.05, tiles: 0 },
  slacks: { repeat: 40, weave: 0.22, fuzz: 0.22, shine: 0.45, fleck: 0.1, tiles: 4 },
};

// the polo's stripes: how far apart (m), how much of that is stripe, and between which heights of the shirt they run
export const STRIPES = {
  Plain: [0, 0, 0, 0],
  Pencil: [0.021, 0.2, 0.5, 1.497],
  Classic: [0.05, 0.32, 0.5, 1.497],
  Bold: [0.092, 0.5, 0.5, 1.48],
  Chest: [0.05, 0.62, 1.225, 1.375],
  Micro: [0.011, 0.42, 0.5, 1.497],
  Wide: [0.15, 0.5, 0.5, 1.497],
  Hoop: [1, 1.2, 1.285, 1.335],
  Yoke: [1, 1.2, 1.39, 1.6],
  Tipped: [-1, 0, 0, 0], // (the collar in the second colour)
  Windowpane: [-2, 0, 0, 0],
  Argyle: [-3, 0, 0, 0],
};
// how wide his trousers are cut: towards (+) or away from (−) his leg below the knee; or off at the knee
export const LEGS = { Regular: [0, 0], Tapered: [0.42, 0], Straight: [-0.3, 0], Shorts: [0, 1] };
// his calf: how thick it is (m) from the knee down to the ankle
const CALF = [0.060, 0.061, 0.0605, 0.056, 0.049, 0.042, 0.0375, 0.036];
/** Where each point of the shirt comes in the stripes: its height on the body, but on a sleeve how far down the arm. */
function heights(mesh) {
  const { position: P, skinIndex: I, skinWeight: W } = mesh.geometry.attributes;
  const { bones, boneInverses } = mesh.skeleton;
  const arms = ['Left', 'Right'].map((S) => {
    const [up, fore] = ['Arm', 'ForeArm'].map((n) => {
      const i = bones.findIndex((b) => b.name === 'mixamorig' + S + n);
      return { i, at: new THREE.Vector3().setFromMatrixPosition(boneInverses[i].clone().invert()) };
    });
    return { of: new Set([up.i, fore.i]), at: up.at, dir: fore.at.clone().sub(up.at).normalize() };
  });
  const out = new Float32Array(P.count);
  const p = new THREE.Vector3();
  for (let k = 0; k < P.count; k++) {
    p.fromBufferAttribute(P, k);
    let v = p.y;
    for (const a of arms) {
      let w = 0;
      for (let j = 0; j < 4; j++) if (a.of.has(I.getComponent(k, j))) w += W.getComponent(k, j);
      if (w > 0) v += (a.at.y - 0.02 - p.clone().sub(a.at).dot(a.dir) - v) * Math.min(1, w * 1.6);
    }
    out[k] = v;
  }
  mesh.geometry.setAttribute('stripeAt', new THREE.BufferAttribute(out, 1));
}

let weaveMap = null;
/** A small tile of knitted cloth: which way each bit of thread leans (r, g), and light and dark flecks (b). */
function weave() {
  if (weaveMap) return weaveMap;
  const n = 128;
  const cells = 16;
  const h = new Float32Array(n * n);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const tone = Array.from({ length: cells * cells }, rnd);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = (x / n) * cells;
      const v = (y / n) * cells;
      // rows of loops, every other row shifted half a stitch
      const row = Math.floor(v);
      const du = ((u + (row % 2) * 0.5) % 1) - 0.5;
      const dv = (v % 1) - 0.5;
      h[y * n + x] = Math.sqrt(Math.max(0, 1 - 3.4 * du * du - 3.4 * dv * dv));
    }
  const px = new Uint8Array(n * n * 4);
  const at = (x, y) => h[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4;
      px[i] = 128 + 127 * Math.max(-1, Math.min(1, at(x - 1, y) - at(x + 1, y)));
      px[i + 1] = 128 + 127 * Math.max(-1, Math.min(1, at(x, y - 1) - at(x, y + 1)));
      px[i + 2] = 255 * (0.75 * tone[Math.floor((y / n) * cells) * cells + Math.floor((x / n) * cells)] + 0.25 * at(x, y));
      px[i + 3] = 255;
    }
  weaveMap = new THREE.DataTexture(px, n, n, THREE.RGBAFormat);
  weaveMap.wrapS = weaveMap.wrapT = THREE.RepeatWrapping;
  weaveMap.magFilter = THREE.LinearFilter;
  weaveMap.minFilter = THREE.LinearMipmapLinearFilter;
  weaveMap.generateMipmaps = true;
  weaveMap.needsUpdate = true;
  return weaveMap;
}

/** Two poses' creases in one texture, from four grey tiles of the sheet: x and y of each. */
function creases(ctx, first) {
  const out = new Uint8Array(TILE * TILE * 4);
  for (let k = 0; k < 4; k++) {
    const t = first + k;
    const px = ctx.getImageData((t % 4) * TILE, Math.floor(t / 4) * TILE, TILE, TILE).data;
    for (let i = 0; i < TILE * TILE; i++) out[i * 4 + k] = px[i * 4];
  }
  const tex = new THREE.DataTexture(out, TILE, TILE, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/** Fetch the simulation's results. Null if they can't be had: he then simply wears the clothes as they are. */
export async function loadFolds(url) {
  try {
    const [bin, img] = await Promise.all([
      fetch(url('golfer_real_fit.bin')).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status)))),
      new Promise((yes, no) => {
        const i = new Image();
        i.onload = () => yes(i);
        i.onerror = no;
        i.src = url('golfer_real_folds.jpg');
      }),
    ]);
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const v = new DataView(bin);
    const parts = {};
    let o = 8;
    for (let k = v.getUint32(4, true); k > 0; k--) {
      const name = String.fromCharCode(...new Uint8Array(bin, o, 8)).replace(/\0+$/, '');
      const n = v.getUint32(o + 8, true);
      o += 12;
      const take = (T, size) => {
        const a = new T(bin.slice(o, o + n * size * T.BYTES_PER_ELEMENT));
        o += n * size * T.BYTES_PER_ELEMENT;
        return a;
      };
      parts[name] = { at: take(Int16Array, 3), top: take(Int8Array, 3), fin: take(Int8Array, 3), loose: take(Uint8Array, 1), from: take(Uint8Array, 1) };
    }
    return { ctx, parts };
  } catch (e) {
    console.warn('Cloth folds not loaded.', e);
    return null;
  }
}

/** Give each vertex of the loaded mesh its row of the table (the mesh's own order isn't kept by its compression). */
function match(geo, part) {
  const cell = 40; // 4 mm, in the table's units of 0.1 mm
  const grid = new Map();
  const key = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);
  const { at } = part;
  for (let i = 0; i < at.length / 3; i++) {
    const k = key(Math.floor(at[i * 3] / cell), Math.floor(at[i * 3 + 1] / cell), Math.floor(at[i * 3 + 2] / cell));
    if (grid.has(k)) grid.get(k).push(i);
    else grid.set(k, [i]);
  }
  const p = geo.attributes.position;
  const top = new Int8Array(p.count * 4);
  const fin = new Int8Array(p.count * 4);
  let far = 0;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i) * 10000, p.getY(i) * 10000, p.getZ(i) * 10000];
    const [a, b, c] = [Math.floor(x / cell), Math.floor(y / cell), Math.floor(z / cell)];
    let best = -1;
    let d = Infinity;
    for (let u = a - 1; u <= a + 1; u++)
      for (let v = b - 1; v <= b + 1; v++)
        for (let w = c - 1; w <= c + 1; w++)
          for (const j of grid.get(key(u, v, w)) || []) {
            const e = (at[j * 3] - x) ** 2 + (at[j * 3 + 1] - y) ** 2 + (at[j * 3 + 2] - z) ** 2;
            if (e < d) [d, best] = [e, j];
          }
    if (best < 0) {
      far++;
      continue;
    }
    for (let q = 0; q < 3; q++) {
      top[i * 4 + q] = part.top[best * 3 + q];
      fin[i * 4 + q] = part.fin[best * 3 + q];
    }
    top[i * 4 + 3] = part.loose[best] >> 1;
    fin[i * 4 + 3] = part.from[best];
  }
  if (far) console.warn(`Cloth: ${far} of ${p.count} points not found.`);
  // four bytes each: x, y, z, and how loose it hangs / what it hangs from
  geo.setAttribute('foldTop', new THREE.BufferAttribute(top, 4, true));
  geo.setAttribute('foldFin', new THREE.BufferAttribute(fin, 4, true));
}

/**
 * Which way the texture runs at each point, smoothly from one to the next, just as the creases were drawn for.
 * (Without it three.js works it out triangle by triangle, and folds look faceted, like crumpled paper.)
 */
function directions(geo) {
  const { position: p, normal: n, uv } = geo.attributes;
  const ix = geo.index;
  const T = new Float32Array(p.count * 3);
  const B = new Float32Array(p.count * 3);
  const [a, b, c, e, f, t, w, x] = Array.from({ length: 8 }, () => new THREE.Vector3());
  for (let i = 0; i < ix.count; i += 3) {
    const [i0, i1, i2] = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)];
    a.fromBufferAttribute(p, i0);
    e.fromBufferAttribute(p, i1).sub(a);
    f.fromBufferAttribute(p, i2).sub(a);
    const [u1, v1] = [uv.getX(i1) - uv.getX(i0), uv.getY(i1) - uv.getY(i0)];
    const [u2, v2] = [uv.getX(i2) - uv.getX(i0), uv.getY(i2) - uv.getY(i0)];
    const s = Math.sign(u1 * v2 - u2 * v1);
    const area = x.crossVectors(e, f).length();
    t.copy(e).multiplyScalar(v2).addScaledVector(f, -v1).multiplyScalar(s).normalize().multiplyScalar(area);
    w.copy(f).multiplyScalar(u1).addScaledVector(e, -u2).multiplyScalar(s).normalize().multiplyScalar(area);
    for (const k of [i0, i1, i2])
      for (let q = 0; q < 3; q++) {
        T[k * 3 + q] += t.getComponent(q);
        B[k * 3 + q] += w.getComponent(q);
      }
  }
  const out = new Int16Array(p.count * 4);
  for (let k = 0; k < p.count; k++) {
    b.fromBufferAttribute(n, k).normalize();
    t.fromArray(T, k * 3);
    t.addScaledVector(b, -t.dot(b));
    // (collar, buttons and belt loops are all one plain spot of the texture: any direction will do)
    if (t.lengthSq() < 1e-16) t.set(Math.abs(b.y) < 0.9 ? 0 : 1, Math.abs(b.y) < 0.9 ? 1 : 0, 0).addScaledVector(b, -(Math.abs(b.y) < 0.9 ? b.y : b.x));
    t.normalize();
    const side = c.crossVectors(b, t).dot(w.fromArray(B, k * 3)) < 0 ? -1 : 1;
    out.set([t.x * 32767, t.y * 32767, t.z * 32767, side * 32767], k * 4);
  }
  geo.setAttribute('tangent', new THREE.BufferAttribute(out, 4, true));
}

export class Fabric {
  constructor(folds, meshes, bone) {
    this.uFold = { value: new THREE.Vector2() };
    this.uStripe = { value: new THREE.Vector4() };
    this.uStripeColor = { value: new THREE.Color() };
    this.uTop = { value: new THREE.Vector3() }; // (a zip, a vest, long sleeves: each 0 or 1)
    this.uSleeve = { value: new THREE.Color() };
    this.uTrim = { value: new THREE.Color() };
    this.uWrist = { value: 0.68 };
    this.uLeg = { value: new THREE.Vector3(0, 0, 0.5) }; // (towards his leg, shorts or not, where they're cut off)
    this.uBare = { value: new THREE.Color() };
    this.uSock = { value: new THREE.Color() };
    this.badge = { uMark: { value: null }, uMarkAt: { value: new THREE.Vector3() }, uMarkIn: { value: new THREE.Vector4() }, uInk: { value: new THREE.Color() } };
    this.uUnder = { value: new THREE.Color() }; // (the polo in the neck of an open zip)
    this.neck = null; // (the mesh of his head and neck, for a collar to stand round)
    this.arms = null;
    this.stand = this.joinL = this.joinR = null;
    this.due = { collar: true, joins: true };
    this.uHang = { value: HANGS.map(() => new THREE.Vector3()) };
    this.hangs = HANGS.map((h, i) => ({ ...h, bone: bone(h.bone), out: this.uHang.value[i], x: new THREE.Vector3(), v: new THREE.Vector3(), p: new THREE.Vector3(), pv: new THREE.Vector3(), seen: false }));
    this.textures = [];
    this.t = 0;
    this.meshes = meshes;
    for (const mesh of meshes) this.dress(mesh, folds);
  }

  /** The cloth has its final shape (his build has been settled): find which way its threads run. */
  fitted() {
    for (const mesh of this.meshes) {
      directions(mesh.geometry);
      if (mesh.material.name === 'slacks') this.legs(mesh);
    }
    if (!this.arms) return;
    this.tuck();
    this.due = { collar: true, joins: true };
    this.tailor();
  }

  /** For a closer cut, and for shorts: where each point of his trousers would be if it lay on his leg, and which way it would face. */
  legs(mesh) {
    const P = mesh.geometry.attributes.position;
    const rest = (n) => new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[mesh.skeleton.bones.findIndex((b) => b.name === 'mixamorig' + n)].clone().invert());
    const at = new Float32Array(P.count * 3);
    const way = new Float32Array(P.count * 3);
    const sides = ['Left', 'Right'].map((S) => [rest(S + 'Leg'), rest(S + 'Foot')]);
    const [p, c, d] = [0, 0, 0].map(() => new THREE.Vector3());
    this.uLeg.value.z = sides[0][0].y + 0.045;
    for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i);
      const [knee, foot] = sides[p.x > 0 ? 0 : 1];
      const t = (knee.y - p.y) / (knee.y - foot.y);
      c.copy(knee).lerp(foot, Math.max(-0.2, t));
      c.z -= 0.012 * Math.exp(-(((t - 0.3) / 0.25) ** 2)); // (his calf's behind his shin)
      d.copy(p).sub(c).setY(0).normalize();
      const k = Math.max(0, Math.min(0.999, t)) * (CALF.length - 1);
      const r = CALF[Math.floor(k)] + (CALF[Math.ceil(k)] - CALF[Math.floor(k)]) * (k % 1);
      d.toArray(way, i * 3);
      at.set([c.x + d.x * r, p.y, c.z + d.z * r], i * 3);
    }
    mesh.geometry.setAttribute('aBare', new THREE.BufferAttribute(at, 3));
    mesh.geometry.setAttribute('aBareN', new THREE.BufferAttribute(way, 3));
  }
  /** How his trousers are cut (a name in LEGS), the colour of his legs and his socks. */
  cut(name, bare, sock) {
    const [k, s] = LEGS[name] || LEGS.Regular;
    this.uLeg.value.x = k;
    this.uLeg.value.y = s;
    this.uBare.value.copy(bare);
    this.uSock.value.set(sock);
  }

  /**
   * For long sleeves: the ends of the polo's are brought in close round his arms, so the cloth runs on down them with no edge.
   * aTuck: how far in (y, z), and how much of that applies here; less than 0 for what's his polo's collar.
   */
  tuck() {
    const mesh = this.meshes.find((m) => m.material.name === 'shirt');
    const P = mesh.geometry.attributes.position;
    const Q = this.arms.geometry.attributes.position;
    const out = new Float32Array(P.count * 3);
    const A = 12;
    // (and there they bend with his arm's own skin: both ways of it are kept, and changed over in top)
    const { skinIndex: SI, skinWeight: SW } = mesh.geometry.attributes;
    this.skins ||= { on: false, own: [SI.array.slice(), SW.array.slice()] };
    const arm = (this.skins.arm = [this.skins.own[0].slice(), this.skins.own[1].slice()]);
    const names = this.arms.skeleton.bones.map((b) => mesh.skeleton.bones.indexOf(b));
    const full = SW.array instanceof Float32Array ? 1 : SW.array instanceof Uint16Array ? 65535 : 255;
    const { skinIndex: AI, skinWeight: AW } = this.arms.geometry.attributes;
    for (const s of [-1, 1]) {
      // his arm where it comes out of the sleeve: the middle of it, and how far to the skin all the way round
      let edge = 0;
      for (let i = 0; i < P.count; i++) edge = Math.max(edge, P.getX(i) * s);
      const ring = [];
      for (let i = 0; i < Q.count; i++) if (Q.getX(i) * s > 0 && Math.abs(Q.getX(i) * s - edge - 0.005) < 0.03) ring.push([Q.getY(i), Q.getZ(i)]);
      if (ring.length < 8) continue;
      const mid = [0, 1].map((k) => (Math.min(...ring.map((p) => p[k])) + Math.max(...ring.map((p) => p[k]))) / 2);
      const far = Array.from({ length: A }, (_, k) => {
        let [sum, n] = [0, 0];
        for (const [y, z] of ring) {
          const d = Math.cos(Math.atan2(z - mid[1], y - mid[0]) - (k / A) * Math.PI * 2);
          const w = Math.exp((d - 1) * 9);
          sum += w * Math.hypot(y - mid[0], z - mid[1]);
          n += w;
        }
        return sum / n;
      });
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i) * s;
        if (x < edge - 0.13) continue;
        const [y, z] = [P.getY(i) - mid[0], P.getZ(i) - mid[1]];
        const r = Math.hypot(y, z) || 1;
        const a = ((Math.atan2(z, y) / (Math.PI * 2) + 1) % 1) * A;
        const skin = far[Math.floor(a) % A] * (1 - (a % 1)) + far[(Math.floor(a) + 1) % A] * (a % 1);
        const t = Math.min(1, (x - edge + 0.13) / 0.12);
        const w = t * t * (3 - 2 * t);
        const by = (skin + 0.0035 - r) * w;
        out.set([(y / r) * by, (z / r) * by, w], i * 3);
        let [best, d0] = [0, 1e9];
        for (let j = 0; j < Q.count; j++) {
          const d = (Q.getX(j) - P.getX(i)) ** 2 + (Q.getY(j) - P.getY(i) - (y / r) * by) ** 2 + (Q.getZ(j) - P.getZ(i) - (z / r) * by) ** 2;
          if (d < d0) [best, d0] = [j, d];
        }
        const on = {};
        const [oi, ow] = this.skins.own;
        for (let q = 0; q < 4; q++) {
          on[oi[i * 4 + q]] = (on[oi[i * 4 + q]] || 0) + (ow[i * 4 + q] / full) * (1 - w);
          const b = names[AI.getComponent(best, q)];
          if (b >= 0) on[b] = (on[b] || 0) + AW.getComponent(best, q) * w;
        }
        const four = Object.entries(on).sort((a, b) => b[1] - a[1]).slice(0, 4);
        const sum = four.reduce((t, b) => t + b[1], 0) || 1;
        for (let q = 0; q < 4; q++) {
          arm[0][i * 4 + q] = four[q] ? +four[q][0] : 0;
          arm[1][i * 4 + q] = four[q] ? (four[q][1] / sum) * full : 0;
        }
      }
    }
    for (const i of this.polo(mesh)) out.set([0, 0, -1], i * 3);
    mesh.geometry.setAttribute('aTuck', new THREE.BufferAttribute(out, 3));
    this.skins.on = null;
  }
  bend() {
    const on = this.uTop.value.z > 0.5;
    if (!this.skins || this.skins.on === on) return;
    this.skins.on = on;
    const { skinIndex, skinWeight } = this.meshes.find((m) => m.material.name === 'shirt').geometry.attributes;
    const [i, w] = this.skins[on ? 'arm' : 'own'];
    skinIndex.array.set(i);
    skinWeight.array.set(w);
    skinIndex.needsUpdate = skinWeight.needsUpdate = true;
  }

  /** The points of his polo's collar: a piece of its own in the mesh. */
  polo(mesh) {
    if (this.poloIs) return this.poloIs;
    const P = mesh.geometry.attributes.position;
    const ix = mesh.geometry.index;
    const up = Array.from({ length: P.count }, (_, i) => i);
    const top = (i) => {
      while (up[i] !== i) i = up[i] = up[up[i]];
      return i;
    };
    const at = new Map();
    for (let i = 0; i < P.count; i++) {
      const k = [P.getX(i), P.getY(i), P.getZ(i)].map((v) => v.toFixed(4)).join();
      if (at.has(k)) up[top(i)] = top(at.get(k));
      else at.set(k, i);
    }
    for (let i = 0; i < ix.count; i += 3) {
      up[top(ix.getX(i))] = top(ix.getX(i + 1));
      up[top(ix.getX(i + 2))] = top(ix.getX(i + 1));
    }
    const low = {};
    for (let i = 0; i < P.count; i++) low[top(i)] = Math.min(low[top(i)] ?? 9, P.getY(i));
    return (this.poloIs = Array.from({ length: P.count }, (_, i) => i).filter((i) => low[top(i)] > 1.4));
  }

  /** A piece of cloth sewn on: rows of points, each row once round. from(i): the points of the shirt (or of his arm) it moves with, and how much of each. */
  sew(name, pos, W, from, still = false) {
    const shirt = this.meshes.find((m) => m.material.name === 'shirt');
    const A = shirt.geometry.attributes;
    const n = pos.length / 3;
    const ix = [];
    for (let j = 0; j < n / W - 1; j++) for (let k = 0; k < W - 1; k++) ix.push(j * W + k, j * W + k + 1, (j + 1) * W + k, j * W + k + 1, (j + 1) * W + k + 1, (j + 1) * W + k);
    const g = new THREE.BufferGeometry();
    g.setIndex(ix);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    const N = g.attributes.normal;
    for (let j = 0; j < n; j += W) {
      // (one smooth way round where its two ends meet)
      _a.fromBufferAttribute(N, j).add(_b.fromBufferAttribute(N, j + W - 1)).normalize();
      N.setXYZ(j, _a.x, _a.y, _a.z);
      N.setXYZ(j + W - 1, _a.x, _a.y, _a.z);
    }
    // (all of it one plain spot of the texture)
    const spot = this.poloIs[this.poloIs.length >> 1];
    const names = this.arms.skeleton.bones.map((q) => shirt.skeleton.bones.indexOf(q));
    for (const k of ['skinIndex', 'skinWeight', 'foldTop', 'foldFin', 'tangent', 'stripeAt', 'uv']) if (A[k]) g.setAttribute(k, new THREE.BufferAttribute(new A[k].array.constructor(n * A[k].itemSize), A[k].itemSize, A[k].normalized));
    for (let i = 0; i < n; i++) {
      const all = from(i).sort((u, v) => v.w - u.w).slice(0, 12);
      const sum = all.reduce((u, v) => u + v.w, 0) || 1;
      const first = all[0];
      for (const k of ['tangent', 'stripeAt', 'uv']) if (A[k]) for (let q = 0; q < A[k].itemSize; q++) g.attributes[k].setComponent(i, q, A[k].getComponent(k === 'uv' || first.arm ? spot : first.at, q));
      // (a collar folds and stirs with the shirt; what's on his arms is held close to them)
      if (still) g.attributes.foldFin?.setComponent(i, 3, 0);
      else
        for (const k of ['foldTop', 'foldFin']) {
          if (!A[k]) continue;
          for (let q = 0; q < 4; q++) g.attributes[k].setComponent(i, q, q === 3 && k === 'foldFin' ? A[k].getComponent(first.at, q) : all.reduce((u, v) => u + (A[k].getComponent(v.at, q) * v.w) / sum, 0));
        }
      const on = {};
      for (const { at, arm, w } of all) {
        const B = arm ? this.arms.geometry.attributes : A;
        for (let q = 0; q < 4; q++) {
          const bone = arm ? names[B.skinIndex.getComponent(at, q)] : B.skinIndex.getComponent(at, q);
          if (bone >= 0) on[bone] = (on[bone] || 0) + (B.skinWeight.getComponent(at, q) * w) / sum;
        }
      }
      const four = Object.entries(on).sort((u, v) => v[1] - u[1]).slice(0, 4);
      const whole = four.reduce((u, v) => u + v[1], 0) || 1;
      for (let q = 0; q < 4; q++) {
        g.attributes.skinIndex.setComponent(i, q, four[q] ? +four[q][0] : 0);
        g.attributes.skinWeight.setComponent(i, q, four[q] ? four[q][1] / whole : 0);
      }
    }
    const t = new Float32Array(n * 3);
    // (sewn on: see the shader. And where its own threads run, as if it were all laid out flat)
    const T = g.attributes.tangent;
    for (let j = 0; j < n; j += W) {
      let round = 0;
      for (let k = 0; k < W; k++) {
        const i = j + k;
        const [u, v] = [j + Math.min(W - 1, k + 1), j + Math.max(0, k - 1)];
        if (k) round += Math.hypot(pos[i * 3] - pos[i * 3 - 3], pos[i * 3 + 1] - pos[i * 3 - 2], pos[i * 3 + 2] - pos[i * 3 - 1]);
        const down = j ? t[(i - W) * 3 + 1] + Math.hypot(pos[i * 3] - pos[(i - W) * 3], pos[i * 3 + 1] - pos[(i - W) * 3 + 1], pos[i * 3 + 2] - pos[(i - W) * 3 + 2]) / 1.5 : 0;
        t.set([round / 1.5, k ? t[j * 3 + 1] : down, -3], i * 3);
        _a.set(pos[u * 3] - pos[v * 3], pos[u * 3 + 1] - pos[v * 3 + 1], pos[u * 3 + 2] - pos[v * 3 + 2]);
        _b.fromBufferAttribute(N, i);
        _a.addScaledVector(_b, -_a.dot(_b)).normalize().multiplyScalar(T.normalized ? 1 : 32767);
        T.setXYZW(i, _a.x, _a.y, _a.z, T.normalized ? 1 : 32767);
      }
    }
    g.setAttribute('aTuck', new THREE.BufferAttribute(t, 3));
    let o = this[name];
    if (o) {
      o.geometry.dispose();
      o.geometry = g;
      return o;
    }
    o = this[name] = new THREE.SkinnedMesh(g, shirt.material);
    o.name = name;
    shirt.parent.add(o);
    o.position.copy(shirt.position);
    o.quaternion.copy(shirt.quaternion);
    o.scale.copy(shirt.scale);
    o.bind(shirt.skeleton, shirt.bindMatrix);
    o.customDepthMaterial = shirt.customDepthMaterial;
    o.castShadow = false;
    o.receiveShadow = true;
    o.frustumCulled = false;
    return o;
  }

  /** Long sleeves: from over the ends of the polo's, down his arms to a cuff at each wrist. */
  joins() {
    const P = this.meshes.find((m) => m.material.name === 'shirt').geometry.attributes;
    const Q = this.arms.geometry.attributes.position;
    const AN = this.arms.geometry.attributes.normal;
    const ROUND = 28;
    for (const s of [-1, 1]) {
      let edge = 0;
      for (let i = 0; i < P.position.count; i++) edge = Math.max(edge, P.position.getX(i) * s);
      // everything near there, as it's drawn: the sleeve as it's tucked in, his arm as it's let out
      const pts = [];
      for (let i = 0; i < P.position.count; i++) {
        const x = P.position.getX(i) * s;
        if (x > edge - 0.075) pts.push({ x, y: P.position.getY(i) + P.aTuck.getX(i), z: P.position.getZ(i) + P.aTuck.getY(i), at: i });
      }
      for (let i = 0; i < Q.count; i++) {
        const x = Q.getX(i) * s;
        if (x > 0 && x < this.wrist + 0.05) pts.push({ x, y: Q.getY(i) + AN.getY(i) * 0.006, z: Q.getZ(i) + AN.getZ(i) * 0.006, at: i, arm: true });
      }
      // the line down the middle of it
      const line = [];
      for (let x = edge - 0.07; x < this.wrist + 0.03; x += 0.02) {
        const near = pts.filter((p) => Math.abs(p.x - x) < 0.018);
        if (near.length > 5) line.push([x, ...['y', 'z'].map((k) => (Math.min(...near.map((p) => p[k])) + Math.max(...near.map((p) => p[k]))) / 2)]);
      }
      const mid = (x) => {
        let [y, z, n] = [0, 0, 1e-9];
        for (const q of line) {
          const w = Math.exp(-(((q[0] - x) / 0.03) ** 2));
          y += w * q[1];
          z += w * q[2];
          n += w;
        }
        return [y / n, z / n];
      };
      for (const p of pts) {
        const [y, z] = mid(p.x);
        p.a = Math.atan2(p.z - z, p.y - y);
        p.r = Math.hypot(p.y - y, p.z - z);
      }
      const reach = (a, x) => {
        let [t, n] = [0, 1e-9];
        for (const p of pts) {
          if (Math.abs(p.x - x) > 0.05) continue;
          const d = Math.atan2(Math.sin(p.a - a), Math.cos(p.a - a));
          const w = Math.exp(-((d / 0.32) ** 2) - ((p.x - x) / 0.014) ** 2 + (p.r - 0.05) * 140);
          t += w * p.r;
          n += w;
        }
        return t / n;
      };
      const rows = [[edge - 0.068, -0.0022], [edge - 0.064, 0.0008]];
      for (let x = edge - 0.048; x < this.wrist - 0.022; x += 0.0165) rows.push([x, 0.0012 + 0.0035 * Math.min(1, Math.max(0, (x - edge) / 0.08)) * Math.min(1, (this.wrist - x) / 0.06)]);
      // (the cuff: drawn in, a band, and turned under)
      rows.push([this.wrist - 0.018, 0.0006], [this.wrist - 0.015, 0.0016], [this.wrist - 0.002, 0.0016], [this.wrist, 0.0006], [this.wrist - 0.002, -0.0022]);
      const pos = [];
      rows.forEach(([x, out]) => {
        const [y, z] = mid(x);
        for (let k = 0; k <= ROUND; k++) {
          const a = s * ((k % ROUND) / ROUND) * Math.PI * 2;
          const r = reach(a, x) + out;
          pos.push(s * x, y + Math.cos(a) * r, z + Math.sin(a) * r);
        }
      });
      this.sew(s < 0 ? 'joinR' : 'joinL', pos, ROUND + 1, (i) => {
        const [x, y, z] = [pos[i * 3] * s, pos[i * 3 + 1], pos[i * 3 + 2]];
        return pts.map((p) => ({ at: p.at, arm: p.arm, w: Math.exp(-((p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2) / 2.2e-4) + 1e-9 }));
      }, true);
    }
  }

  /**
   * A quarter zip's collar: it stands up round his neck, doubled over at the top. The polo's own neckline is cut away along a
   * slanting seam (SEAM: how high, and how that drops towards the front), and this is sewn on there.
   */
  collar() {
    const mesh = this.meshes.find((m) => m.material.name === 'shirt');
    const P = mesh.geometry.attributes.position;
    const F = this.neck.geometry.attributes.position;
    const polo = new Set(this.polo(mesh));
    const AROUND = 48;
    const mid = (y) => 0.004 + (y - 1.48) * 0.12; // (his neck leans forward)
    const soft = (v) => Math.max(0, Math.min(1, v)) ** 2 * (3 - 2 * Math.max(0, Math.min(1, v)));
    const turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    // how far out his neck comes, this way, at this height (not his jaw: that's above it)
    const pts = [];
    for (let i = 0; i < F.count; i++) {
      const [x, y, z] = [F.getX(i), F.getY(i), F.getZ(i)];
      if (y < 1.545 && Math.hypot(x, z - mid(y)) < 0.082) pts.push([Math.atan2(x, z - mid(y)), y, Math.hypot(x, z - mid(y))]);
    }
    const neck = (a, y) => {
      let [s, n] = [0, 1e-9];
      for (const q of pts) {
        const w = Math.exp(-((turn(q[0], a) / 0.3) ** 2) - ((q[1] - y) / 0.014) ** 2);
        s += w * q[2];
        n += w;
      }
      return n > 1e-4 ? s / n : 0.064;
    };
    // where the seam runs: the outermost the shirt comes along it, each way
    const ix = mesh.geometry.index;
    const over = (i) => P.getY(i) - SEAM[0] - SEAM[1] * Math.max(0, P.getZ(i)) - SEAM[3] * Math.max(0, -P.getZ(i)) - SEAM[2] * (Math.abs(P.getX(i)) - SEAM[4] + Math.hypot(Math.abs(P.getX(i)) - SEAM[4], 0.02));
    // (and the same again a little further down, for the part of it that's out of sight)
    const [seam, under] = [0, -0.03].map((low) => {
    const cuts = [];
    for (let i = 0; i < ix.count; i++) {
      const [u, v] = [ix.getX(i), ix.getX(i % 3 === 2 ? i - 2 : i + 1)];
      const [p, q] = [over(u) - low, over(v) - low];
      if (p * q > 0 || p === q || polo.has(u)) continue;
      const t = p / (p - q);
      const [x, y, z] = ['getX', 'getY', 'getZ'].map((f) => P[f](u) + (P[f](v) - P[f](u)) * t);
      if (Math.abs(x) < 0.15) cuts.push([Math.atan2(x, z - 0.01), Math.hypot(x, z - 0.01), y]);
    }
    return Array.from({ length: AROUND }, (_, k) => {
      const a = (k / AROUND) * Math.PI * 2;
      let [s, n, h] = [0, 1e-12, 0];
      for (const [b, r, y] of cuts) {
        const w = Math.exp(-((turn(a, b) / 0.11) ** 2) + (r - 0.1) * 420);
        s += w * r;
        h += w * y;
        n += w;
      }
      return [s / n, h / n];
    }).map((_, k, all) => [0, 1].map((w) => [-1, 0, 1].reduce((t, d) => t + all[(k + d + AROUND) % AROUND][w] * [0.25, 0.5, 0.25][d + 1], 0)));
    });
    const open = this.uTop.value.x > 1.5;
    const apart = (t) => 0.56 * Math.max(0, (t - 0.07) / 0.93) ** 0.85;
    const pos = [];
    const ROWS = [[0, 0, 0], [0.02, 0, 0], [0.04, 0, 0], [0.09, 0, 0], [0.16, 0, 0], [0.28, 0, 0], [0.45, 0, 0], [0.62, 0, 0], [0.78, 0, 0], [0.91, 0, 0], [0.98, 0.0006, 0], [1, 0.0022, 0], [0.985, 0.0042, 0], [0.9, 0.0048, 0], [0.7, 0.005, 0], [0.56, 0.018, 0], [0.48, 0.045, 0]]; // (and in to his neck, or looking down it you would see the grass)
    for (const [t, inner, out] of ROWS)
      for (let k = 0; k <= AROUND; k++) {
        // (worn open, it parts from the seam up, and its edges lean out a little)
        const part = open ? apart(t) : 0;
        const kk = open ? (k === 1 ? 0.35 : k === AROUND - 1 ? AROUND - 0.35 : k) : k % AROUND;
        const a = part + (kk / AROUND) * (Math.PI * 2 - part * 2);
        const loose = open ? 0.0035 + 0.006 * t * Math.exp(-((turn(a, 0) / 0.8) ** 2)) : 0;
        const top = 1.556 - 0.041 * soft((1 + Math.cos(a)) * 0.575 - 0.1);
        const [s0, b0] = [seam[k % AROUND], under[k % AROUND]];
        const deep = 1 - Math.min(1, t / 0.04);
        const r0 = s0[0] + (b0[0] - s0[0]) * deep;
        const y0 = s0[1] + (b0[1] - s0[1]) * deep;
        // (from a little way down inside the cut edge, in to his neck, and up)
        // (it leaves the shirt the way the shirt was going, and sweeps up into his neck in one line: no fold, no ledge)
        const u = Math.max(0, (t - 0.04) / 0.96);
        const end = Math.max(0.055, neck(a, Math.min(top, 1.535)) + 0.008);
        const way = [s0[0] - b0[0], s0[1] - b0[1]];
        const long = Math.hypot(end - s0[0], top - s0[1]) * 1.05;
        const lw = long / (Math.hypot(...way) || 1);
        const [h0, h1, h2, h3] = [2 * u ** 3 - 3 * u * u + 1, u ** 3 - 2 * u * u + u, 3 * u * u - 2 * u ** 3, u ** 3 - u * u];
        const sunk = (0.006 * deep * deep) / (Math.hypot(...way) || 1); // (the part of it under the shirt lies well under)
        const y = h0 * y0 + h1 * way[1] * lw + h2 * top + h3 * long + way[0] * sunk;
        const k2 = soft(u);
        const close = neck(a, Math.min(y, 1.535)) + 0.0065 + 0.0015 * k2;
        const line = h0 * r0 + h1 * way[0] * lw + h2 * end - way[1] * sunk;
        const gap = line - close;
        const r = (gap > 0.004 ? line : close + 0.004 * Math.exp((gap - 0.004) / 0.004)) * soft(u * 6) + line * (1 - soft(u * 6)) + loose - inner + out;
        pos.push(Math.sin(a) * r, y, mid(y) * k2 + 0.01 * (1 - k2) + Math.cos(a) * r);
      }
    const list = [];
    for (let i = 0; i < P.count; i++) if (P.getY(i) > 1.36 && Math.abs(P.getX(i)) < 0.16) list.push(i);
    const W = AROUND + 1;
    const shy = (i) => 1 - soft((ROWS[Math.floor(i / W)][0] - 0.06) / 0.16);
    const held = (pos, ROWS) => (i) => {
      // (at the seam it's the shirt's; by the top it goes as his polo's collar would)
      const t = ROWS[Math.floor(i / W)][0];
      const wide = 1.2e-4 + 4e-4 * t;
      return list.map((j) => ({ at: j, w: (Math.exp(-((P.getX(j) - pos[i * 3]) ** 2 + (P.getY(j) - pos[i * 3 + 1]) ** 2 + (P.getZ(j) - pos[i * 3 + 2]) ** 2) / wide) + 1e-9) * (polo.has(j) ? 0.02 + t : 1.02 - t) }));
    };
    const made = this.sew('stand', pos, W, held(pos, ROWS));
    // (the foot of it always gives way to the shirt: see aTuck in the shader)
    const T = made.geometry.attributes.aTuck;
    for (let i = 0; i < T.count; i++) T.setZ(i, -3 - shy(i) * (1 - 0.75 * soft((-pos[i * 3 + 2] / Math.hypot(pos[i * 3], pos[i * 3 + 2]) - 0.55) / 0.25)));
    if (!open) return;
    for (let j = 0; j < T.count; j += W) for (let k = 0, all = T.getX(j + W - 1); k < W; k++) T.setX(j + k, Math.min(T.getX(j + k), all - T.getX(j + k))); // (how far from its edge: that's where the zip is)
    // the polo under it: its front, up to the notch at his throat, and its collar turned down
    const low = [];
    const behind = [];
    const LAPS = [[0, 0, 0], [0.06, 0, 0], [0.2, 0, 0], [0.4, 0, 0], [0.6, 0, 0], [0.8, 0, 0], [0.93, 0, 0], [1, 0.0008, 0], [1, 0.0026, 0.12], [0.95, 0.0036, 0.45], [0.9, 0.004, 0.8], [0.88, 0.0038, 1], [0.88, 0.0016, 1]];
    for (const [t, out, down] of LAPS)
      for (let k = 0; k <= AROUND; k++) {
        // (only its front half: the rest of it is out of sight)
        const a = (k < AROUND / 2 ? k / (AROUND / 2 - 1) : (k - AROUND) / (AROUND / 2)) * 1.15;
        const off = Math.abs(a);
        const q = Math.round(((a / (Math.PI * 2)) * AROUND + AROUND) % AROUND) % AROUND;
        const [s0, b0] = [seam[q], under[q]];
        const deep = 1 - Math.min(1, t / 0.06);
        const high = 1.549 - 0.041 * soft((1 + Math.cos(a)) * 0.575 - 0.1) - 0.046 * (1 - soft(off / 0.5));
        const foot = s0[1] + (b0[1] - s0[1]) * deep - 0.004;
        const leaf = (0.022 + 0.018 * Math.exp(-(((off - 0.36) / 0.18) ** 2))) * soft((off - 0.03) / 0.12);
        const y = foot + (high - foot) * Math.max(0, (Math.min(1, t + down) - 0.06) / 0.94) - leaf * down;
        const k2 = soft(((y - foot) / 0.07) * 1.15);
        const r = (s0[0] + (b0[0] - s0[0]) * deep - 0.0035) * (1 - k2) + (Math.max(0.053, neck(a, Math.min(y, 1.535)) + 0.0035)) * k2 + out;
        // (it's seen in the gap, and gives way to what's over it everywhere else: see aTuck in the shader)
        const up = Math.max(0, (y - s0[1]) / (1.556 - 0.041 * soft((1 + Math.cos(a)) * 0.575 - 0.1) - s0[1]));
        behind.push(Math.max(1 - soft((up + 0.02) / 0.06), soft((off - 0.05 - apart(0.04 + 0.96 * Math.min(1, up) ** 0.87)) / 0.12)));
        low.push(Math.sin(a) * r, y, mid(y) * k2 + 0.01 * (1 - k2) + Math.cos(a) * r);
      }
    const U = this.sew('under', low, W, held(low, LAPS)).geometry.attributes.aTuck;
    for (let i = 0; i < U.count; i++) U.setZ(i, (i < W * 7 ? -5 : -8) - behind[i]);
  }

  /** Whatever his clothes need sewn on, made when it's first wanted (and again when his shape's changed). */
  tailor() {
    if (!this.arms || !this.meshes[0].geometry.attributes.tangent) return;
    const [zip, , long] = this.uTop.value.toArray();
    this.bend();
    if (zip && this.wasOpen !== zip) (this.due.collar = true), (this.wasOpen = zip);
    if (zip && this.due.collar) this.collar(), (this.due.collar = false);
    if (long && this.due.joins) this.joins(), (this.due.joins = false);
    if (this.stand) this.stand.visible = !!zip;
    if (this.under) this.under.visible = zip > 1;
    for (const o of [this.joinL, this.joinR]) if (o) o.visible = !!long;
  }

  /** What he has on over it: 'Polo', 'Quarter Zip' (done up), 'Open Zip' (over a polo) or 'Vest', in this colour; and what's under it in that one. */
  top(what, color, sleeve) {
    if (!this.arms) what = 'Polo'; // (only Version 4's arms can have sleeves drawn on them)
    this.uTop.value.set(what === 'Quarter Zip' ? 1 : what === 'Open Zip' ? 2 : 0, what === 'Vest' ? 1 : 0, what && what !== 'Polo' ? 1 : 0);
    this.uSleeve.value.set(what === 'Vest' ? sleeve : color);
    this.uUnder.value.set(sleeve);
    const c = this.uTrim.value.set(color);
    const l = 0.3 * c.r + 0.6 * c.g + 0.1 * c.b;
    if (l > 0.12) c.multiplyScalar(0.35);
    else c.lerp(new THREE.Color(1, 1, 1), 0.22);
    this.tailor();
  }

  /** His arms, in long sleeves when there are any: they're drawn on, a little way out from the skin, down to the wrist. */
  sleeves(mesh, neck) {
    this.arms = mesh;
    this.neck = neck;
    const mat = mesh.material;
    const was = mat.onBeforeCompile;
    // (under a zip's collar his neck's drawn in a little, so the collar can lie close without his skin coming through it)
    if (neck) {
      const face = neck.material;
      const had = face.onBeforeCompile;
      face.onBeforeCompile = (sh, r) => {
        had?.call(face, sh, r);
        sh.uniforms.uTop = this.uTop;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uTop;').replace('#include <begin_vertex>', `#include <begin_vertex>
          if ( uTop.x > 0.5 && position.y < 1.56 ) {
            vec2 mid = vec2( 0.0, 0.004 + ( position.y - 1.48 ) * 0.12 );
            vec2 way = position.xz - mid;
            float fore = 0.5 + 0.5 * way.y / max( length( way ), 0.001 );
            float low = smoothstep( -0.012, -0.036, position.y - 1.556 + 0.041 * smoothstep( 0.0, 1.0, fore * 1.15 - 0.1 ) );
            transformed.xz = mix( transformed.xz, mid + way * ( uTop.x > 1.5 ? mix( 0.72, 1.0, smoothstep( 0.4, 0.7, fore ) ) : 0.72 ), low );
          }`);
      };
      const named = face.customProgramCacheKey;
      face.customProgramCacheKey = () => `${named ? named.call(face) : ''}-tucked`;
      face.needsUpdate = true;
    }
    const wrist = Math.abs(new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[mesh.skeleton.bones.findIndex((b) => b.name === 'mixamorigLeftHand')].clone().invert()).x) - 0.012;
    this.wrist = this.uWrist.value = wrist;
    mat.onBeforeCompile = (sh, r) => {
      was?.call(mat, sh, r);
      Object.assign(sh.uniforms, { uTop: this.uTop, uSleeve: this.uSleeve });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vAlongArm;\nvarying vec3 vArm;\nuniform vec3 uTop;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vArm = position;
          vAlongArm = ( abs( position.x ) - ${wrist.toFixed(4)} ) * step( 1.0, position.y );
          if ( uTop.z > 0.5 && vAlongArm < 0.0 && abs( position.x ) > 0.18 ) transformed += objectNormal * 0.006;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vAlongArm;\nvarying vec3 vArm;\nuniform vec3 uTop;\nuniform vec3 uSleeve;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          float cloth = uTop.z * ( 1.0 - smoothstep( -0.002, 0.0, vAlongArm ) ) * step( -1.0, vAlongArm );
          diffuseColor.rgb = mix( diffuseColor.rgb, uSleeve * ( 1.0 - 0.3 * smoothstep( -0.03, -0.026, vAlongArm ) * ( 1.0 - smoothstep( -0.026, -0.022, vAlongArm ) ) ), cloth );`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n          roughnessFactor = mix( roughnessFactor, 0.95, cloth );');
    };
    const key = mat.customProgramCacheKey;
    mat.customProgramCacheKey = () => `${key ? key.call(mat) : ''}-sleeves`;
    mat.needsUpdate = true;
  }

  /** Stripes round his shirt: a pattern from STRIPES, and a colour. */
  stripe(name, color) {
    this.uStripe.value.set(...(STRIPES[name] || STRIPES.Plain));
    this.uStripeColor.value.set(color);
  }

  dress(mesh, folds) {
    const mat = mesh.material;
    const C = CLOTH[mat.name];
    const part = folds?.parts[mat.name];
    if (part) match(mesh.geometry, part);
    const uniforms = {
      uFold: this.uFold,
      uHang: this.uHang,
      uWeave: { value: weave() },
      uCloth: { value: new THREE.Vector4(C.repeat, C.weave, C.fuzz, C.fleck) },
    };
    if (part) {
      const tex = creases(folds.ctx, C.tiles);
      this.textures.push(tex);
      uniforms.uCrease = { value: tex };
    }
    const striped = mat.name === 'shirt';
    if (striped && mat.normalMap) {
      // (the lining under his collar: its points reached out through the shoulders, and showed as a dark nick on each)
      const { position: P, uv: U } = mesh.geometry.attributes;
      for (let i = 0; i < P.count; i++) if (U.getX(i) < 0.045 && U.getY(i) > 0.868 && U.getY(i) < 0.896 && P.getY(i) > 1.4) P.setXYZ(i, P.getX(i) * 0.88, P.getY(i) - 0.009, 0.004 + (P.getZ(i) - 0.004) * 0.88);
    }
    uniforms.uWrist = this.uWrist;
    uniforms.uUnder = this.uUnder;
    if (striped) {
      heights(mesh);
      uniforms.uStripe = this.uStripe;
      uniforms.uStripeColor = this.uStripeColor;
      uniforms.uTop = this.uTop;
      uniforms.uSleeve = this.uSleeve;
      uniforms.uTrim = this.uTrim;
      Object.assign(uniforms, this.badge);
    } else Object.assign(uniforms, { uLeg: this.uLeg, uBare: this.uBare, uSock: this.uSock });
    const move = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      if (striped)
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nattribute vec3 aTuck;\nvarying float vTuck;' + (sh.vertexShader.includes('uniform vec3 uTop') ? '' : '\nuniform vec3 uTop;'))
          .replace('#include <begin_vertex>', `#include <begin_vertex>
          vTuck = aTuck.z;
          if ( aTuck.z > -0.5 ) transformed.yz += aTuck.xy * uTop.z;
          if ( uTop.x > 0.5 && aTuck.z < 0.0 && aTuck.z > -2.0 ) transformed = vec3( 0.0, 1.25, 0.0 ); // (a zip has its own collar: see collar)`);
      if (!striped)
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nattribute vec3 aBare, aBareN;\nuniform vec3 uLeg;\nvarying vec3 vLeg;')
          .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  objectNormal = normalize( mix( objectNormal, aBareN, uLeg.y * ( 1.0 - smoothstep( uLeg.z - 0.026, uLeg.z, position.y ) ) ) );')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
          vLeg = position;
          float bare = uLeg.y * ( 1.0 - smoothstep( uLeg.z - 0.026, uLeg.z, position.y ) );
          float low = smoothstep( uLeg.z + 0.08, uLeg.z - 0.2, position.y );
          transformed = mix( transformed, aBare, max( bare, uLeg.x * low * ( 1.0 - 0.45 * smoothstep( 0.2, 0.09, position.y ) ) ) );
          transformed += aBareN * 0.008 * uLeg.y * ( 1.0 - bare ) * smoothstep( uLeg.z + 0.16, uLeg.z, position.y );`);
      if (!part) return;
      const still = striped ? '1.0 - uTop.z * max( 0.0, aTuck.z )' : '1.0 - bare';
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
          attribute vec4 foldTop, foldFin;
          uniform vec2 uFold;
          uniform vec3 uHang[${HANGS.length}];`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          ${striped ? '' : 'float bare = uLeg.y * ( 1.0 - smoothstep( uLeg.z - 0.026, uLeg.z, position.y ) );'}
          transformed += ( foldTop.xyz * uFold.x + foldFin.xyz * uFold.y ) * ${MOVE.toFixed(3)} * ( ${still} );`)
        .replace('#include <skinning_vertex>', `#include <skinning_vertex>
          transformed += uHang[ int( foldFin.w * 127.0 + 0.5 ) ] * foldTop.w * ( ${still} );`);
      // (said twice, when he has both)
      if (!striped) sh.vertexShader = sh.vertexShader.replace('vLeg = position;\n          float bare = uLeg.y * ( 1.0 - smoothstep( uLeg.z - 0.026, uLeg.z, position.y ) );', 'vLeg = position;');
    };
    mat.onBeforeCompile = (sh) => {
      move(sh);
      lightShader(sh);
      if (striped) {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float stripeAt;\nvarying float vStripe;\nvarying vec3 vRest;\nvarying vec2 vSewn;').replace('#include <begin_vertex>', 'vStripe = stripeAt;\nvRest = position;\nvSewn = aTuck.xy;\n#include <begin_vertex>').replace('#include <logdepthbuf_vertex>', `#include <logdepthbuf_vertex>
          float gives = aTuck.z < -7.5 ? -8.0 - aTuck.z : aTuck.z < -4.5 ? -5.0 - aTuck.z : -3.0 - aTuck.z;
          if ( aTuck.z < -2.5 && gives > 0.001 ) {
            vec4 back = projectionMatrix * vec4( mvPosition.xy, mvPosition.z - ( aTuck.z < -4.5 ? 0.03 : 0.007 ) * gives, 1.0 );
            gl_Position.z = back.z / back.w * gl_Position.w;
          }`).replace('#include <shadowmap_vertex>', `// (the foot of it lies just under the shirt, and isn't in its shade)
          #if defined( USE_SHADOWMAP )
          if ( aTuck.z < -2.5 || ( uTop.x > 0.5 && position.y > 1.4 && abs( position.x ) < 0.17 ) ) worldPosition.xyz += normalize( mat3( modelMatrix ) * objectNormal ) * 0.03;
          #endif
          #include <shadowmap_vertex>`);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vStripe;\nvarying float vTuck;\nvarying vec2 vSewn;\nvarying vec3 vRest;\nuniform vec4 uStripe;\nuniform float uWrist;\nuniform vec3 uStripeColor, uUnder, uTop, uSleeve, uTrim;').replace('#include <map_fragment>', `
          if ( uStripe.x > 0.0 ) {
            // (smooth at the edges, and an even tint once they're too fine to see)
            float soft = max( fwidth( vStripe ) / uStripe.x * 1.4, 0.004 );
            float band = 1.0 - smoothstep( uStripe.y - soft, uStripe.y + soft, abs( fract( vStripe / uStripe.x ) - 0.5 ) * 2.0 );
            band = mix( band, uStripe.y, smoothstep( 0.5, 1.4, soft ) );
            band *= smoothstep( uStripe.z - 0.001, uStripe.z + 0.001, vStripe ) * ( 1.0 - smoothstep( uStripe.w - 0.001, uStripe.w + 0.001, vStripe ) );
            diffuseColor.rgb = mix( diffuseColor.rgb, uStripeColor, band );
          } else if ( uStripe.x < -2.5 ) {
            // (diamonds down his front and back, with a fine line crossing them)
            vec2 q = vec2( vRest.x / 0.09, vRest.y / 0.15 );
            vec2 w = vec2( q.x + q.y, q.x - q.y );
            vec2 s = fwidth( w ) + 0.02;
            vec2 b = smoothstep( 0.5 - s, 0.5 + s, abs( fract( w ) - 0.5 ) * 2.0 );
            diffuseColor.rgb = mix( diffuseColor.rgb, uStripeColor, b.x * b.y * 0.85 );
            vec2 n = abs( fract( w + 0.25 ) - 0.5 );
            diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.75 ), ( 1.0 - smoothstep( 0.012, 0.012 + s.x, min( n.x, n.y ) ) ) * 0.5 );
          } else if ( uStripe.x < -1.5 ) {
            vec2 q = vec2( vRest.x, vStripe ) / 0.045;
            vec2 s = fwidth( q ) + 0.01;
            vec2 n = abs( fract( q ) - 0.5 );
            vec2 l = ( 1.0 - smoothstep( vec2( 0.025 ), 0.025 + s, n ) ) * clamp( 0.12 / s, 0.25, 1.0 );
            diffuseColor.rgb = mix( diffuseColor.rgb, uStripeColor, max( l.x, l.y ) * 0.9 );
          } else if ( uStripe.x < -0.5 && vTuck > -2.0 && vTuck < -0.5 ) diffuseColor.rgb = uStripeColor;
          // (his maker's mark, over the heart)
          if ( uMarkIn.w > 0.5 && vRest.z > 0.02 && vTuck > -0.5 ) {
            vec2 spot = ( vRest.xy - uMarkIn.xy ) / uMarkIn.z + 0.5;
            if ( spot.x > 0.0 && spot.x < 1.0 && spot.y > 0.0 && spot.y < 1.0 ) diffuseColor.rgb = mix( diffuseColor.rgb, uInk, smoothstep( 0.35, 0.65, texture2D( uMark, uMarkAt.xy + spot * uMarkAt.z ).r ) );
          }
          float cutAt = ${CUT};
          if ( uTop.x > 0.5 && vTuck > -2.0 && ( vTuck < -0.5 || ( abs( vRest.x ) < 0.15 && cutAt < 0.0 ) ) ) discard;
          if ( uTop.x > 0.5 && vTuck > -2.0 && vRest.y > 1.475 && length( vRest.xz - vec2( 0.0, 0.004 ) ) < 0.08 ) discard;
          if ( uTop.z > 0.5 ) {
            float across = abs( vRest.x );
            float fine = fwidth( vRest.x ) + 0.0006;
            // a vest: the sleeves are another colour, with a band round the armhole
            float hole = across - 0.167 - 1.1 * max( 0.0, 1.315 - vRest.y ) - 0.25 * max( 0.0, vRest.y - 1.42 );
            float arm = smoothstep( - fine, fine, hole ) * uTop.y;
            if ( vTuck < 0.0 && vTuck > -2.0 ) arm = uTop.y; // (the collar of the polo under it)
            // …and it's cut down to a point in front, and round the neck behind, with the polo in it
            float vee = vRest.z > 0.0 ? across - 0.60 * max( 0.0, vRest.y - 1.335 ) - 0.002 : across - 7.0 * max( 0.0, vRest.y - 1.452 );
            if ( vRest.y > ( vRest.z > 0.0 ? 1.335 : 1.452 ) ) arm = max( arm, ( 1.0 - smoothstep( - fine, fine, vee ) ) * uTop.y );
            vec3 knit = diffuseColor.rgb;
            diffuseColor.rgb = mix( diffuseColor.rgb, uSleeve, arm );
            float rib = min( abs( hole + 0.006 ), vRest.y > 1.325 ? abs( vee - 0.006 ) : 1.0 );
            diffuseColor.rgb = mix( diffuseColor.rgb, knit * 0.74, uTop.y * step( -0.1, vTuck ) * ( 1.0 - arm ) * ( 1.0 - smoothstep( 0.006, 0.006 + fine, rib ) ) );
            // a zip, from the collar a hand and a half down, and a stitched edge either side of it
            float front = step( 0.5, uTop.x ) * smoothstep( 0.02, 0.03, vRest.z ) * smoothstep( 1.325, 1.33, vRest.y );
            if ( uTop.x > 1.5 && vTuck < -2.0 && across < 0.15 ) {
              if ( vTuck < -4.5 ) {
                diffuseColor.rgb = uUnder;
                front = 0.0;
                if ( vTuck > -6.5 ) diffuseColor.rgb *= 0.74; // (in the shade of its collar)
                diffuseColor.rgb *= 1.0 - 0.22 * step( 0.03, vRest.z ) * ( 1.0 - smoothstep( 0.0006, 0.0006 + fine, abs( across - 0.013 ) ) );
              } else across = vSewn.x * 1.5;
            }
            diffuseColor.rgb = mix( diffuseColor.rgb, uTrim, front * ( 1.0 - smoothstep( 0.0028, 0.0028 + fine, across ) ) );
            diffuseColor.rgb *= 1.0 - 0.28 * front * ( 1.0 - smoothstep( 0.001, 0.001 + fine, abs( across - 0.012 ) ) );
          }
          #include <map_fragment>`);
      }
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D uWeave;
          uniform vec4 uCloth;
          uniform vec2 uFold;
          ${striped ? 'uniform sampler2D uMark;\n          uniform vec3 uMarkAt, uInk;\n          uniform vec4 uMarkIn;' : 'uniform vec3 uLeg, uBare, uSock;\n          varying vec3 vLeg;'}
          ${part ? 'uniform sampler2D uCrease;' : ''}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          #ifdef LITE
            vec3 thread = vec3( 0.502, 0.502, 0.5 );
          #else
            vec3 thread = texture2D( uWeave, ${striped ? '( vTuck < -2.0 ? vSewn : vNormalMapUv )' : 'vNormalMapUv'} * uCloth.x ).xyz;
          #endif
          ${striped ? 'const float barely = 0.0;' : `float barely = uLeg.y * step( vLeg.y, uLeg.z - 0.003 );
          if ( uLeg.y > 0.5 ) {
            float sock = 1.0 - smoothstep( 0.128, 0.130, vLeg.y );
            diffuseColor.rgb *= 1.0 - 0.3 * ( 1.0 - barely ) * ( 1.0 - smoothstep( 0.0006, 0.0018, abs( vLeg.y - uLeg.z - 0.022 ) ) );
            diffuseColor.rgb = mix( diffuseColor.rgb, mix( uBare * ( 1.0 - 0.45 * smoothstep( uLeg.z - 0.05, uLeg.z, vLeg.y ) ), uSock * ( 0.9 + 0.1 * sin( atan( vLeg.z, abs( vLeg.x ) - 0.1 ) * 60.0 ) ), sock ), barely );
            thread = mix( thread, vec3( 0.502, 0.502, 0.5 ), barely );
          }`}
          diffuseColor.rgb *= 1.0 + ( thread.z - 0.5 ) * 2.0 * uCloth.w;`)
        .replace('#include <normal_fragment_maps>', `
          vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
          ${part ? `if ( uFold.x + uFold.y > 0.002 ) { // (standing at the ball there's nothing to blend)
            vec4 crease = texture2D( uCrease, vNormalMapUv ) * 2.0 - 1.0;
            mapN.xy = mapN.xy * ( 1.0 - uFold.x - uFold.y ) + crease.xy * uFold.x + crease.zw * uFold.y;
            mapN.z = sqrt( max( 0.05, 1.0 - dot( mapN.xy, mapN.xy ) ) );
          }` : ''}
          ${striped ? '// (round a zip\'s collar the polo\'s own creases and edges are smoothed away: it\'s one piece of cloth, up to his neck)\n          if ( uTop.x > 0.5 && abs( vRest.x ) < 0.19 ) mapN.xy *= vTuck < -2.0 ? 0.0 : mix( 1.0, smoothstep( 0.0, 0.055, cutAt ), 1.0 - smoothstep( 0.13, 0.19, abs( vRest.x ) ) );' : ''}
          mapN.xy = ( mapN.xy + ( thread.xy - 0.502 ) * 2.0 * uCloth.y ) * normalScale;
          normal = normalize( mix( tbn * mapN, normal, barely ) );${striped ? `
          float clothAt = step( vTuck, -2.0 ) * step( 0.2, abs( vRest.x ) );
          if ( clothAt > 0.0 ) {
            float vAlongArm = abs( vRest.x ) - uWrist;
            ${CREASED('vRest', 'clothAt')}
          }` : ''}`)
        // Cloth scatters light among its fibres: a soft glow where it turns away from you, and very little shine.
        .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment
          .replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', `
          float edge = 1.0 - saturate( dot( geometryNormal, geometryViewDir ) );
          reflectedLight.directSpecular *= ${C.shine.toFixed(2)};
          reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor + ( material.diffuseColor * 0.7 + 0.06 ) * edge * edge * edge * uCloth.z );`));
    };
    mat.customProgramCacheKey = () => `cloth-${mat.name}-${!!part}`;
    lite(mat);
    mat.needsUpdate = true;
    if (part) {
      // his shadow falls from the cloth where it really is, or it would lie in patches across his own shirt
      const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
      depth.onBeforeCompile = (sh) => {
        move(sh);
        // (and what's cut away for a zip's collar casts none on it)
        if (!striped) return;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;\nvarying float vPoint;').replace('#include <begin_vertex>', 'vRest = position;\nvPoint = aTuck.z;\n#include <begin_vertex>');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;\nvarying float vPoint;\nuniform vec3 uTop;').replace('#include <map_fragment>', `if ( uTop.x > 0.5 && vPoint < -0.5 ) discard;
          if ( uTop.x > 0.5 && abs( vRest.x ) < 0.15 && ( ${CUT} < 0.010 || ( vRest.y > 1.465 && length( vRest.xz - vec2( 0.0, 0.004 ) ) < 0.085 ) ) ) discard;`);
      };
      depth.customProgramCacheKey = () => `cloth-depth-${striped}`;
      mesh.customDepthMaterial = depth;
      this.textures.push(depth);
    }
  }

  /** How far into the shapes of the top of the backswing and the finish he is (0–1 each). */
  fold(top, fin) {
    this.uFold.value.set(top, fin);
  }

  /** Let what hangs loose catch up with him. body: his model, whose space this works in; wind: m/s, in the world's. */
  sway(dt, body, wind) {
    if (dt <= 0) return;
    this.t += dt;
    const inv = _m.copy(body.matrixWorld).invert();
    const blow = _d.copy(wind).transformDirection(inv).multiplyScalar(Math.min(12, wind.length()));
    this.hangs.forEach((h, i) => {
      const p = _a.set(0, h.at, 0).applyMatrix4(h.bone.matrixWorld).applyMatrix4(inv);
      if (!h.seen || !(p.distanceTo(h.p) < 0.6)) {
        // a new shot or a cut: start still
        h.seen = true;
        h.p.copy(p);
        h.pv.set(0, 0, 0);
        h.x.set(0, 0, 0);
        h.v.set(0, 0, 0);
      }
      const v = _b.copy(p).sub(h.p).divideScalar(dt);
      const push = _c.copy(h.pv).sub(v).multiplyScalar(0.3); // what his speeding up and slowing down does to it
      h.pv.copy(v);
      h.p.copy(p);
      h.v.add(push);
      const gust = 0.35 + 0.65 * Math.sin(this.t * (1.7 + i * 0.37) + i * 2.1) * Math.sin(this.t * (4.3 + i * 0.6));
      for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 1 / 120) {
        const s = Math.min(left, 1 / 120);
        h.v.addScaledVector(h.x, -h.k * s).addScaledVector(blow, 0.22 * gust * s).multiplyScalar(Math.max(0, 1 - h.c * s));
        h.x.addScaledVector(h.v, s);
      }
      // easing towards the limit rather than hitting it
      const d = h.x.length();
      h.out.copy(h.x).multiplyScalar(d > 1e-6 ? (LIMIT * Math.tanh(d / LIMIT)) / d : 0);
    });
  }

  dispose() {
    for (const t of this.textures) t.dispose();
  }
}
const _m = new THREE.Matrix4();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _d = new THREE.Vector3();
