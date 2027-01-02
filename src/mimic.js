// His face, moving: eyelids that close, eyes that look about, a mouth that talks and smiles. Nothing's swapped or drawn over him: the skin he has is
// bent a little in its shader. How far each point of it can go is worked out from the shape of his own face (and again when that's changed: fit()).
import * as THREE from 'three';

const RAD = Math.PI / 180;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (t) => t * t * (3 - 2 * t);
const _v = new THREE.Vector3();

const HINGE = [1.604, 0.022]; // where his jaw turns (up, forward: m)

const MOVE = `
  #ifdef MIMIC_EYES
  {
    float side = step( 0.0, position.x );
    vec3 mid = mix( uEyeR, uEyeL, side );
    vec3 p = transformed - mid;
    float c = cos( uGaze.x ), s = sin( uGaze.x );
    p = vec3( p.x * c + p.z * s, p.y, p.z * c - p.x * s );
    c = cos( uGaze.y ); s = sin( uGaze.y );
    p = vec3( p.x, p.y * c + p.z * s, p.z * c - p.y * s );
    transformed = mid + p;
  }
  #else
  {
    transformed += aMimic.xyz * uMimic.x;
    float a = uMimic.y * aMimic.w;
    vec2 p = transformed.yz - vec2( ${HINGE[0].toFixed(3)}, ${HINGE[1].toFixed(3)} );
    float c = cos( a ), s = sin( a );
    transformed.yz = vec2( p.x * c - p.y * s, p.y * c + p.x * s ) + vec2( ${HINGE[0].toFixed(3)}, ${HINGE[1].toFixed(3)} );
    float front = smoothstep( 0.07, 0.1, position.z );
    vec2 corner = vec2( abs( position.x ) - 0.027, position.y - uMouth );
    float smile = uMimic.z * front * exp( - dot( corner, corner ) / 0.00022 );
    transformed += smile * vec3( sign( position.x ) * 0.0035, 0.0042, - 0.0025 );
    vec2 brow = vec2( ( abs( position.x ) - 0.03 ) * 0.6, position.y - uBrow );
    transformed.y += uMimic.w * front * 0.0045 * exp( - dot( brow, brow ) / 0.00012 );
  }
  #endif`;

export class Mimic {
  /** face, eyes: his meshes; head: the bone; more: others that go with his skin (hair, beard). */
  constructor(face, eyes, head, more = []) {
    Object.assign(this, { face, eyes, head, more });
    this.u = { uMimic: { value: new THREE.Vector4() }, uGaze: { value: new THREE.Vector2() }, uEyeL: { value: new THREE.Vector3() }, uEyeR: { value: new THREE.Vector3() }, uMouth: { value: 1.584 }, uBrow: { value: 1.672 } };
    for (const o of [face, ...more]) this.bend(o.material, false);
    this.bend(eyes.material, true);
    // what's behind his lips: the dark of his mouth, and a line of teeth
    const inside = (this.inside = new THREE.Group());
    const dark = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), new THREE.MeshBasicMaterial({ name: 'mouth', color: 0x1c0a08 }));
    dark.scale.set(0.031, 0.015, 0.0165);
    const arc = new THREE.CylinderGeometry(0.0222, 0.0215, 0.0085, 14, 1, true, -0.95, 1.9);
    const teeth = (this.teeth = new THREE.Mesh(arc, new THREE.MeshBasicMaterial({ name: 'teeth', color: 0x9c9385 })));
    inside.add(dark, teeth);
    inside.visible = false;
    head.add(inside);
    this.shut = { at: 1 + Math.random() * 2, t: 0 };
    this.fit();
  }

  bend(mat, eyes) {
    if (!mat || mat.userData.mimic) return;
    mat.userData.mimic = true;
    const was = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      was?.call(mat, sh, r);
      Object.assign(sh.uniforms, this.u);
      sh.vertexShader = (eyes ? '#define MIMIC_EYES\n' : 'attribute vec4 aMimic;\n') + 'uniform vec4 uMimic;\nuniform vec2 uGaze;\nuniform vec3 uEyeL, uEyeR;\nuniform float uMouth, uBrow;\n' + sh.vertexShader.replace('#include <morphtarget_vertex>', `#include <morphtarget_vertex>\n${MOVE}`);
    };
    const key = mat.customProgramCacheKey;
    mat.customProgramCacheKey = () => `${key ? key.call(mat) : ''}-mimic${eyes ? 'E' : ''}`;
    mat.needsUpdate = true;
  }

  /** How far each bit of his face goes, measured on it as it now is. */
  fit() {
    const F = this.face.geometry.attributes.position;
    const E = this.eyes.geometry.attributes.position;
    // each eye: the ball it's the front of
    const box = [new THREE.Box3(), new THREE.Box3()];
    for (let i = 0; i < E.count; i++) box[E.getX(i) > 0 ? 0 : 1].expandByPoint(_v.fromBufferAttribute(E, i));
    const eyes = box.map((b) => {
      const [h, d] = [(b.max.y - b.min.y) / 2, b.max.z - b.min.z];
      const R = (h * h + d * d) / (2 * d);
      return { c: new THREE.Vector3((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, b.max.z - R), R };
    });
    this.u.uEyeL.value.copy(eyes[0].c);
    this.u.uEyeR.value.copy(eyes[1].c);
    this.u.uBrow.value = eyes[0].c.y + 0.0235;
    // his mouth: the two edges of skin that meet along it
    const same = (i) => `${F.getX(i).toFixed(5)},${F.getY(i).toFixed(5)},${F.getZ(i).toFixed(5)}`;
    const ix = this.face.geometry.index;
    const edges = new Map();
    for (let i = 0; i < ix.count; i += 3) {
      const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)];
      for (let k = 0; k < 3; k++) {
        const [a, b] = [same(t[k]), same(t[(k + 1) % 3])];
        const q = a < b ? `${a}|${b}` : `${b}|${a}`;
        const e = edges.get(q);
        if (e) e.n++;
        else edges.set(q, { n: 1, i: t[k] });
      }
    }
    const lips = [...edges.values()].filter((e) => e.n === 1 && F.getY(e.i) > eyes[0].c.y - 0.09 && F.getY(e.i) < eyes[0].c.y - 0.04 && F.getZ(e.i) > 0.07).map((e) => [Math.abs(F.getX(e.i)), F.getY(e.i), F.getZ(e.i)]);
    const slit = new Set([...edges.entries()].filter(([, e]) => e.n === 1).flatMap(([q]) => q.split('|')));
    const mouth = lips.length ? lips.reduce((s, p) => s + p[1], 0) / lips.length : eyes[0].c.y - 0.065;
    const wide = lips.length ? Math.max(...lips.map((p) => p[0])) : 0.024;
    const out = lips.length ? Math.max(...lips.map((p) => p[2])) : 0.126;
    this.talks = lips.length > 8;
    const lower = this.talks ? this.below(slit, same, mouth) : null; // (which of his lips each point's on)
    this.u.uMouth.value = mouth;
    this.inside.children[0].position.set(0, mouth - 0.004, out - 0.0255);
    this.teeth.position.set(0, mouth + 0.0006, out - 0.0246);
    this.inside.children.forEach((o) => o.position.applyMatrix4(this.face.skeleton.boneInverses[this.face.skeleton.bones.indexOf(this.head)]));
    // the lids: how high and low each eye's opening is, all along it
    // (looked at from in front: where there's eyeball to be seen, and not skin)
    const COLS = 23;
    const open = eyes.map(({ c, R }) => {
      const tris = [];
      for (let i = 0; i < ix.count; i += 3) {
        const t = [0, 1, 2].map((k) => _v.fromBufferAttribute(F, ix.getX(i + k)).sub(c).toArray());
        if (t.every((p) => Math.abs(p[0]) < R * 2 && Math.abs(p[1]) < R * 2 && p[2] > -R * 0.3)) tris.push(t);
      }
      return Array.from({ length: COLS }, (_, k) => {
        const x = ((k / (COLS - 1)) * 2 - 1) * R * 0.98;
        let [lo, hi] = [null, null];
        for (let y = -R * 0.9; y < R * 0.9; y += R * 0.03) {
          const ball = R * R - x * x - y * y;
          if (ball < 0) continue;
          const z = Math.sqrt(ball);
          let clear = true;
          for (const [p, q, r] of tris) {
            const d = (q[1] - r[1]) * (p[0] - r[0]) + (r[0] - q[0]) * (p[1] - r[1]);
            if (Math.abs(d) < 1e-12) continue;
            const u = ((q[1] - r[1]) * (x - r[0]) + (r[0] - q[0]) * (y - r[1])) / d;
            const v = ((r[1] - p[1]) * (x - r[0]) + (p[0] - r[0]) * (y - r[1])) / d;
            if (u >= 0 && v >= 0 && u + v <= 1 && u * p[2] + v * q[2] + (1 - u - v) * r[2] > z - R * 0.02) {
              clear = false;
              break;
            }
          }
          if (clear) (lo ??= Math.atan2(y, z)), (hi = Math.atan2(y, z));
        }
        return lo === null ? null : [lo - 0.03, hi + 0.03];
      });
    });
    const gap = (rows, x) => {
      const k = Math.max(0, Math.min(rows.length - 1, ((x / 0.98 + 1) / 2) * (rows.length - 1)));
      const [a, b] = [rows[Math.floor(k)], rows[Math.ceil(k)]];
      if (!a || !b) return a || b;
      const f = k % 1;
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    };
    for (const o of [this.face, ...this.more]) {
      const P = o.geometry.attributes.position;
      const skin = o === this.face;
      const M = new Float32Array(P.count * 4);
      for (let i = 0; i < P.count; i++) {
        const [x, y, z] = [P.getX(i), P.getY(i), P.getZ(i)];
        if (skin)
          eyes.forEach(({ c, R }, e) => {
            _v.set(x, y, z).sub(c);
            const far = _v.length() / R;
            if (far > 2 || _v.z < 0 || Math.abs(_v.x) > R * 1.02) return;
            const g = gap(open[e], _v.x / R);
            if (!g) return;
            const [lo, hi] = g;
            const meet = lo + (hi - lo) * 0.24;
            const a = Math.atan2(_v.y, _v.z);
            const upper = a > (lo + hi) / 2;
            const k = upper ? 1 - smooth(clamp01((a - hi - 0.08) / (19 * RAD))) : 1 - smooth(clamp01((lo - a - 0.06) / (22 * RAD)));
            const b = a + ((upper ? meet - hi : meet - lo) + (upper ? -0.02 : 0.02)) * k;
            // (they slide over the ball of his eye, never through it)
            const flat = Math.hypot(_v.y, _v.z);
            const edge = Math.sqrt(Math.max(0, (R * 1.035) ** 2 - _v.x * _v.x));
            const r = flat + (Math.max(flat, edge) - flat) * k;
            M[i * 4] = 0;
            M[i * 4 + 1] = Math.sin(b) * r - _v.y;
            M[i * 4 + 2] = Math.cos(b) * r - _v.z;
          });
        // the jaw: all of it below the line of his lips; out past the corners of his mouth it goes gradually
        const ax = Math.abs(x);
        const corner = smooth(clamp01((ax - wide * 0.72) / (wide * 0.55)));
        const sharp = z > 0.06 && (skin && lower && ax < wide * 1.2 && Math.abs(y - mouth) < 0.02 ? lower[i] : y < mouth) ? 1 : 0;
        const slow = smooth(clamp01((mouth + 0.012 - y) / 0.042));
        const fore = smooth(clamp01((z - 0.012) / 0.055)) * smooth(clamp01((y - (mouth - 0.085)) / 0.035));
        M[i * 4 + 3] = (sharp + (slow - sharp) * corner) * fore;
      }
      o.geometry.setAttribute('aMimic', new THREE.BufferAttribute(M, 4));
    }
  }

  /** Is each point of his skin below his mouth? Whichever it's nearer to, going over the skin: his chin, or under his nose. */
  below(slit, same, mouth) {
    const F = this.face.geometry.attributes.position;
    const ix = this.face.geometry.index;
    const near = (i) => Math.abs(F.getX(i)) < 0.05 && Math.abs(F.getY(i) - mouth) < 0.045 && F.getZ(i) > 0.06;
    // (points in the same place are one point, but for those along the line of his lips, where two edges only touch)
    const at = new Map();
    const who = Array.from({ length: F.count }, (_, i) => {
      if (!near(i)) return -1;
      const k = same(i);
      if (slit.has(k)) return i;
      if (!at.has(k)) at.set(k, i);
      return at.get(k);
    });
    const next = new Map();
    const join = (a, b) => {
      const d = Math.hypot(F.getX(a) - F.getX(b), F.getY(a) - F.getY(b), F.getZ(a) - F.getZ(b));
      (next.get(a) || next.set(a, []).get(a)).push([b, d]);
      (next.get(b) || next.set(b, []).get(b)).push([a, d]);
    };
    for (let i = 0; i < ix.count; i += 3) {
      const t = [who[ix.getX(i)], who[ix.getX(i + 1)], who[ix.getX(i + 2)]];
      for (let k = 0; k < 3; k++) if (t[k] >= 0 && t[(k + 1) % 3] >= 0) join(t[k], t[(k + 1) % 3]);
    }
    const from = (y) => {
      let [seed, best] = [-1, 1e9];
      for (const i of next.keys()) {
        const d = Math.hypot(F.getX(i), F.getY(i) - y);
        if (d < best && F.getZ(i) > 0.1) [seed, best] = [i, d];
      }
      const D = new Map([[seed, 0]]);
      const todo = [seed];
      while (todo.length) {
        const a = todo.shift();
        for (const [b, d] of next.get(a) || []) if (D.get(a) + d < (D.get(b) ?? 1e9) - 1e-7) D.set(b, D.get(a) + d), todo.push(b);
      }
      return D;
    };
    const [up, down] = [from(mouth + 0.022), from(mouth - 0.022)];
    return who.map((i, j) => (i < 0 ? F.getY(j) < mouth : (down.get(i) ?? 1e9) < (up.get(i) ?? 1e9)));
  }

  /** Eyelids: 0 open, 1 shut. */
  set lids(v) {
    this.u.uMimic.value.x = v;
  }

  /**
   * A moment of it. o: { talk: how much he's saying (0–1), smile (0–1), brow (0–1), gaze: [round, up] (radians, from straight ahead) }.
   * He blinks when he must, and his eyes are never quite still.
   */
  tick(dt, { talk = 0, smile = 0, brow = 0, gaze = null, blink = true } = {}) {
    const S = this.shut;
    const u = this.u.uMimic.value;
    S.t += dt;
    if (S.t > S.at + 0.26) (S.at = S.t + 1.4 + Math.random() * 4.2), Math.random() < 0.16 && (S.at = S.t + 0.12); // (now and then, two together)
    const b = S.t - S.at;
    const now = !blink || b < 0 ? 0 : b < 0.07 ? b / 0.07 : b < 0.11 ? 1 : 1 - (b - 0.11) / 0.15;
    u.x = smooth(clamp01(now)) + (1 - clamp01(now)) * 0.06 * clamp01(-(gaze?.[1] || 0) * 4);
    // talking: the beat of syllables, a breath between phrases
    const t = (this.said = (this.said || 0) + dt * (talk > 0.02 ? 1 : 0));
    const beat = Math.max(0, Math.sin(t * 21 + 1.7 * Math.sin(t * 5.3)) * 0.55 + 0.35 * Math.sin(t * 12.7 + 1) + 0.28);
    const phrase = clamp01(Math.sin(t * 2.1 + 0.9 * Math.sin(t * 0.83)) * 2.2 + 1.35);
    const want = this.talks ? talk * beat * phrase * 0.125 : 0;
    u.y += (want - u.y) * Math.min(1, dt * 26);
    u.z += (smile - u.z) * Math.min(1, dt * 4);
    u.w += (brow + talk * phrase * 0.35 * Math.max(0, Math.sin(t * 1.3)) - u.w) * Math.min(1, dt * 6);
    this.inside.visible = u.y > 0.004;
    // his eyes: they jump from one thing to the next, and hold
    const g = (this.eye ||= { at: 0, x: 0, y: 0, dx: 0, dy: 0 });
    if (S.t > g.at) (g.at = S.t + 0.5 + Math.random() * 2), (g.dx = (Math.random() - 0.5) * 0.12), (g.dy = (Math.random() - 0.5) * 0.05);
    const k = Math.min(1, dt * 30);
    g.x += (Math.max(-0.42, Math.min(0.42, (gaze?.[0] || 0) + g.dx)) - g.x) * k;
    g.y += (Math.max(-0.26, Math.min(0.24, (gaze?.[1] || 0) + g.dy)) - g.y) * k;
    this.u.uGaze.value.set(g.x, g.y);
  }
}
