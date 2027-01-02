// The caddie: a second golfer in the course's own bib (or vest, or overalls), stood by with your bag. Who they are and what they say is in caddies.js.
// He's a recorded person all the time he's in sight (see acts.js): shifting his weight, a hand on the bag, pointing, explaining. Out of sight he costs nothing.
import * as THREE from 'three';
import { Golfer, asOther, reachFolded } from './golfer.js';
import { lightShader } from './figure.js';
import { lite } from './lite.js';
import { mannerOf } from './manner.js';
import { makeTourBag } from './tourbag.js';
import { putText } from './hand.js';
import { faceFrom } from './faces.js';
import { ACTS, keyed } from './acts.js';

const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _r = new THREE.Quaternion();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => t * t * (3 - 2 * t);

/** How each of them stands about. */
const STANDS = ['restHip', 'restEasy', 'restQuiet', 'restEasy'];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const _p = new THREE.Vector3();
const _w = new THREE.Quaternion();

/**
 * Turn someone's head (and his shoulders a little) to look at a place, his eyes going the rest of the way. Called after he's posed, every time.
 * st: kept from one moment to the next; at: where (null: wherever he's facing); nod: how far down just now. Gives where his eyes should go: [round, up].
 */
export function lookTo(m, st, at, dt, nod = 0) {
  const head = m.neck[1];
  const f = _a.set(0, 0, 1).transformDirection(head.matrixWorld);
  const from = _b.setFromMatrixPosition(head.matrixWorld);
  let [y, p] = [0, 0];
  if (at) {
    y = wrap(Math.atan2(at.x - from.x, at.z - from.z) - Math.atan2(f.x, f.z));
    p = Math.atan2(at.y - from.y - 0.09, Math.hypot(at.x - from.x, at.z - from.z)) - Math.asin(clamp(f.y, -1, 1));
  }
  // (a head's heavy: it gets going, and it comes to rest)
  const go = (k, to) => {
    const v = (st[k + 'v'] || 0) + ((to - (st[k] || 0)) * 34 - (st[k + 'v'] || 0) * 10.5) * Math.min(dt, 0.05);
    st[k + 'v'] = v;
    st[k] = (st[k] || 0) + v * Math.min(dt, 0.05);
  };
  go('y', clamp(y * 0.88, -1.2, 1.2));
  go('p', clamp(p * 0.85, -0.5, 0.45) - nod);
  const turn = (b, yaw, pitch) => {
    const up = b.parent.getWorldQuaternion(_w);
    const side = _p.set(1, 0, 0).transformDirection(head.matrixWorld).setY(0).normalize();
    _q.setFromAxisAngle(UP, yaw).multiply(_r.setFromAxisAngle(side, -pitch));
    b.quaternion.premultiply(up).premultiply(_q).premultiply(up.invert());
    b.updateMatrixWorld(true);
  };
  turn(m.spine[2], st.y * 0.16, 0);
  turn(m.neck[0], st.y * 0.36, st.p * 0.4);
  turn(m.neck[1], st.y * 0.48, st.p * 0.6);
  return [clamp(y - st.y, -0.4, 0.4), clamp(p - st.p, -0.22, 0.2)];
}

// ── the bib ──
const [ROUND, TALL] = [72, 36];
const MID = 1.26; // (m: above this it's measured round a ball, so it goes over his shoulders)
const CAP = 0.2;
const TOP = MID + 1.33 * CAP;

/** Cloth over his shirt (and the top of his trousers), made to measure on his body as it was modelled, and moving with it. */
function makeBib(scene, kit) {
  const hem = kit === 'boiler' ? 0.87 : kit === 'vest' ? 0.965 : 0.925;
  const far = new Float32Array(ROUND * TALL);
  const near = new Int32Array(ROUND * TALL).fill(-1);
  const from = [];
  let skeleton = null;
  let bind = null;
  const zc = -0.005;
  scene.traverse((o) => {
    if (!o.isSkinnedMesh || !['shirt', 'slacks', 'belt'].includes(o.material.name)) return;
    if (o.material.name === 'shirt') (skeleton = o.skeleton), (bind = o.bindMatrix);
    const { position: P, skinIndex: I, skinWeight: W } = o.geometry.attributes;
    for (let i = 0; i < P.count; i++) {
      const [x, y, z] = [P.getX(i), P.getY(i), P.getZ(i) - zc];
      if (y < hem - 0.04 || y > 1.56 || Math.abs(x) > 0.24) continue;
      const flat = Math.hypot(x, z);
      const e = y > MID ? Math.atan2(y - MID, flat) : 0;
      const s = y > MID ? MID + e * CAP : y;
      if (s > TOP + 0.02) continue;
      const r = y > MID ? Math.hypot(flat, y - MID) : flat;
      const u = Math.round(((Math.atan2(x, z) / 6.28318 + 1) % 1) * ROUND) % ROUND;
      const v = Math.round(((s - hem) / (TOP - hem)) * (TALL - 1));
      if (v < 0 || v >= TALL) continue;
      const k = v * ROUND + u;
      if (r > far[k]) {
        far[k] = r;
        near[k] = from.length;
        from.push([o, i, I, W]);
      }
    }
  });
  if (!skeleton) return null;
  // (the gaps between: from whoever's nearest)
  for (let go = 0; go < 14; go++) {
    const [f, n] = [far.slice(), near.slice()];
    for (let v = 0; v < TALL; v++)
      for (let u = 0; u < ROUND; u++) {
        const k = v * ROUND + u;
        if (near[k] >= 0) continue;
        let [sum, c, w] = [0, 0, -1];
        for (const q of [v * ROUND + ((u + 1) % ROUND), v * ROUND + ((u + ROUND - 1) % ROUND), v ? k - ROUND : -1, v < TALL - 1 ? k + ROUND : -1]) if (q >= 0 && near[q] >= 0) (sum += far[q]), c++, (w = near[q]);
        if (c) (f[k] = sum / c), (n[k] = w);
      }
    far.set(f);
    near.set(n);
  }
  // it hangs: never in under his chest more than it must
  const loose = kit === 'bib' ? 0.019 : kit === 'vest' ? 0.017 : 0.012;
  const at = (v) => hem + (v / (TALL - 1)) * (TOP - hem);
  const arm = (u) => Math.abs(Math.sin((u / ROUND) * 6.28318));
  for (let v = 0; v < TALL; v++)
    for (let u = 0; u < ROUND; u++) {
      const e = Math.max(0, (at(v) - MID) / CAP);
      const side = arm(u) * Math.cos(e);
      if (at(v) > 1.2 && side > 0.3) far[v * ROUND + u] = Math.min(far[v * ROUND + u], 0.2 / side); // (not out along his sleeves)
    }
  for (let go = 0; go < 3; go++) {
    const f = far.slice();
    for (let v = 0; v < TALL; v++)
      for (let u = 0; u < ROUND; u++) {
        const g = (a, b) => f[clamp(a, 0, TALL - 1) * ROUND + ((b + ROUND) % ROUND)];
        const m = (g(v, u) * 2 + g(v, u - 1) + g(v, u + 1) + g(v - 1, u) + g(v + 1, u)) / 6;
        far[v * ROUND + u] = Math.max(m, g(v, u) - 0.003);
      }
  }
  if (kit !== 'vest')
    for (let u = 0; u < ROUND; u++) {
      let most = 0;
      for (let v = TALL - 1; v >= 0; v--) {
        const k = v * ROUND + u;
        if (at(v) > 1.3) continue;
        most = Math.max(most * 0.992, far[k]);
        far[k] = Math.max(far[k], far[k] + (most - far[k]) * (kit === 'bib' ? 0.8 : 0.45));
      }
    }
  const n = (ROUND + 1) * TALL;
  const pos = new Float32Array(n * 3);
  const uv = new Float32Array(n * 2);
  const edge = new Float32Array(n * 2);
  const si = new Uint16Array(n * 4);
  const sw = new Float32Array(n * 4);
  const idx = [];
  for (let v = 0; v < TALL; v++)
    for (let u = 0; u <= ROUND; u++) {
      const i = v * (ROUND + 1) + u;
      const k = v * ROUND + (u % ROUND);
      const a = (u / ROUND) * 6.28318;
      const s = at(v);
      const e = Math.max(0, (s - MID) / CAP);
      const fold = kit === 'bib' ? 0.003 * Math.sin(a * 7 + 1) * smooth(clamp((1.1 - s) / 0.2, 0, 1)) : 0;
      const r = far[k] + loose + fold + (kit === 'bib' ? 0.01 : 0.003) * smooth(clamp((1.05 - s) / 0.15, 0, 1));
      const [x, y, z] = [Math.sin(a) * Math.cos(e) * r, s < MID ? s : MID + Math.sin(e) * r, zc + Math.cos(a) * Math.cos(e) * r];
      pos.set([x, y, z], i * 3);
      uv.set([(u / ROUND + 0.25), v / (TALL - 1)], i * 2);
      // how far in from each edge (m): round his neck, and round his arms
      const neck = z > zc
        ? kit === 'boiler' ? Math.hypot(x, (y - 1.53) * 0.95, (z - 0.03) * 0.5) - 0.088 : kit === 'vest' ? Math.min(Math.hypot(x, z * 0.8) - 0.066, (1.25 + Math.abs(x) * 2.1 - y) * 0.45) * -1 * -1 : Math.hypot(x, (y - 1.5) * 0.95, (z - 0.03) * 0.5) - 0.1
        : Math.hypot(x, (y - 1.52) * 0.9, (z + 0.03) * 0.4) - 0.085;
      const hole = y > 1.2 ? 0.152 + 0.05 * smooth(clamp((1.36 - y) / 0.13, 0, 1)) + 0.016 * smooth(clamp((y - 1.4) / 0.07, 0, 1)) : 0.5;
      edge.set(kit === 'boiler' ? [neck + 0.01, hole + 0.035 - Math.abs(x)] : [neck, hole - Math.abs(x)], i * 2); // (overalls have sleeves: his shirt's)
      const [, j, I, W] = from[near[k]];
      for (let q = 0; q < 4; q++) (si[i * 4 + q] = I.getComponent(j, q)), (sw[i * 4 + q] = W.getComponent(j, q));
      if (v && u) idx.push(i - ROUND - 2, i - ROUND - 1, i, i - ROUND - 2, i, i - 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aEdge', new THREE.BufferAttribute(edge, 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  const N = g.attributes.normal;
  for (let v = 0; v < TALL; v++) {
    const [p, q] = [v * (ROUND + 1), v * (ROUND + 1) + ROUND];
    _a.fromBufferAttribute(N, p).add(_b.fromBufferAttribute(N, q)).normalize();
    N.setXYZ(p, _a.x, _a.y, _a.z);
    N.setXYZ(q, _a.x, _a.y, _a.z);
  }
  const mat = new THREE.MeshStandardMaterial({ name: 'bib', roughness: 0.9, side: THREE.DoubleSide, map: null });
  const trim = { value: new THREE.Color() };
  mat.userData.trim = trim;
  mat.onBeforeCompile = (sh) => {
    lightShader(sh);
    sh.uniforms.uTrimC = trim;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aEdge;\nvarying vec2 vEdge;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = aEdge;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vEdge;\nuniform vec3 uTrimC;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float rim = min( vEdge.x, vEdge.y );
        if ( rim < 0.0 ) discard;
        diffuseColor.rgb = mix( uTrimC, diffuseColor.rgb, smoothstep( 0.009, 0.0102, rim ) );
        diffuseColor.rgb *= 1.0 - 0.35 * ( 1.0 - smoothstep( 0.0, 0.0016, abs( rim - 0.0105 ) ) );`);
  };
  mat.customProgramCacheKey = () => 'caddie-bib';
  lite(mat);
  const mesh = new THREE.SkinnedMesh(g, mat);
  mesh.bind(skeleton, bind);
  mesh.frustumCulled = false;
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

const lum = (c) => { const q = new THREE.Color(c); return 0.3 * q.r + 0.59 * q.g + 0.11 * q.b; };
const mix = (a, b, k) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();

/** What's printed on it. Its front is a quarter of the way along the picture, his back three quarters. */
function printBib(kit, { colour, trim }, { back = '', front = '', number = '' }) {
  const [W, H] = [1536, 768];
  const c = document.createElement('canvas');
  [c.width, c.height] = [W, H];
  const g = c.getContext('2d');
  g.fillStyle = colour;
  g.fillRect(0, 0, W, H);
  const dark = mix(colour, '#000000', 0.28);
  const ink = Math.abs(lum(trim) - lum(colour)) > 0.16 ? trim : lum(colour) > 0.4 ? '#1c2230' : '#f4f1e6';
  // (soft creases, hanging from his shoulders)
  for (let i = 0; i < 46; i++) {
    const x = (i * 397.3) % W;
    const y = H * (0.3 + ((i * 0.377) % 0.5));
    const l = 90 + ((i * 53) % 160);
    const s = g.createLinearGradient(x - 14, 0, x + 14, 0);
    const dim = i % 2 ? '0,0,0' : '255,255,255';
    s.addColorStop(0, `rgba(${dim},0)`);
    s.addColorStop(0.5, `rgba(${dim},${i % 2 ? 0.055 : 0.035})`);
    s.addColorStop(1, `rgba(${dim},0)`);
    g.save();
    g.translate(0, y);
    g.transform(1, 0, ((i % 5) - 2) * 0.1, 1, 0, 0);
    g.fillStyle = s;
    g.fillRect(x - 14, 0, 28, l);
    g.restore();
  }
  const hemAt = H - (kit === 'boiler' ? 0 : 15);
  if (kit !== 'boiler') {
    g.fillStyle = trim;
    g.fillRect(0, hemAt, W, 15);
    g.fillStyle = dark;
    g.fillRect(0, hemAt - 3, W, 3);
  }
  const line = (x0, y0, x1, y1, w = 3, s = dark) => {
    g.strokeStyle = s;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
  };
  const pocket = (x, y, w, h, flap) => {
    g.strokeStyle = dark;
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(x, y, w, h, [2, 2, 12, 12]);
    g.stroke();
    if (flap) {
      g.fillStyle = mix(colour, '#000000', 0.07);
      g.fillRect(x - 2, y, w + 4, 26);
      line(x - 2, y + 26, x + w + 2, y + 26);
    }
  };
  const F = W * 0.25;
  const B = W * 0.75;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const say = (t, x, y, px, room, weight = 800) => {
    g.fillStyle = ink;
    g.font = `${weight} ${px}px 'Barlow Condensed', 'Arial Narrow', sans-serif`;
    const w = g.measureText(t).width;
    if (w > room) g.font = `${weight} ${(px * room) / w}px 'Barlow Condensed', 'Arial Narrow', sans-serif`;
    putText(g, t, x, y);
  };
  const shoulders = H * (kit === 'boiler' ? 0.36 : kit === 'vest' ? 0.4 : 0.39);
  if (back) say(back.toUpperCase(), B, shoulders, 92, 360);
  if (kit === 'boiler') {
    // overalls: a placket of buttons down the front, a pocket on each side of his chest, and a belt of the same cloth
    line(F - 15, 0, F - 15, H);
    line(F + 15, 0, F + 15, H);
    for (let y = H * 0.24; y < H; y += 74) {
      g.fillStyle = mix(colour, '#000000', 0.4);
      g.beginPath();
      g.arc(F, y, 6, 0, 7);
      g.fill();
    }
    for (const s of [-1, 1]) pocket(F + s * 106 - 50, H * 0.37, 100, 112, true);
    for (const y of [H * 0.74, H * 0.815]) line(0, y, W, y);
    if (number) {
      g.fillStyle = trim;
      g.beginPath();
      g.roundRect(F - 156, H * 0.235, 100, 76, 8);
      g.fill();
      const was = ink;
      g.fillStyle = lum(trim) > 0.4 ? '#1c2230' : '#ffffff';
      g.font = "800 62px 'Barlow Condensed', 'Arial Narrow', sans-serif";
      putText(g, number, F - 106, H * 0.235 + 40);
      g.fillStyle = was;
    }
  } else if (kit === 'vest') {
    line(F, 0, F, H, 4);
    line(F + 7, 0, F + 7, H, 2, mix(colour, '#ffffff', 0.35));
    for (const s of [-1, 1]) line(F + s * 70, H * 0.84, F + s * 118, H * 0.66, 5);
    if (front) say(front.toUpperCase(), F + 92, H * 0.46, 40, 120);
  } else {
    // a bib: one big pocket for his yardage book, and the name of the place
    pocket(F - 105, H * 0.66, 210, 150, false);
    line(F, H * 0.66, F, H * 0.66 + 150);
    if (front) say(front.toUpperCase(), F, H * 0.45, 74, 290);
    g.fillStyle = trim;
    g.fillRect(F - 60, H * 0.53, 120, 7);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

export class Caddie {
  /** sv: the view he's in. */
  constructor(sv) {
    this.sv = sv;
    this.group = new THREE.Group();
    this.group.visible = false;
    this.t = 0;
    this.look = { at: 0 };
    this.act = { kind: null, t: 0 };
    this.grip = 1; // (is his hand on the bag?)
  }

  /** Is he there to be seen? */
  get on() {
    return this.group.visible;
  }

  /** His body, got ready beside the golfer's (the same one: the pictures are shared), once. */
  come() {
    return (this.coming ||= (async () => {
      const main = this.sv.golfer;
      await main.whenIn;
      const go = (this.go = new Golfer({ apart: true }));
      const [got] = await Promise.all([go.fetchModel('brian'), main.loadMoves()]);
      const own = {};
      for (const m of [main.m, main.kept?.m]) if (m?.kind === 'brian') m.scene.traverse((o) => o.isMesh && (own[o.material.name] ||= o.material));
      got[0].traverse((o) => {
        const from = o.isMesh && own[o.material.name];
        for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) if (from && o.material[k]?.image && from[k]?.image?.width === o.material[k].image.width) o.material[k] = from[k];
      });
      go.moves = main.moves;
      go.envMap = main.envMap;
      go.envLevel = main.envLevel;
      // (he's posed in the middle of nowhere, and moved to where he stands after: the ground there, as it would be here)
      go.surface = (x, z) => {
        const { position: p, rotation } = this.group.userData.at || this.group;
        const [c, s] = [Math.cos(rotation.y), Math.sin(rotation.y)];
        return this.spot ? this.sv.surfaceAt(p.x + x * c + z * s, p.z - x * s + z * c) - p.y : 0;
      };
      asOther(this.who?.look || { wear: {} }, () => go.useModel(...got));
      go.shown = true;
      this.group.add(go.root);
      this.bag = makeTourBag();
      this.group.add(this.bag);
      this.ready = true;
      if (this.wants) this.dress(...this.wants);
      return true;
    })().catch((e) => {
      console.warn('The caddie could not come.', e);
      return false;
    }));
  }

  /**
   * who: { id, look: { wear, build, face } } (see caddies.js); land: whose course it is, for what he wears over it; words: what's printed on it;
   * bag: the colours of your bag.
   */
  dress(who, land, words = {}, bag = {}) {
    this.wants = [who, land, words, bag];
    this.who = who;
    if (!this.ready) return;
    const key = JSON.stringify([who.id, land, words, bag]);
    if (key === this.is) return;
    this.is = key;
    this.sv.caddie.stale = true;
    const { go } = this;
    const K = mannerOf(land).caddie;
    const boiler = K.kit === 'boiler';
    const shirt = boiler ? K.colour : who.look.wear.shirt || '#ececec';
    const look = {
      ...who.look,
      wear: { logo: 'None', hat: 'Fitted', stripes: 'Plain', top: 'Polo', belt: 'Black', shoes: 'White', shoe2: 'Black', sole: 'White', glove: 'White', ...who.look.wear, shirt, slacks: boiler ? K.colour : K.low, leg: K.legs === 'shorts' ? 'Shorts' : 'Regular', cap: boiler ? K.trim : who.look.wear.cap || K.colour },
    };
    asOther(look, () => {
      go.me = { m: null }; // (so his face is his own: see shapeUp)
      go.face = faceFrom(look.wear.face, look.wear.nose);
      go.dress();
      go.shapeUp();
      go.m.cache = {};
      go.setClub({ id: '7I', name: '7 Iron' });
      go.life.on = 0;
    });
    const { m } = go;
    m.club.visible = false;
    for (const o of m.fine) o.o.visible = true;
    m.scene.traverse((o) => o.isMesh && o.material.name === 'glove' && (o.visible = false));
    // what he has on over it
    if (this.kit !== K.kit || this.built !== who.id) {
      if (this.bib) {
        this.bib.removeFromParent();
        this.bib.geometry.dispose();
        this.bib.material.map?.dispose();
        this.bib.material.dispose();
      }
      this.bib = makeBib(m.scene, K.kit);
      this.kit = K.kit;
      this.built = who.id;
      let by = null;
      m.scene.traverse((o) => o.isSkinnedMesh && o.material.name === 'shirt' && (by = o));
      by.parent.add(this.bib);
      this.bib.position.copy(by.position);
      this.bib.quaternion.copy(by.quaternion);
      this.bib.scale.copy(by.scale);
    }
    this.bib.material.map?.dispose();
    this.bib.material.map = printBib(K.kit, K, words);
    this.bib.material.userData.trim.value.set(boiler ? mix(K.colour, '#000000', 0.12) : K.trim);
    this.bib.material.needsUpdate = true;
    this.rest = STANDS[(who.stand ?? 0) % STANDS.length];
    this.set = {}; // (how each move has to be laid down for him to stand just here, facing just there)
    this.bones = [];
    m.scene.traverse((o) => o.isBone && this.bones.push(o));
    // (his fingers held out straight: as he was modelled)
    const S = m.arms.R.hand && go.meshOf(m.scene, 'skin')?.skeleton;
    if (S)
      for (const c of [...m.arms.R.fingers, ...m.arms.L.fingers])
        for (const b of c) {
          const [i, j] = b ? [S.bones.indexOf(b), S.bones.indexOf(b.parent)] : [-1, -1];
          if (i >= 0 && j >= 0) b.userData.rest = new THREE.Quaternion().setFromRotationMatrix(S.boneInverses[j].clone().multiply(S.boneInverses[i].clone().invert()));
        }
    this.was = null;
    this.bag.userData.paint(bag);
    this.bag.position.set(0.47, 0, 0.14); // (stood up on his left)
    this.bag.rotation.set(0, 0.5, 0);
    this.act = { kind: this.rest, t: Math.random() * 20 };
    this.mid = new THREE.Vector3();
    this.pose(0);
    this.fresh = true;
    // (not seen until the graphics card has all of him ready: or the game would stop for it, the first time the camera came round to him)
    this.drawn = false;
    const turn = (this.turn = (this.turn || 0) + 1);
    this.sv.getReady(this.group).then(() => turn === this.turn && ((this.drawn = true), (this.sv.caddie.stale = true)));
  }

  /** What he does now: one of ACTS (null: stands about). He goes into it from however he is, and back again after. */
  play(kind) {
    if (!this.ready || !this.bones) return;
    kind ||= this.rest;
    if (this.act.kind === kind) return;
    this.was = { q: this.bones.map((b) => b.quaternion.clone()), hips: this.go.m.hips.position.clone(), t: 0 };
    this.act = { kind, t: ACTS[kind].len > 1e6 ? Math.random() * 20 : 0 };
  }

  /** How he is this moment: as he was recorded, but for the hand that minds your bag. */
  pose(dt) {
    const { go, group } = this;
    const { m } = go;
    const A = this.act;
    const at = (group.userData.at = { position: group.position.clone(), rotation: { y: group.rotation.y } });
    group.position.set(0, 0, 0);
    group.rotation.y = 0;
    group.updateMatrixWorld(true);
    const lay = (this.set[A.kind] ||= this.fix(A.kind));
    if (lay) {
      go.root.position.set(lay.x, 0, lay.z);
      go.root.rotation.set(0, lay.turn, 0);
      if (go.mood?.kind !== A.kind) go.react(A.kind, A.t);
      if (go.mood) go.mood.t = A.t;
      go.dt = dt;
      go.pose({ stage: 'address', t: 9, topB: 1, tD: 0.25 });
      go.root.updateMatrixWorld(true);
      const finger = ACTS[A.kind].finger ? keyed(ACTS[A.kind].finger, A.t) : 0;
      if (finger) {
        m.arms.R.fingers.forEach((c, i) => c.slice(0, 3).forEach((b) => b?.userData.rest && i < 2 && b.quaternion.slerp(b.userData.rest, finger * (i ? 0.95 : 0.4))));
      }
      if (this.grip > 0.01) {
        const L = m.arms.L;
        const top = this.bag.position.clone().add(_p.set(-0.1, 0.985, -0.02));
        const free = [L.up, L.fore, L.hand, L.clav, L.twist].filter(Boolean).map((b) => [b, b.quaternion.clone()]);
        const q = L.hand.getWorldQuaternion(new THREE.Quaternion());
        for (let i = 0; i < 3; i++) {
          reachFolded(L, top, q);
          L.fore.getWorldQuaternion(q).multiply(L.handRest).multiply(_q.setFromAxisAngle(_b.set(1, 0, 0), 0.25));
        }
        if (this.grip < 0.99) for (const [b, was] of free) b.quaternion.slerp(was, 1 - smooth(this.grip));
      }
      for (const c of m.arms.L.fingers) for (const b of c.slice(0, 3)) if (b?.userData.rest) b.quaternion.slerp(b.userData.rest, 0.5);
      if (this.was) {
        const W = this.was;
        W.t += dt;
        const k = smooth(clamp(W.t / 0.75, 0, 1));
        if (k >= 1) this.was = null;
        else {
          this.bones.forEach((b, i) => b.quaternion.slerp(W.q[i], 1 - k));
          m.hips.position.lerp(W.hips, 1 - k);
        }
      }
    }
    group.position.copy(at.position);
    group.rotation.y = at.rotation.y;
    group.userData.at = null;
    group.updateMatrixWorld(true);
  }

  /** His arm out to just where he means (course yards), and his eyes along it. */
  aimArm(to, k) {
    const R = this.go.m.arms.R;
    const from = R.up.getWorldPosition(_a);
    const hand = R.hand.getWorldPosition(_b).sub(from).normalize();
    const want = _p.copy(to).sub(from).normalize();
    const up = R.up.parent.getWorldQuaternion(_w);
    _q.setFromUnitVectors(hand, want).slerp(_r.identity(), 1 - k);
    R.up.quaternion.premultiply(up).premultiply(_q).premultiply(up.invert());
    R.up.updateMatrixWorld(true);
  }

  /** Where a move has to start for him to be over this very spot, facing straight ahead. */
  fix(kind) {
    const { go } = this;
    const { m } = go;
    if (!go.react(kind, 0)) return null;
    const A = ACTS[kind];
    const end = Math.min(A.len, 8);
    const mid = new THREE.Vector3();
    const way = new THREE.Vector3();
    go.dt = 0;
    for (const t of [0.1, 0.5, 0.9]) {
      go.root.position.set(0, 0, 0);
      go.root.rotation.set(0, 0, 0);
      go.mood.t = t * end;
      go.pose({ stage: 'address', t: 9, topB: 1, tD: 0.25 });
      go.root.updateMatrixWorld(true);
      mid.add(_a.setFromMatrixPosition(m.hips.matrixWorld).divideScalar(3));
      way.add(_a.setFromMatrixColumn(m.hips.matrixWorld, 2).setY(0).normalize());
    }
    const turn = -Math.atan2(way.x, way.z);
    mid.setY(0).applyAxisAngle(UP, turn);
    return { x: -mid.x, z: -mid.z, turn };
  }

  /** Stand him there, turned to face `to` (course yards). */
  put(x, z, to) {
    if (!this.mid) return;
    this.group.rotation.y = Math.atan2(to.x - x, to.z - z);
    this.group.position.set(x, this.sv.surfaceAt(x, z), z);
    this.spot = { x, z };
    this.group.updateMatrixWorld(true);
    const b = this.bag.getWorldPosition(_a);
    this.bag.position.y += this.sv.surfaceAt(b.x, b.z) - b.y;
    this.was = null;
    this.look.y = this.look.p = this.look.yv = this.look.pv = 0;
  }

  /** His shadow and the bag's, laid over the ground away from the sun (he's further off than the golfer's own sharp one reaches). */
  lay(sun) {
    const S = (this.shade ??= (() => {
      const c = document.createElement('canvas');
      [c.width, c.height] = [160, 224];
      const map = new THREE.CanvasTexture(c);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 8, 12), new THREE.MeshBasicMaterial({ map, color: 0x0a1408, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 }));
      m.frustumCulled = false;
      m.renderOrder = -1;
      this.sv.scene.add(m);
      return { c, map, m };
    })());
    const { c, map, m } = S;
    const flat = Math.hypot(sun.x, sun.z) || 1;
    const [dx, dz] = [-sun.x / flat, -sun.z / flat]; // the way shadows fall
    const k = Math.min(4, flat / sun.y); // how long, for its height
    const tall = 1.98 * k;
    const [W, H] = [2.8, tall + 1.7];
    const g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    g.filter = 'blur(3px)';
    g.fillStyle = '#fff';
    g.setTransform(c.width / W, 0, 0, c.height / H, c.width / 2, (c.height * 1) / H);
    const blob = (x, y, w, h) => {
      g.beginPath();
      g.ellipse(x, y, w, Math.max(0.1, h), 0, 0, 7);
      g.fill();
    };
    blob(-0.11, 0.45 * k, 0.1, 0.52 * k);
    blob(0.11, 0.45 * k, 0.1, 0.52 * k);
    blob(0, 1.28 * k, 0.27, 0.42 * k);
    blob(0, 1.82 * k, 0.12, 0.15 * k);
    const b = this.bag.getWorldPosition(_a);
    const [ox, oz] = [b.x - this.spot.x, b.z - this.spot.z];
    const [u, v] = [ox * dz - oz * dx, ox * dx + oz * dz];
    if (this.bag.visible) {
      g.fillRect(u - 0.14, v - 0.1, 0.28, 0.98 * k + 0.1);
      blob(u, v + 1.05 * k, 0.13, 0.2 * k);
    }
    map.needsUpdate = true;
    const P = m.geometry.attributes.position;
    const U = m.geometry.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      const s = (U.getX(i) - 0.5) * W;
      const t = (1 - U.getY(i)) * H - 1;
      const x = this.spot.x + dz * s + dx * t;
      const z = this.spot.z - dx * s + dz * t;
      P.setXYZ(i, x, this.sv.surfaceAt(x, z) + 0.015, z);
    }
    P.needsUpdate = true;
  }

  /** A moment of it: watch: where he should be looking (or null: he looks about him). */
  tick(dt, camera, watch) {
    if (!this.on || !this.ready || !this.bones) return;
    const { go, look } = this;
    const { m } = go;
    const A = this.act;
    A.t += dt;
    if (A.t > ACTS[A.kind].len) this.play(null);
    this.grip += ((this.bag.visible ? 1 : 0) - this.grip) * Math.min(1, dt * 4);
    this.pose(dt);
    if (this.there && ACTS[A.kind].finger) this.aimArm(this.there, keyed(ACTS[A.kind].finger, A.t));
    this.t += dt;
    const t = this.t;
    if (!watch) {
      // (down the line, at you, at his shoes, at nothing much)
      if (t > look.at || !look.to) {
        look.at = t + 2 + Math.random() * 4.5;
        const a = this.group.rotation.y + (Math.random() - 0.5) * 1.3;
        look.to = new THREE.Vector3(Math.sin(a) * 14, (Math.random() - 0.62) * 5, Math.cos(a) * 14).add(this.group.position).setY(this.group.position.y + 1.7 + (Math.random() - 0.65) * 4);
      }
      watch = look.to;
    }
    const nod = this.nods > 0 ? 0.13 * Math.max(0, Math.sin(this.nods * 9)) : 0;
    if (this.nods > 0) this.nods -= dt;
    const gaze = lookTo(m, look, watch, dt, nod);
    const talk = this.says > 0 ? 1 : 0;
    if (this.says > 0) this.says -= dt;
    if (this.glad > 0) this.glad -= dt;
    m.mimic?.tick(dt, { talk, gaze, smile: this.glad > 0 ? 1 : this.who.lift >= 4 ? 0.35 : 0.1, brow: talk * 0.3 });
    go.detail(camera);
    if (m.club) m.club.visible = false;
  }

  /** The light of the place on him. */
  setEnv(tex, level) {
    this.go?.setEnv(tex, level);
  }

  /** Points round him, for the part of the picture that's drawn anew. */
  around(put) {
    if (!this.on) return;
    const p = this.group.position;
    const s = this.spot || p;
    for (const y of [0.2, 0.95, 1.7]) put(s.x, p.y + y, s.z, 0.75);
  }
}
