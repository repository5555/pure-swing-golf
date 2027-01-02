// His head: hats, hair and beard, from models/golfer_*_head.glb (made by tools/headwear.py).
// The hair is grown here, from a patch of his own skin drawn several times over, each time a little further out and
// showing only the strands that reach that far. So every style, length and colour, and every beard, comes from the
// same small file, and from far off it takes only a few layers.
import * as THREE from 'three';
import { lightShader } from './figure.js';
import { LITE, lite } from './lite.js';
import { logoSheet, logoAt } from './logos.js';

/** His hats, taken in: the tall front of the crown brought back towards his head, its top a little lower, the peak shorter. */
function takeIn(geo) {
  const P = geo.attributes.position;
  const soft = (v) => Math.max(0, Math.min(1, v)) ** 2 * (3 - 2 * Math.max(0, Math.min(1, v)));
  const line = [[1.69, 0], [1.712, 0.0035], [1.73, 0.0065], [1.747, 0.0115], [1.76, 0.009], [1.8, 0.004]];
  for (let i = 0; i < P.count; i++) {
    let [x, y, z] = [P.getX(i), P.getY(i), P.getZ(i)];
    const r = Math.hypot(x, z - 0.01) || 1;
    const peak = soft((r - 0.119) / 0.006) * (y < 1.705 ? 1 : 0);
    if (peak > 0) z = 0.125 + (z - 0.125) * (1 - 0.13 * peak * soft((z - 0.1) / 0.03));
    else if (y > 1.69) {
      const k = Math.max(0, line.findIndex(([h]) => h > y) - 1);
      const [[h0, a], [h1, b]] = [line[k], line[k + 1]];
      const ahead = Math.max(0, (z - 0.01) / r);
      const by = Math.min(r * 0.3, (a + ((b - a) * (y - h0)) / (h1 - h0)) * (0.3 + 0.7 * ahead));
      x *= 1 - by / r;
      z = 0.01 + (z - 0.01) * (1 - by / r);
      y -= 0.002 * soft((y - 1.732) / 0.03);
    }
    P.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
}

// lengths (m): on top, at the sides, down his neck; lay: how flat it's combed (0 stands up); thick: how solid
export const HAIR = {
  Bald: null,
  Buzz: { len: [0.0022, 0.0014, 0.001], lay: 0.2, thick: 0.6 },
  Short: { len: [0.016, 0.006, 0.003], lay: 0.75, thick: 0.95 },
  Medium: { len: [0.028, 0.014, 0.012], lay: 0.95, thick: 1.05 },
  Long: { len: [0.034, 0.028, 0.042], lay: 1.25, thick: 1.15 },
};
// len (m); wide: how far round from the middle of his chin (radians); shade: how dark the skin is under it
export const BEARDS = {
  None: null,
  Stubble: { len: 0, wide: 9, shade: 0.34 },
  Goatee: { len: 0.007, wide: 0.42, shade: 0.8 },
  Short: { len: 0.006, wide: 9, shade: 0.8 },
  Full: { len: 0.017, wide: 9, shade: 0.95 },
};
/** Hats, and the names of their meshes. */
export const HATS = { Fitted: 'Cap', Adjustable: 'CapBack', Visor: 'Visor', None: null };
const WHICH = { Fitted: 1, Adjustable: 2, Visor: 3, None: 0 };
const _n = new THREE.Vector3();
const MOST = 18; // layers, close up

/** Strands side by side, as heights: R fine, G in locks. Fine across, long along, and it repeats. */
function strands() {
  if (strands.t) return strands.t;
  const n = 256;
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const noise = (nx, ny) => {
    const g = Array.from({ length: nx * ny }, rnd);
    return (x, y) => {
      const [u, v] = [(x / n) * nx, (y / n) * ny];
      const [i, j] = [Math.floor(u), Math.floor(v)];
      const [a, b] = [u - i, v - j].map((t) => t * t * (3 - 2 * t));
      const at = (p, q) => g[((q % ny) * nx) + (p % nx)];
      return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
    };
  };
  const [f1, f2, c1, c2] = [noise(96, 10), noise(52, 7), noise(18, 5), noise(9, 3)];
  const px = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4;
      px[i] = 255 * (0.6 * f1(x, y) + 0.4 * f2(x, y));
      px[i + 1] = 255 * (0.6 * c1(x, y) + 0.4 * c2(x, y));
      px[i + 3] = 255;
    }
  const t = new THREE.DataTexture(px, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return (strands.t = t);
}

const PARS = `#include <common>
  attribute vec2 aGrown; // how far inside the hairline, and the beard's edge (m)
  attribute vec2 aRims;  // how far above the hat's edge; the same for the open-backed one
  attribute vec2 aMore;  // how far above the visor's top edge; 0 his sides, 1 on top
  uniform vec3 uLen;
  uniform float uLay;
  uniform vec2 uBeard;
  uniform float uHat;
  uniform float uLayers;
  uniform vec3 uMid;
  varying vec2 vGrown;
  varying vec3 vAt;
  varying vec2 vUp; // how far out this layer is (0–1), on top or not
  varying float vUnder;
  varying float vRim;`;
const GROW = `#include <begin_vertex>
  {
    float up = LAYER;
    vec3 rel = position - uMid;
    float round = atan( abs( rel.x ), rel.z );
    float beardOn = 1.0 - smoothstep( uBeard.y - 0.05, uBeard.y + 0.1, round );
    vGrown = vec2( aGrown.x, aGrown.y - ( 1.0 - beardOn ) * 0.05 );
    if ( up > 0.0 && uBeard.x == 0.0 ) vGrown.y = -1.0; // (stubble's only on the skin)
    float under = uHat < 0.5 ? -1.0 : uHat < 1.5 ? aRims.x : uHat < 2.5 ? aRims.y : min( aRims.x, -aMore.x );
    vUnder = under;
    vRim = aRims.x;
    float nape = smoothstep( 1.7, 2.5, round ) * ( 1.0 - aMore.y ) * smoothstep( 0.05, -0.04, rel.y );
    float reach = mix( mix( uLen.y, uLen.z, nape ), uLen.x, aMore.y ) * smoothstep( -0.002, 0.016, vGrown.x );
    float chin = uBeard.x * mix( 0.55, 1.0, 1.0 - smoothstep( 0.3, 1.3, round ) ) * smoothstep( -0.002, 0.010, vGrown.y );
    float isBeard = step( reach, chin );
    reach = max( reach, chin );
    reach = mix( reach, min( reach, 0.003 ), smoothstep( -0.012, 0.0, under ) ); // (pressed flat by a hat)
    if ( uHat > 2.5 && aMore.x > 0.0 ) reach = min( reach, 0.001 + aMore.x * 0.45 ); // (ends short of a visor's band)
    if ( uHat > 1.5 && uHat < 2.5 && aRims.x > -0.004 ) reach = min( reach, 0.005 ); // (tucked in behind the strap)
    float lay = mix( uLay, 0.7, isBeard );
    vec3 comb = mix( vec3( 0.0, -1.0, -0.35 * ( 1.0 - nape ) ), vec3( 0.35, 0.0, -1.0 ), aMore.y * ( 1.0 - isBeard ) );
    comb = normalize( comb - normal * dot( comb, normal ) * 0.8 );
    transformed += normal * ( 0.0007 + reach * up * ( 1.0 - 0.38 * min( lay, 1.1 ) * up ) ) + comb * reach * lay * up * up * 0.9;
    vAt = rel;
    vUp = vec2( up, aMore.y * ( 1.0 - isBeard ) );
  }`;
const FRAG = `#include <common>
  uniform sampler2D uStrands;
  uniform vec4 uHow; // thickness of the hair, shade of the beard, whether there's hair, whether there's a beard
  uniform vec3 uMid;
  varying vec2 vGrown;
  varying vec3 vAt;
  varying vec2 vUp;
  varying float vUnder;
  varying float vRim;
  uniform float uHat;
  uniform vec2 uBeard;`;
const STRAND = `#include <map_fragment>
  bool open = uHat > 1.5 && uHat < 2.5 && length( vec2( ( 3.14159 - atan( abs( vAt.x ), vAt.z ) ) / 0.66, vRim / 0.067 ) ) < 1.0; // (the gap at the back)
  const float UNDER = PAINT; // (what's painted on his skin can go further in: no bare strip along the hat's edge)
  if ( uHat > 2.5 || uHat < 1.5 ? vUnder > UNDER : vRim > UNDER && ! open ) discard; // (under the hat: left out, or strands of it come through the cloth)
  // combed down at the sides, back on top
  vec2 side = vec2( atan( vAt.x, vAt.z ) * 0.08842, vAt.y ); // (a whole number of times round him: no join down the back)
  vec2 over = vec2( vAt.x + vAt.z * 0.25, vAt.z );
  vec2 lie = vec2( 18.0, 7.0 );
  vec4 str = mix( texture2D( uStrands, side * lie ), texture2D( uStrands, over * lie ), smoothstep( 0.25, 0.75, vUp.y ) );
  float hairIn = uHow.z * smoothstep( 0.0, 0.011, vGrown.x );
  float beardIn = uHow.w * smoothstep( 0.0, uBeard.x > 0.0 ? 0.006 : 0.016, vGrown.y ); // (stubble fades out)`;

function grower(paint, set) {
  const m = new THREE.MeshStandardMaterial({ name: paint ? 'hairbase' : 'hair', roughness: paint ? 0.75 : 0.62 });
  if (paint) Object.assign(m, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  else Object.assign(m, { side: THREE.DoubleSide, alphaTest: 0.5, alphaToCoverage: true });
  m.onBeforeCompile = (sh) => {
    lightShader(sh);
    Object.assign(sh.uniforms, set);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', () => PARS).replace('#include <begin_vertex>', () => GROW.replace('LAYER', paint ? '0.0' : '( float( gl_InstanceID ) + 1.0 ) / uLayers'));
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', () => FRAG).replace('#include <map_fragment>', () => STRAND.replace('PAINT', paint ? '0.03' : '0.004') + (paint ? `
  diffuseColor.a = max( hairIn * min( 1.0, uHow.x ), beardIn * uHow.y * ( 0.75 + 0.5 * str.r ) );
  // (stubble on a fair-haired man is darker than his hair, or it can't be seen at all)
  float fair = smoothstep( 0.08, 0.35, dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) ) );
  diffuseColor.rgb *= uBeard.x == 0.0 ? 0.5 - 0.32 * fair * smoothstep( 0.3, 0.6, beardIn - hairIn + 0.5 ) : 0.5;` : `
  float grows = max( hairIn * uHow.x, beardIn );
  float tall = ( 0.62 * str.r + 0.38 * str.g - 0.5 ) * 1.5 + 0.5; // how far out this strand reaches
  float left = tall * 0.62 + 0.42 * grows - vUp.x * 0.92;
  diffuseColor.a = grows <= 0.02 ? 0.0 : clamp( 0.5 + left * 5.0 - ( 1.0 - grows ) * 2.6, 0.0, 1.0 );
  diffuseColor.rgb *= mix( 0.5, 1.1, vUp.x ) * ( 0.84 + 0.32 * str.g ) * ( 0.72 + 0.56 * str.r );`));
  };
  m.customProgramCacheKey = () => `hair-${paint}`;
  lite(m);
  return m;
}

export class Head {
  /** gltf: his hats and hair patch; face: the mesh of his head, whose bones they follow. */
  constructor(gltf, face, headBone) {
    this.hats = {};
    this.parts = [];
    const at = face.skeleton.bones.indexOf(headBone);
    const follow = (geo, mat, name) => {
      const o = new THREE.SkinnedMesh(geo, mat);
      o.name = name;
      face.parent.add(o);
      o.position.copy(face.position);
      o.quaternion.copy(face.quaternion);
      o.scale.copy(face.scale);
      o.bind(face.skeleton, face.bindMatrix);
      this.parts.push(o);
      return o;
    };
    const rigid = (geo) => {
      const n = geo.attributes.position.count;
      const [i, w] = [new Uint16Array(n * 4), new Float32Array(n * 4)];
      for (let k = 0; k < n; k++) (i[k * 4] = at), (w[k * 4] = 1);
      geo.setAttribute('skinIndex', new THREE.BufferAttribute(i, 4));
      geo.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4));
      return geo;
    };
    let patch = null;
    const found = [];
    gltf.traverse((o) => o.isMesh && found.push(o));
    for (const o of found) {
      if (o.name === 'Hair') patch = o.geometry;
      else if (!o.name.endsWith('Badge')) {
        takeIn(o.geometry);
        this.hats[o.name] = follow(rigid(o.geometry), o.material, o.name);
      }
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setIndex(patch.index);
    const { position: P, normal: N, uv1, uv2, uv3 } = patch.attributes;
    // (two halves meet down the middle of him: the same way up along there on both, or it shows as a line)
    const same = new Map();
    for (let k = 0; k < P.count; k++) {
      const key = [P.getX(k), P.getY(k), P.getZ(k)].map((v) => Math.round(v * 2500)).join();
      same.has(key) ? same.get(key).push(k) : same.set(key, [k]);
    }
    for (const at of same.values()) {
      const n = new THREE.Vector3();
      for (const k of at) n.add(_n.fromBufferAttribute(N, k));
      if (Math.abs(P.getX(at[0])) < 0.0015) n.x = 0;
      n.normalize();
      for (const k of at) N.setXYZ(k, n.x, n.y, n.z);
    }
    g.setAttribute('position', P);
    g.setAttribute('normal', N);
    g.setAttribute('aGrown', uv1);
    g.setAttribute('aRims', uv2);
    g.setAttribute('aMore', uv3);
    // it moves with his skin: each point like the nearest point of his face
    const F = face.geometry.attributes;
    const [i, w] = [new Uint16Array(P.count * 4), new Float32Array(P.count * 4)];
    for (let k = 0; k < P.count; k++) {
      const [x, y, z] = [P.getX(k), P.getY(k), P.getZ(k)];
      let [best, d0] = [0, 1e9];
      for (let j = 0; j < F.position.count; j++) {
        const d = (F.position.getX(j) - x) ** 2 + (F.position.getY(j) - y) ** 2 + (F.position.getZ(j) - z) ** 2;
        if (d < d0) [best, d0] = [j, d];
      }
      for (let q = 0; q < 4; q++) (i[k * 4 + q] = F.skinIndex.getComponent(best, q)), (w[k * 4 + q] = F.skinWeight.getComponent(best, q));
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(i, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4));
    g.instanceCount = MOST;
    g.computeBoundingBox();
    const mid = new THREE.Vector3(0, g.boundingBox.max.y - 0.11, -0.032 * -1);
    this.set = {
      uLen: { value: new THREE.Vector3() }, uLay: { value: 0 }, uBeard: { value: new THREE.Vector2(0, 9) }, uHat: { value: 0 }, uLayers: { value: MOST },
      uMid: { value: mid }, uStrands: { value: strands() }, uHow: { value: new THREE.Vector4() },
    };
    this.color = new THREE.Color();
    this.base = follow(new THREE.BufferGeometry().copy(g), grower(true, this.set), 'HairBase');
    this.hair = follow(g, grower(false, this.set), 'Hair');
    this.base.renderOrder = 1;
    this.long = 0;
  }

  style({ hat, hair, beard }, color) {
    for (const [n, o] of Object.entries(this.hats)) o.visible = !!HATS[hat] && n === HATS[hat];
    const h = HAIR[hair];
    const b = BEARDS[beard];
    const { uLen, uLay, uBeard, uHat, uHow } = this.set;
    uLen.value.fromArray(h ? h.len : [0, 0, 0]);
    uLay.value = h ? h.lay : 0;
    uBeard.value.set(b ? b.len : 0, b ? b.wide : 0);
    uHat.value = WHICH[hat];
    uHow.value.set(h ? h.thick : 0, b ? b.shade : 0, h ? 1 : 0, b ? 1 : 0);
    for (const o of [this.base, this.hair]) o.material.color.copy(color);
    this.long = Math.max(b ? b.len : 0, h ? Math.max(...h.len) : 0);
    this.any = !!(h || b);
    this.detail(100, true);
  }

  /** His hats' cloth, which has the mark on it. (Called once, when they have the shader they're lit with.) */
  marked(mat) {
    const was = mat.onBeforeCompile;
    this.mark ||= { uMark: { value: null }, uMarkAt: { value: new THREE.Vector4() }, uMarkOn: { value: new THREE.Vector3() }, uThread: { value: new THREE.Color() } };
    mat.onBeforeCompile = (sh, r) => {
      was?.call(mat, sh, r);
      Object.assign(sh.uniforms, this.mark);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHat;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vHat = vec3( position.xy, normal.z * step( 0.05, position.z ) );');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vHat;\nuniform sampler2D uMark;\nuniform vec4 uMarkAt;\nuniform vec3 uMarkOn, uThread;\nfloat sewn = 0.0;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec2 spot = ( vHat.xy - vec2( 0.0, uMarkOn.x ) ) / uMarkOn.y + 0.5;
          if ( uMarkOn.z > 0.5 && vHat.z > 0.1 && spot.x > 0.0 && spot.x < 1.0 && spot.y > 0.0 && spot.y < 1.0 ) {
            vec2 ink = texture2D( uMark, uMarkAt.xy + spot * uMarkAt.z ).rg;
            sewn = smoothstep( 0.35, 0.65, ink.r );
            vec3 thread = mix( uThread, vec3( 0.86, 0.48, 0.05 ), smoothstep( 0.3, 0.7, ink.g ) );
            thread *= 0.9 + 0.1 * sin( ( vHat.x + vHat.y * 0.6 ) * 4200.0 ); // (rows of stitches)
            diffuseColor.rgb = mix( diffuseColor.rgb * ( 1.0 - 0.35 * smoothstep( 0.02, 0.3, ink.r ) ), thread, sewn );
          }`);
    };
    const key = mat.customProgramCacheKey;
    mat.customProgramCacheKey = () => `${key ? key.call(mat) : ''}-marked`;
    mat.needsUpdate = true;
  }

  logo(hat, name, cap) {
    if (!this.mark) return;
    const at = logoAt(name);
    const { uMark, uMarkAt, uMarkOn, uThread } = this.mark;
    if (!uMark.value) {
      uMark.value = Head.sheet ||= Object.assign(new THREE.CanvasTexture(logoSheet()), { anisotropy: 4 });
    }
    uMarkOn.value.set(hat === 'Visor' ? 1.7155 : 1.7245, hat === 'Visor' ? 0.03 : 0.047, at && hat !== 'None' ? 1 : 0);
    if (at) uMarkAt.value.set(...at, 0);
    const c = uThread.value.set(cap);
    c.set(0.21 * c.r + 0.72 * c.g + 0.07 * c.b > 0.25 ? '#1f2a44' : '#f2f2f0');
  }

  /** px: how many pixels a metre of him takes on screen; ahead: seen from in front. */
  detail(px, ahead, fine = 0.6) {
    this.base.visible = this.any && px > 25;
    const k = fine < 0.2 ? 0.5 : 0.55 + fine * 0.75; // (see visuals.js)
    const n = Math.min(MOST, Math.max(LITE.on ? 4 : 7, Math.ceil(this.long * px * (LITE.on ? 0.6 : 1.5) * k)));
    this.hair.visible = this.long > 0 && px > 25;
    this.set.uLayers.value = n;
    this.hair.geometry.instanceCount = n;
  }
}
