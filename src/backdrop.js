// What's on the horizon: mountains, wooded hills, mesas, islands. They're sculpted once as a hole loads (a height map run through the kind of
// noise that leaves ridges, gullies and spurs), lit by that time of day's sun with their own shadows and haze, and kept as one long picture
// that goes right round the hole. While you play it's a single picture on a ring: it costs next to nothing however much is in it.
import * as THREE from 'three';
import { LITE } from './lite.js';

const R0 = 850; // yards out to the first of it
const R1 = 7200; // …and the last
const RING = 1150; // how far out the picture's hung
const EYE = 14; // how high up it's seen from
const LOW = -0.035; // the picture's foot and (see bake) top, as slopes from there

const NOISE = `
  precision highp float;
  uint pcg(uvec2 v) { v = v * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; return v.x ^ v.y; }
  float h1(vec2 i) { return float(pcg(uvec2(ivec2(i) + 32768))) * (1.0 / 4294967295.0); }
  // (−1…1, and how it slopes)
  vec3 noised(vec2 p) {
    vec2 i = floor(p), f = p - i;
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0), du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
    float a = h1(i), b = h1(i + vec2(1, 0)), c = h1(i + vec2(0, 1)), d = h1(i + vec2(1, 1));
    return vec3(-1.0 + 2.0 * (a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y), 2.0 * du * (vec2(b - a, c - a) + (a - b - c + d) * u.yx));
  }
  const mat2 M2 = mat2(0.8, -0.6, 0.6, 0.8);
  float fbm(vec2 p, int n) { float s = 0.0, a = 0.5; for (int i = 0; i < n; i++) { s += a * noised(p).x; p = M2 * p * 2.03 + 17.3; a *= 0.5; } return s * 0.5 + 0.5; }
  // the nearest of a scatter of points: how far, and which
  vec2 cells(vec2 p) {
    vec2 i = floor(p), f = p - i; float d = 9.0, k = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(x, y); vec2 o = vec2(h1(i + g), h1(i + g + 91.0)) * 0.8 + 0.1;
      float q = length(g + o - f); if (q < d) { d = q; k = h1(i + g + 37.0); }
    }
    return vec2(d, k);
  }`;
const LAND = `
  uniform float uSeed; uniform vec4 uHills; uniform vec4 uPeaks; uniform vec4 uCut; uniform int uKind; uniform vec4 uHero; uniform vec2 uHeroAt; uniform int uHeroKind;
  uniform sampler2D uOpen;
  float sat(float x) { return clamp(x, 0.0, 1.0); }
  // mountains worn down: each finer fold is pushed along by the ones before it, and lies thin where the ground's low, which is how water leaves them
  float worn(vec2 p, int n, float hard) {
    float s = 0.0, a = 0.5, w = 1.0, t = 0.0; vec2 d = vec2(0.0);
    for (int i = 0; i < n; i++) {
      vec3 v = noised(p - d * 0.17 * hard);
      float even = sqrt(v.x * v.x + 0.012); // (a fold's crest is rounded a little: dead sharp, the finer folds on either side of it didn't meet, and there was a striped wall between)
      float r = 1.0 - even;
      float q = mix(0.5 + 0.5 * v.x, r * r, hard);
      vec2 g = mix(0.5 * v.yz, -2.0 * r * (v.x / even) * v.yz, hard);
      s += a * q * w; t += a;
      d += g * a * w;
      w = mix(1.0, sat(q * 1.7), 0.75);
      a *= i < 3 ? 0.5 : 0.45; p = M2 * p * 1.96 + 9.7;
    }
    return s / t;
  }
  float terrace(float h, float n, float k) { float q = h * n, i = floor(q), f = q - i; return (i + mix(f, smoothstep(0.0, 1.0, sat(f * 4.0)) * 0.9 + 0.1 * f, k)) / n; }
  float height(vec2 p, out float hero) {
    float r = length(p);
    vec2 u = p / r;
    vec2 q = p + uSeed * 1731.0;
    hero = 0.0;
    // which way it's open: out to sea, mostly
    float open = texture(uOpen, vec2(atan(p.y, p.x) * 0.15915494 + 0.5, 0.5)).r;
    // the nearer hills: round shoulders, one behind another
    float h = -40.0;
    if (uHills.y > 0.0) {
      float n = uKind == 2 ? terrace(fbm(q / 900.0, 5), 4.0, 0.92) : worn(q / 1150.0, 6, uHills.z);
      float e = smoothstep(R0_ - 60.0, R0_ + 750.0, r) * (1.0 - 0.45 * smoothstep(1700.0, 2800.0, r));
      h = max(h, mix(-25.0, mix(uHills.x, uHills.y, smoothstep(0.1, 0.85, n)), e));
    }
    // the mountains behind them
    if (uPeaks.y > 0.0) {
      float big = smoothstep(-0.42, 0.5, noised(u * 1.9 + uSeed * 3.1).x + 0.35 * noised(u * 4.3 + uSeed).x);
      float e = smoothstep(uPeaks.z * 0.62, uPeaks.z * 1.12, r) * (1.0 - 0.35 * smoothstep(uPeaks.z * 1.5, uPeaks.z * 2.0, r));
      float m;
      if (uKind == 2) {
        float f = fbm(q / 1500.0, 5), w = fbm(q / 210.0, 5), j = worn(q / 150.0, 5, 1.0);
        m = 0.62 * terrace(smoothstep(0.36, 0.64, f + (w - 0.5) * 0.09), 3.0, 0.95);
        // (and towers standing by themselves, each on a skirt of its own rubble)
        vec2 c = cells(q / 1250.0); float d = c.x * (1.0 + 0.5 * (w - 0.5)) + 0.07 * (j - 0.4), s = 0.1 + 0.16 * fract(c.y * 7.3);
        float tall = (0.45 + 0.55 * c.y) * step(0.3, c.y);
        m = max(m, tall * (0.34 * smoothstep(s * 2.3, s, d) + 0.66 * smoothstep(s + 0.018, s - 0.018, d) * (0.94 + 0.08 * j)));
      }
      else if (uKind == 3) { vec2 c = cells(q / 440.0); float w = fbm(q / 110.0, 4); m = smoothstep(0.33, 0.17, c.x * (0.86 + 0.34 * w)) * (0.45 + 0.75 * c.y) * (0.86 + 0.3 * w); } // (pillars)
      else if (uKind == 4) { vec2 b = q / 46.0; vec2 i = floor(b); float k = h1(i), cl = smoothstep(0.38, 0.75, fbm(q / 800.0, 3)); vec2 f = abs(b - i - 0.5); m = step(max(f.x, f.y), 0.3 + 0.14 * h1(i + 5.0)) * (0.1 + 0.3 * k + 0.75 * pow(k, 5.0)) * (0.25 + cl) ; } // (a city)
      else m = worn(q / (uPeaks.z * 0.52), 10, uPeaks.w);
      if (uKind == 4) h = max(h, mix(uPeaks.x, uPeaks.y, m) * e * step(0.02, m));
      else if (uKind == 3) h = max(h, uPeaks.y * m * e - 20.0);
      else h = max(h, mix(-25.0, mix(uPeaks.x, uPeaks.y, (0.28 + 0.72 * big) * (uKind == 2 ? m : pow(m, 1.15) * 1.5)), e));
    }
    // and the one they're known for
    if (uHero.x > 0.0) {
      vec2 d = (p - uHeroAt) / uHero.y;
      float a = atan(d.y, d.x), l = length(d);
      float w = worn(q / (uHero.y * 0.75) + 3.3, 10, 1.0);
      float k;
      if (uHeroKind == 1) { float c = l * (1.0 + 0.05 * sin(a * 7.0 + uSeed) + 0.16 * (w - 0.4)); k = pow(sat(1.0 - c), 1.75) ; k = min(k, 0.86 - 0.05 * sin(a * 2.0)) * (1.0 + 0.1 * (w - 0.4) * smoothstep(0.0, 0.3, l)); } // (a volcano)
      else if (uHeroKind == 2) {
        float j = worn(q / 130.0, 5, 1.0), c = l * (1.0 + 0.12 * sin(a * 2.0 + uSeed) + 0.3 * (fbm(q / (uHero.y * 0.4), 5) - 0.5)) + 0.1 * (j - 0.4);
        float top = smoothstep(0.5, 0.455, c), step2 = smoothstep(0.6, 0.55, c), skirt = pow(sat(1.0 - c), 1.2);
        k = 0.46 * skirt + 0.18 * step2 + 0.5 * top * (0.96 + 0.07 * w);
        // (a spire or two broken away from it)
        for (int i = 0; i < 2; i++) { vec2 b = vec2(i == 0 ? 0.74 : -0.82, i == 0 ? 0.2 : -0.24); float z = length(d - b) * (1.0 + 0.3 * (j - 0.4)); k = max(k, 0.2 * smoothstep(0.3, 0.08, z) + (i == 0 ? 0.62 : 0.4) * smoothstep(0.085, 0.06, z)); }
      } // (a butte)
      else if (uHeroKind == 3) { float c = l * (1.0 + 0.1 * sin(a * 2.0 + uSeed)); k = sqrt(sat(1.0 - c * c)) * 0.9 * smoothstep(1.0, 0.72, c + 0.25 * (w - 0.5)) ; k *= 0.9 + 0.2 * w; } // (a dome of bare rock)
      else { float c = l * (1.0 + 0.2 * cos(a * 3.0 + uSeed * 2.0) + 0.1 * cos(a * 5.0 + 1.0)); float e = sat(1.0 - c); k = pow(e, 1.5) * 0.84 + (w - 0.3) * 0.5 * smoothstep(0.0, 0.3, e) * (1.0 - 0.62 * e); } // (a horn)
      float t = uHero.x * k;
      hero = smoothstep(0.02, 0.12, k);
      h = max(h, t - 30.0 * (1.0 - hero)) ;
    }
    return mix(-45.0, h, open);
  }
  vec2 spot(vec2 uv) { float a = (uv.x - 0.5) * 6.2831853, r = R0_ * pow(R1_ / R0_, uv.y); return vec2(cos(a), sin(a)) * r; }
  float rowOf(float r) { return log(r / R0_) / log(R1_ / R0_); }`.replace(/R0_/g, R0.toFixed(1)).replace(/R1_/g, R1.toFixed(1));
const QUAD = 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const PASS = {
  height: `${NOISE}${LAND}
    in vec2 vUv; out vec4 o;
    void main() {
      vec2 p = spot(vUv); float hero, x;
      float e = length(p) * 0.0016 + 0.4;
      float h = height(p, hero);
      o = vec4(h, (height(p + vec2(e, 0), x) - h) / e, (height(p + vec2(0, e), x) - h) / e, hero);
    }`,
  slope: `${NOISE}${LAND}
    in vec2 vUv; out vec4 o;
    void main() { vec2 p = spot(vUv); float x; o = vec4((height(p, x) - ${EYE.toFixed(1)}) / length(p), 0, 0, 1); }`,
  // (the highest so far, going out: then what's seen at any height is found in a few looks)
  most: `precision highp float; uniform sampler2D uMap; uniform int uStep; out vec4 o;
    void main() { ivec2 p = ivec2(gl_FragCoord.xy); float a = texelFetch(uMap, p, 0).r; if (p.y >= uStep) a = max(a, texelFetch(uMap, p - ivec2(0, uStep), 0).r); o = vec4(a, 0, 0, 1); }`,
  paint: `${NOISE}${LAND}
    uniform sampler2D uMap; uniform sampler2D uMost; uniform vec2 uSize; uniform vec2 uPix; uniform float uTop;
    uniform vec3 uSun; uniform vec3 uSunC; uniform vec3 uSkyC; uniform vec3 uHaze; uniform vec3 uAir; uniform vec4 uMist;
    uniform vec3 uRock; uniform vec3 uRock2; uniform vec3 uWood; uniform vec3 uWood2; uniform vec3 uGrass; uniform vec4 uFall; uniform vec3 uSnowC; uniform vec4 uTrees;
    in vec2 vUv; out vec4 o;
    float most(float u, int j) {
      float x = u * uSize.x - 0.5; float i = floor(x); int n = int(uSize.x);
      return mix(texelFetch(uMost, ivec2(int(i + float(n)) % n, j), 0).r, texelFetch(uMost, ivec2(int(i + 1.0) % n, j), 0).r, x - i);
    }
    // the row out at which the ground first stands this high (past the last of it: −1)
    float find(float u, float e) {
      int lo = 0, hi = int(uSize.y) - 1;
      if (most(u, hi) < e) return -1.0;
      for (int k = 0; k < 11 && lo < hi; k++) { int m = (lo + hi) / 2; if (most(u, m) >= e) hi = m; else lo = m + 1; }
      if (lo == 0) return 0.5 / uSize.y;
      float a = most(u, lo - 1), b = most(u, lo);
      return (float(lo) - 0.5 + sat((e - a) / max(1e-6, b - a))) / uSize.y;
    }
    vec3 shade(float u, float v, float e) {
      vec2 p = spot(vec2(u, v)); float r = length(p);
      vec4 m = texture(uMap, vec2(u, v));
      float h = ${EYE.toFixed(1)} + e * r;
      vec2 q = p + uSeed * 1731.0 + h * vec2(0.83, 0.61); // (changing up a cliff as well as along the ground)
      float n1 = fbm(q / 210.0, 4), n2 = fbm(q / 47.0, 4);
      // finer folds than the map holds: along the face too, so a cliff has them and not just a slope
      vec2 fq = vec2(u * 6.2831853 * r, h * 1.15);
      float steep = length(m.yz);
      float crag = sat((steep - 0.42) * 2.2);
      vec3 b1 = noised(fq / 31.0 + n1 * 3.0), b2 = noised(fq / 13.0 + n2 * 2.0), b3 = noised(vec2(fq.x / 9.0, fq.y / 26.0) + n2 * 3.0);
      vec2 along = vec2(-p.y, p.x) / r;
      float bump = (b1.y * 0.34 + b2.y * 0.3 + b3.y * 0.34) * crag;
      vec3 N = normalize(vec3(-m.y, 1.0, -m.z) + vec3(along.x, 0.0, along.y) * -bump * 0.85 + vec3(0.0, (b1.z + b2.z) * 0.22 * crag, 0.0));
      // its own shadow, and its neighbours'
      float sh = 1.0; vec2 sd = normalize(uSun.xz); float tl = uSun.y / length(uSun.xz);
      for (int i = 1; i <= 22; i++) {
        float t = 6.0 * pow(1.3, float(i)); vec2 s = p + sd * t; float sr = length(s);
        if (sr < ${R0.toFixed(1)} || sr > ${R1.toFixed(1)}) break;
        float g = texture(uMap, vec2(atan(s.y, s.x) * 0.15915494 + 0.5, rowOf(sr))).r;
        sh = min(sh, sat(0.5 + (h + 3.0 + t * tl - g) / (t * 0.11 + 5.0)));
      }
      float lit = max(0.0, dot(N, uSun)) * sh;
      float up = 0.5 + 0.5 * N.y;
      float hollow = sat(0.5 + 1.25 * (worn(q / 260.0, 4, 1.0) - 0.28)); // (gullies are darker)
      // what it's made of
      vec3 rock = mix(uRock, uRock2, sat(n1 * 1.6 - 0.3));
      if (uKind == 2) { float s = h / 19.0 + n1 * 1.6; rock = mix(uRock, uRock2, 0.5 + 0.5 * sin(s * 2.1) * sin(s * 0.73 + 1.0)); rock *= 0.9 + 0.22 * noised(vec2(h / 5.0, n1 * 3.0)).x; }
      else rock *= 0.82 + 0.3 * n2 + 0.14 * b2.x * crag;
      vec3 c = rock;
      float grassy = smoothstep(0.95, 0.5, steep + (n2 - 0.5) * 0.7) * smoothstep(uTrees.y * 1.5 + 60.0, uTrees.y * 0.9, h + (n1 - 0.5) * 120.0) * uTrees.w;
      c = mix(c, uGrass * (0.8 + 0.4 * n2), grassy);
      // trees: each a crown with a light side and a dark one, thinning out up at the tree line, none down the slides
      float line = uTrees.y + (n1 - 0.5) * uTrees.y * 0.55;
      float thick = smoothstep(line, line * 0.72 - 6.0, h) * smoothstep(1.5, 0.95, steep + (n2 - 0.5) * 0.5) * smoothstep(1.02 - uTrees.x, 1.12 - uTrees.x, fbm(q / 330.0 + 7.0, 3) + 0.34);
      float near = exp2(floor(log2(r) * 3.0) / 3.0); // (as they look from here, whatever the slope)
      vec2 tq = vec2(u * 6.2831853, e * 0.9) * near / uTrees.z + floor(log2(r) * 3.0) * 13.7;
      vec2 ce = cells(tq), cf = cells(tq * 0.43 + 5.0);
      float wood = thick * smoothstep(1.0 - thick, 1.25 - thick, 0.72 + 0.5 * ce.y);
      vec3 leaf = mix(uWood, uWood2, sat(cf.y * 0.7 + (n1 - 0.5)));
      leaf = mix(leaf, uFall.rgb, step(1.0 - uFall.a, fract(ce.y * 7.0 + cf.y)) * 0.9);
      leaf *= 0.62 + 0.75 * sat(1.0 - ce.x * 1.3) + 0.2 * (ce.y - 0.5);
      c = mix(c, leaf, wood);
      // snow: on what's level enough to hold it, further down in the gullies and on the cold side
      if (uCut.x > 0.0) {
        float s = h + (n1 - 0.5) * uCut.x * 0.5 + (0.45 - hollow) * uCut.x * 0.35 - dot(normalize(uSun.xz), N.xz) * uCut.x * 0.16;
        float hold = smoothstep(1.75, 0.75, steep * (0.72 + 0.5 * n2) + bump * 0.5);
        c = mix(c, uSnowC, smoothstep(uCut.x * 0.9, uCut.x * 1.12, s) * hold * (1.0 - wood * 0.6));
        lit = mix(lit, lit * 0.9 + 0.06, smoothstep(uCut.x, uCut.x * 1.2, s) * hold);
      }
      if (uKind == 4 && m.x > 24.0 && r > uPeaks.z * 0.6) { // (towers: floors of windows)
        float id = h1(floor(q / 46.0) + 3.0);
        c = mix(vec3(0.3, 0.34, 0.4), vec3(0.62, 0.6, 0.56), id);
        vec2 w = fract(vec2(u * 6.2831853 * r / 7.0, h / 5.0)); c *= 0.62 + 0.5 * step(0.35, w.x) * step(0.35, w.y);
        lit = 0.35 + 0.6 * sh * sat(0.5 + 0.5 * dot(normalize(vec2(id - 0.5, 0.3)), uSun.xz)); up = 0.8; hollow = 0.9;
      }
      vec3 col = c * (uSunC * lit + uSkyC * (0.35 + 0.65 * up) * hollow + uSunC * 0.07 * (1.0 - N.y));
      // the air in between: thick and pale low down, thin and blue high up
      float air = 1.0 - exp(-max(0.0, r - uMist.x) / uMist.y * exp(-max(0.0, h) / uMist.w));
      vec3 hz = mix(uHaze, uAir, sat(h / (uMist.w * 1.6)) * 0.75);
      hz += uSunC * 0.05 * pow(sat(dot(normalize(vec3(p.x, h, p.y)), uSun)), 4.0);
      col = mix(col, hz, air);
      // (and what lies in the valleys: the same haze the course's own trees stand in, so the one runs on into the other)
      col = mix(col, uHaze, (1.0 - exp(-max(0.0, r - 250.0) / 1000.0)) * exp(-max(0.0, h - 6.0) / (26.0 + 60.0 * uMist.z)));
      float mist = smoothstep(0.014 + 0.04 * uMist.z, -0.002, e + (fbm(vec2(u * 40.0, e * 60.0) + uSeed, 4) - 0.5) * 0.03 * uMist.z);
      return mix(col, uHaze, sat(mist * (0.35 + 0.65 * uMist.z)));
    }
    void main() {
      float u = vUv.x, e = mix(${LOW.toFixed(4)}, uTop, vUv.y);
      float px = uPix.y * (uTop - ${LOW.toFixed(4)});
      float sky = most(u, int(uSize.y) - 1);
      // treetops along every wooded edge: the edge looked at is a tree's height above the ground
      float v = find(u, min(e, sky - 1e-5));
      vec2 p = spot(vec2(u, v)); float r = length(p), h = ${EYE.toFixed(1)} + min(e, sky) * r;
      float arc = u * 6.2831853 * r / (uTrees.z * 0.8); float i = floor(arc), f = arc - i - 0.5;
      float crown = mix(1.0 - abs(f) * (1.3 + h1(vec2(i, 9.0))), sqrt(max(0.0, 1.0 - 3.6 * f * f)) * 0.6, uCut.y) * (0.45 + 0.75 * h1(vec2(i, floor(r / 160.0))));
      float woody = uTrees.x * smoothstep(uTrees.y, uTrees.y * 0.7, h) * (uKind == 4 ? 0.0 : 1.0);
      float tall = max(0.0, crown) * uTrees.z * 1.15 * woody / r;
      float e2 = e - tall;
      float cover = sat((sky - e2) / px + 0.5);
      if (cover <= 0.0) { o = vec4(0.0); return; }
      float v2 = find(u, min(e2, sky - 1e-5));
      if (e < sky && length(spot(vec2(u, v2))) > r * 0.93) { v2 = v; e2 = e; } // (only along an edge: not all over the slope behind it)
      vec3 c = shade(u, v2, min(e2, sky));
      c = sqrt(max(c, 0.0) / 1.4);
      o = vec4(c + (h1(gl_FragCoord.xy) - 0.5) / 255.0, cover);
    }`,
};

/** What a country's horizon is, filled in: see FAR in horizons.js for what each part means. */
const fill = (F) => ({
  kind: 'worn', hills: [20, 70], soft: 0.35, peaks: null, sharp: 1, snow: 0, trees: 1, line: 260, crown: 9, grassy: 0.8, mist: 0.6, clear: 5200, high: 420, from: 500,
  rock: '#77746e', rock2: '#5b5a58', wood: '#24402b', wood2: '#35542f', grass: '#6c7c46', fall: ['#c98a2c', 0], ...F,
});
const KINDS = { worn: 0, mesa: 2, pillars: 3, city: 4 };
const HEROES = { horn: 0, cone: 1, butte: 2, dome: 3 };

export class Backdrop {
  constructor(renderer) {
    this.renderer = renderer;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    this.mats = {};
    this.size = [0, 0];
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      uniforms: { uPic: { value: null } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D uPic; varying vec2 vUv;
        void main() {
          // (where it joins up with itself, the picture's coordinate jumps: its own slope there, not the jump's)
          vec2 a = vec2(fract(vUv.x + 0.5) - 0.5, vUv.y);
          vec2 dx = dFdx(vUv), dy = dFdy(vUv);
          vec4 t = textureGrad(uPic, vUv, dx, dy);
          if (t.a < 0.004) discard;
          gl_FragColor = vec4(t.rgb * t.rgb * 1.4, t.a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -60; // (the first of the see-through things: everything else see-through is nearer)
    this.mesh.name = 'backdrop';
  }

  mat(name, uniforms) {
    return (this.mats[name] ??= new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: QUAD, fragmentShader: PASS[name], uniforms }));
  }

  draw(name, to, uniforms, strips = 1) {
    const m = this.mat(name, Object.fromEntries(Object.keys(uniforms).map((k) => [k, { value: null }])));
    for (const k in uniforms) m.uniforms[k].value = uniforms[k];
    this.quad.material = m;
    const r = this.renderer;
    to.scissorTest = strips > 1;
    for (let i = 0; i < strips; i++) {
      if (strips > 1) to.scissor.set(Math.floor((to.width * i) / strips), 0, Math.ceil(to.width / strips) + 1, to.height);
      r.setRenderTarget(to);
      r.render(this.scene, this.cam);
      if (strips > 1) r.getContext().flush();
    }
  }

  /**
   * Make a hole's horizon. F: what it's like (horizons.js). o: { seed, at: {x, y} the middle of the hole, ahead: which way it plays (radians, as x → z), hero: bearing for the
   * famous one off that, open: (bearing) → 0…1 how much land there is that way, sun, sunC, skyC, haze, air (colours), fine: 0…1 }
   */
  bake(F0, o) {
    const F = fill(F0);
    const r = this.renderer;
    const big = Math.min(r.capabilities.maxTextureSize, LITE.on ? 4096 : 8192);
    const [W, H] = LITE.on ? [2048, 512] : [3072, 1024];
    const t0 = performance.now();
    const was = { rt: r.getRenderTarget(), auto: r.autoClear, tone: r.toneMapping, shadow: r.shadowMap.autoUpdate, xr: r.xr.enabled };
    r.autoClear = false;
    r.shadowMap.autoUpdate = false;
    const rt = (w, h, type, filter, format = THREE.RGBAFormat) => new THREE.WebGLRenderTarget(w, h, { type, format, minFilter: filter, magFilter: filter, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, depthBuffer: false });
    // how much land there is each way
    const N = 256;
    const open = new Uint8Array(N * 4);
    for (let i = 0; i < N; i++) open.fill(Math.round(255 * Math.max(0, Math.min(1, o.open ? o.open(((i + 0.5) / N - 0.5) * Math.PI * 2) : 1))), i * 4, i * 4 + 4);
    const openT = new THREE.DataTexture(open, N, 1);
    openT.wrapS = THREE.RepeatWrapping;
    openT.minFilter = openT.magFilter = THREE.LinearFilter;
    openT.needsUpdate = true;
    const hero = F.hero || null;
    const ha = o.ahead + (o.hero ?? 0);
    const P = F.peaks || [0, 0, 3000];
    const land = {
      uSeed: (o.seed % 97) + 0.37, uKind: KINDS[F.kind] ?? 0, uOpen: openT,
      uHills: new THREE.Vector4(F.hills?.[0] ?? 0, F.hills?.[1] ?? 0, F.soft, 0),
      uPeaks: new THREE.Vector4(P[0], P[1], P[2] ?? 3000, F.sharp),
      uCut: new THREE.Vector4(F.snow, F.round ? 1 : 0, 0, 0),
      uHero: new THREE.Vector4(hero?.h ?? 0, hero?.w ?? 1, 0, 0),
      uHeroAt: new THREE.Vector2(Math.cos(ha), Math.sin(ha)).multiplyScalar(hero?.r ?? 1),
      uHeroKind: HEROES[hero?.kind] ?? 0,
    };
    const map = rt(W, H, THREE.HalfFloatType, THREE.LinearFilter);
    this.draw('height', map, land, 4);
    // (finely: a gentle slope a long way off rises by very little from one row to the next)
    const fine = r.extensions.has('EXT_color_buffer_float') ? THREE.FloatType : THREE.HalfFloatType;
    let a = rt(W, H, fine, THREE.NearestFilter, THREE.RedFormat);
    let b = rt(W, H, fine, THREE.NearestFilter, THREE.RedFormat);
    this.draw('slope', a, land, 4);
    for (let s = 1; s < H; s *= 2) {
      this.draw('most', b, { uMap: a.texture, uStep: s });
      [a, b] = [b, a];
    }
    // (as tall as it need be)
    const top = Math.min(0.5, 0.012 + Math.max((F.hills?.[1] ?? 0) * 1.15 / 1300, (P[1] * 1.45) / P[2] / 1.0, hero ? (hero.h * 1.22) / (hero.r - hero.w * 0.12) : 0));
    const w = big;
    const h = Math.min(1024, Math.ceil(((top - LOW) * w) / (Math.PI * 2) / 8) * 8);
    if (!this.pic || this.pic.width !== w || this.pic.height !== h) {
      this.pic?.dispose();
      this.pic = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, depthBuffer: false, anisotropy: 4 });
    }
    const C = (c) => (c?.isColor ? new THREE.Vector3(c.r, c.g, c.b) : C(new THREE.Color(c)));
    const fallC = C(F.fall[0]);
    this.draw('paint', this.pic, {
      ...land, uMap: map.texture, uMost: a.texture, uSize: new THREE.Vector2(W, H), uPix: new THREE.Vector2(1 / w, 1 / h), uTop: top,
      uSun: o.sun, uSunC: C(o.sunC), uSkyC: C(o.skyC), uHaze: C(o.haze), uAir: C(o.air), uMist: new THREE.Vector4(F.from, F.clear, F.mist, F.high),
      uRock: C(F.rock), uRock2: C(F.rock2), uWood: C(F.wood), uWood2: C(F.wood2), uGrass: C(F.grass), uFall: new THREE.Vector4(fallC.x, fallC.y, fallC.z, F.fall[1]),
      uSnowC: new THREE.Vector3(0.92, 0.95, 1), uTrees: new THREE.Vector4(F.trees, F.line, F.crown, F.grassy),
    }, 8);
    this.pic.scissorTest = false;
    r.setRenderTarget(was.rt);
    r.autoClear = was.auto;
    r.shadowMap.autoUpdate = was.shadow;
    for (const t of [map, a, b, openT]) t.dispose();
    this.hang(top);
    this.at = o.at;
    this.mesh.position.set(o.at.x, 0, o.at.y);
    this.mesh.material.uniforms.uPic.value = this.pic.texture;
    this.took = Math.round(performance.now() - t0);
    return this.mesh;
  }

  /** The ring the picture hangs on. */
  hang(top) {
    if (this.top === top) return;
    this.top = top;
    const n = 120;
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const a = (i / n - 0.5) * Math.PI * 2;
      for (const k of [0, 1]) {
        pos.push(Math.cos(a) * RING, EYE + RING * (k ? top : LOW), Math.sin(a) * RING);
        uv.push(i / n, k);
      }
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.mesh.geometry.dispose();
    this.mesh.geometry = g;
  }

  /** Keep it as far off as it's meant to be: it comes most of the way along with you. */
  follow(p) {
    if (!this.at) return;
    this.mesh.position.set(this.at.x + (p.x - this.at.x) * 0.72, Math.max(0, p.y - EYE) * 0.72, this.at.y + (p.z - this.at.y) * 0.72);
  }
}
