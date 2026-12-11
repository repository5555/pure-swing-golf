// Short-lived effects in the 3D view: divots, sand blasts and water splashes, plus the marks they
// leave on the ground. World units are yards (y up). Everything comes from small fixed pools that
// are updated on the CPU each frame, so an effect costs almost nothing when nothing is happening.
import * as THREE from 'three';

const GRAV = 10.7; // yd/s²
const MAXP = 900; // particles: droplets, sand grains, grass clippings, dirt, dust, mist
const MAXC = 12; // tumbling pieces of turf
const MAXR = 12; // ripple rings on the water
const MAXD = 40; // marks left on the ground

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const UP = new THREE.Vector3(0, 1, 0);

const P_VERT = `
attribute float size;
attribute float alpha;
attribute float soft;
attribute vec3 tint;
uniform float uScale;
varying vec3 vTint;
varying float vAlpha;
varying float vSoft;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = max(1.0, size * uScale / -mv.z);
  vTint = tint;
  vAlpha = alpha;
  vSoft = soft;
}`;
const P_FRAG = `
varying vec3 vTint;
varying float vAlpha;
varying float vSoft;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = vAlpha * (1.0 - smoothstep(mix(0.6, 0.0, vSoft), 1.0, d));
  if (a < 0.01) discard;
  gl_FragColor = vec4(vTint, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** A canvas texture for a mark on the ground. */
function markTexture(kind) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const blob = (cx, cy, rx, ry, n, jag) => {
    g.beginPath();
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const k = 1 + rnd(-jag, jag);
      const x = cx + Math.cos(a) * rx * k;
      const y = cy + Math.sin(a) * ry * k;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.closePath();
  };
  if (kind === 'scar') {
    // a divot scar: torn-out soil, darker in the middle, ragged turf at the edges
    g.fillStyle = 'rgba(92,66,40,0.95)';
    blob(64, 64, 58, 50, 28, 0.12);
    g.fill();
    g.fillStyle = 'rgba(64,44,26,0.95)';
    blob(64, 64, 44, 34, 22, 0.15);
    g.fill();
    for (let i = 0; i < 220; i++) {
      g.fillStyle = pick(['rgba(120,90,58,0.8)', 'rgba(48,33,20,0.8)', 'rgba(140,110,70,0.6)']);
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * 44;
      g.fillRect(64 + Math.cos(a) * r, 64 + Math.sin(a) * r * 0.8, rnd(1, 3), rnd(1, 3));
    }
    for (let i = 0; i < 70; i++) {
      // flecks of torn grass round the rim
      const a = Math.random() * Math.PI * 2;
      g.strokeStyle = pick(['rgba(96,140,60,0.9)', 'rgba(70,110,45,0.9)']);
      g.lineWidth = 1.5;
      const x = 64 + Math.cos(a) * rnd(46, 60);
      const y = 64 + Math.sin(a) * rnd(40, 52);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + rnd(-4, 4), y + rnd(-4, 4));
      g.stroke();
    }
  } else {
    // a crater in the sand: a shaded hollow with a lighter, thrown-up rim
    const rim = g.createRadialGradient(64, 64, 20, 64, 64, 63);
    rim.addColorStop(0, 'rgba(150,125,80,0.55)');
    rim.addColorStop(0.55, 'rgba(170,145,98,0.45)');
    rim.addColorStop(0.8, 'rgba(250,236,196,0.55)');
    rim.addColorStop(1, 'rgba(250,236,196,0)');
    g.fillStyle = rim;
    blob(64, 64, 62, 62, 30, 0.08);
    g.fill();
    for (let i = 0; i < 260; i++) {
      g.fillStyle = pick(['rgba(255,246,215,0.5)', 'rgba(120,98,60,0.35)']);
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * 60;
      g.fillRect(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 1.5, 1.5);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Effects {
  constructor(scene) {
    // particles
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(MAXP * 3);
    this.tint = new Float32Array(MAXP * 3);
    this.size = new Float32Array(MAXP);
    this.alpha = new Float32Array(MAXP);
    this.soft = new Float32Array(MAXP);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('tint', new THREE.BufferAttribute(this.tint, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('soft', new THREE.BufferAttribute(this.soft, 1).setUsage(THREE.DynamicDrawUsage));
    this.pmat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 400 } },
      vertexShader: P_VERT,
      fragmentShader: P_FRAG,
      transparent: true,
      depthWrite: false,
    });
    this.points = new THREE.Points(geo, this.pmat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    this.points.visible = false;
    scene.add(this.points);
    this.vel = new Float32Array(MAXP * 3);
    this.age = new Float32Array(MAXP);
    this.life = new Float32Array(MAXP); // 0 = free
    this.s0 = new Float32Array(MAXP);
    this.s1 = new Float32Array(MAXP);
    this.a0 = new Float32Array(MAXP);
    this.drag = new Float32Array(MAXP);
    this.grav = new Float32Array(MAXP);
    this.floor = new Float32Array(MAXP);
    this.onFloor = new Uint8Array(MAXP); // 0 ignore, 1 settle and fade, 2 vanish (water)
    this.puff = new Uint8Array(MAXP); // fades in, then out (dust, mist)
    this.next = 0;
    this.live = 0;

    // tumbling turf: green on top, soil underneath
    const box = new THREE.BoxGeometry(1, 1, 1);
    const cols = [];
    const turf = new THREE.Color('#5f8f3c');
    const soil = new THREE.Color('#5a3f27');
    for (let i = 0; i < box.attributes.position.count; i++) {
      const c = i >= 8 && i < 12 ? turf : soil; // the +y face
      cols.push(c.r, c.g, c.b);
    }
    box.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    this.chunks = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial({ vertexColors: true }), MAXC);
    this.chunks.frustumCulled = false;
    this.chunks.castShadow = true;
    this.chunks.count = 0;
    scene.add(this.chunks);
    this.cs = Array.from({ length: MAXC }, () => ({
      on: false, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(),
      s: new THREE.Vector3(), age: 0, life: 0, floor: 0, rest: false,
    }));

    // ripple rings
    this.rings = [];
    const ringGeo = new THREE.RingGeometry(0.86, 1, 48);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < MAXR; i++) {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
      m.visible = false;
      m.renderOrder = 2;
      scene.add(m);
      this.rings.push({ m, age: 0, life: 0, r0: 0, r1: 1, a0: 0.5, sx: 1 });
    }

    // marks on the ground
    this.markTex = { scar: markTexture('scar'), crater: markTexture('crater') };
    this.marks = [];
    this.group = null;
    this.hAt = () => 0;
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._v = new THREE.Vector3();
  }

  /** A new hole: clear everything (its marks live in the hole's group, which the view empties). */
  setGround(group, hAt) {
    this.group = group;
    this.hAt = hAt;
    this.marks = [];
    this.life.fill(0);
    this.alpha.fill(0);
    this.live = 0;
    for (const c of this.cs) c.on = false;
    for (const r of this.rings) r.m.visible = false;
  }

  // ── building blocks ──

  /** Add one particle. o: { p, v, life, size, size1, alpha, soft, tint, drag, grav, floor, onFloor, puff } */
  emit(o) {
    const i = this.next;
    this.next = (this.next + 1) % MAXP;
    const i3 = i * 3;
    this.pos[i3] = o.p.x;
    this.pos[i3 + 1] = o.p.y;
    this.pos[i3 + 2] = o.p.z;
    this.vel[i3] = o.v.x;
    this.vel[i3 + 1] = o.v.y;
    this.vel[i3 + 2] = o.v.z;
    const c = o.tint;
    const k = 1 + rnd(-0.08, 0.08);
    this.tint[i3] = c.r * k;
    this.tint[i3 + 1] = c.g * k;
    this.tint[i3 + 2] = c.b * k;
    this.age[i] = -(o.delay || 0);
    this.life[i] = o.life;
    this.s0[i] = o.size;
    this.s1[i] = o.size1 ?? o.size;
    this.a0[i] = o.alpha ?? 1;
    this.soft[i] = o.soft ?? 0;
    this.drag[i] = o.drag ?? 0.3;
    this.grav[i] = o.grav ?? 1;
    this.floor[i] = o.floor ?? -1e9;
    this.onFloor[i] = o.onFloor ?? 0;
    this.puff[i] = o.puff ? 1 : 0;
    this.size[i] = 0;
    this.alpha[i] = 0;
    this.points.visible = true;
  }

  /** A spray of n particles: dirFn() returns a velocity for each. */
  spray(n, base, dirFn, o) {
    for (let i = 0; i < n; i++) {
      const p = base.clone();
      if (o.jitter) p.add(new THREE.Vector3(rnd(-o.jitter, o.jitter), rnd(0, o.jitter * 0.5), rnd(-o.jitter, o.jitter)));
      this.emit({
        ...o,
        p,
        v: dirFn(),
        life: rnd(o.life[0], o.life[1]),
        size: rnd(o.size[0], o.size[1]),
        size1: o.grow ? rnd(o.grow[0], o.grow[1]) : undefined,
        alpha: o.alpha ? rnd(o.alpha[0], o.alpha[1]) : 1,
        tint: pick(o.tints),
        delay: o.delay ? rnd(o.delay[0], o.delay[1]) : 0,
      });
    }
  }

  /** A piece of turf flung out of the ground. */
  chunk(p, v, yaw, s, spin) {
    const c = this.cs.find((x) => !x.on) || this.cs[0];
    c.on = true;
    c.p.copy(p);
    c.v.copy(v);
    c.q.setFromAxisAngle(UP, yaw);
    c.w.set(spin, rnd(-2, 2), rnd(-3, 3)).applyQuaternion(c.q);
    c.s.copy(s);
    c.age = 0;
    c.life = rnd(5, 7);
    c.floor = p.y;
    c.rest = false;
  }

  ring(p, r1, life, a0 = 0.5, delay = 0, r0 = 0.06) {
    const r = this.rings.find((x) => !x.m.visible) || this.rings[0];
    r.m.position.set(p.x, p.y + 0.004, p.z);
    r.age = -delay;
    r.life = life;
    r.r0 = r0;
    r.r1 = r1;
    r.a0 = a0;
    r.m.visible = true;
    r.m.scale.setScalar(r0);
    r.m.material.opacity = 0;
  }

  /** A mark on the ground (divot scar, sand crater), lying flat along the direction of the shot. */
  mark(kind, p, yaw, len, wid, opacity = 1) {
    if (!this.group || this.noMarks) return; // a replay doesn't dig the ground up twice
    const mat = new THREE.MeshLambertMaterial({
      map: this.markTex[kind], transparent: true, opacity, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat);
    m.position.set(p.x, this.hAt(p.x, p.z) + 0.012, p.z);
    m.rotation.y = yaw + rnd(-0.08, 0.08);
    m.scale.set(wid, 1, len);
    m.renderOrder = 1;
    this.group.add(m);
    this.marks.push(m);
    if (this.marks.length > MAXD) {
      const old = this.marks.shift();
      old.removeFromParent();
      old.geometry.dispose();
      old.material.dispose();
    }
  }

  // ── the effects ──

  /**
   * A divot: the club takes turf after the ball. kind: 'scrape' (a long/mid iron's shallow one),
   * 'strip' (a short iron or wedge's long "bacon strip"), 'chunk' (hit fat: a big clod from behind the ball).
   */
  divot(kind, at, fwd) {
    const C = {
      scrape: { len: 0.12, wid: 0.045, fwd: [3, 5], up: [1.6, 2.6], grass: 26, dirt: 10, dust: 0, at: 0.07 },
      strip: { len: 0.18, wid: 0.055, fwd: [4.5, 7], up: [2.8, 4.2], grass: 36, dirt: 16, dust: 0, at: 0.1 },
      chunk: { len: 0.22, wid: 0.08, fwd: [1.5, 3], up: [2.4, 3.8], grass: 30, dirt: 46, dust: 7, at: 0.02 },
    }[kind];
    const f = fwd.clone().setY(0).normalize();
    const r = new THREE.Vector3(-f.z, 0, f.x);
    const yaw = Math.atan2(f.x, f.z);
    const g = at.clone();
    const start = g.clone().addScaledVector(f, C.at).add(new THREE.Vector3(0, 0.02, 0));
    const vel = (fw, up, side) => f.clone().multiplyScalar(rnd(fw[0], fw[1])).addScaledVector(UP, rnd(up[0], up[1])).addScaledVector(r, rnd(-side, side));
    this.chunk(start, vel(C.fwd, C.up, 0.5), yaw, new THREE.Vector3(C.wid, 0.016, C.len), rnd(9, 15) * (Math.random() < 0.5 ? -1 : 1));
    if (kind === 'chunk') {
      this.chunk(start.clone().addScaledVector(r, 0.03), vel([1, 2.2], [1.8, 3], 0.8), yaw + 0.5, new THREE.Vector3(C.wid * 0.6, 0.02, C.len * 0.45), rnd(10, 18));
    }
    const greens = [new THREE.Color('#5e9440'), new THREE.Color('#79a64b'), new THREE.Color('#4a7a31')];
    const soils = [new THREE.Color('#5b4128'), new THREE.Color('#74543a'), new THREE.Color('#3f2c1b')];
    this.spray(C.grass, start, () => vel([1, 4.5], [1, 3.5], 1.3), {
      life: [0.8, 1.5], size: [0.018, 0.032], tints: greens, drag: 1.6, grav: 0.55, floor: g.y, onFloor: 1, jitter: 0.03,
    });
    this.spray(C.dirt, start, () => vel([1.5, 5], [1.5, 4], 1), {
      life: [0.7, 1.3], size: [0.014, 0.03], tints: soils, drag: 0.5, grav: 1, floor: g.y, onFloor: 1, jitter: 0.03,
    });
    if (C.dust)
      this.spray(C.dust, start, () => vel([0.3, 1.2], [0.3, 0.9], 0.5), {
        life: [1, 1.6], size: [0.12, 0.22], grow: [0.4, 0.6], alpha: [0.25, 0.4], soft: 1, puff: true, tints: [new THREE.Color('#8a6d4c')], drag: 2.5, grav: 0.05,
      });
    // the scar it leaves: after the ball for a clean strike, starting behind it when hit fat
    const scarAt = g.clone().addScaledVector(f, kind === 'chunk' ? 0.03 : C.len * 0.55);
    this.mark('scar', scarAt, yaw, C.len * 1.5, C.wid * 1.8);
  }

  /**
   * Out of a bunker. kind: 'blast' (a proper splash shot: a fan of sand and a cloud of dust),
   * 'fat' (too much sand: a big eruption straight up), 'picked' (clipped clean: a low skim of sand).
   */
  sand(kind, at, fwd) {
    const C = {
      blast: { n: 150, el: [35, 75], sp: [3, 7.5], side: 0.55, dust: 16, dsize: [0.16, 0.3], grow: [0.7, 1.1], dalpha: [0.35, 0.55], crater: [0.34, 0.26], cAt: 0.04 },
      fat: { n: 210, el: [58, 88], sp: [3.5, 8.5], side: 0.8, dust: 24, dsize: [0.2, 0.36], grow: [0.9, 1.4], dalpha: [0.45, 0.6], crater: [0.44, 0.32], cAt: -0.02 },
      picked: { n: 60, el: [8, 24], sp: [4, 9], side: 0.3, dust: 6, dsize: [0.1, 0.18], grow: [0.35, 0.55], dalpha: [0.22, 0.32], crater: [0.18, 0.1], cAt: 0.06 },
    }[kind];
    const f = fwd.clone().setY(0).normalize();
    const r = new THREE.Vector3(-f.z, 0, f.x);
    const yaw = Math.atan2(f.x, f.z);
    const g = at.clone();
    const base = g.clone().add(new THREE.Vector3(0, 0.02, 0));
    const sands = [new THREE.Color('#c4a467'), new THREE.Color('#b08f55'), new THREE.Color('#d3b67c'), new THREE.Color('#9c7e4a')];
    this.spray(C.n, base, () => {
      const el = THREE.MathUtils.degToRad(rnd(C.el[0], C.el[1]));
      const d = f.clone().multiplyScalar(Math.cos(el)).addScaledVector(UP, Math.sin(el)).addScaledVector(r, rnd(-C.side, C.side)).normalize();
      return d.multiplyScalar(rnd(C.sp[0], C.sp[1]));
    }, { life: [0.8, 1.7], size: [0.012, 0.026], tints: sands, drag: 0.7, grav: 1, floor: g.y, onFloor: 1, jitter: 0.06 });
    this.spray(C.dust, base, () => f.clone().multiplyScalar(rnd(0.4, 2)).addScaledVector(UP, rnd(0.6, 2)).addScaledVector(r, rnd(-0.9, 0.9)), {
      life: [1.6, 2.6], size: C.dsize, grow: C.grow, alpha: C.dalpha, soft: 1, puff: true, tints: [new THREE.Color('#e6d6ab'), new THREE.Color('#d9c799')], drag: 2.2, grav: 0.04, jitter: 0.08,
    });
    this.mark('crater', g.clone().addScaledVector(f, C.cAt), yaw, C.crater[0], C.crater[1], kind === 'picked' ? 0.7 : 1);
  }

  /** A ball dropping into sand: a small puff where it lands. */
  sandLand(at, speed) {
    const k = Math.min(1.6, Math.max(0.5, speed / 10));
    const sands = [new THREE.Color('#c4a467'), new THREE.Color('#b08f55'), new THREE.Color('#d3b67c')];
    this.spray(Math.round(22 * k), at.clone().add(new THREE.Vector3(0, 0.02, 0)), () => {
      const a = Math.random() * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(rnd(0.5, 1.6) * k).addScaledVector(UP, rnd(1, 2.6) * k);
    }, { life: [0.6, 1.1], size: [0.012, 0.022], tints: sands, drag: 0.8, grav: 1, floor: at.y, onFloor: 1 });
    this.spray(3, at, () => new THREE.Vector3(rnd(-0.3, 0.3), rnd(0.3, 0.7), rnd(-0.3, 0.3)), {
      life: [1, 1.5], size: [0.08, 0.14], grow: [0.3, 0.45], alpha: [0.25, 0.35], soft: 1, puff: true, tints: [new THREE.Color('#e6d6ab')], drag: 2, grav: 0.03,
    });
    this.mark('crater', at, Math.random() * 6, 0.12, 0.12, 0.8);
  }

  /**
   * Into the water. kind: 'plunge' (dropping in steeply: a tall column and a crown),
   * 'skip' (coming in low and fast: a long spray thrown forwards), 'plop' (rolled in: a small splash).
   * at: the point on the water's surface; v: the ball's velocity (yd/s).
   */
  splash(kind, at, v) {
    const h = new THREE.Vector3(v.x, 0, v.z);
    const speed = h.length();
    if (speed > 0.01) h.divideScalar(speed);
    else h.set(1, 0, 0);
    const r = new THREE.Vector3(-h.z, 0, h.x);
    const drops = [new THREE.Color('#f2f8fa'), new THREE.Color('#d9ecf2'), new THREE.Color('#c4dfe8')];
    const mist = [new THREE.Color('#ffffff'), new THREE.Color('#eaf3f6')];
    const water = { tints: drops, drag: 0.35, grav: 1, floor: at.y, onFloor: 2 };
    const radial = (lo, hi, uLo, uHi) => () => {
      const a = Math.random() * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(rnd(lo, hi)).addScaledVector(UP, rnd(uLo, uHi));
    };
    if (kind === 'plunge') {
      this.spray(75, at, radial(0, 1.1, 4, 9.5), { ...water, life: [0.9, 1.7], size: [0.025, 0.055], jitter: 0.05 });
      this.spray(45, at, radial(1.6, 3.6, 1.4, 3.2), { ...water, life: [0.6, 1.1], size: [0.02, 0.04], jitter: 0.08 });
      this.spray(11, at, () => new THREE.Vector3(rnd(-0.4, 0.4), rnd(0.6, 1.8), rnd(-0.4, 0.4)), {
        tints: mist, life: [1.2, 2], size: [0.2, 0.4], grow: [0.8, 1.2], alpha: [0.3, 0.45], soft: 1, puff: true, drag: 2, grav: 0.05, jitter: 0.1,
      });
      this.ring(at, 1.3, 1.3, 0.6);
      this.ring(at, 2.2, 1.9, 0.45, 0.25);
      this.ring(at, 3.1, 2.5, 0.3, 0.55);
    } else if (kind === 'skip') {
      const fwd = () => {
        const el = THREE.MathUtils.degToRad(rnd(10, 42));
        return h.clone().multiplyScalar(Math.cos(el)).addScaledVector(UP, Math.sin(el)).addScaledVector(r, rnd(-0.45, 0.45)).normalize().multiplyScalar(rnd(4, Math.min(12, 3 + speed * 0.35)));
      };
      this.spray(85, at, fwd, { ...water, life: [0.7, 1.4], size: [0.02, 0.045], jitter: 0.05 });
      this.spray(18, at, radial(0.8, 2, 1, 2.5), { ...water, life: [0.5, 0.9], size: [0.018, 0.035] });
      for (let i = 0; i < 8; i++) {
        const p = at.clone().addScaledVector(h, rnd(0, 1.4));
        this.spray(1, p, () => h.clone().multiplyScalar(rnd(0.6, 1.6)).addScaledVector(UP, rnd(0.4, 1)), {
          tints: mist, life: [1, 1.6], size: [0.18, 0.3], grow: [0.6, 0.9], alpha: [0.25, 0.4], soft: 1, puff: true, drag: 2, grav: 0.04,
        });
      }
      this.ring(at, 1.6, 1.5, 0.55);
      this.ring(at.clone().addScaledVector(h, 0.7), 1.2, 1.4, 0.4, 0.15);
      this.ring(at, 2.6, 2.2, 0.3, 0.35);
    } else {
      this.spray(24, at, radial(0.25, 0.9, 1, 2.6), { ...water, life: [0.5, 0.9], size: [0.018, 0.034] });
      this.ring(at, 0.7, 1.6, 0.5);
      this.ring(at, 1.2, 2.2, 0.35, 0.4);
    }
  }

  // ── per frame ──

  update(dt, camera, heightPx) {
    if (dt <= 0) return;
    dt = Math.min(dt, 0.05);
    // particles
    if (this.points.visible) {
      this.pmat.uniforms.uScale.value = (heightPx * camera.projectionMatrix.elements[5]) / 2;
      let live = 0;
      for (let i = 0; i < MAXP; i++) {
        if (this.life[i] <= 0) continue;
        this.age[i] += dt;
        const age = this.age[i];
        if (age < 0) {
          live++;
          continue;
        }
        const k = age / this.life[i];
        if (k >= 1) {
          this.life[i] = 0;
          this.alpha[i] = 0;
          this.size[i] = 0;
          continue;
        }
        live++;
        const i3 = i * 3;
        const dr = Math.max(0, 1 - this.drag[i] * dt);
        this.vel[i3] *= dr;
        this.vel[i3 + 1] = this.vel[i3 + 1] * dr - GRAV * this.grav[i] * dt;
        this.vel[i3 + 2] *= dr;
        this.pos[i3] += this.vel[i3] * dt;
        this.pos[i3 + 1] += this.vel[i3 + 1] * dt;
        this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
        let fade = this.puff[i] ? Math.min(1, k * 6) * (1 - k) * (1 - k) * 1.4 : 1 - k * k * k;
        if (this.pos[i3 + 1] < this.floor[i]) {
          if (this.onFloor[i] === 2) {
            this.life[i] = 0; // back into the water
            this.alpha[i] = 0;
            this.size[i] = 0;
            continue;
          }
          if (this.onFloor[i] === 1) {
            this.pos[i3 + 1] = this.floor[i] + 0.004;
            this.vel[i3] = this.vel[i3 + 1] = this.vel[i3 + 2] = 0;
            this.grav[i] = 0;
            this.life[i] = Math.min(this.life[i], age + 0.6); // settle, then fade away
          }
        }
        this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * k;
        this.alpha[i] = this.a0[i] * Math.min(1, fade);
      }
      this.live = live;
      const g = this.points.geometry.attributes;
      g.position.needsUpdate = g.size.needsUpdate = g.alpha.needsUpdate = g.tint.needsUpdate = g.soft.needsUpdate = true;
      if (!live) this.points.visible = false;
    }
    // turf
    let n = 0;
    for (const c of this.cs) {
      if (!c.on) continue;
      c.age += dt;
      if (c.age > c.life) {
        c.on = false;
        continue;
      }
      if (!c.rest) {
        c.v.y -= GRAV * dt;
        c.p.addScaledVector(c.v, dt);
        this._q.setFromAxisAngle(this._v.copy(c.w).normalize(), c.w.length() * dt);
        c.q.premultiply(this._q);
        const floor = c.floor + c.s.y * 0.5;
        if (c.p.y < floor) {
          c.p.y = floor;
          c.v.y = -c.v.y * 0.22;
          c.v.x *= 0.45;
          c.v.z *= 0.45;
          c.w.multiplyScalar(0.4);
          if (Math.abs(c.v.y) < 0.6 && c.v.length() < 0.8) {
            c.rest = true; // lies on the grass, mostly grass side up or down
            const e = new THREE.Euler().setFromQuaternion(c.q, 'YXZ');
            c.q.setFromEuler(new THREE.Euler(Math.round(e.x / Math.PI) * Math.PI, e.y, 0, 'YXZ'));
          }
        }
      }
      const shrink = Math.min(1, (c.life - c.age) / 0.6);
      this._m.compose(c.p, c.q, this._v.copy(c.s).multiplyScalar(shrink));
      this.chunks.setMatrixAt(n++, this._m);
    }
    this.chunks.count = n;
    if (n) this.chunks.instanceMatrix.needsUpdate = true;
    // rings
    for (const r of this.rings) {
      if (!r.m.visible) continue;
      r.age += dt;
      if (r.age < 0) continue;
      const k = r.age / r.life;
      if (k >= 1) {
        r.m.visible = false;
        continue;
      }
      const e = 1 - (1 - k) * (1 - k);
      r.m.scale.setScalar(r.r0 + (r.r1 - r.r0) * e);
      r.m.material.opacity = r.a0 * (1 - k) * Math.min(1, r.age * 10);
    }
  }
}
