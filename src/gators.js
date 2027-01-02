// Alligators, on the courses where there'd be some: one asleep on the bank in the sun, now and then another out in the water with
// only its eyes, its nose and the ridge of its back showing, going along no faster than it has to. On a few holes, never many, always
// well away from where anybody walks, and nothing at all to do with play. Each is one small mesh.
import * as THREE from 'three';
import { mulberry32 } from './util.js';
import { surfaceAt } from './course.js';

const HOME = { heron: 0.45, limpkin: 0.6, moss: 0.35 }; // (on how many of a course's holes)
const LONG = 3.3; // (yards, nose to tail: ten feet)
const mix = (a, b, k) => a + (b - a) * k;
const at = (rows, s) => {
  for (let i = 1; i < rows.length; i++) if (s <= rows[i][0]) {
    const k = (s - rows[i - 1][0]) / (rows[i][0] - rows[i - 1][0]);
    const e = k * k * (3 - 2 * k);
    return rows[i].map((v, j) => mix(rows[i - 1][j], v, e));
  }
  return rows.at(-1);
};
// how far along (0 the nose, 1 the tip of the tail), half as wide, how high its back is, how low its belly: in shares of its length
const BODY = [
  [0, 0.012, 0.017, 0.004], [0.012, 0.024, 0.023, 0.002], [0.045, 0.026, 0.021, 0.002], [0.09, 0.03, 0.024, 0.002], [0.115, 0.042, 0.036, 0.001], [0.14, 0.05, 0.038, 0], [0.175, 0.045, 0.036, 0], [0.21, 0.04, 0.04, 0.002],
  [0.28, 0.064, 0.056, 0.001], [0.37, 0.078, 0.063, 0], [0.45, 0.07, 0.06, 0], [0.52, 0.045, 0.053, 0.002], [0.6, 0.031, 0.05, 0.002], [0.72, 0.02, 0.043, 0.002], [0.86, 0.01, 0.031, 0.002], [1, 0.001, 0.008, 0.004],
];
/** One of them, lying along z with its nose toward +z, its belly on the ground. */
function shape() {
  const v = [];
  const c = [];
  const s1 = [];
  const ix = [];
  const r = mulberry32(5);
  const back = new THREE.Color('#33382c');
  const side = new THREE.Color('#4d4f3a');
  const pale = new THREE.Color('#a39a78');
  const col = new THREE.Color();
  const N = 92;
  const M = 22;
  for (let i = 0; i <= N; i++) {
    const s = i / N;
    const [, w, top, low] = at(BODY, s);
    const body = s > 0.2 ? 1 : 0;
    for (let j = 0; j <= M; j++) {
      const a = (j / M) * Math.PI * 2; // (from underneath, round)
      const up = -Math.cos(a);
      const x = Math.sin(a) * w * (1 - 0.12 * Math.max(0, up) * (s > 0.5 ? 1 : 0.3));
      const mid = (top + low) / 2;
      // (flat below, and broad across the back)
      let y = mid + Math.sign(up) * Math.abs(up) ** (up < 0 ? 0.55 : 0.8) * (top - mid);
      // (the plates along its back, in rows; two ridges down the tail that come together)
      const across = Math.sin(a);
      if (body && up > 0.15) {
        const row = Math.abs((i % 2 ? 1 : 0.1) * Math.cos(across * Math.PI * (s > 0.52 ? 1 : 3)));
        y += (s > 0.52 ? 0.0125 * (Math.abs(across) < 0.5 ? 1 : 0) * (1 - (s - 0.52) * 0.8) : 0.0065) * row * (0.8 + r() * 0.4);
      }
      // (the eyes stand up off its head, and the end of its nose does too)
      for (const q of [-1, 1]) y += 0.0165 * Math.exp(-(((s - 0.128) / 0.011) ** 2) - ((x - q * 0.021) / 0.0085) ** 2);
      if (up > 0) y += 0.007 * Math.exp(-(((s - 0.014) / 0.01) ** 2) - (x / 0.012) ** 2);
      v.push(x * LONG, y * LONG, (0.42 - s) * LONG);
      s1.push(s);
      col.copy(side).lerp(back, Math.max(0, up)).lerp(pale, Math.max(0, -up - 0.25) * 0.9);
      if (up > -0.15 && up < 0.2 && s < 0.17) col.lerp(pale, 0.45); // (along its jaw)
      const k = 0.78 + r() * 0.4 - (i % 2 ? 0 : 0.12) * body;
      c.push(col.r * k, col.g * k, col.b * k);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
    const a = i * (M + 1) + j;
    ix.push(a, a + M + 1, a + 1, a + 1, a + M + 1, a + M + 2);
  }
  const body = ix.length; // (all you'd see of one in the water)
  // its legs: out to the side, down at the elbow, and a flat foot
  for (const [s, q, f] of [[0.25, 1, 0.35], [0.25, -1, 0.1], [0.455, 1, -0.55], [0.455, -1, -0.3]]) {
    const w0 = at(BODY, s)[1];
    const way = [[w0 * 0.55, 0.03, 0, 0.021], [w0 + 0.018, 0.031, f * 0.02, 0.018], [w0 + 0.046, 0.014, f * 0.06, 0.0125], [w0 + 0.056, 0.006, f * 0.06 + 0.03, 0.014], [w0 + 0.062, 0.003, f * 0.06 + 0.052, 0.008]];
    const o = v.length / 3;
    way.forEach(([x, y, z, rad], i) => {
      for (let j = 0; j < 7; j++) {
        const a = (j / 7) * Math.PI * 2;
        const flat = i > 2 ? 0.3 : 1;
        v.push((x * q + Math.cos(a) * rad * (i > 2 ? 1.1 : 0.5)) * LONG, Math.max(0.001, y + Math.sin(a) * rad * flat) * LONG, (0.42 - s + z + (i < 3 ? Math.cos(a) * rad * 0.8 : 0)) * LONG);
        s1.push(s);
        const k = 0.75 + r() * 0.35;
        c.push(side.r * k * 0.85, side.g * k * 0.85, side.b * k * 0.85);
      }
      if (i) for (let j = 0; j < 7; j++) {
        const a = o + (i - 1) * 7 + j;
        const b = o + (i - 1) * 7 + ((j + 1) % 7);
        if (q > 0) ix.push(a, b, a + 7, b, b + 7, a + 7);
        else ix.push(a, a + 7, b, b, a + 7, b + 7);
      }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(s1, 1));
  g.setIndex(ix);
  g.computeVertexNormals();
  const swim = g.clone();
  swim.setIndex(ix.slice(0, body));
  return { dry: g, swim };
}
/** uSwim: how hard its tail's going; uBend: how it's lying. */
function hide(wet) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: wet ? 0.32 : 0.78, metalness: 0, side: THREE.DoubleSide });
  m.userData.u = { uT: { value: 0 }, uSwim: { value: 0 }, uBend: { value: 0 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.userData.u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aS; uniform float uT, uSwim, uBend;').replace('#include <begin_vertex>', `#include <begin_vertex>
      float q = max(0., aS - .3);
      transformed.x += uBend * (q * q * 2.6 - max(0., .2 - aS) * .5) + uSwim * sin(aS * 8. - uT * 2.3) * (.02 + q * q * .62);
      transformed.y += (1. - step(.001, uSwim)) * sin(uT * .8) * .006 * smoothstep(.2, .36, aS) * (1. - smoothstep(.42, .55, aS)) * step(.06, position.y);`);
  };
  m.customProgramCacheKey = () => 'gator';
  return m;
}
/** What it leaves on the water behind it: two long faint lines, opening out. */
function wake() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d');
  for (let y = 0; y < 256; y++) {
    const k = y / 256;
    const a = (1 - k) ** 1.5 * Math.min(1, k * 14);
    for (const q of [-1, 1]) for (const [off, w, s] of [[0, 4, 0.8], [-7, 6, 0.3]]) {
      const x = 64 + q * (8 + k * 46 + off);
      const f = g.createLinearGradient(x - w, 0, x + w, 0);
      f.addColorStop(0, 'rgba(225,235,238,0)');
      f.addColorStop(0.5, `rgba(225,235,238,${a * s})`);
      f.addColorStop(1, 'rgba(225,235,238,0)');
      g.fillStyle = f;
      g.fillRect(x - w, y, w * 2, 1);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 6.4).rotateX(-Math.PI / 2).translate(0, 0, -2.4), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.34, depthWrite: false, fog: true }));
  m.renderOrder = 3;
  return m;
}
function shade() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const f = g.createRadialGradient(32, 32, 4, 32, 32, 31);
  f.addColorStop(0, 'rgba(8,14,6,.62)');
  f.addColorStop(0.55, 'rgba(8,14,6,.4)');
  f.addColorStop(1, 'rgba(8,14,6,0)');
  g.fillStyle = f;
  g.fillRect(0, 0, 64, 64);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 3.9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  m.renderOrder = 2;
  return m;
}
const inside = (p, x, y) => {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i].y > y !== p[j].y > y && x < ((p[j].x - p[i].x) * (y - p[i].y)) / (p[j].y - p[i].y) + p[i].x) c = !c;
  return c;
};
const edge = (p, x, y) => p.reduce((m, q) => Math.min(m, Math.hypot(q.x - x, q.y - y)), 1e9);
let G = null;

/**
 * Whatever's about on this hole, or null. T: the ground (hole.terrain). all: on any hole with water fit for one. Gives a group; group.userData.go(t) moves them along.
 */
export function gators(hole, T, all = false) {
  const paths = (hole.waterEdges || []).map((q) => (q && !q.island ? q.pts.map(([x, y]) => ({ x, y })) : []));
  const share = HOME[hole.land];
  const r = mulberry32((hole.number || 1) * 7717 + (hole.land || '').length * 101);
  if (!share || !paths.some((p) => p.length) || (!all && r() > share)) return null;
  const group = new THREE.Group();
  G ||= shape();
  const green = { x: hole.green.cx, y: hole.green.cy };
  const tee = hole.tee;
  // (somewhere along what you look at as you play it: nearer the green than the tee, for choice)
  const near = (q) => Math.hypot(q.x - green.x, q.y - green.y);
  const safe = (x, y) => ['rough', 'deep', 'native', 'scrub'].includes(surfaceAt(hole, x, y)) && Math.hypot(x - tee.x, y - tee.y) > 28 && near({ x, y }) > (hole.green.r || Math.max(hole.green.rx || 12, hole.green.ry || 12)) + 9;
  // asleep on the bank
  const spots = [];
  paths.forEach((p, k) => {
    if (hole.waterEdges[k]?.walled) return;
    p.forEach((q, i) => {
      if (i % 3 || near(q) > 190) return;
      const a = p[(i + 2) % p.length];
      const d = Math.hypot(a.x - q.x, a.y - q.y) || 1;
      for (const s of [1, -1]) {
        const [nx, ny] = [(-(a.y - q.y) / d) * s, ((a.x - q.x) / d) * s];
        const [x, y] = [q.x + nx * 2.1, q.y + ny * 2.1];
        if (inside(p, x, y) || paths.some((o) => edge(o, x, y) < 1.5) || !safe(x, y)) continue;
        const along = Math.atan2(a.x - q.x, a.y - q.y);
        const hs = [-1.5, 0, 1.5].map((f) => T.heightAt(x + Math.sin(along) * f, y + Math.cos(along) * f));
        const lean = T.heightAt(x + nx * 0.5, y + ny * 0.5) - T.heightAt(x - nx * 0.5, y - ny * 0.5);
        const wl = T.waterLevelAt(q.x, q.y);
        if (Math.abs(hs[0] - hs[2]) > 0.7 || Math.abs(lean) > 0.42 || (wl != null && hs[1] - wl > 1.5)) continue;
        if (hole.trees?.some((t) => Math.hypot(t.x - x, t.y - y) < 2.4)) continue;
        spots.push({ x, y, along, nx, ny, v: near(q) + r() * 60 });
      }
    });
  });
  spots.sort((a, b) => a.v - b.v);
  const S = spots[0];
  const dry = hide(false);
  if (S) {
    const m = new THREE.Mesh(G.dry, dry);
    const turn = S.along + (r() < 0.5 ? Math.PI : 0) + (r() - 0.5) * 0.5;
    const h = (f) => T.heightAt(S.x + Math.sin(turn) * f, S.y + Math.cos(turn) * f);
    const side = (f) => T.heightAt(S.x + Math.cos(turn) * f, S.y - Math.sin(turn) * f);
    m.position.set(S.x, T.heightAt(S.x, S.y) + 0.012, S.y);
    m.rotation.set(-Math.atan2(h(1) - h(-1), 2), turn, Math.atan2(side(0.5) - side(-0.5), 1), 'YXZ');
    dry.userData.u.uBend.value = (r() - 0.5) * 1.5;
    const d = shade();
    d.position.copy(m.position).y += 0.02;
    d.rotation.copy(m.rotation);
    group.add(d, m);
    group.userData.bank = S;
  }
  // and one in the water
  const big = paths.map((p, k) => {
    const c = p.reduce((a, q) => ({ x: a.x + q.x / p.length, y: a.y + q.y / p.length }), { x: 0, y: 0 });
    return { k, p, c, room: !p.length ? 0 : inside(p, c.x, c.y) ? edge(p, c.x, c.y) : 0 };
  }).filter((q) => q.room > 7 && near(q.c) < 260).sort((a, b) => near(a.c) - near(b.c))[0];
  let swim = null;
  if (big && (all || r() < 0.6)) {
    const wet = hide(true);
    const m = new THREE.Mesh(G.swim, wet);
    const w = wake();
    const level = (T.waterLevelAt(big.c.x, big.c.y) ?? 0) + 0.04;
    m.frustumCulled = w.frustumCulled = false;
    group.add(m, w);
    const far = Math.min(big.room - 3.5, 20);
    const from = r() * 6.28;
    const way = r() < 0.5 ? 1 : -1;
    // (round its own pond, a slow lap of several minutes, drifting to a stop every so often)
    swim = (t) => {
      const u = t * 0.42;
      const k = u - 2.6 * Math.sin(u / 5.2); // (hurrying a little, then hardly moving)
      const go = 1 - 0.5 * Math.cos(u / 5.2);
      const a = from + (way * k) / far;
      const rad = far * (0.86 + 0.14 * Math.sin(a * 3 + from));
      const [x, z] = [big.c.x + Math.cos(a) * rad, big.c.y + Math.sin(a) * rad];
      m.position.set(x, level - 0.152 + Math.sin(t * 0.7) * 0.006, z);
      m.rotation.set(-0.072, Math.atan2(-Math.sin(a) * way, Math.cos(a) * way), 0);
      w.position.set(x, level + 0.012, z);
      w.rotation.y = m.rotation.y;
      w.material.opacity = 0.36 * Math.max(0, go - 0.42);
      wet.userData.u.uT.value = t;
      wet.userData.u.uSwim.value = 0.12 + 0.34 * go;
    };
    swim(0);
    group.userData.water = big.c;
    group.userData.where = m.position;
  }
  if (!group.children.length) return null;
  group.userData.go = (t) => {
    dry.userData.u.uT.value = t;
    swim?.(t);
  };
  return group;
}
