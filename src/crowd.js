// The gallery: people along the ropes, watching. Those near you are there in three dimensions (see folk.js); the rest are each one flat picture of the
// same people that always faces the camera, as the far trees are, lit by the sun from wherever it is. Their clothes are plain grey and dyed here, so
// hardly any two are dressed the same. All the pictures together are one thing to draw, and the graphics chip does the work of turning them to
// watch the ball and of their clapping, so a few thousand cost next to nothing.
import * as THREE from 'three';
import { mulberry32, dist } from './util.js';
import { openGround, openMap, inStand } from './course.js';
import { Folk, loadFolk, takePictures, LIT, FOLK, DOWN, HATS } from './folk.js';
import { mannerOf, CROWDS } from './manner.js';
import { Paddle } from './marshal.js';

export const GALLERY = { grow: 'Fits the Moment', small: 'Small', medium: 'Medium', large: 'Large', huge: 'Huge', off: 'Off' };
const SIZES = { small: 90, medium: 300, large: 750, huge: 1600 };
const MOST = SIZES.huge;
const SEATS = 4200; // (and this many more, sitting in grandstands)
const FEW = 35; // whoever turns up for a beginner
const ACROSS = FOLK;
/** How real they are: how many of the nearest are drawn in full, with a bit less to them, and with less again, and how far off that goes on (yd). */
export const REAL = { auto: 'Automatic', light: 'Light', good: 'Good', better: 'Better', best: 'Best' };
const NEAR = { light: [0, 0, 0, 0], good: [8, 30, 80, 62], better: [20, 70, 230, 100], best: [70, 160, 420, 150] };
const USUAL = { phone: 'good', basic: 'good', low: 'good', medium: 'good', high: 'better' };
// (who's who: see devtest/folk.js, which makes them)
const WHO = { man: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], woman: [14, 15, 16, 17, 18, 19, 20, 21, 22, 23], child: [24, 25, 26, 27], sat: [28, 29, 30], grass: [31, 32, 33], marshal: [34, 36], press: [35] };
// (those in a cap, in a hat with a brim, in a visor, and with nothing on their heads)
const HEADS = [[0, 1, 2, 3, 6, 7, 8, 11, 12, 18, 20], [4, 13, 16, 22], [10, 14], [5, 9, 15, 17, 19, 21, 23]];
// What they wear: [colour, how common]. Plenty of white and navy, as there is, then everything else, none of it loud.
const TOPS = { man: [['#e6e3da', 15], ['#26324d', 9], ['#a9c4dc', 7], ['#3f6ea5', 6], ['#8d2f34', 4], ['#2f5a45', 5], ['#33353a', 7], ['#9aa1a6', 6], ['#c9b48d', 4], ['#c77f5a', 2], ['#7fa08a', 4], ['#d8a7a0', 2], ['#5b4a6b', 1.5], ['#d9b65c', 1.5], ['#4f7f8c', 4]], woman: [['#e8e4db', 14], ['#26324d', 6], ['#e3b3b0', 5], ['#a8cbd8', 5], ['#b5414a', 4], ['#33353a', 6], ['#8fb29a', 4], ['#d7cbe0', 3], ['#3f7f86', 4], ['#e6cf94', 3], ['#c46a52', 2.5], ['#567bb0', 4]], marshal: [['#1f4a6e', 1]], press: [['#d9a93c', 1]] };
const LOWS = { man: [['#c2ae88', 12], ['#2a3347', 9], ['#8b8f93', 7], ['#e6e2d8', 5], ['#3a3b3e', 7], ['#5f6a78', 5], ['#7d7656', 4], ['#a98f68', 4]], woman: [['#f0ede6', 9], ['#2a3347', 7], ['#c9b795', 6], ['#47566e', 6], ['#36373b', 6], ['#b98f92', 2], ['#8fa3b5', 3], ['#7a8a6c', 2]], marshal: [['#cbb994', 1]], press: [['#2b2d31', 1]] };
const line = (c) => new THREE.Color(c);
const DYES = {};
for (const [k, T] of [['tops', TOPS], ['lows', LOWS]]) DYES[k] = Object.fromEntries(Object.entries(T).map(([who, list]) => [who, list.map(([c, n]) => [line(c), n])]));
/** What's worn at a course: how likely each of them is, and the colours about. */
const wardrobe = (land) => {
  const C = CROWDS[mannerOf(land).crowd] || CROWDS.north;
  if (C.ready) return C.ready;
  const odds = {};
  HEADS.forEach((list, k) => list.forEach((w) => (odds[w] = C.hats[k])));
  const list = (own, all) => [...own.map(([c, n]) => [line(c), n * 1.6]), ...all.map(([c, n]) => [c, n * 0.3])];
  const of = (kind, r) => {
    const from = WHO[kind];
    let k = r * from.reduce((a, w) => a + (odds[w] ?? 1), 0);
    return from.find((w) => (k -= odds[w] ?? 1) <= 0) ?? from[0];
  };
  const tops = { man: list(C.tops, DYES.tops.man), woman: list(C.tops, DYES.tops.woman), press: DYES.tops.press };
  const lows = { man: list(C.lows, DYES.lows.man), woman: list(C.lows, DYES.lows.woman), press: DYES.lows.press };
  return (C.ready = { of, tops, lows, caps: C.caps.map(line) });
};
/** One of them, a shade lighter or darker, in one number (see unpack in the shader). r1, r2: 0 to 1. */
const dye = (list, r1, r2) => {
  let k = r1 * list.reduce((a, q) => a + q[1], 0);
  const c = (list.find((q) => (k -= q[1]) <= 0) || list[0])[0];
  const by = 0.86 + 0.28 * r2;
  const b = (v) => Math.round(255 * Math.sqrt(Math.min(1, v * by)));
  return b(c.r) * 65536 + b(c.g) * 256 + b(c.b);
};

const PERSON = `
  attribute vec4 aAt;  // where, and a number of their own
  attribute vec4 aWho; // which picture, how tall, how far down the ground is at the tip of their shadow, how much sun they're in
  attribute vec2 aDye; // what colour they've on, top and bottom
  attribute vec2 aDo; // those drawn in full (see folk.js): which way they're facing, and which pose they're in; -1: not one of them`;

/** What they're doing, and which picture of it, seen from the direction `to`. Used for the person, and again from the sun for the shadow. */
const ACTS = `
      uniform vec3 uBall; uniform vec3 uSlow; uniform float uIdle; uniform float uTime; uniform float uClap; uniform float uUp; uniform float uFilm; uniform vec4 uFrom;
      float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
`;
const DOING = `        // which way they face: towards the ball, more or less
        // (some are quicker to turn than others)
        vec2 b = mix(uBall.xz, uSlow.xz, h1(s + 13.0)) - aAt.xz;
        float face = atan(b.x, b.y) + (h1(s + 3.0) - 0.5) * 0.7;
        // while nothing's happening, now and then one turns to whoever's beside them for a bit
        float beat = uTime / (6.0 + 6.0 * h1(s + 11.0)) + h1(s + 12.0) * 9.0;
        float now = floor(beat);
        float g0 = h1(s + now * 0.37 - 0.37);
        float g1 = h1(s + now * 0.37);
        face += uIdle * mix(g0 < 0.3 ? g0 * 9.0 - 1.35 : 0.0, g1 < 0.3 ? g1 * 9.0 - 1.35 : 0.0, smoothstep(0.0, 0.1, beat - now));
        float a = face - atan(to.x, to.y);
        a = mod(a + 3.14159265, 6.2831853) - 3.14159265;
        float turned = abs(a);
        // what they're doing: most of them the same thing, those nearest the shot the most
        float near = 1.0 - smoothstep(uFrom.w * 0.5, uFrom.w, distance(aAt.xz, uFrom.xz));
        float k = h1(s + 7.0);
        float up = uUp * near;
        float clap = uClap * near;
        float pose = 0.0;
        float hop = 0.0;
        if (k < up) {
          pose = 3.0;
          hop = max(0.0, sin(uTime * (7.0 + 3.0 * h1(s)) + s * 50.0)) * 0.16 * up * step(0.4, h1(s + 2.0));
        } else if (k < up + clap) pose = fract(uTime * (2.6 + 1.2 * h1(s + 1.0)) + h1(s + 2.0)) < 0.5 ? 1.0 : 2.0;
        // (and those the ball's near have a phone up)
        else if (h1(s + 17.0) < uFilm * (1.0 - smoothstep(25.0, 60.0, distance(aAt.xz, uBall.xz) + 15.0 * h1(s + 18.0)))) pose = 4.0;
        if (aDo.y > -0.5) {
          pose = aDo.y;
          hop = 0.0;
          a = mod(aDo.x - atan(to.x, to.y) + 3.14159265, 6.2831853) - 3.14159265;
          turned = abs(a);
        }
        // (arms up: a taller picture)
        float arms = step(2.5, pose);
        float row = (pose < 0.5 ? 0.0 : 6.0 + pose * 7.0) + floor(turned / 3.14159265 * (pose < 0.5 ? 12.0 : 6.0) + 0.5);
        float half2 = step(${DOWN}.0 - 0.5, row);
        row -= half2 * ${DOWN}.0;
        vec2 size = mix(vec2(0.95, 2.2), vec2(1.0936, 2.5), arms);
        float flip = a < 0.0 ? -1.0 : 1.0;`;

function peopleMaterial(light) {
  const m = new THREE.ShaderMaterial({
    fog: true,
    alphaToCoverage: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      { uPic: { value: null }, uWay: { value: null }, uBall: { value: new THREE.Vector3() }, uSlow: { value: new THREE.Vector3() }, uIdle: { value: 1 }, uTime: { value: 0 }, uClap: { value: 0 }, uUp: { value: 0 }, uFilm: { value: 0 }, uFrom: { value: new THREE.Vector4(0, 0, 0, 1e4) } },
    ]),
    vertexShader: `${PERSON}${ACTS}
      uniform vec3 uHat[6];
      varying vec3 vTop; varying vec3 vLow; varying vec3 vHat; varying float vY; varying vec3 vSide;
      vec3 unpack(float n) { vec3 c = vec3(floor(n / 65536.0), mod(floor(n / 256.0), 256.0), mod(n, 256.0)) / 255.0; return c * c; }
      varying vec2 vUv; varying float vLit;
      #include <fog_pars_vertex>
      void main() {
        float s = aAt.w;
        vec3 cam = cameraPosition - aAt.xyz;
        float far = length(cam.xz);
        vec2 to = cam.xz / max(far, 1e-3);
        ${DOING}
        vec2 q = position.xy;
        vec2 side = vec2(to.y, -to.x);
        vec3 at = aAt.xyz;
        float sway = sin(uTime * (0.5 + 0.5 * h1(s + 5.0)) + s * 60.0) * 0.025 * q.y;
        at.xz += side * (q.x * size.x + sway) * aWho.y;
        at.y += q.y * size.y * aWho.y + hop;
        // (never one of them up against the lens; and not those who are there in full)
        float seen = step(4.5, far) * step(aDo.y, -0.5);
        vUv = vec2((aWho.x + half2 * ${ACROSS}.0 + 0.5 + q.x * flip * 0.98) / ${ACROSS * 2}.0, 1.0 - (row + 1.0 - q.y * 0.995) / ${DOWN}.0);
        vLit = aWho.w;
        vSide = vec3(side, flip);
        vTop = unpack(aDye.x);
        vLow = unpack(aDye.y);
        vHat = uHat[int(fract(s * 37.7) * 5.999)];
        vY = q.y * size.y;
        vec4 mvPosition = viewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * mvPosition * seen + vec4(0.0, 0.0, -2.0, 0.0) * (1.0 - seen);
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform sampler2D uPic; uniform sampler2D uWay;
      varying vec2 vUv; varying float vLit; varying vec3 vTop; varying vec3 vLow; varying vec3 vHat; varying float vY; varying vec3 vSide;
      #include <common>
      #include <fog_pars_fragment>
      ${LIT}
      void main() {
        vec4 t = texture2D(uPic, vUv);
        float a = clamp((t.a - 0.45) / max(fwidth(t.a), 0.001) + 0.5, 0.0, 1.0);
        if (a < 0.02) discard;
        float by = 1.0 / max(t.a, 0.1);
        vec3 c = t.rgb * by;
        c *= c;
        vec3 c0 = c;
        vec4 w = texture2D(uWay, vUv) * by;
        // (what they're wearing is a plain grey: dyed here)
        float cloth = clamp(w.b + w.a, 0.0, 1.0);
        c = mix(c, c * (vTop * w.b + vLow * w.a) / max(0.42 * (w.b + w.a), 0.001), cloth);
        c = mix(c, c0 * vHat / 0.42, smoothstep(0.6, 0.9, min(w.b, w.a)));
        // which way that bit of them faces, and the light on it
        vec2 n = w.rg * 2.0 - 1.0;
        n.x *= vSide.z;
        vec2 to = vec2(-vSide.y, vSide.x);
        float out1 = sqrt(max(0.0, 1.0 - dot(n, n)));
        vec3 N = normalize(vec3(vSide.x * n.x + to.x * out1, n.y, vSide.y * n.x + to.y * out1));
        gl_FragColor = vec4(c * daylight(N, vLit, 0.8 + 0.2 * smoothstep(0.0, 1.1, vY)), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  Object.assign(m.uniforms, light, { uHat: { value: HATS } });
  return m;
}

/** Their shadows: the picture of them as the sun sees them, laid down on the grass, softer the farther from their feet; and the dark under their shoes. */
function shadeMaterial(sun, people) {
  const l = Math.hypot(sun.x, sun.z);
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -6,
    uniforms: { ...people.uniforms, uAway: { value: new THREE.Vector3(-sun.x / l, -sun.z / l, l / sun.y) } }, // (the same ones, so they move together)
    vertexShader: `${PERSON}${ACTS}
      uniform vec3 uAway; varying vec2 vUv; varying vec2 vAt; varying float vUp; varying float vFade; varying float vSun;
      void main() {
        float s = aAt.w;
        vec2 to = -uAway.xy;
        ${DOING}
        float tall = size.y * uAway.z * aWho.y;
        // (it starts a little behind them, for the dark round their feet)
        float along = mix(-0.5, tall, position.y);
        float wide = size.x * 1.05 * aWho.y;
        vec3 at = aAt.xyz;
        at.xz += uAway.xy * along + vec2(to.y, -to.x) * position.x * wide;
        at.y += aWho.z * clamp(along / max(tall, 0.1), 0.0, 1.0) + 0.02;
        vUp = along / tall;
        vAt = vec2(position.x * wide, along);
        vUv = vec2((aWho.x + half2 * ${ACROSS}.0 + 0.5 + position.x * flip * 0.98) / ${ACROSS * 2}.0, 1.0 - (row + 1.0 - vUp * 0.995) / ${DOWN}.0);
        vSun = smoothstep(0.55, 0.9, aWho.w);
        float far = distance(cameraPosition.xz, aAt.xz);
        vFade = 1.0 - smoothstep(130.0, 200.0, far);
        gl_Position = far > 200.0 || far < 4.5 ? vec4(0.0, 0.0, -2.0, 0.0) : projectionMatrix * viewMatrix * vec4(at, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D uPic; varying vec2 vUv; varying vec2 vAt; varying float vUp; varying float vFade; varying float vSun;
      void main() {
        float a = vUp > 0.004 ? texture2D(uPic, vUv, 0.6 + 2.2 * vUp).a * (0.6 - 0.14 * vUp) * vSun : 0.0;
        vec2 d = vAt / vec2(0.34, 0.3);
        a = max(a, 0.52 * exp(-dot(d, d) * 1.6));
        gl_FragColor = vec4(0.015, 0.025, 0.045, a * vFade);
      }`,
  });
}

/** A golf umbrella: eight panels, turn about in white and its own colour, on a stick. A yard and a third across; up at the height of whoever's holding it. */
function brolly() {
  const p = [];
  const n = [];
  const c = [];
  const idx = [];
  const P = 8;
  const rings = [[0, 0.3], [0.3, 0.25], [0.52, 0.14], [0.68, 0]];
  for (let i = 0; i < P; i++) {
    const at = p.length / 3;
    for (const [r, y] of rings) for (const e of [0, 0.5, 1]) {
      const a = ((i + e) / P) * Math.PI * 2;
      const q = r * (e === 0.5 ? 0.95 : 1);
      p.push(Math.cos(a) * q, y - (e === 0.5 ? 0 : 0.025 * r), Math.sin(a) * q);
      n.push(Math.cos(a) * r, 0.75, Math.sin(a) * r);
      c.push(...(i % 2 ? [0, 0, 0] : [1, 1, 1]));
    }
    for (let k = 0; k < rings.length - 1; k++) for (const e of [0, 1]) {
      const v = at + k * 3 + e;
      idx.push(v, v + 1, v + 3, v + 1, v + 4, v + 3);
    }
  }
  const s = p.length / 3;
  for (const [x, z] of [[-0.012, 0], [0.012, 0], [0, -0.012], [0, 0.012]]) for (const y of [-0.95, 0.34]) {
    p.push(x, y, z);
    n.push(0, 0.3, 1);
    c.push(-1, -1, -1);
  }
  idx.push(s, s + 2, s + 1, s + 1, s + 2, s + 3, s + 4, s + 6, s + 5, s + 5, s + 6, s + 7);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('aPanel', new THREE.Float32BufferAttribute(c, 3));
  g.setIndex(idx);
  return g;
}
const BROLLIES = 48;
const BRIGHT = ['#1f3f6e', '#1d5a3f', '#9c2b2b', '#22252b', '#2b6f8c', '#c08a2e', '#1f3f6e', '#1d5a3f'].map((c) => new THREE.Color(c));
function brollyMaterial(sun) {
  return new THREE.ShaderMaterial({
    fog: true,
    side: THREE.DoubleSide,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uLight: { value: new THREE.Vector3(1, 1, 1) }, uSun: { value: new THREE.Vector3(sun.x, sun.y, sun.z).normalize() } }]),
    vertexShader: `
      attribute vec4 aAt; // where, and which way it's leaning
      attribute vec4 aTint; // its colour, and how much sun it's in
      attribute vec3 aPanel;
      uniform vec3 uSun; varying vec3 vC; varying vec3 vUnder;
      #include <fog_pars_vertex>
      void main() {
        float a = aAt.w;
        vec2 lean = vec2(cos(a), sin(a)) * 0.2;
        vec3 q = position;
        q.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * q.xz;
        vec3 n = normalize(vec3(mat2(cos(a), sin(a), -sin(a), cos(a)) * normal.xz, normal.y).xzy + vec3(lean.x, 0.0, lean.y));
        q.xz += lean * (q.y + 0.9);
        q.y -= dot(q.xz - lean * (q.y + 0.9), lean);
        vec3 col = aPanel.x < -0.5 ? vec3(0.03) : aPanel.x > 0.5 ? vec3(0.86, 0.85, 0.8) : aTint.rgb;
        vC = col * (0.34 + 0.72 * max(0.0, dot(n, uSun)) * aTint.w);
        vUnder = col * vec3(0.2, 0.22, 0.25) * 1.4; // (the light coming through it)
        vec4 mvPosition = viewMatrix * vec4(q + aAt.xyz, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform vec3 uLight; varying vec3 vC; varying vec3 vUnder;
      #include <common>
      #include <fog_pars_fragment>
      void main() {
        gl_FragColor = vec4((gl_FrontFacing ? vUnder : vC) * uLight, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

/** The ropes and their stakes. Let down on the ground where the ball's going to be played through. */
function ropeMaterial() {
  return new THREE.ShaderMaterial({
    fog: true,
    alphaToCoverage: true,
    side: THREE.DoubleSide,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uFar: { value: 45 }, uGate: { value: new THREE.Vector4(0, 0, 0, 1) }, uLight: { value: new THREE.Vector3(1, 1, 1) } }]),
    vertexShader: `
      attribute vec4 aUp; // how high off the ground, which edge of it this is, half its thickness, stake or rope
      uniform vec4 uGate; uniform float uFar; varying float vA; varying float vStake;
      #include <fog_pars_vertex>
      void main() {
        vec3 at = position;
        vec2 d = at.xz - uGate.xy;
        float s = dot(d, uGate.zw);
        float open = (1.0 - smoothstep(5.0, 8.0, abs(d.x * uGate.w - d.y * uGate.z) - max(s, 0.0) * 0.05)) * step(-14.0, s) * step(s, uFar);
        at.y += aUp.x * (1.0 - open) + 0.02;
        // (never thinner than the screen can show: fainter instead)
        float far = distance(cameraPosition, at);
        float thick = max(aUp.z, far * 0.0007);
        vA = aUp.z / thick;
        vStake = aUp.w;
        if (aUp.w < 0.5) at.y += aUp.y * thick;
        else {
          vec2 to = normalize(cameraPosition.xz - at.xz);
          at.xz += vec2(to.y, -to.x) * aUp.y * thick;
        }
        vec4 mvPosition = viewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform vec3 uLight; varying float vA; varying float vStake;
      #include <common>
      #include <fog_pars_fragment>
      void main() {
        gl_FragColor = vec4(mix(vec3(0.6, 0.57, 0.46), vec3(0.012, 0.05, 0.028), vStake) * uLight, vA);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

/**
 * Where they can stand on this hole, the best places first: { x, z, y, seed, who, tall }, and the ropes in front of them.
 * H: the ground's height.
 */
export function lineUp(hole, H, most, sun = { x: -18, y: 30, z: -12 }) {
  const rnd = mulberry32(hole.seed * 31 + 9);
  const out = [];
  const ropes = [];
  // the trunks (and cactuses) to stand clear of
  const cells = new Map();
  for (const t of hole.trees || []) {
    const k = Math.floor(t.x / 4) + ',' + Math.floor(t.y / 4);
    cells.has(k) ? cells.get(k).push(t) : cells.set(k, [t]);
  }
  const clear = (x, y) => {
    const a = Math.floor(x / 4);
    const b = Math.floor(y / 4);
    for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) for (const t of cells.get(i + ',' + j) || []) if (dist(t.x, t.y, x, y) < (t.bush || t.as === 'gorse' ? 1.6 : 0.95)) return false;
    return true;
  };
  const dry = (x, y) => !hole.world || (hole.coastDist(x, y) > 5 && hole.world(x, y).cliff < 0.05);
  const steep = (x, y) => Math.hypot(H(x + 1, y) - H(x - 1, y), H(x, y + 1) - H(x, y - 1)) / 2;
  const open = {};
  const fits = (x, y, r) => (open[r] ??= openMap(hole, r))(x, y) && dry(x, y);
  const { w, h } = hole.bounds;
  // (on the property, and not under a grandstand or with a wall of one in front of them)
  const inside = (x, y) => x > -14 && y > -14 && x < w + 14 && y < h + 14 && !(hole.standsUp && inStand(hole, x, y, 2.2));

  /**
   * Can you see from here? to: [x, y, how far down it you can be] …, any one of them will do. null: no, there's a hill in the way, or it's all up above
   * you. Otherwise how much better a place it is for looking down on it (0 to 1.5).
   */
  const view = (x, y, to) => {
    const eye = H(x, y) + 1.75;
    let best = null;
    for (const [tx, ty, low] of to) {
      const l = dist(x, y, tx, ty);
      const at = H(tx, ty) + 0.35;
      if (at - eye > low) continue;
      const n = Math.min(24, Math.max(4, Math.round(l / 2.5)));
      let ok = true;
      for (let i = 1; ok && i < n; i++) {
        const t = i / n;
        ok = H(x + (tx - x) * t, y + (ty - y) * t) < eye + (at - eye) * t;
      }
      if (ok) best = Math.max(best ?? 0, Math.min(1.5, (eye - 1.75 - at) * 0.3));
    }
    return best;
  };
  /**
   * People in rows behind a rope: line = [[x, y, outward x, outward y]], step by step along it. rows: how deep; draw: how good a
   * place it is (0 the best), apart: how close together.
   */
  const fill = (line, rows, draw, apart, to) => {
    let knot = 0;
    let next = 0;
    for (let i = 0; i < line.length; i++) {
      // (in twos and threes and little knots of people, with gaps between, rather than evenly spread)
      if (i >= next) {
        knot = rnd() * rnd() * 9;
        next = i + 3 + Math.floor(rnd() * 9);
      }
      const p = line[i];
      if (!p) continue;
      for (let r = 0; r < rows; r++) {
        if (rnd() > apart) continue;
        const o = 1.1 + r * 0.8 + rnd() * 0.4;
        const j = (rnd() - 0.5) * 0.7;
        const x = p[0] + p[2] * o - p[3] * j;
        const y = p[1] + p[3] * o + p[2] * j;
        if (!inside(x, y) || !clear(x, y) || !fits(x, y, 0.6) || steep(x, y) > 0.62) continue;
        const v = to ? view(x, y, to) : 0;
        if (v == null) continue;
        out.push({ x, z: y, r, rank: draw + r * 0.34 + knot + rnd() * 1.1 - v });
      }
    }
    // the rope: straight runs from stake to stake
    let run = [];
    const close = () => run.length > 5 && ropes.push(run);
    for (const p of line) {
      if (p) run.push(p);
      else {
        close();
        run = [];
      }
    }
    close();
  };
  /** Smooth out a line of offsets, never closer in than it has to be. */
  const ease = (d, k, round) => {
    const n = d.length;
    const at = (i) => (round ? d[(i + n) % n] : d[Math.min(n - 1, Math.max(0, i))]);
    const wide = d.map((_, i) => {
      let m = 0;
      for (let j = -k; j <= k; j++) m = Math.max(m, at(i + j));
      return m;
    });
    const w2 = (i) => (round ? wide[(i + n) % n] : wide[Math.min(n - 1, Math.max(0, i))]);
    return d.map((_, i) => {
      let s = 0;
      for (let j = -k; j <= k; j++) s += w2(i + j);
      return s / (2 * k + 1);
    });
  };
  /** From a place, outwards until there's room behind the rope. */
  const reach = (x, y, dx, dy, from, to, room) => {
    for (let o = from; o < to; o += 1) if (fits(x + dx * o, y + dy * o, room)) return o;
    return to;
  };

  // round the green, but for the way in
  const g = hole.greenCenter || hole.pin;
  const cl = hole.centerline;
  const back = cl[Math.max(0, cl.length - 2)];
  const inTo = Math.atan2(back[1] - g.y, back[0] - g.x);
  const N = 110;
  const ring = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    ring.push(reach(g.x, g.y, Math.cos(a), Math.sin(a), 8, 44, 5));
  }
  const eased = ease(ring, 3, true);
  const line = [];
  for (let k = 0; k < N; k++) {
    // (from one side of the way in, round the back to the other; about a step apart)
    const u = k / N;
    const a = inTo + 0.62 + u * (Math.PI * 2 - 1.24);
    const at = (((a / (Math.PI * 2)) % 1) + 1) % 1;
    const o = eased[Math.round(at * N) % N];
    const steps = Math.max(1, Math.round((o * (Math.PI * 2 - 1.24)) / N / 0.72));
    for (let q = 0; q < steps; q++) {
      const b = a + ((q / steps) * (Math.PI * 2 - 1.24)) / N;
      const x = g.x + Math.cos(b) * o;
      const y = g.y + Math.sin(b) * o;
      line.push(o < 43 && inside(x, y) && dry(x, y) ? [x, y, Math.cos(b), Math.sin(b)] : null);
    }
  }
  fill(line, 9, 0, 0.94, [[g.x, g.y, 1.4], [hole.pin.x, hole.pin.y, 1.4]]);

  // round the tee: down both sides of it, a little way out in front, and behind
  const { tee } = hole;
  const next = cl[1] || [g.x, g.y];
  const l0 = dist(tee.x, tee.y, next[0], next[1]);
  const fx = (next[0] - tee.x) / l0;
  const fy = (next[1] - tee.y) / l0;
  const onTee = [[tee.x, tee.y, -0.7]]; // (never from down the bank: from somewhere they can see his feet)
  for (const s of [-1, 1]) {
    // (as near as the ground lets them have a good view of it)
    let most = null;
    for (const out0 of [11, 9, 7.5, 14, 18]) {
      const ln = [];
      let good = 0;
      for (let k = -11; k < 24; k += 0.72) {
        const o = out0 + Math.max(0, k - 6) * 0.16;
        const x = tee.x + fx * k - fy * s * o;
        const y = tee.y + fy * k + fx * s * o;
        const ok = inside(x, y) && dry(x, y) && view(x - fy * s * 1.5, y + fx * s * 1.5, onTee) != null;
        good += ok;
        ln.push(ok ? [x, y, -fy * s, fx * s] : null);
      }
      if (!most || good > most.good * 1.15) most = { good, ln };
    }
    fill(most.ln, 5, 0.6, 0.9, onTee);
  }
  const bk = [];
  for (let o = -10.5; o < 10.5; o += 0.72) {
    const x = tee.x - fx * 12.5 - fy * o;
    const y = tee.y - fy * 12.5 + fx * o;
    bk.push(inside(x, y) && dry(x, y) && view(x - fx * 1.5, y - fy * 1.5, onTee) != null ? [x, y, -fx, -fy] : null);
  }
  fill(bk, 4, 1.2, 0.9, onTee);

  // down both sides of the hole
  const close = ropes.length; // (the ropes so far: by the green and the tee)
  let total = 0;
  const legs = cl.slice(1).map((p, i) => {
    const a = cl[i];
    const l = dist(a[0], a[1], p[0], p[1]);
    total += l;
    return { a, l, dx: (p[0] - a[0]) / l, dy: (p[1] - a[1]) / l, s: total - l };
  });
  const STEP = 2.5;
  const from = hole.par === 3 ? 34 : 60;
  for (const s of [-1, 1]) {
    const pts = [];
    const offs = [];
    let nx = null;
    let ny = 0;
    for (let d = from; d < total - 6; d += STEP) {
      const e = legs.find((q) => d <= q.s + q.l) || legs[legs.length - 1];
      // (turning the corners of the hole gently)
      nx = nx == null ? -e.dy * s : nx * 0.85 - e.dy * s * 0.15;
      ny = ny * 0.85 + e.dx * s * (nx == null || !pts.length ? 1 : 0.15);
      const l = Math.hypot(nx, ny) || 1;
      const x = e.a[0] + e.dx * (d - e.s);
      const y = e.a[1] + e.dy * (d - e.s);
      pts.push([x, y, nx / l, ny / l, d]);
      offs.push(reach(x, y, nx / l, ny / l, 10, 58, 7));
    }
    if (pts.length < 6) continue;
    const off = ease(offs, 4, false);
    const ln = [];
    for (let i = 0; i < pts.length - 1; i++)
      for (let q = 0; q < 3; q++) {
        const t = q / 3;
        const [x, y, ax, ay] = [0, 1, 2, 3].map((c) => pts[i][c] + (pts[i + 1][c] - pts[i][c]) * t);
        const o = off[i] + (off[i + 1] - off[i]) * t;
        const px = x + ax * o;
        const py = y + ay * o;
        const near = dist(px, py, g.x, g.y);
        const last = line.length && near < 30; // (that's the green's own rope)
        // (they want to see the hole in front of them, and either back to where it came from or on to where it's going)
        ln.push(o < 57 && !last && inside(px, py) && dry(px, py) && view(px + ax * 1.5, py + ay * 1.5, [[x, y, 1]]) != null ? [px, py, ax, ay] : null);
      }
    // thickest where the drives come down and on up to the green
    const parts = [
      [0, 0.45, 2, 5.5],
      [0.45, 0.8, 4, 3],
      [0.8, 1.01, 5, 1.8],
    ];
    for (const [a, b, rows, draw] of parts) fill(ln.map((p, i) => (i / ln.length >= a && i / ln.length < b ? p : null)), rows, draw, 0.88);
  }

  out.sort((a, b) => a.rank - b.rank);
  out.length = Math.min(out.length, most);
  // is there a tree between here and the sun?
  const sl = Math.hypot(sun.x, sun.z);
  const [sx, sz, rise] = [sun.x / sl, sun.z / sl, sun.y / sl];
  const shaded = (x, y) => {
    for (let d = 2; d < 30; d += 3) for (const t of cells.get(Math.floor((x + sx * d) / 4) + ',' + Math.floor((y + sz * d) / 4)) || []) if (t.h > 6 && Math.abs((t.x - x) * sz - (t.y - y) * sx) < (t.r || 2) * 0.7 && t.h > d * rise + 2) return true;
    return false;
  };
  let press = 0;
  const worn = wardrobe(hole.land);
  out.forEach((p, i) => {
    p.y = H(p.x, p.z);
    p.seed = rnd();
    // (children and chairs at the front where there's something to see; the rest as they come)
    const k = rnd();
    const kind = p.r === 0 && i > 60 && press < 5 && k > 0.96 ? 'press' : p.r < 2 && k < (p.r ? 0.16 : 0.44) ? (k < 0.1 ? 'child' : p.r === 0 && k > 0.22 ? 'grass' : 'sat') : rnd() < 0.56 ? 'man' : 'woman';
    press += kind === 'press';
    p.who = worn.of(kind, rnd());
    const she = kind === 'woman' || p.who === 24 || p.who === 25 || p.who === 29 || p.who === 32;
    p.tall = (kind === 'child' ? 0.84 + rnd() * 0.2 : 0.96 + rnd() * 0.09) * (1 / 0.9144) * 0.96;
    const of = kind === 'press' ? kind : she ? 'woman' : 'man';
    p.top = dye(worn.tops[of], rnd(), rnd());
    p.low = dye(worn.lows[of], rnd(), rnd());
    p.lit = shaded(p.x, p.z) ? 0.1 + rnd() * 0.1 : 1;
  });
  return { people: out, ropes, close };
}

export class Gallery {
  constructor(scene, sun) {
    this.sun = sun;
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
    this.size = 'grow';
    this.buzz = 0; // how big a moment it is, 0 to 1 (see moment.js)
    this.wild = 50; // how excitable they are, 0 to 100
    this.spring = 0.5;
    this.dread = 0; // how many can hardly look (0 to 1)
    this.film = 0; // how many have their phones out
    this.real = 'auto'; // how real they are (see REAL)
    this.level = 'high';
    this.light = { uSunAt: { value: new THREE.Vector3().copy(sun).normalize() }, uSunC: { value: new THREE.Vector3(0.9, 0.85, 0.75) }, uSky: { value: new THREE.Vector3(0.3, 0.33, 0.36) }, uGround: { value: new THREE.Vector3(0.1, 0.13, 0.06) } };
    this.time = { value: 0 };
    this.cap = 1; // the share of the biggest crowd this machine gets
    this.up = this.clap = this.upTo = this.clapTo = 0;
    this.seed = null;
    this.inside = [];
    this.round = []; // points round those drawn in full, for stage.js
  }

  /** How many there'd be, with everyone who could be here. */
  want(all) {
    const most = Math.min(all, Math.round(MOST * this.cap));
    if (this.size === 'off') return 0;
    if (SIZES[this.size]) return Math.round(Math.min(SIZES[this.size], most));
    const b = Math.min(1, Math.max(0, this.buzz));
    return Math.round(FEW + (most - FEW) * b ** 1.9);
  }
  /** How loud a crowd it is, 0 to 1. */
  get loud() {
    return this.on ? Math.min(1, Math.pow(this.count / MOST, 0.42)) : 0;
  }
  get on() {
    return this.count > 0;
  }

  /** A hole's laid out (or the gallery's been turned on). H: its ground. */
  async setHole(hole, H) {
    this.hole = hole;
    this.H = H;
    this.marshal = null;
    if (this.paddle) this.paddle.group.visible = false;
    this.group.visible = false;
    this.people = this.all = null;
    this.count = 0;
    this.calm();
    if (!hole || hole.range || this.size === 'off') return;
    try {
      this.folk ??= await (this.coming ??= this.bring());
    } catch (e) {
      this.coming = null;
      return void console.warn('The gallery could not be loaded.', e);
    }
    // (not in the same breath as the hole itself)
    await new Promise((ok) => setTimeout(ok, 60));
    if (this.hole !== hole || this.size === 'off') return;
    if (!this.mesh) this.make();
    // (out they come only once the graphics card's ready for them, or everything would wait while it was)
    await (this.drawn ??= this.warm?.(this.group));
    if (this.hole !== hole || this.size === 'off') return;
    wardrobe(hole.land).caps.forEach((c, i) => HATS[i].set(c.r, c.g, c.b));
    this.paddle.dress(mannerOf(hole.land).quiet);
    const { people, ropes, close } = lineUp(hole, H, Math.round(MOST * this.cap * 1.7), this.sun);
    this.all = people;
    this.sitters = this.seat();
    this.spots = this.gate = null;
    this.ropes(ropes, close);
    this.resize();
    this.onReady?.();
  }
  /** The people who could be in the grandstands: the good seats fill first. */
  seat() {
    if (!this.seats) return [];
    const rnd = mulberry32(this.hole.seed * 17 + 3);
    const worn = wardrobe(this.hole.land);
    const list = this.seats.map(([x, y, z, fx, fz]) => [x, y, z, rnd() + Math.max(0, dist(x, z, this.hole.pin.x, this.hole.pin.y) - 60) / 160, fx, fz]).sort((a, b) => a[3] - b[3]);
    list.length = Math.min(list.length, Math.round(SEATS * this.cap));
    return list.map(([x, y, z]) => {
      const she = rnd() < 0.45;
      const sat = rnd() < 0.7;
      return {
        x, y, z, r: 9, rank: 0, seated: true, seed: rnd(), lit: 1,
        who: sat ? (she ? 29 : rnd() < 0.5 ? 28 : 30) : worn.of(she ? 'woman' : 'man', rnd()),
        tall: (0.96 + rnd() * 0.09) * 1.05,
        top: dye(worn.tops[she ? 'woman' : 'man'], rnd(), rnd()),
        low: dye(worn.lows[she ? 'woman' : 'man'], rnd(), rnd()),
      };
    });
  }
  /** Everybody fetched, and their pictures taken. */
  async bring() {
    const half = this.cap < 0.5;
    const all = await loadFolk(half);
    this.pics = await takePictures(this.renderer, all, half ? [32, 80] : [48, 120], () => new Promise((ok) => setTimeout(ok, 16)));
    const folk = new Folk(all, { ...this.light, uTime: this.time, uHat: { value: HATS } });
    this.paddle = new Paddle();
    this.group.add(folk.group, this.paddle.group);
    return folk;
  }

  make() {
    const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    const n = Math.round((MOST + SEATS) * this.cap) + 2;
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
    this.who = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
    this.dye = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2);
    this.doing = new THREE.InstancedBufferAttribute(new Float32Array(n * 2).fill(-1), 2);
    this.doing.setUsage(THREE.DynamicDrawUsage);
    const geo = () => {
      const g = new THREE.InstancedBufferGeometry();
      g.index = quad.index;
      g.setAttribute('position', quad.attributes.position);
      g.setAttribute('aAt', this.at);
      g.setAttribute('aWho', this.who);
      g.setAttribute('aDye', this.dye);
      g.setAttribute('aDo', this.doing);
      g.instanceCount = 0;
      return g;
    };
    this.mesh = new THREE.Mesh(geo(), peopleMaterial(this.light));
    const u = this.mesh.material.uniforms;
    [u.uPic.value, u.uWay.value] = this.pics;
    u.uTime = this.time;
    this.shade = new THREE.Mesh(geo(), shadeMaterial(this.sun, this.mesh.material));
    this.rope = new THREE.Mesh(new THREE.BufferGeometry(), ropeMaterial());
    const bg = brolly();
    for (const k of ['aAt', 'aTint']) bg.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(BROLLIES * 4), 4));
    bg.instanceCount = 0;
    this.brolly = new THREE.Mesh(bg, brollyMaterial(this.sun));
    for (const m of [this.mesh, this.shade, this.rope, this.brolly]) {
      m.frustumCulled = false;
      m.renderOrder = -1; // (before the ground: see the trees)
      this.group.add(m);
    }
    this.shade.renderOrder = 1;
    if (this.glow) for (const m of [this.rope, this.brolly]) m.material.uniforms.uLight.value.copy(this.glow);
  }

  ropes(lines, close) {
    this.near = Infinity;
    const p = [];
    const up = [];
    const idx = [];
    const { H } = this;
    const quad = (a, b, w, stake) => {
      const i = p.length / 3;
      for (const [q, hi] of [a, b]) for (const e of [-1, 1]) {
        p.push(q[0], H(q[0], q[1]), q[1]);
        up.push(hi, e, w, stake);
      }
      idx.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
    };
    for (const l of lines) {
      if (l === lines[close]) this.near = idx.length;
      const EVERY = 9;
      for (let i = 0; i < l.length; i += EVERY) {
        quad([l[i], 0], [l[i], 0.98], 0.028, 1);
        const j = Math.min(l.length - 1, i + EVERY);
        // (and one to finish on)
        if (j === l.length - 1 && j > i && j < i + EVERY + 1) quad([l[j], 0], [l[j], 0.98], 0.028, 1);
        // (it sags a little between them)
        for (let k = i; k < j; k += 3) {
          const e = Math.min(j, k + 3);
          const sag = (q) => 0.93 - 0.14 * Math.sin((Math.PI * (q - i)) / (j - i));
          quad([l[k], sag(k)], [l[e], sag(e)], 0.012, 0);
        }
      }
    }
    const g = this.rope.geometry;
    g.dispose();
    const n = (this.rope.geometry = new THREE.BufferGeometry());
    n.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    n.setAttribute('aUp', new THREE.Float32BufferAttribute(up, 4));
    n.setIndex(idx);
  }

  /** The light of the time of day: l, next to midday's; and the sun and sky themselves. */
  setLight(l, sun, hemi) {
    const to = (u, c, k) => u.value.set(c.r, c.g, c.b).multiplyScalar(k / Math.PI);
    to(this.light.uSunC, sun.color, sun.intensity);
    to(this.light.uSky, hemi.color, hemi.intensity * 1.25);
    to(this.light.uGround, hemi.groundColor, hemi.intensity * 1.6);
    this.glow = l;
    if (!this.mesh) return;
    this.rope.material.uniforms.uLight.value.copy(l);
    this.brolly.material.uniforms.uLight.value.copy(l);
  }

  /**
   * Who's here, of everyone who could be: they go where the golf is. spots: [[x, z, how many of them (0 to 1)] …]. The front of the
   * ropes nearest each fills up first.
   */
  gather(spots) {
    if (!this.all) return;
    this.spots = spots;
    this.count = this.want(this.all.length);
    const left = new Set(this.all);
    const out = [];
    for (const [x, z, share] of spots || []) {
      const by = [...left].map((p) => [p.rank + dist(p.x, p.z, x, z) / 7, p]).sort((a, b) => a[0] - b[0]);
      for (const [, p] of by.slice(0, Math.round(this.count * share))) {
        out.push(p);
        left.delete(p);
      }
    }
    for (const p of left) {
      if (out.length >= this.count) break;
      out.push(p);
    }
    out.length = Math.min(out.length, this.count);
    if (this.sitters?.length && this.count) {
      const full = SIZES[this.size] ? (SIZES[this.size] / MOST) ** 0.35 : 0.55 + 0.45 * Math.min(1, this.buzz * 1.4);
      for (let i = 0; i < this.sitters.length * full; i++) out.push(this.sitters[i]);
      this.count = out.length;
    }
    this.people = out;
    this.look = 0;
    this.placeAll();
  }
  placeAll() {
    const { at, who, people } = this;
    people.forEach((p, i) => {
      this.place(p, i, p.x, p.y, p.z);
      this.dye.setXY(i, p.top, p.low);
    });
    at.needsUpdate = who.needsUpdate = this.dye.needsUpdate = true;
    this.moved = [];
    this.brollies();
  }
  /** An umbrella here and there, over somebody standing at the back. (Not over anyone who's had to move.) */
  brollies() {
    const g = this.brolly.geometry;
    const { aAt, aTint } = g.attributes;
    const moved = new Set(this.moved);
    let n = 0;
    this.people.forEach((p, i) => {
      if (n >= BROLLIES || p.r < 2 || p.seed > 0.12 || p.who > 15 || moved.has(i)) return;
      const c = BRIGHT[Math.floor(p.seed * 9973) % BRIGHT.length];
      aAt.setXYZW(n, p.x, p.y + 1.98 * p.tall, p.z, p.seed * 400);
      aTint.setXYZW(n++, c.r, c.g, c.b, p.lit > 0.8 ? 1 : 0.25);
    });
    g.instanceCount = n;
    aAt.needsUpdate = aTint.needsUpdate = true;
  }
  place(p, i, x, y, z) {
    this.at.setXYZW(i, x, y, z, p.seed);
    p.now = [x, y, z];
    const l = Math.hypot(this.sun.x, this.sun.z);
    const L = (1.95 * l) / this.sun.y;
    this.who.setXYZW(i, p.who, p.tall, p.seated ? -0.9 : this.H(x - (this.sun.x / l) * L, z - (this.sun.z / l) * L) - y, p.lit);
  }

  /** As many as there should be now. */
  resize() {
    if (!this.all) return;
    this.gather(this.spots);
    if (this.gate) this.part(...this.gate);
    this.mesh.geometry.instanceCount = this.shade.geometry.instanceCount = this.count;
    this.group.visible = this.count > 0;
    this.rope.visible = this.count > 120;
    // (no rope down the fairways till there are people enough to line them)
    this.rope.geometry.setDrawRange(0, this.count > 600 ? Infinity : this.near);
  }

  /** They stand back to let you play: from (x, z), towards (fx, fz). The rope's let down there too. */
  part(x, z, fx, fz, far = 60) {
    if (!this.people) return;
    this.gate = [x, z, fx, fz, far];
    for (const i of this.moved) {
      const p = this.people[i];
      this.place(p, i, p.x, p.y, p.z);
    }
    this.moved = [];
    this.people.forEach((p, i) => {
      const dx = p.x - x;
      const dz = p.z - z;
      const s = dx * fx + dz * fz;
      if (s < -16 || s > far || p.seated) return;
      const o = dx * -fz + dz * fx;
      const w = 4.2 + Math.max(0, s) * 0.075;
      if (Math.abs(o) > w) return;
      // (those in the way stand in with the ones at the sides)
      const to = (o < 0 ? -1 : 1) * (w + (w - Math.abs(o)) * 0.55 + p.seed * 1.2);
      const nx = x + fx * s - fz * to;
      const nz = z + fz * s + fx * to;
      const y = this.H(nx, nz);
      this.place(p, i, nx, openGround(this.hole, nx, nz, 0.4) && this.H(x, z) - y < 1.3 + Math.max(0, s) * 0.05 ? y : -60, nz);
      this.moved.push(i);
    });
    this.post(x, z, fx, fz);
    this.at.needsUpdate = this.who.needsUpdate = this.dye.needsUpdate = true;
    this.brollies();
    this.rope.material.uniforms.uGate.value.set(x, z, fx, fz);
    this.rope.material.uniforms.uFar.value = Math.min(45, far);
  }

  /** One of those at the front, near you and where you can see them, is the marshal: in the course's colours, with the paddle. */
  post(x, z, fx, fz) {
    const was = this.marshal;
    if (was) {
      Object.assign(was, was.own);
      was.marshal = false;
      const i = this.people.indexOf(was);
      if (i >= 0) this.dress(was, i);
    }
    this.marshal = null;
    let best = 45;
    let who = -1;
    const moved = new Set(this.moved);
    this.people.forEach((p, i) => {
      if (p.r !== 0 || p.seated || moved.has(i) || p.now[1] < -50) return;
      const s = (p.x - x) * fx + (p.z - z) * fz;
      const o = Math.abs((p.x - x) * -fz + (p.z - z) * fx);
      // (up ahead and to one side, near enough to read)
      const k = Math.abs(Math.hypot(s, o) - 14) + (s < 3 ? 14 : 0) + Math.max(0, o / (s + 6) - 0.48) * 40;
      if (k < best) [best, who] = [k, i];
    });
    if (who < 0) return;
    const p = (this.marshal = this.people[who]);
    const C = mannerOf(this.hole.land).caddie;
    p.own = { who: p.who, top: p.top, low: p.low, seed: p.seed, tall: p.tall };
    p.marshal = true;
    p.in = null;
    p.who = WHO.marshal[['stadium', 'party', 'resort', 'country'].includes(mannerOf(this.hole.land).crowd) ? Math.floor(p.seed * 1e3) % 2 : 0];
    p.top = dye([[line(C.kit === 'boiler' ? C.trim : C.colour), 1]], 0, 0.5);
    p.low = dye([[line('#c8b994'), 1]], 0, 0.5);
    p.tall = 1.06;
    p.seed = (Math.floor(p.seed * 37) + 0.08) / 37.7; // (the staff's cap: the first of them)
    this.dress(p, who);
  }
  dress(p, i) {
    this.who.setX(i, p.who);
    this.who.setY(i, p.tall);
    this.at.setW(i, p.seed);
    this.dye.setXY(i, p.top, p.low);
  }

  /** What they make of it: { clap, up: how many of them (0 to 1), at: where, reach: how far off they can tell, time: how long (s) }. */
  react({ clap = 0, up = 0, at = null, reach = 1e4, time = 3, wait = 0 }) {
    if (!this.on) return;
    this.clapTo = clap;
    this.upTo = up;
    this.wait = wait;
    this.left = time + wait;
    const u = this.mesh.material.uniforms.uFrom.value;
    if (at) u.set(at.x, 0, at.y, reach);
    else u.w = 1e4;
  }
  calm() {
    this.up = this.clap = this.upTo = this.clapTo = this.left = 0;
  }

  /** ball: where they're looking; still: (part of a picture being drawn over several frames: nobody moves). */
  update(dt, ball, still) {
    if (!this.on) return;
    if (this.left > 0 && (this.left -= dt) <= 0) this.upTo = this.clapTo = 0;
    // (a few start it and the rest join in; it dies away the same)
    this.wait = Math.max(0, (this.wait || 0) - dt);
    const k = (to, now, up) => now + (to - now) * Math.min(1, dt * (to > now ? (this.wait ? 0 : up) : 1.5));
    this.up = k(this.upTo, this.up, 5);
    this.clap = k(this.clapTo, this.clap, 3);
    this.idle = (this.idle ?? 1) + ((this.watching ? 0 : 1) - (this.idle ?? 1)) * Math.min(1, dt * 2.5);
    const u = this.mesh.material.uniforms;
    this.crowdIn(Math.min(dt, 0.1), ball, u);
    if (still) return;
    u.uUp.value = this.up;
    u.uClap.value = this.clap;
    u.uFilm.value += (this.film - u.uFilm.value) * Math.min(1, dt * 1.2);
    u.uIdle.value = this.idle;
    u.uBall.value.lerp(ball, Math.min(1, dt * 5));
    u.uSlow.value.lerp(ball, Math.min(1, dt * 1.8));
  }

  /** Who's near enough to be there in full, and what each of them's doing. (Worked out person by person: no two move together.) */
  crowdIn(dt, ball, u) {
    const { folk, camera, people } = this;
    if (!folk || !people) return;
    const [full, mid, rest, far] = this.near3d || NEAR[this.real === 'auto' ? USUAL[this.level] || 'better' : this.real] || NEAR.good;
    const c = camera.position;
    const f = (this.fwd ??= new THREE.Vector3()).set(0, 0, -1).applyQuaternion(camera.quaternion);
    const zoom = Math.tan(((camera.fov || 40) * Math.PI) / 360) / 0.364; // (a long lens brings them nearer)
    // (every so often, and whenever the camera's jumped)
    this.look = (this.look ?? 0) - dt;
    const eye = (this.eye ??= new THREE.Vector3(1e9, 0, 0));
    if (this.look <= 0 || eye.distanceToSquared(c) > 4 || Math.abs((this.zoom ?? 0) - zoom) > 0.1) {
      this.look = 0.25;
      eye.copy(c);
      this.zoom = zoom;
      const list = [];
      const most = full + mid + rest;
      if (most)
        for (let i = 0; i < this.count; i++) {
          const [x, y, z] = people[i].now;
          const dx = x - c.x;
          const dz = z - c.z;
          const on = dx * f.x + dz * f.z + (y - c.y) * f.y;
          const d = Math.hypot(dx, dz);
          if (on < -2 || d < 3 || y < -50) continue;
          // (out of the side of the picture, they can wait)
          const wide = Math.abs(dx * f.z - dz * f.x);
          const by = (wide > on * zoom * 0.9 + 5 ? 2.5 : 1) * d * zoom * (people[i].in ? 0.94 : 1);
          if (by < far) list.push([by, i]);
        }
      list.sort((a, b) => a[0] - b[0]);
      list.length = Math.min(list.length, most);
      const was = new Set(this.inside || []);
      this.inside = list.map(([, i], k) => {
        const p = people[i];
        p.lod = k < full ? 0 : k < full + mid ? 1 : 2;
        was.delete(i);
        if (!p.in) this.enter(p, ball);
        return i;
      });
      for (const i of was) {
        if (people[i]) people[i].in = null;
        this.doing.setXY(i, -1, -1);
      }
    }
    const t = (this.clock = ((this.clock || 0) + dt) % 1e4);
    this.time.value = this.clock;
    const from = u.uFrom.value;
    const v = (this.v ??= new Float32Array(14));
    folk.begin();
    if (this.paddle) this.paddle.group.visible = false;
    this.round.length = 0;
    for (const i of this.inside) {
      const p = people[i];
      const q = p.in;
      if (!q) continue;
      const [x, y, z] = p.now;
      // the ball, as they've followed it so far
      const k = Math.min(1, dt * q.quick);
      q.bx += (ball.x - q.bx) * k;
      q.bz += (ball.z - q.bz) * k;
      const want = Math.atan2(q.bx - x, q.bz - z) + q.off;
      // now and then a word with whoever's beside them, or a look at something else
      if ((q.next -= dt) < 0) {
        q.chat = this.idle > 0.5 && Math.random() < 0.45 ? (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.8) : 0;
        q.next = q.chat ? 1.5 + Math.random() * 3 : 2 + Math.random() * 7;
      }
      let rel = wrap(want - q.face);
      // (the head first; round on their feet only when it's too far round to look)
      if (!q.sat && Math.abs(rel) > 0.7) q.turning = true;
      if (q.turning) {
        q.face = wrap(q.face + Math.sign(rel) * Math.min(Math.abs(rel), dt * (1.2 + Math.min(1.8, Math.abs(rel) * 1.6))));
        rel = wrap(want - q.face);
        if (Math.abs(rel) < 0.12) q.turning = false;
      }
      const look = Math.max(-1.15, Math.min(1.15, rel + q.chat * this.idle));
      q.vel += ((look - q.look) * q.snap - q.vel * 2 * Math.sqrt(q.snap)) * dt;
      q.look += q.vel * dt;
      // what they make of it
      const near = 1 - smooth(from.w * 0.5, from.w, Math.hypot(x - from.x, z - from.z));
      const up = q.k < this.up * near;
      const clap = !up && q.k < (this.up + this.clap) * near;
      const dread = !up && !clap && q.d < this.dread;
      const film = !dread && !up && !clap && q.f < u.uFilm.value * (1 - smooth(25, 60, Math.hypot(x - ball.x, z - ball.z) + 15 * q.s));
      q.up += ((up ? 1 : 0) - q.up) * Math.min(1, dt * (up ? 7 : 3));
      q.clap += ((clap ? 1 : 0) - q.clap) * Math.min(1, dt * (clap ? 6 : 2.5));
      q.dread += ((dread ? 1 : 0) - q.dread) * Math.min(1, dt * 1.6);
      q.film += ((film ? 1 : 0) - q.film) * Math.min(1, dt * 3);
      const a = 0.5 - 0.5 * Math.cos(t * q.beat + q.s * 40);
      const shut = a * a * (3 - 2 * a);
      // (arms up, and punching the air, or up and down on their feet: the bigger it is the higher they go)
      const beat = Math.sin(t * (6.2 + 2.6 * q.s) + q.s * 50);
      const arms = q.up * (1 - q.punch * 0.45 * (0.5 - 0.5 * beat));
      const room = 1 - arms;
      const jump = q.up > 0.02 ? Math.max(0, beat) ** 0.8 * (0.05 + 0.24 * this.spring ** 2) * q.up * q.leap : 0;
      const step = q.turning ? Math.abs(Math.sin(t * 9 + q.s * 9)) * 0.018 : 0;
      v[0] = x;
      v[1] = y + jump + step;
      v[2] = z;
      v[3] = p.lit;
      v[4] = q.face;
      v[5] = p.tall;
      v[6] = q.look;
      v[7] = p.seed;
      v[8] = q.clap * (1 - shut) * room;
      v[9] = Math.max(q.clap * shut, q.dread * 0.92 * (1 - q.clap)) * room;
      v[10] = arms;
      v[11] = q.film * room * (1 - q.clap) * (1 - q.dread);
      v[12] = p.top;
      v[13] = p.low;
      if (p.marshal) {
        // (the paddle: up while there's a shot to be played, down by the leg the rest of the time)
        q.sign = (q.sign ?? 0) + ((this.hushed ? 1 : 0) - (q.sign ?? 0)) * Math.min(1, dt * 4.5);
        const e = q.sign * q.sign * (3 - 2 * q.sign);
        v[6] *= 0.25;
        v[8] = 1 - e;
        v[9] = v[10] = v[11] = 0;
        v[1] = y;
        p.lod = Math.min(p.lod, 1);
        const held = folk.figs[p.who].held;
        if (held) {
          const s = p.seed * 61;
          const hand = [0, 1, 2].map((c) => held[0][c] * e + held[1][c] * (1 - e));
          const Y = hand[1] / 1.75;
          const X = hand[0] + Math.sin(t * (0.33 + 0.22 * (s % 1)) + s) * 0.03 * (Math.sin(Math.min(Y, 1) * 2.6) + 0.15 * Y);
          const Z = hand[2] + Math.sin(t * 0.41 + s * 1.7) * 0.012 * Y;
          const [cs, sn] = [Math.cos(q.face), Math.sin(q.face)];
          this.paddle.hold(x + (X * cs + Z * sn) * p.tall, y + hand[1] * p.tall, z + (Z * cs - X * sn) * p.tall, q.face, e);
        }
      }
      folk.add(p.who, p.lod, v);
      // (their shadow's still a picture of them)
      this.doing.setXY(i, q.face, q.up > 0.5 ? 3 : q.clap > 0.5 ? (shut > 0.5 ? 2 : 1) : q.film > 0.5 ? 4 : 0);
      if ((x - c.x) * f.x + (y - c.y) * f.y + (z - c.z) * f.z > 1.5) this.round.push({ x, y: y + 1, z, r: 1.35 });
    }
    folk.end();
    this.doing.needsUpdate = true;
  }
  /** Somebody comes near enough: how they're stood just now, and what they're like. */
  enter(p, ball) {
    const s = (p.seed * 9301.7) % 1;
    const s2 = (p.seed * 773.3) % 1;
    const s3 = (p.seed * 5717.9) % 1;
    const off = (s2 - 0.5) * 0.5;
    const [x, , z] = p.now;
    p.in = { s, k: s3, f: (p.seed * 311.1) % 1, off, face: Math.atan2(ball.x - x, ball.z - z) + off, look: 0, vel: 0, chat: 0, next: s * 6, bx: ball.x, bz: ball.z, quick: 2 + 4 * s2, snap: 18 + 40 * s, beat: 15 + 9 * s3, leap: s2 > 0.4 ? 1 : 0.15, punch: s > 0.5 ? 1 : 0, d: (p.seed * 173.9) % 1, dread: 0, up: 0, clap: 0, film: 0, sat: (p.who >= 28 && p.who <= 33), turning: false };
  }
}
const wrap = (a) => ((((a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
