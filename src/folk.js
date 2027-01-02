// The people of the gallery in three dimensions: 37 of them (models/folk.bin.gz and folk.webp, made by devtest/folk.js), each able to stand easy, clap, throw their
// arms up or film, and anything between. Those near you are drawn as they are, turning, breathing and looking about; those far off are little pictures
// of the same people taken here, on this machine, as soon as they've loaded, and lit by the same sun, so there's no telling where one leaves off.
import * as THREE from 'three';

export const FOLK = 37;
export const DOWN = 21; // (rows of pictures: two halves side by side: thirteen of them stood, front to back, then seven of each of the other poses)
const POSES = 5;
const SPAN = 2.7;
const TAG = import.meta.url.match(/\?.*/)?.[0] || '';
const file = (n) => new URL(`../models/${n}`, import.meta.url).href + TAG;

/** How light falls on anybody, near or far. */
export const LIT = `
  uniform vec3 uSunAt; uniform vec3 uSunC; uniform vec3 uSky; uniform vec3 uGround;
  vec3 daylight(vec3 N, float sunny, float shut) {
    float d = dot(N, uSunAt);
    // (a little of it gets round the edge, as it does through cloth and skin)
    float s = clamp((d + 0.12) / 1.12, 0.0, 1.0);
    return uSunC * s * sunny * mix(0.6, 1.0, shut) + mix(uGround, uSky, 0.5 + 0.5 * N.y) * shut;
  }`;
const UNPACK = 'vec3 unpack(float n) { vec3 c = vec3(floor(n / 65536.0), mod(floor(n / 256.0), 256.0), mod(n, 256.0)) / 255.0; return c * c; }';
const OCT = 'vec3 oct(vec2 e) { vec3 v = vec3(e, 1.0 - abs(e.x) - abs(e.y)); if (v.z < 0.0) v.xy = (1.0 - abs(v.yx)) * vec2(v.x < 0.0 ? -1.0 : 1.0, v.y < 0.0 ? -1.0 : 1.0); return normalize(v); }';

const VERT = `
  attribute vec3 p0; attribute vec3 p1; attribute vec3 p2; attribute vec3 p3; attribute vec3 p4;
  attribute vec4 n0; attribute vec4 n2; attribute vec4 n4;
  attribute vec4 iAt;  // where, and how much sun they're in
  attribute vec4 iHow; // which way they face, how tall, where they're looking next to that, a number of their own
  attribute vec4 iDo;  // how far into each pose but the first
  attribute vec2 iDye;
  uniform vec3 uHat[6];
  uniform vec2 uNeck[${POSES}]; uniform float uSat; uniform float uTime;
  varying vec2 vUv; varying vec3 vN; varying float vAo; varying float vSun; varying vec3 vTop; varying vec3 vLow; varying vec3 vHat; varying vec3 vTo;
  ${OCT}
  ${UNPACK}
  vec2 turn(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(v.x * c + v.y * s, v.y * c - v.x * s); }
  void main() {
    float w0 = max(0.0, 1.0 - iDo.x - iDo.y - iDo.z - iDo.w);
    vec3 p = (p0 * w0 + p1 * iDo.x + p2 * iDo.y + p3 * iDo.z + p4 * iDo.w) * ${SPAN.toFixed(1)};
    vec3 n = oct(n0.xy) * w0 + oct(n0.zw) * iDo.x + oct(n2.xy) * iDo.y + oct(n2.zw) * iDo.z + oct(n4.xy) * iDo.w;
    vec2 neck = uNeck[0] * w0 + uNeck[1] * iDo.x + uNeck[2] * iDo.y + uNeck[3] * iDo.z + uNeck[4] * iDo.w;
    // looking about: the head goes, and the shoulders some of the way with it
    float look = iHow.z * n4.z;
    p.xz = turn(p.xz - neck, look) + neck;
    n.xz = turn(n.xz, look);
    #ifndef FLAT
      // the weight going from one foot to the other, and breathing
      float s = iHow.w * 61.0;
      float still = 1.0 - uSat * 0.8;
      float shift = sin(uTime * (0.33 + 0.22 * fract(s)) + s) * 0.03 * still;
      float y = p.y / 1.75;
      p.x += shift * (sin(min(y, 1.0) * 2.6) + 0.15 * y);
      p.z += sin(uTime * 0.41 + s * 1.7) * 0.012 * y * still;
      p += n * max(0.0, sin(uTime * (1.3 + 0.5 * fract(s * 3.1)) + s)) * 0.004 * smoothstep(0.55, 0.75, y) * (1.0 - smoothstep(0.78, 0.86, y));
    #endif
    p.xz = turn(p.xz, iHow.x);
    n.xz = turn(n.xz, iHow.x);
    vUv = uv;
    vN = n;
    vAo = n4.w;
    vSun = iAt.w;
    vTop = unpack(iDye.x);
    vLow = unpack(iDye.y);
    vHat = uHat[int(fract(iHow.w * 37.7) * 5.999)];
    vec3 at = iAt.xyz + p * iHow.y;
    vTo = cameraPosition - at;
    // (out of each other's light low down)
    vAo *= 0.8 + 0.2 * smoothstep(0.0, 1.1, p.y);
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  }`;
const LOOK = `
  uniform sampler2D uPic; uniform sampler2D uMask;
  varying vec2 vUv; varying vec3 vN; varying float vAo; varying float vSun; varying vec3 vTop; varying vec3 vLow; varying vec3 vHat; varying vec3 vTo;`;

const near = (pics, neck, sat, shared) =>
  new THREE.ShaderMaterial({
    alphaToCoverage: true,
    side: THREE.DoubleSide,
    uniforms: { ...shared, uPic: { value: pics.look }, uMask: { value: pics.mask }, uNeck: { value: neck }, uSat: { value: sat } },
    vertexShader: VERT,
    fragmentShader: `${LOOK}${LIT}
      void main() {
        vec4 t = texture2D(uPic, vUv);
        float a = clamp((t.a - 0.5) / max(fwidth(t.a), 0.001) + 0.5, 0.0, 1.0);
        if (a < 0.05) discard;
        vec3 c = t.rgb;
        vec2 m = texture2D(uMask, vUv).rg;
        c = mix(c, c * (vTop * m.x + vLow * m.y) / max(0.42 * (m.x + m.y), 0.001), clamp(m.x + m.y, 0.0, 1.0));
        c = mix(c, t.rgb * vHat / 0.42, smoothstep(0.7, 0.95, min(m.x, m.y))); // (both at once: a cap)
        vec3 N = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
        float edge = pow(1.0 - clamp(dot(N, normalize(vTo)), 0.0, 1.0), 3.0);
        vec3 l = daylight(N, vSun, vAo);
        gl_FragColor = vec4(c * l + edge * uSky * (0.03 + 0.1 * c) * vAo, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

/** What colours the caps are (see CROWDS in manner.js). */
export const HATS = Array.from({ length: 6 }, () => new THREE.Vector3(0.8, 0.8, 0.8));

let loading = null;
/** Fetched once: { figs: [{ geo: [near, mid], neck, sat }], pics: { look, mask } }. half: smaller pictures, for phones. */
export const loadFolk = (half) =>
  (loading ??= (async () => {
    const [bin, look, mask] = await Promise.all([
      fetch(file('folk.bin.gz')).then(async (r) => {
        if (!r.ok) throw new Error(r.status);
        const raw = await r.arrayBuffer();
        // (some servers unpack it on the way)
        return new Uint8Array(raw, 0, 2)[0] === 0x1f ? new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : raw;
      }),
      picture('folk.webp', half),
      picture('folkmask.webp', half),
    ]);
    look.colorSpace = THREE.SRGBColorSpace;
    return { figs: unpack(bin), pics: { look, mask } };
  })().catch((e) => {
    loading = null;
    throw e;
  }));
async function picture(name, half) {
  const img = new Image();
  img.src = file(name);
  await img.decode();
  const c = document.createElement('canvas');
  c.width = img.width / (half ? 2 : 1);
  c.height = img.height / (half ? 2 : 1);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  const t = new THREE.CanvasTexture(c);
  t.flipY = false;
  t.anisotropy = 4;
  return t;
}
function unpack(buf) {
  const len = new DataView(buf).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len)));
  const from = 4 + len + ((4 - (len % 4)) % 4);
  return head.figs.map((f) => {
    const { n } = f;
    const P = f.p.map((at) => new Int16Array(buf, from + at, n * 3));
    const Q = f.q.map((at) => new Int8Array(buf, from + at, n * 2));
    const ex = new Uint8Array(buf, from + f.ex, n * 2);
    const u = new Uint16Array(buf, from + f.uv, n * 2);
    const pos = new Int16Array(n * POSES * 4);
    const nor = new Int8Array(n * 12);
    const uv = new Uint16Array(n * 2);
    for (let j = 0; j < n; j++) {
      for (let k = 0; k < POSES; k++) {
        for (let c = 0; c < 3; c++) pos[(j * POSES + k) * 4 + c] = P[0][c * n + j] + (k ? P[k][c * n + j] : 0);
        for (let c = 0; c < 2; c++) nor[j * 12 + k * 2 + c] = Q[0][c * n + j] + (k ? Q[k][c * n + j] : 0);
      }
      nor[j * 12 + 10] = ex[j] >> 1;
      nor[j * 12 + 11] = ex[n + j] >> 1;
      uv[j * 2] = u[j];
      uv[j * 2 + 1] = u[n + j];
    }
    const list = ([count, at]) => {
      const d = new Int16Array(buf, from + at, count);
      const out = new Uint16Array(count);
      let w = 0;
      for (let i = 0; i < count; i++) out[i] = w += d[i];
      return new THREE.BufferAttribute(out, 1);
    };
    const pb = new THREE.InterleavedBuffer(pos, POSES * 4);
    const nb = new THREE.InterleavedBuffer(nor, 12);
    const A = { uv: new THREE.BufferAttribute(uv, 2, true) };
    for (let k = 0; k < POSES; k++) A['p' + k] = new THREE.InterleavedBufferAttribute(pb, 3, k * 4, true);
    for (let k = 0; k < 3; k++) A['n' + k * 2] = new THREE.InterleavedBufferAttribute(nb, 4, k * 4, true);
    return { attrs: A, index: [list(f.i0), list(f.i1), list(f.i2)], held: f.held, neck: f.pv.map((v) => new THREE.Vector2(...v)), tall: f.tall };
  });
}

const STRIDE = 14;
/** One of them at one level of detail, as many times over as there are of them about. */
function batch(fig, level, mat, room) {
  const g = new THREE.InstancedBufferGeometry();
  for (const [k, a] of Object.entries(fig.attrs)) g.setAttribute(k, a);
  g.setIndex(fig.index[level]);
  const b = new THREE.InstancedInterleavedBuffer(new Float32Array(room * STRIDE), STRIDE);
  b.setUsage(THREE.DynamicDrawUsage);
  for (const [k, size, at] of [['iAt', 4, 0], ['iHow', 4, 4], ['iDo', 4, 8], ['iDye', 2, 12]]) g.setAttribute(k, new THREE.InterleavedBufferAttribute(b, size, at));
  g.instanceCount = 0;
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  m.visible = false;
  m.renderOrder = -1;
  return { m, b, g, n: 0, room };
}

/** Everybody near enough to be drawn as they are. */
export class Folk {
  constructor({ figs, pics }, shared) {
    this.figs = figs;
    this.group = new THREE.Group();
    this.batches = figs.map((f, i) => {
      const mat = near(pics, f.neck, i > 27 && i < 34 ? 1 : 0, shared);
      return [0, 1, 2].map((l) => {
        const b = batch(f, l, mat, 12);
        this.group.add(b.m);
        return b;
      });
    });
  }
  begin() {
    for (const all of this.batches) for (const b of all) b.n = 0;
  }
  /** One more of them. v: the STRIDE numbers. */
  add(who, level, v) {
    let b = this.batches[who][level];
    if (b.n >= b.room) {
      // (more of this one about than there's been before)
      const old = b;
      b = this.batches[who][level] = batch(this.figs[who], level, old.m.material, old.room * 2);
      b.b.array.set(old.b.array);
      b.n = old.n;
      b.m.layers.mask = old.m.layers.mask;
      this.group.remove(old.m);
      this.group.add(b.m);
      old.b.array = new Float32Array(0);
    }
    b.b.array.set(v, b.n++ * STRIDE);
  }
  end() {
    let tris = 0;
    for (const all of this.batches) for (const b of all) {
      b.m.visible = b.n > 0;
      b.g.instanceCount = b.n;
      if (!b.n) continue;
      b.b.clearUpdateRanges();
      b.b.addUpdateRange(0, b.n * STRIDE);
      b.b.needsUpdate = true;
      tris += (b.n * b.g.index.count) / 3;
    }
    this.tris = tris;
  }
}

/**
 * Their pictures for far off: what colour they are (and where there's nobody), and which way each spot of them faces (with what's to be dyed).
 * Taken a few rows at a time, so nobody notices. cell: [w, h] of each (px).
 */
export async function takePictures(renderer, { figs, pics }, cell, rest) {
  const [cw, ch] = cell;
  const W = cw * FOLK * 2;
  const H = ch * DOWN;
  const make = (w, h, samples) => {
    const t = new THREE.WebGLRenderTarget(w, h, { samples, depthBuffer: !!samples, generateMipmaps: false, minFilter: samples ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter });
    return t;
  };
  const out = [make(W, H, 0), make(W, H, 0)];
  const strip = make(cw * FOLK, ch, 4);
  const mats = [0, 1].map((k) => (i) =>
    new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      defines: { FLAT: 1, WHAT: k },
      uniforms: { uPic: { value: pics.look }, uMask: { value: pics.mask }, uNeck: { value: figs[i].neck }, uSat: { value: 0 }, uTime: { value: 0 }, uHat: { value: HATS } },
      vertexShader: VERT,
      fragmentShader: `${LOOK}
        void main() {
          vec4 t = texture2D(uPic, vUv);
          if (t.a < 0.5) discard;
          #if WHAT == 0
            gl_FragColor = vec4(sqrt(t.rgb * vAo), 1.0);
          #else
            vec3 N = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
            gl_FragColor = vec4(N.xy * 0.5 + 0.5, texture2D(uMask, vUv).rg);
          #endif
        }`,
    })
  );
  const scene = new THREE.Scene();
  const sets = figs.map((f, i) => {
    const b = batch(f, 1, mats[0](i), 1);
    b.mats = [b.m.material, mats[1](i)];
    b.g.instanceCount = 1;
    b.m.visible = true;
    scene.add(b.m);
    return b;
  });
  const flat = new THREE.Scene();
  const copy = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { t: { value: strip.texture } }, vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D t; varying vec2 v; void main() { gl_FragColor = texture2D(t, v); }' }));
  copy.frustumCulled = false;
  flat.add(copy);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, 0, 0.1, 40);
  const clear = new THREE.Color();
  let rows = 0;
  for (let pose = 0; pose < POSES; pose++) {
    const views = pose ? 7 : 13;
    const wide = pose > 2 ? 1.0936 : 0.95;
    const high = pose > 2 ? 2.5 : 2.2;
    for (let v = 0; v < views; v++) {
      const row = (pose ? 6 + pose * 7 : 0) + v;
      // (everybody in a line, turned that far from the camera)
      sets.forEach((b, i) => {
        const a = b.b.array;
        a.fill(0);
        a[0] = (i + 0.5) * wide;
        a[3] = 1;
        a[4] = -(Math.PI * v) / (views - 1);
        a[5] = 1;
        if (pose) a[7 + pose] = 1;
        b.b.needsUpdate = true;
      });
      Object.assign(cam, { left: 0, right: wide * FOLK, top: high, bottom: 0 });
      cam.position.set(0, 0.6, 20);
      cam.lookAt(0, 0, 0);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      const was = renderer.getRenderTarget();
      const auto = renderer.shadowMap.autoUpdate;
      const alpha = renderer.getClearAlpha();
      renderer.getClearColor(clear);
      renderer.shadowMap.autoUpdate = false;
      renderer.setClearColor(0, 0);
      for (const k of [0, 1]) {
        for (const b of sets) b.m.material = b.mats[k];
        renderer.setRenderTarget(strip);
        renderer.clear();
        renderer.render(scene, cam);
        const t = out[k];
        const half = row >= DOWN;
        t.viewport.set(half ? W / 2 : 0, H - ((row % DOWN) + 1) * ch, W / 2, ch);
        t.scissor.copy(t.viewport);
        t.scissorTest = true;
        t.texture.generateMipmaps = pose === POSES - 1 && v === views - 1;
        renderer.setRenderTarget(t);
        const ac = renderer.autoClear;
        renderer.autoClear = false;
        renderer.render(flat, cam);
        renderer.autoClear = ac;
      }
      renderer.setRenderTarget(was);
      renderer.setClearColor(clear, alpha);
      renderer.shadowMap.autoUpdate = auto;
      if (++rows % 3 === 0) await rest();
    }
  }
  strip.dispose();
  for (const b of sets) for (const m of b.mats) m.dispose();
  copy.material.dispose();
  return out.map((t) => ((t.texture.anisotropy = 4), t.texture));
}
