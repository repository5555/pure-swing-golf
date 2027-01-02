// Realistic trees. EZ-Tree (src/eztree.js) grows a dozen tree types once — oaks (one big and spreading),
// ashes and aspens, two pines and a spruce, and two bushes — with real bark and leaf-card textures. Every tree on a hole is one of
// those, turned, sized and tinted. To stay fast on phones:
//  • only the trees near the camera are drawn in full 3D (all copies of a type in one draw call);
//  • every tree further off is a flat picture of the same tree type, made once at load, turned to face
//    the camera (two triangles each, one draw call for the whole forest);
//  • which trees count as near is only re-worked out when the camera has moved a few yards.
// Leaves sway with the wind. Trees cast no real-time shadows (the shadow map only covers the golfer).
import * as THREE from 'three';
import { Tree } from './eztree.js';
import { floraOf } from './plants.js';
import { LITE } from './lite.js';

const NEAR = 45; // yards: closer than this a tree is drawn in 3D (further, the picture looks the same)
const REBUCKET = 4; // yards the camera moves before near/far is worked out again

// Tree types: which EZ-Tree preset, its leaf and bark textures, and how much fuller than the preset to
// grow the crown (more leaf cards, and bigger: [count, size]). Pines, broadleaf trees and bushes are
// chosen separately (the course data says which each tree is). `tune` reshapes a preset into a tree of
// its own (a new seed grows a new tree from the same recipe).
const TYPES = [
  { preset: 'Oak Medium', leaf: 'oak', bark: 'oak', kind: 'broad', full: [1.6, 1.35] },
  { preset: 'Oak Large', leaf: 'oak', bark: 'oak', kind: 'broad', full: [1.6, 1.3] },
  { preset: 'Ash Medium', leaf: 'ash', bark: 'oak', kind: 'broad', full: [1.6, 1.35] },
  { preset: 'Ash Large', leaf: 'ash', bark: 'oak', kind: 'broad', full: [1.6, 1.35] },
  // the aspen leaf photo is autumn gold; tinted, it reads as a summer green (kept deep, so it doesn't
  // stand out lime against the darker trees)
  { preset: 'Aspen Medium', leaf: 'aspen', bark: 'birch', kind: 'broad', tint: 0x6a9448, full: [1.6, 1.3] },
  { preset: 'Aspen Large', leaf: 'aspen', bark: 'birch', kind: 'broad', tint: 0x668f46, full: [1.6, 1.3] },
  { preset: 'Pine Medium', leaf: 'pine', bark: 'pine', kind: 'pine', full: [1.7, 1.3] },
  { preset: 'Pine Large', leaf: 'pine', bark: 'pine', kind: 'pine', full: [1.7, 1.3] },
  // a big spreading parkland oak: short trunk, wide low limbs, deep green
  {
    preset: 'Oak Large', leaf: 'oak', bark: 'oak', kind: 'broad', tint: 0xb4c890, full: [1.45, 1.4],
    tune: (o) => {
      o.seed = 9187;
      o.branch.angle[1] = 62;
      o.branch.length[0] = 46;
      o.branch.length[1] = 31;
      o.branch.start[1] = 0.36;
      o.branch.children[0] = 10;
    },
  },
  // a spruce: a narrow dark spire, its boughs drooping
  {
    preset: 'Pine Large', leaf: 'pine', bark: 'pine', kind: 'pine', tint: 0x9bb8a6, full: [1.9, 1.35],
    tune: (o) => {
      o.seed = 7713;
      o.branch.gnarliness[0] = 0; // dead straight
      o.branch.angle[1] = 118;
      o.branch.length[1] = 21;
      o.branch.children[0] = 104;
      o.branch.start[1] = 0.14;
    },
  },
  // a Douglas fir: very tall, its lower trunk bare, its boughs level and dark
  {
    preset: 'Pine Large', leaf: 'pine', bark: 'pine', kind: 'pine', tint: 0x7f9c80, full: [1.75, 1.4],
    tune: (o) => {
      o.seed = 3391;
      o.branch.gnarliness[0] = 0.01;
      o.branch.angle[1] = 92;
      o.branch.length[1] = 18;
      o.branch.children[0] = 74;
      o.branch.start[1] = 0.34;
    },
  },
  // a cedar: broad at the foot, soft and yellower
  {
    preset: 'Pine Medium', leaf: 'pine', bark: 'pine', kind: 'pine', tint: 0x8b996c, full: [1.9, 1.5],
    tune: (o) => {
      o.seed = 5120;
      o.branch.gnarliness[0] = 0;
      o.branch.angle[1] = 108;
      o.branch.length[1] = 26;
      o.branch.children[0] = 88;
      o.branch.start[1] = 0.08;
    },
  },
  // a maple: a round, close crown, the darkest of them
  {
    preset: 'Ash Medium', leaf: 'oak', bark: 'oak', kind: 'broad', tint: 0x8fae74, full: [1.7, 1.5],
    tune: (o) => {
      o.seed = 6204;
      o.branch.angle[1] = 48;
      o.branch.start[1] = 0.3;
      o.branch.children[0] = 9;
    },
  },
  { preset: 'Bush 1', leaf: 'ash', bark: 'oak', kind: 'bush', full: [1.3, 1.2] },
  { preset: 'Bush 2', leaf: 'oak', bark: 'oak', kind: 'bush', tint: 0xc4d6a0, full: [1.6, 1.25] },
];
const pool = (types, kind) => types.map((t, i) => i).filter((i) => types[i].kind === kind);

const ATLAS_COLS = 6;
const cellSize = () => (LITE.on ? 256 : 512);
const VIEWS_OF = 2; // (each tree's picture is taken from this many sides)

const shared = { fill: { value: 0.28 }, time: { value: 0 }, wind: { value: new THREE.Vector2(0.2, 0.1) }, sun: { value: new THREE.Vector3(0, 1, 0) } };

/** Where the sun is (a unit vector toward it): the leaves glow when it's behind them. */
export function setTreeSun(dir) {
  shared.sun.value.copy(dir);
}

// sunlight through leaves: yellow-green, strongest looking straight toward the sun
const GLOW = 'vec3(1.25, 1.2, 0.5)';

/** Leaves sway: the whole crown leans gently with the wind, and each leaf card flutters at its tip. */
function addSway(mat, glow = GLOW, own = false) {
  const thin = !!mat.userData.cards;
  mat.customProgramCacheKey = () => 'sway' + glow + own + thin; // (or three.js takes them all for the same shader)
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = shared.time;
    sh.uniforms.uWind = shared.wind;
    sh.uniforms.uSunW = shared.sun;
    sh.uniforms.uFill = shared.fill;
    // backlit leaves: looking toward the sun, light comes through them (the leaves deep in the crown,
    // shaded darker by their vertex colour, glow less)
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSunW; uniform float uFill;').replace(
      '#include <opaque_fragment>',
      `{
        vec3 sunV = normalize((viewMatrix * vec4(uSunW, 0.0)).xyz);
        float back = pow(max(dot(-normalize(vViewPosition), sunV), 0.0), 3.0);
        outgoingLight += diffuseColor.rgb * ${glow} * back * 1.5;
        // (light off the grass and the sky all round gets in under a crown: without it the undersides went black)
        float up = dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        outgoingLight += diffuseColor.rgb * vec3(0.32, 0.37, 0.25) * step(0.2, uFill) * (1.0 - smoothstep(-0.75, 0.7, up));
      }
      #include <opaque_fragment>`
    );
    // (seen from further off, the picture of a leaf gets thinner as it gets smaller, and the crown turns to specks: so it's filled back in by as much)
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <alphatest_fragment>',
      `#if defined(USE_MAP) && defined(USE_ALPHATEST)
      ${
        thin
          ? `{
        // (a flat card seen edge on is a spike and not a spray: it's not drawn from there)
        vec3 flatN = cross(dFdx(vViewPosition), dFdy(vViewPosition));
        vec3 eyeV = isOrthographic ? vec3(0.0, 0.0, 1.0) : vViewPosition; // (its picture's taken with a flat lens)
        diffuseColor.a *= smoothstep(0.2, 0.55, abs(dot(flatN, eyeV)) / max(length(flatN) * length(eyeV), 1e-9));
      }`
          : ''
      }
      {
        vec2 px = vMapUv * vec2(textureSize(map, 0));
        vec2 dx = dFdx(px), dy = dFdy(px);
        diffuseColor.a *= 1.0 + uFill * clamp(0.5 * log2(max(dot(dx, dx), dot(dy, dy))), 0.0, 4.0);
      }
      #endif
      #include <alphatest_fragment>`
    );
    // (each card's lit the same from either side, as part of the whole crown, so none of them's a dark board)
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;');
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform vec2 uWind;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          vec3 ip = vec3(0.0);
          #ifdef USE_INSTANCING
            ip = instanceMatrix[3].xyz;
          #endif
          float ph = dot(ip, vec3(0.071, 0.0, 0.053)) + dot(position, vec3(3.1, 1.7, 2.3));
          // gusts roll through the trees (a slow swell, reaching each tree at its own moment)
          float gust = 0.55 + 0.45 * sin(uTime * 0.37 + ip.x * 0.02 + ip.z * 0.013);
          float tp = dot(ip, vec3(0.071, 0.0, 0.053)); // this tree's own timing
          // the crown leans with the wind and rocks gently (more the higher up)
          float lean = position.y * position.y * (0.35 * sin(uTime * 1.1 + tp) + 0.15 * sin(uTime * 1.9 + tp * 1.3) + 0.45) * gust;
          // each leaf card flickers at its tip
          float flutter = uv.y * (0.6 * sin(uTime * 4.3 + ph) + 0.4 * sin(uTime * 7.1 + ph * 1.7)) * (0.5 + 0.5 * gust);
          // (the leaves' flicker grows with the wind only so far: past a breeze it's the branches that toss,
          // and a leaf card flapping further would come away from its twig)
          float wl = length(uWind);
          vec2 fw = uWind * min(1.0, 2.6 / max(wl, 1e-3));
          transformed.xz += uWind * lean * 0.02 + fw * flutter * 0.006;
          transformed.y += flutter * min(wl, 2.6) * 0.003;
        }`
      );
  };
  return mat;
}

/** A leaf's photo in greys, as bright as each other, to be coloured. */
const pale = new Map();
function bleached(t) {
  if (pale.has(t)) return pale.get(t);
  const c = document.createElement('canvas');
  c.width = t.image.width;
  c.height = t.image.height;
  const g = c.getContext('2d');
  g.drawImage(t.image, 0, 0);
  const im = g.getImageData(0, 0, c.width, c.height);
  const d = im.data;
  let sum = 0;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 127) (sum += 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]), n++;
  const k = 186 / (sum / Math.max(1, n));
  for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = Math.min(255, (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) * k);
  g.putImageData(im, 0, 0);
  const o = new THREE.CanvasTexture(c);
  o.colorSpace = THREE.SRGBColorSpace;
  o.wrapS = o.wrapT = THREE.ClampToEdgeWrapping;
  o.anisotropy = 4;
  o.flipY = t.flipY;
  pale.set(t, o);
  return o;
}

/** A crown's own lumps and hollows: how far out it reaches, which way round and how high up. */
function lumps(seed) {
  const r = (k) => Math.abs(Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453) % 1;
  const [p1, p2, p3, p4, p5] = [1, 2, 3, 4, 5].map((k) => r(k) * 6.283);
  return (a, y) => 1 + 0.17 * Math.sin(a + y * 7 + p1) + 0.14 * Math.sin(a * 2 - y * 13 + p2) + 0.12 * Math.sin(y * 31 + p3 + Math.sin(a + p4)) + 0.08 * Math.sin(a * 3 + y * 19 + p5);
}

/** Grow one tree type: its geometry scaled to stand 1 unit tall on the origin. one: which tree of its kind (each has its own shape). */
function growType(type, tex, one = 0) {
  if (type.make) {
    // a plant of our own making (flora.js)
    const p = type.make();
    const bare = new THREE.BufferGeometry(); // (it has no limbs apart)
    bare.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3));
    bare.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    return { ...type, bg: bare, lg: p.geo, bark: new THREE.MeshBasicMaterial(), leaves: p.sways ? addSway(p.mat, p.sways, true) : p.mat, width: p.width };
  }
  const t = new Tree();
  t.loadPreset(type.preset, false);
  type.tune?.(t.options);
  if (one) {
    // (another of the same kind: grown from another seed, its boughs starting higher or lower, longer or shorter, more or fewer)
    const b = t.options.branch;
    const r = (k) => (Math.abs(Math.sin(one * 41.7 + k * 17.3 + t.options.seed) * 4375.85) % 1) * 2 - 1;
    t.options.seed += one * 1013;
    b.start[1] = Math.min(0.8, Math.max(0.04, b.start[1] * (1 + 0.24 * r(1))));
    b.angle[1] *= 1 + 0.1 * r(2);
    b.length[1] *= 1 + 0.22 * r(3);
    b.children[0] = Math.max(4, Math.round(b.children[0] * (1 + 0.2 * r(4))));
    b.gnarliness[0] += (type.kind === 'pine' ? 0.02 : 0.05) * r(5);
  }
  // Slimmer limbs (leaves hide most of them): fewer sides and sections per branch.
  const o = t.options;
  for (let l = 0; l <= 3; l++) {
    o.branch.segments[l] = Math.min(o.branch.segments[l], l === 0 ? 7 : l === 1 ? 5 : 3);
    o.branch.sections[l] = Math.max(2, Math.round(o.branch.sections[l] * (l === 0 ? 0.8 : 0.55)));
  }
  o.leaves.count = Math.round(o.leaves.count * type.full[0]);
  o.leaves.size *= type.full[1];
  t.generate();
  const bg = t.branchesMesh.geometry;
  const lg = t.leavesMesh.geometry;
  const box = new THREE.Box3().setFromBufferAttribute(bg.attributes.position).union(new THREE.Box3().setFromBufferAttribute(lg.attributes.position));
  const s = 1 / (box.max.y - box.min.y);
  for (const g of [bg, lg]) {
    g.translate(0, -box.min.y, 0);
    g.scale(s, s, s);
  }
  // (a crown of another shape: spread wider from this far up; flattened off on top)
  if (type.spread || type.flat) {
    const [from, wide] = type.spread || [1, 1];
    const a = type.flat ?? 1;
    const bow = (y) => (y <= a ? y : a + ((1 - a) * Math.tanh(((y - a) / (1 - a)) * 1.9)) / 1.9);
    const up = 1 / bow(1);
    // (and not sliced off level: it rounds over toward its edge, higher here and lower there)
    let R = 0.01;
    for (let i = 0, p = lg.attributes.position; i < p.count; i++) R = Math.max(R, Math.hypot(p.getX(i), p.getZ(i)));
    const over = (x, y, z) => THREE.MathUtils.smoothstep(y, a - 0.3, 1) * (type.dome ?? (type.kind === 'pine' ? 1 : 0.5)) * (0.17 * (Math.hypot(x, z) / R) ** 1.5 + 0.035 * Math.sin(Math.atan2(z, x) * 3 + o.seed) + 0.03 * Math.sin(x * 41 + z * 37 + o.seed));
    for (const g of [bg, lg]) {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        const k = 1 + (wide - 1) * THREE.MathUtils.smoothstep(y, from - 0.1, from + 0.14);
        p.setXYZ(i, p.getX(i) * k * up, (bow(y) - over(p.getX(i), y, p.getZ(i))) * up, p.getZ(i) * k * up);
      }
    }
    lg.computeBoundingBox();
    bg.computeBoundingBox();
    box.copy(lg.boundingBox).union(bg.boundingBox);
  }
  // (a fir comes to a point: its sprays smaller and closer in toward the top, where the boughs are young. A pine of a broader sort doesn't)
  const tip = type.tip ?? (type.kind !== 'pine' ? 0 : type.spread || type.flat ? 0.45 : 1);
  if (tip) {
    const p = lg.attributes.position;
    for (let i = 0; i + 3 < p.count; i += 4) {
      const [cx, cy, cz] = ['getX', 'getY', 'getZ'].map((f) => (p[f](i) + p[f](i + 1) + p[f](i + 2) + p[f](i + 3)) / 4);
      const k = THREE.MathUtils.smoothstep(cy, 0.45, 0.97) * tip;
      const [size, near] = [1 - 0.72 * k, 1 - 0.62 * k];
      for (let j = i; j < i + 4; j++) p.setXYZ(j, cx * near + (p.getX(j) - cx) * size, cy + (p.getY(j) - cy) * (1 - 0.5 * k), cz * near + (p.getZ(j) - cz) * size);
    }
  }
  // (no crown's as round as a lathe would make it; and the foot of the trunk spreads into the ground, lobed where the roots go)
  const reach = lumps(o.seed + one);
  for (const g of [bg, lg]) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const r = Math.hypot(x, z);
      const a = Math.atan2(z, x);
      const k = 1 + (reach(a, y) - 1) * THREE.MathUtils.smoothstep(r, 0.03, 0.12) * (type.kind === 'bush' ? 0.5 : 1);
      const f = type.kind === 'bush' ? 0 : Math.max(0, 1 - y / 0.055) ** 2 * (r < 0.09 ? 1 : 0);
      const q = k * (1 + f * (0.75 + 0.4 * Math.sin(a * 5 + o.seed)));
      p.setXYZ(i, x * q, y, z * q);
    }
  }
  lg.computeBoundingBox();
  bg.computeBoundingBox();
  box.copy(lg.boundingBox).union(bg.boundingBox);
  // (limbs: in the shade up in the crown, and a little where the trunk meets the grass)
  {
    const p = bg.attributes.position;
    const c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const k = (1 - 0.45 * THREE.MathUtils.smoothstep(y, 0.3, 0.75)) * (0.62 + 0.38 * Math.min(1, y / 0.05));
      c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = k;
    }
    bg.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  // Leaf lighting: bend each card's normal out from the middle of the crown, so the crown shades as one
  // soft rounded mass (lit side, shaded side) instead of as hundreds of flat cards.
  lg.computeBoundingBox();
  const c = lg.boundingBox.getCenter(new THREE.Vector3());
  const pos = lg.attributes.position;
  const nor = lg.attributes.normal;
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  // Leaves deep inside the crown and underneath are shaded by the leaves around them: darker.
  const half = lg.boundingBox.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const shade = new Float32Array(pos.count * 3);
  const P3 = pos.array;
  for (let i = 0; i < pos.count; i++) {
    v.set(P3[i * 3] - c.x, P3[i * 3 + 1] - c.y, P3[i * 3 + 2] - c.z);
    const out = Math.min(1, Math.hypot(v.x / half.x, v.y / half.y, v.z / half.z));
    const k = Math.min(1.05, (0.34 + 0.66 * THREE.MathUtils.smoothstep(out, 0.2, 0.95)) * (0.86 + 0.2 * (v.y / half.y)));
    // (light and dark by the clump, a card at a time, so a crown's many boughs and not one lump)
    const j = i - (i % 4);
    const cx = P3[j * 3];
    const cy = P3[j * 3 + 1];
    const cz = P3[j * 3 + 2];
    const clump = 1 + 0.2 * Math.sin(cx * 23 + cy * 17 + o.seed) * Math.sin(cz * 21 - cy * 11) + 0.12 * Math.sin(cy * 47 + cx * 31 - cz * 29);
    shade[i * 3] = k * clump * (1 + 0.05 * Math.sin(cx * 40 + cz * 37));
    shade[i * 3 + 1] = k * clump;
    shade[i * 3 + 2] = k * clump * (1 - 0.06 * Math.sin(cz * 33 + cy * 29));
    v.normalize();
    n.fromBufferAttribute(nor, i);
    if (n.dot(v) < 0) n.negate();
    n.lerp(v, 0.75).normalize();
    nor.setXYZ(i, n.x, n.y, n.z);
  }
  lg.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  const width = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
  const barkMap = tex.bark[type.bark].clone();
  barkMap.repeat.set(o.bark.textureScale.x, 1 / o.bark.textureScale.y);
  barkMap.needsUpdate = true;
  const bark = new THREE.MeshLambertMaterial({ map: barkMap, vertexColors: true, color: new THREE.Color(o.bark.tint) });
  // leaf colour: the preset's tint, toned a little deeper and less bright-green (as real foliage reads
  // beside real grass)
  const leafCol = new THREE.Color(type.tint ?? o.leaves.tint);
  const hsl = leafCol.getHSL({});
  // (and bushes quieter still: they stood out like lamps)
  leafCol.setHSL(hsl.h, hsl.s * (type.kind === 'bush' ? 0.6 : 0.8), hsl.l * (type.kind === 'bush' ? 0.34 : type.kind === 'pine' ? 0.56 : 0.62) * (type.light || 1));
  // (one of our own colours: the leaf bleached first, or its green would muddy it)
  if (type.colour) leafCol.set(type.colour).multiplyScalar(type.exact || 1.6);
  const leaves = addSway(
    new THREE.MeshLambertMaterial({ map: type.colour ? bleached(tex.leaf[type.leaf]) : tex.leaf[type.leaf], color: leafCol, side: THREE.DoubleSide, alphaTest: 0.5, alphaToCoverage: true, vertexColors: true })
  );
  // (petals let the light through: a crown of them has no dark side to speak of, where leaves would be in their own shade)
  if (type.exact) {
    leaves.emissive.set(type.colour).multiplyScalar(0.27);
    leaves.emissiveMap = leaves.map;
  }
  t.branchesMesh.material.dispose();
  t.leavesMesh.material.dispose();
  return { ...type, bg, lg, bark, leaves, width, grown: true };
}

/**
 * Pictures of each tree type for the far trees: each type drawn once, from the side, into a cell of one
 * texture. Lit like the course (sky light from above, sun from the front), so near and far trees match.
 */
function bakeAtlas(renderer, types) {
  const CELL = cellSize();
  let cells = 0;
  for (const ty of types) ty.views = ty.grown && ty.kind !== 'bush' ? VIEWS_OF : 1;
  for (const ty of types) cells += ty.views;
  const rows = Math.ceil(cells / ATLAS_COLS);
  // (each is drawn twice the size first, and then put in smaller: so the edges of the leaves are soft and as thin as they are)
  const big = new THREE.WebGLRenderTarget(CELL * 2, CELL * 2, { colorSpace: THREE.SRGBColorSpace, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const copy = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { t: { value: big.texture } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `uniform sampler2D t; varying vec2 v;
      void main() {
        // (how much of each spot is leaf, and the colour of just those leaves: nothing of what's behind gets in)
        ivec2 p = ivec2(v * vec2(textureSize(t, 0)) * 0.5) * 2;
        vec4 s = vec4(0.0);
        for (int i = 0; i < 4; i++) {
          vec4 c = texelFetch(t, p + ivec2(i & 1, i >> 1), 0);
          s += vec4(c.rgb, 1.0) * step(0.3, c.a);
        }
        gl_FragColor = s * 0.25;
      }` }));
  copy.frustumCulled = false;
  const flat = new THREE.Camera();
  const rt = new THREE.WebGLRenderTarget(ATLAS_COLS * CELL, rows * CELL, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const scene = new THREE.Scene();
  // (mostly the sky's light: which side the sun's on is worked out as they're drawn, by farMaterial)
  scene.add(new THREE.HemisphereLight(0xd9e8ff, 0x3a5228, 1.5));
  const sun = new THREE.DirectionalLight(0xffeccc, 2.1);
  sun.position.set(0.3, 1, 0.9);
  scene.add(sun);
  const cam = new THREE.OrthographicCamera(-0.5, 0.5, 1, 0, -10, 10);
  const prev = { rt: renderer.getRenderTarget(), color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), auto: renderer.autoClear, tone: renderer.toneMapping };
  renderer.setRenderTarget(rt);
  renderer.toneMapping = THREE.NoToneMapping; // the far-tree shader tone-maps the picture like the rest of the scene
  renderer.setClearColor(0, 0);
  renderer.clear();
  renderer.autoClear = false;
  const fill = shared.fill.value;
  shared.fill.value = 0.13;
  let i = 0;
  types.forEach((ty) => {
    const half = Math.max(ty.width, 1) / 2 + 0.02;
    const size = Math.max(half * 2, 1.04);
    cam.left = -size / 2;
    cam.right = size / 2;
    cam.top = 1.02;
    cam.bottom = 1.02 - size;
    cam.updateProjectionMatrix();

    const bm = new THREE.Mesh(ty.bg, ty.bark);
    const lm = new THREE.Mesh(ty.lg, ty.leaves);
    scene.add(bm, lm);
    // (blossom's so pale it'd burn out to white in its picture: drawn darker, as it is close up)
    // (and a little cooler: the sun in the picture's a yellow one)
    const soft = ty.exact ? [0.44, 0.46, 0.52] : null;
    const was = soft && ty.leaves.color.clone();
    const glow = soft && ty.leaves.emissive.clone();
    if (soft) {
      ty.leaves.color.setRGB(was.r * soft[0], was.g * soft[1], was.b * soft[2], THREE.LinearSRGBColorSpace);
      ty.leaves.emissive.multiplyScalar(0.38);
    }
    ty.cells = [];
    for (let q = 0; q < ty.views; q++, i++) {
      bm.rotation.y = lm.rotation.y = q * 1.9;
      const c = { col: i % ATLAS_COLS, row: Math.floor(i / ATLAS_COLS), w: size, h: size, top: 1.02 };
      ty.cells.push(c);
      renderer.setRenderTarget(big);
      renderer.clear();
      renderer.render(scene, cam);
      // a render target keeps its own viewport, read when it's bound
      rt.viewport.set(c.col * CELL, c.row * CELL, CELL, CELL);
      rt.scissor.copy(rt.viewport);
      rt.scissorTest = true;
      renderer.setRenderTarget(rt);
      renderer.render(copy, flat);
    }
    scene.remove(bm, lm);
    if (soft) {
      ty.leaves.color.copy(was);
      ty.leaves.emissive.copy(glow);
    }
  });
  shared.fill.value = fill;
  big.dispose();
  copy.geometry.dispose();
  copy.material.dispose();
  renderer.setRenderTarget(prev.rt);
  renderer.setClearColor(prev.color, prev.alpha);
  renderer.autoClear = prev.auto;
  renderer.toneMapping = prev.tone;
  return { tex: rt.texture, cols: ATLAS_COLS, rows };
}

/**
 * Pictures of each tree type from straight above (lit by the course's sun), for the overhead map: there
 * every tree is one flat picture, so the whole forest costs next to nothing to draw.
 */
function bakeTopAtlas(renderer, types) {
  const CELL2 = 256;
  const rows = Math.ceil(types.length / ATLAS_COLS);
  const rt = new THREE.WebGLRenderTarget(ATLAS_COLS * CELL2, rows * CELL2, { colorSpace: THREE.SRGBColorSpace });
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xd9e8ff, 0x3a5228, 1.02));
  const sun = new THREE.DirectionalLight(0xffeccc, 3.0);
  sun.position.set(-18, 30, -12); // where the course's sun is (see view3d's SUN_DIR)
  scene.add(sun);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 5);
  cam.up.set(0, 0, -1); // (map up is −z)
  cam.position.set(0, 3, 0);
  cam.lookAt(0, 0, 0);
  const prev = { rt: renderer.getRenderTarget(), color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), auto: renderer.autoClear, tone: renderer.toneMapping };
  renderer.setRenderTarget(rt);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(0x2c4626, 0);
  renderer.clear();
  renderer.autoClear = false;
  const box = new THREE.Box3();
  // (a little in from the edge: the soft fill spreads)
  types.forEach((ty, i) => {
    box.setFromBufferAttribute(ty.lg.attributes.position).union(new THREE.Box3().setFromBufferAttribute(ty.bg.attributes.position));
    const half = Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z) * 1.08 + 0.01;
    cam.left = cam.bottom = -half;
    cam.right = cam.top = half;
    cam.updateProjectionMatrix();
    ty.topCell = { col: i % ATLAS_COLS, row: Math.floor(i / ATLAS_COLS), half };
    // (leaves only: from above the limbs are under them, bar the odd bare tip that would read as a speck)
    const lm = new THREE.Mesh(ty.lg, ty.leaves);
    const bm = new THREE.Group();
    scene.add(lm);
    rt.viewport.set(ty.topCell.col * CELL2, ty.topCell.row * CELL2, CELL2, CELL2);
    rt.scissor.copy(rt.viewport);
    rt.scissorTest = true;
    renderer.setRenderTarget(rt);
    renderer.render(scene, cam);
    scene.remove(bm, lm);
  });
  // From above, the leaf cards are mostly edge-on and the crown looks thin; a real crown is a solid mass.
  // So under the leaves goes a soft-filled copy of them (blurred, so it takes their colours, and darker,
  // as the leaves deeper in are), and the edge is trimmed where the blur thins out.
  const W = rt.width;
  const Hh = rt.height;
  const px = new Uint8Array(W * Hh * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, W, Hh, px);
  renderer.setRenderTarget(prev.rt);
  renderer.setClearColor(prev.color, prev.alpha);
  renderer.autoClear = prev.auto;
  renderer.toneMapping = prev.tone;
  const src = document.createElement('canvas');
  src.width = W;
  src.height = Hh;
  const img = new ImageData(new Uint8ClampedArray(px.buffer), W, Hh);
  src.getContext('2d').putImageData(img, 0, 0);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = Hh;
  const g = c.getContext('2d');
  g.filter = 'blur(7px) brightness(0.8)';
  for (let i = 0; i < 4; i++) g.drawImage(src, 0, 0); // (several times over: the blur thins it)
  g.filter = 'blur(2px) brightness(0.85)';
  g.drawImage(src, 0, 0);
  g.filter = 'none';
  g.drawImage(src, 0, 0);
  rt.dispose();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false; // (rows as the render target had them)
  tex.anisotropy = 4;
  return { tex, cols: ATLAS_COLS, rows };
}

/** The overhead map's trees: each plant as its picture from above, lying flat at its crown's height. */
export function mapTrees(kit, plants) {
  const group = new THREE.Group();
  // (a crown's top is in the open sky and sun, so brighter than the leaves seen from the side)
  const mat = new THREE.MeshBasicMaterial({ map: kit.top.tex, alphaTest: 0.5, side: THREE.DoubleSide, color: new THREE.Color().setRGB(1.55, 1.55, 1.4) });
  const byType = kit.types.map(() => []);
  for (const pl of plants) byType[pl.ti].push(pl);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const sc = new THREE.Vector3();
  kit.types.forEach((ty, i) => {
    const list = byType[i];
    if (!list.length) return;
    const c = ty.topCell;
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const uv = geo.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (c.col + uv.getX(k)) / kit.top.cols, (c.row + uv.getY(k)) / kit.top.rows);
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((pl, j) => {
      const w = c.half * 2 * pl.h;
      p.set(pl.x, pl.base + pl.h * 0.98, pl.z);
      sc.set(w, 1, w);
      im.setMatrixAt(j, m.compose(p, q, sc));
      im.setColorAt(j, pl.col);
    });
    im.frustumCulled = false;
    group.add(im);
  });
  group.dispose = () => {
    group.traverse((o) => o.geometry?.dispose());
    mat.dispose();
  };
  return group;
}

/** The far trees: camera-facing pictures, all in one draw call; hidden where the 3D trees take over. */
function farMaterial(atlas) {
  return new THREE.ShaderMaterial({
    fog: true,
    alphaToCoverage: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uAtlas: { value: null }, uLand: { value: new THREE.Color(0x4a7a3a) }, uRef: { value: new THREE.Vector3() }, uNear: { value: NEAR }, uSun: { value: new THREE.Vector3() } }]),
    vertexShader: `
      attribute vec4 aCell; // the type's picture in the atlas: u, v, width, height
      attribute vec4 aTint; // its colour; then how far off a low plant has sunk into the ground's own colour (0: a tree, never)
      uniform vec3 uRef; uniform float uNear; uniform vec3 uSun; uniform float uTime; uniform vec2 uWind;
      varying vec2 vUv; varying vec3 vTint; varying float vLight; varying float vGlow; varying vec3 vOut; varying float vLow;
      #include <fog_pars_vertex>
      void main() {
        vec3 base = instanceMatrix[3].xyz;
        float sx = length(instanceMatrix[0].xyz);
        float sy = length(instanceMatrix[1].xyz);
        vec2 to = cameraPosition.xz - base.xz;
        if (aTint.w > 0.0) sy *= 1.0 - smoothstep(aTint.w * 0.45, aTint.w, length(to));
        vec3 right = normalize(vec3(to.y, 0.0, -to.x));
        // seen from well above, it leans back to face you (upright, it'd be squashed to a shard), turning about a third of the way up
        vec3 up = vec3(0.0, 1.0, 0.0);
        vec3 eye = cameraPosition - base;
        float high = eye.y / max(length(eye), 1.0);
        if (high > 0.2) up = normalize(mix(up, normalize(up - normalize(eye) * high), 0.9 * smoothstep(0.2, 0.5, high)));
        vec3 w = base + right * position.x * sx + vec3(0.0, 0.35 * sy, 0.0) + up * (position.y - 0.35) * sy;
        // (as the 3D trees do: leaning and rocking with the wind, more at the top)
        float top = clamp(position.y + 0.5, 0.0, 1.0);
        float tp = dot(base, vec3(0.071, 0.0, 0.053));
        float gust = 0.55 + 0.45 * sin(uTime * 0.37 + base.x * 0.02 + base.z * 0.013);
        w.xz += uWind * top * top * (0.35 * sin(uTime * 1.1 + tp) + 0.45) * gust * 0.02 * sy;
        vUv = aCell.xy + uv * aCell.zw;
        // (which way that part of the crown faces: out to the side, up, or at you)
        vOut = right * (position.x * 2.6) + vec3(0.0, (uv.y - 0.5) * 1.7, 0.0) + vec3(to.x, 0.0, to.y) / max(length(to), 1.0) * 0.55;
        vTint = aTint.rgb;
        // (a tuft of grass takes after the ground it grows from, most of all at its foot)
        // (and so it does the further off it is, or a hillside of them is spotted like a dog)
        vLow = aTint.w > 0.0 ? min(0.88, 0.3 + 0.5 * (1.0 - smoothstep(0.0, 0.45, uv.y)) + (aTint.w < 200.0 ? 0.45 : 0.12) * smoothstep(30.0, 150.0, length(to))) : 0.0;
        // trees between you and the sun are backlit, a little darker; ones with the sun behind you, brighter
        vec2 vd = normalize(-to);
        vLight = 1.0 - 0.18 * dot(vd, normalize(uSun.xz));
        // (and glow at their edges, as the 3D trees' leaves do)
        vGlow = pow(max(dot(normalize(w - cameraPosition), normalize(uSun)), 0.0), 3.0);
        vec4 mvPosition = viewMatrix * vec4(w, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        if (distance(base.xz, uRef.xz) < (aTint.w > 0.0 && aTint.w < 200.0 ? min(uNear, 45.0) : uNear)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // a 3D tree is here
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform sampler2D uAtlas; uniform vec3 uSun; uniform vec3 uLand;
      varying vec2 vUv; varying vec3 vTint; varying float vLight; varying float vGlow; varying vec3 vOut; varying float vLow;
      #include <fog_pars_fragment>
      void main() {
        vec4 c = texture2D(uAtlas, vUv, -0.7);
        // (a pinhole in the thick of the crown isn't a hole: there are more leaves behind it. Left open, the sky came through as white specks)
        vec4 m = texture2D(uAtlas, vUv, 2.3);
        float shut = smoothstep(0.5, 0.78, m.a) * (1.0 - smoothstep(0.35, 0.8, c.a));
        c = mix(c, vec4(m.rgb / max(m.a, 0.01) * 0.62, 1.0), shut);
        if (c.a < 0.2) discard;
        c.rgb /= c.a;
        // (leaf by leaf: what the picture's lost by being small)
        c.rgb *= 0.52 + 0.55 * smoothstep(0.02, 0.34, dot(c.rgb, vec3(0.4, 0.5, 0.1)));
        c.rgb = mix(c.rgb, uLand * 1.15, vLow);
        // (bright on the side the sun's on, in shade on the other)
        float lit = dot(normalize(vOut), normalize(uSun));
        vec3 side = mix(vec3(0.66, 0.72, 0.8), vec3(1.07, 1.05, 0.98), smoothstep(-0.6, 0.95, lit));
        gl_FragColor = vec4(c.rgb * vTint * side * (vLight + ${GLOW} * vGlow * 0.9), smoothstep(0.2, 0.62, c.a));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

const kits = {};
let texP = null;
/** Load the textures, grow the tree types and make their pictures (once, shared by every hole). */
export function loadTreeKit(renderer, land = 'woods') {
  kits[land] ??= (async () => {
    const L = new THREE.TextureLoader();
    const load = (f, srgb = true) =>
      L.loadAsync(`assets/trees/${f}`).then((t) => {
        if (srgb) t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 4;
        return t;
      });
    texP ??= Promise.all(
      ['oak_leaves.png', 'ash_leaves.png', 'aspen_leaves.png', 'pine_leaves.png', 'oak_bark.jpg', 'birch_bark.jpg', 'pine_bark.jpg'].map((f) => load(f))
    );
    const [oakL, ashL, aspenL, pineL, oakB, birchB, pineB] = await texP;
    for (const t of [oakL, ashL, aspenL, pineL]) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    const own = floraOf(land);
    const tex = { leaf: { oak: oakL, ash: ashL, aspen: aspenL, pine: pineL }, bark: { oak: oakB, birch: birchB, pine: pineB } };
    // (three or four of each tree, none the same shape; grown one at a time, letting the game draw a picture in between)
    const list = own?.types || TYPES;
    const trees = list.filter((t) => t.preset && t.kind !== 'bush').length;
    const each = !own ? 1 : LITE.on ? 2 : Math.max(2, Math.min(4, Math.round(11 / Math.max(1, trees))));
    const types = [];
    let t0 = performance.now();
    for (const ty of list)
      for (let n = 0; n < (ty.preset && ty.kind !== 'bush' ? each : 1); n++) {
        types.push(growType(ty, tex, n));
        if (performance.now() - t0 > 24) {
          await new Promise((r) => setTimeout(r));
          t0 = performance.now();
        }
      }
    const atlas = bakeAtlas(renderer, types);
    const top = bakeTopAtlas(renderer, types);
    const far = farMaterial(atlas);
    far.uniforms.uAtlas.value = atlas.tex;
    if (own?.ground) far.uniforms.uLand.value.set(own.ground);
    // (the wind and time are shared with the 3D trees, so near and far move as one)
    far.uniforms.uTime = shared.time;
    far.uniforms.uWind = shared.wind;
    const first = types.map((t, i) => i);
    const pools = { broad: pool(types, 'broad'), pine: pool(types, 'pine'), bush: pool(types, 'bush') };
    for (const k in pools) if (!pools[k].length) pools[k] = first;
    const byName = new Map();
    types.forEach((t, i) => t.as && (byName.get(t.as) || byName.set(t.as, []).get(t.as)).push(i));
    return { types, atlas, top, far, near: NEAR, pools, named: (as) => byName.get(as) };
  })();
  return kits[land];
}

/** Done with a country: what it grew is given back (it's grown afresh if you come back to it). */
export async function dropTreeKit(land) {
  const p = kits[land];
  if (!p || land === 'woods') return;
  delete kits[land];
  const kit = await p;
  for (const t of kit.types) {
    for (const g of [t.bg, t.lg]) g.dispose();
    if (t.make) t.leaves.map?.dispose();
    for (const m of [t.bark, t.leaves]) m.dispose();
  }
  kit.atlas.tex.dispose();
  (kit.top?.tex || kit.top)?.dispose?.();
}

/**
 * Plant a hole's trees. trees: [{ x, y, h, v, rot, pine, bush }] in course yards (y is 3D z), h = height;
 * H(x, y) = ground height. Returns { group, update(camPos, seconds, windX, windZ, sunDir) }.
 */
export function plantForest(kit, trees, H) {
  const group = new THREE.Group();
  const { types, atlas } = kit;
  const byType = types.map(() => []);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const tint = new THREE.Color();
  const UPV = new THREE.Vector3(0, 1, 0);

  // Each tree: its type, where it stands and how it's turned, sized and tinted.
  const plants = trees.map((t) => {
    const mine = t.as ? kit.named(t.as) : null;
    const own = mine?.length ? mine[0] : -1;
    const kinds = own >= 0 ? mine : kit.pools[t.bush ? 'bush' : t.pine ? 'pine' : 'broad'];
    // (mixed by how the tree is turned as well, so every type turns up whatever range v covers)
    const ti = kinds[(t.v + Math.floor(t.rot * 7)) % kinds.length];
    const h = t.pine ? t.h * 1.15 : t.h;
    q.setFromAxisAngle(UPV, t.rot);
    p.set(t.x, H(t.x, t.y) - (own >= 0 ? 0.04 * h : 0.3), t.y);
    const bare = !(types[ti].grown || types[ti].kind === 'bush' || types[ti].kind === 'grass');
    const r1 = Math.abs(Math.sin(t.x * 12.9898 + t.y * 78.233) * 43758.5453) % 1;
    const r2 = Math.abs(Math.sin(t.x * 39.346 + t.y * 11.135) * 24634.6345) % 1;
    // (one slimmer, one fuller)
    const wide = bare ? 1 : 0.86 + 0.3 * r2;
    sc.set(h * wide, h, h * wide);
    const mat = new THREE.Matrix4().compose(p, q, sc);
    // (no two the same green: older and darker, younger and yellower, a bluer one here and there; what's own-made keeps nearer to its own colour)
    const k = (t.v * 37 + Math.floor(t.rot * 100)) % 9;
    const val = own >= 0 ? 0.8 + 0.3 * r1 : 0.78 + 0.34 * r1;
    const warm = (((r1 * 7.3) % 1) - 0.5) * (own >= 0 ? 0.14 : 0.24);
    const col = new THREE.Color().setRGB((0.88 + k * 0.025) * val * (1 + warm), (0.92 + ((k * 5) % 9) * 0.015) * val, (0.85 + ((k * 7) % 9) * 0.02) * val * (1 - warm * 0.8));
    const plant = { x: t.x, z: t.y, ti, mat, col, h, wide, side: Math.floor(r1 * 97), width: types[ti].width * h * wide, kind: types[ti].kind, own: own >= 0, base: p.y };
    byType[ti].push(plant);
    return plant;
  });

  // Near: two instanced meshes per type (limbs, leaves), filled with whichever of its trees are close.
  const near = types.map((ty, i) => {
    const n = Math.max(1, byType[i].length);
    const limbs = new THREE.InstancedMesh(ty.bg, ty.bark, n);
    const leaves = new THREE.InstancedMesh(ty.lg, ty.leaves, n);
    // (drawn before the ground, which then isn't shaded where trees stand in front of it)
    limbs.renderOrder = leaves.renderOrder = -1;
    leaves.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    for (const im of [limbs, leaves]) {
      im.count = 0;
      im.frustumCulled = false;
      im.castShadow = false;
      im.receiveShadow = false;
      group.add(im);
    }
    return { limbs, leaves };
  });

  // Far: one camera-facing picture per tree, the whole forest in one instanced mesh.
  const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const cell = new Float32Array(plants.length * 4);
  const tints = new Float32Array(plants.length * 4);
  const farMesh = new THREE.InstancedMesh(geo, kit.far, Math.max(1, plants.length));
  farMesh.renderOrder = -1;
  plants.forEach((pl, i) => {
    const ty = types[pl.ti];
    const c = ty.cells[pl.side % ty.cells.length];
    const back = pl.side % 5 < 2; // (the other way round)
    // the picture's square spans c.w × c.h of the tree's (1-tall) frame, topping out at c.top
    const scale = pl.h;
    p.set(pl.x, pl.mat.elements[13] + (c.top - c.h) * scale, pl.z);
    sc.set(c.w * scale * pl.wide, c.h * scale, 1);
    farMesh.setMatrixAt(i, m.compose(p, q.identity(), sc));
    cell.set([(c.col + (back ? 1 : 0)) / atlas.cols, c.row / atlas.rows, (back ? -1 : 1) / atlas.cols, 1 / atlas.rows], i * 4);
    const k = ty.pale || 1; // (small and far off, what's between its stalks shows through)
    tints.set([pl.col.r * k, pl.col.g * k, pl.col.b * k, ty.sinks || 0], i * 4);
  });
  geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 4));
  geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tints, 4));
  farMesh.count = plants.length;
  // Each far tree's data as planted, so the pictures can be put in a new order: nearest first, so the GPU
  // can skip the trees standing behind them in a wood (it rejects hidden pixels before colouring them)
  const farSrc = { mat: farMesh.instanceMatrix.array.slice(), cell: cell.slice(), tint: tints.slice() };
  const farOrder = new Uint32Array(plants.length).map((_, i) => i);
  const farDist = new Float32Array(plants.length);
  function sortFar(cam) {
    for (let i = 0; i < plants.length; i++) farDist[i] = (plants[i].x - cam.x) ** 2 + (plants[i].z - cam.z) ** 2;
    farOrder.sort((a, b) => farDist[a] - farDist[b]);
    const M = farMesh.instanceMatrix.array;
    for (let j = 0; j < plants.length; j++) {
      const i = farOrder[j];
      M.set(farSrc.mat.subarray(i * 16, i * 16 + 16), j * 16);
      cell.set(farSrc.cell.subarray(i * 4, i * 4 + 4), j * 4);
      tints.set(farSrc.tint.subarray(i * 4, i * 4 + 4), j * 4);
    }
    farMesh.instanceMatrix.needsUpdate = true;
    geo.attributes.aCell.needsUpdate = true;
    geo.attributes.aTint.needsUpdate = true;
  }
  farMesh.frustumCulled = false;
  farMesh.instanceMatrix.needsUpdate = true;
  group.add(farMesh);

  const ref = new THREE.Vector3(1e9, 0, 1e9);
  const refDir = new THREE.Vector2(0, 0);
  const sortRef = new THREE.Vector3(1e9, 0, 1e9);
  function rebucket(cam, fx, fz) {
    // (the far pictures re-sorted only once the camera has moved well away: the order changes slowly, and
    // turning doesn't change it at all)
    if (Math.hypot(cam.x - sortRef.x, cam.z - sortRef.z) > 25) {
      sortFar(cam);
      sortRef.copy(cam);
    }
    ref.copy(cam);
    refDir.set(fx, fz);
    kit.far.uniforms.uRef.value.copy(cam);
    const counts = types.map(() => 0);
    for (const pl of plants) {
      const d = Math.hypot(pl.x - cam.x, pl.z - cam.z);
      if (d >= kit.near || (d >= 45 && types[pl.ti].sinks < 200)) continue; // (a tuft of grass is a picture sooner: a hundred 3D ones far off are dark specks)
      // behind the camera (well outside the view, which is never wider than ~120°) and not right beside it
      if (d > 10 && ((pl.x - cam.x) * fx + (pl.z - cam.z) * fz) / d < -0.4) continue;
      const j = counts[pl.ti]++;
      const nm = near[pl.ti];
      nm.limbs.setMatrixAt(j, pl.mat);
      nm.leaves.setMatrixAt(j, pl.mat);
      nm.leaves.setColorAt(j, tint.copy(pl.col));
    }
    near.forEach((nm, i) => {
      nm.limbs.count = nm.leaves.count = counts[i];
      nm.limbs.visible = nm.leaves.visible = counts[i] > 0; // (even none of them takes a while to set up)
      nm.limbs.instanceMatrix.needsUpdate = nm.leaves.instanceMatrix.needsUpdate = true;
      nm.leaves.instanceColor.needsUpdate = true;
    });
  }

  return {
    group,
    plants,
    count: plants.length,
    nearCount: () => near.reduce((s, nm) => s + nm.leaves.count, 0),
    /** Work out near and far again at the next update (after the near distance changes). */
    refresh() {
      ref.set(1e9, 0, 1e9);
    },
    /** cam: camera position; look: the way it faces (re-worked out when it moves a few yards or turns). */
    update(cam, look, seconds, windX, windZ, sunDir) {
      const l = Math.hypot(look.x, look.z) || 1;
      const fx = look.x / l;
      const fz = look.z / l;
      if (Math.hypot(cam.x - ref.x, cam.z - ref.z) > REBUCKET || fx * refDir.x + fz * refDir.y < 0.96) rebucket(cam, fx, fz);
      // sway grows with the wind (mph), faster than in step with it, as wind's force does: a little
      // movement on a still day, a gentle sway at 10 mph, crowns tossing at 15 and whipping at 20–25
      const w = Math.hypot(windX, windZ);
      const k = (0.25 + 0.012 * Math.min(w, 25) ** 2) / Math.max(w, 1e-3);
      shared.wind.value.set(w > 0.01 ? windX * k : 0.25, w > 0.01 ? windZ * k : 0.1);
      // and quickens: in a strong wind the branches rock faster as well as further (the clock the sway
      // runs on goes up to 60% faster; the wind is set once a hole, so it never jumps mid-shot)
      shared.time.value = seconds * (1 + 0.6 * Math.min(w, 25) / 25);
      if (sunDir) kit.far.uniforms.uSun.value.copy(sunDir);
    },
  };
}
