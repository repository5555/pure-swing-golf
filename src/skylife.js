// What goes on in the sky, a long way off and very slowly: the clouds creep along, now and then an airliner goes over with its trail
// behind it, and where there's ballooning country there are a few up on a fine day. None of it's ever near, or quick, or makes a sound.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from './util.js';

/** Where people go ballooning: { country: [hole…] } besides the hole it's best known for. */
const BALLOONS = { quailvine: [1, 9, 14], sombra: [3, 12], valcigale: [5, 12], desert: [5, 14], luna: [4, 13], prairie: [6, 15], bluecut: [10] };
const COLORS = [['#a8352c', '#f1e6cf', '#23395f'], ['#1f4f6f', '#efe4c6', '#c99a3c'], ['#bf6a30', '#f3e3c0', '#6f2a2a'], ['#2f5a44', '#e9dfc4', '#c9a552'], ['#6b2a3c', '#e6c9a0', '#23304c'], ['#d6a544', '#f6eeda', '#9c4230']];

const paint = (g, tone) => {
  g = g.index ? g.toNonIndexed() : g;
  const p = g.attributes.position;
  const k = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) {
    const [x, y, z] = [0, 1, 2].map((a) => (p.getComponent(i, a) + p.getComponent(i + 1, a) + p.getComponent(i + 2, a)) / 3);
    c.set(typeof tone === 'string' ? tone : tone(x, y, z));
    for (let j = 0; j < 3; j++) k.set([c.r, c.g, c.b], (i + j) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(k, 3));
  g.deleteAttribute('uv');
  return g;
};

/** A balloon, 1 tall from its mouth to its crown: twenty-four gores, each bellying out a little between its tapes. */
function balloon([a, b, c], kind) {
  const N = 24;
  const rows = [[0.055, 0], [0.13, 0.09], [0.225, 0.22], [0.315, 0.36], [0.375, 0.5], [0.4, 0.62], [0.388, 0.74], [0.33, 0.86], [0.225, 0.945], [0.11, 0.988], [0.001, 1]];
  const P = [];
  const Nn = [];
  const at = (i, j, k) => {
    const [r, y] = rows[j];
    const q = ((i + k) / N) * 6.28318;
    const R = r * (1 + 0.035 * Math.sin(k * Math.PI));
    return [Math.cos(q) * R, y, Math.sin(q) * R];
  };
  const way = (i, j, k) => {
    const [p, n] = [rows[Math.max(0, j - 1)], rows[Math.min(rows.length - 1, j + 1)]];
    const q = ((i + k) / N) * 6.28318 + (k - 0.5) * 0.16;
    const v = new THREE.Vector3(Math.cos(q) * (n[1] - p[1]), p[0] - n[0], Math.sin(q) * (n[1] - p[1])).normalize();
    return [v.x, v.y, v.z];
  };
  for (let i = 0; i < N; i++) for (let j = 0; j < rows.length - 1; j++) for (const k of [0, 0.5]) {
    for (const [u, v] of [[k, j], [k, j + 1], [k + 0.5, j + 1], [k, j], [k + 0.5, j + 1], [k + 0.5, j]]) {
      P.push(...at(i, v, u));
      Nn.push(...way(i, v, u));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
  const body = paint(g, (x, y, z) => {
    const i = Math.floor(((Math.atan2(z, x) / 6.28318 + 1) % 1) * N);
    if (y > 0.965 || y < 0.05) return c;
    if (kind === 0) return i % 4 < 2 ? a : b;
    if (kind === 1) return y > 0.44 && y < 0.68 ? (i % 2 ? b : c) : a;
    return y > 0.8 || y < 0.28 ? a : i % 3 ? b : a;
  });
  const basket = paint(new THREE.BoxGeometry(0.075, 0.06, 0.075).translate(0, -0.15, 0), '#6b4a2e');
  const ropes = [-1, 1].flatMap((s) => [-1, 1].map((t) => paint(new THREE.BoxGeometry(0.004, 0.13, 0.004).translate(s * 0.04, -0.06, t * 0.04), '#3b342c')));
  return mergeGeometries([body, basket, ...ropes]);
}

/** An airliner, its nose along +x, about 1 from tip to tip: a few flat shapes are all that's ever seen of it. */
function airliner() {
  const P = [];
  const tri = (...v) => P.push(...v.flat());
  const quad = (a, b, c, d) => tri(a, b, c, a, c, d);
  const rings = [[0.55, 0.004], [0.5, 0.032], [0.4, 0.05], [-0.25, 0.05], [-0.5, 0.012]];
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < 8; i++) {
    const f = (r, k) => [r[0], Math.sin((k / 8) * 6.283) * r[1], Math.cos((k / 8) * 6.283) * r[1]];
    quad(f(rings[j], i), f(rings[j], i + 1), f(rings[j + 1], i + 1), f(rings[j + 1], i));
  }
  for (const s of [-1, 1]) {
    quad([0.14, -0.02, 0], [-0.08, -0.02, 0], [-0.2, 0.03, s * 0.5], [-0.15, 0.03, s * 0.5]);
    quad([-0.36, 0.02, 0], [-0.48, 0.02, 0], [-0.53, 0.03, s * 0.18], [-0.48, 0.03, s * 0.18]);
    for (let i = 0; i < 6; i++) { const f = (x, k) => [x, -0.05 + Math.sin(k * 1.047) * 0.022, s * 0.17 + Math.cos(k * 1.047) * 0.022]; quad(f(0.1, i), f(0.1, i + 1), f(-0.02, i + 1), f(-0.02, i)); }
  }
  quad([-0.34, 0.04, 0], [-0.48, 0.03, 0], [-0.55, 0.19, 0], [-0.49, 0.19, 0]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  return g;
}

// (it's all far above the clouds: where there's one in the way, by the photo of the sky, it's hidden)
const CLEAR = 'float clear(vec3 d) { vec3 c = skyPhoto(d); return 1.0 - smoothstep(0.72, 0.9, c.r / max(c.b, 0.01)); }';
const TRAIL = 1500; // how long it is (yd, at the size it's drawn)
function trail(sky) {
  const n = 90;
  const at = [];
  const idx = [];
  for (let i = 0; i <= n; i++) {
    const v = (i / n) ** 1.7;
    at.push(v, -1, 0, v, 1, 0);
    if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(idx);
  return new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { ...sky.uniforms, uGone: { value: 0 }, uTint: { value: new THREE.Color('#ffffff') }, uFade: { value: 1 } },
    vertexShader: `
      varying vec2 vAt; varying float vBack; varying float vW; varying vec3 vWay;
      void main() {
        float back = position.x * ${TRAIL.toFixed(1)};
        float w = 1.5 + 17.0 * (1.0 - exp(-back / 620.0));
        vAt = vec2(back, position.y); vBack = back; vW = w;
        // (it lies along -x behind the plane; its width is turned to the camera, and it sinks a little as it ages)
        vec4 p = modelViewMatrix * vec4(-back - 7.0, -back * 0.004, 0.0, 1.0);
        vec3 along = normalize((modelViewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
        p.xyz += normalize(cross(along, normalize(p.xyz))) * position.y * w;
        vWay = (vec4(p.xyz, 0.0) * viewMatrix).xyz;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec3 vWay;
      ${sky.lookup}
      ${CLEAR}
      uniform float uGone; uniform vec3 uTint; uniform float uFade;
      varying vec2 vAt; varying float vBack; varying float vW;
      float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
      float fb(vec2 p) { return n2(p) * 0.55 + n2(p * 2.1 + 7.0) * 0.3 + n2(p * 4.3 + 3.0) * 0.15; }
      void main() {
        float s = uGone - vBack; // where in the air this bit of it was made (it stays there; the plane goes on)
        float y = vAt.y;
        float old = smoothstep(30.0, 900.0, vBack);
        y += (fb(vec2(s * 0.011, 2.0)) - 0.5) * 0.9 * old;
        // two lines to begin with, one from each side, then one soft one
        float two = exp(-pow((abs(y) - 0.42) / 0.2, 2.0));
        float one = exp(-pow(y / 0.5, 2.0));
        float a = mix(two, one, smoothstep(40.0, 260.0, vBack));
        float puff = fb(vec2(s * 0.05, y * 1.6 + 9.0));
        a *= mix(1.0, smoothstep(0.22, 0.72, puff), old * 0.85);
        a *= mix(0.92, 0.34, old) * (1.0 - smoothstep(900.0, ${TRAIL.toFixed(1)}, vBack)) * smoothstep(0.0, 5.0, vBack) * uFade;
        a *= 1.0 - smoothstep(0.75, 1.0, abs(vAt.y));
        gl_FragColor = vec4(uTint, a * clear(vWay));
        #include <colorspace_fragment>
      }`,
  }));
}

export class SkyLife {
  /** sky: { uniforms, lookup }: the photo sky, and the shader that looks it up (see skyPhoto in view3d.js). */
  constructor(scene, sky) {
    this.sky = sky;
    this.drift = sky.uniforms.uSkyGo.value;
    this.far = new THREE.Group(); // (goes where the camera does: it's too far off ever to get nearer)
    this.near = new THREE.Group();
    this.far.visible = this.near.visible = false;
    scene.add(this.far, this.near);
    this.amount = 1;
  }

  /** A new hole, or time of day. o: { at: the green {x, y}, ahead: the way you look at it, star: is it the one the course is known for, time, haze } */
  set(hole, o) {
    this.hole = hole;
    this.o = o;
    const key = `${hole.land}|${hole.number}|${hole.seed}`;
    if (key !== this.key) {
      this.key = key;
      this.from = null;
      const rnd = (this.rnd = mulberry32(hole.seed * 29 + 3));
      const q = rnd() * 6.283;
      this.wind = [Math.cos(q), Math.sin(q)];
      this.up = !!BALLOONS[hole.land] && (o.star || BALLOONS[hole.land].includes(hole.number));
      // (a jet on one hole in three or so; not along with the balloons)
      this.jet = !this.up && !hole.range && rnd() < 0.36 ? { at: o.ahead + (rnd() - 0.5) * 0.5, side: rnd() < 0.5 ? -1 : 1, lean: (rnd() - 0.3) * 0.7, s: -380 + rnd() * 260, high: 400 + rnd() * 90 } : null;
    }
    this.build();
  }

  build() {
    const { o } = this;
    for (const m of this.near.children) m.geometry.dispose();
    this.near.clear();
    if (this.up && this.amount >= 0.6) {
      const rnd = mulberry32(this.hole.seed * 7 + 11);
      const mat = new THREE.MeshLambertMaterial({ vertexColors: true, fog: false });
      // (the air between, and the sun through the cloth of it)
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.uHaze = { value: o.haze };
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vFar;').replace('#include <project_vertex>', '#include <project_vertex>\nvFar = -mvPosition.z;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFar; uniform vec3 uHaze;').replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight + diffuseColor.rgb * 0.16, uHaze, clamp(vFar / 3600.0, 0.0, 0.34));\n#include <opaque_fragment>');
      };
      const n = o.star ? 7 : 3;
      for (let i = 0; i < n; i++) {
        const m = new THREE.Mesh(balloon(COLORS[(i * 5 + Math.floor(rnd() * 2) + this.hole.number) % COLORS.length], i % 3), mat);
        const far = 480 + (i / n) * 430 + rnd() * 60;
        const a = o.ahead + ((i + 0.5) / n - 0.5) * (o.star ? 1.0 : 0.7) * (i % 2 ? 1 : -1) + (rnd() - 0.5) * 0.14;
        m.scale.setScalar(23 + rnd() * 4);
        m.userData = { x: o.at.x + Math.cos(a) * far, y: far * Math.tan(0.1 + rnd() * 0.13), z: o.at.y + Math.sin(a) * far, k: rnd() * 6, v: 0.7 + rnd() * 0.5 };
        m.rotation.y = rnd() * 6;
        this.near.add(m);
      }
    }
    if (this.jet && this.amount >= 0.35 && !this.plane) {
      this.plane = new THREE.Mesh(airliner(), new THREE.ShaderMaterial({
        side: THREE.DoubleSide, transparent: true, uniforms: { ...this.sky.uniforms, color: { value: new THREE.Color() } },
        vertexShader: 'varying vec3 vWay; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vWay = (vec4(p.xyz, 0.0) * viewMatrix).xyz; gl_Position = projectionMatrix * p; }',
        fragmentShader: `varying vec3 vWay; uniform vec3 color; ${this.sky.lookup} ${CLEAR} void main() { gl_FragColor = vec4(color, clear(vWay));\n#include <colorspace_fragment>\n}`,
      }));
      this.plane.scale.setScalar(8);
      this.trail = trail(this.sky);
      this.trail.frustumCulled = false;
      this.far.add(this.plane, this.trail);
    }
    if (this.trail) {
      const dusk = o.time === 'dusk';
      this.trail.material.uniforms.uTint.value.set(dusk ? '#ffd9b8' : o.time === 'morning' ? '#fff1de' : '#fbfdff');
      this.plane.material.uniforms.color.value.set(dusk ? '#e8c6a8' : '#e4eaf0');
    }
  }

  /** v: 0 to 1: nothing, the clouds, then the jets, then all of it. */
  level(v) {
    if (v === this.amount) return;
    this.amount = v;
    if (this.hole) this.build();
  }

  update(camera, now) {
    if (!this.hole) return;
    this.from ??= now;
    const t = now - this.from;
    // (they go along steadily for a good while, then ever more slowly, so the photo's never pulled far out of shape)
    const go = this.amount >= 0.1 ? 0.24 * (1 - Math.exp(-t * 0.0062)) : 0;
    this.drift.set(this.wind[0] * go, this.wind[1] * go);
    this.near.visible = this.near.children.length > 0;
    for (const m of this.near.children) {
      const u = m.userData;
      m.position.set(u.x + this.wind[0] * t * 0.42 * u.v, u.y + Math.sin(t * 0.045 + u.k) * 1.6 + t * 0.02, u.z + this.wind[1] * t * 0.42 * u.v);
      m.rotation.y = u.k + t * 0.006;
    }
    const J = this.jet;
    const s = J ? J.s + t * 5.5 : 0;
    this.far.visible = !!J && this.amount >= 0.35 && s < 2600;
    if (!this.far.visible) return;
    this.far.position.copy(camera);
    const D = 1480;
    const way = J.at + (Math.PI / 2) * J.side + J.lean * J.side;
    const [x, z] = [Math.cos(J.at) * D + Math.cos(way) * s, Math.sin(J.at) * D + Math.sin(way) * s];
    for (const m of [this.plane, this.trail]) {
      m.position.set(x, J.high, z);
      m.rotation.y = -way;
    }
    this.plane.visible = Math.hypot(x, z) < 2300;
    this.trail.material.uniforms.uGone.value = J.s + 4000 + t * 5.5;
    this.trail.material.uniforms.uFade.value = 1 - THREE.MathUtils.smoothstep(s, 1900, 2600);
  }
}
