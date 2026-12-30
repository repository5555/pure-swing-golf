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
};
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
    this.uHang = { value: HANGS.map(() => new THREE.Vector3()) };
    this.hangs = HANGS.map((h, i) => ({ ...h, bone: bone(h.bone), out: this.uHang.value[i], x: new THREE.Vector3(), v: new THREE.Vector3(), p: new THREE.Vector3(), pv: new THREE.Vector3(), seen: false }));
    this.textures = [];
    this.t = 0;
    this.meshes = meshes;
    for (const mesh of meshes) this.dress(mesh, folds);
  }

  /** The cloth has its final shape (his build has been settled): find which way its threads run. */
  fitted() {
    for (const mesh of this.meshes) directions(mesh.geometry);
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
    if (striped) {
      heights(mesh);
      uniforms.uStripe = this.uStripe;
      uniforms.uStripeColor = this.uStripeColor;
    }
    const move = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      if (!part) return;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
          attribute vec4 foldTop, foldFin;
          uniform vec2 uFold;
          uniform vec3 uHang[${HANGS.length}];`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          transformed += ( foldTop.xyz * uFold.x + foldFin.xyz * uFold.y ) * ${MOVE.toFixed(3)};`)
        .replace('#include <skinning_vertex>', `#include <skinning_vertex>
          transformed += uHang[ int( foldFin.w * 127.0 + 0.5 ) ] * foldTop.w;`);
    };
    mat.onBeforeCompile = (sh) => {
      move(sh);
      lightShader(sh);
      if (striped) {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float stripeAt;\nvarying float vStripe;').replace('#include <begin_vertex>', 'vStripe = stripeAt;\n#include <begin_vertex>');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vStripe;\nuniform vec4 uStripe;\nuniform vec3 uStripeColor;').replace('#include <map_fragment>', `
          if ( uStripe.x > 0.0 ) {
            // (smooth at the edges, and an even tint once they're too fine to see)
            float soft = max( fwidth( vStripe ) / uStripe.x * 1.4, 0.004 );
            float band = 1.0 - smoothstep( uStripe.y - soft, uStripe.y + soft, abs( fract( vStripe / uStripe.x ) - 0.5 ) * 2.0 );
            band = mix( band, uStripe.y, smoothstep( 0.5, 1.4, soft ) );
            band *= smoothstep( uStripe.z - 0.001, uStripe.z + 0.001, vStripe ) * ( 1.0 - smoothstep( uStripe.w - 0.001, uStripe.w + 0.001, vStripe ) );
            diffuseColor.rgb = mix( diffuseColor.rgb, uStripeColor, band );
          }
          #include <map_fragment>`);
      }
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D uWeave;
          uniform vec4 uCloth;
          uniform vec2 uFold;
          ${part ? 'uniform sampler2D uCrease;' : ''}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          #ifdef LITE
            const vec3 thread = vec3( 0.502, 0.502, 0.5 );
          #else
            vec3 thread = texture2D( uWeave, vNormalMapUv * uCloth.x ).xyz;
          #endif
          diffuseColor.rgb *= 1.0 + ( thread.z - 0.5 ) * 2.0 * uCloth.w;`)
        .replace('#include <normal_fragment_maps>', `
          vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
          ${part ? `if ( uFold.x + uFold.y > 0.002 ) { // (standing at the ball there's nothing to blend)
            vec4 crease = texture2D( uCrease, vNormalMapUv ) * 2.0 - 1.0;
            mapN.xy = mapN.xy * ( 1.0 - uFold.x - uFold.y ) + crease.xy * uFold.x + crease.zw * uFold.y;
            mapN.z = sqrt( max( 0.05, 1.0 - dot( mapN.xy, mapN.xy ) ) );
          }` : ''}
          mapN.xy = ( mapN.xy + ( thread.xy - 0.502 ) * 2.0 * uCloth.y ) * normalScale;
          normal = normalize( tbn * mapN );`)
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
      depth.onBeforeCompile = move;
      depth.customProgramCacheKey = () => 'cloth-depth';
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
