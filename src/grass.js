// Real 3D grass blades round the ball. Grown each time the ground patch round the ball is repainted
// (where it comes to rest and where it lands), within a few yards of it:
//  • how tall from the course map: none on the green, a fine half-inch fuzz on the fairway and fringe,
//    2–4 inches in the rough and longer in its deep patches;
//  • each blade takes its colour from the painted ground right under it (stripes and all), graded the
//    same way as the 3D ground, so blades and ground are one surface; darker at the root, where the
//    blades shade each other;
//  • blades get shorter towards the edge of the field so it has no visible border, and part round the
//    ball so you can still see it; they sway in the wind and darken in the trees' shadows like the ground.
// One draw call: every tuft is a copy of one small tuft of blades fanning out from a root, placed, sized,
// turned and bent in the vertex shader.
import * as THREE from 'three';
import { valueNoise } from './course.js';

const MAX = 32000;
const R_SHORT = 4.5; // yards: fine fairway grass only reads close to the ball
const R_LONG = 5.5; // the rough: thick, so kept closer

const BLADES = 5;

/**
 * One tuft: BLADES tapered blades from (nearly) one root, each turned its own way, of its own height and
 * leaning outward. position: where on the blade in tuft-height units (y = 0 root … 1 tallest tip);
 * side: the blade's face direction times its half-width at that point (in blade-width units).
 */
function tuftGeometry() {
  const pos = [];
  const side = [];
  const idx = [];
  let rs = 7;
  const r = () => ((rs = (Math.imul(rs ^ (rs >>> 15), 2246822519) + 0x6d2b79f5) >>> 0) / 4294967296);
  for (let b = 0; b < BLADES; b++) {
    const a = (b / BLADES) * Math.PI * 2 + r() * 0.8;
    const ox = Math.cos(a);
    const oz = Math.sin(a);
    const tall = b === 0 ? 1 : 0.6 + r() * 0.4;
    const out = 0.12 + r() * 0.3; // lean outward at the tip
    const root = r() * 0.06;
    const face = a + Math.PI / 2 + (r() - 0.5) * 0.8;
    const fx = Math.cos(face);
    const fz = Math.sin(face);
    const base = pos.length / 3;
    for (const [y, w] of [[0, 0.5], [0.45, 0.38], [1, 0]]) {
      const yy = y * tall;
      const lean = out * y * y * tall;
      for (const sgn of w ? [-1, 1] : [0]) {
        pos.push(ox * (root + lean), yy, oz * (root + lean));
        side.push(fx * w * sgn, fz * w * sgn);
      }
    }
    idx.push(base, base + 1, base + 2, base + 2, base + 1, base + 3, base + 2, base + 3, base + 4);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('side', new THREE.Float32BufferAttribute(side, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Array(pos.length / 3).fill([0, 1, 0]).flat(), 3));
  g.setIndex(idx);
  return g;
}

export class GrassField {
  /**
   * shared: uniforms the ground uses that blades share — { uShade, uSurfBox } (tree shadows) and
   * { uGrade, uRoughDk, uSat } (the 3D grass colour).
   */
  constructor(shared) {
    this.shared = shared;
    const g = tuftGeometry();
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
    this.aShape = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); // yaw, height, width, lean
    this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
    g.setAttribute('aPos', this.aPos);
    g.setAttribute('aShape', this.aShape);
    g.setAttribute('color', this.aCol);
    g.instanceCount = 0;
    // look: how much blades differ from each other, how dark at the root, blade widths (short, rough),
    // rough height scale
    this.tune = { vary: 0.3, root: 0.55, wShort: 1, wRough: 1.8, hRough: 1, warm: 0.15, dRough: 1, dShort: 0.5, rLong: R_LONG };
    this.root = { value: this.tune.root };
    this.time = { value: 0 };
    this.wind = { value: new THREE.Vector2(0.3, 0.1) };
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uRoot: this.root, uTime: this.time, uWind: this.wind, uShade: shared.uShade, uSurfBox: shared.uSurfBox, uContact: shared.uContact, uSole: shared.uSole, uSoleOn: shared.uSoleOn });
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute vec3 aPos; attribute vec4 aShape; attribute vec2 side;
          uniform float uTime; uniform vec2 uWind;
          varying float vH; varying vec2 vMap;`
        )
        .replace(
          '#include <begin_vertex>',
          `vec3 transformed = position;
          {
            float y = position.y;
            float h = aShape.y;
            float c = cos(aShape.x), s = sin(aShape.x);
            vec3 p = position * h + vec3(side.x, 0.0, side.y) * aShape.z;
            p.xz = vec2(p.x * c - p.z * s, p.x * s + p.z * c); // turn the tuft
            // the whole tuft leans its own way and downwind, more towards the tips, swaying
            float sway = sin(uTime * 2.1 + aPos.x * 1.7 + aPos.z * 1.3) * 0.5 + sin(uTime * 3.7 + aPos.x * 0.6) * 0.3;
            vec2 lean = vec2(c, s) * aShape.w + uWind * (0.6 + 0.4 * sway);
            p.xz += lean * y * y * h;
            p.y *= 1.0 - 0.25 * dot(lean, lean);
            transformed = aPos + p;
            vH = y;
            vMap = aPos.xz;
          }`
        );
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vH; varying vec2 vMap;\nuniform sampler2D uShade; uniform vec4 uSurfBox; uniform float uRoot; uniform vec3 uContact;\nuniform vec4 uSole[2];\nuniform vec2 uSoleOn;')
        // lit like the ground under it from either side (no flipping the normal on a blade's back)
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          diffuseColor.rgb *= mix(uRoot, 1.12, sqrt(vH)); // shaded at the root, catching the light at the tip
          vec2 shAo = texture2D(uShade, (vMap - uSurfBox.xy) / uSurfBox.zw).rg;
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.36, 0.41, 0.5), shAo.r) * (1.0 - 0.5 * shAo.g);
          float nearHim = distance(vMap, uContact.xy);
          if (nearHim < 1.4) {
            diffuseColor.rgb *= 1.0 - uContact.z * (1.0 - smoothstep(0.1, 0.75, nearHim));
            for (int i = 0; i < 2; i ++) {
              vec2 a = uSole[i].xy, ab = uSole[i].zw - a;
              float d = distance(vMap, a + ab * clamp(dot(vMap - a, ab) / max(1e-4, dot(ab, ab)), 0.0, 1.0));
              diffuseColor.rgb *= 1.0 - 0.82 * (i == 0 ? uSoleOn.x : uSoleOn.y) * (1.0 - smoothstep(0.045, 0.17, d));
            }
          }`
        );
    };
    this.mesh = new THREE.Mesh(g, mat);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1); // set when grown, so it's skipped when out of view
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = false;
    this.mesh.visible = false;
  }

  /**
   * Grow the blades round (bx, by). paint: the patch canvas painted round it (S px per yard, its
   * corner at ox, oy); surf: the course surface map { data, w, h, x, y, S }; H(x, y): ground height.
   */
  grow(bx, by, paint, surf, H, seed) {
    const t0 = performance.now();
    const T = this.tune;
    const pctx = paint.canvas.getContext('2d', { willReadFrequently: true });
    const pw = paint.canvas.width;
    const ph = paint.canvas.height;
    // only the painted pixels the blades can stand on are read back (about a tenth of the patch): reading
    // a picture back off the GPU is slow, and goes by its size
    const reach = Math.max(T.rLong, R_SHORT) + 0.2;
    const sx = Math.min(pw - 1, Math.max(0, Math.floor((bx - reach - paint.ox) * paint.S)));
    const sy = Math.min(ph - 1, Math.max(0, Math.floor((by - reach - paint.oy) * paint.S)));
    const sw = Math.max(1, Math.min(pw, Math.ceil((bx + reach - paint.ox) * paint.S) + 1) - sx);
    const sh = Math.max(1, Math.min(ph, Math.ceil((by + reach - paint.oy) * paint.S) + 1) - sy);
    const pix = pctx.getImageData(sx, sy, sw, sh).data;
    this.root.value = T.root;
    const grade = this.shared.uGrade.value;
    const roughDk = this.shared.uRoughDk.value;
    const sat = this.shared.uSat?.value ?? { x: 1, y: 1 };
    let s = (seed * 2654435761) >>> 0 || 1;
    const rnd = () => ((s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0) / 4294967296);
    const col = new THREE.Color();
    const P = this.aPos.array;
    const SH = this.aShape.array;
    const C = this.aCol.array;
    let n = 0;
    // the surface map, read smoothly (as the ground shader reads it), so the long grass ends along the
    // same soft outline as the ground under it, not in half-yard steps
    const sd = surf.data;
    const out = [0, 0, 0]; // (one array, filled again for each spot)
    const surfAt = (x, y) => {
      const fx = Math.min(surf.w - 1.001, Math.max(0, (x - surf.x) * surf.S - 0.5));
      const fy = Math.min(surf.h - 1.001, Math.max(0, (y - surf.y) * surf.S - 0.5));
      const px = Math.floor(fx);
      const py = Math.floor(fy);
      const u = fx - px;
      const v = fy - py;
      const i00 = (py * surf.w + px) * 4;
      const i01 = i00 + surf.w * 4;
      for (let c = 0; c < 3; c++) {
        const a = sd[i00 + c] + (sd[i00 + 4 + c] - sd[i00 + c]) * u;
        const b = sd[i01 + c] + (sd[i01 + 4 + c] - sd[i01 + c]) * u;
        out[c] = (a + (b - a) * v) / 255;
      }
      return out;
    };
    // Scatter on a jittered grid finer than the shortest grass needs; most spots are then skipped
    // according to how dense the grass there is.
    const cell = 0.07;
    const span = Math.ceil(Math.max(T.rLong, R_SHORT) / cell);
    for (let j = -span; j <= span && n < MAX; j++) {
      for (let i = -span; i <= span && n < MAX; i++) {
        const x = bx + (i + rnd()) * cell;
        const y = by + (j + rnd()) * cell;
        const d = Math.hypot(x - bx, y - by);
        if (d > T.rLong && d > R_SHORT) continue;
        const [len, fw, green] = surfAt(x, y);
        if (green > 0.5 || (len > 0.09 && len < 0.15 && fw < 0.5)) continue; // green, sand
        // how far into the long grass (0 first cut … 1 rough), with a little scatter so the edge is ragged
        // like real grass, not a line
        const rw = Math.min(1, Math.max(0, (len + (rnd() - 0.5) * 0.1 - 0.62) / 0.26));
        const R = R_SHORT + (T.rLong - R_SHORT) * rw;
        if (d > R) continue;
        // density: thick fine turf on short grass, longer tufts in the rough; thinning out with distance
        const short = len > 0.5 ? T.dShort * 0.7 : T.dShort;
        const keep = (short + (T.dRough - short) * rw) * (1 - 0.5 * (d / R)) * (this.density ?? 1);
        if (rnd() > keep) continue;
        let h = len > 0.5 ? 0.025 + rnd() * 0.012 : 0.012 + rnd() * 0.007; // first cut; fairway, tee, fringe (half an inch)
        if (rw > 0) {
          const deep = valueNoise(x / 10, y / 10, seed);
          const hr = (0.055 + 0.05 * Math.min(1, Math.max(0, (deep - 0.4) / 0.35)) + rnd() * 0.035) * T.hRough;
          h += (hr - h) * rw * rw * (3 - 2 * rw);
        }
        const rough = rw > 0.5;
        // shorter towards the edge (no visible border) and round the ball (so it stays in sight)
        const edge = 1 - Math.min(1, Math.max(0, (d - R * 0.55) / (R * 0.45)));
        const nearBall = 0.35 + 0.65 * Math.min(1, Math.max(0, (d - 0.025) / 0.09));
        h *= edge * edge * (3 - 2 * edge) * nearBall;
        if (h < 0.004) continue;
        // colour from the painted ground under it, graded like the 3D ground
        const qx = Math.min(pw - 1, Math.max(0, Math.floor((x - paint.ox) * paint.S)));
        const qy = Math.min(ph - 1, Math.max(0, Math.floor((y - paint.oy) * paint.S)));
        const q = (Math.min(sh - 1, Math.max(0, qy - sy)) * sw + Math.min(sw - 1, Math.max(0, qx - sx))) * 4;
        col.setRGB(pix[q] / 255, pix[q + 1] / 255, pix[q + 2] / 255, THREE.SRGBColorSpace);
        const v = 1 - T.vary + rnd() * T.vary * 2;
        // some blades yellower (older, drier), some bluer
        const warm = (rnd() - 0.5) * 2 * T.warm;
        const dk = 1 - roughDk * Math.min(1, Math.max(0, (len - 0.55) / 0.45));
        const gr0 = Math.pow(col.r, grade.w) * grade.x;
        const gr1 = Math.pow(col.g, grade.w) * grade.y;
        const gr2 = Math.pow(col.b, grade.w) * grade.z;
        const lum = 0.2126 * gr0 + 0.7152 * gr1 + 0.0722 * gr2;
        const st = sat.x + (sat.y - sat.x) * Math.min(1, Math.max(0, (len - 0.55) / 0.45));
        C[n * 3] = (lum + (gr0 - lum) * st) * v * dk * (1 + warm * 1.6);
        C[n * 3 + 1] = (lum + (gr1 - lum) * st) * v * dk * (1 + warm * 0.4);
        C[n * 3 + 2] = (lum + (gr2 - lum) * st) * v * dk * (1 - warm * 1.2);
        P[n * 3] = x;
        P[n * 3 + 1] = H(x, y) - 0.003;
        P[n * 3 + 2] = y;
        SH[n * 4] = rnd() * Math.PI * 2;
        SH[n * 4 + 1] = h;
        SH[n * 4 + 2] = rough ? (0.006 + rnd() * 0.004) * T.wRough : (0.0035 + rnd() * 0.002) * T.wShort;
        SH[n * 4 + 3] = rnd() * (rough ? 0.45 : 0.25);
        n++;
      }
    }
    const g = this.mesh.geometry;
    g.instanceCount = n;
    g.boundingSphere.center.set(bx, H(bx, by), by);
    g.boundingSphere.radius = Math.max(T.rLong, R_SHORT) + 1;
    for (const a of [this.aPos, this.aShape, this.aCol]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * a.itemSize);
      a.needsUpdate = true;
    }
    this.mesh.visible = n > 0;
    this.count = n;
    this.ms = performance.now() - t0;
  }

  update(seconds, windX, windZ) {
    this.time.value = seconds;
    // blades lean downwind, more in a stronger wind (mph)
    const w = Math.hypot(windX, windZ);
    const k = Math.min(w, 25) / 25 / Math.max(w, 1e-3);
    this.wind.value.set(windX * k * 0.5, windZ * k * 0.5);
  }
}
