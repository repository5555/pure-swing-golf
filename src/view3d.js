// The 3D shot view: a camera behind the golfer looking down the shot,
// built from the same hole data as the overhead map. Units are yards:
// overhead (x, y) → 3D (x, z), and height is 3D y.
import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Golfer } from './golfer.js';
import { LIGHT, light, measureSky } from './figure.js';
import { Effects } from './effects.js';
import { paintGround, coastLayers } from './render.js';
import { CLUBHOUSE, STACKS, skylineAt } from './world.js';
import { DESIGNS } from './courses.js';
import { Backdrop } from './backdrop.js';
import { farOf } from './horizons.js';
import { mulberry32, distToPolyline } from './util.js';
import { dimpleBumpCanvas } from './ballart.js';
import { FlagCloth, addTranslucency } from './cloth.js';

const FLAG_SUN = { value: new THREE.Vector3(0, 1, 0) }; // the sun's direction as the camera sees it
import { buildTerrain, WATER_LEVEL, fbm, worldGround } from './terrain.js';
import { CLUBS, shotLanding } from './shot.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SKIES } from './skies.js';
import { LANDS, boulders, arid, dress } from './lands.js';
import { pondWalls, bridge, grandstands } from './build3d.js';
import { openGround, inStand, valueNoise, surfaceAt as courseAt } from './course.js';
import { hangs } from './plants.js';
import { Gallery } from './crowd.js';
import { Birds } from './birds.js';
import { SkyLife } from './skylife.js';
import { gators } from './gators.js';
import { loadTreeKit, dropTreeKit, plantForest, mapTrees, setTreeSun } from './trees.js';
import { GrassField } from './grass.js';
import { tuned } from './visuals.js';
import { LEVELS, ORDER, graphicsChip, guessLevel, slower } from './quality.js';
import { Stage } from './stage.js';
import { Caddie } from './caddie.js';
import { Confab } from './confab.js';
import { landmark, fences, skyline } from './landmarks.js';
import { kept } from './grounds.js';
import { hides } from './places.js';
import { TeeBits } from './teebits.js';
import { PitchMark, markOf, markSkins } from './pitchmark.js';
import { warmStrike } from './strike.js';
import { warmClubs } from './clubart.js';
import { VIEWS } from './scenes.js';
import { LITE, lite, setLite } from './lite.js';
import { HAND, putText } from './hand.js';


/*
 * Haze: three.js's distance fog, reworked for every material at once. It thins looking up (the haze lies
 * low over the land) and turns warm and bright looking toward the sun. fogSunDir and fogGlow are plain
 * objects, so every material shares the one copy (three copies vectors into each material, not these).
 */
const FOG_SUN = { x: 0, y: 1, z: 0 };
const FOG_GLOW = { x: 0.3, y: 0.22, z: 0.1 };
THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
  varying float vFogDepth; varying vec3 vFogDir;
#endif`;
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogDir = ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).xyz;
#endif`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor; uniform vec3 fogSunDir; uniform vec3 fogGlow;
  varying float vFogDepth; varying vec3 vFogDir;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear; uniform float fogFar;
  #endif
#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  #endif
  vec3 fogD = normalize( vFogDir );
  fogFactor *= 1.0 - 0.5 * smoothstep( 0.03, 0.35, fogD.y );
  float fogSunF = pow( max( dot( fogD, fogSunDir ), 0.0 ), 5.0 );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor + fogGlow * fogSunF, fogFactor );
#endif`;
for (const k in THREE.ShaderLib) {
  const u = THREE.ShaderLib[k].uniforms;
  if (u?.fogColor) Object.assign(u, { fogSunDir: { value: FOG_SUN }, fogGlow: { value: FOG_GLOW } });
}
Object.assign(THREE.UniformsLib.fog, { fogSunDir: { value: FOG_SUN }, fogGlow: { value: FOG_GLOW } });

/** The ponds' reflection: one picture of the world mirrored in the water, shared by every pond. */
const REFL = { uRefl: { value: null }, uReflMat: { value: new THREE.Matrix4() } };
const BLOOM = { strength: 0.28, threshold: 0.965 }; // (in the finished picture's 0–1 brightness)
export const GFX_TUNE = { FOG_GLOW, BLOOM, REFL }; // (for tuning live)

const UP = new THREE.Vector3(0, 1, 0);
const _roam = new THREE.Vector3();
const BALL_R = 0.0234; // a real ball: 1.68 in
export const CUP_R = 0.059; // a regulation cup: 4¼ in across (the physics uses the same size)
export const CUP_DEPTH = 0.14; // 4 in liner set 1 in below the surface: 5 in down to the bottom

// Lets the cup show through the ground: the opening marks the stencil buffer wherever it can be
// seen, and the cup's inside (and a ball lying in it) are drawn only there, on top of the grass.
const holePunchMat = new THREE.MeshBasicMaterial({
  colorWrite: false,
  depthWrite: false,
  // The ground patch around the ball is pulled towards the camera; pull the opening further so it still wins.
  polygonOffset: true,
  polygonOffsetFactor: -8,
  polygonOffsetUnits: -8,
  stencilWrite: true,
  stencilRef: 1,
  stencilFunc: THREE.AlwaysStencilFunc,
  stencilZPass: THREE.ReplaceStencilOp,
});
// Then, only inside that opening, the depth is pushed back to the far distance, so whatever is down in
// the cup (its walls, the flagstick, a ball dropping in) is drawn with true depth: hidden by the turf
// everywhere else, and in front of or behind each other as they really are.
const cupDepthReset = new THREE.ShaderMaterial({
  vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.999999; }',
  fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }',
  colorWrite: false,
  depthWrite: true,
  depthFunc: THREE.AlwaysDepth,
  stencilWrite: true,
  stencilRef: 1,
  stencilFunc: THREE.EqualStencilFunc,
  stencilFail: THREE.KeepStencilOp,
  stencilZFail: THREE.KeepStencilOp,
  stencilZPass: THREE.KeepStencilOp,
});
const inCup = {
  depthTest: true,
  depthWrite: true,
  stencilWrite: true,
  stencilRef: 1,
  stencilFunc: THREE.EqualStencilFunc,
  stencilFail: THREE.KeepStencilOp,
  stencilZFail: THREE.KeepStencilOp,
  stencilZPass: THREE.KeepStencilOp,
};

// The cut wall of the hole: crumbly brown soil with pale roots, and the turf's grass tips hanging
// over the top of it (as a freshly cut cup looks). Wraps once round the wall; v = 1 at the turf.
let soilTex = null;
function cupSoilTexture() {
  if (soilTex) return soilTex;
  const W = 512, H = 96;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  let seed = 7;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#6b4f36';
  g.fillRect(0, 0, W, H);
  // clumps and crumbs, lighter and darker
  for (let i = 0; i < 2600; i++) {
    const s = 1 + r() * 3;
    const l = r();
    g.fillStyle = l < 0.45 ? `rgba(48,33,20,${0.35 + r() * 0.4})` : l < 0.85 ? `rgba(138,106,72,${0.3 + r() * 0.4})` : `rgba(170,140,100,${0.3 + r() * 0.3})`;
    g.fillRect(r() * W, H * 0.12 + r() * H * 0.88, s, s * (0.6 + r()));
  }
  // fine pale roots, mostly in the top half (the turf's root zone)
  g.lineWidth = 0.8;
  for (let i = 0; i < 70; i++) {
    let x = r() * W, y = H * (0.15 + r() * 0.55);
    g.strokeStyle = `rgba(196,176,140,${0.35 + r() * 0.35})`;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 4; k++) g.lineTo((x += (r() - 0.5) * 14), (y += 2 + r() * 7));
    g.stroke();
  }
  // the turf's thatch line, then grass tips hanging over the cut edge
  const thatch = g.createLinearGradient(0, 0, 0, H * 0.22);
  thatch.addColorStop(0, 'rgba(58,62,30,0.9)');
  thatch.addColorStop(1, 'rgba(58,62,30,0)');
  g.fillStyle = thatch;
  g.fillRect(0, 0, W, H * 0.22);
  for (let i = 0; i < 900; i++) {
    const x = r() * W;
    const len = H * (0.05 + r() * r() * 0.2);
    const sh = r();
    g.strokeStyle = sh < 0.5 ? '#5d8a32' : sh < 0.85 ? '#6f9c3c' : '#8cb552';
    g.lineWidth = 1 + r() * 1.2;
    g.beginPath();
    g.moveTo(x, -1);
    g.lineTo(x + (r() - 0.5) * 4, len);
    g.stroke();
  }
  soilTex = new THREE.CanvasTexture(c);
  soilTex.colorSpace = THREE.SRGBColorSpace;
  soilTex.wrapS = THREE.RepeatWrapping;
  soilTex.anisotropy = 4;
  return soilTex;
}

// Dots flowing downhill over the green: what you make of it when you crouch down to read it (the better at it, the more of them). Each fades in, drifts
// one grid step down the fall line (faster where it's steeper) and fades out; the colour says how steep.
const slopeDotMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: { uAlpha: { value: 0 }, uScale: { value: 400 }, uSize: { value: 0.11 } },
  vertexShader: `
    attribute vec3 color;
    attribute float fade;
    attribute float big;
    uniform float uScale;
    uniform float uSize;
    varying vec3 vC;
    varying float vF;
    void main() {
      vC = color;
      vF = fade;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = big * clamp(uSize * uScale / -mv.z, 2.0, 13.0);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `
    uniform float uAlpha;
    varying vec3 vC;
    varying float vF;
    void main() {
      float d = length(gl_PointCoord - 0.5);
      if (d > 0.5) discard;
      gl_FragColor = vec4(vC, uAlpha * vF * smoothstep(0.5, 0.3, d));
    }`,
});
const fwd3 = (h) => new THREE.Vector3(Math.sin(h), 0, -Math.cos(h));
const right3 = (h) => new THREE.Vector3(Math.cos(h), 0, Math.sin(h));

const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** The most dots along a putt's way to the hole. */
const LINE_DOTS = 90;

/** The flag's cloth: yellow with a faint weave, a stitched hem and the hole number. */
function flagTexture(num, cloth = '#f3c531', ink = '#1d2a4a') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 170;
  const g = c.getContext('2d');
  g.fillStyle = cloth;
  g.fillRect(0, 0, 256, 170);
  // nylon flag cloth: a fine plain weave (the threads catching a little light, the gaps a little dark)
  // and faint fading and creasing
  g.globalAlpha = 0.5;
  g.drawImage(weaveCanvas(), 0, 0);
  g.globalAlpha = 1;
  for (let i = 0; i < 9; i++) {
    const y = 10 + i * 18 + Math.sin(i * 2.3) * 5;
    const gr = g.createLinearGradient(0, y - 6, 0, y + 6);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(0.5, i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(90,60,0,0.06)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, y - 6, 256, 12);
  }
  g.fillStyle = 'rgba(150,100,0,0.35)'; // the sleeve against the pole and the hem
  g.fillRect(0, 0, 14, 170);
  g.strokeStyle = 'rgba(140,95,0,0.45)';
  g.setLineDash([5, 4]);
  g.lineWidth = 1.5;
  g.strokeRect(19, 6, 230, 158);
  g.setLineDash([]);
  g.fillStyle = ink;
  g.font = `bold ${String(num).length > 2 ? 84 : 104}px Arial, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  putText(g, String(num), 136, 92);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A plain weave, grey: over-under threads, each lit along its length (for the flag's colour and bumps). */
let WEAVE = null;
function weaveCanvas() {
  if (WEAVE) return WEAVE;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 170;
  const g = c.getContext('2d');
  const im = g.createImageData(256, 170);
  for (let y = 0; y < 170; y++) {
    for (let x = 0; x < 256; x++) {
      const over = ((x >> 1) + (y >> 1)) & 1;
      const along = over ? (y % 2) : (x % 2);
      let v = 150 + (along ? 40 : -10) + (over ? 12 : -12);
      v += ((x * 7919 + y * 104729) % 23) - 11;
      const o = (y * 256 + x) * 4;
      im.data[o] = im.data[o + 1] = im.data[o + 2] = v;
      im.data[o + 3] = 255;
    }
  }
  g.putImageData(im, 0, 0);
  WEAVE = c;
  return c;
}
let WEAVE_BUMP = null;
function weaveBump() {
  if (!WEAVE_BUMP) {
    WEAVE_BUMP = new THREE.CanvasTexture(weaveCanvas());
    WEAVE_BUMP.anisotropy = 4;
  }
  return WEAVE_BUMP;
}

const SKY_TOP = new THREE.Color('#3d74bd');
const SKY_HORIZON = new THREE.Color('#d3e2ea');
const SUN_DIR = new THREE.Vector3(-18, 30, -12).normalize();
let sunAz = Math.atan2(SUN_DIR.z, SUN_DIR.x); // the sun's bearing (see TIMES); the photo sky is turned to match
let onSky = null; // told when a photo sky has arrived

/**
 * The photo sky (Poly Haven, CC0), shared by the sky dome and the ponds' reflections: the sky half of a
 * 360° photo, turned so its sun sits where the game's sun light comes from. Until the photo has loaded
 * (or if it can't), the drawn sky below stands in.
 */
const SKY = {
  uSky: { value: new THREE.DataTexture(new Uint8Array([200, 210, 225, 255]), 1, 1) },
  uSkyReady: { value: 0 },
  uSkyRot: { value: 0 }, // how far round to turn the photo (0–1)
  uSkyGo: { value: new THREE.Vector2() }, // how far its clouds have drifted (see skylife.js)
  uSkySun: { value: SUN_DIR },
  uSkyLow: { value: 6 }, // degrees below the horizon the photo runs
};
SKY.uSky.value.needsUpdate = true;
const SKY_TEX = {};
const SKY_LOOKUP = `
  uniform sampler2D uSky; uniform float uSkyRot; uniform float uSkyLow; uniform vec2 uSkyGo; uniform vec3 uSkySun;
  vec3 skyPhoto(vec3 d) {
    d = normalize(d);
    // (as if they were on a ceiling: those overhead go by, those at the horizon hardly stir; the sun stays where it is)
    d.xz += uSkyGo * (max(d.y, 0.0) + 0.1) * smoothstep(0.015, 0.2, d.y) * (1.0 - smoothstep(0.86, 0.985, dot(d, uSkySun)));
    d = normalize(d);
    float u = atan(d.z, d.x) * 0.15915494 + 0.5 + uSkyRot;
    float v = asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5;
    float lo = 0.5 - uSkyLow / 180.0;
    return texture2D(uSky, vec2(fract(u), clamp((v - lo) / (1.0 - lo), 0.002, 0.998))).rgb;
  }`;
let skyKey = null;
/** Make a photo sky the scene's: its colours for the haze and far hills, its sun height for the light. */
function useSky(key, fog, az = sunAz) {
  if (!SKIES[key]) key = 'midday';
  const info = SKIES[key];
  if (!info || skyKey === key) return;
  skyKey = key;
  SKY_HORIZON.set(info.horizon);
  SKY_TOP.set(info.top);
  if (fog) fog.color.copy(SKY_HORIZON);
  const el = THREE.MathUtils.degToRad(info.sunEl);
  sunAz = az;
  SUN_DIR.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
  SKY.uSkyRot.value = info.sunU - (az / (2 * Math.PI) + 0.5);
  SKY.uSkyLow.value = info.low;
  const show = (t) => {
    if (skyKey !== key) return;
    SKY.uSky.value = t;
    SKY.uSkyReady.value = 1;
    onSky?.();
  };
  if (SKY_TEX[key]) return show(SKY_TEX[key]);
  SKY.uSkyReady.value = 0;
  new THREE.TextureLoader().load(info.file, (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    // no mipmaps: the photo is drawn about pixel for pixel, and it avoids a seam where it wraps round
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
    t.wrapS = THREE.RepeatWrapping;
    SKY_TEX[key] = t;
    show(t);
  });
}
const GLSL_NOISE = `
  float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), u.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm4(vec2 p) {
    float s = 0.0; float a = 0.5;
    for (int i = 0; i < 5; i++) { s += vnoise(p) * a; p = p * 2.03 + 17.1; a *= 0.5; }
    return s;
  }`;

/**
 * The course ground's colours round its edge, as they look in the 3D view (its grass graded as the ground's own shader does it).
 * Returns f(x, y, color): the colour nearest to (x, y), set on color.
 */
function rimColors(img, ground, grass) {
  const cv = document.createElement('canvas');
  const w = (cv.width = Math.max(8, Math.round(ground.w / 12)));
  const h = (cv.height = Math.max(8, Math.round(ground.h / 12)));
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, w, h);
  const px = g.getImageData(0, 0, w, h).data;
  const at = new Float32Array(w * h * 3);
  const c = new THREE.Color();
  const k = PHOTO.uGrade.value;
  const sat = PHOTO.uSat.value.y;
  for (let i = 0; i < w * h; i++) {
    c.setRGB(px[i * 4] / 255, px[i * 4 + 1] / 255, px[i * 4 + 2] / 255, THREE.SRGBColorSpace);
    if (grass) {
      const up = 1 - PHOTO.uRoughDk.value;
      c.setRGB(c.r ** k.w * k.x * up, c.g ** k.w * k.y * up, c.b ** k.w * k.z * up);
      const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
      c.setRGB(l + (c.r - l) * sat, l + (c.g - l) * sat, l + (c.b - l) * sat);
    }
    at.set([c.r, c.g, c.b], i * 3);
  }
  const clamp = THREE.MathUtils.clamp;
  return (x, y, out) => {
    const i = clamp(Math.floor(((x - ground.x) / ground.w) * w), 1, w - 2);
    const j = clamp(Math.floor(((y - ground.y) / ground.h) * h), 1, h - 2);
    return out.fromArray(at, (j * w + i) * 3);
  };
}

/** A sky dome: deep blue overhead to a pale hazy horizon, a soft sun and drifting cumulus. */
function skyDome() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { uTop: { value: SKY_TOP }, uHorizon: { value: SKY_HORIZON }, uSun: { value: SUN_DIR }, uTime: { value: 0 }, ...SKY },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: `
      uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uSun; uniform float uTime; uniform float uSkyReady;
      varying vec3 vDir;
      ${GLSL_NOISE}
      ${SKY_LOOKUP}
      void main() {
        vec3 d = normalize(vDir);
        if (uSkyReady > 0.5) {
          // the photo is already toned for the screen, so it skips the scene's tone mapping
          gl_FragColor = vec4(skyPhoto(d), 1.0);
          #include <colorspace_fragment>
          return;
        }
        float y = d.y;
        vec3 col = mix(uHorizon, uTop, pow(smoothstep(-0.02, 0.55, y), 0.65));
        float sd = max(dot(d, uSun), 0.0);
        col += vec3(1.0, 0.92, 0.75) * (pow(sd, 900.0) * 6.0 + pow(sd, 14.0) * 0.22);
        if (y > 0.0) {
          vec2 uv = d.xz / (y + 0.1) * 0.9 + vec2(uTime * 0.004, uTime * 0.0015);
          float c = fbm4(uv * 1.3);
          float cover = smoothstep(0.52, 0.78, c) * smoothstep(0.0, 0.18, y);
          float shade = smoothstep(0.55, 0.9, fbm4(uv * 1.3 + vec2(0.06, 0.04)));
          vec3 cloud = mix(vec3(1.0, 0.99, 0.97), vec3(0.74, 0.79, 0.86), shade * 0.8);
          col = mix(col, cloud, cover * 0.9);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(2000, 32, 16), mat);
  m.frustumCulled = false;
  // Drawn after the land, not before: only where nothing else is (the land hides most of it, and its clouds
  // aren't cheap). It sits exactly at the far plane, which passes the depth test only where nothing's drawn.
  m.renderOrder = 10;
  return m;
}

/** Tiling grass grain for close-up detail (blades and clumps), multiplied over the painted ground. */
function detailTexture() {
  const N = 256;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  g.fillStyle = '#808080';
  g.fillRect(0, 0, N, N);
  const rnd = mulberry32(5);
  // soft clumps
  for (let i = 0; i < 90; i++) {
    const x = rnd() * N;
    const y = rnd() * N;
    const r = 6 + rnd() * 22;
    const v = rnd() < 0.5 ? 255 : 0;
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      gr.addColorStop(0, `rgba(${v},${v},${v},0.12)`);
      gr.addColorStop(1, 'rgba(128,128,128,0)');
      g.fillStyle = gr;
      g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
  // blades
  g.lineCap = 'round';
  for (let i = 0; i < 5200; i++) {
    const x = rnd() * N;
    const y = rnd() * N;
    const l = 2 + rnd() * 5;
    const a = -Math.PI / 2 + (rnd() - 0.5) * 0.9;
    const v = Math.floor(60 + rnd() * 160);
    g.strokeStyle = `rgba(${v},${v},${v},0.55)`;
    g.lineWidth = 0.6 + rnd() * 0.7;
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {
      g.beginPath();
      g.moveTo(x + ox, y + oy);
      g.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l);
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
let DETAIL = null;

/**
 * Photo grass and sand (ambientCG, CC0), made into tiling detail by tools/prep-assets.mjs: only the light
 * and dark of real blades and grains, centred on mid-grey, so the painted course keeps its colours,
 * fairway shapes and mowing stripes. grass.jpg holds three grasses — R short (fairway, green, tee),
 * G rough, B thick rough. Until they load, the drawn grain stands in.
 */
const PHOTO = {
  uGrassPh: { value: null },
  uSandPh: { value: null },
  uDesertPh: { value: null }, // the desert floor: grit and small stones (Poly Haven, CC0; asked for when there's a desert)
  uPhReady: { value: 0 },
  // repeats per yard of the short grass and the rough, how strongly the photo shows, sand repeats per yard
  uPhTune: { value: new THREE.Vector4(0.45, 0.28, 1.8, 0.8) },
  // grass colour in 3D (the map keeps its own): tint (r, g, b) and depth (a power: above 1 is richer,
  // deeper green); then how much darker the long rough is than the short grass
  uGrade: { value: new THREE.Vector4(0.86, 0.95, 0.72, 1.2) },
  uRoughDk: { value: -0.55 }, // (lighter, in fact: sunlit rough is barely darker than fairway, and the photo darkens it)
  // how colourful the short grass and the rough are (1 = as painted): real turf is more olive than paint
  uSat: { value: new THREE.Vector2(0.85, 0.75) },
  // real grass photos (colour as a ratio to the photo's own average, and surface bumps): lawn for the
  // short grass, rough for the long
  uLawn: { value: null },
  uLawnN: { value: null },
  uRough: { value: null },
  uRoughN: { value: null },
  // repeats per yard of the lawn and the rough photos; how strongly the lawn and rough photos show
  uPh2: { value: new THREE.Vector4(1.1, 0.9, 3.5, 2.6) },
  // broad patches: lighter and darker (strength), (unused), yellower and bluer (strength); bumps (strength)
  uPh3: { value: new THREE.Vector4(0.3, 0, 0.12, 2.0) },
  uPhDry: { value: 0 }, // 1: the links' rough, dry and pale (the photo's dark gaps, on that, were black specks)
  uPhDark: { value: 0.45 }, // how much the lawn photo's dark gaps show, against its bright tips
};
let photoAsked = false;
function loadPhotoGround() {
  if (photoAsked) return;
  photoAsked = true;
  const L = new THREE.TextureLoader();
  let n = 0;
  const files = { uGrassPh: 'grass', uSandPh: 'sand', uLawn: 'lawn_c', uLawnN: 'lawn_n', uRough: 'rough_c', uRoughN: 'rough_n' };
  const done = (key) => (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    PHOTO[key].value = t;
    if (++n === Object.keys(files).length) PHOTO.uPhReady.value = 1;
  };
  for (const [key, file] of Object.entries(files)) L.load(`assets/ground/${file}.jpg`, done(key));
}

let desertAsked = false;
function loadDesertFloor() {
  if (desertAsked) return;
  desertAsked = true;
  new THREE.TextureLoader().load('assets/ground/desert.jpg', (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    PHOTO.uDesertPh.value = t;
  });
}

/** Lambert ground with the grass grain added close to the camera. */
/**
 * What grass is where, shared by every ground material: a low-res map of the hole (R = how long the
 * grass is: 0 green … 1 rough; G = fairway; B = green) plus where the mowing stripes fall, so the
 * shader can give each surface its own grain and a sheen on the stripes that changes as you look round.
 */
const SURF = {
  uSurf: { value: new THREE.DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1) },
  uSurfBox: { value: new THREE.Vector4(0, 0, 1, 1) },
  uFw: { value: new THREE.Vector4(0, 6, 0, 0) }, // fairway stripes: first band edge (z), band width, what angle they cross at (0: one way only), how much they show
  uGreen: { value: new THREE.Vector3(0, 0, 0) }, // green stripes: centre (x, z), half their extent
  uSole: { value: [new THREE.Vector4(), new THREE.Vector4()] }, // his shoes, heel to toe
  uSoleOn: { value: new THREE.Vector2() },
  uContact: { value: new THREE.Vector3(0, 0, 0) }, // where the golfer stands (x, z) and how dark round their feet
  uShade: { value: null }, // tree shadows on the ground (red: 0 sunlit … 1 full shade), same box as uSurf
};
SURF.uSurf.value.needsUpdate = true;
const NO_SHADE = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
NO_SHADE.needsUpdate = true;
SURF.uShade.value = NO_SHADE;
// the golfer and the ball stand in the same light as the ground
LIGHT.uShade = SURF.uShade;
LIGHT.uSurfBox = SURF.uSurfBox;
LIGHT.uSunDir.value = SUN_DIR;

/**
 * Tree shadows, painted once per hole from where the sun is in the sky photo: each crown's shadow is a
 * soft, lumpy oval thrown away from the sun (longer the lower the sun), plus a thin trunk shadow.
 * Overlapping shadows don't get darker (a spot is either in shade or not). Costs one texture read on
 * the ground and nothing per frame.
 */
function treeShade(plants, box, sun, hole) {
  const S = 2; // pixels per yard: shadows are soft, so this is plenty
  const c = document.createElement('canvas');
  c.width = Math.ceil(box.z * S);
  c.height = Math.ceil(box.w * S);
  // (painted by the processor: keeping only the lightest, as all this does, the graphics card has to copy the picture for every one of
  // them, a second or two in all)
  const cpu = { willReadFrequently: true };
  const g = c.getContext('2d', cpu);
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'lighten';
  const el = Math.max(0.2, Math.asin(Math.min(1, sun.y)));
  // shadow length per yard of height (held to 2.6: with the sun low, far longer ones would only be faint
  // smudges well away from their trees)
  const run = Math.min(2.6, 1 / Math.tan(el));
  const ang = Math.atan2(-sun.z, -sun.x); // direction shadows fall, on the map
  const dx = Math.cos(ang);
  const dz = Math.sin(ang);
  const rnd = mulberry32(plants.length * 7 + 11);
  const blob = (x, z, along, across, v) => {
    g.setTransform(S, 0, 0, S, -box.x * S, -box.y * S);
    g.translate(x, z);
    g.rotate(ang);
    g.scale(along, across);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    gr.addColorStop(0, `rgb(${v},${v},${v})`);
    gr.addColorStop(0.62, `rgb(${v},${v},${v})`);
    gr.addColorStop(1, '#000');
    g.fillStyle = gr;
    g.fillRect(-1, -1, 2, 2);
  };
  // under every crown the sky is blocked as well as the sun: a soft shade round each trunk, whatever the
  // sun's angle, so trees sit in their own shade and a wood's floor is dim
  // (small plants: one plain oval of shade each. There are thousands of them in the desert)
  const small = (p) => p.own && p.kind === 'bush' && p.h < 1.6;
  g.fillStyle = 'rgb(175,175,175)';
  g.setTransform(S, 0, 0, S, -box.x * S, -box.y * S);
  g.beginPath();
  for (const p of plants) {
    if (!small(p) || p.x < box.x - 2 || p.z < box.y - 2 || p.x > box.x + box.z + 2 || p.z > box.y + box.w + 2) continue;
    const q = p.h * run * 0.42;
    const r = p.width * 0.34;
    g.moveTo(p.x + dx * q + Math.cos(ang) * (r + q), p.z + dz * q + Math.sin(ang) * (r + q));
    g.ellipse(p.x + dx * q, p.z + dz * q, r + q, r, ang, 0, 6.284);
  }
  g.fill();
  for (const p of plants) {
    if (p.x < box.x - 20 || p.z < box.y - 20 || p.x > box.x + box.z + 20 || p.z > box.y + box.w + 20) continue;
    if (p.kind === 'grass' || small(p)) continue;
    const r = p.width * (p.kind === 'pine' ? 0.42 : 0.55);
    g.setTransform(S, 0, 0, S, -box.x * S, -box.y * S);
    const gr = g.createRadialGradient(p.x, p.z, 0, p.x, p.z, r);
    const v = p.kind === 'bush' ? 120 : 150;
    gr.addColorStop(0, `rgb(${v},${v},${v})`);
    gr.addColorStop(0.4, `rgb(${v},${v},${v})`);
    gr.addColorStop(1, '#000');
    g.fillStyle = gr;
    g.fillRect(p.x - r, p.z - r, r * 2, r * 2);
  }
  for (const p of plants) {
    if (p.x < box.x - 40 || p.z < box.y - 40 || p.x > box.x + box.z + 40 || p.z > box.y + box.w + 40) continue;
    if (p.kind === 'grass' || small(p)) continue; // (too fine to throw one)
    const post = p.kind === 'post'; // (a cactus: a plain upright one)
    const pine = p.kind === 'pine';
    const bush = p.kind === 'bush';
    if (post) {
      g.setTransform(S, 0, 0, S, -box.x * S, -box.y * S);
      g.strokeStyle = 'rgb(225,225,225)';
      g.lineCap = 'round';
      const at = (k, o = 0) => [p.x + dx * p.h * run * k - dz * o, p.z + dz * p.h * run * k + dx * o];
      g.lineWidth = p.h * 0.1;
      g.beginPath();
      g.moveTo(p.x, p.z);
      g.lineTo(...at(1));
      g.stroke();
      if (p.width > p.h * 0.25) {
        // its arms
        g.lineWidth = p.h * 0.07;
        g.beginPath();
        for (const o of [-1, 1]) {
          g.moveTo(...at(0.45));
          g.lineTo(...at(0.48, o * p.width * 0.4));
          g.lineTo(...at(0.78, o * p.width * 0.4));
        }
        g.stroke();
      }
      continue;
    }
    const lo = p.h * (bush ? 0.1 : pine ? 0.15 : 0.3); // bottom and top of the crown
    const hi = p.h;
    const r = p.width * (pine ? 0.4 : 0.45);
    const mid = ((lo + hi) / 2) * run;
    const along = r + ((hi - lo) / 2) * run * (pine ? 0.8 : 0.9);
    const v = bush ? 185 : 235;
    // the crown's shadow: one unbroken shape from where the crown starts to where it ends, as wide as the
    // crown at each height (a pine's widest near its foot, a broad tree's in its middle), so however
    // long it falls it stays joined to its tree
    const a0 = lo * run;
    const a1 = hi * run;
    const n = Math.max(2, Math.ceil((a1 - a0) / Math.max(0.8, r * 0.7)));
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const at = a0 + (a1 - a0) * t;
      const w = pine ? r * (1 - 0.8 * t) + 0.3 : r * (0.25 + 0.75 * Math.sin(Math.PI * (0.1 + 0.8 * t)));
      blob(p.x + dx * at, p.z + dz * at, Math.max(w, r * 0.6), w, v);
    }
    // lumps, so it's a crown's shadow, not an oval
    for (let k = 0; k < 3; k++) {
      const a = rnd() * Math.PI * 2;
      const o = rnd() * 0.45;
      blob(p.x + dx * mid + Math.cos(a) * along * o, p.z + dz * mid + Math.sin(a) * r * o, along * 0.45, r * 0.6, v - 25);
    }
    if (!bush) {
      g.setTransform(S, 0, 0, S, -box.x * S, -box.y * S);
      g.strokeStyle = 'rgb(150,150,150)';
      g.lineWidth = Math.max(0.35, p.h * 0.03);
      g.beginPath();
      g.moveTo(p.x, p.z);
      g.lineTo(p.x + dx * lo * run, p.z + dz * lo * run);
      g.stroke();
    }
  }
  // soften (the sky is big; shadow edges blur with distance from the crown)
  const soft = document.createElement('canvas');
  soft.width = c.width;
  soft.height = c.height;
  const sg = soft.getContext('2d', cpu);
  sg.filter = 'blur(0.9px)';
  sg.drawImage(c, 0, 0);
  // Ambient occlusion in the green channel: where little sky reaches the ground at all, darker whatever
  // the sun does: tight round each trunk's foot (all of a bush's) and in under the lip of each bunker.
  const ao = document.createElement('canvas');
  ao.width = c.width;
  ao.height = c.height;
  const ag = ao.getContext('2d', cpu);
  ag.fillStyle = '#000';
  ag.fillRect(0, 0, ao.width, ao.height);
  ag.globalCompositeOperation = 'lighten';
  ag.setTransform(S, 0, 0, S, -box.x * S, -box.y * S);
  for (const p of plants) {
    if (p.kind === 'grass' || small(p)) continue;
    if (p.x < box.x - 5 || p.z < box.y - 5 || p.x > box.x + box.z + 5 || p.z > box.y + box.w + 5) continue;
    const bush = p.kind === 'bush';
    const r = bush ? p.width * 0.42 : Math.min(2.4, Math.max(0.9, p.width * 0.16));
    const gr = ag.createRadialGradient(p.x, p.z, 0, p.x, p.z, r);
    gr.addColorStop(0, bush ? 'rgb(170,170,170)' : '#fff');
    gr.addColorStop(0.35, bush ? 'rgb(130,130,130)' : 'rgb(170,170,170)');
    gr.addColorStop(1, '#000');
    ag.fillStyle = gr;
    ag.fillRect(p.x - r, p.z - r, r * 2, r * 2);
  }
  for (const bp of hole?.bunkerPaths || []) {
    ag.save();
    ag.clip(bp);
    ag.strokeStyle = 'rgb(150,150,150)';
    ag.lineWidth = 2.2;
    ag.stroke(bp);
    ag.restore();
  }
  const aoSoft = document.createElement('canvas');
  aoSoft.width = c.width;
  aoSoft.height = c.height;
  const asg = aoSoft.getContext('2d', cpu);
  asg.filter = 'blur(1.2px)';
  asg.drawImage(ao, 0, 0);
  // the two into one picture: red the sun's shade, green the occlusion (each grey tinted to its one
  // channel, then added; done by the canvas itself, as reading the pixels back stalls for a fifth of a second)
  sg.globalCompositeOperation = 'multiply';
  sg.fillStyle = '#f00';
  sg.fillRect(0, 0, c.width, c.height);
  asg.globalCompositeOperation = 'multiply';
  asg.fillStyle = '#0f0';
  asg.fillRect(0, 0, c.width, c.height);
  sg.globalCompositeOperation = 'lighter';
  sg.filter = 'none';
  sg.drawImage(aoSoft, 0, 0);
  const t = new THREE.CanvasTexture(soft);
  t.flipY = false; // looked up by map position, like the surface map
  t.minFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  return t;
}

function surfaceTexture(hole, ground) {
  const S = 2;
  const c = document.createElement('canvas');
  c.width = Math.ceil(ground.w * S);
  c.height = Math.ceil(ground.h * S);
  const g = c.getContext('2d', { willReadFrequently: true }); // (it's read back as well)
  g.setTransform(S, 0, 0, S, -ground.x * S, -ground.y * S);
  g.lineJoin = 'round';
  g.fillStyle = hole.rim ? 'rgb(34,0,0)' : 'rgb(255,0,0)'; // (34: bare desert, which is lit as sand is; see WASTE in the ground's shader)
  g.fillRect(ground.x, ground.y, ground.w, ground.h);
  if (hole.rim) {
    g.strokeStyle = 'rgb(255,0,0)';
    for (const [p, yd] of [...hole.fairwayPaths.map((f) => [f, hole.rim.fairway]), [hole.greenPath, hole.rim.green], [hole.teePath, hole.rim.tee]]) {
      g.lineWidth = yd * 2;
      g.stroke(p);
    }
  }
  if (hole.world) {
    const L = coastLayers(hole, ground.x, ground.y, ground.w, ground.h);
    g.imageSmoothingEnabled = false;
    g.drawImage(L.bare, L.ox, L.oy, L.W, L.H);
  }
  for (const fw of hole.fairwayPaths || []) {
    g.strokeStyle = 'rgb(150,0,0)';
    g.lineWidth = 5;
    g.stroke(fw);
    g.fillStyle = 'rgb(120,255,0)';
    g.fill(fw);
  }
  if (hole.teePath) {
    g.fillStyle = 'rgb(80,0,0)';
    g.fill(hole.teePath);
  }
  for (const p of [hole.greenPath, ...(hole.targets || []).map((t) => t.path)].filter(Boolean)) {
    g.strokeStyle = 'rgb(70,0,0)';
    g.lineWidth = 3.4;
    g.stroke(p);
    g.fillStyle = 'rgb(0,0,255)';
    g.fill(p);
  }
  g.fillStyle = 'rgb(30,0,0)';
  for (const bp of hole.bunkerPaths || []) g.fill(bp);
  // (over a walled pond there's no ground at all: white, which nothing else is; see WALLS in the ground's shader)
  g.fillStyle = '#fff';
  for (const i of new Set((hole.walls || []).map((q) => q.pond))) g.fill(hole.waterPaths[i]);
  const t = new THREE.CanvasTexture(c);
  t.flipY = false; // the shader looks it up by map position: row 0 is the top of the map, not flipped
  t.minFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  return t;
}

/**
 * The height of a ground mesh made from a PlaneGeometry (x0, z0 its corner, w × h yards in nx × nz
 * squares), read off the very triangles it's drawn with, so the ball sits exactly on what you see.
 */
function gridSurface(x0, z0, w, h, nx, nz, pos) {
  const cx = w / nx;
  const cz = h / nz;
  return (x, z) => {
    const fx = (x - x0) / cx;
    const fz = (z - z0) / cz;
    if (fx < 0 || fz < 0 || fx >= nx || fz >= nz) return null;
    const ix = Math.floor(fx);
    const iz = Math.floor(fz);
    const u = fx - ix;
    const v = fz - iz;
    const at = (i, j) => pos.getY(i + j * (nx + 1));
    // each square is two triangles split from (ix, iz+1) to (ix+1, iz)
    if (u + v <= 1) {
      const a = at(ix, iz);
      return a + (at(ix + 1, iz) - a) * u + (at(ix, iz + 1) - a) * v;
    }
    const c = at(ix + 1, iz + 1);
    return c + (at(ix, iz + 1) - c) * (1 - u) + (at(ix + 1, iz) - c) * (1 - v);
  };
}

/**
 * Coastal rock, shaded on the GPU for any steep face: layered (bands of grey basalt and warmer sandstone,
 * each a little different, warped so they're never ruler-straight, with a dark seam under each), grit and
 * blotches projected three ways so a cliff face never smears, streaks weathered down it, thin cracks, moss
 * on the ledges that face up, and dark, wet rock with a band of weed just above the sea. p: world position
 * (yd, y up, the sea at 0), n: world normal, tex: a tiling noise texture.
 */
/**
 * Rock-face detail from photos (Poly Haven, CC0; tools/prep-rocks.mjs): the light and shade of real
 * strata and cracks, round a middle grey, laid over the rock colours below. Cliff (layered) on the
 * sides, stone (cracked) facing up. uRockPh fades it in once both have loaded.
 */
const GREY = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
GREY.needsUpdate = true;
// (uRockTint: the bare rock's colour next to the coast's; the last number 1 where it's dry: no moss, nothing wet)
const ROCK_PH = { uRockTint: { value: new THREE.Vector4(1, 1, 1, 0) }, uCliffPh: { value: GREY }, uStonePh: { value: GREY }, uRockPh: { value: 0 } };
let rockPhAsked = false;
function loadRockPhotos() {
  if (rockPhAsked) return;
  rockPhAsked = true;
  const L = new THREE.TextureLoader();
  let n = 0;
  for (const [key, file] of [['uCliffPh', 'cliff'], ['uStonePh', 'stone']])
    L.load(`assets/rocks/${file}.jpg`, (t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      t.colorSpace = THREE.NoColorSpace; // brightness to multiply by, not a colour
      ROCK_PH[key].value = t;
      if (++n === 2) ROCK_PH.uRockPh.value = 1;
    });
}

/**
 * Rock shapes from scans (Poly Haven's mossy boulders and two rocks, CC0), cut down by
 * tools/prep-rocks.mjs: eight shapes, each a low version (~400 triangles) and a high one (~1,150).
 * Each vertex carries how light the scan was there (its crevices) and how mossy. Loaded once.
 */
let rockShapes = null;
let rockShapesP = null;
function loadRockShapes() {
  rockShapesP ??= Promise.all([fetch('assets/rocks/rocks.json').then((r) => r.json()), fetch('assets/rocks/rocks.bin').then((r) => r.arrayBuffer())])
    .then(([meta, bin]) => {
      const make = (lv) => {
        const P = new Int16Array(bin, lv.pos, lv.verts * 3);
        const pos = new Float32Array(lv.verts * 3);
        for (let i = 0; i < pos.length; i++) pos[i] = (P[i] / 32767) * meta.scale;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('rockCol', new THREE.BufferAttribute(new Uint8Array(bin, lv.col, lv.verts * 2), 2, true));
        geo.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, lv.idx, lv.tris * 3), 1));
        geo.computeVertexNormals();
        geo.computeBoundingSphere();
        return geo;
      };
      rockShapes = meta.rocks.map((r) => ({ lo: make(r.lo), hi: make(r.hi) }));
      return rockShapes;
    })
    .catch(() => null);
  return rockShapesP;
}

const ROCK_GLSL = `
// Red rock, in beds laid one on another: each bed its own colour and depth, cut by upright cracks, streaked dark where water
// has run down. (Looked up along the face and up it, big things first, so it doesn't repeat like brickwork.)
vec3 redRock(vec3 p, vec3 n, sampler2D tex) {
  float u = abs(n.x) > abs(n.z) ? p.z : p.x;
  float wob = texture2D(tex, p.xz * 0.004 + 0.21).r - 0.5;
  float h = p.y + wob * 14.0;
  float bed = texture2D(tex, vec2(0.13 + wob * 0.05, h * 0.011)).r;
  float bed2 = texture2D(tex, vec2(0.57 + u * 0.0012, h * 0.052)).r;
  float crack = texture2D(tex, vec2(u * 0.021 + 0.4, h * 0.0028)).r;
  float crack2 = texture2D(tex, vec2(u * 0.09, h * 0.011 + 0.3)).r;
  vec3 c = mix(vec3(0.36, 0.145, 0.08), vec3(0.56, 0.31, 0.19), smoothstep(0.32, 0.66, bed));
  c = mix(c, vec3(0.68, 0.46, 0.31), smoothstep(0.62, 0.78, bed2) * 0.55);
  c *= 0.70 + 0.55 * bed2;
  c *= 0.48 + 0.5 * smoothstep(0.3, 0.52, crack) + 0.2 * crack2;
  c = mix(c, vec3(0.19, 0.095, 0.065), smoothstep(0.6, 0.8, crack2) * smoothstep(0.42, 0.62, crack) * 0.5);
  #ifndef LITE
  float close = 1.0 - smoothstep(60.0, 200.0, distance(p, cameraPosition));
  if (close > 0.0) c *= mix(1.0, 0.55 + 0.9 * texture2D(tex, vec2(u * 0.33, h * 0.21)).r, close);
  #endif
  return c;
}
// The slopes at its feet: fallen stones and dust, redder and rougher than the plain.
vec3 scree(vec3 base, vec3 p, sampler2D tex) {
  float a = texture2D(tex, p.xz * 0.06).r;
  float b = texture2D(tex, p.xz * 0.31 + 0.4).r;
  vec3 c = mix(base, vec3(0.45, 0.22, 0.125), 0.62) * (0.62 + 0.45 * a + 0.38 * b);
  return mix(c, vec3(0.20, 0.17, 0.085), smoothstep(0.62, 0.72, b * 0.55 + a * 0.45) * 0.55);
}
uniform sampler2D uCliffPh;
uniform sampler2D uStonePh;
uniform float uRockPh;
uniform vec4 uRockTint;
#ifdef LITE
vec3 rockTone(vec3 p0, vec3 n, sampler2D tex) {
  vec3 p = p0 * (1.0 - 0.68 * uRockTint.w); // (in the desert, everything about it bigger)
  vec2 at = abs(n.x) > abs(n.z) ? p.zy : p.xy;
  float big = texture2D(tex, at * 0.045).r;
  float fine = texture2D(tex, at * 0.4).r;
  float band = p.y * 0.6 + big * 6.0;
  vec3 c = mix(vec3(0.30, 0.29, 0.27), vec3(0.46, 0.40, 0.32), fract(sin(floor(band) * 91.7) * 4375.85));
  c *= (1.0 - 0.45 * smoothstep(0.8, 0.97, fract(band))) * (0.65 + 0.7 * fine);
  c = mix(c, vec3(0.24, 0.30, 0.15), smoothstep(0.55, 0.88, n.y) * smoothstep(0.3, 0.6, big) * 0.85 * (1.0 - uRockTint.w));
  return mix(c, c * 0.4, (1.0 - smoothstep(0.2, 2.8, p.y)) * (1.0 - uRockTint.w)) * uRockTint.rgb;
}
#else
vec3 rockTone(vec3 p0, vec3 n, sampler2D tex) {
  vec3 p = p0 * (1.0 - 0.68 * uRockTint.w);
  vec3 w = pow(abs(n), vec3(4.0));
  w /= (w.x + w.y + w.z);
  float big = texture2D(tex, p.zy * 0.045).r * w.x + texture2D(tex, p.xz * 0.045).r * w.y + texture2D(tex, p.xy * 0.045).r * w.z;
  float mid = texture2D(tex, p.zy * 0.19 + 0.3).r * w.x + texture2D(tex, p.xz * 0.19 + 0.3).r * w.y + texture2D(tex, p.xy * 0.19 + 0.3).r * w.z;
  float fine = texture2D(tex, p.zy * 0.8).r * w.x + texture2D(tex, p.xz * 0.8).r * w.y + texture2D(tex, p.xy * 0.8).r * w.z;
  float streak = texture2D(tex, vec2((p.x + p.z) * 0.45, p.y * 0.11)).r;
  float band = p.y * 0.6 + big * 5.0 + mid * 1.2;
  float layer = floor(band);
  float lt = fract(band);
  float hue = fract(sin(layer * 91.7) * 4375.85);
  vec3 c = mix(vec3(0.30, 0.29, 0.27), vec3(0.46, 0.40, 0.32), hue);
  c = mix(c, vec3(0.55, 0.54, 0.50), smoothstep(0.62, 0.9, mid) * 0.45);
  c *= 1.0 - 0.5 * smoothstep(0.8, 0.97, lt);
  // (with the photos in, they carry the fine grain and the cracks; the made-up ones only hint)
  c *= mix(0.7 + 0.6 * fine, 0.9 + 0.2 * fine, uRockPh);
  c *= 0.88 + 0.22 * streak;
  float cr = abs(texture2D(tex, vec2(p.x * 0.7 + p.z * 0.45, p.y * 0.22 - p.z * 0.2) * 0.4).r - 0.5);
  c *= mix(mix(0.4, 1.0, smoothstep(0.012, 0.045, cr)), 1.0, uRockPh * 0.6);
  if (uRockPh > 0.0) {
    // the photos: strata about a yard deep on the sides, cracked stone facing up. Each direction is
    // looked up only where a face turns that way, and the second, larger size (so the repeat doesn't
    // show) only within 90 yd
    vec2 sc = vec2(0.085, 0.12);
    float far = smoothstep(60.0, 90.0, distance(p0, cameraPosition));
    float ph = 0.0;
    if (w.x > 0.02) {
      float v = texture2D(uCliffPh, p.zy * sc).r;
      if (far < 1.0) v *= mix(0.6 + 0.8 * texture2D(uCliffPh, p.zy * sc * 0.31 + 0.43).r, 1.0, far);
      ph += v * w.x;
    }
    if (w.z > 0.02) {
      float v = texture2D(uCliffPh, p.xy * sc).r;
      if (far < 1.0) v *= mix(0.6 + 0.8 * texture2D(uCliffPh, p.xy * sc * 0.31 + 0.43).r, 1.0, far);
      ph += v * w.z;
    }
    if (w.y > 0.02) {
      float v = texture2D(uStonePh, p.xz * 0.11).r;
      if (far < 1.0) v *= mix(0.6 + 0.8 * texture2D(uStonePh, p.xz * 0.034 + 0.27).r, 1.0, far);
      ph += v * w.y;
    }
    ph += 0.5 * ((w.x > 0.02 ? 0.0 : w.x) + (w.z > 0.02 ? 0.0 : w.z) + (w.y > 0.02 ? 0.0 : w.y)); // (the slivers skipped: neutral)
    c *= mix(1.0, clamp(ph * 2.0, 0.25, 1.8), uRockPh);
  }
  float up = smoothstep(0.55, 0.88, n.y);
  c = mix(c, vec3(0.24, 0.30, 0.15) * (0.75 + 0.5 * fine), up * smoothstep(0.3, 0.6, big) * 0.85 * (1.0 - uRockTint.w));
  float wet = (1.0 - smoothstep(0.2, 2.8, p.y)) * (1.0 - uRockTint.w);
  c = mix(c, c * 0.4 + vec3(0.01, 0.025, 0.012) * (1.0 - smoothstep(0.4, 1.4, p.y)), wet);
  return c * uRockTint.rgb;
}
#endif
`;
const ROCK_ON = { value: 0 }; // 1 on the coastal holes, 2 in the desert

const NO_CUT = { value: new THREE.Vector4(1e9, 1e9, -1e9, -1e9) };
function groundMaterial(map, opts = {}, cut = NO_CUT) {
  DETAIL ??= detailTexture();
  PHOTO.uGrassPh.value ??= DETAIL;
  const walls = !!opts.walls;
  delete opts.walls;
  PHOTO.uSandPh.value ??= DETAIL;
  PHOTO.uDesertPh.value ??= GREY;
  for (const k of ['uLawn', 'uLawnN', 'uRough', 'uRoughN']) PHOTO[k].value ??= DETAIL;
  loadPhotoGround();
  const m = new THREE.MeshLambertMaterial({ map, ...opts });
  if (walls) m.defines = { WALLS: 1 };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uDetail = { value: DETAIL };
    sh.uniforms.uCut = cut;
    sh.uniforms.uRockOn = ROCK_ON;
    Object.assign(sh.uniforms, SURF, PHOTO, ROCK_PH);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nuniform vec4 uCut;')
      // under the middle of the detailed patch round the ball the coarse ground is sunk out of sight, so
      // it can't poke up through the patch in a hollow and the ball sits on the one surface you see
      // (moving vertices, not discarding pixels, keeps the GPU's early depth test working)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(position, 1.0)).xyz;\nif (vWPos.x > uCut.x && vWPos.x < uCut.z && vWPos.z > uCut.y && vWPos.z < uCut.w) transformed.y -= 0.6;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uDetail;\nuniform sampler2D uGrassPh;\nuniform sampler2D uSandPh;\nuniform sampler2D uDesertPh;\nuniform float uPhReady;\nuniform vec4 uPhTune;\nuniform vec4 uGrade;\nuniform float uRoughDk;\nuniform vec2 uSat;\nuniform sampler2D uSurf;\nuniform vec4 uSurfBox;\nuniform vec4 uFw;\nuniform vec3 uGreen;\nuniform sampler2D uShade;\nuniform vec3 uContact;\nuniform vec4 uSole[2];\nuniform vec2 uSoleOn;\nuniform sampler2D uLawn;\nuniform sampler2D uLawnN;\nuniform sampler2D uRough;\nuniform sampler2D uRoughN;\nuniform vec4 uPh2;\nuniform vec4 uPh3;\nuniform float uPhDark;\nuniform float uPhDry;\nuniform float uRockOn;\nvarying vec3 vWPos;\n' + ROCK_GLSL + '\nvec2 gPl;\nvec2 gPr;\nvec2 gPl1;\nvec2 gPr1;\nfloat gW0;\nfloat gW1;\nfloat gRoughW;\nfloat gBump;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        #ifdef WALLS
        {
          vec3 over = texture2D(uSurf, (vWPos.xz - uSurfBox.xy) / uSurfBox.zw).rgb;
          if (min(over.g, over.b) > 0.5) discard; // (the pond: see surfaceTexture)
        }
        #endif
        #ifdef LITE
        {
          // (the painted course, a little grain, the trees' shade)
          vec3 surf = texture2D(uSurf, (vWPos.xz - uSurfBox.xy) / uSurfBox.zw).rgb;
          float len = surf.r;
          float grain = texture2D(uDetail, vWPos.xz * mix(1.3, 0.55, len)).r - 0.5;
          float patchy = texture2D(uDetail, vWPos.xz * 0.07 + 0.37).r - 0.5;
          float close = 1.0 - smoothstep(6.0, 60.0, distance(vWPos, cameraPosition));
          float sandW = (1.0 - smoothstep(0.025, 0.06, abs(len - 0.118))) * pow(1.0 - surf.b, 4.0) * (1.0 - surf.g);
          diffuseColor.rgb *= 1.0 + (grain * 0.9 * close + patchy * 0.3) * mix(0.3, 1.0, len) * (1.0 - sandW * 0.5);
          vec3 graded = pow(max(diffuseColor.rgb, 0.0), vec3(uGrade.w)) * uGrade.rgb * (1.0 - uRoughDk * smoothstep(0.55, 1.0, len));
          graded = mix(vec3(dot(graded, vec3(0.2126, 0.7152, 0.0722))), graded, mix(uSat.x, uSat.y, smoothstep(0.55, 1.0, len)));
          diffuseColor.rgb = mix(graded, diffuseColor.rgb, sandW);
          vec2 shAo = texture2D(uShade, (vWPos.xz - uSurfBox.xy) / uSurfBox.zw).rg;
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.36, 0.41, 0.5), shAo.r) * (1.0 - 0.55 * shAo.g);
          float nearHim = distance(vWPos.xz, uContact.xy);
          if (nearHim < 1.4) {
            diffuseColor.rgb *= 1.0 - uContact.z * (1.0 - smoothstep(0.1, 0.75, nearHim));
            for (int i = 0; i < 2; i ++) {
              vec2 a = uSole[i].xy, ab = uSole[i].zw - a;
              float d = distance(vWPos.xz, a + ab * clamp(dot(vWPos.xz - a, ab) / max(1e-4, dot(ab, ab)), 0.0, 1.0));
              diffuseColor.rgb *= 1.0 - 0.82 * (i == 0 ? uSoleOn.x : uSoleOn.y) * (1.0 - smoothstep(0.045, 0.17, d));
            }
          }
        }
        #else
        {
          vec3 surf = texture2D(uSurf, (vWPos.xz - uSurfBox.xy) / uSurfBox.zw).rgb;
          float len = surf.r; // 0 green … 1 rough
          float camD = distance(vWPos, cameraPosition);
          float near = 1.0 - smoothstep(12.0, 70.0, camD);
          float b = texture2D(uDetail, vWPos.xz * 0.11 + 0.37).r;
          float c = texture2D(uDetail, vWPos.xz * 0.021 + 0.71).r;
          // blades: fine and faint on the green, coarse and strong in the rough
          float a;
          float sandW = 0.0;
          gBump = 0.0;
          if (uPhReady > 0.5) {
            sandW = (1.0 - smoothstep(0.025, 0.06, abs(len - 0.118))) * pow(1.0 - surf.b, 4.0) * (1.0 - surf.g);
            float greenW = surf.b;
            gRoughW = smoothstep(0.5, 0.9, len);
            // real grass colour at three sizes: blade by blade close to you, the same photo four times
            // bigger a little way off and sixteen times bigger in the distance (each turned and shifted so
            // the repeats never line up), so there's grass grain at every distance, not flat paint
            gW0 = 1.0 - smoothstep(5.0, 16.0, camD);
            float w2 = smoothstep(28.0, 85.0, camD);
            gW1 = max(1.0 - gW0 - w2, 0.0);
            mat2 rot1 = mat2(0.8, -0.6, 0.6, 0.8);
            mat2 rot2 = mat2(-0.28, 0.96, -0.96, -0.28);
            gPl = vWPos.xz * uPh2.x * (1.0 + greenW * 1.2);
            gPr = vWPos.xz * uPh2.y;
            gPl1 = rot1 * gPl * 0.25 + 0.43;
            gPr1 = rot1 * gPr * 0.25 + 0.61;
            vec3 lawn = vec3(0.0);
            vec3 rgh = vec3(0.0);
            if (gRoughW < 0.999) {
              if (gW0 > 0.0) lawn += gW0 * texture2D(uLawn, gPl).rgb;
              if (gW1 > 0.0) lawn += gW1 * texture2D(uLawn, gPl1).rgb;
              if (w2 > 0.0) lawn += w2 * texture2D(uLawn, rot2 * gPl * 0.0625 + 0.19).rgb;
            }
            if (gRoughW > 0.001) {
              if (gW0 > 0.0) rgh += gW0 * texture2D(uRough, gPr).rgb;
              if (gW1 > 0.0) rgh += gW1 * texture2D(uRough, gPr1).rgb;
              if (w2 > 0.0) rgh += w2 * texture2D(uRough, rot2 * gPr * 0.0625 + 0.37).rgb;
            }
            vec3 ph = mix(lawn, rgh, gRoughW) * 2.0;
            float amp = mix(uPh2.z, uPh2.w, gRoughW) * (1.0 - greenW * 0.55) * (gW0 + gW1 * 0.75 + w2 * 0.5);
            // the photo's dark gaps between blades count for less than its bright tips on the short grass
            // (so no dark specks), a little less in the rough
            vec3 dev = ph - 1.0;
            dev = mix(dev, vec3(dot(dev, vec3(0.3, 0.6, 0.1))), uPhDry * gRoughW * 0.7);
            dev *= mix(vec3(mix(uPhDark, 0.78 - 0.4 * uPhDry, gRoughW)), vec3(1.0 - 0.25 * uPhDry * gRoughW), step(0.0, dev));
            vec3 k = max(1.0 + dev * amp, 0.05);
            // broad patches: lighter and darker, yellower and bluer, as real turf is
            k *= 1.0 + uPh3.x * (b - 0.5) * 2.0;
            k *= mix(vec3(1.0 - uPh3.z, 1.0 - uPh3.z * 0.6, 1.0 + uPh3.z * 0.2), vec3(1.0 + uPh3.z, 1.0 + uPh3.z * 0.6, 1.0 - uPh3.z), smoothstep(0.3, 0.7, c));
            diffuseColor.rgb *= mix(k, vec3(1.0), sandW);
            gBump = uPh3.w * (1.0 - sandW) * (1.0 - greenW * 0.6);
            a = 0.5;
            if (sandW > 0.01) {
              a = mix(a, 0.5 + (texture2D(uSandPh, vWPos.xz * uPhTune.w).r - 0.5) * 2.2, sandW);
              // raked: soft ridges that wander a little, seen up close
              float rk = sin(dot(vWPos.xz, vec2(0.83, 0.55)) * 7.5 + c * 16.0 + b * 7.0) * (1.0 - smoothstep(0.122, 0.129, len)); // (WASTE: nobody rakes the desert)
              a += rk * 0.22 * sandW * (1.0 - smoothstep(6.0, 40.0, camD));
            }
          } else {
            a = texture2D(uDetail, vWPos.xz * mix(1.7, 0.55, len)).r;
          }
          float amp = mix(0.28, 1.15, len);
          float grain = mix(1.0, 1.0 + (a - 0.5) * 0.76 * amp, near * 0.85);
          if (uRockOn > 1.5 && sandW > 0.01 && len > 0.122) {
            // the open desert: grit close by, the same at a bigger size further off, and broad drifts
            float g1 = texture2D(uDesertPh, vWPos.xz * 0.36).r - 0.5;
            float g2 = texture2D(uDesertPh, mat2(0.8, -0.6, 0.6, 0.8) * vWPos.xz * 0.083 + 0.3).r - 0.5;
            grain = 1.0 + sandW * (g1 * 1.5 * (1.0 - smoothstep(10.0, 45.0, camD)) + g2 * 0.95 * (1.0 - 0.5 * smoothstep(60.0, 160.0, camD)) + (b - 0.5) * 0.3 + (c - 0.5) * 0.45);
          }
          if (uPhReady < 0.5) {
            grain *= 1.0 + (b - 0.5) * 0.26 * mix(0.35, 1.0, len);
            grain *= 0.93 + 0.14 * c;
          }
          // mowing sheen: grass leaning away looks lighter, towards you darker, so stripes shift as you look round
          vec3 V = cameraPosition - vWPos;
          vec2 vd = normalize(V.xz + vec2(1e-4));
          float fb = mod(floor((vWPos.z - uFw.x) / uFw.y), 2.0) < 0.5 ? 1.0 : -1.0;
          float fsh = fb * vd.x;
          if (uFw.z > 0.0) {
            // (cut twice, one way and then across it)
            vec2 fd = vec2(sin(uFw.z), cos(uFw.z));
            float f1 = mod(floor(dot(vWPos.xz, fd) / uFw.y), 2.0) < 0.5 ? 1.0 : -1.0;
            float f2 = mod(floor(dot(vWPos.xz, vec2(-fd.x, fd.y)) / uFw.y), 2.0) < 0.5 ? 1.0 : -1.0;
            fsh = (f1 * dot(vd, vec2(fd.y, -fd.x)) + f2 * dot(vd, vec2(fd.y, fd.x))) * 0.7;
          }
          float sheen = surf.g * fsh * uFw.w * (uPhReady > 0.5 ? 0.12 : 0.075);
          vec2 d = vWPos.xz - uGreen.xy;
          float y1 = 0.7071 * (d.y - d.x);
          float y2 = 0.7071 * (d.y + d.x);
          float g1 = mod(floor((y1 + uGreen.z) / 2.2), 2.0) < 0.5 ? 1.0 : -1.0;
          float g2 = mod(floor((y2 + uGreen.z) / 2.2), 2.0) < 0.5 ? 1.0 : -1.0;
          sheen += surf.b * (g1 * dot(vd, vec2(0.7071, 0.7071)) + g2 * dot(vd, vec2(0.7071, -0.7071))) * 0.04;
          diffuseColor.rgb *= grain * (1.0 + sheen);
          vec3 graded = pow(max(diffuseColor.rgb, 0.0), vec3(uGrade.w)) * uGrade.rgb * (1.0 - uRoughDk * smoothstep(0.55, 1.0, len));
          graded = mix(vec3(dot(graded, vec3(0.2126, 0.7152, 0.0722))), graded, mix(uSat.x, uSat.y, smoothstep(0.55, 1.0, len)));
          diffuseColor.rgb = mix(diffuseColor.rgb, graded, 1.0 - sandW);
          // tree shadows: only the sky lights the grass there, so darker and a little cooler
          vec2 shAo = texture2D(uShade, (vWPos.xz - uSurfBox.xy) / uSurfBox.zw).rg;
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.36, 0.41, 0.5), shAo.r) * (1.0 - 0.55 * shAo.g);
          // the turf round the golfer's feet gets less sky
          float nearHim = distance(vWPos.xz, uContact.xy);
          if (nearHim < 1.4) {
            diffuseColor.rgb *= 1.0 - uContact.z * (1.0 - smoothstep(0.1, 0.75, nearHim));
            for (int i = 0; i < 2; i ++) {
              vec2 a = uSole[i].xy, ab = uSole[i].zw - a;
              float d = distance(vWPos.xz, a + ab * clamp(dot(vWPos.xz - a, ab) / max(1e-4, dot(ab, ab)), 0.0, 1.0));
              diffuseColor.rgb *= 1.0 - 0.82 * (i == 0 ? uSoleOn.x : uSoleOn.y) * (1.0 - smoothstep(0.045, 0.17, d));
            }
          }
        }
        #endif`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        if (uRockOn > 0.5) {
          // on the coast, any steep face is bare rock (the painted ground would only smear down it)
          vec3 wn = normalize(cross(dFdx(vWPos), dFdy(vWPos)));
          if (wn.y < 0.0) wn = -wn;
          // (how steep goes by the rounded ground, or a bank only just steep enough comes out in tiles)
          float rockW = 1.0 - smoothstep(0.42, 0.72, mix(wn.y, inverseTransformDirection(normalize(vNormal), viewMatrix).y, 0.85));
          float lie = mix(wn.y, inverseTransformDirection(normalize(vNormal), viewMatrix).y, 0.85);
          if (uRockOn > 1.5) {
            float sc = 1.0 - smoothstep(0.86, 0.965, lie);
            if (sc > 0.01) diffuseColor.rgb = mix(diffuseColor.rgb, scree(diffuseColor.rgb, vWPos, uDetail), sc);
          }
          if (uRockOn < 1.5) rockW = max(rockW, (1.0 - smoothstep(0.6, 2.2, vWPos.y)) * (1.0 - smoothstep(0.82, 0.95, wn.y)));
          if (rockW > 0.01) diffuseColor.rgb = mix(diffuseColor.rgb, uRockOn > 1.5 ? redRock(vWPos, wn, uDetail) : rockTone(vWPos, wn, uDetail), rockW);
        }
        #ifndef LITE
        if (gBump > 0.001 && gW0 > 0.0) {
          // the photos' bumps, close up (further off they'd average out flat, so they're skipped there)
          vec3 n = vec3(0.0, 0.0, 1.0);
          vec2 tilt = vec2(0.0);
          if (gRoughW < 0.999) tilt += (1.0 - gRoughW) * (texture2D(uLawnN, gPl).xy * 2.0 - 1.0);
          if (gRoughW > 0.001) tilt += gRoughW * (texture2D(uRoughN, gPr).xy * 2.0 - 1.0);
          n.xy = gW0 * tilt;
          vec3 T = (viewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz;
          vec3 B = (viewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz;
          normal = normalize(normal * max(n.z, 0.2) + (T * n.x + B * n.y) * gBump);
        }
        #endif`
      );
  };
  return lite(m);
}
const vnoise3 = (x, y, z) => 0.5 + 0.25 * Math.sin(x * 1.7 + y * 2.3) * Math.cos(z * 1.9 - x * 0.7) + 0.25 * Math.sin(y * 3.1 + z * 2.7 + x * 0.4);

const SNOW = new THREE.Color('#e9eef6');
const HILL = {
  bed: new THREE.Color('#5f5a48'),
  deep: new THREE.Color('#22303a'),
  rock: new THREE.Color('#6b6457'),
  sand: new THREE.Color('#c9b98d'),
  grass: new THREE.Color('#7d8346'),
  conifer: new THREE.Color('#1f3a25'),
  brush: new THREE.Color('#6b6a3e'),
  dune: new THREE.Color('#a39a5a'),
  hollow: new THREE.Color('#6f8142'),
};

/**
 * The sea: long swells and wind chop (moving normals), the sky in it with a fresnel, a sun glitter, a
 * dark blue-green body that goes clear and sandy in the shallows, and surf: a white line where it meets
 * the rocks and sand, and lines of broken water running in towards the shore. vDepth: yd of water.
 */
function oceanMaterial() {
  return lite(new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: true,
    uniforms: {
      ...THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          uTime: { value: 0 },
          uDeep: { value: new THREE.Color('#0a2430') },
          uMid: { value: new THREE.Color('#123b46') },
          uShallow: { value: new THREE.Color('#3c7f76') },
          uWind: { value: 8 },
          uFarSea: { value: new THREE.Vector3(0.66, 0.735, 0.79) }, // mph: whitecaps out at sea when it blows
        },
      ]),
      uTop: { value: SKY_TOP },
      uHorizon: { value: SKY_HORIZON },
      uSun: { value: SUN_DIR },
      ...SKY,
    },
    vertexShader: `
      attribute float depth;
      varying vec3 vW;
      varying float vDepth;
      #include <fog_pars_vertex>
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        vDepth = depth;
        vec4 mvPosition = viewMatrix * w;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform vec3 uFarSea; uniform float uTime; uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uSun; uniform vec3 uDeep; uniform vec3 uMid; uniform vec3 uShallow; uniform float uSkyReady; uniform float uWind;
      varying vec3 vW;
      varying float vDepth;
      ${SKY_LOOKUP}
      #include <fog_pars_fragment>
      ${GLSL_NOISE}
      // a travelling swell: its slope along x and z
      vec2 swell(vec2 p, vec2 dir, float len, float amp, float speed, float t) {
        float k = 6.2832 / len;
        float ph = dot(p, dir) * k - t * speed * k;
        return dir * cos(ph) * amp * k;
      }
      #ifdef LITE
      void main() {
        if (vDepth <= -0.02) discard;
        vec2 p = vW.xz;
        float t = uTime;
        vec2 sl = swell(p, normalize(vec2(0.92, 0.38)), 34.0, 0.16, 3.2, t) + swell(p, normalize(vec2(0.8, -0.6)), 19.0, 0.09, 2.4, t);
        float fn = vnoise(p * 0.5 + vec2(t * 0.45, t * 0.2));
        float far = smoothstep(60.0, 600.0, distance(cameraPosition, vW));
        vec3 n = normalize(vec3(-sl.x - (fn - 0.5) * 0.3 * (1.0 - 0.7 * far), 1.0, -sl.y - (fn - 0.5) * 0.2 * (1.0 - 0.7 * far)));
        vec3 v = normalize(cameraPosition - vW);
        float fres = 0.03 + 0.97 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
        vec3 r = reflect(-v, n);
        vec3 sky = mix(uHorizon, uTop, 0.35 + 0.65 * smoothstep(0.0, 0.6, r.y));
        float d = vDepth;
        vec3 body = mix(mix(uShallow, uMid, smoothstep(0.3, 4.0, d)), uDeep, smoothstep(4.0, 18.0, d));
        vec3 col = mix(body, sky, min(fres, 0.9));
        col += vec3(1.0, 0.95, 0.85) * pow(max(dot(r, uSun), 0.0), 90.0) * 1.2;
        float foam = 1.0 - smoothstep(0.0, 0.35 + 0.6 * fn, d);
        foam = max(foam, smoothstep(0.7, 0.97, sin(d * 2.6 - t * 1.7 + fn * 4.0)) * (1.0 - smoothstep(0.5, 1.8, d)) * fn) * (1.0 - far * 0.7);
        col = mix(col, vec3(0.93, 0.95, 0.94), foam * 0.85);
        gl_FragColor = vec4(col, smoothstep(-0.02, 0.12, d) * max(mix(0.45, 0.97, smoothstep(0.15, 4.5, d)), foam * 0.9));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        // (out at the edge the sea's a shade darker than the sky behind it, as it is: not a white band)
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * uFarSea, smoothstep(fogNear, fogFar, vFogDepth) * 0.9);
      }
      #else
      void main() {
        if (vDepth <= -0.02) discard;
        vec2 p = vW.xz;
        float t = uTime;
        float camD = distance(cameraPosition, vW);
        float far = smoothstep(60.0, 600.0, camD);
        // long swells rolling in from the west, and chop on top
        vec2 sl = swell(p, normalize(vec2(0.92, 0.38)), 34.0, 0.16, 3.2, t) + swell(p, normalize(vec2(0.8, -0.6)), 19.0, 0.09, 2.4, t)
          + swell(p, normalize(vec2(0.98, 0.1)), 11.0, 0.05, 1.8, t);
        float e = 0.25;
        vec2 q = p * 0.55 + vec2(t * 0.5, t * 0.22);
        float h0 = vnoise(q) + 0.5 * vnoise(q * 2.3 + 5.0);
        float hx = vnoise(q + vec2(e, 0.0)) + 0.5 * vnoise((q + vec2(e, 0.0)) * 2.3 + 5.0);
        float hz = vnoise(q + vec2(0.0, e)) + 0.5 * vnoise((q + vec2(0.0, e)) * 2.3 + 5.0);
        vec2 chop = vec2(hx - h0, hz - h0) / e * mix(0.3, 0.02, far);
        // (waves too small and far off to see one by one are smoothed out, or they sparkle)
        float fine = smoothstep(40.0, 260.0, camD);
        sl *= 1.0 - 0.93 * fine;
        chop *= 1.0 - 0.9 * fine;
        vec3 n = normalize(vec3(-(sl.x + chop.x), 1.0, -(sl.y + chop.y)));
        vec3 v = normalize(cameraPosition - vW);
        float fres = 0.03 + 0.97 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
        // (far off, what's seen of each wave is the side turned to you: less of the bright horizon in it, more of the sky higher up)
        fres *= 1.0 - 0.42 * fine;
        // (long soft bands of wind on it instead)
        fres *= 1.0 + fine * 0.35 * (vnoise(p * vec2(0.012, 0.03) + t * 0.02) - 0.5) + fine * 0.3 * (vnoise(p * vec2(0.05, 0.11)) - 0.5) * (1.0 - far);
        vec3 r = reflect(-v, n);
        r = normalize(vec3(r.x, max(r.y, 0.0) + 0.24 * fine, r.z));
        vec3 sky = mix(mix(uHorizon, uTop, 0.35), uTop, pow(smoothstep(0.0, 0.6, r.y), 0.65));
        if (uSkyReady > 0.5) sky = pow(skyPhoto(vec3(r.x, max(r.y, 0.02), r.z)), vec3(1.1)) * 0.95;
        float d = vDepth;
        vec3 body = mix(uShallow, uMid, smoothstep(0.3, 4.0, d));
        body = mix(body, uDeep, smoothstep(4.0, 18.0, d));
        // light coming up through the face of the swells
        body += vec3(0.02, 0.07, 0.07) * max(0.0, sl.x) * 2.0;
        vec3 col = mix(body, sky, clamp(fres, 0.0, 0.9));
        col += vec3(1.0, 0.95, 0.85) * pow(max(dot(r, uSun), 0.0), 220.0) * 2.6;
        // the glitter path: a broad sheen towards the sun, broken into sparks by the chop
        float sunR = max(dot(r, uSun), 0.0);
        float spark = smoothstep(0.78, 0.95, vnoise(p * 3.1 + vec2(t * 1.3, -t * 0.9)) * 0.6 + vnoise(p * 7.3 - vec2(t * 2.1, 0.0)) * 0.4);
        col += vec3(1.0, 0.93, 0.8) * pow(sunR, 18.0) * (0.12 + spark * 1.4) * (1.0 - far * 0.4);
        // surf: the water surges up the rocks and sand as each swell arrives (bigger in the sets that come
        // every so often), broken lines of foam run in, patches of it drift about
        float fn = vnoise(p * 0.35 + vec2(t * 0.15, 0.0)) * 0.6 + vnoise(p * 1.3 - vec2(0.0, t * 0.3)) * 0.4;
        vec2 sd = normalize(vec2(0.92, 0.38));
        float surge = 0.5 + 0.5 * sin(dot(p, sd) * 0.185 - t * 0.6);
        float sets = 0.55 + 0.45 * smoothstep(0.2, 0.9, 0.5 + 0.5 * sin(t * 0.07 + dot(p, sd) * 0.004));
        float edge = 1.0 - smoothstep(0.0, (0.25 + 0.3 * fn) + surge * surge * 0.9 * sets, d);
        float band = sin(d * 2.6 - t * 1.7 + fn * 4.0);
        float lines = smoothstep(0.7, 0.97, band) * (1.0 - smoothstep(0.4, 1.4 + sets, d)) * smoothstep(0.35, 0.7, fn + 0.15);
        float drift = smoothstep(0.66, 0.82, fn) * (1.0 - smoothstep(0.8, 2.6, d)) * 0.35;
        // whitecaps out at sea, when the wind's up: few, short-lived, here and there
        float wc = smoothstep(0.8, 0.9, vnoise(p * 0.11 + vec2(t * 0.09, t * 0.04)) * 0.55 + vnoise(p * 0.6 - vec2(t * 0.35, 0.0)) * 0.45);
        wc *= smoothstep(8.0, 20.0, uWind) * smoothstep(3.0, 8.0, d) * 0.6;
        float foam = clamp(edge + lines + drift + wc, 0.0, 1.0) * (1.0 - far * 0.7);
        col = mix(col, vec3(0.93, 0.95, 0.94), foam * 0.85);
        float a = smoothstep(-0.02, 0.12, d);
        // clear in the shallows, so the sand and rock beneath show through
        float clear = mix(0.45, 0.97, smoothstep(0.15, 4.5, d));
        gl_FragColor = vec4(col, a * max(clear, foam * 0.9) * (1.0 - far * 0.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        // (out at the edge the sea's a shade darker than the sky behind it, as it is: not a white band)
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * uFarSea, smoothstep(fogNear, fogFar, vFogDepth) * 0.9);
      }
      #endif`,
  }));
}

/** Ponds: sky reflections with a fresnel, wind ripples, a sun glint, and a soft edge where it's shallow. */
function waterMaterial() {
  return lite(new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: true,
    // merge() copies what it's given, so the photo sky's settings are added after: shared, not copied,
    // so the ponds see the photo once it loads (and the sun and sky colours if the sky changes)
    uniforms: {
      ...THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          uTime: { value: 0 },
          uDeep: { value: new THREE.Color('#0b2a33') },
          uShallow: { value: new THREE.Color('#2a5a4c') },
          uBody: { value: 0 },
          uReflOn: { value: 0 },
        },
      ]),
      ...REFL,
      uTop: { value: SKY_TOP },
      uHorizon: { value: SKY_HORIZON },
      uSun: { value: SUN_DIR },
      ...SKY,
    },
    vertexShader: `
      attribute float depth;
      uniform mat4 uReflMat;
      varying vec3 vW;
      varying float vDepth;
      varying vec4 vRefl;
      #include <fog_pars_vertex>
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        vRefl = uReflMat * w;
        vDepth = depth;
        vec4 mvPosition = viewMatrix * w;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform float uTime; uniform float uBody; uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uSun; uniform vec3 uDeep; uniform vec3 uShallow; uniform float uSkyReady;
      uniform sampler2D uRefl; uniform float uReflOn;
      varying vec3 vW;
      varying vec4 vRefl;
      ${SKY_LOOKUP}
      varying float vDepth;
      #include <fog_pars_fragment>
      ${GLSL_NOISE}
      #ifdef LITE
      void main() {
        if (vDepth <= 0.0) discard;
        vec2 p = vW.xz;
        float t = uTime;
        float near = 1.0 - smoothstep(8.0, 70.0, distance(cameraPosition, vW));
        float w0 = vnoise(p * 1.1 + vec2(t * 0.35, t * 0.2)) - 0.5;
        vec3 n = normalize(vec3(w0 * (0.03 + 0.14 * near), 1.0, sin(p.x * 1.7 - t * 0.9 + w0 * 5.0) * (0.008 + 0.03 * near)));
        vec3 v = normalize(cameraPosition - vW);
        float fres = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
        vec3 r = reflect(-v, n);
        vec3 sky = mix(vec3(0.045, 0.085, 0.06), mix(uHorizon, uTop, 0.45 + 0.55 * smoothstep(0.0, 0.6, r.y)), smoothstep(0.07, 0.3, r.y));
        vec3 col = mix(mix(uShallow, uDeep, smoothstep(0.0, 0.7, vDepth)), sky, min(fres, 0.85));
        col += vec3(1.0, 0.95, 0.85) * pow(max(dot(r, uSun), 0.0), 120.0) * 1.6;
        gl_FragColor = vec4(col, smoothstep(0.0, 0.025, vDepth) * 0.94);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
      #else
      void main() {
        if (vDepth <= 0.0) discard;
        vec2 p = vW.xz;
        float t = uTime;
        // ripples: a few travelling waves plus noise
        float e = 0.08;
        float h0 = vnoise(p * 0.9 + vec2(t * 0.35, t * 0.2)) + 0.5 * vnoise(p * 2.3 - vec2(t * 0.5, -t * 0.3));
        float hx = vnoise((p + vec2(e, 0.0)) * 0.9 + vec2(t * 0.35, t * 0.2)) + 0.5 * vnoise((p + vec2(e, 0.0)) * 2.3 - vec2(t * 0.5, -t * 0.3));
        float hz = vnoise((p + vec2(0.0, e)) * 0.9 + vec2(t * 0.35, t * 0.2)) + 0.5 * vnoise((p + vec2(0.0, e)) * 2.3 - vec2(t * 0.5, -t * 0.3));
        // ripples soften with distance so they don't shimmer into noise
        float camD = distance(cameraPosition, vW);
        float amp = 0.012 + 0.06 * (1.0 - smoothstep(8.0, 70.0, camD));
        vec3 n = normalize(vec3(-(hx - h0) / e * amp, 1.0, -(hz - h0) / e * amp));
        vec3 v = normalize(cameraPosition - vW);
        float fres = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
        vec3 r = reflect(-v, n);
        // low reflections pick up the dark tree line round the pond, higher ones the sky
        // (kept bluer than a true mirror so water always reads as water from the tee)
        vec3 sky = mix(mix(uHorizon, uTop, 0.45), uTop, pow(smoothstep(0.0, 0.6, r.y), 0.65));
        // the real sky in the water (the photo is screen-toned, so take it back toward scene light first)
        if (uSkyReady > 0.5) sky = pow(skyPhoto(vec3(r.x, max(r.y, 0.02), r.z)), vec3(1.15)) * 0.92;
        vec3 trees = vec3(0.05, 0.1, 0.08) * (0.8 + 0.4 * vnoise(p * 0.15));
        // with the photo, low reflections are mostly the tree line across the pond (the photo's own
        // horizon is pale haze, which made a flat pond look like a grey slab from the tee)
        // (trees across a pond stand ~0.1–0.15 high as seen from its surface, so below that it's all trees;
        // ripples tip some reflections up into the sky, which gives the broken glints of real water)
        float skyShare = uSkyReady > 0.5 ? smoothstep(0.07, 0.3, r.y) : 0.55 + 0.45 * smoothstep(0.0, 0.12, r.y);
        if (uSkyReady > 0.5) trees = vec3(0.045, 0.085, 0.06) * (0.75 + 0.5 * vnoise(p * 0.15 + 3.0));
        sky = mix(trees, sky, skyShare);
        // the real reflection when there is one: the banks, trees and sky mirrored, broken up by the ripples
        // (still water is a good mirror even looking fairly steeply down: the body's dark, the reflection bright)
        if (uReflOn > 0.5) {
          // (with a little of the sky's blue kept, so a pond mirroring dark woods still reads as water)
          sky = mix(texture2D(uRefl, vRefl.xy / vRefl.w + n.xz * 0.12).rgb, sky, 0.14);
          fres = 0.14 + 0.86 * pow(1.0 - max(dot(n, v), 0.0), 3.0);
        }
        vec3 body = mix(uShallow, uDeep, smoothstep(0.0, 0.7, vDepth));
        vec3 col = mix(body, sky, clamp(fres, 0.0, uReflOn > 0.5 ? 0.92 : 0.85) * (1.0 - uBody));
        col += vec3(1.0, 0.95, 0.85) * pow(max(dot(r, uSun), 0.0), 180.0) * 2.2;
        float shore = 1.0 - smoothstep(0.0, 0.06, vDepth);
        col = mix(col, vec3(0.08, 0.1, 0.06), shore * 0.5);
        gl_FragColor = vec4(col, smoothstep(0.0, 0.025, vDepth) * 0.94);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
      #endif`,
  }));
}

/**
 * A big sheet of ground or sea cut into n × n tiles, each skipped when it's out of view (as one piece, all of it would
 * be worked through every frame). They share its points; only which triangles go with which tile is new.
 */
function tiled(mesh, n) {
  const g = mesh.geometry;
  const p = g.attributes.position;
  const ix = g.index.array;
  const box = new THREE.Box3().setFromBufferAttribute(p);
  // (a sheet that thins out to the horizon is cut up by where most of it is)
  const xs = [];
  const zs = [];
  for (let i = 0; i < ix.length; i += 3 * Math.max(1, Math.floor(ix.length / 6000))) {
    xs.push(p.getX(ix[i]));
    zs.push(p.getZ(ix[i]));
  }
  const cuts = (a) => (a.sort((x, y) => x - y), Array.from({ length: n - 1 }, (_, k) => a[Math.floor(((k + 1) * a.length) / n)]));
  const cx = cuts(xs);
  const cz = cuts(zs);
  const slot = (c, v) => {
    let k = 0;
    while (k < c.length && v > c[k]) k++;
    return k;
  };
  const list = Array.from({ length: n * n }, () => []);
  for (let i = 0; i < ix.length; i += 3) list[slot(cz, p.getZ(ix[i])) * n + slot(cx, p.getX(ix[i]))].push(ix[i], ix[i + 1], ix[i + 2]);
  const out = new THREE.Group();
  const v = new THREE.Vector3();
  for (const l of list) {
    if (!l.length) continue;
    const t = new THREE.BufferGeometry();
    for (const k in g.attributes) t.setAttribute(k, g.attributes[k]);
    t.setIndex(p.count > 65535 ? new THREE.Uint32BufferAttribute(l, 1) : new THREE.Uint16BufferAttribute(l, 1));
    box.makeEmpty();
    for (const i of l) box.expandByPoint(v.fromBufferAttribute(p, i));
    t.boundingBox = box.clone();
    t.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(t, mesh.material);
    m.receiveShadow = mesh.receiveShadow;
    m.renderOrder = mesh.renderOrder;
    out.add(m);
  }
  out.material = mesh.material;
  return out;
}

export const GROUND_TUNE = { PHOTO, SURF };

/**
 * Times of day: each its own photo sky (and so the sun's height), the sun's bearing (az, degrees on the map: 180 is
 * from the left as you play, -90 from straight ahead, 90 from behind), the colour and strength of the sunlight
 * and of the light from the sky, the haze, and the sea's colour.
 */
export const TIMES = {
  morning: { label: 'Morning', sky: 'morning', az: 148, sun: 0xffe1b8, sunI: 2.6, hemi: [0xd4e5ff, 0x3a5228, 0.95], exposure: 1.08, fog: [120, 1250], sea: ['#0b2934', '#16434e', '#3b7c75'] },
  midday: { label: 'Midday', sky: 'midday', az: 140, sun: 0xffeccc, sunI: 3.0, hemi: [0xd9e8ff, 0x3a5228, 1.02], exposure: 1.1, fog: [150, 1500], sea: ['#0a2430', '#123b46', '#3c7f76'] },
  dusk: { label: 'Dusk', sky: 'evening', az: -146, sun: 0xffbd85, sunI: 3.8, hemi: [0xb9c3dc, 0x3a4a2c, 1.15], exposure: 1.12, fog: [120, 1250], sea: ['#0d1f2c', '#1b3444', '#4a6a6a'] },
};

/**
 * The ball's shadow on the turf, worked out at each spot of a small patch of ground: how much of the sun the
 * ball covers from there (its edge softening the further the light has come past it, as the sun isn't a point),
 * and how much of the sky. What's left is what lights the grass. So it falls away from the sun, longer as the
 * sun gets lower, blue and faint when most of the light is the sky's, and is hardly there under trees.
 */
function ballShade() {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(24), 3).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5, 4, 5, 6, 6, 5, 7]);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uBall: { value: new THREE.Vector4() }, uSun: { value: SUN_DIR }, uSunPart: { value: new THREE.Vector3(0.7, 0.7, 0.7) }, uFade: { value: 1 }, uShade: SURF.uShade, uSurfBox: SURF.uSurfBox },
    vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec4 uBall; uniform vec3 uSun; uniform vec3 uSunPart; uniform float uFade; uniform sampler2D uShade; uniform vec4 uSurfBox;
      varying vec3 vP;
      void main() {
        vec3 d = uBall.xyz - vP;
        float r = uBall.w;
        float t = dot(d, uSun);
        float w = r * 0.3 + max(t, 0.0) * 0.014; // half the soft edge's width
        float sunOff = t > 0.0 ? (1.0 - smoothstep(r - w, r + w, length(d - uSun * t))) * min(1.0, r * r / (w * w)) : 0.0;
        float d2 = max(dot(d, d), r * r);
        float skyOff = clamp(d.y / sqrt(d2) * r * r / d2, 0.0, 1.0);
        vec3 sun = uSunPart * (1.0 - texture2D(uShade, (vP.xz - uSurfBox.xy) / uSurfBox.zw).r);
        vec3 sky = 1.0 - uSunPart;
        vec3 left = (sky * (1.0 - 0.9 * skyOff) + sun * (1.0 - sunOff)) / (sky + sun);
        gl_FragColor = vec4(mix(vec3(1.0), pow(left, vec3(0.6)), uFade), 1.0); // (over a picture that's already on the screen's curve)
      }`,
    // it darkens what's there
    blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
    transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, side: THREE.DoubleSide,
  });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.matrixAutoUpdate = false;
  m.renderOrder = 4.5;
  return m;
}
/** Lay the patch where the shadow falls, following the ground. False if there's no shadow worth drawing. */
function placeBallShade(m, x, y, z, r, h, groundAt) {
  const s = SUN_DIR;
  const flat = Math.hypot(s.x, s.z);
  const [ax, az] = [-s.x / flat, -s.z / flat]; // the way shadows fall
  const run = ((h + r) * flat) / s.y;
  const fade = clamp01((16 - run) / 6);
  if (fade <= 0) return false;
  const w = r * 0.3 + (h / s.y) * 0.014;
  const long = (r + w) / s.y + r * 0.3;
  const near = h < 0.3; // close to the ground it blocks the sky under it as well
  const from = near ? Math.min(-3.5 * r, run - long) : run - long;
  const side = Math.max(near ? 3.5 * r : 0, (r + w) * 1.15);
  const p = m.geometry.attributes.position;
  for (let i = 0; i < 4; i++) {
    const a = from + ((run + long - from) * i) / 3;
    for (const [j, e] of [-side, side].entries()) {
      const px = x + ax * a - az * e;
      const pz = z + az * a + ax * e;
      p.setXYZ(i * 2 + j, px, groundAt(px, pz) + 0.002, pz);
    }
  }
  p.needsUpdate = true;
  m.material.uniforms.uBall.value.set(x, y, z, r);
  m.material.uniforms.uFade.value = fade;
  return true;
}

export class ShotView {
  constructor(canvas) {
    this.canvas = canvas;
    // (edges are smoothed in the stage's own picture, so the canvas needn't be)
    const r = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, depth: false, powerPreference: 'high-performance' });
    r.debug.checkShaderErrors = /[?&]debug/.test(location.search); // (asking after each one makes the driver build them one at a time)
    this.chip = graphicsChip(r.getContext());
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.1;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = r;
    // the water's mirror picture: drawn small (it's broken up by ripples anyway), only while water's in view
    this.refl = {
      rt: new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType }),
      cam: new THREE.PerspectiveCamera(),
      scale: 0.33,
      frustum: new THREE.Frustum(),
      m: new THREE.Matrix4(),
      plane: new THREE.Plane(),
      v: new THREE.Vector3(),
      t: new THREE.Vector3(),
      q: new THREE.Vector4(),
      clip: new THREE.Vector4(),
      size: new THREE.Vector2(),
    };
    REFL.uRefl.value = this.refl.rt.texture;
    // Realistic trees load in the background; until they're ready (or if they can't load) the simple
    // trees stand in, and the hole on screen is replanted as soon as they arrive.
    this.treeKit = null;
    const trees = new Promise((ok) => (this.treesIn = ok));
    this.whenTrees = Promise.race([trees, new Promise((ok) => setTimeout(ok, 6000))]);
    loadTreeKit(r)
      .then((kit) => {
        (this.kits ??= {}).woods = kit;
        if ((this.kitFor || 'woods') !== 'woods') return;
        this.treeKit = kit;
        if (this.level) kit.near = kit.far.uniforms.uNear.value = this.spec().trees;
        if (this.hole) this.replantTrees();
      })
      .catch((e) => console.warn('Realistic trees not loaded; keeping the simple ones.', e))
      .finally(() => this.treesIn());

    this.scene = new THREE.Scene();
    this.sky = skyDome();
    this.scene.add(this.sky);
    this.scene.fog = new THREE.Fog(SKY_HORIZON.clone(), 170, 1700);
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.05, 2500);

    this.gallery = new Gallery(this.scene, SUN_DIR);
    this.gallery.warm = (g) => this.getReady(g);
    Object.assign(this.gallery, { renderer: this.renderer, camera: this.camera });
    this.hemi = new THREE.HemisphereLight(0xd9e8ff, 0x3a5228, 1.02);
    this.scene.add(this.hemi);
    this.timeKey = 'midday';
    const sun = new THREE.DirectionalLight(0xffeccc, 3.0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const sc = sun.shadow.camera;
    sc.left = -3.5;
    sc.right = 3.5;
    sc.top = 3.5;
    sc.bottom = -3.5;
    sc.near = 1;
    sc.far = 80;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    this.sun = sun;
    this.stage = new Stage(r, this.scene, this.camera, sun);
    this.scene.add(sun, sun.target);

    // Far ground so the world doesn't end at the course edge.
    const far = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshLambertMaterial({ color: 0x2b4a2a }));
    this.farGround = far;
    far.rotation.x = -Math.PI / 2;
    far.position.y = -60;
    far.renderOrder = 9; // (last but the sky: nearly all of it is behind something)
    this.scene.add(far);

    this.holeGroup = new THREE.Group();
    this.scene.add(this.holeGroup);
    this.fx = new Effects(this.scene);

    // Ball + tee
    // Dimpled ball: a bump map of ~360 dimples, slightly glossy cover.
    const bump = new THREE.CanvasTexture(dimpleBumpCanvas());
    bump.anisotropy = 4;
    this.ball = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_R, 48, 32),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.32, bumpMap: bump, bumpScale: 3 })
    );
    this.ball.castShadow = false; // (the sun's shadow map is far too coarse for a ball: it gets its own)
    this.ball.renderOrder = 5;
    this.scene.add(this.ball);
    // The ball's shadow: one, worked out for the sun where it is and the ball where it is (see ballShade).
    this.ballShadow = ballShade();
    this.scene.add(this.ballShadow);
    light(this.ball.material, { alone: true });
    this.tee = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.003, 0.03, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }));
    this.scene.add(this.tee);

    // Shot tracer
    this.trailGeo = new LineGeometry();
    this.trailMat = new LineMaterial({ color: 0xffd23f, linewidth: 3.5, transparent: true, opacity: 0.95, worldUnits: false });
    this.trail = new Line2(this.trailGeo, this.trailMat);
    this.trail.visible = false;
    this.trail.frustumCulled = false;
    // (as thick when only a part of the view's being drawn)
    this.trail.onBeforeRender = (r) => {
      const v = r.getViewport((this._port ??= new THREE.Vector4()));
      this.trailMat.resolution.set(v.z * (this.stage?.part.x ?? 1), v.w * (this.stage?.part.y ?? 1));
    };
    this.scene.add(this.trail);
    this.trailPts = [];

    this.golfer = new Golfer();
    // (shown only once the graphics card has everything he's drawn with ready)
    this.golfer.warm = (root) => {
      this.inMirror = null;
      return this.stage.ready(root).then(() => void this.mirrorGolfer(root));
    };
    {
      // soft studio reflections for the club's chrome (otherwise metal renders near black)
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.golfer.envMap = pmrem.fromScene(new RoomEnvironment(), 0.02).texture;
      pmrem.dispose();
    }
    this.golfer.surface = (x, z) => this.surfaceAt(x, z);
    this.scene.add(this.golfer.root);
    this.caddie = new Caddie(this); // (nobody yet: see standCaddie)
    this.scene.add(this.caddie.group);
    this.teeBits = new TeeBits(); // markers and sign
    this.scene.add(this.teeBits.group);
    // the cover's soft sheen: the same studio light the club reflects
    this.ball.material.envMap = this.golfer.envMap;
    this.ball.material.envMapIntensity = 0.45;
    onSky = () => this.hole && this.placeLight();

    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.mode = 'address';
    this.resize();
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.portrait = w / h < 1;
    this.baseFov = this.portrait ? 64 : 46;
    this.camera.fov = this.baseFov;
    this.applyOffset();
    this.trailMat.resolution.set(w, h);
    for (const g of this.ghosts || []) g.mat.resolution.set(w, h);
  }

  /** Title screen on/off: the camera drifts round the golfer and the picture shifts clear of the menu. */
  get titleCam() {
    return !!this._title;
  }
  set titleCam(v) {
    if (!!v === !!this._title) return;
    this._title = !!v;
    this.applyOffset();
  }

  /** Choosing his clothes (from the title screen): the camera comes round to the front. */
  set dressing(v) {
    this._dressing = !!v;
    this.closeUp = false; // (his hat, hair or face: closer in)
    this.applyOffset();
  }

  /** The ball's away (true): the swing pad goes, so the picture eases over to the middle of the screen. */
  /** Up high to see down the hole and aim (see aim.js): { yaw: the way it's looking, d: how far off he's aiming, zoom }, or null. */
  setPlan(p) {
    this.plan = p;
    this.gliding = !!this.offNow;
    this.applyOffset();
  }
  /** The spot on the ground under a point on the screen, or null. */
  pick(px, py) {
    const c = this.camera;
    const a = new THREE.Vector3((px / window.innerWidth) * 2 - 1, 1 - (py / window.innerHeight) * 2, 0.5).unproject(c).sub(c.position).normalize();
    const p = c.position.clone();
    if (a.y > -0.01) return null;
    for (let i = 0; i < 400; i++) {
      const h = p.y - this.groundAt(p.x, p.z);
      if (h < 0.05) return { x: p.x, y: p.z };
      p.addScaledVector(a, Math.max(0.05, h * 0.7));
      if (Math.hypot(p.x - c.position.x, p.z - c.position.z) > 900) return null;
    }
    return { x: p.x, y: p.z };
  }
  /** The ground, or the water over it. */
  groundAt(x, y) {
    const w = this.terrain.waterLevelAt(x, y);
    return Math.max(this.hAt(x, y), w ?? -1e9);
  }

  setAway(v) {
    this.away = v;
    this.gliding = v && !!this.offNow; // (back again, it's a cut)
    this.applyOffset();
  }

  applyOffset() {
    this.placeView();
    // (what it comes to, kept so it can be eased to)
    const v = this.camera.view?.enabled ? this.camera.view : null;
    this.offTo = v ? { x: v.offsetX, y: v.offsetY } : { x: 0, y: 0 };
    if (!this.gliding) return void (this.offNow = { ...this.offTo });
    this.camera.setViewOffset(window.innerWidth, window.innerHeight, this.offNow.x, this.offNow.y, window.innerWidth, window.innerHeight);
  }

  /** …a bit further each frame. */
  glide(dt) {
    if (!this.gliding) return;
    const k = this.snapped ? 1 : 1 - Math.exp(-dt * 3.5);
    const to = this.offTo;
    const s = this.offNow;
    s.x += (to.x - s.x) * k;
    s.y += (to.y - s.y) * k;
    if (Math.abs(to.x - s.x) + Math.abs(to.y - s.y) < 0.5) {
      Object.assign(s, to);
      this.gliding = false;
    }
    this.camera.setViewOffset(window.innerWidth, window.innerHeight, s.x, s.y, window.innerWidth, window.innerHeight);
  }

  /** Turned round for a left-hander, or back: the words on things are painted again, so they read the right way. */
  turnRound() {
    this.holeGroup.traverse((o) => o.userData.letter?.());
    if (this.teeBits.words) this.teeBits.letter(...this.teeBits.words);
    this.applyOffset();
  }

  placeView() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    // On narrow screens the swing pad covers the right side: centre the picture in the space left of it.
    // (left-handed, the picture's turned round after it's drawn: what isn't turned round with it, the menus and the result, is on
    // the other side as far as this goes)
    const m = HAND.left ? -1 : 1;
    const pad = document.getElementById('pad');
    if ((this.onGolfer && this.fixed.live && !this._title) || this.plan) this.camera.clearViewOffset();
    else if (this.onGolfer && !this._title) {
      // clear of the result card: to the left of it, or above it on an upright phone
      if (h > w) this.camera.setViewOffset(w, h, 0, h * 0.19, w, h);
      else this.camera.setViewOffset(w, h, m * (w / 2 - Math.max(w * 0.18, (w - Math.min(460, w * 0.56) - Math.max(12, w * 0.07)) / 2)), 0, w, h); // (the middle of what's left of it)
    } else if (this._title) {
      // Portrait: lift the golfer above the title. Wide: push the golfer right of the menu.
      if (h > w) {
        // centre the golfer in the space above the menu
        const menu = document.querySelector(this._dressing ? '#outfit' : '#title .menu-main');
        const free = menu ? menu.getBoundingClientRect().top : h * 0.5;
        const centre = Math.max(70, free * 0.56);
        this._tight = Math.max(1, (h * 0.5) / free); // less room above the panel: stand further back
        this.camera.setViewOffset(w, h, 0, h * 0.5 - centre, w, h);
      }
      else {
        this._tight = 1;
        this.camera.setViewOffset(w, h, -m * w * (h < 520 && !this._dressing ? 0.27 : 0.2), 0, w, h); // (a phone's menu is wider)
      }
    } else if (w < 700 && pad && !this.away) {
      // (the pad is see-through, so the picture can run a little behind it: this keeps the whole golfer in view)
      const box = pad.getBoundingClientRect();
      const visibleCentre = (HAND.left ? w - box.right : box.left) * (this.club?.putter && h > w ? 0.9 : 0.77);
      this.camera.setViewOffset(w, h, w / 2 - visibleCentre, 0, w, h);
    } else if (h < 520 && w > h && !this.away) {
      // (on its side: the club and the buttons are on the left, so he's stood a little to the right of them)
      this.camera.setViewOffset(w, h, -w * (this.club?.putter ? 0.05 : 0.03), 0, w, h);
    } else {
      this.camera.clearViewOffset();
    }
    this.camera.updateProjectionMatrix();
  }

  /**
   * Range quick fire: a ball already hit flies, lands and rolls out by itself (with its own tracer) while
   * the golfer tees up the next. The balls stay lying out on the range for a while; the tracers fade.
   */
  addGhost(shot) {
    this.ghosts ??= [];
    const sim = shot.sim;
    const end = shotLanding(shot);
    const x0 = sim.x[0], y0 = sim.y[0];
    const lvl = this.terrain.waterLevelAt(end.x, end.y);
    const h1 = lvl == null ? this.hAt(end.x, end.y) : Math.max(this.hAt(end.x, end.y), lvl);
    const mat = new LineMaterial({ color: this.trailMat.color.getHex(), linewidth: 3, transparent: true, opacity: 0.9, worldUnits: false });
    mat.resolution.copy(this.trailMat.resolution);
    const line = new Line2(new LineGeometry(), mat);
    line.frustumCulled = false;
    line.visible = false;
    const mesh = new THREE.Mesh(this.ball.geometry, this.ball.material);
    mesh.renderOrder = 5;
    this.scene.add(line, mesh);
    this.ghosts.push({ sim, T: shot.T, t: 0, mesh, line, mat, pts: [], fb: { x0, y0, h0: this.hAt(x0, y0), h1, dx: end.x - x0, dy: end.y - y0 }, gone: sim.events.some((e) => e.type === 'water' || e.type === 'ob') });
    // (no more than a dozen lying about: the oldest is picked up)
    while (this.ghosts.length > 12) this.dropGhost(this.ghosts[0]);
  }

  dropGhost(g) {
    g.mesh.removeFromParent();
    g.line.removeFromParent();
    g.line.geometry.dispose();
    g.mat.dispose();
    this.ghosts.splice(this.ghosts.indexOf(g), 1);
  }

  clearGhosts() {
    for (const g of [...(this.ghosts || [])]) this.dropGhost(g);
  }

  updateGhosts(dt) {
    if (!this.ghosts?.length) return;
    for (const g of [...this.ghosts]) {
      g.t += dt;
      const { t: T, x, y, z } = g.sim;
      const n = T.length - 1;
      let i = g.i || 0;
      while (i < n - 1 && T[i + 1] <= g.t) i++;
      g.i = i;
      const j = Math.min(i + 1, n);
      const u = T[j] > T[i] ? Math.min(1, Math.max(0, (g.t - T[i]) / (T[j] - T[i]))) : 1;
      const bx = x[i] + (x[j] - x[i]) * u;
      const by = y[i] + (y[j] - y[i]) * u;
      const bz = Math.max(0, z[i] + (z[j] - z[i]) * u);
      const ground = this.surfaceAt(bx, by);
      let yy;
      if (g.t < g.T) {
        const f = g.fb;
        const L2 = f.dx * f.dx + f.dy * f.dy;
        const k = L2 > 1e-6 ? clamp01(((bx - f.x0) * f.dx + (by - f.y0) * f.dy) / L2) : 1;
        yy = Math.max(ground, f.h0 + (f.h1 - f.h0) * k + bz) + BALL_R;
      } else yy = ground + bz + BALL_R;
      g.mesh.position.set(bx, yy, by);
      // into the water or out of bounds: gone once it's there
      g.mesh.visible = !(g.gone && g.t >= T[n]);
      // the tracer: drawn through the flight, then fading once it's down
      const last = g.pts[g.pts.length - 1];
      if (g.t < g.T + 0.4 && (!last || last.distanceTo(g.mesh.position) > 0.3)) {
        g.pts.push(g.mesh.position.clone());
        if (g.pts.length > 1) {
          const arr = [];
          for (const v of g.pts) arr.push(v.x, v.y, v.z);
          const geo = new LineGeometry();
          geo.setPositions(arr);
          g.line.geometry.dispose();
          g.line.geometry = geo;
          g.line.computeLineDistances();
        }
      }
      const fade = Math.min(1, Math.max(0, (g.t - g.T - 0.3) / 2.6));
      g.mat.opacity = 0.9 * (1 - fade) * (1 - fade);
      g.line.visible = g.pts.length > 1 && g.mat.opacity > 0.01;
      // picked up a minute after it stops
      if (g.t > T[n] + 60) this.dropGhost(g);
    }
  }

  setHole(hole, ground, noise) {
    const land = LANDS[hole.land];
    const dry = arid(hole.land);
    PHOTO.uPhDry.value = hole.land === 'links' ? 1 : land?.dry || 0;
    if (dry || hole.rim) loadDesertFloor();
    ROCK_ON.value = land?.flat ? 0 : dry ? 2 : hole.world && (!land || land.shore?.cliff) ? 1 : 0;
    ROCK_PH.uRockTint.value.set(...(land?.rock || [1, 1, 1]), land?.rock && !land.shore ? 1 : 0);
    if (land?.rock) loadRockPhotos();
    this.useKit(hole.land || 'woods');
    this.clearGhosts();
    this.hideBall = false;
    this.applyTime(hole);
    this.hole = hole;
    this.noise = noise;
    // (the ground he stood on is gone, even if the new tee is at the same place on its map)
    this._ground = null;
    this._standKey = null;
    const old = this.holeResources();
    this.holeGroup.clear();

    this.terrain = buildTerrain(hole);
    const H = (this.hAt = this.terrain.heightAt);
    const flat = this.terrain.meshAt;
    const walls = !!hole.walls?.length;
    this.pitched?.dispose();
    this.pitched = null;
    this.fx.setGround(this.holeGroup, H);

    // Ground: the painted course draped over the terrain (with pond beds instead of the map's blue water).
    const img = hole.water?.length || hole.world || hole.bunkers?.length ? paintGround(hole, ground.S, ground.x, ground.y, ground.w, ground.h, noise, { bed: true }) : ground.img;
    const tex = new THREE.CanvasTexture(img);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const gnx = Math.round(ground.w / 2);
    const gnz = Math.round(ground.h / 2);
    const gg = new THREE.PlaneGeometry(ground.w, ground.h, gnx, gnz);
    gg.rotateX(-Math.PI / 2);
    gg.translate(ground.x + ground.w / 2, 0, ground.y + ground.h / 2);
    const gp = gg.attributes.position;
    for (let i = 0; i < gp.count; i++) gp.setY(i, flat(gp.getX(i), gp.getZ(i)));
    gg.computeVertexNormals();
    SURF.uSurf.value = surfaceTexture(hole, ground);
    SURF.uSurfBox.value.set(ground.x, ground.y, ground.w, ground.h);
    const mow = { cross: [6.5, 0.785, 1], diamond: [9, 0.46, 1], halves: [6, 0, 0], bands: [8, 0, 1.2] }[land?.mow] || [6, 0, 1];
    SURF.uFw.value.set(hole.bounds.h / 2 - Math.hypot(hole.bounds.w, hole.bounds.h) / 2, ...mow);
    if (hole.greenBox) {
      const gb = hole.greenBox;
      SURF.uGreen.value.set(gb.x + gb.w / 2, gb.y + gb.h / 2, Math.hypot(gb.w, gb.h) / 2);
    }
    this.groundSurf = gridSurface(ground.x, ground.y, ground.w, ground.h, gnx, gnz, gp);
    this.patchSurf = null;
    this.patchCut = { value: NO_CUT.value.clone() };
    const gm = new THREE.Mesh(gg, groundMaterial(tex, { walls }, this.patchCut));
    gm.receiveShadow = true;
    this.groundMesh = gm;
    this.holeGroup.add(tiled(gm, 5));
    this.buildHills(hole, ground, img);
    this.buildWater(hole);
    this.buildOcean(hole, ground);
    this.buildRocks(hole);
    this.buildClubhouse(hole);
    this.buildWorks(hole);
    // which way the sea lies from the hole (for the seabirds)
    this.seaward = null;
    if (hole.world) {
      const { w: bw, h: bh } = hole.bounds;
      let sx = 0;
      let sz = 0;
      for (let a = 0; a < 16; a++) {
        const x = bw / 2 + Math.cos((a / 16) * 6.283) * 300;
        const z = bh / 2 + Math.sin((a / 16) * 6.283) * 300;
        if (hole.coastDist(x, z) < 0) {
          sx += Math.cos((a / 16) * 6.283);
          sz += Math.sin((a / 16) * 6.283);
        }
      }
      const l = Math.hypot(sx, sz);
      if (l > 0.5) this.seaward = [sx / l, sz / l];
    }

    // High-detail patch around the ball (repainted each shot).
    this.patchCanvas = null;
    this.patch = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), groundMaterial(null, { walls, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -4 })); // (just enough: more would shift where his shadow lands, see stage.js)
    this.patch.receiveShadow = true;
    this.patch.visible = false;
    // Draw order, nearest things first, so the GPU skips ground it would only paint over: the grass blades,
    // then this patch, then the trees, then the coarse ground (whose costly shading under the patch and
    // behind the trees is then never run). The meshes all sit at the origin, so three.js can't sort them.
    this.patch.renderOrder = -2;
    this.holeGroup.add(this.patch);

    // 3D grass blades round the ball (grown with the patch), from the course map and the painted ground.
    const sc = SURF.uSurf.value.image;
    this.surfData = { data: sc.getContext('2d').getImageData(0, 0, sc.width, sc.height).data, w: sc.width, h: sc.height, x: ground.x, y: ground.y, S: 2 };
    // (one field for every hole: a new one would mean building its shader again, a third of a second)
    this.grass ??= new GrassField({ uShade: SURF.uShade, uSurfBox: SURF.uSurfBox, uContact: SURF.uContact, uSole: SURF.uSole, uSoleOn: SURF.uSoleOn, uGrade: PHOTO.uGrade, uRoughDk: PHOTO.uRoughDk, uSat: PHOTO.uSat });
    this.grass.mesh.visible = false;
    this.grass.mesh.geometry.instanceCount = 0;
    this.grass.density = this.spec().grass;
    this.grass.mesh.renderOrder = -3;
    this.holeGroup.add(this.grass.mesh);

    this.buildTrees(hole);
    this.buildRidges(hole);
    this.buildFlag(hole);
    this.seatCup();
    this.buildSlope(hole);
    this.freeOld(old);
    this.gallery.setHole(hole, H);
    this.hold();
  }

  /**
   * Something new to draw (another hole, or its trees arriving): nothing's drawn until the graphics card has the means to, all built side by
   * side. (Drawn before then, each new thing would stop the whole game while it's built: seconds, somewhere new.)
   */
  hold() {
    if (!this.settled) return; // (it's all still coming, as the game starts: see prepare)
    const turn = (this.holding = (this.holding || 0) + 1);
    this.prepared = this.mirrorReady = false;
    const el = this.renderer.domElement;
    const veil = setTimeout(() => (el.style.opacity = 0), 140);
    this.stage.ready().then(async () => {
      // (somewhere new, its trees are still growing: bare hills aren't shown while they do, unless they're a long time about it)
      for (let i = 0; i < 50 && turn === this.holding && this.growing && this.growing === this.kitFor; i++) await new Promise((r) => setTimeout(r, 50));
      if (turn !== this.holding) return clearTimeout(veil);
      clearTimeout(veil);
      el.style.opacity = '';
      this.prepared = true;
      this.placeLight();
      await this.readyMirror();
      if (turn !== this.holding) return;
      this.mirrorReady = true;
      this.touchAll();
    });
  }

  /** The same for the water's mirror picture (its colours are stored another way). */
  async readyMirror(root = this.scene) {
    if (!this.refl.scale) return;
    await this.stage.ready(root, this.refl.rt);
  }

  /** The light on people out on the course now, next to midday's. */
  crowdLight() {
    const at = (t) => {
      const s = new THREE.Color(t.sun).multiplyScalar(t.sunI * 0.62);
      return s.add(new THREE.Color(t.hemi[0]).multiplyScalar(t.hemi[2] * 0.8));
    };
    const a = at(TIMES[this.timeKey] || TIMES.midday);
    const b = at(TIMES.midday);
    return new THREE.Vector3(a.r / b.r, a.g / b.g, a.b / b.b);
  }

  /** What the hole's meshes hold on the GPU: geometries (and instance buffers) and textures. */
  holeResources() {
    const geo = new Set();
    const tex = new Set();
    // (not a render target's own picture, such as the water's mirror: freeing that would break it)
    const addTex = (v) => v?.isTexture && !v.isRenderTargetTexture && tex.add(v);
    this.holeGroup.traverse((o) => {
      if (o.geometry) geo.add(o.geometry);
      if (o.isInstancedMesh) geo.add(o);
      for (const m of o.material ? [].concat(o.material) : []) {
        for (const k in m) addTex(m[k]);
        if (m.uniforms) for (const k in m.uniforms) addTex(m.uniforms[k].value);
      }
    });
    addTex(SURF.uSurf.value);
    return { geo, tex };
  }

  /**
   * Free what the last hole used and this one doesn't (shared pieces, such as the trees' shapes, stay).
   * Not its materials: they hold no memory of their own, and freeing them would throw away their
   * compiled shaders, to be built again (a stall of a third of a second or so) on the next hole.
   */
  freeOld(old) {
    const now = this.holeResources();
    for (const g of old.geo) if (!now.geo.has(g)) g.dispose();
    for (const t of old.tex) if (!now.tex.has(t)) t.dispose();
  }

  /** The land beyond the hole: rolling, wooded hills fading into the haze. */
  buildHills(hole, ground, img) {
    const H = this.hAt;
    const { w, h } = hole.bounds;
    const ext = 900;
    const W = w + ext * 2;
    const D = h + ext * 2;
    const land = LANDS[hole.land];
    const desert = arid(hole.land);
    const step = hole.world || desert ? 10 : 16;
    const geo = new THREE.PlaneGeometry(W, D, Math.round(W / step), Math.round(D / step));
    geo.rotateX(-Math.PI / 2);
    geo.translate(w / 2, 0, h / 2);
    const pos = geo.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const a = new THREE.Color(land?.hills?.[0] || (desert ? '#a87a55' : '#284a28'));
    const b = new THREE.Color(land?.hills?.[1] || (desert ? '#c49a70' : '#3e6a33'));
    const stone = HILL.rock.clone();
    if (land?.rock && !desert) stone.multiply(new THREE.Color(...land.rock));
    const c = new THREE.Color();
    // (at the edge of the course's own ground the land beyond has that ground's colours, easing into its own over SEAM yards: no line between them)
    const SEAM = 90;
    const rim = rimColors(img, ground, !desert);
    const cut = new THREE.Color();
    const lawn = this.terrain.lawn;
    const mown = new THREE.Color(land?.paint?.rough || '#4f7d3c');
    const s = hole.seed * 3 + 1;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const inside = x > ground.x && x < ground.x + ground.w && z > ground.y && z < ground.y + ground.h;
      const m = 17; // a full span in from the edge, so no sunk span shows past the course ground
      const deepIn = x > ground.x + m && x < ground.x + ground.w - m && z > ground.y + m && z < ground.y + ground.h - m;
      // under the course it is never seen: keep it well down, since its 16 yd spans would otherwise
      // cut through the hollows of the course ground as dark patches
      // (on the property, the land is looked up once for both its height and its colour)
      const wd = hole.world ? hole.world(x, z) : null;
      let gy;
      const near = lawn ? lawn(x, z) : 0;
      if (wd && !inside && !near) {
        const n = worldGround(hole, x, z, wd);
        gy = n.roll + n.broad;
      } else gy = H(x, z);
      pos.setY(i, gy - (deepIn ? 12 : inside ? 0.6 : 0));
      c.copy(a).lerp(b, fbm(x / 70, z / 70, s, 3) * 0.9);
      if (wd) {
        // the property: rock on the cliffs and stacks, sand in the cove, tawny grass on the bluffs,
        // the dark of the conifer woods inland, sea bed under the water
        if (wd.sea || wd.h < 0.2) c.copy(HILL.bed).lerp(HILL.deep, Math.min(1, -wd.h / 12));
        else if (wd.cliff > 0.35) c.copy(stone).multiplyScalar(0.85 + 0.3 * fbm(x / 9, z / 9, 7, 2));
        else if (wd.beach > 0.25) c.copy(HILL.sand);
        else if (land?.shore) c.lerp(b, wd.coastal * 0.7);
        else if (hole.land) c.copy(HILL.dune).lerp(HILL.hollow, THREE.MathUtils.smoothstep(fbm(x / 31, z / 31, s + 5, 2), 0.4, 0.62) * 0.75).multiplyScalar(0.85 + 0.3 * fbm(x / 12, z / 12, s + 9, 2));
        else c.lerp(HILL.grass, Math.min(1, wd.coastal * 1.2)).lerp(HILL.conifer, 0.35 * (1 - wd.coastal));
      } else if (desert && fbm(x / 13, z / 13, s + 5, 2) > 0.56) c.lerp(HILL.brush, 0.45); // (brush, too far off to draw)
      const off = Math.hypot(Math.max(0, ground.x - x, x - ground.x - ground.w), Math.max(0, ground.y - z, z - ground.y - ground.h));
      if (rim && off < SEAM && !(wd && (wd.sea || wd.h < 0.2 || wd.cliff > 0.35 || wd.beach > 0.25))) c.lerp(rim(x, z, cut), 1 - THREE.MathUtils.smoothstep(off, 0, SEAM));
      if (near) c.lerp(mown, near);
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const hm = new THREE.MeshLambertMaterial({ vertexColors: true });
    const rocky = hole.world || (desert && !land?.flat);
    {
      // (what covers it: brush and grass in clumps, light and dark, or it's as smooth as a tablecloth. And the far cliffs: the same rock as the near ones, on the steep faces)
      DETAIL ??= detailTexture();
      if (rocky) loadRockPhotos();
      hm.customProgramCacheKey = () => (rocky ? 'hills rock' : 'hills');
      hm.onBeforeCompile = (sh) => {
        sh.uniforms.uDetail = { value: DETAIL };
        sh.uniforms.uCover = { value: desert ? 0.7 : 1.15 };
        sh.uniforms.uRockOn = ROCK_ON;
        Object.assign(sh.uniforms, ROCK_PH);
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(position, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform sampler2D uDetail;\nuniform float uRockOn;\nuniform float uCover;\nvarying vec3 vWPos;\n' + (rocky ? ROCK_GLSL : ''))
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            if (vWPos.y > 0.4) {
              vec2 q = vWPos.xz;
              float big = texture2D(uDetail, q / 310.0).r - 0.5;
              float mid = texture2D(uDetail, (q.yx + 31.0) / 97.0).r - 0.5;
              float fine = texture2D(uDetail, q / 29.0).r - 0.5;
              float k = (big * 1.5 + mid * 1.5 + fine * 0.9) * uCover;
              diffuseColor.rgb *= clamp(1.0 + k, 0.45, 1.6) * mix(vec3(1.0), vec3(1.1, 1.02, 0.88), clamp(k * 1.6, -1.0, 1.0));
            }
            ${rocky ? '' : '/*'}{
              vec3 wn = normalize(cross(dFdx(vWPos), dFdy(vWPos)));
              if (wn.y < 0.0) wn = -wn;
              if (uRockOn > 1.5) {
                float lie = mix(wn.y, inverseTransformDirection(normalize(vNormal), viewMatrix).y, 0.85);
                float sc = 1.0 - smoothstep(0.86, 0.965, lie);
                if (sc > 0.01) diffuseColor.rgb = mix(diffuseColor.rgb, scree(diffuseColor.rgb, vWPos, uDetail), sc);
                float rockW = 1.0 - smoothstep(0.5, 0.74, lie);
                if (rockW > 0.01) diffuseColor.rgb = mix(diffuseColor.rgb, redRock(vWPos, wn, uDetail), rockW);
              } else {
                float rockW = 1.0 - smoothstep(0.45, 0.75, wn.y);
                if (rockW > 0.01) diffuseColor.rgb = mix(diffuseColor.rgb, rockTone(vWPos, wn, uDetail), rockW);
              }
            }${rocky ? '' : '*/'}`
          );
      };
    }
    lite(hm);
    const m = new THREE.Mesh(geo, hm);
    m.receiveShadow = false;
    this.holeGroup.add(tiled(m, 6));
  }

  /**
   * The sea, on the property: a fine surface (every 3 yd, with the depth of the water at each point, for the
   * surf) over the water near the hole, and beyond it a coarse one out to the horizon.
   */
  buildOcean(hole, ground) {
    this.ocean = null;
    if (!hole.world) return;
    const H = this.hAt;
    const { w, h } = hole.bounds;
    const mat = oceanMaterial();
    if (this.seaColors) ["uDeep", "uMid", "uShallow"].forEach((k, i) => mat.uniforms[k].value.set(this.seaOf(i)));
    // (is the sea near at all? if not, only the far surface: it shows from high ground)
    const R = 280;
    const x0 = -R;
    const z0 = -R;
    const x1 = w + R;
    const z1 = h + R;
    const stepF = 3;
    const nx = Math.ceil((x1 - x0) / stepF) + 1;
    const nz = Math.ceil((z1 - z0) / stepF) + 1;
    const depthAt = new Float32Array(nx * nz);
    let any = false;
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const x = x0 + i * stepF;
        const z = z0 + j * stepF;
        // (cheap test first: well inland there's no sea to draw)
        const cd = hole.coastDist(x, z);
        const d = cd > 30 ? -5 : -H(x, z);
        depthAt[j * nx + i] = d;
        if (d > -0.5) any = true;
      }
    }
    const pos = [];
    const dep = [];
    const idx = [];
    const vid = new Int32Array(nx * nz).fill(-1);
    const vert = (i, j) => {
      const k = j * nx + i;
      if (vid[k] < 0) {
        vid[k] = pos.length / 3;
        pos.push(x0 + i * stepF, 0, z0 + j * stepF);
        dep.push(depthAt[k]);
      }
      return vid[k];
    };
    if (any) {
      for (let j = 0; j < nz - 1; j++) {
        for (let i = 0; i < nx - 1; i++) {
          const k = j * nx + i;
          // only squares with some water in them
          if (Math.max(depthAt[k], depthAt[k + 1], depthAt[k + nx], depthAt[k + nx + 1]) < -0.4) continue;
          const a = vert(i, j);
          const b = vert(i + 1, j);
          const c = vert(i, j + 1);
          const d = vert(i + 1, j + 1);
          idx.push(a, c, b, b, c, d);
        }
      }
    }
    // the far sea: a coarse grid out to the horizon, with a hole where the fine one is
    const stepC = 60;
    const E = 5000;
    const cx0 = Math.floor((x0 - E) / stepC) * stepC;
    const cz0 = Math.floor((z0 - E) / stepC) * stepC;
    const cn = Math.ceil((x1 - x0 + E * 2) / stepC) + 1;
    const cm = Math.ceil((z1 - z0 + E * 2) / stepC) + 1;
    const base = pos.length / 3;
    const cdep = [];
    for (let j = 0; j < cm; j++) {
      for (let i = 0; i < cn; i++) {
        const x = cx0 + i * stepC;
        const z = cz0 + j * stepC;
        pos.push(x, 0, z);
        // (far out it's deep; near land, as deep as the ground says, so it meets the hills' shore)
        const inFine = x >= x0 && x <= x1 && z >= z0 && z <= z1;
        cdep.push(inFine ? -5 : hole.coastDist(x, z) > 60 ? -5 : Math.min(20, -H(x, z)));
      }
    }
    dep.push(...cdep);
    for (let j = 0; j < cm - 1; j++) {
      for (let i = 0; i < cn - 1; i++) {
        const xa = cx0 + i * stepC;
        const za = cz0 + j * stepC;
        // skip the squares the fine sea covers
        if (xa >= x0 - stepC && xa + stepC <= x1 + stepC && za >= z0 - stepC && za + stepC <= z1 + stepC && xa >= x0 && xa + stepC <= x1 && za >= z0 && za + stepC <= z1) continue;
        const k = base + j * cn + i;
        if (Math.max(cdep[j * cn + i], cdep[j * cn + i + 1], cdep[(j + 1) * cn + i], cdep[(j + 1) * cn + i + 1]) < -0.4) continue;
        idx.push(k, k + cn, k + 1, k + 1, k + cn, k + cn + 1);
      }
    }
    if (!idx.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('depth', new THREE.Float32BufferAttribute(dep, 1));
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 1;
    this.ocean = tiled(mesh, 6);
    this.holeGroup.add(this.ocean);
  }

  /** Rocks: boulders at the foot of the cliffs and round the sea stacks, and a few out on the bluffs. */
  buildRocks(hole) {
    this.rocks = this.rockSpots = null;
    const land = LANDS[hole.land];
    if (arid(hole.land) || (land?.rocks && !(hole.world && land.shore?.cliff))) {
      loadRockPhotos();
      if (rockShapes) this.placeRocks(hole.boulders ??= boulders(hole, (x, y, r) => openGround(hole, x, y, r)));
      else loadRockShapes().then((sh) => sh && this.hole === hole && this.buildRocks(hole));
      return;
    }
    if (!hole.world || (hole.land && !land.shore?.cliff)) return;
    const H = this.hAt;
    const { w, h } = hole.bounds;
    const rnd = mulberry32(hole.seed * 29 + 11);
    const list = hole.land && land.rocks ? boulders(hole, (x, y, r) => openGround(hole, x, y, r)) : [];
    const R = 260;
    for (let i = 0; i < 9000 && list.length < 900; i++) {
      const x = -R + rnd() * (w + R * 2);
      const z = -R + rnd() * (h + R * 2);
      const cd = hole.coastDist(x, z);
      if (cd > 16 || cd < -22) continue;
      const wd = hole.world(x, z);
      if (wd.beach > 0.3) continue;
      // thickest right at the waterline, a scatter up the face
      const keep = Math.exp(-Math.abs(cd + 2) / 7);
      if (rnd() > keep) continue;
      const r = 0.8 + rnd() * rnd() * 5.5;
      // not stuck to a steep face above the foot of the cliff, where half of it would hang in the air
      const g0 = H(x, z);
      if (g0 > 2.5) {
        const e = Math.max(1, r * 0.7);
        const sl = Math.hypot(H(x + e, z) - H(x - e, z), H(x, z + e) - H(x, z - e)) / (2 * e);
        if (sl > 0.9) continue;
      }
      list.push({ x, z, r, rot: rnd() * 6.3, tilt: rnd() });
    }
    // the stacks: a cluster of big rocks round each, so they read as rock, not humps of ground
    for (const [sx, sy, r, hgt] of hole.frame ? STACKS : []) {
      const [x, z] = hole.frame.toLocal(sx, sy);
      if (x < -R - 60 || z < -R - 60 || x > w + R + 60 || z > h + R + 60) continue;
      for (let k = 0; k < 7; k++) {
        const a = rnd() * 6.3;
        const d = rnd() * r * 0.6;
        list.push({ x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, r: r * (0.45 + rnd() * 0.35), up: hgt * (0.5 + rnd() * 0.5), rot: rnd() * 6.3, tilt: rnd() });
      }
    }
    if (!list.length) return;
    loadRockPhotos();
    // the scanned rocks: wait for them (a moment, the first time), then build
    if (!rockShapes) {
      loadRockShapes().then((sh) => {
        if (sh && this.hole === hole) this.buildRocks(hole);
      });
      return;
    }
    this.placeRocks(list);
  }

  /** Rocks from the scanned shapes: the big ones and the stacks in the finer version. */
  placeRocks(list) {
    const H = this.hAt;
    DETAIL ??= detailTexture();
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uDetail = { value: DETAIL };
      Object.assign(sh.uniforms, ROCK_PH);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 rockCol;\nvarying vec2 vRC;\nvarying vec3 vRP;\nvarying vec3 vRN;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvRC = rockCol;\nvRP = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;\nvRN = normalize(mat3(modelMatrix * instanceMatrix) * normal);'
        );
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uDetail;\nvarying vec2 vRC;\nvarying vec3 vRP;\nvarying vec3 vRN;\n' + ROCK_GLSL)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          {
            vec3 rn = normalize(vRN);
            vec3 c = rockTone(vRP, rn, uDetail) * 1.15;
            c *= mix(1.0, clamp(vRC.x * 2.0, 0.35, 1.45), 0.85); // the scan's own crevices
            // and its moss, above the splash zone
            float moss = (1.0 - uRockTint.w) * vRC.y * smoothstep(1.5, 4.0, vRP.y) * (0.5 + 0.5 * smoothstep(-0.2, 0.6, rn.y));
            c = mix(c, vec3(0.2, 0.27, 0.12) * clamp(vRC.x * 2.0, 0.5, 1.3), moss * 0.85);
            diffuseColor.rgb *= c;
          }`
        );
    };
    lite(mat);
    const N = LITE.on ? 3 : rockShapes.length;
    const levels = ['lo', 'hi'];
    const big = (r) => !LITE.on && (r.up != null || r.r > 2.6);
    const per = levels.map((lv) => {
      const n = new Array(N).fill(0);
      list.forEach((r, i) => {
        if (big(r) === (lv === 'hi')) n[i % N]++;
      });
      return n;
    });
    const ims = levels.map((lv, li) => rockShapes.map((g, v) => new THREE.InstancedMesh(g[lv], mat, Math.max(1, per[li][v]))));
    const counts = levels.map(() => new Array(N).fill(0));
    this.rockSpots = list;
    this._nearFor = null;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const p = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const tint = new THREE.Color();
    list.forEach((r, i) => {
      const g = Math.max(H(r.x, r.z), -6);
      const up = r.up ?? r.r * (0.55 + r.tilt * 0.45);
      p.set(r.x, g + up * 0.3 - r.r * 0.15, r.z);
      e.set((r.tilt - 0.5) * 0.6, r.rot, (r.tilt - 0.5) * 0.5);
      q.setFromEuler(e);
      sc.set(r.r, up, r.r * (0.75 + r.tilt * 0.5));
      const v = i % N;
      const li = big(r) ? 1 : 0;
      const im = ims[li][v];
      const k = counts[li][v]++;
      im.setMatrixAt(k, m.compose(p, q, sc));
      tint.setRGB(1, 1, 1).multiplyScalar(0.85 + ((i * 37) % 11) * 0.03);
      im.setColorAt(k, tint);
    });
    ims.forEach((row, li) =>
      row.forEach((im, v) => {
        im.count = counts[li][v];
        if (!im.count) return im.dispose();
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
        (this.rocks ||= []).push(im);
        this.holeGroup.add(im);
      })
    );
  }

  /**
   * The clubhouse on its terrace above the cove: a long timber lodge with a stone base, deep eaves and a
   * dark roof, windows lit warm. Built only for the holes it can be seen from.
   */
  buildClubhouse(hole) {
    if (!hole.world || hole.land) return;
    const [x, z] = hole.frame.toLocal(CLUBHOUSE.x, CLUBHOUSE.y);
    const { w, h } = hole.bounds;
    if (x < -500 || z < -500 || x > w + 500 || z > h + 500) return;
    const H = this.hAt;
    const grp = new THREE.Group();
    const L = 46;
    const D = 18;
    const wall = 5.5;
    const ground = Math.min(H(x, z), H(x - L / 2, z), H(x + L / 2, z), H(x, z - D / 2), H(x, z + D / 2));
    // (a glow of its own colour: the side away from the sun was all but black)
    const lit = (color, k) => new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: k });
    const stone = lit(0x8a857b, 0.3);
    const timber = lit(0x8a6a50, 0.34);
    const trim = lit(0xe8e2d6, 0.4);
    const roofM = lit(0x4d5458, 0.3);
    const glass = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
    const add = (geo, mat, px, py, pz) => {
      const mm = new THREE.Mesh(geo, mat);
      mm.position.set(px, py, pz);
      grp.add(mm);
      return mm;
    };
    add(new THREE.BoxGeometry(L + 2, 3, D + 2), stone, 0, 1.5 - 2, 0); // the plinth, set into the slope
    add(new THREE.BoxGeometry(L, wall, D), timber, 0, 1 + wall / 2, 0);
    // a cross wing with a tall gable
    add(new THREE.BoxGeometry(16, wall + 2, D + 10), timber, -6, 1 + (wall + 2) / 2, 0);
    // roofs: long gables
    const gable = (len, span, rise) => {
      const sh = new THREE.Shape();
      sh.moveTo(-span / 2 - 1.5, 0);
      sh.lineTo(0, rise);
      sh.lineTo(span / 2 + 1.5, 0);
      sh.lineTo(-span / 2 - 1.5, 0);
      const g = new THREE.ExtrudeGeometry(sh, { depth: len + 3, bevelEnabled: false });
      g.translate(0, 0, -(len + 3) / 2);
      return g;
    };
    const r1 = add(gable(L, D, 6), roofM, 0, 1 + wall, 0);
    r1.rotation.y = Math.PI / 2;
    add(gable(D + 10, 16, 7.5), roofM, -6, 1 + wall + 2, 0);
    // windows: a lit band along each long side
    for (const sd of [-1, 1]) {
      for (let k = 0; k < 9; k++) {
        if (Math.abs(-L / 2 + 3 + k * 5.2 + 6) < 8) continue;
        add(new THREE.PlaneGeometry(2.6, 2.2), glass, -L / 2 + 3 + k * 5.2, 3.6, sd * (D / 2 + 0.05)).rotation.y = sd > 0 ? 0 : Math.PI;
      }
    }
    // …and the wing's two ends: tall windows under the gable, framed in white
    for (const sd of [-1, 1]) {
      const z1 = sd * ((D + 10) / 2 + 0.06);
      for (const [px, py, w2, h2, m] of [[-6, 4.6, 9.4, 5.4, trim], [-8.9, 4.6, 2.5, 4.8, glass], [-6, 4.6, 2.5, 4.8, glass], [-3.1, 4.6, 2.5, 4.8, glass]])
        add(new THREE.PlaneGeometry(w2, h2), m, px, py, z1 + (m === glass ? sd * 0.05 : 0)).rotation.y = sd > 0 ? 0 : Math.PI;
      // (the end of its roof, boarded)
      const end = new THREE.Shape([new THREE.Vector2(-7.6, 0), new THREE.Vector2(0, 6), new THREE.Vector2(7.6, 0)]);
      add(new THREE.ShapeGeometry(end), timber, -6, 1 + wall + 2.05, sd * ((D + 13) / 2 + 0.05)).rotation.y = sd > 0 ? 0 : Math.PI;
    }
    // a chimney of stone
    add(new THREE.BoxGeometry(2.4, 6, 2.4), stone, 14, 1 + wall + 3.5, -3);
    grp.position.set(x, ground, z);
    grp.rotation.y = -((CLUBHOUSE.heading - hole.frame.heading) * Math.PI) / 180;
    grp.traverse((o) => {
      if (o.isMesh) o.castShadow = o.receiveShadow = true;
    });
    this.holeGroup.add(grp);
  }

  /** Ponds: a rippling surface sitting in each hollow, fading out where the bank comes up through it. */
  buildWater(hole) {
    const H = this.hAt;
    this.waterMats = [];
    this.waterBodies = [];
    // (a bunker by a pond can be dug lower than the water: it's dry, all the same)
    const near = hole.bunkers.map((b) => [b.cx, b.cy, Math.max(b.rx, b.ry) * 1.5 + 3]);
    const inSand = (this.inSand = (x, y) => near.some(([a, b, r]) => Math.abs(x - a) < r && Math.abs(y - b) < r) && courseAt(hole, x, y) === 'bunker');
    (hole.water || []).forEach((wd, wi) => {
      if (wd.line) return this.buildRiver(wd, this.terrain.ponds[wi]);
      const level = (this.terrain.waterLevelAt(wd.cx, wd.cy) ?? WATER_LEVEL) + 0.04;
      // a rectangle round the pond, turned with it (the same reach the terrain keeps dry ground above)
      const A = wd.rx * 1.15 + 8;
      const B = wd.ry * 1.15 + 8;
      const geo = new THREE.PlaneGeometry(A * 2, B * 2, Math.round(A * 2), Math.round(B * 2));
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position;
      const c = Math.cos(wd.rot || 0);
      const sn = Math.sin(wd.rot || 0);
      for (let i = 0; i < pos.count; i++) {
        const u = pos.getX(i);
        const v = pos.getZ(i);
        pos.setXYZ(i, wd.cx + u * c - v * sn, level, wd.cy + u * sn + v * c);
      }
      const depth = new Float32Array(pos.count);
      const T = this.terrain;
      const me = T.ponds.find((p) => p.cx === wd.cx && p.cy === wd.cy);
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getZ(i);
        depth[i] = level - H(x, y);
        if (me?.walled) depth[i] = 1.3; // (it's as deep as that right up to the wall; beyond it, it's under the grass)
        // the water stops at the oval of ground the terrain keeps up at this pond's bank, so it can't
        // spill out over lower ground beyond (such as the hollow of a lower pond next to it)
        if (me && T.pondOut && T.pondOut(me, x, y) > 0) depth[i] = -0.05;
        if (depth[i] > 0 && inSand(x, y)) depth[i] = -0.05;
      }
      geo.setAttribute('depth', new THREE.BufferAttribute(depth, 1));
      if (me?.walled) {
        // its bed, where the ground's been cut away
        const bed = new THREE.Mesh(new THREE.PlaneGeometry(A * 2, B * 2).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x25352a }));
        bed.position.set(wd.cx, level - 0.9, wd.cy);
        bed.rotation.y = -(wd.rot || 0);
        this.holeGroup.add(bed);
      }
      const mat = waterMaterial();
      this.tintPool(mat);
      const m = new THREE.Mesh(geo, mat);
      m.renderOrder = 1;
      this.waterMats.push(mat);
      this.addWaterBody(m, mat, level);
      this.holeGroup.add(m);
    });
  }

  /** What's been built: walls round the ponds, bridges, and (on the biggest days, or where they're always up) grandstands. */
  buildWorks(hole) {
    hole.standsUp = false;
    this.gallery.seats = null;
    const add = (o) => {
      o.traverse((m) => m.isMesh && lite(m.material));
      this.holeGroup.add(o);
    };
    this.stoneMat ??= new THREE.MeshLambertMaterial({ vertexColors: true });
    this.site = hole.landmark ? landmark(hole, this.hAt) : null;
    if (this.site) add(this.site);
    if (LANDS[hole.land]?.fences) add(fences(hole, this.hAt, (x, y) => distToPolyline(x, y, hole.centerline), (x, y) => openGround(hole, x, y, 2)));
    if (hole.walls?.length) pondWalls(hole, this.terrain).forEach(add);
    for (const b of hole.bridges || []) add(bridge(b, hole, this.terrain));
    if (hole.stands?.list.length && (hole.stands.always || this.bigDay)) {
      const { meshes, seats } = grandstands(hole, this.terrain, this.standColors || {});
      meshes.forEach(add);
      hole.standsUp = true;
      this.gallery.seats = seats;
    }
  }

  /** A river: the water surface as a band following its line, across the reach the terrain keeps for it. */
  buildRiver(wd, me) {
    const H = this.hAt;
    const T = this.terrain;
    const level = (me?.level ?? WATER_LEVEL) + 0.04;
    const line = wd.line;
    const joined = T.ponds.filter((p) => p.joins != null && T.ponds[p.joins] === me); // (the ponds it runs into: theirs is the water there)
    const W = Math.ceil(wd.hw * 1.15 + 8);
    const n = line.length;
    const m = W * 2 + 1;
    const pos = new Float32Array(n * m * 3);
    const depth = new Float32Array(n * m);
    for (let i = 0; i < n; i++) {
      const a = line[Math.max(0, i - 1)];
      const b = line[Math.min(n - 1, i + 1)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / l;
      const ny = (b[0] - a[0]) / l;
      for (let k = 0; k < m; k++) {
        const o = k - W;
        const x = line[i][0] + nx * o;
        const y = line[i][1] + ny * o;
        const q = i * m + k;
        const lv = me?.world ? this.hole.waterLevel(x, y) + 0.04 : level;
        pos.set([x, lv, y], q * 3);
        depth[q] = me && T.pondOut(me, x, y) > 0 ? -0.05 : lv - H(x, y);
        if (depth[q] > 0 && (this.inSand(x, y) || joined.some((p) => T.pondOut(p, x, y) <= 0))) depth[q] = -0.05;
        // at its mouth it melts away into the sea (it would end there in a straight edge, lying on the waves)
        if (this.hole.coastDist) depth[q] = Math.min(depth[q], Math.max(-0.05, (this.hole.coastDist(x, y) + 8) * 0.0032));
      }
    }
    const idx = [];
    for (let i = 0; i < n - 1; i++) {
      for (let k = 0; k < m - 1; k++) {
        const q = i * m + k;
        idx.push(q, q + m, q + 1, q + 1, q + m, q + m + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('depth', new THREE.BufferAttribute(depth, 1));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mat = waterMaterial();
    this.tintPool(mat);
    mat.side = THREE.DoubleSide; // (the band's triangles face whichever way the line runs)
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 1;
    this.waterMats.push(mat);
    this.addWaterBody(mesh, mat, level);
    this.holeGroup.add(mesh);
  }

  addWaterBody(mesh, mat, level) {
    mesh.geometry.computeBoundingSphere();
    this.waterBodies.push({ mesh, mat, level, sphere: mesh.geometry.boundingSphere, seen: false });
  }

  /** The green's slope as flowing dots, every one of them: which you get to see is down to how well you read it (see setRead). */
  buildSlope(hole) {
    this.slope = null;
    const grad = this.terrain.greenGrad;
    if (!hole.green || !hole.greenPath || !grad) return;
    const g = hole.green;
    const half = Math.max(g.rx, g.ry) + 2;
    const ctx = document.createElement('canvas').getContext('2d');
    const STEP = 0.75;
    const cells = [];
    for (let y = g.cy - half; y <= g.cy + half; y += STEP) {
      for (let x = g.cx - half; x <= g.cx + half; x += STEP) {
        if (!ctx.isPointInPath(hole.greenPath, x, y) || Math.hypot(x - hole.pin.x, y - hole.pin.y) < 0.45) continue;
        const gr = grad(x, y);
        const m = Math.hypot(gr.x, gr.y); // rise per yard
        if (m < 1e-4) continue;
        // 1% gentle (pale blue) → 2.5% (yellow) → 4%+ (red)
        const pct = m * 100;
        const t = Math.min(1, Math.max(0, (pct - 0.8) / 3.2));
        const col = t < 0.5 ? [0.55 + t * 1.9, 0.85 + t * 0.2, 1 - t * 1.7] : [1, 0.95 - (t - 0.5) * 1.3, 0.15];
        const jx = (Math.random() - 0.5) * STEP * 0.6;
        const jy = (Math.random() - 0.5) * STEP * 0.6;
        cells.push({ pct, rank: Math.random(), x: x + jx, y: y + jy, dx: -gr.x / m, dy: -gr.y / m, rate: Math.min(1.1, 0.12 + m * 22), ph: Math.random(), col });
      }
    }
    const n = cells.length + LINE_DOTS + 1; // (…then the ones along its way to the hole, and the spot to aim at)
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3);
    const fade = new Float32Array(n);
    const col = new Float32Array(n * 3);
    const big = new Float32Array(n).fill(1);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('fade', new THREE.BufferAttribute(fade, 1));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('big', new THREE.BufferAttribute(big, 1));
    geo.setDrawRange(0, 0);
    const mat = slopeDotMat.clone();
    mat.uniforms.uAlpha.value = 1;
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.renderOrder = 5;
    this.holeGroup.add(pts);
    this.slope = { mesh: pts, mat, cells, pos, fade, alpha: 0, mark: 0, seen: [], line: [], read: null };
  }

  /**
   * What he makes of the green. read: { ball, skill (0–100), best (how to hole it: see bestPutt), aim (the heading he'd send it on) } or
   * null. The worse at it, the fewer dots, and only where it's steep. They show which way the ground runs: where the ball will go on it, and
   * so where to aim, is for you to work out. (read.line: it's drawn for you as well; nothing in the game asks for that now.)
   */
  setRead(read) {
    const sl = this.slope;
    if (!sl) return;
    sl.read = read;
    sl.seen = [];
    sl.line = [];
    if (!read) return void (sl.alpha = sl.mark = 0);
    const { ball, skill: s, best } = read;
    const { pin } = this.hole;
    const D = Math.hypot(pin.x - ball.x, pin.y - ball.y) || 1;
    const ux = (pin.x - ball.x) / D;
    const uy = (pin.y - ball.y) / D;
    const many = 0.07 + 0.5 * (s / 100) ** 1.4;
    const least = Math.max(0.15, 2.5 - s * 0.026); // (% slope: gentler than that and he doesn't notice)
    const wide = 1.3 + 0.24 * D;
    for (const c of sl.cells) {
      const t = (c.x - ball.x) * ux + (c.y - ball.y) * uy;
      const o = Math.abs((c.x - ball.x) * -uy + (c.y - ball.y) * ux);
      // (only the ground it might cross, thinning out to either side)
      const near = (1 - Math.max(0, o / wide - 0.5) * 2) * (t < 0 ? 1 + t : t > D + 1 ? 1 - (t - D - 1) / 1.5 : 1);
      if (near > 0 && c.pct > least && c.rank < many * Math.min(1, near * 1.6)) sl.seen.push(c);
    }
    if (best && read.line) {
      const share = clamp01((s - 42) / 48);
      const gap = Math.max(0.32, D / 40);
      let run = 0;
      let next = 0.3;
      let all = 0;
      const P = best.pts;
      for (let i = 1; i < P.length; i++) all += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      for (let i = 1; i < P.length && sl.line.length < LINE_DOTS; i++) {
        const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
        while (l > 0 && next <= run + l && next < all * share - 0.1 && sl.line.length < LINE_DOTS) {
          const k = (next - run) / l;
          sl.line.push({ x: P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k, y: P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k, s: next, end: share >= 1 ? 1 : clamp01((all * share - next) / (all * share * 0.35)) });
          next += gap;
        }
        run += l;
      }
    }
    sl.spot = read.aim == null || !read.line ? null : { x: ball.x + Math.sin(read.aim) * D, y: ball.y - Math.cos(read.aim) * D };
    const at = sl.mesh.geometry.attributes;
    sl.seen.forEach((c, i) => {
      at.color.array.set(c.col, i * 3);
      at.big.array[i] = 1;
    });
    for (let i = sl.seen.length; i < sl.seen.length + sl.line.length + 1; i++) {
      at.color.array.set([1, 1, 1], i * 3);
      at.big.array[i] = i === sl.seen.length + sl.line.length ? 1.7 : 1.1;
    }
    at.color.needsUpdate = at.big.needsUpdate = true;
    sl.mesh.geometry.setDrawRange(0, sl.seen.length + sl.line.length + (sl.spot ? 1 : 0));
  }

  /** Move the slope dots along (dt in seconds). */
  flowSlope(dt, lift) {
    const sl = this.slope;
    const { seen, line, spot, pos, fade } = sl;
    for (let i = 0; i < seen.length; i++) {
      const c = seen[i];
      c.ph = (c.ph + dt * c.rate) % 1;
      const d = c.ph * 0.7;
      const x = c.x + c.dx * d;
      const y = c.y + c.dy * d;
      pos[i * 3] = x;
      pos[i * 3 + 1] = this.hAt(x, y) + lift; // about a dot's radius up, so the turf doesn't cut it in half
      pos[i * 3 + 2] = y;
      fade[i] = Math.hypot(x - this.hole.pin.x, y - this.hole.pin.y) < 0.2 ? 0 : Math.sin(Math.PI * c.ph) * sl.alpha * 0.85;
    }
    // its way to the hole, a ripple running along it at about the pace of the ball
    sl.t = (sl.t || 0) + dt;
    const put = (i, x, y, a) => {
      pos[i * 3] = x;
      pos[i * 3 + 1] = this.hAt(x, y) + lift;
      pos[i * 3 + 2] = y;
      fade[i] = a;
    };
    line.forEach((q, k) => put(seen.length + k, q.x, q.y, sl.alpha * q.end * (0.5 + 0.5 * Math.max(0, Math.cos(q.s * 1.5 - sl.t * 4.5)) ** 2)));
    if (spot) put(seen.length + line.length, spot.x, spot.y, sl.mark);
    sl.mesh.geometry.attributes.position.needsUpdate = true;
    sl.mesh.geometry.attributes.fade.needsUpdate = true;
  }

  /** Swap the simple stand-in trees on the hole for the realistic ones. */
  replantTrees() {
    for (const o of this.oldTrees || []) {
      this.holeGroup.remove(o);
      o.geometry.dispose();
    }
    this.oldTrees = [];
    this.plantTrees();
  }

  /** Choose the time of day (a key of TIMES); it shows at once, the tree shadows recast for the new sun. */
  setTime(key) {
    this.timeKey = key in TIMES ? key : 'midday';
    if (!this.hole) return;
    this.applyTime(this.hole);
    this.buildRidges(this.hole);
    if (this.forest) {
      if (SURF.uShade.value !== NO_SHADE) SURF.uShade.value.dispose();
      SURF.uShade.value = treeShade(this.forest.plants, SURF.uSurfBox.value, SUN_DIR, this.hole);
    }
  }

  /** On the start screen the camera's all round him, the shaded side too: a softer light then, so he's not a dark shape. */
  star(on) {
    this.starring = on;
    this.hemi.intensity = (TIMES[this.timeKey] || TIMES.midday).hemi[2] * (on ? 1.7 : 1);
  }

  applyTime(hole) {
    const t = TIMES[this.timeKey] || TIMES.midday;
    useSky(t.sky, this.scene.fog, THREE.MathUtils.degToRad(t.az));
    this.sun.color.setHex(t.sun);
    this.sun.intensity = t.sunI;
    this.hemi.color.setHex(t.hemi[0]);
    this.hemi.groundColor.setHex(t.hemi[1]);
    this.hemi.intensity = t.hemi[2] * (this.starring ? 1.7 : 1);
    this.renderer.toneMappingExposure = t.exposure;
    this.placeLight();
    this.gallery.setLight(this.crowdLight(), this.sun, this.hemi);
    const fog = LANDS[hole.land]?.fog;
    this.scene.fog.near = fog ? fog[0] * (t.fog[0] / 150) : t.fog[0];
    this.scene.fog.far = fog ? fog[1] * (t.fog[1] / 1500) : t.fog[1];
    this.hazeAt = [this.scene.fog.near, this.scene.fog.far];
    this.clearer = -1;
    this.seaColors = t.sea;
    this.warmSea = LANDS[hole.land]?.sea; // (a sea of its own colour, over coral sand)
    if (this.ocean) {
      const u = this.ocean.material.uniforms;
      u.uDeep.value.set(this.seaOf(0));
      u.uMid.value.set(this.seaOf(1));
      u.uShallow.value.set(this.seaOf(2));
    }
  }
  /** Ponds of their own colour (an old quarry's, a glacier's). */
  tintPool(mat) {
    const p = LANDS[this.hole?.land]?.pool;
    if (!p) return;
    mat.uniforms.uDeep.value.set(p[0]);
    mat.uniforms.uShallow.value.set(p[1]);
    mat.uniforms.uBody.value = p[2] ?? 0.5; // (stone dust in it: seen whatever's mirrored)
  }
  seaOf(i) {
    const c = new THREE.Color(this.seaColors[i]);
    return this.warmSea ? c.lerp(new THREE.Color(this.warmSea[i]), this.timeKey === 'dusk' ? 0.4 : 0.85) : c;
  }

  /** The light of this time of day on the golfer and the ball, measured from its sky photo (see figure.js). */
  placeLight() {
    const { sun, hemi } = this;
    const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    const down = sun.intensity * SUN_DIR.y; // sunlight on level ground
    // what comes back up off the grass
    const ground = [0.12, 0.165, 0.06].map((a, i) => ((a * LIGHT.fill) / Math.PI) * (0.8 * down * sun.color.toArray()[i] + hemi.intensity * hemi.color.toArray()[i]));
    const info = SKIES[skyKey];
    const photo = SKY.uSkyReady.value > 0.5 && SKY.uSky.value.image;
    const c = document.createElement('canvas');
    c.width = photo ? 96 : 1;
    c.height = photo ? 32 : 1;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = `#${hemi.color.getHexString()}`; // (until the photo's here, one plain colour)
    if (photo) g.drawImage(photo, 0, 0, c.width, c.height);
    else g.fillRect(0, 0, 1, 1);
    const scale = measureSky(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height, info, SKY.uSkyRot.value, ground, LIGHT.fill * hemi.intensity * lum(hemi.color));
    // how much of the ground's light is the sun's: what's left in the ball's shadow is the sky's
    const part = this.ballShadow.material.uniforms.uSunPart.value;
    for (const k of ['r', 'g', 'b']) part[{ r: 'x', g: 'y', b: 'z' }[k]] = (down * sun.color[k]) / (down * sun.color[k] + hemi.intensity * hemi.color[k]);
    if (photo) {
      if (!this.prepared) return void this.fitShadow(); // (his reflections come once the course is up: they'd hold it back)
      const env = ((this.envs ??= {})[this.timeKey] ??= this.skyEnv(ground));
      this.golfer.setEnv(env, scale);
      this.caddie.setEnv(env, scale);
      this.ball.material.envMap = env;
      this.ball.material.envMapIntensity = scale;
    }
    this.fitShadow();
  }

  /** What shiny things reflect here: this sky, a dark line of trees, the grass. */
  skyEnv(ground) {
    const scene = new THREE.Scene();
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: { ...SKY, uGround: { value: new THREE.Vector3(...ground).multiplyScalar(1.6) } },
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform vec3 uGround; varying vec3 vDir;
        ${SKY_LOOKUP}
        void main() {
          vec3 d = normalize(vDir);
          vec3 c = mix(uGround * 0.55, skyPhoto(vec3(d.x, max(d.y, 0.02), d.z)), smoothstep(0.05, 0.2, d.y + 0.03 * sin(d.x * 31.0) * sin(d.z * 27.0)));
          gl_FragColor = vec4(mix(uGround, c, smoothstep(-0.06, 0.0, d.y)), 1.0);
        }`,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mat);
    scene.add(dome);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const tex = pmrem.fromScene(scene, 0.01).texture;
    pmrem.dispose();
    dome.geometry.dispose();
    mat.dispose();
    return tex;
  }

  /** The sun's shadow picture, held close round the golfer so it's sharp (a putt needs room for the flagstick). */
  fitShadow() {
    const half = this.golfer.putter ? 3.5 : 2.55;
    const s = this.sun.shadow;
    const cam = s.camera;
    const far = 37 + 3 + 2.4 / SUN_DIR.y; // to where the longest shadow lands
    if (cam.right === half && Math.abs(cam.far - far) < 0.01) return;
    cam.left = cam.bottom = -half;
    cam.right = cam.top = half;
    cam.near = 32;
    cam.far = far;
    cam.updateProjectionMatrix();
    s.bias = -0.012 / (far - 32); // about a centimetre
    s.normalBias = 0.008;
  }

  plantTrees() {
    this.forest = plantForest(this.treeKit, this.treeData, this.hAt);
    this.holeGroup.add(this.forest.group);
    if (SURF.uShade.value !== NO_SHADE) SURF.uShade.value.dispose();
    SURF.uShade.value = treeShade(this.forest.plants, SURF.uSurfBox.value, SUN_DIR, this.hole);
    // (the overhead map is a photo of it: taken once the hole's first frame is up, so it doesn't hold that back)
    const hole = this.hole;
    requestAnimationFrame(() => setTimeout(() => this.hole === hole && this.onForest?.(), 0));
  }

  /**
   * The overhead map: a photo of this very course from straight above (the same ground, water, sand,
   * tree shadows and light as the 3D view, every tree a flat picture of itself from above), taken once
   * a hole. Covers x, y, w, h (yd) at S px a yard; returns a canvas, or null if the trees aren't ready.
   */
  bakeMap(x, y, w, h, S) {
    if (!this.forest || !this.treeKit?.top) return null;
    const r = this.renderer;
    const W = Math.round(w * S);
    const Hh = Math.round(h * S);
    const out = document.createElement('canvas');
    out.width = W;
    out.height = Hh;
    const g = out.getContext('2d');
    const buf = r.getDrawingBufferSize(new THREE.Vector2());
    const tw = Math.min(buf.x, 2048);
    const th = Math.min(buf.y, 2048);
    if (tw < 64 || th < 64) return null;
    // only the course itself: no golfer, ball, sky, flags, 3D trees or grass blades
    const hidden = [];
    const hide = (o) => {
      if (o && o.visible) {
        o.visible = false;
        hidden.push(o);
      }
    };
    for (const o of this.scene.children) if (o !== this.holeGroup && !o.isLight && o !== this.farGround) hide(o);
    for (const o of this.holeGroup.children) if (o.userData.mapHide) hide(o);
    hide(this.forest.group);
    hide(this.grass?.mesh);
    hide(this.slope?.mesh);
    // (the water's mirror picture is for the game camera: from straight above, the plain water look)
    for (const b of this.waterBodies || []) b.mat.uniforms.uReflOn.value = 0;
    const flat = mapTrees(this.treeKit, this.forest.plants);
    this.holeGroup.add(flat);
    // the camera: straight down, map up being −z, high enough to clear every hill and tree
    const f = this.terrain.field;
    let lo = Infinity;
    let hi = -Infinity;
    for (let k = 0; k < f.length; k++) {
      if (f[k] < lo) lo = f[k];
      if (f[k] > hi) hi = f[k];
    }
    const top = hi + 45;
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, top - lo + 20);
    cam.up.set(0, 0, -1);
    // (drawn in a picture of its own, for its depth and smooth edges, then laid on the canvas to be copied off)
    const S3 = this.stage;
    const pic = S3.picture(tw, th, 4);
    pic.resolveDepthBuffer = false;
    const vp = r.getViewport(new THREE.Vector4());
    r.setViewport(0, 0, tw / r.getPixelRatio(), th / r.getPixelRatio());
    for (let py = 0; py < Hh; py += th) {
      for (let px = 0; px < W; px += tw) {
        const cx = x + (px + tw / 2) / S;
        const cz = y + (py + th / 2) / S;
        cam.left = -tw / S / 2;
        cam.right = tw / S / 2;
        cam.top = th / S / 2;
        cam.bottom = -th / S / 2;
        cam.position.set(cx, top, cz);
        cam.lookAt(cx, top - 10, cz);
        cam.updateProjectionMatrix();
        r.setRenderTarget(pic);
        r.render(this.scene, cam);
        S3.plain.uniforms.tMap.value = pic.texture;
        S3.plain.uniforms.uPart.value.set(0, 0, 1, 1);
        S3.over(S3.plain, null);
        // (the drawing buffer's bottom-left th rows hold the picture)
        g.drawImage(r.domElement, 0, buf.y - th, tw, th, px, py, tw, th);
      }
    }
    r.setViewport(vp);
    pic.depthTexture.dispose();
    pic.dispose();
    this.holeGroup.remove(flat);
    flat.dispose();
    for (const o of hidden) o.visible = true;
    return out;
  }

  /**
   * Extra woods for the realistic trees, outside the course only (no ball goes there, so play is
   * unchanged): a second, younger layer of trees filling the gaps along the tree line so it reads as a
   * solid forest, and bushes along its edge.
   */
  woodsFill(hole, list, rnd) {
    const { w, h } = hole.bounds;
    const out = (x, y) => Math.hypot(Math.max(0, -x, x - w), Math.max(0, -y, y - h));
    const CELL = 8;
    const grid = new Map();
    const at = (x, y) => Math.floor(x / CELL) + ',' + Math.floor(y / CELL);
    const put = (t) => {
      const k = at(t.x, t.y);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(t);
    };
    const free = (x, y, r, k) => {
      const cx = Math.floor(x / CELL);
      const cy = Math.floor(y / CELL);
      for (let i = -2; i <= 2; i++)
        for (let j = -2; j <= 2; j++)
          for (const t of grid.get(cx + i + ',' + (cy + j)) || []) if (Math.hypot(t.x - x, t.y - y) < (r + t.r) * k) return false;
      return true;
    };
    list.forEach(put);
    const fill = [];
    const per = (w + h) * 2;
    for (let i = 0; i < per * 1.4; i++) {
      const x = -60 + rnd() * (w + 120);
      const y = -60 + rnd() * (h + 120);
      const o = out(x, y);
      if (o < 1.5 || o > 60) continue;
      const r = 3 + rnd() * 3.5;
      if (!free(x, y, r, 0.55) || this.inRiver?.(x, y, r) || this.bareAt?.(x, y)) continue;
      const t = { x, y, r, h: r * 2.2 + 3 + rnd() * 6, v: Math.floor(rnd() * 8), rot: rnd() * Math.PI * 2, pine: rnd() < (hole.world ? 0.86 : 0.35) };
      put(t);
      fill.push(t);
    }
    // bushes: along the edge of the woods facing the course
    const bushes = [];
    for (let i = 0; i < per * 0.5; i++) {
      const x = -12 + rnd() * (w + 24);
      const y = -12 + rnd() * (h + 24);
      const o = out(x, y);
      if (o < 0.5 || o > 9) continue;
      const r = 1.6 + rnd() * 1.6;
      if (this.inRiver?.(x, y, r) || this.bareAt?.(x, y)) continue;
      if (bushes.some((b) => Math.hypot(b.x - x, b.y - y) < (r + b.r) * 0.8)) continue;
      bushes.push({ x, y, r, h: r * 1.5 + rnd(), v: Math.floor(rnd() * 4), rot: rnd() * Math.PI * 2, bush: true });
    }
    return [...fill, ...bushes];
  }

  /** The plants that grow in this country: grown (and their pictures taken) the first time they're wanted. */
  useKit(land) {
    this.kitFor = land;
    this.kits ??= {};
    this.treeKit = this.kits[land] || null;
    if (this.treeKit) return void (this.treeKit.near = this.treeKit.far.uniforms.uNear.value = this.spec().trees);
    if (land === 'woods') return; // (those load as the game starts: see the constructor)
    this.growing = land;
    loadTreeKit(this.renderer, land)
      .then((kit) => {
        this.kits[land] = kit;
        if (this.growing === land) this.growing = null;
        if (this.kitFor !== land) return;
        // (a few countries' worth of plants is plenty to hold on to)
        this.kitsHad = [land, ...(this.kitsHad || []).filter((q) => q !== land)];
        for (const q of this.kitsHad.splice(2)) {
          delete this.kits[q];
          dropTreeKit(q);
        }
        this.treeKit = kit;
        if (this.level) kit.near = kit.far.uniforms.uNear.value = this.spec().trees;
        if (this.hole) this.replantTrees();
        this.hold();
      })
      .catch((e) => {
        if (this.growing === land) this.growing = null;
        console.warn('Plants not loaded.', e);
      });
  }

  buildTrees(hole) {
    this.forest = null;
    if (SURF.uShade.value !== NO_SHADE) SURF.uShade.value.dispose();
    SURF.uShade.value = NO_SHADE;
    this.oldTrees = [];
    const country = LANDS[hole.land];
    if (hole.land && !country.trees) {
      this.treeData = [...hole.trees, ...hole.scrub];
      if (this.treeKit) this.plantTrees();
      return;
    }
    const H = this.hAt;
    const rnd = mulberry32(hole.seed * 17 + 3);
    // Indexed (shared-vertex) spheres so the crowns shade smoothly; lumpy so they read as foliage;
    // darker underneath, where the leaves shade each other.
    const crownGeo = (detail) => {
      const geo = mergeVertices(new THREE.IcosahedronGeometry(1, detail));
      const pos = geo.attributes.position;
      const col = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const k = 1 + 0.1 * Math.sin(x * 5.1 + y * 2.3) + 0.08 * Math.sin(z * 6.7 - x * 3.1) + 0.06 * Math.sin(y * 9.3 + z * 4.2) + (rnd() - 0.5) * 0.06;
        pos.setXYZ(i, x * k, y * k, z * k);
        const l = 0.5 + 0.5 * Math.pow((y + 1) / 2, 0.8) + (rnd() - 0.5) * 0.08;
        col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = l;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.computeVertexNormals();
      return geo;
    };
    const pineGeo = (seg) => {
      const parts = [];
      for (let k = 0; k < 3; k++) {
        const r = 1 - k * 0.27;
        const cone = new THREE.ConeGeometry(r, 0.62, seg, 1);
        cone.translate(0, 0.31 + k * 0.3, 0);
        parts.push(cone);
      }
      const geo = mergeGeometries(parts.map((p) => p.toNonIndexed()));
      const pos = geo.attributes.position;
      const col = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        const r = Math.hypot(pos.getX(i), pos.getZ(i));
        const l = 0.45 + 0.4 * (y / 1.25) + 0.25 * Math.min(1, r);
        col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = l;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.computeVertexNormals();
      return geo;
    };
    const trunkGeo = new THREE.CylinderGeometry(0.5, 0.75, 1, 7);
    trunkGeo.translate(0, 0.5, 0);
    const leafMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    leafMat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vLeafP;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vec4 lp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            lp = instanceMatrix * lp;
          #endif
          vLeafP = (modelMatrix * lp).xyz;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vLeafP;
          float lh(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
          float ln(vec3 p) {
            vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(mix(lh(i), lh(i + vec3(1,0,0)), f.x), mix(lh(i + vec3(0,1,0)), lh(i + vec3(1,1,0)), f.x), f.y),
                       mix(mix(lh(i + vec3(0,0,1)), lh(i + vec3(1,0,1)), f.x), mix(lh(i + vec3(0,1,1)), lh(i + vec3(1,1,1)), f.x), f.y), f.z);
          }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float clump = ln(vLeafP * 0.55) * 0.6 + ln(vLeafP * 1.7) * 0.3 + ln(vLeafP * 5.0) * 0.1;
          float leaf = smoothstep(0.32, 0.72, clump);
          diffuseColor.rgb *= mix(0.62, 1.16, leaf);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.08, 1.1, 0.82), smoothstep(0.6, 0.85, clump) * 0.6);`);
    };
    const broad = [0x4a8a3a, 0x5b9a42, 0x3f7a35, 0x6aa448, 0x36682e, 0x7aa84a].map((c) => new THREE.Color(c));
    const piney = [0x2f6238, 0x285a33, 0x3a6c3c].map((c) => new THREE.Color(c));

    // Trees round the hole, then woods on the hills beyond it.
    const list = hole.trees.map((t) => ({ ...t, pine: t.pine ?? t.v >= 6 }));
    const pineShare = hole.world ? 0.86 : 0.35;
    // (on the property: no trees in the sea, on the rocks or the sand, and few on the windswept bluffs)
    const bare = hole.world
      ? (x, y) => {
          const wd = hole.world(x, y);
          return wd.sea || wd.cliff > 0.05 || wd.beach > 0.2 || wd.d < 14 || rnd() < wd.coastal * 0.6 + (wd.d < 30 ? 0.3 : 0) || (country && rnd() > country.wood * 1.3);
        }
      : country
        ? (x, y, r = 5) => rnd() > country.wood * (country.grove ? THREE.MathUtils.smoothstep(valueNoise(x / 38, y / 38, hole.seed + 19), 0.42, 0.6) * 1.6 : 1) * 1.15 || inStand(hole, x, y, r)
        : () => false;
    this.bareAt = bare;
    const { w, h } = hole.bounds;
    // (no tree stands in a river as it runs away through the woods)
    const rivers = (hole.water || []).filter((wd) => wd.line);
    const wet = (x, y, r) =>
      rivers.some((wd) => distToPolyline(x, y, wd.line) < wd.hw + r * 0.5 + 1.5) ||
      (country && hole.water.some((wd) => !wd.line && Math.hypot(((x - wd.cx) * Math.cos(wd.rot) + (y - wd.cy) * Math.sin(wd.rot)) / (wd.rx * 1.15 + r), ((y - wd.cy) * Math.cos(wd.rot) - (x - wd.cx) * Math.sin(wd.rot)) / (wd.ry * 1.15 + r)) < 1));
    this.inRiver = wet;
    const far = [];
    for (let i = 0; i < (this.treeKit ? 6000 : 2000); i++) {
      const x = -300 + rnd() * (w + 600);
      const y = -300 + rnd() * (h + 600);
      const out = Math.hypot(Math.max(0, -x, x - w), Math.max(0, -y, y - h));
      if (out < 38 || out > 290) continue;
      if (rnd() > 0.85 - out / 600) continue;
      const r = 4.5 + rnd() * 5;
      if (wet(x, y, r) || bare(x, y) || hides(hole, x, y, r) || kept(hole, x, y, r)) continue;
      far.push({ x, y, r, h: r * 2.3 + 4 + rnd() * 6, v: Math.floor(rnd() * 8), rot: rnd() * Math.PI * 2, pine: rnd() < pineShare });
    }

    this.treeData = [...list, ...this.woodsFill(hole, list, rnd).filter((t) => !hides(hole, t.x, t.y, t.r) && !kept(hole, t.x, t.y, t.r)), ...far];
    if (country) {
      // (every one of them something that grows here; and the moss that hangs from some of them)
      for (const t of this.treeData) dress(t, hole);
      const hung = this.treeData.filter((t) => hangs(t.as)).map((t) => ({ ...t, as: hangs(t.as), r: 0.1 }));
      this.treeData.push(...hung, ...hole.scrub);
      if (this.treeKit) this.plantTrees();
      return;
    }
    if (this.treeKit) return this.plantTrees();

    const make = (trees, detail, withTrunks, blobs = 3) => {
      const broadTrees = trees.filter((t) => !t.pine);
      const pines = trees.filter((t) => t.pine);
      const crowns = new THREE.InstancedMesh(crownGeo(detail), leafMat, broadTrees.length * blobs || 1);
      const cones = new THREE.InstancedMesh(pineGeo(detail > 1 ? 10 : 7), leafMat, pines.length || 1);
      const trunks = withTrunks ? new THREE.InstancedMesh(trunkGeo, new THREE.MeshLambertMaterial({ color: 0x4e3c2b }), trees.length || 1) : null;
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const p = new THREE.Vector3();
      const sc = new THREE.Vector3();
      const tint = new THREE.Color();
      let ci = 0;
      let ti = 0;
      broadTrees.forEach((t) => {
        const g = H(t.x, t.y) - 0.3;
        const crown = t.r * 1.05;
        if (trunks) {
          p.set(t.x, g, t.y);
          sc.set(t.r * 0.15, Math.max(1, t.h - crown * 1.4), t.r * 0.15);
          trunks.setMatrixAt(ti++, m.compose(p, q.identity(), sc));
        }
        // three overlapping blobs per tree for a fuller, less geometric crown
        for (let k = 0; k < blobs; k++) {
          const off = k === 0 ? 0 : 0.5;
          const ang = t.rot + k * 2.1;
          p.set(t.x + Math.cos(ang) * crown * off, g + t.h - crown * (0.95 + off * 0.55), t.y + Math.sin(ang) * crown * off);
          q.setFromAxisAngle(UP, t.rot + k);
          sc.set(crown * (1 - off * 0.32), crown * 1.1 * (1 - off * 0.3), crown * (1 - off * 0.32));
          crowns.setMatrixAt(ci, m.compose(p, q, sc));
          tint.copy(broad[(t.v + k) % broad.length]).multiplyScalar(0.92 + ((t.v * 7 + k * 3) % 5) * 0.04);
          crowns.setColorAt(ci++, tint);
        }
      });
      pines.forEach((t, i) => {
        const g = H(t.x, t.y) - 0.3;
        const tall = t.h * 1.25;
        if (trunks) {
          p.set(t.x, g, t.y);
          sc.set(t.r * 0.1, tall * 0.3, t.r * 0.1);
          trunks.setMatrixAt(ti++, m.compose(p, q.identity(), sc));
        }
        p.set(t.x, g + tall * 0.18, t.y);
        q.setFromAxisAngle(UP, t.rot);
        sc.set(t.r * 0.78, tall * 0.85, t.r * 0.78);
        cones.setMatrixAt(i, m.compose(p, q, sc));
        cones.setColorAt(i, piney[t.v % piney.length]);
      });
      crowns.count = ci;
      cones.count = pines.length;
      for (const im of [crowns, cones, trunks]) {
        if (!im) continue;
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
      }
      if (trunks) trunks.count = ti;
      const meshes = [crowns, cones, trunks].filter(Boolean);
      this.holeGroup.add(...meshes);
      this.oldTrees.push(...meshes);
    };
    // full detail only for the trees lining the hole; the woods behind them get lighter crowns
    const lining = [];
    const deep = [];
    for (const t of list) (distToPolyline(t.x, t.y, hole.centerline) < hole.clear + 28 ? lining : deep).push(t);
    make(lining, 2, true);
    make(deep, 1, true);
    make(far, 1, false, 2);
  }

  /** What's on the horizon (backdrop.js): made once for the hole and this time of day. */
  buildRidges(hole) {
    const B = (this.backdrop ??= new Backdrop(this.renderer));
    const t = TIMES[this.timeKey] || TIMES.midday;
    const { w, h } = hole.bounds;
    const at = { x: w / 2, y: h / 2 };
    const cl = hole.centerline;
    // the way you look at the green: its last stretch
    const [e, d] = [cl[cl.length - 1], cl[Math.max(0, cl.length - 3)]];
    const ahead = Math.atan2(e[1] - d[1], e[0] - d[0]);
    const star = (DESIGNS[hole.land]?.sig[0] ?? { coast: 6, desert: 2, links: 7 }[hole.land || 'coast']) === hole.number;
    const rnd = mulberry32(hole.seed * 41 + 5);
    const open = hole.sea || hole.frame ? (a) => {
      let k = 1;
      if (hole.sea) {
        // (out to sea there's nothing; they come down to the shore either side)
        let near = 1e9;
        for (const q of [-0.16, -0.08, 0, 0.08, 0.16]) near = Math.min(near, hole.coastDist(at.x + Math.cos(a + q) * 1050, at.y + Math.sin(a + q) * 1050));
        k = Math.max(LANDS[hole.land]?.across || 0, THREE.MathUtils.smoothstep(near, 40, 330));
      }
      if (hole.frame) {
        const [px, py] = hole.frame.toProp(at.x + Math.cos(a) * 1050, at.y + Math.sin(a) * 1050);
        k *= THREE.MathUtils.smoothstep(skylineAt(px, py), 20, 90);
      }
      return k;
    } : null;
    // the famous one: dead behind the green on the hole that's known for it, off to one side on most of the rest
    const hero = star ? 0.05 : (rnd() < 0.5 ? -1 : 1) * (0.22 + rnd() * 1.3);
    const sunC = new THREE.Color(t.sun).multiplyScalar(t.sunI * 0.4);
    const mesh = B.bake(farOf(hole.land || 'coast'), {
      seed: [...(hole.land || 'coast')].reduce((n, c) => n * 7 + c.charCodeAt(0), 3), at, ahead, hero, open,
      sun: SUN_DIR.clone(), sunC, skyC: new THREE.Color(t.hemi[0]).multiplyScalar(t.hemi[2] * 0.3), haze: SKY_HORIZON, air: SKY_HORIZON.clone().lerp(new THREE.Color('#7f9cc0'), 0.5),
    });
    this.holeGroup.add(mesh);
    // (and on the Florida courses, whatever lives in the water)
    this.wild = gators(hole, this.terrain, this.everyGator);
    if (this.wild) {
      this.wild.traverse((m) => m.isMesh && lite(m.material));
      this.wild.visible = (this.skyAmount ?? 1) > 0; // (off along with what's in the sky)
      this.holeGroup.add(this.wild);
    }
    this.skylife ??= new SkyLife(this.scene, { uniforms: SKY, lookup: SKY_LOOKUP });
    this.skylife.level(this.skyAmount ?? 1);
    this.skylife.set(hole, { at: { x: hole.green?.cx ?? at.x, y: hole.green?.cy ?? at.y }, ahead, star, time: this.timeKey, haze: SKY_HORIZON });
    if (LANDS[hole.land]?.city) {
      // (over the water, where there's most of it; on the holes inland, ahead and to one side)
      const wet = (a) => (hole.sea ? -hole.coastDist(at.x + Math.cos(a) * 700, at.y + Math.sin(a) * 700) : 0);
      let way = ahead + (star ? 0.16 : hero > 0 ? 0.5 : -0.5);
      if (hole.sea) for (let q = -1; q <= 1; q += 0.1) if (wet(ahead + q) > 60 && Math.abs(q) < Math.abs(way - ahead) + (wet(way) > 60 ? 0 : 9)) way = ahead + q + Math.sign(q || 1) * 0.04;
      const s = skyline(at, way + Math.PI / 2, SKY_HORIZON, this.timeKey === 'dusk' ? 1 : 0);
      s.traverse((m) => m.isMesh && lite(m.material));
      this.holeGroup.add(s);
    }
  }

  buildFlag(hole) {
    // Extra flags (range targets) are static; the main one waves.
    // (on the range each distance has its own colour, with the yardage on it, as at a real range)
    const RANGE_FLAG = { 50: ['#d8342c', '#fff'], 100: ['#f2f1ec', '#1d2a4a'], 150: ['#f3c531', '#1d2a4a'], 200: ['#2f6fd0', '#fff'], 250: ['#1c1c1c', '#fff'] };
    const look = (yds) => (hole.range ? { label: yds, colors: RANGE_FLAG[yds] } : {});
    for (const t of hole.targets || []) this.buildFlagAt(t.pin, false, look(t.yds));
    this.buildFlagAt(hole.pin, true, look(150));
  }

  buildFlagAt({ x, y }, waving, { label, colors } = {}) {
    const cup = new THREE.Group();
    const gy = this.hAt(x, y);
    cup.position.set(x, gy, y);
    const punch = new THREE.Mesh(new THREE.CircleGeometry(CUP_R, 40), holePunchMat);
    punch.rotation.x = -Math.PI / 2;
    punch.position.y = 0.007;
    punch.renderOrder = 2;
    const reset = new THREE.Mesh(punch.geometry, cupDepthReset);
    reset.rotation.x = -Math.PI / 2;
    reset.position.y = 0.007;
    reset.renderOrder = 2.5;
    reset.frustumCulled = false;
    // Inside of the cup: a band of soil just under the turf, then the white plastic liner going
    // down into shadow (shaded darker towards the bottom), then the bottom.
    const shadeDown = (geo, top, bot, sunSide = 0) => {
      const pos = geo.attributes.position;
      const col = [];
      const h = geo.parameters.height;
      const sl = Math.hypot(SUN_DIR.x, SUN_DIR.z);
      for (let i = 0; i < pos.count; i++) {
        const f = (pos.getY(i) + h / 2) / h; // 1 at the top
        // brightness on screen falls off steadily with depth (only the top of the cup is ever seen), then deep shadow
        let c = Math.pow(Math.max(bot, Math.min(top, bot + (top - bot) * (f - 0.3) / 0.7)), 2.2);
        if (sunSide) {
          // the wall facing the sun (the far side, as the sun sees it) is lit; the wall nearest the sun is in shade
          const rl = Math.hypot(pos.getX(i), pos.getZ(i)) || 1;
          const face = -(pos.getX(i) * SUN_DIR.x + pos.getZ(i) * SUN_DIR.z) / rl / sl;
          c *= 1 - sunSide + sunSide * (0.5 + 0.5 * face);
        }
        col.push(c, c, c);
      }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      return geo;
    };
    const SOIL = 0.025; // the liner's top sits an inch or so down: that much is cut soil and roots
    const soil = new THREE.Mesh(
      shadeDown(new THREE.CylinderGeometry(CUP_R, CUP_R, SOIL, 48, 3, true), 1, 0.78, 0.45),
      new THREE.MeshBasicMaterial({ map: cupSoilTexture(), vertexColors: true, side: THREE.BackSide, toneMapped: false, ...inCup })
    );
    soil.position.y = -SOIL / 2;
    // the liner's top edge: a thin bright rim of white plastic where the soil stops
    const rim = new THREE.Mesh(
      new THREE.RingGeometry(CUP_R * 0.955, CUP_R * 0.995, 48),
      new THREE.MeshBasicMaterial({ color: 0xf4f2ec, toneMapped: false, ...inCup })
    );
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = -SOIL;
    rim.renderOrder = 3.15;
    const linerH = CUP_DEPTH - SOIL;
    const liner = new THREE.Mesh(
      shadeDown(new THREE.CylinderGeometry(CUP_R * 0.96, CUP_R * 0.96, linerH, 48, 16, true), 0.95, 0.16, 0.3),
      new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, side: THREE.BackSide, toneMapped: false, ...inCup })
    );
    liner.position.y = -SOIL - linerH / 2;
    // the bottom: the liner's base in the cup's own shadow, a dark grey, not a black void
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(CUP_R, 40), new THREE.MeshBasicMaterial({ color: 0x2c2a27, toneMapped: false, ...inCup }));
    bottom.rotation.x = -Math.PI / 2;
    bottom.position.y = -CUP_DEPTH;
    bottom.renderOrder = 3;
    liner.renderOrder = 3.1;
    soil.renderOrder = 3.2;
    cup.add(punch, reset, soil, rim, liner, bottom);
    // A fibreglass flagstick: glossy white, tapering slightly, with a black ferrule down in the cup,
    // a rounded cap and the two clips that hold the flag.
    const stick = new THREE.Group();
    stick.position.set(x, gy, y);
    const H = 2.6;
    const gloss = new THREE.MeshStandardMaterial({ color: 0xf7f5ee, roughness: 0.28, metalness: 0.05 });
    const black = new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.45, metalness: 0.3 });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0105, H, 12), gloss);
    shaft.position.y = H / 2;
    // below the turf the stick narrows to its ferrule and goes right down into the socket in the bottom
    // of the cup; drawn inside the hole's opening, so you see it standing in the cup
    const ferrule = new THREE.Group();
    {
      const lower = shadeDown(new THREE.CylinderGeometry(0.0105, 0.0105, CUP_DEPTH - 0.025, 12, 6, true), 0.85, 0.2);
      const m = new THREE.Mesh(lower, new THREE.MeshBasicMaterial({ color: 0xf2efe6, vertexColors: true, toneMapped: false, ...inCup }));
      m.position.y = -(CUP_DEPTH - 0.025) / 2;
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.007, 0.025, 12), new THREE.MeshBasicMaterial({ color: 0x1e1d1b, toneMapped: false, ...inCup }));
      foot.position.y = -CUP_DEPTH + 0.0125;
      m.renderOrder = foot.renderOrder = 3.3;
      ferrule.add(m, foot);
    }
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 8), gloss);
    cap.position.y = H;
    const clipGeo = new THREE.TorusGeometry(0.012, 0.003, 6, 14).rotateX(Math.PI / 2);
    for (const cy of [H - 0.035, H - 0.37]) {
      const clip = new THREE.Mesh(clipGeo, black);
      clip.position.y = cy;
      stick.add(clip);
    }
    stick.add(shaft, cap);
    stick.traverse((o) => { o.renderOrder = 4; o.castShadow = true; });
    cup.add(ferrule);
    // The flag: cloth with a hemmed edge and the hole number. The hole's own flag is real cloth, hung
    // on the stick by its sleeve and blown by the wind; the range's target flags fly out stiffly.
    const COLS = waving ? 18 : 18;
    const ROWS = waving ? 12 : 8;
    const flagGeo = new THREE.PlaneGeometry(0.6, 0.4, COLS, ROWS);
    flagGeo.translate(0.3 + 0.011, -0.2, 0);
    // cloth: matte (no shine at all, so Lambert), with the weave as a fine bump
    const flagMat = new THREE.MeshLambertMaterial({ map: flagTexture(label ?? this.hole.number ?? 1, ...(colors || [])), bumpMap: weaveBump(), bumpScale: 0.6, side: THREE.DoubleSide });
    if (waving) addTranslucency(flagMat, FLAG_SUN);
    const flag = new THREE.Mesh(flagGeo, flagMat);
    flag.position.set(x, gy + H - 0.025, y);
    flag.frustumCulled = !waving;
    flag.castShadow = true;
    stick.userData.mapHide = flag.userData.mapHide = true; // (the overhead map draws its own flags)
    flag.userData.letter = () => {
      flagMat.map.dispose();
      flagMat.map = flagTexture(label ?? this.hole.number ?? 1, ...(colors || []));
    };
    this.holeGroup.add(cup, stick, flag);
    if (waving) {
      this.cup = cup;
      this.ferrule = ferrule;
      this.stick = stick;
      this.flag = flag;
      this.cloth = new FlagCloth(flagGeo, COLS, ROWS);
    }
  }

  /**
   * A flyover of the hole, as TV shows one: from low behind the tee, up and away down the line of play
   * high over the fairway, then down onto the green and round the flag. Returns how long it runs (s).
   */
  startFlyby() {
    const hole = this.hole;
    const H = this.hAt;
    const line = hole.centerline;
    // the centre line by distance along it
    const segs = [];
    let total = 0;
    for (let i = 0; i < line.length - 1; i++) {
      const [ax, ay] = line[i];
      const [bx, by] = line[i + 1];
      const l = Math.hypot(bx - ax, by - ay);
      segs.push({ ax, ay, dx: (bx - ax) / l, dy: (by - ay) / l, s0: total, l });
      total += l;
    }
    const at = (d) => {
      d = Math.max(0, Math.min(total, d));
      const g = segs.find((q) => d <= q.s0 + q.l) || segs[segs.length - 1];
      const k = d - g.s0;
      return { x: g.ax + g.dx * k, y: g.ay + g.dy * k, dx: g.dx, dy: g.dy };
    };
    // (a height over the ground, or over some floor it must stay above: a raised tee or green)
    const V = (x, y, up, floor = -Infinity) => new THREE.Vector3(x, Math.max(H(x, y), floor) + up, y);
    const pin = hole.pin;
    const pos = [];
    const look = [];
    const along = []; // how far down the hole each point is (for the captions)
    const key = (p, l, d) => {
      pos.push(p);
      look.push(l);
      along.push(d);
    };
    const s0 = at(0);
    const la = (d, up = 0) => {
      const q = at(d);
      return V(q.x, q.y, up);
    };
    // low behind the tee, looking away down the hole; then rising over it
    const teeH = H(s0.x, s0.y);
    key(V(s0.x - s0.dx * 18, s0.y - s0.dy * 18, 3.2, teeH), la(70, 3), -18);
    key(V(s0.x + s0.dx * 6, s0.y + s0.dy * 6, 13, teeH), la(110, 0), 6);
    // high down the line of play, always looking on ahead
    const end = Math.max(60, total - 55);
    const n = Math.max(1, Math.round((end - 40) / 65));
    for (let i = 1; i <= n; i++) {
      const d = 40 + ((end - 40) * i) / n;
      const q = at(d);
      // (drifting a little off the line, from side to side, so the land turns beneath)
      const side = Math.sin(i * 1.9 + hole.seed) * 10;
      key(V(q.x - q.dy * side, q.y + q.dx * side, 30 + 6 * Math.sin(i * 1.3)), d + 95 >= total ? V(pin.x, pin.y, 0) : la(d + 95, 0), d);
    }
    // down onto the green, then round behind the flag
    const ax = pin.x - at(total).dx * 1;
    const ay = pin.y - at(total).dy * 1;
    const a0 = Math.atan2(-at(total).dy, -at(total).dx); // the side the hole comes in from
    const turn = Math.sin(hole.seed * 7.3) > 0 ? 1 : -1;
    const pinLook = V(pin.x, pin.y, 1);
    [[0.15, 36, 15], [0.85, 29, 11], [1.55, 26, 9], [2.1, 25, 8.5]].forEach(([a, r, up], j) => {
      const ang = a0 + turn * a;
      key(V(ax + Math.cos(ang) * r, ay + Math.sin(ang) * r, up, pinLook.y - 1), pinLook, total - 10 + j * 5);
    });
    this.flyby = {
      pos: new THREE.CatmullRomCurve3(pos, false, 'centripetal'),
      look: new THREE.CatmullRomCurve3(look, false, 'centripetal'),
      along,
      total,
      t: 0,
      T: 6 + total / 50,
    };
    this.snapCamera = true;
    return this.flyby.T;
  }

  stopFlyby() {
    this.flyby = null;
    this.snapCamera = true;
  }

  /** Repaint the high-detail ground patch around the ball. */
  paintPatch(bx, by) {
    const size = LITE.on ? 28 : 34;
    const S = LITE.on ? 18 : 28;
    // on a half-yard grid, so its corners sit on the terrain's own height samples
    const ox = Math.round((bx - size / 2) * 2) / 2;
    const oy = Math.round((by - size / 2) * 2) / 2;
    const img = paintGround(this.hole, S, ox, oy, size, size, this.noise, { bed: true });
    const tex = new THREE.CanvasTexture(img);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.patch.material.map?.dispose();
    this.patch.material.map = tex;
    this.patch.material.needsUpdate = true;
    const N = size * 2;
    const pg = new THREE.PlaneGeometry(size, size, N, N);
    pg.rotateX(-Math.PI / 2);
    pg.translate(ox + size / 2, 0, oy + size / 2);
    const pp = pg.attributes.position;
    for (let i = 0; i < pp.count; i++) pp.setY(i, this.terrain.meshAt(pp.getX(i), pp.getZ(i)) + 0.004);
    pg.computeVertexNormals();
    this.patch.geometry.dispose();
    this.patch.geometry = pg;
    this.patch.visible = true;
    this.patchSurf = gridSurface(ox, oy, size, size, N, N, pp);
    // the coarse ground is sunk away under it, 3 yd in from its edge: far enough that every coarse
    // triangle that dips lies wholly under the patch
    this.patchCut.value.set(ox + 3, oy + 3, ox + size - 3, oy + size - 3);
    this.seatCup();
    if (this.grass?.density === 0) this.grass.mesh.visible = false;
    else this.grass?.grow(bx, by, { canvas: img, ox, oy, S }, this.surfData, this.hAt, this.hole.seed);
  }

  setClub(club) {
    const other = !!this.club?.putter !== !!club?.putter;
    this.club = club;
    this.golfer.setClub(club);
    if (other) this.applyOffset(); // (putting, there's more to fit in beside the pad)
  }

  /** Ball at rest: place golfer, ball and camera for the next shot. */
  placeBall(G) {
    this.mode = 'address';
    if (G.lie === 'tee' && this.teeFor !== this.hole) {
      this.teeFor = this.hole;
      this.teeBits.place(G.ball, G.aim, this.hAt, SUN_DIR, G.mode === 'range' ? null : { number: G.hole.number, par: G.hole.par, length: G.hole.length, name: G.hole.name, land: G.hole.land, trees: G.hole.trees, wet: (x, y) => courseAt(G.hole, x, y) === 'water' });
    }
    this.ball.visible = true;
    this.userYaw = 0;
    this.userPitch = 0;
    this.trail.visible = false;
    this.trailPts = [];
    this.paintPatch(G.ball.x, G.ball.y);
    this.snapCamera = true;
    this.caddie.stale = true;
  }

  /**
   * Cut to a camera down by where the ball will land, looking back up the shot so the ball
   * (and its tracer) drops in towards us. Drag to swivel it round; it follows the ball's roll.
   */
  startLanding(G, opt = {}) {
    const s = G.shot;
    const lx = s.landX ?? s.sim.x[s.sim.x.length - 1];
    const ly = s.landY ?? s.sim.y[s.sim.y.length - 1];
    const land = new THREE.Vector3(lx, this.hAt(lx, ly), ly);
    const dir = new THREE.Vector3(lx - s.sx, 0, ly - s.sy);
    const carry = dir.length();
    dir.normalize();
    const dist = opt.dist ?? Math.min(20, Math.max(9, carry * 0.11));
    // Beyond the landing spot and off to one side, looking back up the shot: try angles until
    // the camera isn't inside a tree and can see both the landing spot and the way the ball comes in.
    const blocked = (ax, ay, bx, by, pad) => this.treeBlocked(ax, ay, bx, by, pad);
    const tries = opt.yaws || [0.6, -0.6, 0.95, -0.95, 0.3, -0.3, 1.3, -1.3, 0];
    let yaw = tries[0];
    for (const y of tries) {
      const ax = Math.cos(y) * dir.x - Math.sin(y) * dir.z;
      const az = Math.sin(y) * dir.x + Math.cos(y) * dir.z;
      const cx = lx + ax * dist;
      const cy = ly + az * dist;
      const back = { x: lx - dir.x * 25, y: ly - dir.z * 25 }; // where the ball comes in from
      if (!blocked(cx, cy, cx, cy, 2.5) && !blocked(cx, cy, lx, ly, 0.5) && !blocked(cx, cy, back.x, back.y, 0)) {
        yaw = y;
        break;
      }
    }
    // "From the target": start well off to the side and sweep round to face the ball coming in.
    const sweepTo = opt.sweep ? Math.sign(yaw || 1) * 0.15 : null;
    this.orbit = { target: land.clone(), land, dir, yaw, pitch: opt.pitch ?? 0.24, dist, sweepTo, track: !!opt.track };
    this.mode = 'land';
    this.userYaw = 0;
    this.userPitch = 0;
    this.landT = 0;
    this.paintPatch(lx, ly);
    this.snapCamera = true;
  }

  /** Does a tree stand between two points (or on the first, with pad)? */
  treeBlocked(ax, ay, bx, by, pad) {
    return (this.hole.trees || []).some((t) => {
      const dx = bx - ax;
      const dy = by - ay;
      const u = Math.max(0, Math.min(1, ((t.x - ax) * dx + (t.y - ay) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(ax + dx * u - t.x, ay + dy * u - t.y) < t.r * 0.85 + pad;
    });
  }

  /**
   * Cut to a named camera mid-shot:
   *  golfer     behind the golfer (the TV look)       land    down by the landing spot
   *  chase      riding behind the ball (+ High, Low)  pov     from inside the ball
   *  side       side-on, wide, panning with the ball  target  out where it lands, sweeping round
   *  hole       just behind the hole, looking back    cup     from down in the cup
   *  pinBack    low behind the flag, the ball coming at it (a shot about to go in, or close)
   *  pinSide    low beside the green, the ball coming in across to the flag
   */
  cut(name, G) {
    this.chaseStyle = 'chase';
    if (name === 'land') return this.startLanding(G);
    if (name === 'target') {
      const s = G.shot;
      const carry = Math.hypot((s.landX ?? s.sim.x[s.sim.x.length - 1]) - s.sx, (s.landY ?? s.sim.y[s.sim.y.length - 1]) - s.sy);
      return this.startLanding(G, { dist: Math.min(48, Math.max(14, carry * 0.2)), pitch: 0.09, track: true, sweep: true, yaws: [1.25, -1.25, 1.0, -1.0, 0.7, -0.7, 0.4, -0.4] });
    }
    if (name === 'golfer' || name === 'flight') return this.setCam('flight');
    if (name === 'pov') return this.setCam('pov');
    if (name.startsWith('chase')) {
      this.setCam('chase');
      this.chaseStyle = name;
      return;
    }
    this.startFixed(name, G);
  }

  /** A camera that stays put and turns to follow the ball: side-on, behind the hole, or in the cup. */
  startFixed(name, G) {
    const s = G.shot;
    const sx = s.sim.x[0];
    const sy = s.sim.y[0];
    const end = shotLanding(s);
    const pin = s.pinFocus || this.hole.pin;
    const H = (x, y) => this.hAt(x, y);
    let pos;
    let pivot;
    if (name === 'pinBack' || name === 'pinSide') {
      // The flag the ball is heading for, and the way it comes in to it (from where it lands; from
      // where it was hit, for one that lands right by the hole).
      const n = s.sim.x.length - 1;
      const ex = s.sim.x[n];
      const ey = s.sim.y[n];
      let ux = pin.x - end.x;
      let uy = pin.y - end.y;
      if (Math.hypot(ux, uy) < 4) {
        ux = pin.x - sx;
        uy = pin.y - sy;
      }
      const L = Math.hypot(ux, uy) || 1;
      ux /= L;
      uy /= L;
      const pg = H(pin.x, pin.y);
      pivot = new THREE.Vector3(pin.x, pg + 0.35, pin.y);
      // pinBack: beyond the hole on the line it comes in on. pinSide: off to the side the ball
      // finishes on (so it rolls up towards us with the flag behind it), a little short of the hole.
      const finish = ux * (ey - pin.y) - uy * (ex - pin.x) >= 0 ? 1 : -1;
      const spots = [];
      if (name === 'pinBack') {
        // (a touch off the line, so the flagstick doesn't hide the ball coming in)
        for (const yaw of [0.22, -0.22, 0.5, -0.5, 0.8, -0.8]) {
          const c = Math.cos(yaw), sn = Math.sin(yaw);
          spots.push([pin.x + (ux * c - uy * sn) * 7, pin.y + (ux * sn + uy * c) * 7]);
        }
      } else {
        for (const side of [finish, -finish]) for (const [off, back] of [[9, 2], [7, 0.5], [11, 3]]) spots.push([pin.x - uy * side * off - ux * back, pin.y + ux * side * off - uy * back]);
      }
      const ok = spots.find(([cx, cy]) => !this.treeBlocked(cx, cy, cx, cy, 2) && !this.treeBlocked(cx, cy, pin.x, pin.y, 0.3)) || spots[0];
      pos = new THREE.Vector3(ok[0], Math.max(H(ok[0], ok[1]), pg) + (name === 'pinBack' ? 0.42 : 0.5), ok[1]);
      // the close-up ground (and grass blades) round the flag and where the ball ends up
      this.paintPatch((pin.x + ex) / 2, (pin.y + ey) / 2);
    } else if (name === 'side') {
      const dx = end.x - sx;
      const dy = end.y - sy;
      const L = Math.hypot(dx, dy) || 1;
      const ux = dx / L;
      const uy = dy / L;
      let apex = 0;
      for (const z of s.sim.z) apex = Math.max(apex, z);
      const mx = sx + dx * 0.5;
      const my = sy + dy * 0.5;
      // Out to the side, face-on first. Where the trees would hide the ball, go up above them, like a crane.
      let best = null;
      // (kept inside the hole's corridor: further out is forest)
      for (const k of [1, 0.75, 0.5]) {
        for (const side of [1, -1]) {
          const off = Math.max(7, Math.min(32, L * 0.22) * k) * side;
          const cx = mx - uy * off;
          const cy = my + ux * off;
          if (this.treeBlocked(cx, cy, cx, cy, 2.5)) continue; // standing in a tree
          const clear = !this.treeBlocked(cx, cy, mx, my, 0.5) && !this.treeBlocked(cx, cy, sx, sy, 0.5) && !this.treeBlocked(cx, cy, end.x, end.y, 0.5);
          if (!best || (clear && !best.clear)) best = { cx, cy, clear };
          if (clear) break;
        }
        if (best?.clear) break;
      }
      if (!best) best = { cx: mx - uy * 10, cy: my + ux * 10, clear: false };
      pivot = new THREE.Vector3(mx, H(mx, my), my);
      const lift = Math.max(1.6, Math.min(9, apex * 0.15 + L * 0.025));
      pos = new THREE.Vector3(best.cx, Math.max(H(best.cx, best.cy), pivot.y) + (best.clear ? lift : Math.max(lift, 20)), best.cy);
    } else {
      // On the line the ball comes in on, beyond the hole.
      let ux = pin.x - sx;
      let uy = pin.y - sy;
      const L = Math.hypot(ux, uy) || 1;
      ux /= L;
      uy /= L;
      const pg = H(pin.x, pin.y);
      pivot = new THREE.Vector3(pin.x, pg, pin.y);
      if (name === 'cup') {
        pos = new THREE.Vector3(pin.x + ux * 0.1, pg + 0.07, pin.y + uy * 0.1);
      } else {
        const back = Math.min(9, Math.max(3.5, L * 0.12));
        pos = new THREE.Vector3(pin.x + ux * back, pg + 0.75 + back * 0.08, pin.y + uy * back);
      }
    }
    this.fixed = { name, pos, pivot, frame: name === 'pinBack' || name === 'pinSide' };
    this.mode = 'fixed';
    this.chase = null;
    this.userYaw = 0;
    this.userPitch = 0;
    this.snapCamera = true;
  }

  /**
   * Cut to the golfer: scene = { act, views } (see scenes.js), the views in the order they're liked. live: as his shot
   * flies, t seconds after he hit it (otherwise once it's all over, with the result card beside him).
   * False if there's no good view of him.
   */
  cutToGolfer(scene, live = false, t = 0) {
    const go = this.golfer;
    const at = go.root.position.clone();
    if (go.mood?.gone) at.sub(go.mood.gone); // (where he hit it from, if he's wandered off)
    const aim = this.shotAim;
    if (this.flyby || aim == null || !go.shown) return false;
    const was = go.mood;
    if (!scene.act) go.mood = null;
    else if (!go.react(scene.act, t)) {
      go.mood = was;
      return false;
    }
    const A = go.mood?.A || {};
    if (A.cup) {
      // (at the hole: where that is, as he stands)
      const { x, y } = this.hole.pin;
      go.mood.cup = new THREE.Vector3(x, 0, y).sub(at).setY(0).applyAxisAngle(UP, -go.root.rotation.y).divideScalar(1.0936).setY(go.ballPos.y);
      go.mood.hole = this.hAt(x, y); // (his fingers go right down inside it)
    }
    let roams = 0; // (how far he moves about, yards)
    if (A.mid != null || (!live && A.rec && !A.pre && !A.finish)) {
      // (where he'll be, if that's not where he hits it from: a set time, or the middle of all of it unless he's off for a walk)
      const p = go.walked(A.mid || 0, new THREE.Vector3());
      if (A.mid == null) {
        const box = new THREE.Box3().setFromPoints([p]);
        for (let k = 1; k <= 8; k++) box.expandByPoint(go.walked((A.len * k) / 8, _roam));
        const far = box.min.distanceTo(box.max);
        if (far < 2.2) {
          box.getCenter(p);
          roams = far * 1.0936;
        }
      }
      p.multiplyScalar(1.0936).applyAxisAngle(UP, go.root.rotation.y);
      at.add(p);
      at.y = this.hAt(at.x, at.z);
    }
    const F = fwd3(aim);
    const D = right3(aim);
    // (bending for his tee takes him a good way out in front, and he walks about: a wider look, between the two)
    const bends = !!A.reach && !A.cup;
    let view = null;
    let spot = null;
    for (const name of [...scene.views, 'quarter', 'front', 'back']) {
      view = VIEWS[name];
      if (view.hole) {
        // from just the other side of the hole: only if it's a sensible way off, and as close in as fills the picture with him
        const pin = new THREE.Vector3(this.hole.pin.x, 0, this.hole.pin.y);
        const to = pin.clone().sub(at).setY(0);
        const far = to.length();
        if (far < 3.5 || far > 17) continue;
        to.divideScalar(far);
        const across = new THREE.Vector3(-to.z, 0, to.x);
        const p = pin.addScaledVector(to, 1.8).addScaledVector(across, to.dot(D) > 0 ? -0.75 : 0.75);
        view = { ...view, d: far + 1.8, fov: Math.min(50, Math.max(15, (360 / Math.PI) * Math.atan((this.portrait ? 2.45 : 2.1) / (far + 1.8)))) };
        p.y = this.hAt(p.x, p.z) + view.h;
        // (nothing in the way: no rise in the green, no tree)
        let clear = !this.treeBlocked(p.x, p.z, at.x, at.z, 0.7);
        for (let k = 0.05; k < 0.95 && clear; k += 0.05) clear = this.hAt(p.x + (at.x - p.x) * k, p.z + (at.z - p.z) * k) + 0.1 < p.y + (at.y + 0.2 - p.y) * k;
        if (!clear) continue;
        spot = p;
        break;
      }
      // (an upright phone's picture is narrow: stand further off)
      const d = view.d * (this.portrait ? 1.3 * (this._title ? this._tight || 1 : 1) : 1) * (bends || (A.cup && this.portrait) ? 1.2 : 1) + roams * (this.portrait ? 1.1 : this._title ? 1 : 0.3);
      const a = (view.th * Math.PI) / 180;
      const p = at.clone().addScaledVector(F, -d * Math.cos(a)).addScaledVector(D, d * Math.sin(a));
      if (this.treeBlocked(p.x, p.z, at.x, at.z, 0.7)) continue;
      // up over whatever rise there is between (or off for somewhere else, if it's a big one)
      const g = this.hAt(p.x, p.z);
      p.y = Math.max(g + 0.25, at.y + view.h);
      let over = 0;
      for (let k = 0.1; k < 0.9; k += 0.1) {
        const x = p.x + (at.x - p.x) * k;
        const z = p.z + (at.z - p.z) * k;
        over = Math.max(over, (this.hAt(x, z) + 0.12 - (p.y + (at.y + 0.25 - p.y) * k)) / (1 - k));
      }
      if (over > 1.2 || g > at.y + 2.2) continue;
      p.y += over;
      spot = p;
      break;
    }
    if (!spot && !A.pre) {
      // (trees or hills in the way of all of those: anywhere round him that'll do, close in if need be. He's never skipped)
      let best = -1e9;
      const d0 = this.portrait ? 6.2 : 4.6;
      for (const d of [d0, d0 * 0.72])
        for (let k = 0; k < 16; k++) {
          const a = 0.35 + k * 0.39;
          const p = at.clone().addScaledVector(F, -d * Math.cos(a)).addScaledVector(D, d * Math.sin(a));
          const g = this.hAt(p.x, p.z);
          p.y = Math.max(g + 0.4, at.y + 1.3);
          let rise = 0;
          for (let u = 0.15; u < 0.9; u += 0.15) rise = Math.max(rise, this.hAt(p.x + (at.x - p.x) * u, p.z + (at.z - p.z) * u) - (p.y + (at.y + 0.3 - p.y) * u));
          const good = -(this.treeBlocked(p.x, p.z, at.x, at.z, 0.15) ? 6 : 0) - rise * 4 - Math.max(0, g - at.y - 1) - k * 0.02 - (d < d0 ? 0.5 : 0);
          if (good > best) [best, spot, view] = [good, p, { ...VIEWS.quarter, d, fov: this.portrait ? 40 : 38 }];
        }
    }
    if (!spot) {
      go.mood = was;
      return false;
    }
    this.paintPatch(at.x, at.z);
    if (!live) this.trailPts = [];
    this.fixed = { name: 'golfer', live, fov: view.fov, pos: spot, pivot: at.clone().addScaledVector(UP, view.up) };
    if (bends) this.fixed.pivot.y -= 0.12;
    // (upright phones have no room to spare to the side; with the result card up, the picture's moved over instead: see placeView)
    const aside = this.portrait || this._title ? 0 : A.pre ? (view.hole || view === VIEWS.line ? view.aside : 0) : live ? view.aside : 0;
    this.fixed.aside = new THREE.Vector3(at.x - spot.x, 0, at.z - spot.z).normalize().cross(UP).multiplyScalar(aside || 0);
    this.fixed.pivot.add(this.fixed.aside);
    this.mode = 'fixed';
    this.chase = null;
    this.userYaw = this.userPitch = 0;
    this.snapCamera = true;
    this.camera.fov = view.fov;
    this.frameGolfer();
    return true;
  }

  /** A picture of his head and shoulders, w pixels square, on a canvas of its own. It's drawn over this frame: the next goes on top. */
  faceShot(w = 200) {
    const go = this.golfer;
    const r = this.renderer;
    const el = r.domElement;
    const px = Math.min(w * 2, el.width, el.height);
    // (the same sort of picture as the screen's, so everything's drawn by the shaders it has already: others take seconds to make)
    const pic = this.stage.picture(px, px, 4);
    const cam = new THREE.PerspectiveCamera(10.4, 1, 0.1, 4000);
    const neck = go.m?.neck || [];
    const kept = neck.map((b) => b.quaternion.clone());
    neck.forEach((b, i) => (b.rotation.x -= i ? 0.5 : 0.35)); // (up from the ball)
    // (turned to the light, so his face is in it)
    const turn = go.root.rotation.y;
    const way = new THREE.Vector3(0, 0, 1);
    const facing = () => {
      go.root.updateWorldMatrix(true, true);
      return way.set(0, 0, 1).transformDirection(neck[1] ? neck[1].matrixWorld : go.root.matrixWorld);
    };
    facing();
    go.root.rotation.y += Math.atan2(SUN_DIR.x, SUN_DIR.z) - Math.atan2(way.x, way.z) + 0.45;
    facing();
    // (not in the shade of his own hat, and never caught mid-blink)
    const shady = [];
    go.root.traverse((o) => o.castShadow && (shady.push(o), (o.castShadow = false)));
    const { lids } = go.m || {};
    const shut = lids?.visible;
    if (lids) lids.visible = false;
    if (go.m?.mimic) go.m.mimic.lids = 0;
    r.shadowMap.needsUpdate = true;
    go.m?.head?.detail(2600, true);
    const at = neck[1] ? new THREE.Vector3().setFromMatrixPosition(neck[1].matrixWorld) : go.root.localToWorld(new THREE.Vector3(0, 1.72, 0.12));
    const top = neck[1] ? new THREE.Vector3(0, 1, 0).transformDirection(neck[1].matrixWorld) : UP.clone();
    if (neck[1]) at.addScaledVector(top, 0.078);
    const from = way.applyAxisAngle(top, -0.42).addScaledVector(top, 0.05).normalize();
    cam.position.copy(at).addScaledVector(from, 2.3);
    cam.up.copy(top).lerp(UP, 0.35).normalize();
    cam.lookAt(at);
    cam.updateMatrixWorld(true);
    const seen = go.root.visible;
    go.root.visible = true;
    const vp = r.getViewport(new THREE.Vector4());
    r.setRenderTarget(pic);
    r.render(this.scene, cam);
    const S = this.stage;
    const pr = r.getPixelRatio();
    r.setRenderTarget(null);
    r.setViewport(0, 0, px / pr, px / pr);
    S.plain.uniforms.tMap.value = pic.texture;
    S.plain.uniforms.uPart.value.set(0, 0, 1, 1);
    S.over(S.plain, null);
    const out = document.createElement('canvas');
    out.width = out.height = w;
    const c = out.getContext('2d', { willReadFrequently: true });
    c.drawImage(el, 0, el.height - px, px, px, 0, 0, w, w);
    // (what shade there is lifted, as a photographer's flash would)
    const d = c.getImageData(0, 0, w, w);
    for (let i = 0; i < d.data.length; i += 4) {
      const [r0, g0, b0] = [d.data[i], d.data[i + 1], d.data[i + 2]];
      const l = (0.3 * r0 + 0.6 * g0 + 0.1 * b0) / 255;
      const k = l > 0.004 ? (Math.pow(l, 0.85) * 1.02) / l : 1;
      for (let j = 0; j < 3; j++) d.data[i + j] = 255 * Math.min(1, l * k * 0.22 + (d.data[i + j] / 255) * k * 0.78);
    }
    c.putImageData(d, 0, 0);
    r.setViewport(vp);
    pic.depthTexture.dispose();
    pic.dispose();
    for (const o of shady) o.castShadow = true;
    if (lids) lids.visible = shut;
    go.root.visible = seen;
    neck.forEach((b, i) => b.quaternion.copy(kept[i]));
    go.root.rotation.y = turn;
    go.root.updateWorldMatrix(true, true);
    r.shadowMap.needsUpdate = true;
    return out;
  }

  /**
   * A picture of him by himself against a plain wall, w × h pixels: all of him, or some part of what he's wearing (see VIEWS below).
   * It's drawn over this frame, like the one above: the next goes on top.
   */
  studio(what = 'full', w = 300, h = 460, wall = 0x55675d) {
    const go = this.golfer;
    const r = this.renderer;
    const el = r.domElement;
    const k = Math.min(2, el.width / w, el.height / h);
    const [W, H] = [Math.round(w * k), Math.round(h * k)];
    const pic = this.stage.picture(W, H, 4);
    const neck = go.m?.neck || [];
    const kept = neck.map((b) => b.quaternion.clone());
    const turn = go.root.rotation.y;
    // where to look (up from his feet, or 'hat', 'hand', 'feet'), from which way round, how high above it, how far off, how wide
    const V = { full: [0.93, 0.42, 0.25, 7, 17], top: [1.32, 0.42, 0.1, 3.6, 12.6], bust: [1.385, 0.42, 0.04, 3.6, 15.4], hat: ['head', 0.62, 0.1, 2.3, 9], slacks: [0.62, 0.5, 0.15, 4.4, 15], shoes: ['feet', 0.95, 0.62, 2.2, 13], glove: ['hand', -0.75, 0.12, 1.7, 10] }[what] || [0.93, 0.42, 0.25, 7, 17];
    go.root.updateWorldMatrix(true, true);
    if (neck[1]) {
      // (his head up, if it's down at the ball)
      const up = -0.06 - Math.asin(new THREE.Vector3(0, 0, 1).transformDirection(neck[1].matrixWorld).y);
      neck.forEach((b) => (b.rotation.x -= up / 2));
      go.root.updateWorldMatrix(true, true);
      // (and for a picture of his face, straight: no tilt, whatever he's at)
      if (what === 'hat') {
        const f = new THREE.Vector3(0, 0, 1).transformDirection(neck[0].matrixWorld);
        const level = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(f.x, f.z));
        for (const [b, k] of [[neck[0], 0.6], [neck[1], 1]]) {
          const on = b.parent.getWorldQuaternion(new THREE.Quaternion());
          b.quaternion.slerp(on.invert().multiply(level), k);
          go.root.updateWorldMatrix(true, true);
        }
      }
      for (const { o } of go.m.fine || []) o.visible = true;
    }
    const way = new THREE.Vector3(0, 0, 1).transformDirection(neck[0] ? neck[0].matrixWorld : go.root.matrixWorld);
    go.root.rotation.y += Math.atan2(SUN_DIR.x, SUN_DIR.z) - Math.atan2(way.x, way.z) + 0.45;
    go.root.updateWorldMatrix(true, true);
    const facing = Math.atan2(SUN_DIR.x, SUN_DIR.z) + 0.45;
    const at = new THREE.Vector3();
    const spot = (b) => b && at.setFromMatrixPosition(b.matrixWorld);
    const base = go.root.position;
    if (V[0] === 'head' && spot(neck[1])) at.y += 0.115;
    else if (V[0] === 'feet' && go.m?.legs) {
      spot(go.m.legs[0].foot);
      const a = at.clone();
      spot(go.m.legs[1].foot);
      at.lerp(a, 0.5).addScaledVector(new THREE.Vector3(Math.sin(facing), 0, Math.cos(facing)), 0.06);
      at.y -= 0.03;
    } else if (V[0] === 'hand' && go.m?.arms) spot(go.m.arms.L.hand);
    else {
      const n = neck[0] ? new THREE.Vector3().setFromMatrixPosition(neck[0].matrixWorld) : base;
      at.set((base.x + n.x) / 2, base.y + (+V[0] || 0.93), (base.z + n.z) / 2);
    }
    const cam = new THREE.PerspectiveCamera(V[4], w / h, 0.1, 4000);
    const a = facing - V[1];
    cam.position.set(at.x + Math.sin(a) * V[3] * Math.cos(V[2]), at.y + V[3] * Math.sin(V[2]), at.z + Math.cos(a) * V[3] * Math.cos(V[2]));
    cam.lookAt(at);
    cam.updateMatrixWorld(true);
    // everything else out of the way
    const hid = [];
    const keep = new Set();
    for (let o = go.root; o; o = o.parent) keep.add(o);
    for (const o of this.scene.children) if (!keep.has(o) && o.visible && !o.isLight && !o.isDirectionalLightTarget) {
      let lit = false;
      o.traverse((q) => (lit ||= q.isLight));
      if (!lit) hid.push(o), (o.visible = false);
    }
    const back = this.scene.background;
    this.scene.background = new THREE.Color(wall);
    const seen = go.root.visible;
    go.root.visible = true;
    const { lids } = go.m || {};
    const shut = lids?.visible;
    if (lids) lids.visible = false;
    if (go.m?.mimic) go.m.mimic.lids = 0;
    go.m?.head?.detail(2600, true);
    r.shadowMap.needsUpdate = true;
    const vp = r.getViewport(new THREE.Vector4());
    r.setRenderTarget(pic);
    r.render(this.scene, cam);
    const S = this.stage;
    const pr = r.getPixelRatio();
    r.setRenderTarget(null);
    r.setViewport(0, 0, W / pr, H / pr);
    S.plain.uniforms.tMap.value = pic.texture;
    S.plain.uniforms.uPart.value.set(0, 0, 1, 1);
    S.over(S.plain, null);
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const c = out.getContext('2d');
    c.imageSmoothingQuality = 'high';
    c.drawImage(el, 0, el.height - H, W, H, 0, 0, w, h);
    r.setViewport(vp);
    pic.depthTexture.dispose();
    pic.dispose();
    this.scene.background = back;
    for (const o of hid) o.visible = true;
    if (lids) lids.visible = shut;
    go.root.visible = seen;
    neck.forEach((b, i) => b.quaternion.copy(kept[i]));
    go.root.rotation.y = turn;
    go.root.updateWorldMatrix(true, true);
    r.shadowMap.needsUpdate = true;
    return out;
  }

  /** The start of a hole: he comes in and tees his ball up. False if there's no good view of it. */
  teeUp(G, scene) {
    return this.stepUp(G, scene);
  }
  /** He's at his ball, wherever he was: and the camera on him, doing scene.act (null: nothing yet). False if there's no good view. */
  stepUp(G, scene) {
    const D = right3(G.aim);
    this.setAddress(G.ball, G.aim);
    this.golfer.mood = null; // (done with the last shot, and wherever he'd wandered off to)
    // (fitted to this ground first: how he stands at the ball can change where he stands)
    this._ground = null;
    this.golfer.root.rotation.y = Math.atan2(D.x, D.z); // (facing this shot, not the last one: where he'll walk to goes by it)
    for (let i = 0; i < 2; i++) {
      const gp = this.addressBall.clone().addScaledVector(D, -this.golfer.standOff);
      gp.y = this.hAt(gp.x, gp.z);
      this.standOn(gp, D, this.addressBall, performance.now());
      this.golfer.root.position.copy(gp);
    }
    this.trailPts = [];
    this.caddie.stale = true;
    return this.cutToGolfer(scene, true);
  }

  /** …but from this spot instead, looking where eye() says as it goes: { look, fov }. Straight after a cut to him. */
  watchFrom(pos, eye) {
    if (!this.onGolfer) return;
    const e = eye();
    Object.assign(this.fixed, { pos: pos.clone(), eye, fov: e.fov });
    this.fixed.pivot.copy(e.look);
    this.camera.fov = e.fov;
    this.snapCamera = true;
  }

  /**
   * The camera turns with him as he moves about (once he's a little way off the middle of the picture, so it's still while he
   * is; sooner on an upright phone, which has little room to the sides), and takes in more if he comes towards it.
   */
  keepIn(look, dt) {
    const f = this.fixed;
    const go = this.golfer;
    if (!go.root.visible) return;
    const mid = go.middle((this._mid ??= new THREE.Vector3()));
    if (!f.at || this.snapCamera) f.at = mid.clone();
    const off = Math.hypot(mid.x - f.at.x, mid.z - f.at.z);
    if (off > (this.portrait ? 0.16 : 0.4)) f.turning = true;
    else if (off < 0.03) f.turning = false;
    if (f.turning) f.at.lerp(mid, 1 - Math.exp(-dt * 4));
    look.x = f.at.x + (f.aside?.x || 0);
    look.z = f.at.z + (f.aside?.z || 0);
    const d = Math.max(1.2, Math.hypot(mid.x - f.pos.x, mid.z - f.pos.z));
    f.fov0 ??= f.fov;
    const need = Math.min(66, THREE.MathUtils.radToDeg(2 * Math.atan(Math.max(this.portrait ? 1.75 : 1.35, 0.95 / this.camera.aspect) / d)));
    if (need > f.fov + 1 || f.fov > f.fov0) f.fov = Math.max(f.fov0, need);
    if (this.snapCamera) this.camera.fov = f.fov;
  }

  /** The page round a cutscene: bars top and bottom as his shot flies, the result card to one side once it's done. */
  frameGolfer() {
    const how = !this.onGolfer ? '' : this.fixed.live ? 'watching' : 'reacting';
    if (how === (this._framed ||= '')) return;
    if (this._framed) document.body.classList.remove(this._framed);
    if (how && !this._title) document.body.classList.add(how);
    if (!how) {
      this.camera.fov = this.baseFov; // (a cut, not a zoom)
    }
    this._framed = how;
    this.applyOffset();
  }

  /** Is the camera on the golfer, taking it well or badly? */
  get onGolfer() {
    return this.mode === 'fixed' && this.fixed.name === 'golfer';
  }

  /** Read the green: crouch down behind the ball, eyes low, looking along the line to the hole. */
  startRead() {
    this.mode = 'read';
    this.readYaw = 0;
    this.readUp = 0.85; // crouched behind the ball; drag down to get right onto the turf
  }
  endRead() {
    if (this.mode === 'read') this.mode = 'address';
  }

  /** Swivel the landing camera (pixels dragged). */
  swivel(dx, dy) {
    if (this.mode === 'read') {
      this.readYaw -= dx * 0.006;
      this.readUp = Math.max(0.12, Math.min(2.5, this.readUp + dy * 0.004));
    } else if (this.mode === 'land' && this.orbit) {
      this.orbit.yaw -= dx * 0.008;
      this.orbit.pitch = Math.max(0.04, Math.min(1.2, this.orbit.pitch + dy * 0.005));
    } else if (this.canSwivel()) {
      this.userYaw = (this.userYaw || 0) - dx * 0.008;
      this.userPitch = Math.max(-0.4, Math.min(1.1, (this.userPitch || 0) + dy * 0.005));
    }
  }

  /** Chase and ball's-eye cameras: ride along with the ball, looking where it's going. */
  followCam(dt, G, F) {
    const bp = this.ball.position;
    const ch = this.chase || (this.chase = { vel: F.clone().multiplyScalar(25).addScaledVector(UP, 8), last: bp.clone(), dir: F.clone() });
    if (dt > 0) {
      const v = bp.clone().sub(ch.last).divideScalar(dt);
      if (v.lengthSq() < 2e4) ch.vel.lerp(v, Math.min(1, dt * (this.mode === 'pov' ? 7 : 3.5)));
    }
    ch.last.copy(bp);
    const speed = ch.vel.length();
    const moving = G.state === 'moving' && speed > 0.4;
    const h = new THREE.Vector3(ch.vel.x, 0, ch.vel.z);
    if (moving && h.lengthSq() > 0.25) ch.dir.copy(h.normalize());
    const dir = ch.dir;
    let pos;
    let look;
    if (this.mode === 'pov' && moving) {
      const d = ch.vel.clone().normalize();
      pos = bp.clone().addScaledVector(d, -0.4).addScaledVector(UP, 0.08);
      look = bp.clone().addScaledVector(d, 25);
    } else if (this.chaseStyle === 'chaseHigh') {
      // a drone up behind and above, looking down on the ball
      const back = moving ? 5 + Math.min(4, speed * 0.06) : 5;
      pos = bp.clone().addScaledVector(dir, -back).addScaledVector(UP, moving ? 4.2 : 3.6);
      look = bp.clone().addScaledVector(dir, moving ? 3 : 0);
    } else if (this.chaseStyle === 'chaseLow') {
      // tucked in low and a little to the side, looking up at the ball against the sky
      const side = new THREE.Vector3(dir.z, 0, -dir.x);
      const back = moving ? 2.3 + Math.min(2, speed * 0.03) : 2.6;
      pos = bp.clone().addScaledVector(dir, -back).addScaledVector(side, 0.7).addScaledVector(UP, moving ? -0.35 : 0.5);
      look = bp.clone().addScaledVector(dir, moving ? 6 : 0).addScaledVector(UP, moving ? 0.6 : 0);
    } else {
      const back = moving ? 3.4 + Math.min(3, speed * 0.05) : 3.6;
      pos = bp.clone().addScaledVector(dir, -back).addScaledVector(UP, moving ? 0.95 : 1.5);
      look = bp.clone().addScaledVector(dir, moving ? 5 : 0).addScaledVector(UP, moving ? Math.max(-1.5, Math.min(1, ch.vel.y * 0.04)) : 0);
    }
    return { pos, look };
  }

  /**
   * At the strike: a divot with an iron or wedge off the turf (not topped or thin), a little one off the
   * tee box, torn grass out of the rough, sand out of a bunker. The divot points the way the club was
   * swinging (path, degrees: + is out to the right) and is as big as the swing (power).
   */
  impactFx({ x, y, aim, lie, club, label, path = 0, power = 1, entry = null, ball = null, replay = false }) {
    if (club.putter) return;
    this.fx.noMarks = replay;
    const at = new THREE.Vector3(x, this.hAt(x, y), y);
    const f = fwd3(aim + (Math.max(-12, Math.min(12, path)) * Math.PI) / 180);
    const iron = !club.wood;
    const clean = label !== 'Topped' && label !== 'Thin';
    const fat = label === 'Heavy' || label === 'Chunked';
    this.fx.sandy(LANDS[this.hole?.land]?.sand);
    if (entry != null && lie === 'bunker') this.fx.splashOut(at, fwd3(aim), entry, ball, label);
    else if (lie === 'waste') {
      this.fx.sand('picked', at, f);
    } else if (lie === 'bunker') {
      const wedge = club.wedge;
      this.fx.sand(fat ? 'fat' : label === 'Thin' || label === 'Topped' || !wedge ? 'picked' : 'blast', at, f);
    } else if (iron && clean && (lie === 'fairway' || lie === 'firstcut' || lie === 'fringe')) {
      this.fx.divot(fat ? 'chunk' : club.loft > 40 ? 'strip' : 'scrape', at, f, power);
    } else if (iron && clean && lie === 'tee') {
      this.fx.divot('scrape', at, f, power * 0.6); // (an iron off a tee peg still clips the turf)
    } else if (clean && (lie === 'rough' || lie === 'deep')) {
      this.fx.divot('rough', at, f, power * (lie === 'deep' ? 1.3 : 1));
    }
    this.fx.noMarks = false;
  }

  /** The ball goes in the water: the splash depends on how fast and how steeply it comes in. */
  waterFx(sim) {
    const n = sim.x.length - 1;
    if (n < 1) return;
    let k = n - 1;
    while (k > 0 && sim.t[n] - sim.t[k] < 0.015) k--;
    const dt = sim.t[n] - sim.t[k] || 1 / 60;
    const v = new THREE.Vector3((sim.x[n] - sim.x[k]) / dt, (sim.z[n] - sim.z[k]) / dt, (sim.y[n] - sim.y[k]) / dt);
    const at = new THREE.Vector3(sim.x[n], (this.terrain.waterLevelAt(sim.x[n], sim.y[n]) ?? this.hAt(sim.x[n], sim.y[n])) + 0.04, sim.y[n]);
    const air = sim.z[k] > 0.02;
    const hs = Math.hypot(v.x, v.z);
    this.fx.splash(!air || Math.hypot(hs, v.y) < 5 ? 'plop' : -v.y > 0.6 * hs ? 'plunge' : 'skip', at, v);
  }

  /** A ball down on the green: the mark it makes there. e: the landing, from the physics. Gives the mark, if it's made one worth seeing. */
  pitch(e) {
    const M = markOf(e.speed, Math.hypot(e.vx, e.vy), e.back);
    if (!M) return null;
    this.pitched?.dispose();
    const l = Math.hypot(e.vx, e.vy) || 1;
    this.pitched = new PitchMark(M, { x: e.x, z: e.y }, { x: e.vx / l, z: e.vy / l }, this.hAt, LANDS[this.hole.land]?.paint?.green || '#88c55b');
    this.pitched.group.traverse((m) => m.isMesh && lite(m.material));
    this.holeGroup.add(this.pitched.group);
    return M;
  }

  /** A ball dropping into a bunker (speed in m/s). */
  sandLandFx(x, y, speed, replay = false) {
    this.fx.noMarks = replay;
    this.fx.sandy(LANDS[this.hole?.land]?.sand);
    this.fx.sandLand(new THREE.Vector3(x, this.hAt(x, y), y), speed * 1.09);
    this.fx.noMarks = false;
  }

  /**
   * Switch the flight camera: 'flight' (behind the golfer, the TV look), 'chase' (riding behind
   * the ball) or 'pov' (from the ball itself). The landing camera has its own startLanding().
   */
  setCam(mode) {
    this.mode = mode;
    this.chaseStyle = 'chase';
    this.chase = null;
    this.userYaw = 0;
    this.userPitch = 0;
    this.snapCamera = true;
  }

  /** Can the player drag the camera round right now? (Not from inside the ball.) */
  canSwivel() {
    return ['land', 'chase', 'flight', 'read'].includes(this.mode) || (this.mode === 'fixed' && this.fixed?.name !== 'cup');
  }

  /** Where the golfer addresses the ball (a replay puts him back where he was). */
  setAddress(ball, aim) {
    this.shotAim = aim;
    this.addressBall = new THREE.Vector3(ball.x, this.hAt(ball.x, ball.y), ball.y);
  }

  startShot(stay = false) {
    if (!stay) this.mode = 'flight'; // (stay: the camera's already where it's wanted)
    this.chase = null;
    this.userYaw = 0;
    this.userPitch = 0;
    this.flightT = 0;
    this.trailPts = [];
    this.trail.visible = true;
    this.trailMat.opacity = 0.95;
    this.landT = null; // time since the ball first came down (the tracer fades from then)
  }

  /** The shot tracer's colour. */
  setTracerColor(hex) {
    this.trailMat.color.set(hex);
  }

  /** Fit the golfer's feet, and his set-up, to the ground he's standing on (only when he's moved). */
  standOn(gp, D, ball, now) {
    const go = this.golfer;
    if (!go.isModel) return;
    const legs = go.m.legs;
    if (!legs[0].toe0) return;
    const F = { x: D.z, z: -D.x }; // towards the target: the golfer's +x
    // (by the ball, not by where he is: how he fits the ground moves him a little, and beside a bunker that's other ground, which
    // would fit him another way and move him back again, for ever. A few goes at it, then he stands as he is)
    const key = `${ball.x.toFixed(2)},${ball.z.toFixed(2)},${D.x.toFixed(2)},${go.clubDef?.id},${go.modelNo}`;
    if (key !== this._standKey) {
      this._standKey = key;
      this._standAt = now;
      this._standNew = true;
      this._standTry = 0;
    }
    if (this._ground && Math.hypot(gp.x - this._ground.x, gp.z - this._ground.z) > 0.7) this._ground = null; // somewhere new
    if (this._ground) gp.y = this._ground.y;
    // wait for the aim to settle: fitting him to a new lie takes a few milliseconds
    if (!this._standNew || (this._ground && now - this._standAt < 90)) return;
    const hold = ++this._standTry > 3;
    this._standNew = false;
    const U = 1.0936; // yards per metre
    const h = (x, z) => this.surfaceAt(gp.x + (F.x * x + D.x * z) * U, gp.z + (F.z * x + D.z * z) * U);
    const foot = (l) => {
      const { x, z } = l.toe0;
      const toe = h(x, z + 0.06);
      const heel = h(x, z - 0.16);
      return { y: (toe * 0.7 + heel * 0.3) / U, out: (toe - heel) / U / 0.22 };
    };
    const a = foot(legs[0]);
    const b = foot(legs[1]);
    const y = ((a.y + b.y) / 2) * U;
    this._ground = { x: gp.x, y, z: gp.z };
    gp.y = y;
    go.setGround({ lead: a.y - y / U, trail: b.y - y / U, ball: (this.surfaceAt(ball.x, ball.z) - y) / U, leadOut: a.out, trailOut: b.out }, hold);
    // (moved by it: once more, from where he is now)
    const now2 = Math.hypot(ball.x - gp.x, ball.z - gp.z) - go.standOff;
    if (!hold && Math.abs(now2) > 0.012) this._standNew = true;
  }

  update(dt, now, G, swing) {
    if (!this.hole) return;
    this.workFrom = performance.now();
    const b = G.ball;
    const onTee = G.lie === 'tee' && !G.club.putter;
    // Teed up, sitting on the turf, or settled down into the grass.
    const lift = onTee ? 0.03 : G.lie === 'deep' ? -BALL_R * 0.5 : G.lie === 'rough' ? -BALL_R * 0.25 : G.lie === 'bunker' ? -BALL_R * 0.25 : 0;
    const resting = G.state !== 'moving';
    // (below zero only at the hole: the ball dipping onto the rim as it rides round it)
    let ballY = resting ? lift + BALL_R : b.z < 0 ? BALL_R + b.z : Math.max(BALL_R, b.z + BALL_R);
    if (G.state === 'holed' || G.state === 'done' || G.replay?.cup) ballY = BALL_R + (G.cupDrop || 0);
    const sunk = ballY < -BALL_R * 0.2;
    // the ground as drawn (not the smooth height field the physics reads): the ball always sits right
    // on the turf you see, never half sunk into it or floating over a hollow
    let groundY = this.surfaceAt(b.x, b.y);
    // (what it leaves behind it, rolling through sand)
    if (G.shot && !G.replay && (G.state === 'moving' || G.state === 'settle') && this.hole) this.fx.rolled(G.shot.sim, G.state === 'settle' ? 1e9 : G.shot.t, (x, y) => courseAt(this.hole, x, y) === 'bunker', (x, z) => this.surfaceAt(x, z));
    // In the air, measure the ball's height from a smooth line between the ground it was struck
    // from and the ground it comes down on, not from every hill and hollow it passes over.
    const sh = G.shot;
    const inAir = G.state === 'moving' && sh && sh.phase === 'flight' && !G.club.putter;
    if (inAir) {
      if (this.flightBase?.shot !== sh) {
        const end = shotLanding(sh);
        const x0 = sh.sim.x[0];
        const y0 = sh.sim.y[0];
        const lvl = this.terrain.waterLevelAt(end.x, end.y);
        const h1 = lvl == null ? this.hAt(end.x, end.y) : Math.max(this.hAt(end.x, end.y), lvl);
        this.flightBase = { shot: sh, x0, y0, h0: this.hAt(x0, y0), h1, dx: end.x - x0, dy: end.y - y0 };
      }
      const f = this.flightBase;
      const L2 = f.dx * f.dx + f.dy * f.dy;
      const k = L2 > 1e-6 ? clamp01(((b.x - f.x0) * f.dx + (b.y - f.y0) * f.dy) / L2) : 1;
      ballY += f.h0 + (f.h1 - f.h0) * k;
      ballY = Math.max(ballY, groundY + BALL_R); // never through a hill
    } else {
      ballY += groundY;
    }
    this.ball.position.set(b.x, ballY, b.y);
    // Rolling on the ground, the ball turns with the distance it covers (so the dimples roll over,
    // not slide): about the level axis square to the way it's going, by distance ÷ radius.
    {
      const lx = this._rollX ?? b.x;
      const lz = this._rollZ ?? b.y;
      this._rollX = b.x;
      this._rollZ = b.y;
      const dx = b.x - lx;
      const dz = b.y - lz;
      const d = Math.hypot(dx, dz);
      const onGround = ballY - BALL_R - groundY < 0.01;
      if (d > 1e-5 && d < 1.5 && onGround && !sunk) {
        this._rollQ ??= new THREE.Quaternion();
        this._rollAxis ??= new THREE.Vector3();
        this._rollQ.setFromAxisAngle(this._rollAxis.set(dz / d, 0, -dx / d), d / BALL_R);
        this.ball.quaternion.premultiply(this._rollQ);
      }
    }
    {
      const h = Math.max(0, ballY - BALL_R - groundY); // how high the ball is off the ground
      const show = b.z > -BALL_R * 0.3 && !sunk && G.state !== 'holed' && G.state !== 'done' && this.ball.visible && h < 8 && this.mode !== 'pov';
      this.ballShadow.visible = show;
      if (show) {
        const k = this.ball.scale.x;
        this.ballShadow.visible = placeBallShade(this.ballShadow, b.x, groundY + h + BALL_R * k, b.y, BALL_R * k, h, (x, z) => this.surfaceAt(x, z));
      }
    }
    this.tee.visible = onTee && (this.mode === 'address' || (this.mode !== 'land' && this.flightT < 1.5));
    if (this.mode === 'address') this.tee.position.set(b.x, groundY + 0.015, b.y);
    const M = this.golfer.mood;
    const pick = M?.A.grab && !M.A.ball ? M : null;
    const sets = !!pick?.A.sets; // (he's putting it in, the ball on it, not taking it out)
    // (the turf going back in under his hand)
    if (M?.A.mends && this.pitched) this.pitched.mend(THREE.MathUtils.clamp((M.t - M.A.mends[0]) / (M.A.mends[1] - M.A.mends[0]), this.pitched.t, 1));
    if (sets) this.tee.visible = onTee;
    else if (pick) {
      // …and in his fingers, till it goes in his pocket
      this.tee.visible = pick.t < pick.A.stow;
      if (pick.t < pick.A.grab) this.tee.position.copy(this.addressBall).y += 0.015;
    }
    // (out of the ground, there's a good deal more of it)
    const out = pick && pick.t >= pick.A.grab !== sets;
    this.tee.scale.y = out ? 2.4 : 1;
    this.tee.rotation.set(out ? 0.9 : 0, 0, out ? 0.5 : 0);

    // Golfer stands beside the ball, facing it, side-on to the aim line.
    const aim = this.mode === 'address' ? G.aim : this.shotAim ?? G.aim;
    if (this.mode === 'address') {
      this.shotAim = G.aim;
      this.addressBall = new THREE.Vector3(b.x, groundY, b.y);
    }
    const F = fwd3(aim);
    const D = right3(aim); // golfer's facing direction
    const base = this.addressBall;
    const gp = base.clone().addScaledVector(D, -this.golfer.standOff);
    gp.y = this.hAt(gp.x, gp.z);
    this.standOn(gp, D, base, now);
    this.golfer.root.position.copy(gp);
    this.golfer.root.rotation.y = Math.atan2(D.x, D.z);
    if (this.confab && !this.onGolfer) this.endConfab();
    this.confab?.root(this.golfer.root);
    this.golfer.wind.set(G.wind?.vx || 0, 0, G.wind?.vy || 0).multiplyScalar(0.9144);
    this.golfer.narrow = this.portrait;
    // the picture behind him may be kept while the ball's at rest, and freshened unless he's in mid-swing
    // (what he does as his shot flies, he does whether or not the camera's stayed with him)
    if (this.golfer.cheer && !this.onGolfer && !this.starring) this.golfer.react(null);
    if (this.golfer.mood && !this.onGolfer && !this.starring && (!this.golfer.mood.A.live || this.mode === 'address' || G.replay)) this.golfer.react(null);
    this.frameGolfer();
    // (…or stay with him once his shot's well away: its tracer's part of the background then)
    const him = this.onGolfer && this.fixed.live;
    this.keepable = (G.state !== 'moving' || (him && this.flightT > 1)) && (G.state !== 'holed' || this.onGolfer) && G.state !== 'done' && this.mode !== 'pov' && !this.flyby && !this.titleCam;
    this.busy = swing.stage !== 'address' || this.mode !== 'address' || !!this.flyby || (this.golfer.practising && this.golfer.prac.phase !== 'ready');
    this.freshen = swing.stage === 'address' || this.mode !== 'address';
    this.golfer.update(dt, swing.stage === 'address' && this.mode === 'address');
    // (not posed or drawn while the camera is elsewhere: see below)
    const posed = this.golfer.root.visible;
    if (posed) this.golfer.pose(swing);
    this.confab?.faces(dt);
    this.fx.update(dt, this.camera, this.stage.h || this.renderer.domElement.height);
    this.gallery.group.visible = this.gallery.count > 0 && G.state !== 'title' && !this.titleCam;
    this.gallery.update(dt, this.ball.position, this.stage.keeping && this.stage.strip >= 0);

    // Sun + shadow follow the golfer.
    this.sun.target.position.copy(gp).y += 0.95;
    if (this.golfer.mood?.gone) this.sun.target.position.add(this.golfer.mood.gone); // (and he takes his shadow with him)
    this.sun.position.copy(this.sun.target.position).addScaledVector(SUN_DIR, 37);
    this.fitShadow();
    this.castNear(this.sun.target.position);
    LIGHT.uFeet.value = gp.y;

    // Tracer: solid for the whole flight; once the ball comes down it keeps following the bounces and
    // roll while it fades away.
    if (this.mode !== 'address') {
      this.flightT += dt;
      const last = this.trailPts[this.trailPts.length - 1];
      // (a tracer starts only in flight: never for a putt or a ball already rolling)
      const moving = G.state === 'moving' && !G.club.putter && (G.shot?.phase === 'flight' || this.trailPts.length > 0);
      if (this.landT == null && this.trailPts.length > 1 && G.shot?.phase !== 'flight') this.landT = 0;
      if (this.landT != null) {
        this.landT += dt;
        const f = Math.min(1, Math.max(0, (this.landT - 0.3) / 2.6));
        this.trailMat.opacity = 0.95 * (1 - f) * (1 - f);
      }
      const fading = this.landT != null && this.trailMat.opacity > 0.01;
      if (moving && (this.landT == null || fading) && (!last || last.distanceTo(this.ball.position) > 0.3)) {
        this.trailPts.push(this.ball.position.clone());
        if (this.trailPts.length > 1) {
          const arr = [];
          for (const v of this.trailPts) arr.push(v.x, v.y, v.z);
          this.trailGeo = new LineGeometry();
          this.trailGeo.setPositions(arr);
          this.trail.geometry.dispose();
          this.trail.geometry = this.trailGeo;
          this.trail.computeLineDistances();
        }
      }
      this.trail.visible = this.trailPts.length > 1 && this.mode !== 'pov' && this.trailMat.opacity > 0.01;
    }

    // Camera
    const putt = G.club.putter;
    let pos;
    let look;
    // Camera sits on the ball's line (golfer off to the left), like a TV down-the-line shot.
    const tall = this.portrait;
    const low = !tall && window.innerHeight < 520; // (a phone on its side: the ball's kept up out of the very bottom of it)
    // (an upright phone's picture is narrow: further back and higher for a putt, or he's half out of it and the ball's behind
    // the buttons)
    const camBack = putt ? (tall ? -4.8 : low ? -3.5 : -2.4) : tall ? -5.6 : -4.6;
    // Putts: sit a little to the right of the line (away from the golfer) so his body never hides the hole.
    const camSide = putt ? (tall ? 0.3 : 0.6) : tall ? -0.25 : 0.2;
    const camUp = putt ? (tall ? 2.5 : low ? 2.05 : 1.85) : tall ? 1.7 : 1.55;
    const pin3 = new THREE.Vector3(this.hole.pin.x, this.hAt(this.hole.pin.x, this.hole.pin.y), this.hole.pin.y);
    const fb = this.flyby;
    if (fb) {
      fb.t += dt;
    }
    if (fb?.at) {
      // (somebody else is flying it: see show.js)
      const c = fb.at(fb.t);
      pos = c.pos.clone();
      look = c.look.clone();
      pos.y = Math.max(pos.y, this.hAt(pos.x, pos.z) + fb.floor);
    } else if (fb) {
      // eased in and out: it lifts off gently and settles on the green
      const x = Math.min(1, fb.t / fb.T);
      // (even speed along the path, but for easing off the tee and onto the green)
      const v = x * x * x * (x * (x * 6 - 15) + 10) * 0.7 + x * 0.3;
      const u = fb.pos.getUtoTmapping(v);
      pos = fb.pos.getPoint(u);
      look = fb.look.getPoint(u);
      const i = u * (fb.along.length - 1);
      const i0 = Math.floor(i);
      fb.alongNow = fb.along[i0] + (fb.along[Math.min(fb.along.length - 1, i0 + 1)] - fb.along[i0]) * (i - i0);
      fb.done = x >= 1;
      // never through a hill or the tree tops
      pos.y = Math.max(pos.y, this.hAt(pos.x, pos.z) + 2.5);
    } else if (this.mode === 'land') {
      const o = this.orbit;
      this.landT += dt;
      const ballGround = new THREE.Vector3(b.x, groundY, b.y);
      const airborne = G.state === 'moving' && G.shot?.phase === 'flight';
      // Once it's down, drift along with the ball as it bounces and rolls.
      if (!airborne) {
        o.target.lerp(ballGround, Math.min(1, dt * 2.5));
        // and push in close so you can see how it's sitting
        o.dist += (3 - o.dist) * Math.min(1, dt * 0.7);
      }
      if (o.sweepTo != null && airborne) o.yaw += (o.sweepTo - o.yaw) * Math.min(1, dt * 0.55);
      const c = Math.cos(o.yaw);
      const sn = Math.sin(o.yaw);
      const away = new THREE.Vector3(o.dir.x * c - o.dir.z * sn, 0, o.dir.x * sn + o.dir.z * c);
      pos = o.target
        .clone()
        .addScaledVector(away, o.dist * Math.cos(o.pitch))
        .addScaledVector(UP, Math.max(0.8, o.dist * Math.sin(o.pitch)));
      // In the air: frame the landing spot with the ball coming in; on the ground: watch the ball.
      look = airborne && !o.track ? o.target.clone().addScaledVector(UP, 1).lerp(this.ball.position, 0.5) : this.ball.position.clone();
    } else if (this.mode === 'flight' && putt && this.flightT > 0.3) {
      // Ride along behind the putt, low to the green, then settle by the cup.
      const bp = new THREE.Vector3(b.x, groundY, b.y);
      if (!this.puttDir) this.puttDir = F.clone();
      if (this.lastBall) {
        const vel = bp.clone().sub(this.lastBall);
        if (vel.lengthSq() > 1e-8) this.puttDir.lerp(vel.normalize(), Math.min(1, dt * 2.5)).normalize();
      }
      this.lastBall = bp.clone();
      const toCup = pin3.distanceTo(bp);
      const near = clamp01(1 - (toCup - 0.6) / 3.5); // 0 far … 1 at the cup
      const B = G.closeUp !== false && G.shot?.brink;
      const late = B && (G.state === 'moving' ? G.shot.t > B.t - 1.25 && (G.shot.t < B.end + 0.5 || toCup < 0.9) : toCup < 0.9);
      if (late && !this.rimmed) this.snapCamera = true;
      this.rimmed = !!late;
      if (late) {
        // right down by the hole, off to one side of its line: the ball comes in across the picture, and every blade it leans on is there to see
        const dir = new THREE.Vector3(B.dir.x, 0, B.dir.y);
        const off = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(B.side);
        const on = G.state === 'moving' ? 1 : 0;
        const k = tall ? 1.25 : 1;
        pos = pin3.clone().addScaledVector(dir, 0.34 * k).addScaledVector(off, 0.6 * k).addScaledVector(UP, (on ? 0.33 : 0.46) * k);
        // (the ball and the hole both in the picture, and closer and closer on them as it gets there; the hole low in it, clear of what's said about it)
        look = pin3.clone().lerp(bp, 0.5 - 0.25 * clamp01((0.6 - toCup) / 0.45)).addScaledVector(UP, on ? 0.03 : 0.075);
        const across = pin3.clone().sub(pos).angleTo(bp.clone().sub(pos));
        this.rimFov = Math.max(tall ? 40 : 25, Math.min(64, THREE.MathUtils.radToDeg(across) / Math.min(1, this.camera.aspect * 0.8) + 15));
      } else if (G.state === 'holed' || G.state === 'done') {
        // Look down into the cup.
        pos = pin3.clone().addScaledVector(this.puttDir, -0.75).addScaledVector(UP, 0.55);
        look = pin3.clone().addScaledVector(UP, -0.06);
      } else {
        const back = 2.3 - 1.1 * near;
        const up = 0.65 - 0.35 * near;
        pos = bp.clone().addScaledVector(this.puttDir, -back).addScaledVector(UP, up);
        const ahead = bp.clone().addScaledVector(this.puttDir, 2.2).addScaledVector(UP, 0.05);
        look = ahead.lerp(pin3, near * 0.85);
      }
    } else if (this.mode === 'chase' || this.mode === 'pov') {
      ({ pos, look } = this.followCam(dt, G, F));
    } else if (this.mode === 'fixed') {
      pos = this.fixed.pos.clone();
      look = this.onGolfer ? this.fixed.pivot.clone() : this.ball.position.clone();
      if (this.onGolfer && this.fixed.eye) {
        const e = this.fixed.eye();
        look.copy(e.look);
        this.fixed.fov = e.fov;
      } else if (this.onGolfer && !this.fixed.confab) this.keepIn(look, dt);
      if (this.fixed.frame) {
        // The flag stays in the picture and the ball drops into it (as a TV greenside camera does):
        // turn towards the ball only as far as keeps the flag in frame, and only as far as needed.
        const dp = this.fixed.pivot.clone().sub(pos).normalize();
        const db = look.clone().sub(pos).normalize();
        const ang = dp.angleTo(db);
        // half the view across its narrower side (the width, on a phone held upright)
        const narrow = Math.min(1, this.camera.aspect);
        const half = Math.atan(Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2) * narrow);
        const inAir = G.shot?.phase === 'flight';
        // Once it's down, the camera widens as far as it needs to (within reason) to hold the ball and
        // the flag together, aiming between them; if they're too far apart for that, it follows the ball.
        this.fixed.fitFov = inAir ? 0 : THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(ang * 0.62) / narrow));
        const t = ang < 1e-3 ? 0 : inAir ? Math.min(Math.max(0, 1 - (half * 0.7) / ang), (half * 0.6) / ang, 0.5) : ang * 0.62 <= half * 1.02 ? 0.5 : Math.max(0.5, 1 - (half * 0.75) / ang);
        look = pos.clone().add(dp.lerp(db, t).normalize());
      }
    } else if (this.mode === 'read') {
      // Low behind the ball looking down the line; drag to walk round the putt.
      const bp = new THREE.Vector3(b.x, groundY, b.y);
      const u = pin3.clone().sub(bp).setY(0);
      const L = Math.max(0.5, u.length());
      u.normalize();
      const mid = bp.clone().addScaledVector(u, L / 2);
      const back = u.clone().multiplyScalar(-1).applyAxisAngle(UP, this.readYaw);
      pos = mid.clone().addScaledVector(back, L / 2 + 1.5);
      pos.y = this.hAt(pos.x, pos.z) + this.readUp;
      look = this.readYaw === 0 ? pin3.clone().addScaledVector(UP, 0.05) : mid.clone().addScaledVector(UP, 0.05);
      // (upright, looking further down: the ball's clear of the buttons, and the flag still well in the picture)
      if (tall) look = pos.clone().addScaledVector(back, -Math.min(5.1 * this.readUp, L + 1.5)).setY(pos.y - this.readUp);
      look.y = Math.min(look.y, pos.y - 0.02);
    } else if (this.mode === 'address' && this.plan) {
      // from high up behind him: him at the foot of the picture, where he's aiming two thirds of the way up it, and some of what's past that
      const P = this.plan;
      const toPin = Math.hypot(this.hole.pin.x - b.x, this.hole.pin.y - b.y);
      const span = Math.max(putt ? 5 : 30, P.d * 1.12, Math.min(toPin * 1.05, P.d * 1.75)) * P.zoom;
      const A = fwd3(P.yaw);
      // (turned side on, the whole of its flight lies across the picture: from further off on a narrow one)
      const turned = P.turn || 0;
      const k = (tall ? 1 : 1.1) * (1 + (tall ? 0.8 : 0) * Math.sin(turned) ** 2);
      // (low enough to see how high it flies; drawn further out, it goes up over the top of it)
      const over = THREE.MathUtils.clamp(P.zoom - 0.9, 0, 0.8) * 0.6;
      look = base.clone().addScaledVector(A, span * (tall ? 0.52 : 0.5));
      // (and from off to one side, so its flight is a curve across the picture, not a line up it; straight down the line for a putt)
      const from = A.clone().applyAxisAngle(UP, (putt ? 0 : (tall ? 0.25 : 0.46) * (1 - over)) + turned);
      const [out, high] = [(0.9 - over * 0.4) * span * k, ((tall ? 0.46 : 0.36) + over) * span * k + 2];
      const up = THREE.MathUtils.clamp(Math.atan2(high, out) + (P.tilt || 0), 0.2, 1.5);
      const r = Math.hypot(out, high);
      look.y += (this.hAt(look.x, look.z) - base.y) * 0.5;
      pos = look.clone().addScaledVector(from, -Math.cos(up) * r).addScaledVector(UP, Math.sin(up) * r);
    } else if (this.mode === 'address') {
      this.puttDir = null;
      this.lastBall = null;
      pos = base.clone().addScaledVector(F, camBack).addScaledVector(D, camSide).addScaledVector(UP, camUp);
      const toPin = Math.hypot(this.hole.pin.x - b.x, this.hole.pin.y - b.y);
      look = putt
        ? base.clone().addScaledVector(F, Math.min(toPin * 0.75, tall ? 4.2 : low ? 5.5 : 9)).addScaledVector(UP, -0.2)
        : base.clone().addScaledVector(F, 30).addScaledVector(UP, 0.5);
    } else {
      // Broadcast-style: stay behind the golfer, track the ball up and away.
      pos = base.clone().addScaledVector(F, camBack).addScaledVector(D, camSide).addScaledVector(UP, camUp + (putt ? 0 : 0.15));
      // Track the ball only part-way so the golfer's finish stays in frame.
      const lead = base.clone().addScaledVector(F, putt ? 8 : 30).addScaledVector(UP, 0.5);
      const w = Math.min(1, this.flightT / 0.5) * (putt ? 0.8 : 0.55);
      look = lead.clone().lerp(this.ball.position, w);
    }
    if (this.titleCam && !fb && this.onGolfer) {
      // (drifting round him, slowly)
      const a = Math.sin((this.fixed.t = (this.fixed.t ?? 0) + dt) * 0.12) * 0.22;
      pos.sub(this.fixed.pivot).applyAxisAngle(UP, a).add(this.fixed.pivot);
    }
    if (this.titleCam && !fb && this.mode === 'address') {
      // Title screen: a slow drift round the golfer, from face-on towards down the line.
      this.titleT = (this.titleT || 0) + dt;
      // Low, behind and to the ball side, looking past the golfer down the hole; swings slowly to and fro.
      const a = this._dressing ? -0.25 + Math.sin(this.titleT * 0.35) * 0.6 : -1.15 + Math.sin(this.titleT * 0.09) * 0.35;
      const R = this._dressing ? 4.4 * (this._tight || 1) : window.innerHeight > window.innerWidth ? 6.4 : 4.6; // further back on a phone, so the golfer fits above the menu
      const ctr = base.clone().addScaledVector(D, -this.golfer.standOff).addScaledVector(UP, 0.95);
      const face = this._dressing && this.closeUp && this.golfer.faceAt(new THREE.Vector3());
      pos = ctr.clone().addScaledVector(D, Math.cos(a) * R).addScaledVector(F, Math.sin(a) * R).addScaledVector(UP, -0.4);
      look = ctr.clone().addScaledVector(F, this._dressing ? 0 : 2.5).addScaledVector(UP, -0.05);
      if (face) {
        // (round to the side and a little behind him, and back: hair's seen from everywhere)
        const b = -0.75 + Math.sin(this.titleT * 0.4) * 1.35;
        const near = (0.62 * (this._tight || 1)) / Math.tan((this.camera.fov * Math.PI) / 360);
        pos = face.clone().addScaledVector(D, Math.cos(b) * near).addScaledVector(F, Math.sin(b) * near).addScaledVector(UP, 0.1);
        look = face;
      }
    }
    // The player can drag the camera round: about the ball when chasing it, about the golfer behind him.
    if (!fb && (this.userYaw || this.userPitch) && (this.mode === 'chase' || this.mode === 'flight' || this.mode === 'fixed')) {
      const pivot = this.mode === 'chase' ? this.ball.position.clone() : this.mode === 'fixed' ? this.fixed.pivot.clone() : base.clone().addScaledVector(UP, 1);
      const q = new THREE.Quaternion().setFromAxisAngle(UP, this.userYaw);
      const off = pos.clone().sub(pivot).applyQuaternion(q);
      const r = off.length();
      off.y += this.userPitch * r;
      off.setLength(r);
      pos = pivot.clone().add(off);
      look = pivot.clone().add(look.clone().sub(pivot).applyQuaternion(q));
    }
    // never let the camera end up inside a hill
    const lowCam = this.mode === 'pov' ? 0.12 : this.mode === 'read' ? 0.1 : this.mode === 'fixed' && this.fixed.name === 'cup' ? 0.05 : this.mode === 'fixed' && (this.fixed.name === 'hole' || this.fixed.frame) ? 0.3 : 0.5;
    pos.y = Math.max(pos.y, this.hAt(pos.x, pos.z) + lowCam);
    // (from up high there's a lot of air between you and the hole: so less haze, to see what's down there)
    const clearer = this.plan ? 1 : 0;
    if (this.hazeAt && this.clearer !== clearer) {
      this.clearer = this.clearer < 0 || Math.abs(clearer - this.clearer) < 0.01 ? clearer : this.clearer + (clearer - this.clearer) * Math.min(1, dt * 3.6);
      this.scene.fog.near = this.hazeAt[0] * (1 + 0.8 * this.clearer);
      this.scene.fog.far = this.hazeAt[1] * (1 + 0.35 * this.clearer);
    }
    const kRate = this.titleCam ? (this._dressing ? 3 : 1.5) : this.mode === 'land' ? 5 : this.mode === 'chase' ? 14 : this.mode === 'pov' ? 40 : this.mode === 'fixed' ? 10 : this.mode === 'read' ? 3 : this.mode === 'flight' ? (putt ? 3.2 : 9) : this.plan ? (this.plan.held ? 16 : 3.6) : 6;
    const k = this.snapCamera || fb ? 1 : 1 - Math.exp(-dt * kRate);
    this.snapped = this.snapCamera || (!!fb && !this._flew);
    this._flew = !!fb;
    this.snapCamera = false;
    this.camPos.lerp(pos, k);
    this.camLook.lerp(look, k);
    // (all but there: be there, so the picture can hold still)
    if (this.camPos.distanceToSquared(pos) < 1e-6 && this.camLook.distanceToSquared(look) < 6e-5) {
      this.camPos.copy(pos);
      this.camLook.copy(look);
    }
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    this.sky.position.copy(this.camPos);
    this.backdrop?.follow(this.camPos);
    // (while the course is kept, the wind on it goes by when it was last painted)
    const airT = this.stage.keeping ? this.stage.time : now / 1000;
    this.nowS = now / 1000;
    this.sky.material.uniforms.uTime.value = airT;
    for (const wm of this.waterMats || []) wm.uniforms.uTime.value = airT;
    if (this.ocean) {
      this.ocean.material.uniforms.uTime.value = airT;
      this.ocean.material.uniforms.uWind.value = G.wind?.mph ?? 8;
    }
    this.skylife?.update(this.camPos, airT);
    this.wild?.userData.go(airT);
    if (this.hole?.world) { // (by the sea)
      this.birds ??= new Birds(this.scene);
      if (this.birds.hole !== this.hole) {
        this.birds.hole = this.hole;
        this.birds.reset();
      }
      this.birds.update(Math.min(0.1, dt || 0.016), now / 1000, this.camPos, this.camera.getWorldDirection(this.lookDir ??= new THREE.Vector3()), this.plan ? null : this.seaward, this.ocean?.position.y ?? 0);
    } else if (this.birds) this.birds.mesh.visible = false;
    this.grass?.update(now / 1000, G.wind?.vx || 0, G.wind?.vy || 0);
    this.forest?.update(this.camPos, this.camera.getWorldDirection(this.lookDir ??= new THREE.Vector3()), airT, G.wind?.vx || 0, G.wind?.vy || 0, SUN_DIR);
    // Zoom in a little as the ball flies away.
    let targetFov = this.mode === 'flight' && !putt ? this.baseFov * Math.max(0.55, 1 - this.flightT * 0.25) : this.baseFov;
    if (this.mode === 'pov') targetFov = Math.max(this.baseFov, 72);
    if (this.mode === 'fixed') targetFov = this.fixed.fov ? this.fixed.fov : this.fixed.name === 'cup' ? Math.max(this.baseFov, 74) : this.fixed.name === 'hole' ? this.baseFov * 0.8 : this.fixed.frame ? (G.shot?.phase === 'flight' || !G.shot ? this.baseFov * 0.72 : Math.min(this.baseFov * 1.1, Math.max(this.baseFov * 0.56, this.fixed.fitFov || 0))) : this.baseFov; // (easing in once it's down, as far as keeps ball and flag in)
    if (this.mode === 'read') targetFov = this.baseFov * 0.85;
    if (this.rimmed && this.mode === 'flight' && putt) this.camera.fov = targetFov = this.snapped ? this.rimFov : this.camera.fov + (this.rimFov - this.camera.fov) * Math.min(1, dt * 6);
    if (fb) targetFov = this.portrait ? 62 : 48;
    if (this._title && (fb || this.onGolfer) && this.snapped) this.camera.fov = targetFov; // (cuts, not zooms)
    // in the cup the flagstick would be right in your face; reading, the golfer steps away
    // (and with the camera right beside it, it'd be a post across the picture)
    const cupCam = (this.mode === 'fixed' && this.fixed.name === 'cup') || Math.hypot(this.camPos.x - this.hole.pin.x, this.camPos.z - this.hole.pin.y) < 0.7;
    // pulled (for a putt), or out of the way of the camera down in the cup
    if (this.stick) this.stick.visible = this.flag.visible = this.ferrule.visible = !cupCam && !G.pinOut && !G.tap && !this.golfer.mood?.A.cup;
    const here = this.mode !== 'read';
    // (darker turf round the golfer's feet, in the ground and grass shaders: none while they're away)
    SURF.uContact.value.set(this.golfer.root.position.x, this.golfer.root.position.z, here && this.golfer.shown ? 0.26 : 0); // (nor before he's arrived)
    if (here && this.golfer.shown) this.golfer.soles(SURF.uSole.value, SURF.uSoleOn.value);
    else SURF.uSoleOn.value.set(0, 0);
    // from inside the ball you don't see the ball
    this.ball.visible = !(this.mode === 'pov' && G.state === 'moving') && !this.hideBall;
    this.updateGhosts(dt);
    // Landing camera: wide while the ball drops in, then zoom in on it once it's down.
    if (this.mode === 'land') targetFov = G.state === 'moving' && G.shot?.phase === 'flight' ? this.baseFov : this.baseFov * 0.6;
    if (this.snapCamera === false && this.mode === 'land' && this.landT < 0.05) this.camera.fov = targetFov;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 3);
    if (Math.abs(targetFov - this.camera.fov) < 0.01) this.camera.fov = targetFov;
    this.glide(dt);
    this.camera.updateProjectionMatrix();
    // out of the picture, with room to spare for his shadow, he costs nothing
    this.camera.updateMatrixWorld();
    this._view ??= new THREE.Frustum();
    this._view.setFromProjectionMatrix((this._viewM ??= new THREE.Matrix4()).multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
    (this._around ??= new THREE.Sphere()).set(gp, 7);
    this.golfer.root.visible = here && (this.onGolfer || this._view.intersectsSphere(this._around));
    if (this.golfer.root.visible && !posed) this.golfer.pose(swing);
    if (this.confab && this.golfer.root.visible && !posed) this.confab.faces(dt);
    if (out) {
      this.golfer.fingertips(this.tee.position);
      if (sets) this.ball.position.copy(this.tee.position).y += BALL_R;
    }
    if (M?.A.ball && M.t >= M.A.grab) this.golfer.fingertips(this.ball.position); // (out of the hole, and in his hand)
    this.golfer.chinUp(this._dressing && this.titleCam ? (this.closeUp ? 1 : 0.55) : 0, dt);
    this.golfer.detail(this.camera);
    this.minderCaddie(dt, G);

    // Keep the ball at least ~3 px on screen so it can be followed.
    const dcam = this.camera.position.distanceTo(this.ball.position);
    const pxPerUnit = window.innerHeight / (2 * dcam * Math.tan((this.camera.fov * Math.PI) / 360));
    const minPx = G.club?.putter ? 1.6 : this.mode === 'land' ? 4 : 3;
    this.ball.scale.setScalar(Math.max(1, minPx / (2 * BALL_R * pxPerUnit)));


    // Reading the green: the dots, while you're down there looking; and the spot he'd aim at, which stays till you've hit it.
    if (this.slope) {
      // (only while you're lining one up yourself: never when it's your partner's putt, in a cutscene, a replay, a tap-in or behind the menu)
      const film = this._title || this.guest || this.onGolfer || !!fb || !!G.tap || !!G.replay;
      const sl = this.slope;
      const on = !!sl.read && G.club.putter && G.state === 'aim' && !film;
      if (film) sl.alpha = sl.mark = 0;
      sl.alpha += ((on && this.mode === 'read' ? 1 : 0) - sl.alpha) * Math.min(1, dt * (this.mode === 'read' ? 3 : 1.6));
      sl.mark += ((on ? 0.95 : 0) - sl.mark) * Math.min(1, dt * 5);
      sl.mesh.visible = sl.alpha > 0.01 || sl.mark > 0.01;
      const size = this.mode === 'read' ? 0.065 : 0.08;
      sl.mat.uniforms.uSize.value = size;
      sl.mat.uniforms.uScale.value = (this.stage.h || this.renderer.domElement.height) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
      if (sl.mesh.visible) this.flowSlope(dt, size * 0.5);
    }

    // The flag's cloth blows in the wind (only while it's there to be seen).
    if (this.cloth && this.flag.visible) {
      const far = this.camera.position.distanceToSquared(this.flag.position) > (LITE.on ? 25 * 25 : 70 * 70);
      this.cloth.update(Math.min(dt, 0.1), G.wind.vx, G.wind.vy, far);
    }
  }

  /**
   * Get the course ready to be drawn, without freezing the page: its trees in, and the graphics card's programs
   * for everything in it built side by side. Nothing's drawn until then. whenReady: the course and the golfer.
   */
  async prepare() {
    this.prepared = false;
    this.whenReady = Promise.all([(async () => {
      await this.whenTrees;
      await this.stage.ready();
      this.prepared = true;
      this.placeLight();
      // then, in the background, the same again for the water's mirror picture (its colours are stored another way)
      this.settled = true;
      const turn = this.holding;
      await this.readyMirror();
      if (turn === this.holding) this.mirrorReady = true;
      this.warmClubs();
      this.touchAll();
    })(), this.golfer.whenIn]);
    return this.whenReady;
  }

  /** Something that comes along later: everything it's drawn with, for the picture itself and then for the water's mirror. */
  async getReady(root) {
    await this.whenReady;
    await this.stage.ready(root);
    await this.readyMirror(root);
  }

  /** The same for his reflection in the water, which he's left out of until it's done. */
  async mirrorGolfer(root) {
    await this.whenReady;
    if (!this.refl.scale) return void (this.inMirror = root);
    await this.stage.ready(this.golfer.root, this.refl.rt);
    this.inMirror = root;
  }

  /**
   * The graphics card leaves the last of the work on each program until the first time it's used: a twentieth of a
   * second or more apiece on a slow one, and a cut to a new view can want a dozen. So each is touched in good time,
   * one by one, while nothing much is going on.
   */
  async touchAll() {
    if (this.touched) return;
    this.touched = new WeakSet();
    let show = null;
    for (;;) {
      const busy = this.busy || document.hidden;
      const p = busy ? null : this.renderer.info.programs.find((q) => !this.touched.has(q) && q.isReady());
      if (p) {
        this.touched.add(p);
        const t = performance.now();
        p.getUniforms();
        p.getAttributes();
        if (performance.now() - t < 4) continue; // (it was done already)
        this.judgeFrom = Math.max(this.judgeFrom || 0, performance.now() + 700); // (no fair test of its speed)
      }
      else if (!busy && this.refl.scale > 0 && this.waterBodies?.length && this.inMirror && this.golfer.shown && this.rehearsed !== this.golfer.m?.body) {
        show ??= this.rehearse();
        this.judgeFrom = Math.max(this.judgeFrom || 0, performance.now() + 700);
        if (show.next().done) {
          this.rehearsed = this.golfer.m.body;
          show = null;
        }
        await new Promise((ok) => setTimeout(ok, 60));
        continue;
      }
      await new Promise((ok) => setTimeout(ok, p ? (this._title ? 60 : 350) : 1000));
    }
  }

  /**
   * …and the card itself does the last of its own share at the first real drawing: so each thing on the course is
   * drawn once, unseen, into the water's mirror picture (where a first look at a pond wants everything at once).
   */
  *rehearse() {
    const S = this.scene;
    const r = this.renderer;
    for (const one of [...S.children, ...this.golfer.meshes()]) {
      if (one.isLight || !one.parent || !one.visible || one === this.golfer.root || one === this.stage.back) continue;
      const his = one.parent !== S;
      const off = [...S.children.filter((o) => !o.isLight && o.visible && o !== (his ? this.golfer.root : one)), ...(his ? this.golfer.meshes().filter((o) => o.visible && o !== one) : [])];
      const loose = [];
      one.traverse((o) => o.frustumCulled && loose.push(o));
      for (const o of off) o.visible = false;
      for (const o of loose) o.frustumCulled = false;
      const auto = r.shadowMap.autoUpdate;
      r.shadowMap.autoUpdate = false;
      r.setRenderTarget(this.refl.rt);
      r.render(S, this.camera);
      r.setRenderTarget(null);
      r.shadowMap.autoUpdate = auto;
      for (const o of loose) o.frustumCulled = true;
      for (const o of off) o.visible = true;
      yield one;
    }
    this.refl.of = null; // (its picture's to be drawn afresh)
  }

  /** The other clubs, a bit at a time between frames once he's standing there. */
  async warmClubs() {
    if (this.clubsWarm) return;
    this.clubsWarm = true;
    const rest = () => new Promise((ok) => setTimeout(ok, 120));
    try {
      await this.golfer.whenIn;
      await rest();
      await warmClubs(rest);
      await this.golfer.warmClubs(CLUBS, (all) => this.stage.ready(all), rest);
      // (the marks a shot leaves, and the birds)
      await rest();
      this.birds ??= new Birds(this.scene);
      const bits = (this.bits = this.fx.samples());
      for (const [i, m] of markSkins().entries()) {
        const g = new THREE.PlaneGeometry();
        g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(16).fill(1), 4 - i));
        bits.add(new THREE.Mesh(g, m));
      }
      await this.getReady(bits);
      await this.getReady(this.birds.mesh);
      await warmStrike();
      await this.fx.firstShadow(this.scene);
    } catch (e) {
      console.warn('clubs not made ready', e); // (they're made as they're picked instead)
    }
  }

  render() {
    if (!this.prepared) return;
    this.camera.updateMatrixWorld();
    FLAG_SUN.value.copy(SUN_DIR).transformDirection(this.camera.matrixWorldInverse);
    FOG_SUN.x = SUN_DIR.x;
    FOG_SUN.y = SUN_DIR.y;
    FOG_SUN.z = SUN_DIR.z;
    setTreeSun(SUN_DIR);
    this.site?.userData.light(this.renderer, SUN_DIR, 0.62 * Math.min(1, this.sun.intensity / (this.sun.intensity + this.hemi.intensity * 0.6)), { dusk: 1, morning: 0.3 }[this.timeKey] || 0);
    const S = this.stage;
    const look = `${this.timeKey}|${this.stick?.visible}|${this.forest?.plants?.length}|${this.hole?.index}`;
    if (look !== this._look) {
      this._look = look;
      S.forget();
    }
    S.draw({
      movers: this.movers(),
      around: this.around(),
      loose: [this.birds?.mesh, this.slope?.mesh],
      brisk: this.onGolfer && this.trail.visible,
      keepable: this.keepable && (!this.trail.visible || this.onGolfer) && !this.ghosts?.length && !this.fx.moving.some((o) => o.visible && o.count !== 0),
      freshen: this.freshen,
      mirror: () => {
        if (this.refl.scale > 0 && this.mirrorReady) this.renderReflection();
        else for (const b of this.waterBodies || []) b.mat.uniforms.uReflOn.value = 0;
      },
      now: this.nowS,
    });
    this.work = (this.work || 0) * 0.92 + (performance.now() - this.workFrom) * 0.08; // (ms a frame the processor's busy)
    this.keepFrameRate();
  }

  /**
   * The sun's shadow picture covers only the few yards round the golfer, so only what stands there goes in it: boulders, the
   * flag and its stick are left out of it unless he's beside them.
   */
  castNear(at) {
    if (this._nearFor && Math.hypot(at.x - this._nearFor.x, at.z - this._nearFor.z) < 0.5 && this._nearHole === this.hole) return;
    this._nearFor = { x: at.x, z: at.z };
    this._nearHole = this.hole;
    const by = !!this.rockSpots?.some((r) => Math.hypot(r.x - at.x, r.z - at.z) < 9 + r.r * 2);
    for (const im of this.rocks || []) im.castShadow = by;
    const pin = Math.hypot(this.hole.pin.x - at.x, this.hole.pin.y - at.z) < 12;
    this.stick?.traverse((o) => (o.castShadow = pin));
    if (this.flag) this.flag.castShadow = pin;
  }

  /**
   * Somewhere for the caddie to stand for this shot: behind you and well off to the side, never up ahead, and never on a green (he waits at the
   * edge of it). You'll see him there when the camera's round in front of you, and not when you're at the ball. Nowhere good: he's out of the picture.
   */
  standCaddie(G) {
    const c = this.caddie;
    if (!c.mid || !c.wanted || !this.hole || !this.addressBall) return void (c.placed = c.group.visible = false);
    const B = this.addressBall;
    const f = fwd3(G.aim);
    const r = right3(G.aim);
    const { hole } = this;
    const putt = courseAt(hole, B.x, B.z) === 'green';
    const spots = [];
    if (!putt) spots.push([-6.2, -4.4], [-5.4, -5.6], [-7.5, -3.6], [-6.4, 4.6], [-8, 3.8], [-9, -5], [-4.6, -7], [-10, 3]);
    else
      for (const turn of [0.55, -0.55, 0.15, -0.15, 0.9, -0.9, 1.25, -1.25]) {
        // (straight out from behind the ball until he's off the green, and a step or two more)
        const [a, s] = [-Math.cos(turn), Math.sin(turn)];
        for (let d = 4; d < 34; d += 0.7) {
          if (['green', 'fringe'].includes(courseAt(hole, B.x + (f.x * a + r.x * s) * d, B.z + (f.z * a + r.z * s) * d))) continue;
          spots.push([a * (d + 1.6), s * (d + 1.6), d]);
          break;
        }
      }
    if (putt) spots.sort((p, q) => p[2] - q[2]);
    const bits = this.teeBits.group.visible ? this.teeBits.group.children.filter((o) => o.visible).map((o) => o.position) : [];
    for (const [a, s] of spots) {
      const x = B.x + f.x * a + r.x * s;
      const z = B.z + f.z * a + r.z * s;
      const on = courseAt(hole, x, z);
      if (on === 'water' || on === 'bunker' || on === 'green') continue;
      const y = this.surfaceAt(x, z);
      if (Math.abs(y - this.surfaceAt(x + 0.5, z)) + Math.abs(y - this.surfaceAt(x, z + 0.5)) > 0.34 || Math.abs(y - B.y) > 2.4) continue;
      if (bits.some((q) => Math.hypot(q.x - x, q.z - z) < 1)) continue;
      if (this.rockSpots?.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 0.8) || this.treeData?.some((q) => Math.hypot(q.x - x, q.y - z) < 1.6)) continue;
      c.put(x, z, { x: B.x + f.x * 2, z: B.z + f.z * 2 });
      c.placed = c.group.visible = true;
      c.lay(SUN_DIR);
      return;
    }
    c.placed = c.group.visible = false;
  }

  /** Talk it over with him: see confab.js. target: where he says to hit it (course yards). False if he can't, here. */
  startConfab(G, target, short = false) {
    const c = this.caddie;
    const go = this.golfer;
    if (!c.ready || !c.drawn || !c.mid || !c.wanted || !go.shown || !go.m?.grip || !go.moves || this.mode !== 'address' || this.plan || !this.addressBall || this.guest) return false;
    c.stale = false;
    this.sunWay = SUN_DIR;
    const F = fwd3(G.aim);
    const to = new THREE.Vector3(target.x, this.hAt(target.x, target.y), target.y);
    c.placed = c.group.visible = true;
    const T = new Confab(this, { F, D: right3(G.aim), putt: !!G.club?.putter, short, target: to });
    if (!T.ok) return void this.standCaddie(G);
    this.confab = T;
    return true;
  }
  endConfab() {
    const T = this.confab;
    if (!T) return;
    this.confab = null;
    if (this.onGolfer) (this.mode = 'address'), (this.snapCamera = true);
    this.frameGolfer();
    T.end();
  }

  /** …and minding him from there: out of the way when the camera's nearly in him, his eyes on the ball while it's moving. */
  minderCaddie(dt, G) {
    const c = this.caddie;
    if (!c.ready) return;
    if (c.stale && this.addressBall) {
      c.stale = false;
      this.standCaddie(G);
    }
    if (!c.spot) return;
    const p = this.camera.position;
    const show = c.drawn && !!c.wanted && !!c.placed && !this.flyby && !this.hideCaddie && Math.hypot(p.x - c.spot.x, p.z - c.spot.z) > 1.6;
    c.group.visible = show && this._view.intersectsSphere((this._by ??= new THREE.Sphere()).set(c.group.position, 3));
    if (c.shade) c.shade.m.visible = show;
    if (c.group.visible) c.tick(dt, this.camera, c.eyesOn || (G.state === 'moving' ? this.ball.position : null));
  }

  /** What's drawn anew every frame, even while the course behind is kept. */
  movers() {
    const m = [this.golfer.root, ...(this.caddie.on ? [this.caddie.group] : []), this.ball, this.ballShadow, this.tee, this.slope?.mesh];
    if (this.flagNear()) m.push(this.flag);
    if (this.gallery.group.visible && this.gallery.round.length) m.push(this.gallery.folk.group);
    return m;
  }

  /** Is the flag close enough for its flutter to matter? (Further off, it's part of the background.) */
  flagNear() {
    return this.flag?.visible && this.camera.position.distanceToSquared(this.flag.position) < 28 * 28;
  }

  /** Points round everything in movers() and the golfer's shadow: the box to draw anew (see stage.js). */
  around() {
    const P = (this._points ??= []);
    P.length = 0;
    const put = (x, y, z, r) => P.push({ x, y, z, r });
    const b = this.ball.position;
    if (!this.onGolfer) put(b.x, b.y, b.z, 0.22);
    const g = this.golfer;
    if (g.root.visible && g.shown) {
      const gy = Math.min(this._ground?.y ?? g.root.position.y, b.y) - 0.1;
      for (const [o, r] of g.reach()) {
        const p = (this._p ??= new THREE.Vector3()).setFromMatrixPosition(o.matrixWorld);
        put(p.x, p.y, p.z, r);
        // …and where its shadow lands
        const k = Math.max(0, p.y - gy) / SUN_DIR.y;
        put(p.x - SUN_DIR.x * k, gy + 0.05, p.z - SUN_DIR.z * k, r * 1.3);
      }
    }
    this.caddie.around(put);
    if (this.flagNear()) put(this.flag.position.x, this.flag.position.y - 0.2, this.flag.position.z, 0.75);
    if (this.gallery.group.visible) for (const q of this.gallery.round) P.push(q);
    return P;
  }

  /**
   * The world mirrored in the water: drawn from a camera below the surface (as far below as this one is
   * above), into a small picture the water shader looks up. Only when water is in view and near enough to
   * matter; ponds at another level from the nearest one keep the plain sky-and-trees guess.
   */
  renderReflection() {
    const bodies = this.waterBodies;
    const R = this.refl;
    if (!bodies?.length) return;
    const cam = this.camera;
    cam.updateMatrixWorld();
    R.frustum.setFromProjectionMatrix(R.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    let best = null;
    let bd = Infinity;
    for (const b of bodies) {
      b.seen = R.frustum.intersectsSphere(b.sphere);
      if (!b.seen) continue;
      const d = Math.max(0, cam.position.distanceTo(b.sphere.center) - b.sphere.radius);
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    const L = best?.level;
    const on = best && bd < 450 && cam.position.y > L + 0.05;
    for (const b of bodies) b.mat.uniforms.uReflOn.value = on && b.seen && Math.abs(b.level - L) < 0.35 ? 1 : 0;
    if (!on) return;
    const r = this.renderer;
    // While the camera glides along, every other frame can use the last mirror picture (the water looks it up from
    // where it was taken, so it stays in place); not after a cut, or with another pond in view.
    if (this.level !== 'high' && this.level !== 'ultra' && this.stage.mode === 'live' && R.of === best && !R.again && R.from.distanceToSquared(cam.position) < 4 && Math.abs(R.turn.dot(cam.quaternion)) > 0.9995 && R.fov === cam.fov) {
      R.again = true;
      return;
    }
    R.again = false;
    R.of = best;
    R.fov = cam.fov;
    (R.from ??= new THREE.Vector3()).copy(cam.position);
    (R.turn ??= new THREE.Quaternion()).copy(cam.quaternion);
    r.getDrawingBufferSize(R.size);
    const w = Math.max(64, Math.round(R.size.x * R.scale));
    const h = Math.max(64, Math.round(R.size.y * R.scale));
    if (R.rt.width !== w || R.rt.height !== h) R.rt.setSize(w, h);
    // the camera mirrored in the water's plane
    const vc = R.cam;
    vc.position.set(cam.position.x, 2 * L - cam.position.y, cam.position.z);
    cam.getWorldDirection(R.t).add(cam.position);
    R.t.y = 2 * L - R.t.y;
    vc.up.set(0, 1, 0).applyQuaternion(cam.quaternion);
    vc.up.y = -vc.up.y;
    vc.lookAt(R.t);
    vc.updateMatrixWorld();
    vc.projectionMatrix.copy(cam.projectionMatrix);
    REFL.uReflMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(vc.projectionMatrix).multiply(vc.matrixWorldInverse);
    // the near plane tilted to lie on the water, so nothing below the surface gets into the picture
    R.plane.setFromNormalAndCoplanarPoint(R.v.set(0, 1, 0), R.t.set(0, L, 0)).applyMatrix4(vc.matrixWorldInverse);
    const c = R.clip.set(R.plane.normal.x, R.plane.normal.y, R.plane.normal.z, R.plane.constant);
    const P = vc.projectionMatrix.elements;
    R.q.set((Math.sign(c.x) + P[8]) / P[0], (Math.sign(c.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]);
    c.multiplyScalar(2 / c.dot(R.q));
    P[2] = c.x;
    P[6] = c.y;
    P[10] = c.z + 1;
    P[14] = c.w;
    // what the water needn't show: itself, the grass blades (too fine to see), decals on the ground
    const hide = [...bodies.map((b) => b.mesh), this.grass?.mesh, this.slope?.mesh, this.ballShadow, this.inMirror === this.golfer.m?.body ? null : this.golfer.root].filter((o) => o?.visible);
    for (const o of hide) o.visible = false;
    const prev = r.getRenderTarget();
    r.shadowMap.autoUpdate = false; // (the sun's shadows were drawn for this frame already)
    r.setRenderTarget(R.rt);
    r.clear();
    r.render(this.scene, vc);
    r.setRenderTarget(prev);
    r.shadowMap.autoUpdate = true;
    for (const o of hide) o.visible = true;
  }

  /**
   * Holds the frame rate: when frames come slower than about 55 a second, the moving picture is drawn at a lower
   * resolution (as much lower as the slowness asks for), then, at the least a level allows, a level down. When
   * there's room again it steps back up, though not straight back to what was just too slow.
   */
  keepFrameRate() {
    const now = performance.now();
    const gap = now - (this.lastFrameAt ?? now);
    this.lastFrameAt = now;
    if (gap <= 0 || gap > 2500 || document.hidden) return; // the first frame, or a pause
    // (things still arriving: a fair test only once they're in)
    if (this.loaded !== this.hole || !this.golfer.shown || !this.mirrorReady) {
      this.loaded = this.hole;
      this.judgeFrom = now + 1800;
    }
    if (now < this.judgeFrom) return;
    this.fps = this.fps ? this.fps + (1000 / gap - this.fps) * 0.08 : 1000 / gap;
    const S = this.stage;
    // (still and moving frames cost quite different amounts, so each is judged by its own; a frame or two after
    // a change is left out)
    const T = (this.timing ??= { mode: '', skip: 0, n: 0, sum: 0, worst: 0 });
    if (T.mode !== S.mode) Object.assign(T, { mode: S.mode, skip: 3, n: 0, sum: 0, worst: 0 });
    if (gap > 400 && T.n > 0 && this.fps > 12) return; // (one long hitch among quick frames: something loading)
    if (T.skip-- > 0) return;
    T.n++;
    T.sum += gap;
    T.worst = Math.max(T.worst, gap);
    if (T.sum < 700 || T.n < 4) return;
    const mean = (T.sum - T.worst) / (T.n - 1); // (one hitch isn't a slow computer)
    Object.assign(T, { skip: 0, n: 0, sum: 0, worst: 0 });
    this.pace(mean, now);
  }

  /** A stretch of frames averaged ms apart: is that quick enough for what's being drawn? */
  pace(ms, now) {
    const S = this.stage;
    const L = this.spec();
    const kept = S.mode === 'kept';
    const share = 'moving';
    // (when most of the time goes on working out what to draw, drawing it smaller wouldn't help)
    const least = this.work > ms * 0.55 ? Math.max(L.least, 0.72) : L.least;
    const cap = (this.capped ??= {});
    if (cap[share] && now > cap[share].until) cap[share] = null;
    if (ms > 18.6) {
      this.roomFor = 0;
      // (still, all there is to spare is how often the wind moves the trees)
      if (kept && S.strips < 24 && ms < 40) S.strips = Math.ceil(S.strips * 1.5);
      else if (!kept && S[share] > least + 0.01) {
        // (a picture's cost goes by its area; aim a little under the time there is)
        const to = Math.max(least, S[share] * Math.min(0.94, Math.max(0.6, Math.sqrt(16 / ms))));
        cap[share] = { at: S[share], until: now + 45000 };
        S[share] = to;
        this.remember();
      } else if (ms > 23 && this.graphics === 'auto') {
        const next = slower(this.level);
        if (next && (next !== 'basic' || this.chip.kind === 'none' || ms > 45)) {
          this.levelBan = { level: this.level, until: now + 120000 };
          this.applyLevel(next);
        }
      }
    } else if (ms < 17.4) {
      if (kept && S.strips > L.strips && this.roomFor > 6) S.strips = Math.max(L.strips, S.strips - 2);
      this.roomFor = (this.roomFor || 0) + 1;
      if (!kept && S[share] < 1 && this.roomFor >= 5) {
        const to = Math.min(1, S[share] + 0.08);
        if (!cap[share] || to < cap[share].at - 0.02) {
          S[share] = to;
          this.roomFor = 0;
          this.remember();
        }
      } else if (S.moving >= 1 && this.roomFor >= 14 && this.graphics === 'auto' && ORDER.includes(this.level)) {
        const up = ORDER[ORDER.indexOf(this.level) + 1];
        const banned = this.levelBan && this.levelBan.level === up && now < this.levelBan.until;
        // (High keeps no background, so only a chip that's up to it goes there)
        if (up && !banned && !(up === 'high' && this.chip.kind === 'basic')) this.applyLevel(up);
        this.roomFor = 0;
      }
    }
  }

  /** Note what this computer can manage, for next time. */
  remember() {
    if (this.graphics !== 'auto') return;
    try {
      localStorage.setItem('pureSwing.pace', JSON.stringify({ chip: this.chip.name, level: this.level, moving: +this.stage.moving.toFixed(2) }));
    } catch {
      /* no storage: it's worked out afresh each time */
    }
  }

  /** The player's graphics setting: 'auto' (follows the device and frame rate) or a fixed level. */
  setGraphics(setting) {
    this.graphics = setting in LEVELS ? setting : 'auto';
    this.levelBan = null;
    let known = null;
    try {
      known = JSON.parse(localStorage.getItem('pureSwing.pace'));
    } catch {
      /* nothing kept from last time */
    }
    const auto = this.graphics === 'auto';
    if (auto && known?.chip === this.chip.name && known.level in LEVELS) {
      this.applyLevel(known.level);
      this.stage.moving = Math.min(1, Math.max(this.spec().least, +known.moving || 1));
    } else this.applyLevel(auto ? guessLevel(this.chip) : this.graphics);
    this.remember();
  }

  /** What's being drawn with just now: the level, and whatever's been set by hand over it. */
  spec() {
    return (this.specNow ??= tuned(this.level || 'high', this.vis));
  }
  /** Set by hand: { id: 0 to 100 } (see visuals.js). */
  tune(vis) {
    this.vis = vis;
    this.specNow = null;
    if (this.level) this.applyLevel(this.level);
    if (this.grass && this.hole && this.grass.density) {
      const b = this.ball.position;
      if (this.patch?.visible) this.paintPatch(b.x, b.z);
      this.grass.mesh.visible = true;
    }
  }

  /** Put a quality level into effect now. */
  applyLevel(key) {
    if (!LEVELS[key]) return;
    const L = (this.specNow = tuned(key, this.vis));
    this.level = key;
    this.gallery.level = key;
    this.gallery.cap = { ultra: 1, high: 1, medium: 1, low: 0.7, basic: 0.45, phone: 0.45 }[key] ?? 0.8;
    this.gallery.resize();
    if (setLite(L.lite, this.scene) && this.prepared) this.stage.ready();
    this.golfer.simple(LITE.on || L.golfer < 0.2);
    this.golfer.real(L.golfer);
    this.gallery.near3d = L.people;
    this.gallery.look = 0;
    this.renderer.setPixelRatio(L.fixed ? L.ratio : Math.min(window.devicePixelRatio || 1, L.ratio));
    const S = this.stage;
    S.samples = L.samples;
    S.keep = L.keep;
    S.strips = L.strips;
    S.rest = L.rest;
    S.bloom = L.bloom ? BLOOM : null;
    S.moving = this.graphics === 'auto' || L.lite ? L.first || 1 : 1; // (then up or down to suit, see pace)
    S.forget();
    this.capped = {};
    this.roomFor = 0;
    this.refl.scale = L.refl;
    this.skyAmount = L.sky;
    this.skylife?.level(L.sky);
    if (this.wild) this.wild.visible = L.sky > 0;
    const sh = this.sun.shadow;
    if (sh.mapSize.x !== L.shadow) {
      sh.mapSize.set(L.shadow, L.shadow);
      sh.map?.dispose();
      sh.map = null;
    }
    if (this.grass) {
      this.grass.density = L.grass;
      if (!L.grass) this.grass.mesh.visible = false;
    }
    if (this.treeKit) {
      this.treeKit.near = this.treeKit.far.uniforms.uNear.value = L.trees;
      this.forest?.refresh?.();
    }
    this.onLevel?.(key);
  }

  /** Sit the cup and flagstick on the ground as drawn right now (the patch, or the coarser ground). */
  seatCup() {
    if (!this.cup || !this.hole) return;
    const { x, y } = this.hole.pin;
    const inPatch = this.patchSurf?.(x, y);
    const gy = inPatch != null ? inPatch - 0.004 : this.surfaceAt(x, y);
    const dy = gy - this.cup.position.y;
    for (const o of [this.cup, this.stick, this.flag]) o.position.y += dy;
  }

  /** The height of the ground as drawn (the detailed patch round the ball, else the main ground). */
  surfaceAt(x, y) {
    return this.patchSurf?.(x, y) ?? this.groundSurf?.(x, y) ?? this.hAt(x, y);
  }

  /** Where a place is on the screen: { x, y } in pixels, or null if it's not in the picture. */
  onScreen(at) {
    const p = at.clone().project(this.camera);
    if (p.z > 1 || Math.abs(p.x) > 0.95 || Math.abs(p.y) > 0.95) return null;
    return { x: ((p.x + 1) / 2) * window.innerWidth, y: ((1 - p.y) / 2) * window.innerHeight };
  }

  /** Which way the camera faces, as a map heading (0 = up the map, clockwise). */
  viewHeading() {
    const d = this.camera.getWorldDirection(this.headDir ??= new THREE.Vector3());
    return Math.atan2(d.x, -d.z);
  }
}
