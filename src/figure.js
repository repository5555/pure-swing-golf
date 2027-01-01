// Light on the golfer. What makes a person look like part of a place is mostly light, so his comes from it:
//   - the sun, with its shadow falling across him: arms on shirt, chin on neck, brim on face;
//   - the sky and the grass, measured from the very sky photo in use (spherical harmonics: nine colours that
//     say how much light arrives from every side), blue-ish from above, green and dim from below;
//   - less of it where a limb, his body or the brim blocks it (a dozen capsules that follow his bones: an
//     occlusion worked out per vertex, so it always fits the pose);
//   - the trees' shade, falling across him as it does across the turf round him.
// All of it goes into the shaders he is drawn with anyway: no extra passes.
import * as THREE from 'three';
import { lite } from './lite.js';

// what blocks the light: from one bone to another (or this far from the first, m, along the head's own axes), how thick (m)
const BLOCKS = [
  ['Spine', 'Spine2', 0.13], ['Spine2', 'Neck', 0.13], ['LeftUpLeg', 'RightUpLeg', 0.115],
  ['Head', [0, 0.14, 0.02], 0.1], ['Head', [0, 0.17, 0.17], 0.045],
  ['LeftArm', 'LeftForeArm', 0.052], ['LeftForeArm', 'LeftHand', 0.042], ['RightArm', 'RightForeArm', 0.052], ['RightForeArm', 'RightHand', 0.042],
  ['LeftUpLeg', 'LeftLeg', 0.085], ['LeftLeg', 'LeftFoot', 0.055], ['RightUpLeg', 'RightLeg', 0.085], ['RightLeg', 'RightFoot', 0.055],
];
const N = BLOCKS.length;

/** The place's light, shared by everything drawn with it. Set by the view (see view3d.js). */
export const LIGHT = {
  fill: 2.1, // a photographer's exposure: how much more sky light he gets than the turf does, so his shaded side reads
  uSkyLight: { value: Array.from({ length: 9 }, () => new THREE.Vector3(0.3, 0.3, 0.3)) },
  uBlockA: { value: Array.from({ length: N }, () => new THREE.Vector4(0, -9, 0, 0.01)) },
  uBlockB: { value: Array.from({ length: N }, () => new THREE.Vector3(0, -9.1, 0)) },
  uShade: { value: null }, // tree shade on the ground, and the box it covers
  uSurfBox: { value: new THREE.Vector4(0, 0, 1, 1) },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uFeet: { value: 0 }, // height of the ground he stands on (yd)
};

const swap = (s, a, b) => {
  if (!s.includes(a)) console.warn('Golfer light: a shader piece has moved:', a.slice(0, 50));
  return s.replace(a, () => b);
};
const DIRECT = 'getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] )';

// Is this spot in the shadow picture's shade? The four nearest dots, blended: enough for cloth at any size he's
// seen, for a quarter of what the ground's (much softer) lookup costs. Skin keeps the soft one.
const SHADE_AT = `
#ifdef USE_SHADOWMAP
  float sunAt( sampler2D map, vec2 size, float bias, vec4 c ) {
    c.xyz /= c.w;
    if ( c.z > 1.0 || any( lessThan( c.xy, vec2( 0.002 ) ) ) || any( greaterThan( c.xy, vec2( 0.998 ) ) ) ) return 1.0;
    #ifdef LITE
      return texture2DCompare( map, c.xy, c.z + bias );
    #endif
    vec2 t = c.xy * size - 0.5;
    vec2 k = fract( t );
    vec2 p = ( floor( t ) + 0.5 ) / size;
    vec2 d = 1.0 / size;
    float z = c.z + bias;
    return mix( mix( texture2DCompare( map, p, z ), texture2DCompare( map, p + vec2( d.x, 0.0 ), z ), k.x ),
      mix( texture2DCompare( map, p + vec2( 0.0, d.y ), z ), texture2DCompare( map, p + d, z ), k.x ), k.y );
  }
#endif`;
const QUICK = 'sunAt( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowBias, vDirectionalShadowCoord[ i ] )';

/**
 * Light a material's shader. skin: shadow edges go warm (light seeps through); alone: a thing on its own (the
 * ball, his eyelids), not one of the meshes his bones move, so nothing of him blocks its sky.
 */
export function lightShader(sh, { skin = false, alone = false, eyes = false } = {}) {
  Object.assign(sh.uniforms, LIGHT);
  sh.vertexShader = swap(swap(sh.vertexShader, '#include <common>', `#include <common>
    uniform vec4 uBlockA[${N}];
    uniform vec3 uBlockB[${N}];
    uniform sampler2D uShade;
    uniform vec4 uSurfBox;
    uniform vec3 uSunDir;
    uniform float uFeet;
    varying vec2 vOpen; // how much sky, and how much sun, reaches here`), '#include <project_vertex>', `
    {
      vec3 bn = normalize( objectNormal );
      float open = 1.0;
      ${alone ? '' : `#ifdef LITE
        open = mix( 0.45, 1.0, smoothstep( -1.0, 0.5, normalize( mat3( modelMatrix ) * bn ).y ) );
      #else`}
      ${alone ? 'open = mix( 0.3, 1.0, smoothstep( -1.0, 0.4, normalize( mat3( modelMatrix ) * bn ).y ) );' : `for ( int i = 0; i < ${N}; i ++ ) {
        vec3 ba = uBlockB[ i ] - uBlockA[ i ].xyz;
        vec3 pa = transformed - uBlockA[ i ].xyz;
        vec3 d = clamp( dot( pa, ba ) / dot( ba, ba ), 0.0, 1.0 ) * ba - pa;
        float r = uBlockA[ i ].w;
        float l2 = max( dot( d, d ), r * r );
        float l = sqrt( l2 );
        // (nothing for what lies right on the block itself: his collar's lining, the inside of a sleeve)
        open *= 1.0 - 0.85 * smoothstep( 1.0, 1.25, l / r ) * clamp( dot( d, bn ) * r * r / ( l2 * l ), 0.0, 1.0 );
      }
      #endif`}
      vec3 wp = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
      vec2 at = wp.xz - uSunDir.xz / uSunDir.y * max( 0.0, wp.y - uFeet );
      float shade = texture2D( uShade, ( at - uSurfBox.xy ) / uSurfBox.zw ).r;
      ${eyes ? 'open = 0.55 + 0.45 * open; // (wet, and white: they catch more of the light than the skin round them)' : ''}
      vOpen = vec2( open * ( 1.0 - 0.3 * shade ), 1.0 - shade ); // (trees hide some of the sky as well as the sun)
    }
    #include <project_vertex>`);
  let begin = THREE.ShaderChunk.lights_fragment_begin;
  begin = swap(begin, `directLight.color *= ( directLight.visible && receiveShadow ) ? ${DIRECT} : 1.0;`, skin
    ? `sunHere = ( directLight.visible && receiveShadow ) ? ${DIRECT} : 1.0;
      sunHere *= vOpen.y;
      directLight.color *= pow( vec3( sunHere ), vec3( 0.55, 0.95, 1.1 ) );`
    : `directLight.color *= vOpen.y * ( ( directLight.visible && receiveShadow && dot( geometryNormal, directLight.direction ) > 0.0 ) ? ${QUICK} : 1.0 );`);
  begin = swap(begin, 'irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );', '');
  begin = swap(begin, 'vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );', `
    vec3 irradiance = max( vec3( 0.0 ), shGetIrradianceAt( inverseTransformDirection( geometryNormal, viewMatrix ), uSkyLight ) );
    irradiance *= ${eyes ? '1.5 * vOpen.x' : skin ? 'pow( vec3( vOpen.x ), vec3( 0.75, 1.0, 1.1 ) )' : 'vOpen.x'};`);
  let maps = THREE.ShaderChunk.lights_fragment_maps;
  maps = swap(maps, 'iblIrradiance += getIBLIrradiance( geometryNormal );', '');
  maps = swap(maps, 'radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', `
    #ifndef LITE
      radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ) * vOpen.x;
    #endif`);
  let f = swap(sh.fragmentShader, '#include <common>', `#include <common>
    uniform vec3 uSkyLight[ 9 ];
    varying vec2 vOpen;
    float sunHere = 1.0;`);
  if (!skin) f = swap(f, '#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>' + SHADE_AT);
  f = swap(f, '#include <lights_fragment_begin>', begin);
  sh.fragmentShader = swap(f, '#include <lights_fragment_maps>', maps);
}

let poreMap = null;
/**
 * A small tile of skin, seen close: little plates between fine creases, with pores where creases meet.
 * r, g: which way the surface leans; b: how deep in a crease; a: soft blotches of colour, for use much larger.
 */
function pores() {
  if (poreMap) return poreMap;
  const n = 192;
  const cells = 22;
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pt = Array.from({ length: cells * cells }, () => [rnd() * 0.9 + 0.05, rnd() * 0.9 + 0.05]);
  const h = new Float32Array(n * n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = (x / n) * cells;
      const v = (y / n) * cells;
      const [cu, cv] = [Math.floor(u), Math.floor(v)];
      let a = 9;
      let b = 9;
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const p = pt[((cv + j + cells) % cells) * cells + ((cu + i + cells) % cells)];
          const d = Math.hypot(cu + i + p[0] - u, cv + j + p[1] - v);
          if (d < a) [a, b] = [d, a];
          else if (d < b) b = d;
        }
      h[y * n + x] = Math.min(1, (b - a) * 2.6);
    }
  // blotches: a few soft waves that repeat with the tile
  const waves = Array.from({ length: 14 }, () => [Math.round(rnd() * 6 - 3), Math.round(rnd() * 6 - 3), rnd() * 6.28]);
  const px = new Uint8Array(n * n * 4);
  const at = (x, y) => h[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4;
      px[i] = 128 + 127 * Math.max(-1, Math.min(1, at(x - 1, y) - at(x + 1, y)));
      px[i + 1] = 128 + 127 * Math.max(-1, Math.min(1, at(x, y - 1) - at(x, y + 1)));
      px[i + 2] = 255 * at(x, y);
      px[i + 3] = 128 + 26 * Math.max(-4.8, Math.min(4.8, waves.reduce((s, [a, b, c]) => s + Math.sin(((a * x + b * y) / n) * 6.2832 + c), 0)));
    }
  poreMap = new THREE.DataTexture(px, n, n, THREE.RGBAFormat);
  poreMap.wrapS = poreMap.wrapT = THREE.RepeatWrapping;
  poreMap.magFilter = THREE.LinearFilter;
  poreMap.minFilter = THREE.LinearMipmapLinearFilter;
  poreMap.generateMipmaps = true;
  poreMap.anisotropy = 4;
  poreMap.needsUpdate = true;
  return poreMap;
}

/**
 * Skin. Light goes a little way in and comes out redder, so a shadow's edge on it is soft and warm, not a hard
 * grey line; close up there are pores and creases, it isn't one even colour, and it shines unevenly.
 * repeat: how many tiles of pores across the texture (about one to 4 cm).
 * uneven: how much its colour wanders (less for a photographed skin, which has its own).
 */
export function skin(mat, repeat, uneven = 1) {
  mat.onBeforeCompile = (sh) => {
    lightShader(sh, { skin: true });
    sh.uniforms.uPores = { value: pores() };
    let f = sh.fragmentShader;
    f = swap(f, '#include <common>', '#include <common>\nuniform sampler2D uPores;');
    f = swap(f, '#include <map_fragment>', `#include <map_fragment>
      #ifdef LITE
        const vec4 pore = vec4( 0.502, 0.502, 0.6, 0.5 );
        const float blotch = 0.0;
      #else
        vec4 pore = texture2D( uPores, vMapUv * ${repeat.toFixed(1)} );
        float blotch = texture2D( uPores, vMapUv * ${(repeat / 7).toFixed(2)} ).a - 0.5;
      #endif
      diffuseColor.rgb *= ( 1.0 + blotch * vec3( 0.2, 0.42, 0.42 ) * ${uneven.toFixed(2)} ) * ( 0.86 + 0.18 * pore.b );`);
    f = swap(f, '#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp( roughnessFactor + blotch * 0.2 - ( pore.b - 0.6 ) * 0.12, 0.2, 1.0 );');
    if (mat.normalMap) f = swap(f, '#include <normal_fragment_maps>', swap(THREE.ShaderChunk.normal_fragment_maps, 'mapN.xy *= normalScale;', 'mapN.xy = mapN.xy * normalScale + ( pore.xy - 0.502 ) * 0.5;'));
    sh.fragmentShader = swap(f, '#include <lights_physical_pars_fragment>', swap(THREE.ShaderChunk.lights_physical_pars_fragment, 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', `
      float skinNL = dot( geometryNormal, directLight.direction );
      float skinSoft = max( 0.0, ( skinNL + 0.4 ) / 1.4 );
      vec3 skinGlow = max( 0.0, skinSoft * skinSoft - dotNL ) * vec3( 1.0, 0.38, 0.22 ) * directLight.color / max( 0.3, sunHere ) * ( 0.3 + 0.7 * sunHere );
      reflectedLight.directDiffuse += ( irradiance + skinGlow ) * BRDF_Lambert( material.diffuseColor );`));
  };
  mat.customProgramCacheKey = () => `skin-${repeat}-${uneven}-${!!mat.normalMap}`;
  lite(mat);
}

/** For a material with no shader changes of its own. */
export function light(mat, opts) {
  mat.onBeforeCompile = (sh) => lightShader(sh, opts);
  mat.customProgramCacheKey = () => `lit-${!!opts?.alone}-${!!opts?.eyes}`;
  lite(mat);
}

/** The capsules, found once per model; place() moves them to where he is now. */
export class Blocks {
  constructor(scene) {
    const bone = (n) => scene.getObjectByName('mixamorig' + n);
    this.scene = scene;
    this.list = BLOCKS.map(([a, b, r]) => ({ a: bone(a), b: typeof b === 'string' ? bone(b) : null, off: typeof b === 'string' ? null : new THREE.Vector3(...b), r }));
  }

  /** How much thicker or thinner than usual he is: trunk, hips, arms, legs. */
  size(trunk, hips, arms, legs) {
    const k = [trunk, trunk, hips, 1, 1, arms, arms, arms, arms, legs, legs, legs, legs];
    this.list.forEach((b, i) => (b.r = BLOCKS[i][2] * k[i]));
  }

  place() {
    const inv = _m.copy(this.scene.matrixWorld).invert();
    this.list.forEach(({ a, b, off, r }, i) => {
      const A = LIGHT.uBlockA.value[i];
      const B = LIGHT.uBlockB.value[i];
      if (!a || (!b && !off)) return;
      _v.setFromMatrixPosition(a.matrixWorld).applyMatrix4(inv);
      if (b) B.setFromMatrixPosition(b.matrixWorld).applyMatrix4(inv);
      else {
        // a lump on the head: a short thick piece about that point
        B.copy(off).applyMatrix4(a.matrixWorld).applyMatrix4(inv);
        _v.lerp(B, 0.75);
      }
      A.set(_v.x, _v.y, _v.z, r);
    });
  }
}
const _m = new THREE.Matrix4();
const _v = new THREE.Vector3();

/**
 * Measure a sky photo's light. px: small RGBA picture of it (sRGB; top row overhead); info: its entry in
 * skies.js; rot: how far round it's turned; ground: light coming up off the grass (radiance); level: how much
 * light the sky alone should give level ground. Fills LIGHT.uSkyLight; returns what the photo was scaled by.
 */
export function measureSky(px, w, h, info, rot, ground, level) {
  const lin = (c) => (c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  const sky = Array.from({ length: 9 }, () => [0, 0, 0]);
  const low = Array.from({ length: 9 }, () => [0, 0, 0]);
  const basis = (x, y, z) => [0.282095, 0.488603 * y, 0.488603 * z, 0.488603 * x, 1.092548 * x * y, 1.092548 * y * z, 0.315392 * (3 * z * z - 1), 1.092548 * x * z, 0.546274 * (x * x - y * y)];
  const EL = 24;
  const AZ = 48;
  let up = 0;
  for (let i = 0; i < EL; i++) {
    const el = ((i + 0.5) / EL - 0.5) * Math.PI;
    const dw = (Math.PI / EL) * ((2 * Math.PI) / AZ) * Math.cos(el);
    const y = Math.sin(el);
    for (let j = 0; j < AZ; j++) {
      const a = ((j + 0.5) / AZ) * 2 * Math.PI;
      const x = Math.cos(a) * Math.cos(el);
      const z = Math.sin(a) * Math.cos(el);
      let c = ground;
      if (y > 0) {
        const u = (((a / (2 * Math.PI) + 0.5 + rot) % 1) + 1) % 1;
        const v = ((el / Math.PI) * 180 + info.low) / (90 + info.low);
        const k = (Math.min(h - 1, Math.floor((1 - v) * h)) * w + Math.min(w - 1, Math.floor(u * w))) * 4;
        c = [lin(px[k]), lin(px[k + 1]), lin(px[k + 2])];
        up += (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) * y * dw;
      }
      const into = y > 0 ? sky : low;
      basis(x, y, z).forEach((b, n) => c.forEach((v, q) => (into[n][q] += v * b * dw)));
    }
  }
  const scale = level / (up || 1);
  LIGHT.uSkyLight.value.forEach((v, n) => v.set(sky[n][0] * scale + low[n][0], sky[n][1] * scale + low[n][1], sky[n][2] * scale + low[n][2]));
  return scale;
}
