// What's sewn, stamped or panelled on his shoes and his glove: a second colour, where it goes, and a maker's mark. All of it is drawn by the
// material's own shader from where each spot is on the shoe or the hand, so a new pair costs nothing to load.
import * as THREE from 'three';
import { Head } from './hair.js';
import { logoAt, logoSheet } from './logos.js';

/** Shoe styles, and glove styles. (Their places in these lists are what the shader knows them by.) */
export const CUTS = ['Plain', 'Saddle', 'Toe', 'Heel', 'Stripe', 'Band', 'Wing', 'Sneaker'];
export const GLOVES = ['Plain', 'Cuff', 'Knuckles', 'Fingertips', 'Panel'];
/** The sheet of marks: one picture, shared by hats, shirts, shoes and gloves. */
export function marks() {
  if (!Head.sheet) {
    Head.sheet = new THREE.CanvasTexture(logoSheet());
    Head.sheet.anisotropy = 4;
  }
  return Head.sheet;
}
/** Ink that shows on a colour. */
export const inkOn = (c) => (0.21 * c.r + 0.72 * c.g + 0.07 * c.b > 0.25 ? '#23272e' : '#eceae4');

const WHERE = {
  // (z runs from heel to toe)
  shoes: `
        float e = fwidth( vTrim.z ) + 0.0008;
        float z = vTrim.z + vTrim.y * 0.35;
        float on = uCut < 1.5 ? smoothstep( -0.012 - e, -0.012 + e, z ) * ( 1.0 - smoothstep( 0.058 - e, 0.058 + e, z ) )
          : uCut < 2.5 ? smoothstep( 0.108 - e, 0.108 + e, vTrim.z + vTrim.y * 0.5 )
          : uCut < 3.5 ? 1.0 - smoothstep( -0.03 - e, -0.03 + e, vTrim.z - vTrim.y * 0.5 )
          : uCut < 4.5 ? 1.0 - smoothstep( 0.0024 - e * 0.5, 0.0024 + e, min( abs( vTrim.z - vTrim.y * 0.9 + 0.004 ), abs( vTrim.z - vTrim.y * 0.9 - 0.012 ) ) )
          : uCut < 5.5 ? smoothstep( -0.008 - e, -0.008 + e, vTrim.z - vTrim.y * 0.7 ) * ( 1.0 - smoothstep( 0.020 - e, 0.020 + e, vTrim.z - vTrim.y * 0.7 ) )
          : uCut < 6.5 ? max( smoothstep( 0.100 - e, 0.100 + e, vTrim.z + vTrim.y * 0.5 - 0.5 * abs( abs( vTrim.x ) - uMid ) ), 1.0 - smoothstep( -0.03 - e, -0.03 + e, vTrim.z - vTrim.y * 0.5 ) )
          : 1.0 - smoothstep( 0.052 - e, 0.052 + e, vTrim.y - 0.18 * max( 0.0, -vTrim.z ) );
        vec2 spot = vec2( - sign( vTrim.x ) * ( vTrim.z - uMarkIn.x ), vTrim.y - uMarkIn.y ) / uMarkIn.z + 0.5;
        float faces = step( 0.3, vTrimN.x * sign( vTrim.x ) );`,
  // (x runs from the wrist to the fingertips)
  glove: `
        float e = fwidth( vTrim.x ) + 0.0008;
        float a = ( vTrim.x - uMid ) / uLong;
        float f = e / uLong;
        float on = uCut < 1.5 ? 1.0 - smoothstep( 0.17 - f, 0.17 + f, a )
          : uCut < 2.5 ? smoothstep( 0.46 - f, 0.46 + f, a ) * ( 1.0 - smoothstep( 0.56 - f, 0.56 + f, a ) ) * step( 0.2, vTrimN.y )
          : uCut < 3.5 ? smoothstep( 0.80 - f, 0.80 + f, a )
          : 1.0 - smoothstep( -0.05, 0.05, vTrimN.y );
        vec2 spot = 0.5 - vec2( vTrim.z - uMarkIn.x, vTrim.x - uMarkIn.y ) / uMarkIn.z; // (the right way up with his hands at his sides)
        float faces = step( 0.3, vTrimN.y );`,
};
/** set: { uShoe, uCut, … }, made by trimOf. */
export function trimmed(mat, kind, set) {
  const was = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    was?.call(mat, sh, r);
    Object.assign(sh.uniforms, set);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTrim, vTrimN;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vTrim = position; vTrimN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTrim, vTrimN;\nuniform vec3 uShoe, uInk, uMarkAt;\nuniform vec4 uMarkIn;\nuniform float uCut, uMid, uLong;\nuniform sampler2D uMark;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      if ( uCut + uMarkIn.w > 0.5 ) {
        ${WHERE[kind]}
        float had = dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) ) / max( 0.01, dot( diffuse, vec3( 0.3, 0.6, 0.1 ) ) );
        diffuseColor.rgb = mix( diffuseColor.rgb, uShoe * had, on * step( 0.5, uCut ) );
        if ( faces * uMarkIn.w > 0.5 && spot.x > 0.0 && spot.x < 1.0 && spot.y > 0.0 && spot.y < 1.0 )
          diffuseColor.rgb = mix( diffuseColor.rgb, uInk * had, smoothstep( 0.35, 0.65, texture2D( uMark, uMarkAt.xy + spot * uMarkAt.z ).r ) );
      }`);
  };
  const key = mat.customProgramCacheKey;
  mat.customProgramCacheKey = () => `${key ? key.call(mat) : ''}-${kind}`;
  mat.needsUpdate = true;
  return set;
}
/** His eyes: clear whites (they were photographed tired), and the colour of the middle of them. */
export function iris(mat, set) {
  const was = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    was?.call(mat, sh, r);
    Object.assign(sh.uniforms, set);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uIris;\nuniform float uIrisOn;').replace('#include <map_fragment>', `#include <map_fragment>
      float out2 = min( length( vMapUv - vec2( 0.708, 0.292 ) ), length( vMapUv - vec2( 0.294, 0.706 ) ) );
      float l = dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) );
      float ring = 1.0 - smoothstep( 0.100, 0.116, out2 );
      diffuseColor.rgb = mix( mix( diffuseColor.rgb, vec3( 0.52, 0.49, 0.47 ), 0.45 * smoothstep( 0.03, 0.16, l ) * ( 1.0 - smoothstep( 0.19, 0.27, out2 ) ) ), mix( diffuseColor.rgb, uIris * min( 2.2, l / 0.07 ), uIrisOn ), ring );`);
  };
  const key = mat.customProgramCacheKey;
  mat.customProgramCacheKey = () => `${key ? key.call(mat) : ''}-iris`;
  mat.needsUpdate = true;
}
/** Its settings, sized to the mesh it's for. */
export function trimOf(mesh, kind) {
  mesh.geometry.computeBoundingBox();
  const { min, max } = mesh.geometry.boundingBox;
  const u = (value) => ({ value });
  const glove = kind === 'glove';
  return {
    kind, uShoe: u(new THREE.Color()), uInk: u(new THREE.Color()), uCut: u(0), uMark: u(null), uMarkAt: u(new THREE.Vector3()), uMarkIn: u(new THREE.Vector4()),
    uMid: u(glove ? min.x : (min.x + 3 * max.x) / 4), uLong: u(max.x - min.x), box: { min: min.clone(), max: max.clone() },
  };
}
/** The mark on it: whose, how big (m), and where the middle of it goes. */
export function markIt(set, name, size, x, y, ink) {
  const at = size ? logoAt(name) : null;
  set.uMarkIn.value.set(x, y, size || 1, at ? 1 : 0);
  if (!at) return;
  set.uMark.value = marks();
  set.uMarkAt.value.set(...at);
  set.uInk.value.set(ink);
}
