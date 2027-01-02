// The golf bag your caddie carries: a tour player's, as tall as his hip, in your colours, with your clubs' heads and knitted covers stood in the top of it.
import * as THREE from 'three';
import { light } from './figure.js';
import { YD } from './physics.js';

const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));

/** Several shapes as one, each its own colour: [geometry, where, which colour]. Colours are numbers into the palette, so it can be painted again. */
function gather(parts) {
  const [pos, nor, who, idx] = [[], [], [], []];
  for (const [g, m, c] of parts) {
    const base = pos.length / 3;
    const q = g.clone().applyMatrix4(m);
    const [P, N] = [q.attributes.position, q.attributes.normal];
    for (let i = 0; i < P.count; i++) {
      pos.push(P.getX(i), P.getY(i), P.getZ(i));
      nor.push(N.getX(i), N.getY(i), N.getZ(i));
      who.push(c);
    }
    if (q.index) for (let i = 0; i < q.index.count; i++) idx.push(base + q.index.getX(i));
    else for (let i = 0; i < P.count; i++) idx.push(base + i);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3));
  out.setIndex(idx);
  out.userData.who = who;
  return out;
}

/** A pillow of a pocket: a box with its edges and corners rounded well over. */
function pillow(w, h, d, r = 0.03, n = 5) {
  const g = new THREE.BoxGeometry(w, h, d, n, n, n);
  const P = g.attributes.position;
  const [a, b, c] = [w / 2 - r, h / 2 - r, d / 2 - r];
  const v = new THREE.Vector3();
  const q = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i);
    q.set(THREE.MathUtils.clamp(v.x, -a, a), THREE.MathUtils.clamp(v.y, -b, b), THREE.MathUtils.clamp(v.z, -c, c));
    v.sub(q).normalize().multiplyScalar(r).add(q);
    P.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** An iron's head and hosel, on the end of a bit of shaft, head up. */
function ironParts(x, z, up, turn, lean) {
  const s = new THREE.Shape();
  s.moveTo(-0.006, 0).quadraticCurveTo(-0.014, 0.012, 0.002, 0.018).lineTo(0.058, 0.044).quadraticCurveTo(0.078, 0.046, 0.077, 0.02).quadraticCurveTo(0.074, 0.002, 0.05, -0.002).lineTo(-0.006, 0);
  const head = new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: true, bevelSize: 0.0035, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 5 });
  const at = M(x, up, z, lean, turn, 0);
  return [
    [new THREE.CylinderGeometry(0.0048, 0.0048, 0.2, 7), at.clone().multiply(M(0, -0.1, 0)), 6],
    [new THREE.CylinderGeometry(0.0068, 0.0075, 0.045, 8), at.clone().multiply(M(0, 0.0, 0)), 5],
    [head, at.clone().multiply(M(0.004, 0.028, -0.004, 0.1, 0, 0.16)), 5],
  ];
}

/** A wood in its cover: a fat mitten of a thing with a long ribbed neck. */
function coverParts(x, z, up, size, colour, lean, turn) {
  const at = M(x, up, z, lean, turn, 0);
  const neck = [];
  for (let i = 0; i <= 14; i++) neck.push(new THREE.Vector2(0.017 + 0.006 * (i / 14) + 0.0014 * (i % 2), -0.2 + i * 0.0155));
  const lump = new THREE.SphereGeometry(0.058 * size, 16, 12);
  lump.scale(0.86, 0.8, 1.08).translate(0, 0.045 * size, 0.022 * size);
  return [
    [new THREE.LatheGeometry(neck, 12), at, colour],
    [new THREE.TorusGeometry(0.0235, 0.005, 6, 14), at.clone().multiply(M(0, -0.012, 0, Math.PI / 2)), 2],
    [lump, at, colour],
    [new THREE.SphereGeometry(0.0592 * size, 16, 6, 0, 6.2832, 1.25, 0.36).scale(0.86, 0.8, 1.08).translate(0, 0.045 * size, 0.022 * size), at, 2],
  ];
}

const DARK = '#1d1f23';
export function makeTourBag() {
  const parts = [];
  // palette: 0 its body, 1 panels, 2 trim, 3 dark (base, straps, lining), 4 towel, 5 steel, 6 shafts, 7 covers' second colour
  const tube = (r0, r1, h, y, c, n = 30) => {
    const g = new THREE.CylinderGeometry(r1, r0, h, n, 3, true);
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) P.setZ(i, P.getZ(i) * 0.9);
    parts.push([g, M(0, y + h / 2, 0), c]);
  };
  tube(0.122, 0.124, 0.06, 0, 3);
  parts.push([new THREE.CircleGeometry(0.122, 24), M(0, 0.004, 0, Math.PI / 2), 3]);
  tube(0.119, 0.118, 0.66, 0.06, 0);
  tube(0.1225, 0.1225, 0.022, 0.07, 2);
  tube(0.1225, 0.1225, 0.02, 0.655, 2);
  tube(0.119, 0.13, 0.14, 0.7, 1);
  parts.push([new THREE.TorusGeometry(0.1285, 0.0105, 8, 32).scale(1, 0.9, 1), M(0, 0.842, 0, Math.PI / 2), 3]);
  parts.push([new THREE.CircleGeometry(0.125, 24), M(0, 0.8, 0, -Math.PI / 2), 3]);
  for (const a of [0, 1.05, 2.1]) parts.push([new THREE.BoxGeometry(0.236, 0.05, 0.007), M(0, 0.815, 0, 0, a, 0), 3]);
  // pockets: a tall one down each side for clothes, two at the front, and the little one on top
  for (const s of [-1, 1]) {
    parts.push([pillow(0.07, 0.5, 0.17, 0.03), M(s * 0.125, 0.37, -0.005, 0, 0, 0), 1]);
    parts.push([new THREE.BoxGeometry(0.004, 0.4, 0.006), M(s * 0.161, 0.38, 0.035, 0, 0, 0), 3]);
  }
  parts.push([pillow(0.175, 0.25, 0.085, 0.032), M(0, 0.22, 0.132), 1]);
  parts.push([pillow(0.155, 0.17, 0.07, 0.028), M(0, 0.46, 0.128), 1]);
  parts.push([new THREE.BoxGeometry(0.14, 0.007, 0.004), M(0, 0.325, 0.176), 3], [new THREE.BoxGeometry(0.12, 0.007, 0.004), M(0, 0.53, 0.163), 3]);
  parts.push([new THREE.BoxGeometry(0.176, 0.014, 0.012), M(0, 0.255, 0.17), 2]);
  // straps down his back of it, and the handle
  for (const s of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.05, 0.74, -0.118), new THREE.Vector3(s * 0.075, 0.68, -0.185), new THREE.Vector3(s * 0.07, 0.5, -0.2), new THREE.Vector3(s * 0.05, 0.34, -0.165), new THREE.Vector3(s * 0.03, 0.26, -0.112)]);
    const g = new THREE.TubeGeometry(c, 16, 0.019, 6).applyMatrix4(new THREE.Matrix4());
    parts.push([g, M(), 3]);
  }
  parts.push([new THREE.TorusGeometry(0.045, 0.009, 6, 14, Math.PI), M(0.0, 0.715, 0.122, 0.3, 0, 0), 3]);
  // a towel over the rim, with its end hanging
  const cloth = new THREE.PlaneGeometry(0.15, 0.34, 8, 8);
  {
    const P = cloth.attributes.position;
    for (let i = 0; i < P.count; i++) P.setZ(i, Math.sin(P.getX(i) * 62) * 0.009 * (0.6 - P.getY(i)) + 0.004);
    cloth.computeVertexNormals();
  }
  const other = cloth.clone().rotateY(Math.PI).translate(0, 0, -0.006);
  for (const g of [cloth, other]) parts.push([g, M(0.098, 0.685, 0.113, -0.06, 0.72, 0), 4]);
  // an umbrella in its sleeve
  parts.push([new THREE.CylinderGeometry(0.021, 0.014, 0.74, 10), M(-0.102, 0.45, 0.095, 0.02, 0, 0.03), 2], [new THREE.CylinderGeometry(0.011, 0.011, 0.13, 8), M(-0.113, 0.87, 0.101, 0.02, 0, 0.03), 3]);
  // the clubs
  parts.push(...coverParts(-0.05, -0.06, 1.1, 1.12, 0, -0.06, 2.4), ...coverParts(0.012, -0.07, 1.06, 0.92, 7, -0.03, 3.3), ...coverParts(0.066, -0.05, 1.02, 0.78, 1, -0.02, 4));
  const spots = [[-0.075, 0.0], [-0.035, -0.008], [0.006, -0.012], [0.045, -0.004], [0.083, 0.004], [-0.06, 0.05], [-0.02, 0.056], [0.022, 0.058], [0.06, 0.05]];
  spots.forEach(([x, z], i) => parts.push(...ironParts(x, z, 1.02 - i * 0.012 + (i % 2) * 0.012, 0.5 + i * 0.7, 0.05 * (i % 3) - 0.03)));
  parts.push([pillow(0.11, 0.045, 0.05, 0.018), M(0.01, 0.985, 0.088, 0, 0.3, 0.08), 7], [new THREE.CylinderGeometry(0.005, 0.005, 0.2, 7), M(-0.03, 0.88, 0.084), 6]);
  const all = gather(parts);
  const who = all.userData.who;
  // (steel in one, everything else in another)
  const steel = all.clone();
  const soft = all;
  const I = all.index.array;
  const split = (want) => Array.from(I).filter((_, i) => want(who[I[i - (i % 3)]]));
  const metal = split((c) => c === 5 || c === 6);
  const rest = split((c) => c !== 5 && c !== 6);
  steel.setIndex(metal);
  soft.setIndex(rest);
  const mats = [new THREE.MeshStandardMaterial({ name: 'bag', vertexColors: true, roughness: 0.62, side: THREE.DoubleSide }), new THREE.MeshStandardMaterial({ name: 'bagsteel', vertexColors: true, roughness: 0.3, metalness: 0.95 })];
  for (const m of mats) light(m, { alone: true });
  const body = new THREE.Group();
  for (const [g, m] of [[soft, mats[0]], [steel, mats[1]]]) {
    const o = new THREE.Mesh(g, m);
    o.castShadow = o.receiveShadow = true;
    body.add(o);
  }
  body.scale.setScalar(YD === 0.9144 ? 1 / YD : 1);
  const group = new THREE.Group();
  group.add(body);
  group.userData.body = body;
  group.userData.paint = ({ main = '#f2f1ec', panel = '#1f2a44', trim = '#c9a552', towel = '#f4f3ee', cover = '#8f2f33' } = {}) => {
    const pal = [main, panel, trim, DARK, towel, '#c9ccd0', '#aeb2b8', cover].map((c) => new THREE.Color(c));
    for (const g of [soft, steel]) {
      const C = g.attributes.color;
      for (let i = 0; i < C.count; i++) C.setXYZ(i, pal[who[i]].r, pal[who[i]].g, pal[who[i]].b);
      C.needsUpdate = true;
    }
  };
  group.userData.paint();
  return group;
}
